"""
🤖 Market Regime 自动交易机器人（纯 Python · 零依赖）

使用方法:
  双击 start_bot.cmd
  或: python bot.py

无需安装任何第三方库，用 Python 内置 urllib + hmac 就够了。
"""

import urllib.request
import urllib.error
import json
import time
import hmac
import hashlib
import os
import sys
from datetime import datetime

# ═══════════════════════════════════════
#  配置（改这里）
# ═══════════════════════════════════════

SYMBOL = 'BTCUSDT'
TIMEFRAME = '15m'           # 1m / 5m / 15m / 1h / 4h
SCORE_THRESHOLD = 45
CONFIRM_THRESHOLD = 2
SCAN_INTERVAL = 5 * 60      # 5分钟（秒）
TRADING_MODE = 'paper'      # 'paper' 或 'live'
QUANTITY = 0.001            # 每单 BTC 数量

# Binance API Key（实盘时需要）
API_KEY = ''
SECRET_KEY = ''

BASE = 'https://fapi.binance.com'

# ═══════════════════════════════════════
#  日志 & 状态
# ═══════════════════════════════════════

DIR = os.path.dirname(os.path.abspath(__file__))
LOG_FILE = os.path.join(DIR, 'bot.log')
POS_FILE = os.path.join(DIR, 'position.json')
TRADE_FILE = os.path.join(DIR, 'trades.json')


def log(msg):
    ts = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    line = f'[{ts}] {msg}'
    print(line)
    with open(LOG_FILE, 'a', encoding='utf-8') as f:
        f.write(line + '\n')


def load_json(path):
    try:
        with open(path, 'r') as f:
            return json.load(f)
    except:
        return None


def save_json(path, data):
    with open(path, 'w') as f:
        json.dump(data, f, indent=2)


# ═══════════════════════════════════════
#  Binance API
# ═══════════════════════════════════════

def api_get(path, timeout=15):
    url = f'{BASE}{path}'
    req = urllib.request.Request(url)
    req.add_header('User-Agent', 'Mozilla/5.0')
    resp = urllib.request.urlopen(req, timeout=timeout)
    return json.loads(resp.read().decode())


def api_post(endpoint, params):
    params['timestamp'] = int(time.time() * 1000)
    query = '&'.join(sorted(f'{k}={v}' for k, v in params.items()))
    sig = hmac.new(SECRET_KEY.encode(), query.encode(), hashlib.sha256).hexdigest()
    url = f'{BASE}{endpoint}?{query}&signature={sig}'
    req = urllib.request.Request(url, method='POST',
                                 data=b'',
                                 headers={'X-MBX-APIKEY': API_KEY})
    try:
        resp = urllib.request.urlopen(req, timeout=15)
        return json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        log(f'❌ API 错误: {e.code} {e.read().decode()[:200]}')
        return None


def fetch_klines(interval, limit):
    data = api_get(f'/fapi/v1/klines?symbol={SYMBOL}&interval={interval}&limit={limit}')
    return [{
        'time': k[0], 'open': float(k[1]), 'high': float(k[2]),
        'low': float(k[3]), 'close': float(k[4]), 'volume': float(k[5]),
    } for k in data]


def fetch_orderbook():
    data = api_get(f'/fapi/v1/depth?symbol={SYMBOL}&limit=100')
    bid_vol = sum(float(p) * float(q) for p, q in data['bids'])
    ask_vol = sum(float(p) * float(q) for p, q in data['asks'])
    total = bid_vol + ask_vol
    return {
        'bidVol': bid_vol,
        'askVol': ask_vol,
        'imbalanceRatio': (bid_vol - ask_vol) / total if total > 0 else 0,
    }


# ═══════════════════════════════════════
#  技术指标（纯 Python）
# ═══════════════════════════════════════

def calc_ema(values, period):
    result = []
    k = 2 / (period + 1)
    for i, v in enumerate(values):
        if i == 0:
            result.append(v)
        else:
            result.append((v - result[-1]) * k + result[-1])
    return result


def calc_atr(klines, period):
    tr = [klines[0]['high'] - klines[0]['low']]
    for i in range(1, len(klines)):
        tr.append(max(
            klines[i]['high'] - klines[i]['low'],
            abs(klines[i]['high'] - klines[i - 1]['close']),
            abs(klines[i]['low'] - klines[i - 1]['close']),
        ))
    return calc_ema(tr, period)


def calc_adx(klines, period):
    n = len(klines)
    up = [0]
    down = [0]
    for i in range(1, n):
        up.append(klines[i]['high'] - klines[i - 1]['high'])
        down.append(klines[i - 1]['low'] - klines[i]['low'])
    plus_dm, minus_dm = [0], [0]
    for i in range(1, n):
        u, d = up[i], down[i]
        if u > d and u > 0:
            plus_dm.append(u); minus_dm.append(0)
        elif d > u and d > 0:
            plus_dm.append(0); minus_dm.append(d)
        else:
            plus_dm.append(0); minus_dm.append(0)
    atr = calc_atr(klines, period)
    sp = calc_ema(plus_dm, period)
    sm = calc_ema(minus_dm, period)
    dx = []
    for i in range(n):
        if i < period or not atr[i] or atr[i] == 0:
            dx.append(0); continue
        pdi = 100 * sp[i] / atr[i]
        mdi = 100 * sm[i] / atr[i]
        dx.append(100 * abs(pdi - mdi) / (pdi + mdi) if (pdi + mdi) > 0 else 0)
    return calc_ema(dx, period)


