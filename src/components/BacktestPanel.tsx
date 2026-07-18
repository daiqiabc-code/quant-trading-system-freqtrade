import React from 'react'

interface BacktestData {
  trades: number
  winRate: number
  totalReturn: number
  maxDrawdown: number
  sharpe: number
  avgReturn: number
}

interface Props {
  data: BacktestData | null
}

export default function BacktestPanel({ data }: Props) {
  if (!data) {
    return (
      <div className="glass-card p-5">
        <h3 className="section-title">📊 回测概况 Backtest</h3>
        <div className="text-sm text-gray-500 text-center py-6">需要至少60根K线数据</div>
      </div>
    )
  }

  const metrics = [
    { label: '总交易次数', value: data.trades.toString(), color: '#94a3b8' },
    { label: '胜率', value: `${data.winRate.toFixed(1)}%`, color: data.winRate > 50 ? '#22c55e' : '#ef4444' },
    { label: '总收益率', value: `${data.totalReturn.toFixed(1)}%`, color: data.totalReturn > 0 ? '#22c55e' : '#ef4444' },
    { label: '最大回撤', value: `-${data.maxDrawdown.toFixed(1)}%`, color: data.maxDrawdown < 20 ? '#22c55e' : data.maxDrawdown < 35 ? '#f59e0b' : '#ef4444' },
    { label: 'Sharpe', value: data.sharpe.toFixed(2), color: data.sharpe > 1.5 ? '#22c55e' : data.sharpe > 0 ? '#f59e0b' : '#ef4444' },
    { label: '平均每笔', value: `${data.avgReturn.toFixed(2)}%`, color: data.avgReturn > 0 ? '#22c55e' : '#ef4444' },
  ]

  return (
    <div className="glass-card p-5 animate-slide-up">
      <h3 className="section-title">📊 回测概况 Backtest</h3>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {metrics.map((m) => (
          <div key={m.label} className="bg-gray-800/30 rounded-lg p-3 text-center">
            <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">{m.label}</div>
            <div className="font-mono font-bold text-base" style={{ color: m.color }}>
              {m.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
