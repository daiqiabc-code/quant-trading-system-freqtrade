import React from 'react'
import type { MultiTimeframeEMA } from '../types'

interface Props {
  mtf: MultiTimeframeEMA | null
}

export default function EMAConfirmPanel({ mtf }: Props) {
  if (!mtf) {
    return (
      <div className="glass-card p-5">
        <h3 className="section-title">🔄 多时间框架EMA交叉</h3>
        <div className="text-sm text-gray-500 text-center py-6">加载5m/15m数据...</div>
      </div>
    )
  }

  const crossMap = {
    bullish: { label: '🐂 金叉', color: '#22c55e' },
    bearish: { label: '🐻 死叉', color: '#ef4444' },
    neutral: { label: '⚪ 未交叉', color: '#6b7280' },
  }

  const c5 = crossMap[mtf.cross5m]
  const c15 = crossMap[mtf.cross15m]

  // 综合判断
  let verdict: { label: string; color: string; desc: string }
  if (mtf.cross5m === 'bullish' && mtf.cross15m === 'bullish') {
    verdict = { label: '✅ 多周期看多', color: '#22c55e', desc: '5m + 15m 均金叉，强烈看多信号' }
  } else if (mtf.cross5m === 'bearish' && mtf.cross15m === 'bearish') {
    verdict = { label: '🔴 多周期看空', color: '#ef4444', desc: '5m + 15m 均死叉，强烈看空信号' }
  } else if (mtf.cross5m === 'bullish' || mtf.cross15m === 'bullish') {
    verdict = { label: '🟡 部分看多', color: '#f59e0b', desc: '一个周期金叉，方向待确认' }
  } else if (mtf.cross5m === 'bearish' || mtf.cross15m === 'bearish') {
    verdict = { label: '🟡 部分看空', color: '#f59e0b', desc: '一个周期死叉，方向待确认' }
  } else {
    verdict = { label: '⚪ 方向不明', color: '#6b7280', desc: '两周期均无明确交叉' }
  }

  return (
    <div className="glass-card p-5 animate-slide-up">
      <h3 className="section-title">🔄 多时间框架EMA交叉 · EMA 9/21</h3>

      {/* 综合判断 */}
      <div
        className="rounded-lg p-3 mb-3 text-center"
        style={{
          background: `${verdict.color}10`,
          border: `1px solid ${verdict.color}25`,
        }}
      >
        <div className="font-bold text-sm" style={{ color: verdict.color }}>{verdict.label}</div>
        <div className="text-[11px] text-gray-500 mt-0.5">{verdict.desc}</div>
      </div>

      {/* 5m */}
      <div className="rounded-lg p-3 mb-2" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-gray-400">5分钟</span>
          <span className="text-xs font-mono font-bold" style={{ color: c5.color }}>{c5.label}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <span className="text-gray-500">EMA9: </span>
            <span className="font-mono" style={{ color: mtf.ema9_5m > mtf.ema21_5m ? '#22c55e' : '#ef4444' }}>
              ${mtf.ema9_5m.toFixed(0)}
            </span>
          </div>
          <div>
            <span className="text-gray-500">EMA21: </span>
            <span className="font-mono" style={{ color: mtf.ema21_5m > mtf.ema9_5m ? '#22c55e' : '#ef4444' }}>
              ${mtf.ema21_5m.toFixed(0)}
            </span>
          </div>
        </div>
      </div>

      {/* 15m */}
      <div className="rounded-lg p-3" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)' }}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-gray-400">15分钟</span>
          <span className="text-xs font-mono font-bold" style={{ color: c15.color }}>{c15.label}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <span className="text-gray-500">EMA9: </span>
            <span className="font-mono" style={{ color: mtf.ema9_15m > mtf.ema21_15m ? '#22c55e' : '#ef4444' }}>
              ${mtf.ema9_15m.toFixed(0)}
            </span>
          </div>
          <div>
            <span className="text-gray-500">EMA21: </span>
            <span className="font-mono" style={{ color: mtf.ema21_15m > mtf.ema9_15m ? '#22c55e' : '#ef4444' }}>
              ${mtf.ema21_15m.toFixed(0)}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
