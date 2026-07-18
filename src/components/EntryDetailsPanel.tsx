import React from 'react'
import type { EntryPlan, StrategySignal } from '../types'

interface Props {
  entryPlan: EntryPlan | null
  signal: StrategySignal | null
}

function fmt(n: number, digits = 2): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

const levelColors = {
  excellent: { color: '#22c55e', label: '🌟 极佳入场机会', bg: 'rgba(34,197,94,0.08)', border: 'rgba(34,197,94,0.25)' },
  good: { color: '#4ade80', label: '✅ 良好入场机会', bg: 'rgba(74,222,128,0.06)', border: 'rgba(74,222,128,0.2)' },
  fair: { color: '#f59e0b', label: '⚠️ 一般入场机会', bg: 'rgba(245,158,11,0.06)', border: 'rgba(245,158,11,0.2)' },
  poor: { color: '#ef4444', label: '🚫 较差入场机会', bg: 'rgba(239,68,68,0.06)', border: 'rgba(239,68,68,0.2)' },
}

export default function EntryDetailsPanel({ entryPlan, signal }: Props) {
  const isActionable = signal && (signal.action === 'BUY' || signal.action === 'SELL')

  if (!isActionable || !entryPlan) {
    const isHold = signal?.action === 'HOLD'
    const isWait = signal?.action === 'WAIT'
    const reason = signal?.reason ?? ''
    // 从 reason 中提取调试信息（"缺: ..." 后面的内容）
    const debugMatch = reason.match(/缺:\s*(.+)$/)
    const debugInfo = debugMatch ? debugMatch[1] : ''

    return (
      <div className="glass-card p-5">
        <h3 className="section-title">🎯 入场计划</h3>
        <div className="text-center py-4">
          <div className={`text-sm font-semibold mb-2 ${isHold ? 'text-amber-400' : 'text-gray-400'}`}>
            {isHold ? '⛔ 震荡市 — 禁止交易' : isWait ? '⏳ 信号不足' : '⏳ 等待数据...'}
          </div>
          {debugInfo && (
            <div
              className="text-[10px] font-mono leading-relaxed px-2 py-2 rounded-lg"
              style={{
                background: 'rgba(245,158,11,0.05)',
                border: '1px solid rgba(245,158,11,0.1)',
                color: '#f59e0b',
              }}
            >
              🧐 缺: {debugInfo}
            </div>
          )}
          {isHold && !debugInfo && (
            <div className="text-[11px] text-gray-600">等待趋势形成再入场</div>
          )}
          {isWait && !debugInfo && (
            <div className="text-[11px] text-gray-600">等待更多确认信号</div>
          )}
        </div>
      </div>
    )
  }

  const sc = entryPlan.score
  const lc = levelColors[sc.level]
  const tpColor = entryPlan.direction === 'long' ? '#22c55e' : '#ef4444'

  return (
    <div className="glass-card p-5 animate-slide-up">
      <h3 className="section-title">
        🎯 入场计划 &middot; {entryPlan.direction === 'long' ? '做多' : '做空'}
      </h3>

      {/* 评分环形 + 等级 */}
      <div className="flex items-center gap-4 mb-4">
        <div className="relative w-20 h-20 shrink-0">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 80 80">
            <circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="5" />
            <circle cx="40" cy="40" r="34" fill="none" stroke={lc.color} strokeWidth="5"
              strokeDasharray={`${(sc.total / 100) * 214} 214`} strokeLinecap="round" className="transition-all duration-700" />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-lg font-bold font-mono" style={{ color: lc.color }}>{sc.total}</span>
          </div>
        </div>
        <div>
          <div className="font-bold text-sm mb-0.5" style={{ color: lc.color }}>{lc.label}</div>
          <div className="text-[10px] text-gray-500 font-mono">{sc.breakdown}</div>
        </div>
      </div>

      {/* 入场价格 */}
      <div
        className="rounded-lg p-3 mb-3"
        style={{ background: lc.bg, border: `1px solid ${lc.border}` }}
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs text-gray-400">入场点</span>
          <span className="font-mono font-bold text-lg" style={{ color: lc.color }}>
            ${fmt(entryPlan.entryPrice)}
          </span>
        </div>
        <div className="text-[10px] text-gray-500">建议挂单价: {entryPlan.entrySlippage}</div>
        <div className="text-[10px] text-gray-500 mt-0.5">仓位: {entryPlan.positionSize}</div>
      </div>

      {/* 止损 */}
      <div className="grid grid-cols-3 gap-2 mb-3">
        <div className="bg-gray-800/40 rounded-lg p-2.5 text-center">
          <div className="text-[10px] text-gray-500 mb-0.5">🛑 止损</div>
          <div className="font-mono font-bold text-sm text-red-400">${fmt(entryPlan.stopLoss)}</div>
          <div className="text-[10px] text-red-400/60">-{entryPlan.stopLossPercent.toFixed(2)}%</div>
        </div>
        <div className="col-span-2 bg-gray-800/40 rounded-lg p-2.5 flex items-center">
          <div className="text-[10px] text-gray-500 leading-relaxed">{entryPlan.stopLossReason}</div>
        </div>
      </div>

      {/* 3档止盈 */}
      <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-2 font-semibold">🎯 止盈目标</div>
      <div className="grid grid-cols-3 gap-2 mb-3">
        {[
          { label: 'TP1', price: entryPlan.takeProfit1, pct: entryPlan.takeProfit1Percent, rr: entryPlan.riskReward1, size: '50%' },
          { label: 'TP2', price: entryPlan.takeProfit2, pct: entryPlan.takeProfit2Percent, rr: entryPlan.riskReward2, size: '30%' },
          { label: 'TP3', price: entryPlan.takeProfit3, pct: entryPlan.takeProfit3Percent, rr: entryPlan.riskReward3, size: '20%' },
        ].map((tp) => (
          <div key={tp.label} className="bg-gray-800/30 rounded-lg p-2 text-center">
            <div className="text-[10px] text-gray-500 font-semibold">{tp.label}</div>
            <div className="font-mono font-bold text-xs" style={{ color: tpColor }}>
              ${fmt(tp.price)}
            </div>
            <div className="text-[10px]" style={{ color: tpColor, opacity: 0.7 }}>
              +{tp.pct.toFixed(1)}%
            </div>
            <div className="text-[9px] text-gray-600">R:R {tp.rr.toFixed(1)}</div>
            <div className="text-[9px] text-gray-600">仓 {tp.size}</div>
          </div>
        ))}
      </div>

      {/* 综合 R:R */}
      <div
        className="text-xs rounded-lg p-2.5 text-center font-semibold"
        style={{
          background: entryPlan.riskReward3 >= 2 ? 'rgba(34,197,94,0.06)' : 'rgba(245,158,11,0.06)',
          border: `1px solid ${entryPlan.riskReward3 >= 2 ? 'rgba(34,197,94,0.15)' : 'rgba(245,158,11,0.15)'}`,
          color: entryPlan.riskReward3 >= 2 ? '#22c55e' : '#f59e0b',
        }}
      >
        R:R 1: 1.5({entryPlan.riskReward1.toFixed(1)}) / 3x({entryPlan.riskReward2.toFixed(1)}) / 5x({entryPlan.riskReward3.toFixed(1)})
      </div>
    </div>
  )
}
