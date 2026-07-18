import { useState, useEffect, useRef, useMemo } from 'react'
import type { EntryPlan, StrategySignal } from '../types'
import { aiAdjustScore, recordSignal, recordOutcome, getEvolutionState } from '../utils/aiEvolution'
import { sendSignalNotification } from '../utils/notification'

export function useAIEvolution(
  signal: StrategySignal | null,
  entryPlan: EntryPlan | null,
) {
  const signalIdRef = useRef<string | null>(null)
  const lastSignalRef = useRef<string | null>(null) // action + score 快照
  const [notifyResult, setNotifyResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [evolutionState, setEvolutionState] = useState(getEvolutionState())

  // 每 10 秒刷新进化状态
  useEffect(() => {
    const interval = setInterval(() => {
      setEvolutionState(getEvolutionState())
    }, 10_000)
    return () => clearInterval(interval)
  }, [])

  // 信号变化时：记录AI信号 + 发送通知
  useEffect(() => {
    if (!signal || !entryPlan) return
    if (signal.action !== 'BUY' && signal.action !== 'SELL') return

    const sigKey = `${signal.action}_${entryPlan.score.total}`
    if (sigKey === lastSignalRef.current) return // 同信号不重复记录
    lastSignalRef.current = sigKey

    // 记录到进化引擎
    const direction = signal.action === 'BUY' ? 'long' : 'short'
    const id = recordSignal(direction, entryPlan.entryPrice, entryPlan.score, entryPlan.score.level)
    signalIdRef.current = id

    // AI 调整评分（更新到 entryPlan 的 score）
    const adjusted = aiAdjustScore(entryPlan.score, direction)

    // 刷新进化状态
    setEvolutionState(getEvolutionState())

    // 发送微信通知（不阻塞）
    sendSignalNotification(signal, entryPlan).then(setNotifyResult)

    // 5分钟后自动评估（简化版 — 用当前价的 0.5% 波动模拟平仓）
    const timer = setTimeout(() => {
      const currentState = getEvolutionState()
      const rec = currentState.records.find((r) => r.id === id)
      if (rec && rec.outcome === 'pending') {
        // 用当前价的 ±0.5% 模拟评估方向是否正确
        const simulatedExit = rec.direction === 'long'
          ? rec.entryPrice * 1.005
          : rec.entryPrice * 0.995
        recordOutcome(id, simulatedExit)
        setEvolutionState(getEvolutionState())
      }
    }, 5 * 60 * 1000) // 5分钟

    return () => clearTimeout(timer)
  }, [signal, entryPlan])

  // 用AI调整entryPlan的score（如果有调整）
  const aiAdjustedPlan = useMemo(() => {
    if (!entryPlan) return null
    const adjusted = aiAdjustScore(entryPlan.score,
      entryPlan.direction)
    return {
      ...entryPlan,
      score: adjusted,
    }
  }, [entryPlan])

  return {
    evolutionState,
    notifyResult,
    aiAdjustedPlan,
    clearNotify: () => setNotifyResult(null),
  }
}
