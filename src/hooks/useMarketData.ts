import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import type { Kline, IndicatorSnapshot, MarketRegime, QuantScore, StrategySignal, OrderBookSnapshot, MultiTimeframeEMA, AdaptiveStopLoss, EntryScore, EntryPlan, Timeframe } from '../types'
import { fetchKlines, fetchTicker, fetchOrderBook, fetchMultiTimeframeKlines, subscribePrice } from '../utils/binance'
import { getIndicatorSnapshot, determineRegime, calcQuantScore, generateSignal, generateBacktestData, getMultiTimeframeEMA, calcAdaptiveStopLoss, calcEntryScore, calcEntryPlan } from '../utils/indicators'

export interface MarketData {
  klines: Kline[]
  currentPrice: number
  ticker: { price: number; change24h: number; changePercent: number; high24h: number; low24h: number; volume24h: number } | null
  snap: IndicatorSnapshot | null
  regime: MarketRegime | null
  score: QuantScore | null
  signal: StrategySignal | null
  backtest: ReturnType<typeof generateBacktestData> | null
  orderBook: OrderBookSnapshot | null
  mtfEMA: MultiTimeframeEMA | null
  stopLoss: AdaptiveStopLoss | null
  entryScore: EntryScore | null
  entryPlan: EntryPlan | null
  timeframe: Timeframe          // ← 新增
  setTimeframe: (tf: Timeframe) => void  // ← 新增
  loading: boolean
  error: string | null
}

export function useMarketData(): MarketData {
  const [timeframe, setTimeframeState] = useState<Timeframe>('1h')
  const [klines, setKlines] = useState<Kline[]>([])
  const [currentPrice, setCurrentPrice] = useState<number>(0)
  const [ticker, setTicker] = useState<MarketData['ticker']>(null)
  const [orderBook, setOrderBook] = useState<OrderBookSnapshot | null>(null)
  const [mtfKlines, setMtfKlines] = useState<{ klines5m: Kline[]; klines15m: Kline[] } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const cleanupRef = useRef<(() => void) | null>(null)

  // setTimeframe 暴露给外部
  const setTimeframe = useCallback((tf: Timeframe) => {
    setTimeframeState(tf)
    setLoading(true)
  }, [])

  // 周期变化时重新加载K线
  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const [kData, tData, obData, mtfData] = await Promise.all([
          fetchKlines(timeframe),
          fetchTicker(),
          fetchOrderBook(),
          fetchMultiTimeframeKlines(),
        ])
        if (cancelled) return
        setKlines(kData)
        setCurrentPrice(tData.price)
        setTicker(tData)
        setOrderBook(obData)
        setMtfKlines(mtfData)
        setLoading(false)
      } catch (e) {
        if (!cancelled) { setError((e as Error).message); setLoading(false) }
      }
    }
    load()
    return () => { cancelled = true }
  }, [timeframe])

  // WebSocket 实时价格
  useEffect(() => {
    if (loading) return
    if (cleanupRef.current) cleanupRef.current()
    cleanupRef.current = subscribePrice((price) => setCurrentPrice(price))
    return () => { if (cleanupRef.current) cleanupRef.current() }
  }, [loading])

  // 订单簿轮询
  useEffect(() => {
    if (loading) return
    const interval = setInterval(async () => {
      try { setOrderBook(await fetchOrderBook()) } catch { /* silent */ }
    }, 30_000)
    return () => clearInterval(interval)
  }, [loading])

  // 计算指标
  const mtfEMA = mtfKlines
    ? getMultiTimeframeEMA(mtfKlines.klines5m, mtfKlines.klines15m)
    : null

  const snap = (klines.length >= 55)
    ? getIndicatorSnapshot(klines, orderBook, mtfEMA)
    : null

  const regime = snap ? determineRegime(snap) : null
  const score = snap ? calcQuantScore(snap) : null
  const signal = snap && score ? generateSignal(snap, regime!, score) : null

  const stopLoss = snap && regime
    ? calcAdaptiveStopLoss(snap.price, snap.atr14, snap.adx, regime, 'long')
    : null

  const entryScore = useMemo(() => {
    if (!snap || !regime || !signal || !score) return null
    if (signal.action !== 'BUY' && signal.action !== 'SELL') return null
    return calcEntryScore(snap, regime, signal, score)
  }, [snap, regime, signal, score])

  const entryPlan = useMemo(() => {
    if (!snap || !regime || !entryScore || !signal) return null
    if (signal.action !== 'BUY' && signal.action !== 'SELL') return null
    const direction = signal.action === 'BUY' ? 'long' : 'short'
    return calcEntryPlan(snap.price, snap.atr14, snap.adx, regime, direction, entryScore)
  }, [snap, regime, entryScore, signal])

  const backtest = useCallback(() => {
    return klines.length >= 60 ? generateBacktestData(klines) : null
  }, [klines])

  return {
    klines, currentPrice, ticker,
    orderBook, mtfEMA, stopLoss,
    snap, regime, score, signal,
    entryScore, entryPlan,
    timeframe, setTimeframe,
    backtest: backtest(),
    loading, error,
  }
}