# ═══════════════════════════════════════
#  市场分析
# ═══════════════════════════════════════

def analyze(klines, ob):
    if len(klines) < 55:
        return None

    closes = [k['close'] for k in klines]
    ema21 = calc_ema(closes, 21)
    ema55 = calc_ema(closes, 55)
    atr = calc_atr(klines, 14)
    adx = calc_adx(klines, 14)
    li = len(klines) - 1
    price = closes[li]
    e21, e55 = ema21[li], ema55[li]
    a14, ax = atr[li], adx[li]

    # ATR 20均值
    atr20_vals = [atr[i] for i in range(max(0, li - 19), li + 1) if not (atr[i] is None or atr[i] == 0)]
    atr20 = sum(atr20_vals) / len(atr20_vals) if atr20_vals else 0
    expanding = a14 > atr20

    ib = ob.get('imbalanceRatio', 0) if ob else 0
    bull = e21 > e55

    # 市场状态
    if bull and ax > 25 and expanding:
        regime = 'bull_trend'
    elif not bull and ax > 25 and expanding:
        regime = 'bear_trend'
    elif ax < 20:
        regime = 'range'
    elif 20 <= ax <= 25:
        regime = 'transition'
    elif bull and ax > 20:
        regime = 'bull_trend'
    elif not bull and ax > 20:
        regime = 'bear_trend'
    else:
        regime = 'range'

    # 评分
    trend_score = min(35, max(0, (ax / 50) * 35))
    ema_diff = abs(e21 - e55) / e55 if e55 else 0
    dir_score = min(25, max(0, (ema_diff / 0.05) * 25))
    atr_ratio = a14 / atr20 if atr20 > 0 else 1
    vol_score = min(15, max(0, (atr_ratio - 0.8) / 0.4 * 15))
    ob_score = min(15, abs(ib) / 0.5 * 15) if ib else 0
    total = min(100, max(0, trend_score + dir_score + vol_score + ob_score + 5))

    # 信号确认
    ib_bull = ib > 0.1
    ib_bear = ib < -0.1
    buy_confirm = 1 if regime == 'bull_trend' else 0
    sell_confirm = 1 if regime == 'bear_trend' else 0
    if ib_bull: buy_confirm += 1
    if ib_bear: sell_confirm += 1

    # 信号判定
    action = 'WAIT'
    conf = 'low'
    if total >= SCORE_THRESHOLD and buy_confirm >= CONFIRM_THRESHOLD and not ib_bear:
        action = 'BUY'; conf = 'high' if total >= 65 else 'medium'
    elif total >= SCORE_THRESHOLD and sell_confirm >= CONFIRM_THRESHOLD and not ib_bull:
        action = 'SELL'; conf = 'high' if total >= 65 else 'medium'
    elif regime == 'range':
        action = 'HOLD'

    # 止损
    sl_mult = 1.5 if ax > 35 else 2.0 if ax > 25 else 2.5 if ax > 20 else 3.0
    sl_dist = a14 * sl_mult
    return {
        'price': price, 'regime': regime, 'total': total,
        'action': action, 'conf': conf,
        'buy_confirm': buy_confirm, 'sell_confirm': sell_confirm,
        'adx': ax, 'atr14': a14, 'ib': ib,
        'sl_long': price - sl_dist, 'sl_short': price + sl_dist,
        'sl_pct': (sl_dist / price) * 100,
        'ema21': e21, 'ema55': e55,
    }


# ═══════════════════════════════════════
#  交易执行
# ═══════════════════════════════════════

def open_position(signal):
    side = 'BUY' if signal['action'] == 'BUY' else 'SELL'
    pos = load_json(POS_FILE)

    if TRADING_MODE == 'paper':
        log(f'📝 [纸交] 开仓 {side} {QUANTITY} BTC @ ${signal["price"]:.2f}')
        log(f'         止损: ${signal["sl_long" if side=="BUY" else "sl_short"]:.2f} ({signal["sl_pct"]:.2f}%)')
        save_json(POS_FILE, {
            'side': side, 'entry': signal['price'], 'qty': QUANTITY,
            'sl': signal['sl_long'] if side == 'BUY' else signal['sl_short'],
            'regime': signal['regime'], 'score': signal['total'],
            'openTime': time.time(), 'paper': True,
        })
        record_trade(side, signal['price'], QUANTITY, signal['regime'], signal['total'], 'paper')
        return

    if TRADING_MODE == 'live' and API_KEY and SECRET_KEY:
        log(f'🚀 [实盘] 开仓 {side} {QUANTITY} BTC')
        order = api_post('/fapi/v1/order', {
            'symbol': SYMBOL, 'side': side, 'type': 'MARKET',
            'quantity': QUANTITY,
        })
        if order:
            log(f'✅ 开仓成功 | 订单: {order.get("orderId", "?")}')
            save_json(POS_FILE, {
                'side': side, 'entry': float(order.get('avgPrice', signal['price'])),
                'qty': QUANTITY, 'sl': signal['sl_long'] if side == 'BUY' else signal['sl_short'],
                'regime': signal['regime'], 'score': signal['total'],
                'orderId': order.get('orderId'), 'openTime': time.time(), 'paper': False,
            })
            record_trade(side, signal['price'], QUANTITY, signal['regime'], signal['total'], 'live')
        else:
            log('❌ 开仓失败')


