import React, { useMemo } from 'react'
import { useMarketData } from './hooks/useMarketData'
import { useAIEvolution } from './hooks/useAIEvolution'
import { TIMEFRAMES, type Timeframe } from './types'
import ErrorBoundary from './components/ErrorBoundary'
import KPIDisplay from './components/KPIDisplay'
import MarketRegimeGauge from './components/MarketRegimeGauge'
import ScorePanel from './components/ScorePanel'
import EntryDetailsPanel from './components/EntryDetailsPanel'
import BacktestPanel from './components/BacktestPanel'
import PriceChart from './components/PriceChart'
import BollingerPanel from './components/BollingerPanel'
import OrderBookSignal from './components/OrderBookSignal'
import EMAConfirmPanel from './components/EMAConfirmPanel'
import AdaptiveStopLossPanel from './components/AdaptiveStopLossPanel'
import AIEvolutionPanel from './components/AIEvolutionPanel'
import NotificationConfigPanel from './components/NotificationConfigPanel'
import AutoTradePanel from './components/AutoTradePanel'
import { calcV4Score } from './utils/indicators'

export default function App() {
  const {
    klines, currentPrice, ticker, snap, regime, score, signal,
    backtest, orderBook, mtfEMA, stopLoss,
    entryScore, entryPlan, loading, error,
    timeframe, setTimeframe,
  } = useMarketData()

  const { evolutionState, notifyResult, aiAdjustedPlan, clearNotify } = useAIEvolution(signal, entryPlan)

  const v4 = useMemo(() => {
    if (klines.length < 20) return null
    return calcV4Score(klines)
  }, [klines])

  const timeDistribution = useMemo(() => [
    { state: '牛市趋势', pct: 25, color: '#22c55e' },
    { state: '熊市趋势', pct: 20, color: '#ef4444' },
    { state: '震荡', pct: 45, color: '#f59e0b' },
    { state: '转折', pct: 10, color: '#6366f1' },
  ], [])

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-950">
        <div className="glass-card p-8 text-center max-w-md">
          <div className="text-4xl mb-4">⚠️</div>
          <h2 className="text-lg font-bold text-red-400 mb-2">数据加载失败</h2>
          <p className="text-sm text-gray-500 mb-4">{error}</p>
          <button
            className="px-4 py-2 bg-brand-600 rounded-lg text-sm font-medium hover:bg-brand-500 transition-colors"
            onClick={() => window.location.reload()}
          >
            重新加载
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-950">
      {/* Header */}
      <header className="border-b border-gray-800/60 backdrop-blur-sm sticky top-0 z-50 bg-gray-950/80">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-lg font-bold tracking-tight">
              <span className="text-brand-400">Market</span>
              <span className="text-gray-300">Regime</span>
            </span>
            <span className="hidden sm:inline text-[10px] text-gray-600 uppercase tracking-widest border border-gray-800 px-2 py-0.5 rounded">
              BTC 量化交易系统
            </span>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 text-xs text-gray-500">
            {/* 周期切换 */}
            <div className="hidden sm:flex items-center gap-0.5 bg-gray-900 rounded-lg p-0.5 border border-gray-800">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf.value}
                  className={`px-2 py-1 rounded-md text-[10px] font-semibold transition-all ${
                    timeframe === tf.value
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'text-gray-500 hover:text-gray-300'
                  }`}
                  onClick={() => setTimeframe(tf.value as Timeframe)}
                >
                  {tf.label}
                </button>
              ))}
            </div>
            <span className="hidden sm:inline text-gray-700">|</span>
            {loading ? (
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse-glow" />
                <span className="hidden sm:inline">加载中</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-green-400" />
                <span className="hidden sm:inline">实时</span>
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* KPI */}
        <ErrorBoundary><KPIDisplay price={currentPrice} ticker={ticker} loading={loading} /></ErrorBoundary>

        {/* 第一行：K线 + 状态/评分 */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-4">
          <div className="lg:col-span-2">
            <ErrorBoundary><PriceChart klines={klines} regime={regime} timeframe={timeframe} signal={signal} v4={v4} /></ErrorBoundary>
          </div>
          <div className="space-y-4">
            {snap && regime ? (
              <ErrorBoundary>
                <MarketRegimeGauge
                  regime={regime}
                  adx={snap.adx}
                  atrExpanding={snap.atrExpanding}
                  ema21={snap.ema21}
                  ema55={snap.ema55}
                />
              </ErrorBoundary>
            ) : (
              <div className="glass-card p-5">
                <h3 className="section-title">📊 市场状态</h3>
                <div className="text-sm text-gray-500 text-center py-6">
                  {loading ? '正在获取数据...' : '需要至少55根K线数据'}
                </div>
              </div>
            )}
            <ErrorBoundary><ScorePanel score={score} /></ErrorBoundary>
            <ErrorBoundary><BollingerPanel klines={klines} /></ErrorBoundary>
          </div>
        </div>

        {/* 第二行：6个信号面板（含 AI 进化 + 通知） */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-4">
          <ErrorBoundary><OrderBookSignal orderBook={orderBook} price={currentPrice} /></ErrorBoundary>
          <ErrorBoundary><EMAConfirmPanel mtf={mtfEMA} /></ErrorBoundary>
          <ErrorBoundary><AdaptiveStopLossPanel stopLoss={stopLoss} regime={regime} price={currentPrice} /></ErrorBoundary>
          <ErrorBoundary><EntryDetailsPanel entryPlan={aiAdjustedPlan ?? entryPlan} signal={signal} /></ErrorBoundary>
          <ErrorBoundary><AIEvolutionPanel /></ErrorBoundary>
          <ErrorBoundary><NotificationConfigPanel /></ErrorBoundary>
        </div>

        {/* 第三行：回测 + 历史分布 + 自动交易 + 核心思想 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
          <ErrorBoundary><BacktestPanel data={backtest} /></ErrorBoundary>
          <ErrorBoundary><AutoTradePanel signal={signal} entryPlan={aiAdjustedPlan ?? entryPlan} currentPrice={currentPrice} /></ErrorBoundary>
          <div className="glass-card p-5 animate-slide-up">
            <h3 className="section-title">📜 BTC 历史状态分布</h3>
            <div className="space-y-2.5 mb-3">
              {timeDistribution.map((t) => (
                <div key={t.state}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-gray-400">{t.state}</span>
                    <span className="font-mono font-medium" style={{ color: t.color }}>{t.pct}%</span>
                  </div>
                  <div className="h-2 bg-gray-800 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${t.pct}%`, background: t.color, opacity: 0.7 }} />
                  </div>
                </div>
              ))}
            </div>
            <div
              className="text-xs rounded-lg p-3 mt-2"
              style={{ background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.12)', color: '#f59e0b' }}
            >
              💡 真正赚钱的时间不到一半 — 大多数散户 100% 时间都在交易
            </div>
          </div>

          {/* 核心思想 + 升级路径 */}
          <div className="glass-card p-5 animate-slide-up">
            <h3 className="section-title">🧠 核心思想</h3>
            <div className="grid grid-cols-1 gap-3 mb-3">
              <div className="rounded-xl p-3" style={{ background: 'rgba(34,197,94,0.04)', border: '1px solid rgba(34,197,94,0.1)' }}>
                <div className="text-green-400 font-bold text-xs mb-1">✅ 机构做法</div>
                <div className="text-xs text-gray-400">先判断市场 → 再选择策略</div>
              </div>
              <div className="rounded-xl p-3" style={{ background: 'rgba(239,68,68,0.04)', border: '1px solid rgba(239,68,68,0.1)' }}>
                <div className="text-red-400 font-bold text-xs mb-1">❌ 散户做法</div>
                <div className="text-xs text-gray-400">无论什么市场都用同一套策略</div>
              </div>
            </div>

            {/* 升级路径 */}
            <div
              className="rounded-lg p-3"
              style={{ background: 'rgba(99,102,241,0.06)', border: '1px solid rgba(99,102,241,0.15)' }}
            >
              <div className="text-indigo-400 font-bold text-xs mb-2">🚀 升级路径</div>
              <div className="space-y-1.5 text-[11px] text-gray-400">
                <div>① 订单簿不平衡 → Depth Imbalance</div>
                <div>② 多时间框架EMA9-21 → 5m/15m交叉确认</div>
                <div>③ 自适应止损 → ATR+ADX动态调整</div>
                <div className="text-indigo-400 font-semibold pt-1">④ 下一步：Freqtrade 自动交易</div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="text-center py-6 mt-4">
          <div className="text-xs text-gray-600">
            Market Regime Quant Trading System · 数据来源: Binance USDⓈ-M Futures · AI 进化引擎 · 微信通知 · 仅供学习参考
          </div>
        </footer>

        {/* 通知推送浮动提示 */}
        {notifyResult && (
          <div
            className="fixed bottom-6 right-6 z-50 text-xs rounded-lg px-4 py-3 shadow-lg animate-slide-up max-w-xs"
            style={{
              background: notifyResult.ok ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)',
              border: `1px solid ${notifyResult.ok ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`,
              color: notifyResult.ok ? '#22c55e' : '#ef4444',
              backdropFilter: 'blur(12px)',
            }}
          >
            <div className="flex items-center gap-2">
              <span>{notifyResult.ok ? '✅' : '❌'}</span>
              <span>{notifyResult.msg}</span>
              <button
                className="ml-2 text-gray-500 hover:text-gray-300"
                onClick={clearNotify}
              >
                ✕
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
