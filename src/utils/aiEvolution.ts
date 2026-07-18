/**
 * 🧬 AI 评分引擎 — 动态权重 + 进化跟踪
 *
 * 基于 进化引擎 三阶架构：
 *   embryonic(0-4信号) → 默认权重
 *   juvenile(5-19)     → 开始根据历史微调
 *   mature(≥20)        → 全动态权重 + 自动进化
 *
 * 数据持久化在 localStorage，每次信号记录入和出时更新。
 */

import type { EntryScore } from '../types'

/* ────────── 类型定义 ────────── */

interface SignalRecord {
  id: string
  timestamp: number
  direction: 'long' | 'short'
  entryPrice: number
  exitPrice: number | null   // null = 尚未平仓
  entryScore: EntryScore
  regimeAtEntry: string
  outcome: 'win' | 'loss' | 'pending'
  pnlPercent: number | null
}

interface WeightConfig {
  regimeWeight: number    // 默认30
  orderBookWeight: number // 默认20
  mtfWeight: number       // 默认15
  quantWeight: number     // 默认20
  atrWeight: number       // 默认15
}

interface EvolutionState {
  stage: 'embryonic' | 'juvenile' | 'mature'
  signalCount: number
  winCount: number
  lossCount: number
  totalPnl: number
  weights: WeightConfig
  strategyPool: StrategyGene[]
  records: SignalRecord[]
}

interface StrategyGene {
  id: string
  weights: WeightConfig
  fitness: number        // 0-1
  winRate: number
  tradeCount: number
  lastUsed: number
}

/* ────────── 默认权重 ────────── */

const DEFAULT_WEIGHTS: WeightConfig = {
  regimeWeight: 30,
  orderBookWeight: 20,
  mtfWeight: 15,
  quantWeight: 20,
  atrWeight: 15,
}

/* ────────── 存储键 ────────── */

const STORAGE_KEY = 'market_regime_evolution'

/* ────────── 初始化/读取 ────────── */

function loadState(): EvolutionState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore */ }
  return {
    stage: 'embryonic',
    signalCount: 0,
    winCount: 0,
    lossCount: 0,
    totalPnl: 0,
    weights: { ...DEFAULT_WEIGHTS },
    strategyPool: [
      {
        id: 'v1_default',
        weights: { ...DEFAULT_WEIGHTS },
        fitness: 0.5,
        winRate: 0,
        tradeCount: 0,
        lastUsed: Date.now(),
      },
    ],
    records: [],
  }
}

function saveState(state: EvolutionState) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)) } catch { /* ignore */ }
}

/* ────────── 公开 API ────────── */

/** 获取当前进化和 AI 评分状态 */
export function getEvolutionState(): EvolutionState {
  return loadState()
}

