import type { Kline, OrderBookSnapshot, Timeframe } from '../types'

const BASE = 'https://fapi.binance.com'
const WSS_BASE = 'wss://fstream.binance.com'
const SYMBOL = 'BTCUSDT'
export { SYMBOL }

/* ────────── K线获取 ────────── */

async function fetchKlinesForInterval(interval: string, limit = 100): Promise<Kline[]> {
  const url = `${BASE}/fapi/v1/klines?symbol=${SYMBOL}&interval=${interval}&limit=${limit}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Binance klines ${res.status}`)
  const raw: unknown[][] = await res.json()
  return raw.map((k) => ({
    time: k[0] as number,
    open: parseFloat(k[1] as string),
    high: parseFloat(k[2] as string),
    low: parseFloat(k[3] as string),
    close: parseFloat(k[4] as string),
    volume: parseFloat(k[5] as string),
  }))
}

/** 按周期获取K线 */
export async function fetchKlines(timeframe: Timeframe): Promise<Kline[]> {
  const { TIMEFRAME_LIMITS } = await import('../types')
  return fetchKlinesForInterval(timeframe, TIMEFRAME_LIMITS[timeframe])
}

export async function fetchMultiTimeframeKlines() {
  const [klines5m, klines15m] = await Promise.all([
    fetchKlinesForInterval('5m', 100),
    fetchKlinesForInterval('15m', 100),
  ])
  return { klines5m, klines15m }
}

/* ────────── 订单簿 ────────── */

export async function fetchOrderBook(): Promise<OrderBookSnapshot> {
  const url = `${BASE}/fapi/v1/depth?symbol=${SYMBOL}&limit=100`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Binance depth ${res.status}`)
  const data = await res.json()

  let bidVol = 0; let askVol = 0
  for (const [price, qty] of data.bids as [string, string][]) bidVol += parseFloat(price) * parseFloat(qty)
  for (const [price, qty] of data.asks as [string, string][]) askVol += parseFloat(price) * parseFloat(qty)

  const total = bidVol + askVol
  return {
    bidVol, askVol,
    imbalanceRatio: total > 0 ? (bidVol - askVol) / total : 0,
    topBid: parseFloat(data.bids[0][0]),
    topAsk: parseFloat(data.asks[0][0]),
    spread: parseFloat(data.asks[0][0]) - parseFloat(data.bids[0][0]),
  }
}

/* ────────── Ticker ────────── */

export async function fetchTicker() {
  const url = `${BASE}/fapi/v1/ticker/24hr?symbol=${SYMBOL}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Binance ticker ${res.status}`)
  const data = await res.json()
  return {
    price: parseFloat(data.lastPrice),
    change24h: parseFloat(data.priceChange),
    changePercent: parseFloat(data.priceChangePercent),
    high24h: parseFloat(data.highPrice),
    low24h: parseFloat(data.lowPrice),
    volume24h: parseFloat(data.volume),
  }
}

/* ────────── WebSocket 自动重连 ────────── */

const MAX_RECONNECT_DELAY = 30_000 // 最大30秒

/**
 * 带指数退避自动重连的 WebSocket 价格订阅
 * - 断开后自动重连，延迟从1秒指数增长到30秒
 * - 备用 REST 轮询每15秒
 */
export function subscribePrice(onPrice: (price: number) => void): () => void {
  let stop = false
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let ws: WebSocket | null = null
  let fallbackInterval: ReturnType<typeof setInterval> | null = null
  let retryDelay = 1_000

  function connect() {
    if (stop) return
    if (ws) { ws.close(); ws = null }

    ws = new WebSocket(`${WSS_BASE}/ws/${SYMBOL.toLowerCase()}@markPrice@1s`)

    ws.onmessage = (e) => {
      if (stop) return
      try {
        const data = JSON.parse(e.data)
        if (data.p) onPrice(parseFloat(data.p))
        retryDelay = 1_000 // 成功后重置重连延迟
      } catch { /* ignore */ }
    }

    ws.onclose = () => {
      if (stop) return
      // 指数退避重连
      reconnectTimer = setTimeout(() => {
        retryDelay = Math.min(retryDelay * 2, MAX_RECONNECT_DELAY)
        connect()
      }, retryDelay)
    }

    ws.onerror = () => {
      // onerror 后必然触发 onclose，由 onclose 负责重连
    }
  }

  function startFallback() {
    fallbackInterval = setInterval(async () => {
      if (stop) return
      try {
        const t = await fetchTicker()
        onPrice(t.price)
      } catch { /* ignore */ }
    }, 15_000)
  }

  // 优先走 WS，同时启动 REST 备用
  connect()
  startFallback()

  return () => {
    stop = true
    if (reconnectTimer) clearTimeout(reconnectTimer)
    if (fallbackInterval) clearInterval(fallbackInterval)
    if (ws) { ws.onclose = null; ws.onerror = null; ws.close() }
  }
}