def close_position(pos, reason, price):
    side = 'SELL' if pos['side'] == 'BUY' else 'BUY'
    pnl = ((price - pos['entry']) / pos['entry'] * 100) if pos['side'] == 'BUY' else \
          ((pos['entry'] - price) / pos['entry'] * 100)

    if TRADING_MODE == 'paper':
        log(f'📝 [纸交] 平仓 | PnL: {pnl:+.2f}% | 原因: {reason}')
        save_json(POS_FILE, None)
        record_trade(f'平仓{side}', price, pos['qty'], reason, pnl, 'paper_exit')
        return

    if TRADING_MODE == 'live':
        log(f'🚀 [实盘] 平仓 {side} | 原因: {reason}')
        order = api_post('/fapi/v1/order', {
            'symbol': SYMBOL, 'side': side, 'type': 'MARKET',
            'quantity': pos['qty'], 'reduceOnly': 'true',
        })
        if order:
            log(f'✅ 平仓成功')
            save_json(POS_FILE, None)


def record_trade(side, price, qty, regime, score, mode):
    trades = load_json(TRADE_FILE) or []
    trades.append({
        'time': datetime.now().isoformat(),
        'side': side, 'price': price, 'qty': qty,
        'regime': regime, 'score': score, 'mode': mode,
    })
    save_json(TRADE_FILE, trades)


# ═══════════════════════════════════════
#  主循环
# ═══════════════════════════════════════

LIMIT_MAP = {'1m': 240, '5m': 200, '15m': 200, '1h': 200, '4h': 150}
last_signal_key = ''

log('═══════════════════════════════════════════')
log('🤖 Market Regime 自动交易机器人 (Python)')
log(f'   周期: {TIMEFRAME} | 模式: {TRADING_MODE}')
log(f'   阈值: 评分≥{SCORE_THRESHOLD} + 确认≥{CONFIRM_THRESHOLD}')
log(f'   间隔: {SCAN_INTERVAL}秒')
log(f'   使用CPU: 本地 Windows')
log(f'   浏览器可关: ✅ 是的，完全独立')
log('═══════════════════════════════════════════')

cycle = 0

while True:
    try:
        cycle += 1
        limit = LIMIT_MAP.get(TIMEFRAME, 200)

        # 1. 获取数据
        log(f'📡 [{cycle}] 获取数据...')
        klines = fetch_klines(TIMEFRAME, limit)
        ob = fetch_orderbook()
        log(f'📊 K线: {len(klines)}根 | 不平衡: {ob["imbalanceRatio"]*100:.1f}%')

        # 2. 分析
        signal = analyze(klines, ob)
        if not signal:
            log('⏳ 数据不足')
            time.sleep(SCAN_INTERVAL)
            continue

        log(f'📈 {signal["regime"]} | 评分{signal["total"]} | '
            f'信号={signal["action"]} | 确认B{signal["buy_confirm"]}S{signal["sell_confirm"]} | '
            f'ADX={signal["adx"]:.1f} | 价格=${signal["price"]:.2f}')

        # 3. 持仓检查
        pos = load_json(POS_FILE)

        # 4. 止损
        if pos:
            cp = signal['price']
            hit = (pos['side'] == 'BUY' and cp <= pos['sl']) or \
                  (pos['side'] == 'SELL' and cp >= pos['sl'])
            if hit:
                close_position(pos, '止损触发', cp)

        # 5. 开仓
        if signal['action'] in ('BUY', 'SELL'):
            sig_key = f'{signal["action"]}_{signal["total"]:.0f}'
            if sig_key != last_signal_key and not load_json(POS_FILE):
                last_signal_key = sig_key
                log(f'🎯 信号! {signal["action"]} | 评分{signal["total"]} | {signal["regime"]}')
                open_position(signal)
        else:
            last_signal_key = ''

        # 打印状态摘要
        pos = load_json(POS_FILE)
        if pos:
            log(f'🔴 持仓中: {pos["side"]} @ ${pos["entry"]:.2f}')
        else:
            log(f'🟢 空仓')

    except Exception as e:
        log(f'❌ 异常: {e}')

    log(f'⏳ 等待 {SCAN_INTERVAL} 秒...')
    time.sleep(SCAN_INTERVAL)
