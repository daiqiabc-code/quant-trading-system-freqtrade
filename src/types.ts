/** K线数据结构（来自 Binance） */
export interface Kline {
  time: number       // 时间戳 ms
  open: number
  high: number
  low: number
  close: number
  volume: number
}

/** 支持的时间周期 */
export type Timeframe = '1m' | '5m' | '15m' | '1h' | '4h'

export const TIMEFRAMES: { value: Timeframe; label: string }[] = [
  { value: '1m', label: '1分钟' },
  { value: '5m', label: '5分钟' },
  { value: '15m', label: '15分钟' },
  { value: '1h', label: '1小时' },
  { value: '4h', label: '4小时' },
]

/** 每种周期的K线根数（保证覆盖足够时间跨度用于计算EMA55/ADX14） */
export const TIMEFRAME_LIMITS: Record<Timeframe, number> = {
  '1m': 240,   // 4小时
  '5m': 200,   // ~16小时
  '15m': 200,  // 2天
  '1h': 200,   // 8天
  '4h': 150,   // 25天
}
export type MarketRegime = 'bull_trend' | 'bear_trend' | 'range' | 'transition'

/** 市场状态元数据 */
export interface RegimeInfo {
  state: MarketRegime
  label: string
  color: string
  bgColor: string
  borderColor: string
  description: string
  strategy: string
}

/** 技术指标快照（扩展版） */
export interface IndicatorSnapshot {
  ema21: number
  ema55: number
  adx: number
  atr14: number
  atr20avg: number
  atrExpanding: boolean
  price: number
  // 新增：订单簿不平衡率
  imbalanceRatio: number
  // 新增：5m/15m EMA9-21 交叉
  emaCrossover5m: EMAcrossStatus
  emaCrossover15m: EMAcrossStatus
  // 新增：自适应止损建议
  stopLossPrice: number
  stopLossPercent: number
}

/** EMA 交叉状态 */
export type EMAcrossStatus = 'bullish' | 'bearish' | 'neutral'

/** 订单簿快照 */
export interface OrderBookSnapshot {
  bidVol: number
  askVol: number
  imbalanceRatio: number   // (bid - ask) / (bid + ask) → [-1, 1]
  topBid: number
  topAsk: number
  spread: number
}

/** 多时间框架EMA交叉 */
export interface MultiTimeframeEMA {
  ema9_5m: number
  ema21_5m: number
  cross5m: EMAcrossStatus
  ema9_15m: number
  ema21_15m: number
  cross15m: EMAcrossStatus
}

/** 自适应止损信息 */
export interface AdaptiveStopLoss {
  baseATR: number
  multiplier: number
  stopPrice: number
  stopPercent: number
  adxAdjustedMultiplier: number
  riskLevel: 'tight' | 'normal' | 'loose'
}

/** 量化评分 */
export interface QuantScore {
  total: number         // 0-100
  trendStrength: number // ADX 40分
  directionAlignment: number // EMA 30分
  volatilityExpansion: number // ATR 20分
  volumeScore: number   // 10分
}

/** 策略信号 */
export interface StrategySignal {
  action: 'BUY' | 'SELL' | 'HOLD' | 'WAIT'
  reason: string
  confidence: 'high' | 'medium' | 'low'
  allowLeverage: boolean
}

/** 入场信号评分（仅当 action=BUY/SELL 时有效） */
export interface EntryScore {
  total: number           // 1-100 综合入场评分
  regimeScore: number     // 市场状态对齐 0-30
  orderBookScore: number  // 订单簿确认 0-20
  mtfScore: number        // 多时间框架确认 0-15
  quantScore: number      // 量化评分质量 0-20
  atrScore: number        // 波动率 0-15
  breakdown: string       // 各维度的分值简要
  level: 'excellent' | 'good' | 'fair' | 'poor'
  // AI 进化引擎扩展
  aiBoost?: number        // AI 权重调整带来的分数变化（+/-）
  aiAdjustedTotal?: number // AI 调整后的总分
}

