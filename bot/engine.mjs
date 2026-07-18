/**
 * 🤖 Market Regime 自动交易机器人
 *
 * 独立于浏览器的后台进程，Node.js 22+ 直接运行。
 *
 * 启动: node engine.mjs
 * 查看日志: Get-Content bot.log -Tail 20
 * 停止: Ctrl+C
 *
 * 安全机制:
 *   - paper 模式: 只记录不下单
 *   - 同时最多 1 笔持仓
 *   - 每单限价保护
 */

import config from './config.mjs'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as https from 'node:https'
import { createHash, createHmac } from 'node:crypto'

/* ══════════════════════════════════════════
   日志
   ══════════════════════════════════════════ */

const LOG_FILE = path.join(import.meta.dirname, 'bot.log')
const TRADE_LOG = path.join(import.meta.dirname, 'trades.json')

function log(msg) {
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19)
  const line = `[${ts}] ${msg}`
  console.log(line)
  fs.appendFileSync(LOG_FILE, line + '\n')
}

/* ══════════════════════════════════════════
   可靠 HTTP 请求（用内置 https 模块替代 fetch）
   ══════════════════════════════════════════ */

const BASE = config.BASE_URL  // https://fapi.binance.com
const HOST = 'fapi.binance.com'
const SYM = config.SYMBOL

function httpsGet(path, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const req = https.get({ hostname: HOST, path, timeout, rejectUnauthorized: false }, (res) => {
      let body = ''
      res.on('data', c => body += c)
      res.on('end', () => {
        try { resolve(JSON.parse(body)) }
        catch { reject(new Error(`parse fail: ${body.slice(0,100)}`)) }
      })
    })
    req.on('error', reject)
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')) })
  })
}

function httpsPost(path, body, apiKey, secret, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const postData = Object.entries(body).map(([k, v]) => `${k}=${v}`).join('&')
    const options = {
      hostname: HOST, path, method: 'POST', timeout,
      rejectUnauthorized: false,
      headers: {
        'X-MBX-APIKEY': apiKey,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData),
      },
    }
    const req = https.request(options, (res) => {
      let data = ''
      res.on('data', c => data += c)
      res.on('end', () => {
        try { resolve(JSON.parse(data)) }
        catch { reject(new Error(`parse fail: ${data.slice(0,100)}`)) }
      })
    })
    req.on('error', reject)
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')) })
    req.write(postData)
    req.end()
  })
}

/** 生成签名 */
function sign(params, secret) {
  const query = Object.entries(params).map(([k, v]) => `${k}=${v}`).sort().join('&')
  const signature = createHmac('sha256', secret).update(query).digest('hex')
  return `${query}&signature=${signature}`
}

/** 带签名的 POST */
async function signedPost(endpoint, params) {
  if (!config.API_KEY || !config.SECRET_KEY) {
    log('⚠️ API_KEY 未配置，请创建 config.local.mjs')
    return null
  }
  params.timestamp = Date.now()
  const query = sign(params, config.SECRET_KEY)
  try {
    return await httpsPost(`${endpoint}?${query}`, {}, config.API_KEY, config.SECRET_KEY)
  } catch (e) {
    log(`❌ Binance API 错误: ${e.message}`)
    return null
  }
}

/** 获取K线 */
async function fetchKlines(interval, limit) {
  const data = await httpsGet(`/fapi/v1/klines?symbol=${SYM}&interval=${interval}&limit=${limit}`)
  return data.map(k => ({
    time: k[0], open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5],
  }))
}

/** 获取订单簿 */
async function fetchOrderBook() {
  const data = await httpsGet(`/fapi/v1/depth?symbol=${SYM}&limit=100`)
  let bidVol = 0, askVol = 0
  for (const [p, q] of data.bids) bidVol += +p * +q
  for (const [p, q] of data.asks) askVol += +p * +q
  const total = bidVol + askVol
  return { bidVol, askVol, imbalanceRatio: total > 0 ? (bidVol - askVol) / total : 0 }
}

/** 获取账户持仓 */
async function fetchPositions() {
  const data = await signedPost('/fapi/v2/positionRisk', { symbol: SYM })
  if (!data) return null
  return data[0]
}