/** 记录一个新信号（入场） */
export function recordSignal(direction: 'long' | 'short', entryPrice: number, entryScore: EntryScore, regime: string): string {
  const state = loadState()
  const id = `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  state.records.push({
    id, timestamp: Date.now(), direction, entryPrice,
    exitPrice: null, entryScore, regimeAtEntry: regime,
    outcome: 'pending', pnlPercent: null,
  })
  state.signalCount++
  saveState(state)
  return id
}

/** 记录信号结果（平仓） */
export function recordOutcome(signalId: string, exitPrice: number) {
  const state = loadState()
  const rec = state.records.find((r) => r.id === signalId)
  if (!rec || rec.outcome !== 'pending') return

  rec.exitPrice = exitPrice
  const pnl = rec.direction === 'long'
    ? (exitPrice - rec.entryPrice) / rec.entryPrice * 100
    : (rec.entryPrice - exitPrice) / rec.entryPrice * 100
  rec.pnlPercent = pnl
  rec.outcome = pnl > 0 ? 'win' : 'loss'

  state.totalPnl += pnl
  if (pnl > 0) state.winCount++
  else state.lossCount++

  // 更新发育阶段
  if (state.signalCount >= 20) state.stage = 'mature'
  else if (state.signalCount >= 5) state.stage = 'juvenile'

  // 进化权重
  evolveWeights(state, pnl > 0)

  // 更新策略池适应度
  updateStrategyFitness(state, pnl > 0)

  saveState(state)
}

/** 用 AI 动态权重调整入场评分 */
export function aiAdjustScore(rawScore: EntryScore, direction: string): EntryScore & { aiBoost: number; aiAdjustedTotal: number } {
  const state = loadState()
  const w = state.weights

  // 用进化权重重新计算总分
  const totalRaw = rawScore.regimeScore + rawScore.orderBookScore + rawScore.mtfScore + rawScore.quantScore + rawScore.atrScore
  const totalMax = w.regimeWeight + w.orderBookWeight + w.mtfWeight + w.quantWeight + w.atrWeight

  // 将每个维度按新权重重新缩放
  const adjusted = (
    (rawScore.regimeScore / 30) * w.regimeWeight +
    (rawScore.orderBookScore / 20) * w.orderBookWeight +
    (rawScore.mtfScore / 15) * w.mtfWeight +
    (rawScore.quantScore / 20) * w.quantWeight +
    (rawScore.atrScore / 15) * w.atrWeight
  )

  const aiAdjustedTotal = Math.min(100, Math.max(1, adjusted))
  const aiBoost = aiAdjustedTotal - rawScore.total

  return {
    ...rawScore,
    total: Math.round(aiAdjustedTotal),
    aiBoost: Math.round(aiBoost * 10) / 10,
    aiAdjustedTotal: Math.round(aiAdjustedTotal),
  }
}

/** 获取行为提示（供 UI 展示） */
export function getAIHint(): { stage: string; wins: number; losses: number; winRate: string; topStrategy: string } {
  const state = loadState()
  const wr = state.signalCount > 0 ? (state.winCount / state.signalCount * 100).toFixed(1) : 'N/A'
  const best = [...state.strategyPool].sort((a, b) => b.fitness - a.fitness)[0]
  return {
    stage: state.stage,
    wins: state.winCount,
    losses: state.lossCount,
    winRate: wr,
    topStrategy: `v${state.strategyPool.indexOf(best) + 1} (fitness=${best.fitness.toFixed(2)})`,
  }
}

/* ────────── 内部：权重进化 ────────── */

function evolveWeights(state: EvolutionState, isWin: boolean) {
  if (state.signalCount < 3) return // 数据太少不进化

  const w = state.weights
  const recent = state.records.slice(-10)

  // 统计每个维度的近期有效性
  let regimeEffective = 0; let obEffective = 0; let mtfEffective = 0; let quantEffective = 0; let atrEffective = 0
  let totalEffective = 0

  for (const rec of recent) {
    if (rec.outcome === 'pending') continue
    const s = rec.entryScore
    const won = rec.outcome === 'win'

    // 哪个维度贡献高且结果好 → 该维度有效
    const dims = [
      { score: s.regimeScore, max: 30, eff: () => regimeEffective++ },
      { score: s.orderBookScore, max: 20, eff: () => obEffective++ },
      { score: s.mtfScore, max: 15, eff: () => mtfEffective++ },
      { score: s.quantScore, max: 20, eff: () => quantEffective++ },
      { score: s.atrScore, max: 15, eff: () => atrEffective++ },
    ]

    for (const d of dims) {
      if (won && d.score / d.max > 0.6) { d.eff(); totalEffective++ }
      if (!won && d.score / d.max < 0.4) { d.eff(); totalEffective++ }
    }
  }

  // 根据有效性微调权重（最多±5）
  const adjust = (eff: number, base: number, min: number, max: number) => {
    if (totalEffective === 0) return base
    const ratio = eff / totalEffective
    const delta = (ratio - 0.2) * 25 // 期望每维度贡献20%
    return Math.max(min, Math.min(max, base + delta))
  }

  state.weights = {
    regimeWeight: Math.round(adjust(regimeEffective, w.regimeWeight, 15, 40)),
    orderBookWeight: Math.round(adjust(obEffective, w.orderBookWeight, 10, 30)),
    mtfWeight: Math.round(adjust(mtfEffective, w.mtfWeight, 8, 25)),
    quantWeight: Math.round(adjust(quantEffective, w.quantWeight, 10, 30)),
    atrWeight: Math.round(adjust(atrEffective, w.atrWeight, 8, 25)),
  }

  // 确保总权重 ≈ 100
  const sum = state.weights.regimeWeight + state.weights.orderBookWeight +
    state.weights.mtfWeight + state.weights.quantWeight + state.weights.atrWeight
  if (sum !== 100 && sum > 0) {
    const scale = 100 / sum
    state.weights.regimeWeight = Math.round(state.weights.regimeWeight * scale)
    state.weights.orderBookWeight = Math.round(state.weights.orderBookWeight * scale)
    state.weights.mtfWeight = Math.round(state.weights.mtfWeight * scale)
    state.weights.quantWeight = Math.round(state.weights.quantWeight * scale)
    state.weights.atrWeight = Math.round(state.weights.atrWeight * scale)
  }
}

function updateStrategyFitness(state: EvolutionState, isWin: boolean) {
  for (const gene of state.strategyPool) {
    // 简化：每次胜利+0.05，失败-0.03
    gene.fitness = Math.max(0.1, Math.min(1.0, gene.fitness + (isWin ? 0.05 : -0.03)))
    gene.tradeCount++
    gene.lastUsed = Date.now()
  }

  // 成熟期：尝试产生新策略（交叉）
  if (state.stage === 'mature' && state.strategyPool.length < 6) {
    const pool = state.strategyPool
    const p1 = pool[Math.floor(Math.random() * pool.length)]
    const p2 = pool[Math.floor(Math.random() * pool.length)]
    if (p1.id !== p2.id) {
      const child: StrategyGene = {
        id: `v${pool.length + 1}_cross_${Date.now()}`,
        weights: {
          regimeWeight: (p1.weights.regimeWeight + p2.weights.regimeWeight) / 2,
          orderBookWeight: (p1.weights.orderBookWeight + p2.weights.orderBookWeight) / 2,
          mtfWeight: (p1.weights.mtfWeight + p2.weights.mtfWeight) / 2,
          quantWeight: (p1.weights.quantWeight + p2.weights.quantWeight) / 2,
          atrWeight: (p1.weights.atrWeight + p2.weights.atrWeight) / 2,
        },
        fitness: (p1.fitness + p2.fitness) / 2,
        winRate: 0,
        tradeCount: 0,
        lastUsed: Date.now(),
      }
      pool.push(child)
    }
  }

  // 清除低适应度策略（保留至少1个）
  if (state.strategyPool.length > 3) {
    state.strategyPool = state.strategyPool
      .sort((a, b) => b.fitness - a.fitness)
      .slice(0, 4)
  }
}

/** 重置进化数据 */
export function resetEvolution() {
  localStorage.removeItem(STORAGE_KEY)
}
