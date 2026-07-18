import React, { useState, useEffect, useRef } from 'react'
import type { StrategySignal, EntryPlan } from '../types'
import { aiAdjustScore, recordSignal, recordOutcome, getEvolutionState } from '../utils/aiEvolution'

interface Props {
  signal: StrategySignal | null
  entryPlan: EntryPlan | null
  currentPrice: number
}

interface TradeState {
  running: boolean
  inPosition: boolean
  positionSide: 'long' | 'short' | null
  entryPrice: number
  entryTime: number | null
  pnl: number
  pnlPercent: number
  tradeCount: number
  winCount: number
}

const STORAGE_KEY = 'market_regime_autotrade'

function loadTradeState(): TradeState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore */ }
  return {
    running: false, inPosition: false, positionSide: null,
    entryPrice: 0, entryTime: null, pnl: 0, pnlPercent: 0,
    tradeCount: 0, winCount: 0,
  }
}

export default function AutoTradePanel({ signal, entryPlan, currentPrice }: Props) {
  const [state, setState] = useState<TradeState>(loadTradeState)
  const lastSignalRef = useRef<string>('')

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

  const toggleRunning = () => {
    setState(prev => ({ ...prev, running: !prev.running }))
  }

  const resetPnl = () => {
    setState(prev => ({ ...prev, pnl: 0, pnlPercent: 0, tradeCount: 0, winCount: 0, inPosition: false, positionSide: null, entryPrice: 0, entryTime: null }))
  }

  // 自动交易逻辑（仅在 running 时触发）
  useEffect(() => {
    if (!state.running) return
    if (!signal || !entryPlan) return
    if (signal.action !== 'BUY' && signal.action !== 'SELL') return

    const sigKey = `${signal.action}_${entryPlan.score.total}`
    if (sigKey === lastSignalRef.current) return
    lastSignalRef.current = sigKey

    if (!state.inPosition) {
      const direction = signal.action === 'BUY' ? 'long' : 'short'
      recordSignal(direction, currentPrice, entryPlan.score, signal.reason)
      setState(prev => ({
        ...prev, inPosition: true, positionSide: direction,
        entryPrice: currentPrice, entryTime: Date.now(),
      }))
    }
  }, [signal, entryPlan, state.running, state.inPosition, currentPrice])

  // 止损/止盈/反向信号检查
  useEffect(() => {
    if (!state.running || !state.inPosition || !signal) return
    const shouldExit = (
      signal.action === 'HOLD' ||
      (state.positionSide === 'long' && signal.action === 'SELL') ||
      (state.positionSide === 'short' && signal.action === 'BUY')
    )
    if (!shouldExit) return

    const pnl = state.positionSide === 'long'
      ? (currentPrice - state.entryPrice) / state.entryPrice * 100
      : (state.entryPrice - currentPrice) / state.entryPrice * 100

    const signalId = `sig_auto_${Date.now()}`
    recordOutcome(signalId, currentPrice)

    setState(prev => ({
      ...prev, inPosition: false, positionSide: null,
      entryPrice: 0, entryTime: null,
      pnl: prev.pnl + pnl,
      pnlPercent: pnl,
      tradeCount: prev.tradeCount + 1,
      winCount: prev.winCount + (pnl > 0 ? 1 : 0),
    }))
  }, [signal, state.running, state.inPosition, state.positionSide, state.entryPrice, currentPrice])

  const winRate = state.tradeCount > 0 ? (state.winCount / state.tradeCount * 100).toFixed(1) : 'N/A'

  return (
    <div className="glass-card p-5 animate-slide-up">
      <h3 className="section-title">⚡ 自动交易 (浏览器模拟)</h3>

      <div className="flex items-center gap-2 mb-3">
        <button
          className={`text-xs px-3 py-1.5 rounded-lg font-semibold transition-all ${
            state.running
              ? 'bg-green-600/20 text-green-400 border border-green-600/30'
              : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
          }`}
          onClick={toggleRunning}
        >
          {state.running ? '🟢 运行中' : '⏸ 已暂停'}
        </button>

        <button
          className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 text-gray-400 hover:bg-gray-700"
          onClick={resetPnl}
        >
          🔄 重置
        </button>

        <span className="text-[10px] text-gray-500 ml-auto">
          浏览器关闭后停止
        </span>
      </div>

      {/* 持仓状态 */}
      {state.inPosition ? (
        <div
          className="rounded-lg p-3 mb-3"
          style={{
            background: state.positionSide === 'long' ? 'rgba(34,197,94,0.06)' : 'rgba(239,68,68,0.06)',
            border: `1px solid ${state.positionSide === 'long' ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)'}`,
          }}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-bold" style={{ color: state.positionSide === 'long' ? '#22c55e' : '#ef4444' }}>
              {state.positionSide === 'long' ? '🟢 做多持仓中' : '🔴 做空持仓中'}
            </span>
            <span className="font-mono text-xs text-gray-500">
              @ ${state.entryPrice.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-gray-500">当前价</span>
            <span className="font-mono text-xs">${currentPrice.toLocaleString()}</span>
          </div>
        </div>
      ) : (
        <div className="rounded-lg p-3 mb-3 bg-gray-800/30 text-center text-xs text-gray-500">
          {state.running ? '等待信号入场...' : '开启自动交易后自动跟随信号'}
        </div>
      )}

      {/* 战绩 */}
      <div className="grid grid-cols-4 gap-2">
        <div className="bg-gray-800/40 rounded-lg p-2 text-center">
          <div className="text-[9px] text-gray-500">交易</div>
          <div className="font-mono font-bold text-xs">{state.tradeCount}</div>
        </div>
        <div className="bg-gray-800/40 rounded-lg p-2 text-center">
          <div className="text-[9px] text-gray-500">胜率</div>
          <div className="font-mono font-bold text-xs" style={{ color: parseFloat(winRate) > 50 ? '#22c55e' : '#ef4444' }}>
            {winRate}%
          </div>
        </div>
        <div className="bg-gray-800/40 rounded-lg p-2 text-center">
          <div className="text-[9px] text-gray-500">总PnL</div>
          <div className="font-mono font-bold text-xs" style={{ color: state.pnl >= 0 ? '#22c55e' : '#ef4444' }}>
            {state.pnl >= 0 ? '+' : ''}{state.pnl.toFixed(2)}%
          </div>
        </div>
        <div className="bg-gray-800/40 rounded-lg p-2 text-center">
          <div className="text-[9px] text-gray-500">胜</div>
          <div className="font-mono font-bold text-xs text-green-400">{state.winCount}</div>
        </div>
      </div>

      {/* 部署提示 */}
      <div className="text-[10px] text-gray-600 mt-3 text-center leading-relaxed">
        💡 浏览器模拟仅展示效果，真实自动交易请部署 Freqtrade 策略
        <br />
        <span className="text-brand-400">strategy_market_regime.py</span> 已生成
      </div>
    </div>
  )
}