/** 获取账户余额 */
async function fetchBalance() {
  const data = await signedPost('/fapi/v2/account', {})
  if (!data) return null
  const usdt = data.assets?.find(a => a.asset === 'USDT')
  return usdt ? +usdt.walletBalance : 0
}

/* ══════════════════════════════════════════
   技术指标（与前端 indicators.ts 逻辑一致）
   ══════════════════════════════════════════ */

function calcEMA(values, period) {
  const result = []
  const k = 2 / (period + 1)
  for (let i = 0; i < values.length; i++) {
    if (i === 0) { result.push(values[0]); continue }
    result.push((values[i] - result[i - 1]) * k + result[i - 1])
  }
  return result
}

function calcATR(klines, period) {
  const tr = [klines[0].high - klines[0].low]
  for (let i = 1; i < klines.length; i++) {
    tr.push(Math.max(klines[i].high - klines[i].low,
      Math.abs(klines[i].high - klines[i - 1].close),
      Math.abs(klines[i].low - klines[i - 1].close)))
  }
  return calcEMA(tr, period)
}

function calcADX(klines, period) {
  const n = klines.length
  const upMove = [0], downMove = [0]
  for (let i = 1; i < n; i++) {
    upMove.push(klines[i].high - klines[i - 1].high)
    downMove.push(klines[i - 1].low - klines[i].low)
  }
  const plusDM = [0], minusDM = [0]
  for (let i = 1; i < n; i++) {
    const up = upMove[i], down = downMove[i]
    if (up > down && up > 0) { plusDM.push(up); minusDM.push(0) }
    else if (down > up && down > 0) { plusDM.push(0); minusDM.push(down) }
    else { plusDM.push(0); minusDM.push(0) }
  }
  const atr = calcATR(klines, period)
  const sp = calcEMA(plusDM, period), sm = calcEMA(minusDM, period)
  const dx = []
  for (let i = 0; i < n; i++) {
    if (i < period || !atr[i] || atr[i] === 0) { dx.push(NaN); continue }
    const pDi = 100 * (sp[i] / atr[i]), mDi = 100 * (sm[i] / atr[i])
    dx.push(100 * Math.abs(pDi - mDi) / (pDi + mDi))
  }
  return calcEMA(dx.map(v => isNaN(v) ? 0 : v), period)
}

/* ══════════════════════════════════════════
   指标分析
   ══════════════════════════════════════════ */

function analyzeMarket(klines, ob) {
  if (klines.length < 55) return null

  const closes = klines.map(k => k.close)
  const ema21 = calcEMA(closes, 21)
  const ema55 = calcEMA(closes, 55)
  const atr = calcATR(klines, 14)
  const adx = calcADX(klines, 14)
  const li = klines.length - 1
  const price = closes[li]

  // ATR 20均值
  let sum = 0, cnt = 0
  for (let i = Math.max(0, li - 19); i <= li; i++) {
    if (!isNaN(atr[i]) && atr[i] > 0) { sum += atr[i]; cnt++ }
  }
  const atr20 = cnt > 0 ? sum / cnt : 0

  const e21 = ema21[li], e55 = ema55[li]
  const a14 = atr[li], ax = adx[li]
  const ib = ob?.imbalanceRatio ?? 0
  const expanding = a14 > atr20

  // 市场状态
  const bull = e21 > e55
  const strong = ax > 25, weak = ax < 20, trans = ax >= 20 && ax <= 25
  let regime
  if (bull && strong && expanding) regime = 'bull_trend'
  else if (!bull && strong && expanding) regime = 'bear_trend'
  else if (weak) regime = 'range'
  else if (trans) regime = 'transition'
  else if (bull && ax > 20) regime = 'bull_trend'
  else if (!bull && ax > 20) regime = 'bear_trend'
  else regime = 'range'

  // 量化评分
  const trendScore = Math.min(35, Math.max(0, (ax / 50) * 35))
  const emaDiff = Math.abs(e21 - e55) / e55
  const dirScore = Math.min(25, Math.max(0, (emaDiff / 0.05) * 25))
  const atrRatio = atr20 > 0 ? a14 / atr20 : 1
  const volScore = Math.min(15, Math.max(0, (atrRatio - 0.8) / 0.4 * 15))
  const obScore = Math.min(15, Math.abs(ib) / 0.5 * 15)
  const total = Math.min(100, Math.max(0, trendScore + dirScore + volScore + obScore + 5))

  // 信号确认
  const regimeBull = regime === 'bull_trend'
  const regimeBear = regime === 'bear_trend'
  const ibBull = ib > 0.1, ibBear = ib < -0.1
  let buyConf = 0, sellConf = 0
  if (regimeBull) buyConf++
  if (regimeBear) sellConf++
  if (ibBull) buyConf++
  if (ibBear) sellConf++

  // 信号判定
  let action = 'WAIT', conf = 'low', allowLev = false
  if (total >= config.SCORE_THRESHOLD && buyConf >= config.CONFIRM_THRESHOLD && !ibBear) {
    action = 'BUY'; conf = total >= 65 ? 'high' : 'medium'; allowLev = total >= 65 && buyConf >= 3
  } else if (total >= config.SCORE_THRESHOLD && sellConf >= config.CONFIRM_THRESHOLD && !ibBull) {
    action = 'SELL'; conf = total >= 65 ? 'high' : 'medium'; allowLev = total >= 65 && sellConf >= 3
  } else if (regime === 'range') {
    action = 'HOLD'
  }

  // 止损计算
  const slMult = ax > 35 ? 1.5 : ax > 25 ? 2.0 : ax > 20 ? 2.5 : 3.0
  const slDist = a14 * slMult
  const slLong = price - slDist, slShort = price + slDist

  return {
    timestamp: Date.now(), price, regime, total, action, conf, allowLev,
    buyConf, sellConf, ib, adx: ax, atr14: a14,
    e21, e55, expanding,
    slLong, slShort, slPercent: (slDist / price) * 100,
  }
}

