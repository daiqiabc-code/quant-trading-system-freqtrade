"""
Freqtrade Strategy — Market Regime BTC 自动交易策略 v2.0
====================================================

核心思想
  先判断市场状态（牛市/熊市/震荡/转折），再选择策略。
  只在趋势市场开仓，震荡市空仓。

回测建议
  freqtrade backtesting --strategy MarketRegimeStrategy --timerange 20250101-

实盘建议
  先用 dry-run 跑2周，再上实盘
  freqtrade trade --strategy MarketRegimeStrategy --dry-run

作者: Market Regime Quant System
"""

from freqtrade.strategy import IStrategy, IntParameter, DecimalParameter
from freqtrade.persistence import Trade
from pandas import DataFrame
import talib.abstract as ta
import numpy as np


class MarketRegimeStrategy(IStrategy):
    """
    Market Regime 四态量化策略
    ───────────────────────
    - 时间框架: 15m（可自行改为 5m / 1h）
    - 做多做空双向
    - 追踪止损 + 动态出场
    - 可优化参数: adx_threshold / score_threshold
    """

    # ── 基础配置 ──
    timeframe = '15m'
    can_short = True
    startup_candle_count = 100      # 预热：需要100根K线才出信号

    # ── 仓位管理 ──
    max_open_trades = 1             # 同时最多1单
    stake_amount = 0.05             # 每单 5% 本金
    trailing_stop = True
    trailing_stop_positive = 0.015
    trailing_stop_positive_offset = 0.025
    trailing_only_offset_is_reached = True
    use_exit_signal = True
    exit_profit_only = False

    # ── 止损 ──
    stoploss = -0.04                # 硬止损 -4%

    # ── 止盈策略 ──
    minimal_roi = {
        "0": 0.05,      # 5% → 立即止盈
        "60": 0.03,     # 1小时后 3%
        "120": 0.015,   # 2小时后 1.5%
        "360": 0.005,   # 6小时后 0.5%
        "1440": 0,       # 24小时后保本出
    }

    # ── 保护机制 ──
    protections = [
        {
            "method": "CooldownPeriod",
            "stop_duration_candles": 4  # 平仓后冷却4根K线
        },
        {
            "method": "StoplossGuard",
            "lookback_period_candles": 24,
            "trade_limit": 3,
            "stop_duration_candles": 6,
        },
        {
            "method": "MaxTradeDuration",
            "stop_duration_candles": 120  # 单笔最长2天自动平仓
        }
    ]

    # ── 可优化超参数 ──
    adx_threshold = IntParameter(22, 30, default=25, space='buy')
    score_threshold = IntParameter(40, 55, default=45, space='buy')
    atr_multiplier = DecimalParameter(1.5, 3.0, default=2.0, space='sell')

    # ═══════════════════════════════════════
    #  特征工程 — 每根K线计算的指标
    # ═══════════════════════════════════════

    def feature_engineering_expand_all(self, dataframe: DataFrame, period, **kwargs) -> DataFrame:
        """计算所有技术指标"""

        # ── 均线 ──
        dataframe['ema21'] = ta.EMA(dataframe, timeperiod=21)
        dataframe['ema55'] = ta.EMA(dataframe, timeperiod=55)
        dataframe['ema9'] = ta.EMA(dataframe, timeperiod=9)

        # ── 波动率 ──
        dataframe['atr14'] = ta.ATR(dataframe, timeperiod=14)
        dataframe['atr20_avg'] = dataframe['atr14'].rolling(20).mean()
        dataframe['atr_expanding'] = dataframe['atr14'] > dataframe['atr20_avg']

        # ── 趋势强度 ──
        dataframe['adx'] = ta.ADX(dataframe, timeperiod=14)
        dataframe['adx_rising'] = dataframe['adx'] > dataframe['adx'].shift(1)

        # ── 趋势结构 ──
        dataframe['bullish_structure'] = dataframe['ema21'] > dataframe['ema55']
        dataframe['ema_diff_pct'] = (
            abs(dataframe['ema21'] - dataframe['ema55']) / dataframe['ema55']
        )

        # ── Market Regime 四态 ──
        conditions = [
            (dataframe['bullish_structure']) &
            (dataframe['adx'] > 25) &
            (dataframe['atr_expanding']),

            (~dataframe['bullish_structure']) &
            (dataframe['adx'] > 25) &
            (dataframe['atr_expanding']),

            (dataframe['adx'] < 20),

            (dataframe['adx'] >= 20) & (dataframe['adx'] <= 25),
        ]
        choices = ['bull_trend', 'bear_trend', 'range', 'transition']
        dataframe['regime'] = np.select(conditions, choices, default='range')

        # ── 量化评分（满分100，与前端逻辑一致） ──
        dataframe['trend_score'] = np.clip((dataframe['adx'] / 50) * 35, 0, 35)
        dataframe['dir_score'] = np.clip(
            (dataframe['ema_diff_pct'] / 0.05) * 25, 0, 25
        )
        atr_ratio = dataframe['atr14'] / dataframe['atr20_avg'].replace(0, np.nan)
        dataframe['vol_score'] = np.clip((atr_ratio - 0.8) / 0.4 * 15, 0, 15)
        dataframe['quant_total'] = (
            dataframe['trend_score']
            + dataframe['dir_score']
            + dataframe['vol_score']
            + 10  # 保底分
        )

        # ── 成交量验证 ──
        dataframe['volume_ma20'] = dataframe['volume'].rolling(20).mean()
        dataframe['volume_valid'] = dataframe['volume'] > dataframe['volume_ma20'] * 0.5

        # ── 价格相对位置（用于过滤顶部买入） ──
        dataframe['price_position'] = (
            (dataframe['close'] - dataframe['low'].rolling(50).min())
            / (dataframe['high'].rolling(50).max() - dataframe['low'].rolling(50).min() + 1)
        )

        return dataframe

    # ═══════════════════════════════════════
    #  入场信号（做多）
    # ═══════════════════════════════════════

    def populate_buy_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """做多入场条件"""

        conditions = (
            (dataframe['regime'] == 'bull_trend') &
            (dataframe['quant_total'] >= self.score_threshold.value) &
            (dataframe['adx'] >= self.adx_threshold.value) &
            (dataframe['adx_rising']) &                        # ADX 在上升
            (dataframe['volume_valid']) &                      # 成交量有效
            (dataframe['price_position'] < 0.9) &              # 不在顶部区域
            (dataframe['volume'] > 0)
        )

        dataframe.loc[conditions, ['enter_long', 'enter_tag']] = (1, 'bull_regime_buy')

        return dataframe

    # ═══════════════════════════════════════
    #  入场信号（做空）
    # ═══════════════════════════════════════

    def populate_sell_trend_short(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """做空入场条件"""

        conditions = (
            (dataframe['regime'] == 'bear_trend') &
            (dataframe['quant_total'] >= self.score_threshold.value) &
            (dataframe['adx'] >= self.adx_threshold.value) &
            (dataframe['adx_rising']) &
            (dataframe['volume_valid']) &
            (dataframe['price_position'] > 0.1) &              # 不在底部区域
            (dataframe['volume'] > 0)
        )

        dataframe.loc[conditions, ['enter_short', 'enter_tag']] = (1, 'bear_regime_short')

        return dataframe

    # ═══════════════════════════════════════
    #  出场信号（做多平仓）
    # ═══════════════════════════════════════

    def populate_sell_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """做多平仓条件"""

        conditions = (
            (dataframe['regime'] == 'bear_trend') |
            (
                (dataframe['regime'].isin(['range', 'transition'])) &
                (dataframe['adx'] < 20)
            ) |
            (
                (dataframe['regime'] == 'bull_trend') &
                (dataframe['ema9'] < dataframe['ema21']) &     # 短期均线死叉
                (dataframe['adx'] < 30)
            )
        )

        dataframe.loc[conditions, ['exit_long', 'exit_tag']] = (1, 'regime_exit_long')

        return dataframe

    # ═══════════════════════════════════════
    #  出场信号（做空平仓）
    # ═══════════════════════════════════════

    def populate_buy_trend_short(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        """做空平仓条件"""

        conditions = (
            (dataframe['regime'] == 'bull_trend') |
            (
                (dataframe['regime'].isin(['range', 'transition'])) &
                (dataframe['adx'] < 20)
            ) |
            (
                (dataframe['regime'] == 'bear_trend') &
                (dataframe['ema9'] > dataframe['ema21']) &     # 短期均线金叉
                (dataframe['adx'] < 30)
            )
        )

        dataframe.loc[conditions, ['exit_short', 'exit_tag']] = (1, 'regime_exit_short')

        return dataframe

    # ═══════════════════════════════════════
    #  自定义止损（可选）
    # ═══════════════════════════════════════

    def custom_stoploss(self, pair: str, trade: Trade, current_time, current_rate: float,
                       current_profit: float, **kwargs) -> float:
        """ADX 强趋势时放宽止损，弱趋势时收紧止损"""
        dataframe, _ = self.dp.get_analyzed_dataframe(pair, self.timeframe)
        if dataframe is None or dataframe.empty:
            return self.stoploss

        last_candle = dataframe.iloc[-1]
        adx = last_candle.get('adx', 25)

        if adx > 30:
            return -0.05      # 强趋势放宽到 -5%
        elif adx > 25:
            return -0.035     # 正常趋势 -3.5%
        else:
            return -0.025     # 弱趋势收紧到 -2.5%
