import React from 'react'
import type { MarketRegime } from '../types'
import { REGIME_MAP } from '../types'

interface Props {
  regime: MarketRegime | null
  adx: number
  atrExpanding: boolean
  ema21: number
  ema55: number
}

const regimeOrder: MarketRegime[] = ['bull_trend', 'bear_trend', 'range', 'transition']

export default function MarketRegimeGauge({ regime, adx, atrExpanding, ema21, ema55 }: Props) {
  const current = regime ? REGIME_MAP[regime] : null

  return (
    <div className="glass-card p-5">
      <h3 className="section-title">📊 市场状态 Market Regime</h3>

      {/* 状态选择器 */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {regimeOrder.map((key) => {
          const r = REGIME_MAP[key]
          const active = regime === key
          return (
            <div
              key={key}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-300"
              style={{
                background: active ? r.borderColor : 'rgba(255,255,255,0.03)',
                border: `1px solid ${active ? r.color : 'rgba(255,255,255,0.06)'}`,
                color: active ? r.color : 'rgba(255,255,255,0.3)',
              }}
            >
              {r.label}
            </div>
          )
        })}
      </div>

      {/* 当前状态卡片 */}
      {current && (
        <div
          className="rounded-xl p-4 mb-4 animate-slide-up"
          style={{
            background: current.bgColor,
            border: `1px solid ${current.borderColor}`,
          }}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-lg font-bold" style={{ color: current.color }}>
              {current.label}
            </span>
            <span className="text-xs font-mono opacity-60">{current.description}</span>
          </div>
          <p className="text-sm text-gray-400">{current.strategy}</p>
        </div>
      )}

      {/* 指标详情 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <IndicatorBox label="ADX(14)" value={adx.toFixed(1)} threshold={25} inverse={false} />
        <IndicatorBox label="ATR 扩张" value={atrExpanding ? '✓ 是' : '✗ 否'} threshold={0} inverse={false} isBool />
        <IndicatorBox label="EMA21" value={ema21.toFixed(0)} threshold={ema55} inverse={false} />
        <IndicatorBox label="EMA55" value={ema55.toFixed(0)} threshold={ema21} inverse={false} />
      </div>
    </div>
  )
}

function IndicatorBox({
  label, value, threshold, inverse, isBool,
}: {
  label: string; value: string; threshold: number; inverse: boolean; isBool?: boolean
}) {
  let good: boolean
  if (isBool) {
    good = value.includes('✓')
  } else if (label === 'ADX(14)') {
    good = parseFloat(value) > threshold
  } else if (label === 'ATR 扩张') {
    good = value.includes('✓')
  } else if (label === 'EMA21') {
    good = parseFloat(value) > threshold
  } else {
    good = parseFloat(value) > threshold
  }

  return (
    <div className="bg-gray-800/40 rounded-lg p-2.5">
      <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">{label}</div>
      <div className={`font-mono font-bold text-sm ${good ? 'text-green-400' : 'text-red-400'}`}>
        {value}
      </div>
    </div>
  )
}