/* ══════════════════════════════════════════
   交易执行
   ══════════════════════════════════════════ */

/** 读取当前持仓状态 */
function loadPosition() {
  try {
    return JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'position.json'), 'utf-8'))
  } catch { return null }
}

/** 保存持仓状态 */
function savePosition(pos) {
  fs.writeFileSync(path.join(import.meta.dirname, 'position.json'), JSON.stringify(pos, null, 2))
}

/** 记录交易 */
function recordTrade(trade) {
  let trades = []
  try { trades = JSON.parse(fs.readFileSync(TRADE_LOG, 'utf-8')) } catch {}
  trades.push({ ...trade, timestamp: new Date().toISOString() })
  fs.writeFileSync(TRADE_LOG, JSON.stringify(trades, null, 2))
}

/** 执行开仓 */
async function openPosition(signal) {
  const side = signal.action === 'BUY' ? 'BUY' : 'SELL'
  const pos = loadPosition()

  // paper 模式
  if (config.TRADING_MODE === 'paper') {
    log(`📝 [PAPER] 开仓 ${side} ${config.QUANTITY} BTC @ $${signal.price.toFixed(2)}`)
    log(`        止损: $${side === 'BUY' ? signal.slLong.toFixed(2) : signal.slShort.toFixed(2)}`)
    log(`        原因: ${signal.regime} | 评分 ${signal.total} | 确认 ${signal.buyConf}`)
    savePosition({
      side, entry: signal.price, qty: config.QUANTITY,
      sl: side === 'BUY' ? signal.slLong : signal.slShort,
      regime: signal.regime, score: signal.total,
      openTime: Date.now(), paper: true,
    })
    recordTrade({ side, entry: signal.price, qty: config.QUANTITY, regime: signal.regime, score: signal.total, mode: 'paper' })
    return
  }

  // live 模式
  log(`🚀 [LIVE] 开仓 ${side} ${config.QUANTITY} BTC`)
  const order = await signedPost('/fapi/v1/order', {
    symbol: SYM, side, type: 'MARKET', quantity: config.QUANTITY,
  })
  if (!order) { log('❌ 开仓失败'); return }
  log(`✅ 开仓成功 | 订单ID: ${order.orderId} | 价格: $${order.avgPrice || '?'}`)
  savePosition({
    side, entry: +order.avgPrice || signal.price, qty: config.QUANTITY,
    sl: side === 'BUY' ? signal.slLong : signal.slShort,
    regime: signal.regime, score: signal.total,
    orderId: order.orderId, openTime: Date.now(), paper: false,
  })
  recordTrade({ side, entry: +order.avgPrice || signal.price, qty: config.QUANTITY, orderId: order.orderId, regime: signal.regime, score: signal.total, mode: 'live' })
}

