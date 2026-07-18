import React from 'react'
import type { AdaptiveStopLoss, MarketRegime } from '../types'

interface Props {
  stopLoss: AdaptiveStopLoss | null
  regime: MarketRegime | null
  price: number
}

export default function AdaptiveStopLossPanel({ stopLoss, regime, price }: Props) {
  if (!stopLoss) {
    return (
      <div className="glass-card p-5">
        <h3 className="section-title">🛡️ 自适应止损</h3>
        <div className="text-sm text-gray-500 text-center py-6">等待数据...</div>
      </div>
    )
  }

  const riskColors = { tight: '#22c55e', normal: '#f59e0b', loose: '#ef4444' }
  const riskLabels = { tight: '紧止损', normal: '正常止损', loose: '宽松止损' }
  const riskColor = riskColors[stopLoss.riskLevel]

  return (
    <div className="glass-card p-5 animate-slide-up">
      <h3 className="section-title">🛡️ 自适应止损 · ATR+ADX</h3>

      {/* 止损价格 */}
      <div className="flex items-center justify-between mb-3">
        <div
          className="text-lg font-bold font-mono px-3 py-1.5 rounded-lg"
          style={{
            background: `${riskColor}15`,
            border: `1px solid ${riskColor}30`,
            color: riskColor,
          }}
        >
          ${stopLoss.stopPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })}
        </div>
        <div className="text-right">
          <div className="text-xs text-gray-500">距当前</div>
          <div className="font-mono font-bold" style={{ color: riskColor }}>
            -{stopLoss.stopPercent.toFixed(2)}%
          </div>
        </div>
      </div>

      {/* 指标数据 */}
      <div className="grid grid-cols-3 gap-2 mb-3 text-xs">
        <div className="bg-gray-800/30 rounded-lg p-2 text-center">
          <div className="text-gray-500">ATR(14)</div>
          <div className="font-mono font-semibold">${stopLoss.baseATR.toFixed(1)}</div>
        </div>
        <div className="bg-gray-800/30 rounded-lg p-2 text-center">
          <div className="text-gray-500">倍数</div>
          <div className="font-mono font-semibold">{stopLoss.multiplier.toFixed(1)}x</div>
        </div>
        <div className="bg-gray-800/30 rounded-lg p-2 text-center">
          <div className="text-gray-500">风险等级</div>
          <div className="font-mono font-semibold" style={{ color: riskColor }}>
            {riskLabels[stopLoss.riskLevel]}
          </div>
        </div>
      </div>

      {/* 解释说明 */}
      <div
        className="text-[11px] rounded-lg p-2.5 leading-relaxed"
        style={{
          background: 'rgba(255,255,255,0.02)',
          border: '1px solid rgba(255,255,255,0.05)',
          color: '#9ca3af',
        }}
      >
        ADX = {stopLoss.adxAdjustedMultiplier > 2 ? '弱趋势' : stopLoss.adxAdjustedMultiplier < 1.8 ? '强趋势' : '中等趋势'}
        · 乘数 = {stopLoss.multiplier.toFixed(1)}x ATR
        {regime && (regime === 'bull_trend' || regime === 'bear_trend')
          ? ' · 趋势市场止损略紧'
          : ' · 震荡市止损放宽'}
      </div>
    </div>
  )
}
