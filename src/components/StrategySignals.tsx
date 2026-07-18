import React from 'react'
import type { StrategySignal, IndicatorSnapshot } from '../types'

interface Props {
  signal: StrategySignal | null
  snap: IndicatorSnapshot | null
}

const actionConfig = {
  BUY: { emoji: '🟢', color: '#22c55e', bg: 'rgba(34,197,94,0.1)', label: '买入' },
  SELL: { emoji: '🔴', color: '#ef4444', bg: 'rgba(239,68,68,0.1)', label: '卖出/做空' },
  HOLD: { emoji: '🟡', color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', label: '持仓/空仓观望' },
  WAIT: { emoji: '🟣', color: '#6366f1', bg: 'rgba(99,102,241,0.1)', label: '等待' },
}

export default function StrategySignals({ signal, snap }: Props) {
  if (!signal || !snap) {
    return (
      <div className="glass-card p-5">
        <h3 className="section-title">🎯 策略信号 Strategy Signal</h3>
        <div className="text-sm text-gray-500 text-center py-6">等待数据加载完成...</div>
      </div>
    )
  }

  const ac = actionConfig[signal.action]
  const confColor = signal.confidence === 'high' ? '#22c55e' : signal.confidence === 'medium' ? '#f59e0b' : '#ef4444'

  return (
    <div className="glass-card p-5 animate-slide-up">
      <h3 className="section-title">🎯 策略信号 Strategy Signal</h3>

      {/* 行动按钮 */}
      <div className="flex items-center gap-3 mb-4">
        <div
          className="text-2xl font-bold font-mono px-4 py-2 rounded-xl"
          style={{
            background: ac.bg,
            border: `2px solid ${ac.color}40`,
            color: ac.color,
          }}
        >
          {ac.emoji} {ac.label}
        </div>
        <div className="text-xs text-gray-500">
          置信度
          <div
            className="font-semibold text-sm"
            style={{ color: confColor }}
          >
            {signal.confidence === 'high' ? '高' : signal.confidence === 'medium' ? '中' : '低'}
          </div>
        </div>
      </div>

      {/* 理由 */}
      <div
        className="text-sm rounded-lg p-3 mb-3"
        style={{
          background: 'rgba(255,255,255,0.03)',
          border: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        <div className="text-gray-300 leading-relaxed">{signal.reason}</div>
      </div>

      {/* 杠杆提示 */}
      <div
        className="flex items-center gap-2 text-xs rounded-lg px-3 py-2"
        style={{
          background: signal.allowLeverage ? 'rgba(34,197,94,0.06)' : 'rgba(239,68,68,0.06)',
          border: `1px solid ${signal.allowLeverage ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)'}`,
          color: signal.allowLeverage ? '#22c55e' : '#ef4444',
        }}
      >
        <span className="font-semibold">杠杆:</span>
        {signal.allowLeverage ? '✅ 允许使用杠杆' : '🚫 禁止使用杠杆'}
      </div>
    </div>
  )
}
