import React from 'react'
import type { OrderBookSnapshot } from '../types'
import { getImbalanceSignal } from '../utils/indicators'

interface Props {
  orderBook: OrderBookSnapshot | null
  price: number
}

export default function OrderBookSignal({ orderBook, price }: Props) {
  if (!orderBook) {
    return (
      <div className="glass-card p-5">
        <h3 className="section-title">📋 订单簿不平衡</h3>
        <div className="text-sm text-gray-500 text-center py-6">加载中...</div>
      </div>
    )
  }

  const info = getImbalanceSignal(orderBook)
  const barPct = Math.min(100, Math.max(-100, info.ratio * 100))
  const barWidth = Math.abs(barPct)
  const isBull = barPct > 0

  const signalColors: Record<string, string> = {
    aggressive_buy: '#22c55e',
    buy: '#4ade80',
    neutral: '#6b7280',
    sell: '#fb923c',
    aggressive_sell: '#ef4444',
  }

  return (
    <div className="glass-card p-5 animate-slide-up">
      <h3 className="section-title">📋 订单簿不平衡 · Depth Imbalance</h3>

      {/* 信号标签 */}
      <div className="flex items-center justify-between mb-3">
        <div
          className="text-sm font-bold px-3 py-1 rounded-lg"
          style={{
            background: `${signalColors[info.signal]}15`,
            border: `1px solid ${signalColors[info.signal]}30`,
            color: signalColors[info.signal],
          }}
        >
          {info.signal === 'aggressive_buy' && '🟢 强烈做多'}
          {info.signal === 'buy' && '🟢 倾向做多'}
          {info.signal === 'neutral' && '⚪ 中性'}
          {info.signal === 'sell' && '🟠 倾向做空'}
          {info.signal === 'aggressive_sell' && '🔴 强烈做空'}
        </div>
        <span className="font-mono text-sm font-bold" style={{ color: signalColors[info.signal] }}>
          {(info.ratio * 100).toFixed(1)}%
        </span>
      </div>

      {/* 不平衡条 */}
      <div className="relative h-6 bg-gray-800 rounded-full overflow-hidden mb-3">
        <div
          className="absolute top-0 h-full transition-all duration-500 rounded-full"
          style={{
            width: `${barWidth}%`,
            left: isBull ? '50%' : `${50 - barWidth}%`,
            background: isBull
              ? 'linear-gradient(90deg, rgba(34,197,94,0.6), #22c55e)'
              : 'linear-gradient(90deg, #ef4444, rgba(239,68,68,0.6))',
          }}
        />
        <div className="absolute top-0 left-1/2 w-px h-full bg-gray-600" />
      </div>

      {/* 详情网格 */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="bg-gray-800/30 rounded-lg p-2">
          <div className="text-gray-500">买方总量</div>
          <div className="font-mono font-semibold text-green-400">
            ${(orderBook.bidVol / 1e6).toFixed(1)}M
          </div>
        </div>
        <div className="bg-gray-800/30 rounded-lg p-2">
          <div className="text-gray-500">卖方总量</div>
          <div className="font-mono font-semibold text-red-400">
            ${(orderBook.askVol / 1e6).toFixed(1)}M
          </div>
        </div>
        <div className="bg-gray-800/30 rounded-lg p-2">
          <div className="text-gray-500">买一价</div>
          <div className="font-mono font-semibold text-green-400">
            ${orderBook.topBid.toLocaleString()}
          </div>
        </div>
        <div className="bg-gray-800/30 rounded-lg p-2">
          <div className="text-gray-500">卖一价</div>
          <div className="font-mono font-semibold text-red-400">
            ${orderBook.topAsk.toLocaleString()}
          </div>
        </div>
      </div>

      <div className="text-[10px] text-gray-600 mt-2 text-center">
        每15秒刷新 · 基于前100档深度
      </div>
    </div>
  )
}