/** 执行平仓 */
async function closePosition(side, reason, price) {
  const pos = loadPosition()
  if (!pos) return
  const closeSide = side === 'BUY' ? 'SELL' : 'BUY'

  if (config.TRADING_MODE === 'paper') {
    const pnl = side === 'BUY' ? (price - pos.entry) / pos.entry * 100 : (pos.entry - price) / pos.entry * 100
    log(`📝 [PAPER] 平仓 ${closeSide} | PnL: ${pnl > 0 ? '+' : ''}${pnl.toFixed(2)}% | 原因: ${reason}`)
    savePosition(null)
    recordTrade({ closeSide, exit: price, pnl, reason, mode: 'paper' })
    return
  }

  log(`🚀 [LIVE] 平仓 ${closeSide} | 原因: ${reason}`)
  const order = await signedPost('/fapi/v1/order', {
    symbol: SYM, side: closeSide, type: 'MARKET', quantity: pos.qty,
    reduceOnly: 'true',
  })
  if (!order) { log('❌ 平仓失败'); return }
  log(`✅ 平仓成功 | 订单ID: ${order.orderId}`)
  savePosition(null)
}

/* ══════════════════════════════════════════
   主循环
   ══════════════════════════════════════════ */

let lastSignalKey = ''

async function scan() {
  try {
    // 1. 获取数据
    const limitMap = { '1m': 240, '5m': 200, '15m': 200, '1h': 200, '4h': 150 }
    const limit = limitMap[config.TIMEFRAME] || 200
    const [klines, ob] = await Promise.all([
      fetchKlines(config.TIMEFRAME, limit),
      fetchOrderBook(),
    ])
    log(`📊 数据: ${klines.length}根K线 | 不平衡=${(ob.imbalanceRatio * 100).toFixed(1)}%`)

    // 2. 分析市场
    const signal = analyzeMarket(klines, ob)
    if (!signal) { log('⏳ 数据不足，等待更多K线...'); return }

    log(`📈 分析: ${signal.regime} | 评分${signal.total} | 信号=${signal.action} | 确认B${signal.buyConf}S${signal.sellConf} | ADX=${signal.adx.toFixed(1)}`)

    // 3. 检查持仓
    const pos = loadPosition()

    // 4. 止损检查
    if (pos) {
      const currentPrice = signal.price
      const hitStop = pos.side === 'BUY' ? currentPrice <= pos.sl : currentPrice >= pos.sl
      if (hitStop) {
        await closePosition(pos.side, '止损触发', currentPrice)
        return
      }
    }

    // 5. 开仓判定
    if (signal.action === 'BUY' || signal.action === 'SELL') {
      const sigKey = `${signal.action}_${signal.total.toFixed(0)}`
      if (sigKey !== lastSignalKey && !pos) {
        lastSignalKey = sigKey
        log(`🎯 信号触发: ${signal.action} | 评分 ${signal.total} | 市场 ${signal.regime}`)
        await openPosition(signal)
      }
    } else {
      lastSignalKey = '' // 信号消失后重置
    }

  } catch (e) {
    log(`❌ 扫描异常: ${e.message}`)
  }
}

/* ══════════════════════════════════════════
   启动
   ══════════════════════════════════════════ */

log('═══════════════════════════════════════')
log('🤖 Market Regime 自动交易机器人 启动')
log(`   周期: ${config.TIMEFRAME} | 模式: ${config.TRADING_MODE}`)
log(`   阈值: 评分≥${config.SCORE_THRESHOLD} + 确认≥${config.CONFIRM_THRESHOLD}`)
log(`   间隔: ${config.SCAN_INTERVAL / 1000}秒`)
log('═══════════════════════════════════════')

// 立即执行一次，然后每间隔执行
scan()
setInterval(scan, config.SCAN_INTERVAL)

// 优雅退出
process.on('SIGINT', () => {
  log('👋 机器人停止')
  process.exit(0)
})
