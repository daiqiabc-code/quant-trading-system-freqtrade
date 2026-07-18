import React, { useRef, useEffect, useMemo } from 'react'
import { createChart, type IChartApi, type ISeriesApi, ColorType, LineStyle } from 'lightweight-charts'
import type { Kline, StrategySignal, V4ScoreResult, BBStage } from '../types'
import { STAGE_COLORS } from '../types'
import { calcEMA, calcBollingerBands, detectBBStage } from '../utils/indicators'

interface Props {
  klines: Kline[]
  regime: string | null
  timeframe?: string
  signal?: StrategySignal | null
  v4?: V4ScoreResult | null
}

export default function PriceChart({ klines, regime, timeframe = '1h', signal, v4 }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const ema21Ref = useRef<ISeriesApi<'Line'> | null>(null)
  const ema55Ref = useRef<ISeriesApi<'Line'> | null>(null)
  const bbUpperRef = useRef<ISeriesApi<'Line'> | null>(null)
  const bbMiddleRef = useRef<ISeriesApi<'Line'> | null>(null)
  const bbLowerRef = useRef<ISeriesApi<'Line'> | null>(null)
  const chartCreated = useRef(false)
  const lastSignalRef = useRef<string>('')

  const candleData = useMemo(() => klines.map((k) => ({
    time: (k.time / 1000) as any,
    open: k.open, high: k.high, low: k.low, close: k.close,
  })), [klines])

  const closes = useMemo(() => klines.map((k) => k.close), [klines])

  const ema21Data = useMemo(() => {
    const ema = calcEMA(closes, 21)
    return klines.map((k, i) => ({ time: (k.time / 1000) as any, value: ema[i] })).filter((d) => !isNaN(d.value))
  }, [klines, closes])

  const ema55Data = useMemo(() => {
    const ema = calcEMA(closes, 55)
    return klines.map((k, i) => ({ time: (k.time / 1000) as any, value: ema[i] })).filter((d) => !isNaN(d.value))
  }, [klines, closes])

  // BBands
  const bbResult = useMemo(() => calcBollingerBands(closes), [closes])
  const bbData = useMemo(() => {
    const u: { time: any; value: number }[] = []
    const m: { time: any; value: number }[] = []
    const l: { time: any; value: number }[] = []
    klines.forEach((k, i) => {
      const t = (k.time / 1000) as any
      if (bbResult.upper[i] !== null) u.push({ time: t, value: bbResult.upper[i]! })
      if (bbResult.middle[i] !== null) m.push({ time: t, value: bbResult.middle[i]! })
      if (bbResult.lower[i] !== null) l.push({ time: t, value: bbResult.lower[i]! })
    })
    return { upper: u, middle: m, lower: l }
  }, [klines, bbResult])

  const bbStage = v4?.stage || (klines.length >= 20 ? detectBBStage(bbResult, closes, klines.length - 1) : 'neutral')
  const bbColor = STAGE_COLORS[bbStage as BBStage] || '#6b7280'

  const borderColor = useMemo(() => {
    switch (regime) {
      case 'bull_trend': return '#22c55e'
      case 'bear_trend': return '#ef4444'
      case 'range': return '#f59e0b'
      case 'transition': return '#6366f1'
      default: return '#3b82f6'
    }
  }, [regime])

  // 创建图表 (一次)
  useEffect(() => {
    if (!containerRef.current || chartCreated.current) return
    const chart = createChart(containerRef.current, {
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: '#6b7280', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
      grid: { vertLines: { color: 'rgba(255,255,255,0.04)' }, horzLines: { color: 'rgba(255,255,255,0.04)' } },
      crosshair: { mode: 0, vertLine: { color: 'rgba(255,255,255,0.15)', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#1f2937' }, horzLine: { color: 'rgba(255,255,255,0.15)', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#1f2937' } },
      rightPriceScale: { borderColor: 'rgba(255,255,255,0.06)', scaleMargins: { top: 0.05, bottom: 0.15 } },
      timeScale: { borderColor: 'rgba(255,255,255,0.06)', timeVisible: false, secondsVisible: false },
      width: containerRef.current.clientWidth || 600, height: 480,
    })
    chartRef.current = chart

    candleSeriesRef.current = chart.addCandlestickSeries({ upColor: '#22c55e', downColor: '#ef4444', borderUpColor: '#22c55e', borderDownColor: '#ef4444', wickUpColor: '#22c55e', wickDownColor: '#ef4444' })

    // BBands
    bbUpperRef.current = chart.addLineSeries({ color: '#22c55e', lineWidth: 1, priceLineVisible: false, lastValueVisible: false, title: 'BB-Upper' })
    bbMiddleRef.current = chart.addLineSeries({ color: '#eab308', lineWidth: 1, priceLineVisible: false, lastValueVisible: false, title: 'BB-Mid' })
    bbLowerRef.current = chart.addLineSeries({ color: '#22c55e', lineWidth: 1, priceLineVisible: false, lastValueVisible: false, title: 'BB-Lower' })

    ema21Ref.current = chart.addLineSeries({ color: '#6366f1', lineWidth: 2, priceLineVisible: false, lastValueVisible: true, title: 'EMA21' })
    ema55Ref.current = chart.addLineSeries({ color: '#f59e0b', lineWidth: 2, priceLineVisible: false, lastValueVisible: true, title: 'EMA55' })

    chartCreated.current = true
    const handleResize = () => { if (containerRef.current && chartRef.current) chartRef.current.applyOptions({ width: containerRef.current.clientWidth }) }
    window.addEventListener('resize', handleResize)
    return () => { window.removeEventListener('resize', handleResize); chart.remove(); chartCreated.current = false }
  }, [])

  // 数据更新
  useEffect(() => { if (candleSeriesRef.current && candleData.length > 0) { try { candleSeriesRef.current.setData(candleData as any) } catch { /* */ } } }, [candleData])
  useEffect(() => { if (ema21Ref.current && ema21Data.length > 0) { try { ema21Ref.current.setData(ema21Data as any) } catch { /* */ } } }, [ema21Data])
  useEffect(() => { if (ema55Ref.current && ema55Data.length > 0) { try { ema55Ref.current.setData(ema55Data as any) } catch { /* */ } } }, [ema55Data])

  // BBands 更新 + 动态颜色
  useEffect(() => {
    if (bbUpperRef.current && bbData.upper.length > 0) {
      try { bbUpperRef.current.setData(bbData.upper as any); bbUpperRef.current.applyOptions({ color: bbColor }) } catch { /* */ }
    }
    if (bbLowerRef.current && bbData.lower.length > 0) {
      try { bbLowerRef.current.setData(bbData.lower as any); bbLowerRef.current.applyOptions({ color: bbColor }) } catch { /* */ }
    }
    if (bbMiddleRef.current && bbData.middle.length > 0) {
      try { bbMiddleRef.current.setData(bbData.middle as any) } catch { /* */ }
    }
  }, [bbData, bbColor])

  // 信号标记
  useEffect(() => {
    const series = candleSeriesRef.current
    if (!series || candleData.length === 0) return

    const markers: any[] = []

    // Existing regime signal
    if (signal && (signal.action === 'BUY' || signal.action === 'SELL')) {
      const lastBar = candleData[candleData.length - 1]
      const isBuy = signal.action === 'BUY'
      markers.push({
        time: lastBar.time,
        position: isBuy ? 'belowBar' : 'aboveBar',
        color: isBuy ? '#22c55e' : '#ef4444',
        shape: isBuy ? 'arrowUp' : 'arrowDown',
        text: isBuy ? `🟢 BUY` : `🔴 SELL`,
      })
    }

    // V4 buy signal
    if (v4?.allowTrade && v4.entry) {
      const lastBar = candleData[candleData.length - 1]
      markers.push({
        time: lastBar.time,
        position: 'belowBar',
        color: '#a855f7',
        shape: 'arrowUp',
        text: `V4 ${v4.entry.toFixed(0)}`,
      })
    }

    series.setMarkers(markers)
  }, [candleData, signal, v4])

  return (
    <div className="glass-card p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="section-title mb-0">📈 BTC/USDT {timeframe} · EMA21/55 + BB(20,2)</h3>
        <div className="flex items-center gap-2">
          {regime && (
            <div className="text-[10px] font-mono font-semibold px-2 py-1 rounded-md"
              style={{ background: `${borderColor}15`, border: `1px solid ${borderColor}30`, color: borderColor }}>
              {regime === 'bull_trend' ? '⬆' : regime === 'bear_trend' ? '⬇' : regime === 'range' ? '⟷' : '⟳'}
            </div>
          )}
          {v4 && (
            <div className="text-[10px] font-mono font-semibold px-2 py-1 rounded-md"
              style={{ background: `${bbColor}15`, border: `1px solid ${bbColor}30`, color: bbColor }}>
              V4 {v4.total}
            </div>
          )}
        </div>
      </div>
      <div ref={containerRef} style={{ width: '100%', height: 480 }} />
    </div>
  )
}
