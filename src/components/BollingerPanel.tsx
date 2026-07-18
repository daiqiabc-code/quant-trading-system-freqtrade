import { useMemo } from 'react'
import type { Kline, V4ScoreResult, BBStage, V4TradeRecord } from '../types'
import { STAGE_COLORS, STAGE_LABELS } from '../types'
import { calcV4Score } from '../utils/indicators'

interface Props {
  klines: Kline[]
}

function ScoreBar({ value, label, max = 20 }: { value: number; label: string; max?: number }) {
  const pct = Math.min((value / max) * 100, 100)
  const color = value >= 15 ? '#22c55e' : value >= 8 ? '#f59e0b' : '#6b7280'
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] text-gray-500 w-14 shrink-0">{label}</span>
      <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
      <span className="text-[10px] font-mono font-bold tabular-nums w-4 text-right" style={{ color }}>{value}</span>
    </div>
  )
}

export default function BollingerPanel({ klines }: Props) {
  const v4 = useMemo(() => (klines.length >= 20 ? calcV4Score(klines) : null), [klines])

  if (!v4) {
    return (
      <div className="glass-card p-5">
        <h3 className="section-title">📐 Bollinger V4</h3>
        <div className="text-xs text-gray-500 text-center py-4">需要至少 20 根 K线</div>
      </div>
    )
  }

  const scoreColor = v4.total >= 85 ? '#22c55e' : v4.total >= 70 ? '#f59e0b' : '#6b7280'
  const stageColor = STAGE_COLORS[v4.stage]

  return (
    <div className="glass-card p-5 animate-slide-up">
      <div className="flex items-center justify-between mb-3">
        <h3 className="section-title mb-0">📐 Bollinger V4</h3>
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold font-mono tabular-nums" style={{ color: scoreColor }}>{v4.total}</span>
          <span className="text-[10px] text-gray-600">/100</span>
        </div>
      </div>

      {/* 阶段 */}
      <div className="flex items-center gap-2 mb-3 p-2 rounded-lg" style={{ background: `${stageColor}10`, border: `1px solid ${stageColor}20` }}>
        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: stageColor }} />
        <span className="text-xs font-medium" style={{ color: stageColor }}>{STAGE_LABELS[v4.stage]}</span>
        {v4.allowTrade && <span className="text-[10px] ml-auto text-green-500 font-bold">🟢 买点信号</span>}
      </div>

      {/* 评分详情 */}
      <div className="space-y-1 mb-3">
        {([
          ['widthLow', 'BW低位'],
          ['widthExpanding', 'BW扩张'],
          ['midSlope', '中轨斜率'],
          ['bandDirection', '布林方向'],
          ['upperBreak', '上轨突破'],
          ['pullbackSuccess', '回踩确认'],
          ['newHigh', '创新高'],
          ['atrNormal', 'ATR正常'],
        ] as const).map(([key, label]) => (
          <ScoreBar key={key} value={v4.breakdown[key]} label={label} />
        ))}
      </div>

      {/* 入场信号 */}
      {v4.allowTrade && v4.entry && (
        <div className="p-3 rounded-lg mb-2" style={{ background: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.15)' }}>
          <div className="flex items-center gap-1.5 mb-2">
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
            <span className="text-xs font-bold text-green-400">入场计划</span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-[11px]">
            <div className="bg-green-900/20 rounded p-2 text-center">
              <div className="text-gray-500 mb-0.5">入场</div>
              <div className="font-bold text-green-400 font-mono">{v4.entry.toFixed(0)}</div>
            </div>
            <div className="bg-red-900/20 rounded p-2 text-center">
              <div className="text-gray-500 mb-0.5">止损</div>
              <div className="font-bold text-red-400 font-mono">{v4.stopLoss?.toFixed(0) || '-'}</div>
            </div>
            <div className="bg-blue-900/20 rounded p-2 text-center">
              <div className="text-gray-500 mb-0.5">止盈</div>
              <div className="font-bold text-blue-400 font-mono">{v4.takeProfit?.toFixed(0) || '-'}</div>
            </div>
          </div>
        </div>
      )}

      {/* 说明 */}
      <div className="text-[10px] text-gray-600 mt-2 leading-relaxed">
        <div>85+ 分允许交易 · 首次突破→回踩→再创新高买入</div>
        <div>ATR={v4.currentATR.toFixed(0)} · BWidth={(v4.breakdown.widthLow > 0 ? '低位' : '正常')}</div>
      </div>
    </div>
  )
}
