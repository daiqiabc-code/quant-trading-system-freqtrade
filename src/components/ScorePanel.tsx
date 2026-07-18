import React from 'react'
import type { QuantScore } from '../types'

interface Props {
  score: QuantScore | null
}

export default function ScorePanel({ score }: Props) {
  if (!score) return null

  const level = score.total >= 80 ? 'high' : score.total >= 60 ? 'medium' : 'low'
  const levelColor = level === 'high' ? '#22c55e' : level === 'medium' ? '#f59e0b' : '#ef4444'
  const levelText = level === 'high' ? '✅ 允许开仓' : level === 'medium' ? '⚠️ 轻仓' : '🚫 禁止交易'

  const segments = [
    { label: '趋势强度', value: score.trendStrength, max: 40, color: '#6366f1' },
    { label: '方向一致性', value: score.directionAlignment, max: 30, color: '#3b82f6' },
    { label: '波动扩张', value: score.volatilityExpansion, max: 20, color: '#06b6d4' },
    { label: '成交量', value: score.volumeScore, max: 10, color: '#8b5cf6' },
  ]

  return (
    <div className="glass-card p-5">
      <h3 className="section-title">📈 量化评分 Quant Score</h3>

      {/* 总分 */}
      <div className="flex items-center justify-center mb-4">
        <div className="relative w-28 h-28">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
            <circle
              cx="60" cy="60" r="50"
              fill="none"
              stroke={levelColor}
              strokeWidth="8"
              strokeDasharray={`${(score.total / 100) * 314} 314`}
              strokeLinecap="round"
              className="transition-all duration-700"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-3xl font-bold font-mono" style={{ color: levelColor }}>
              {score.total.toFixed(0)}
            </span>
            <span className="text-[10px] text-gray-500">/ 100</span>
          </div>
        </div>
      </div>

      {/* 等级标签 */}
      <div
        className="text-center text-xs font-semibold mb-4 px-3 py-1.5 rounded-lg inline-block mx-auto"
        style={{
          background: `${levelColor}15`,
          border: `1px solid ${levelColor}30`,
          color: levelColor,
          display: 'block',
          width: 'fit-content',
        }}
      >
        {levelText}
      </div>

      {/* 分项进度条 */}
      <div className="space-y-2.5 mt-3">
        {segments.map((seg) => (
          <div key={seg.label}>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-gray-400">{seg.label}</span>
              <span className="font-mono font-medium" style={{ color: seg.color }}>
                {seg.value.toFixed(0)}/{seg.max}
              </span>
            </div>
            <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${(seg.value / seg.max) * 100}%`,
                  background: seg.color,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