/** 入场计划（含清晰的入场/止损/止盈） */
export interface EntryPlan {
  direction: 'long' | 'short'
  entryPrice: number
  entrySlippage: string   // 建议挂单价区间

  stopLoss: number
  stopLossPercent: number
  stopLossReason: string

  takeProfit1: number      // TP1: 1.5x ATR
  takeProfit1Percent: number
  takeProfit2: number      // TP2: 3x ATR
  takeProfit2Percent: number
  takeProfit3: number      // TP3: 5x ATR (trailing)
  takeProfit3Percent: number

  riskReward1: number      // R:R for TP1
  riskReward2: number      // R:R for TP2
  riskReward3: number      // R:R for TP3

  positionSize: string     // 建议仓位
  score: EntryScore
}

// ═══════════════════════════════════════════
// Bollinger V4 策略类型
// ═══════════════════════════════════════════

export type BBStage = 'expansion_bull' | 'expansion_bear' | 'squeeze' | 'breakout_up' | 'breakout_down' | 'neutral'

export interface BBandsResult {
  upper: (number | null)[]
  middle: (number | null)[]
  lower: (number | null)[]
  width: (number | null)[]
}

export interface V4ScoreBreakdown {
  widthLow: number
  widthExpanding: number
  midSlope: number
  bandDirection: number
  upperBreak: number
  pullbackSuccess: number
  newHigh: number
  atrNormal: number
}

export interface V4ScoreResult {
  total: number
  breakdown: V4ScoreBreakdown
  stage: BBStage
  allowTrade: boolean
  entry: number | null
  stopLoss: number | null
  takeProfit: number | null
  currentATR: number
}

export interface V4TradeRecord {
  time: number
  entry: number
  stopLoss: number
  takeProfit: number
  score: number
  stage: BBStage
}

export const STAGE_COLORS: Record<BBStage, string> = {
  expansion_bull: '#22c55e',
  expansion_bear: '#ef4444',
  squeeze: '#f59e0b',
  breakout_up: '#a855f7',
  breakout_down: '#f97316',
  neutral: '#6b7280',
}

export const STAGE_LABELS: Record<BBStage, string> = {
  expansion_bull: '多头扩张',
  expansion_bear: '空头扩张',
  squeeze: '布林带收缩',
  breakout_up: '向上突破',
  breakout_down: '向下突破',
  neutral: '中性',
}

/** 市场状态配置映射 */
export const REGIME_MAP: Record<MarketRegime, RegimeInfo> = {
  bull_trend: {
    state: 'bull_trend',
    label: '牛市趋势 ⬆',
    color: '#22c55e',
    bgColor: 'rgba(34,197,94,0.08)',
    borderColor: 'rgba(34,197,94,0.25)',
    description: 'EMA21 > EMA55 · ADX > 25 · ATR 扩张',
    strategy: '全力做多，允许加仓',
  },
  bear_trend: {
    state: 'bear_trend',
    label: '熊市趋势 ⬇',
    color: '#ef4444',
    bgColor: 'rgba(239,68,68,0.08)',
    borderColor: 'rgba(239,68,68,0.25)',
    description: 'EMA21 < EMA55 · ADX > 25 · ATR 扩张',
    strategy: '做空或空仓观望',
  },
  range: {
    state: 'range',
    label: '震荡市 ⟷',
    color: '#f59e0b',
    bgColor: 'rgba(245,158,11,0.08)',
    borderColor: 'rgba(245,158,11,0.25)',
    description: 'ADX < 20 · ATR 收缩',
    strategy: '完全空仓，禁止交易',
  },
  transition: {
    state: 'transition',
    label: '转折区 ⟳',
    color: '#6366f1',
    bgColor: 'rgba(99,102,241,0.08)',
    borderColor: 'rgba(99,102,241,0.25)',
    description: '20 < ADX < 25 · EMA 靠近中',
    strategy: '观察，不交易',
  },
}
