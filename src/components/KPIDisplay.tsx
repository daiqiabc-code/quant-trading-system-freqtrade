import React from 'react'

interface Ticker {
  price: number
  change24h: number
  changePercent: number
  high24h: number
  low24h: number
  volume24h: number
}

interface Props {
  price: number
  ticker: Ticker | null
  loading: boolean
}

export default function KPIDisplay({ price, ticker, loading }: Props) {
  const change = ticker?.changePercent ?? 0
  const isUp = change >= 0

  return (
    <div className="kpi-bar grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-4">
      <KPIBox
        label="BTC/USDT"
        value={loading ? '---' : `$${formatPrice(price)}`}
        sub={ticker ? `${isUp ? '+' : ''}${change.toFixed(2)}%` : ''}
        subColor={isUp ? '#22c55e' : '#ef4444'}
        large
      />
      <KPIBox label="24h 最高" value={ticker ? `$${formatPrice(ticker.high24h)}` : '---'} />
      <KPIBox label="24h 最低" value={ticker ? `$${formatPrice(ticker.low24h)}` : '---'} />
      <KPIBox label="24h 成交量" value={ticker ? `${(ticker.volume24h / 1000).toFixed(0)}K` : '---'} />
      <KPIBox label="24h 涨跌" value={ticker ? `$${Math.abs(ticker.change24h).toFixed(1)}` : '---'} color={isUp ? '#22c55e' : '#ef4444'} />
      <KPIBox
        label="数据源"
        value="Binance"
        sub="合约市场"
      />
    </div>
  )
}

function KPIBox({
  label, value, sub, color, subColor, large,
}: {
  label: string; value: string; sub?: string; color?: string; subColor?: string; large?: boolean
}) {
  return (
    <div className="glass-card p-3 sm:p-4">
      <div className="text-[10px] sm:text-xs text-gray-500 uppercase tracking-wider mb-1">{label}</div>
      <div
        className={`font-mono font-bold ${large ? 'text-lg sm:text-xl' : 'text-sm sm:text-base'}`}
        style={{ color: color ?? '#e2e8f0' }}
      >
        {value}
      </div>
      {sub && (
        <div className="text-xs font-mono mt-0.5" style={{ color: subColor ?? 'rgba(255,255,255,0.3)' }}>
          {sub}
        </div>
      )}
    </div>
  )
}

function formatPrice(n: number): string {
  if (n >= 1000) return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return n.toFixed(2)
}
