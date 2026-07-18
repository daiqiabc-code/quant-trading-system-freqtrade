import React, { useState, useEffect } from 'react'
import { getEvolutionState, getAIHint } from '../utils/aiEvolution'
import type { EvolutionState } from '../utils/aiEvolution'

// 重新导出类型供外部使用
export type { EvolutionState }

export default function AIEvolutionPanel() {
  const [state, setState] = useState<ReturnType<typeof getEvolutionState> | null>(null)
  const [hint, setHint] = useState<ReturnType<typeof getAIHint> | null>(null)

  useEffect(() => {
    setState(getEvolutionState())
    setHint(getAIHint())
    const interval = setInterval(() => {
      setState(getEvolutionState())
      setHint(getAIHint())
    }, 5000)
    return () => clearInterval(interval)
  }, [])

  const stageColors: Record<string, string> = {
    embryonic: { color: '#6b7280', label: '🧪 胚胎期' },
    juvenile: { color: '#f59e0b', label: '🌱 成长期' },
    mature: { color: '#22c55e', label: '🌳 成熟期' },
  }
  const sc = state ? stageColors[state.stage] || stageColors.embryonic : stageColors.embryonic
  const winRate = hint?.winRate ?? 'N/A'

  return (
    <div className="glass-card p-5 animate-slide-up">
      <h3 className="section-title">🤖 AI 进化引擎</h3>

      {/* 发育阶段 */}
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-bold" style={{ color: sc.color }}>{sc.label}</span>
        <span className="text-[10px] text-gray-500">信号数: {state?.signalCount ?? 0}</span>
      </div>

      {/* 战绩 */}
      <div className="grid grid-cols-3 gap-2 mb-3">
        <div className="bg-gray-800/40 rounded-lg p-2 text-center">
          <div className="text-[10px] text-gray-500">胜</div>
          <div className="font-mono font-bold text-sm text-green-400">{hint?.wins ?? 0}</div>
        </div>
        <div className="bg-gray-800/40 rounded-lg p-2 text-center">
          <div className="text-[10px] text-gray-500">负</div>
          <div className="font-mono font-bold text-sm text-red-400">{hint?.losses ?? 0}</div>
        </div>
        <div className="bg-gray-800/40 rounded-lg p-2 text-center">
          <div className="text-[10px] text-gray-500">胜率</div>
          <div className="font-mono font-bold text-sm" style={{ color: parseFloat(winRate) > 50 ? '#22c55e' : '#ef4444' }}>
            {winRate}%
          </div>
        </div>
      </div>

      {/* 进化权重 */}
      {state && (
        <div className="mb-3">
          <div className="text-[10px] text-gray-500 mb-1.5 font-semibold">🧬 动态权重</div>
          <div className="space-y-1">
            <WeightBar label="市场状态" current={state.weights.regimeWeight} max={40} defaultVal={30} color="#6366f1" />
            <WeightBar label="订单簿" current={state.weights.orderBookWeight} max={30} defaultVal={20} color="#3b82f6" />
            <WeightBar label="MTF-EMA" current={state.weights.mtfWeight} max={25} defaultVal={15} color="#06b6d4" />
            <WeightBar label="量化评分" current={state.weights.quantWeight} max={30} defaultVal={20} color="#8b5cf6" />
            <WeightBar label="波动率" current={state.weights.atrWeight} max={25} defaultVal={15} color="#a78bfa" />
          </div>
        </div>
      )}

      {/* 最佳策略 */}
      {hint && (
        <div className="text-[11px] text-gray-500 text-center">
          最优策略: {hint.topStrategy} · 总P&L: {state ? state.totalPnl.toFixed(1) : '0'}%
        </div>
      )}

      {/* 进化进度条 */}
      {state && state.stage !== 'mature' && (
        <div className="mt-2">
          <div className="flex justify-between text-[9px] text-gray-600 mb-1">
            <span>🧪 胚胎</span>
            <span>🌱 成长</span>
            <span>🌳 成熟</span>
          </div>
          <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${Math.min(100, (state.signalCount / 20) * 100)}%`,
                background: 'linear-gradient(90deg, #6b7280, #f59e0b, #22c55e)',
              }}
            />
          </div>
        </div>
      )}
    </div>
  )
}

function WeightBar({ label, current, max, defaultVal, color }: {
  label: string; current: number; max: number; defaultVal: number; color: string
}) {
  const pct = (current / max) * 100
  const isUp = current > defaultVal
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] text-gray-500 w-14 shrink-0">{label}</span>
      <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="font-mono text-[10px] w-6 text-right" style={{ color }}>{current}</span>
      <span className="text-[8px]" style={{ color: isUp ? '#22c55e' : '#ef4444' }}>
        {isUp ? '▲' : '▼'}
      </span>
    </div>
  )
}
