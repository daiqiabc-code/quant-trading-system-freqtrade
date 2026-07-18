import type { Kline, IndicatorSnapshot, MarketRegime, QuantScore, OrderBookSnapshot, MultiTimeframeEMA, AdaptiveStopLoss, EMAcrossStatus, EntryScore, EntryPlan } from '../types'

/* ────────── 基础计算 ────────── */

/** SMA */
export function calcSMA(values: number[], period: number): number[] {
  const result: number[] = []
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) { result.push(NaN); continue }
    let sum = 0
    for (let j = i - period + 1; j <= i; j++) sum += values[j]
    result.push(sum / period)
  }
  return result
}

/** EMA */
export function calcEMA(values: number[], period: number): number[] {
  const result: number[] = []
  const multiplier = 2 / (period + 1)
  for (let i = 0; i < values.length; i++) {
    if (i === 0) { result.push(values[0]); continue }
    result.push((values[i] - result[i - 1]) * multiplier + result[i - 1])
  }
  return result
}

/** TR */
function trueRange(high: number, low: number, prevClose: number): number {
  return Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose))
}

/** ATR */
export function calcATR(klines: Kline[], period: number): number[] {
  const tr: number[] = [klines[0].high - klines[0].low]
  for (let i = 1; i < klines.length; i++) {
    tr.push(trueRange(klines[i].high, klines[i].low, klines[i - 1].close))
  }
  return calcEMA(tr, period)
}

/** ADX */
export function calcADX(klines: Kline[], period: number): number[] {
  const n = klines.length
  const upMove: number[] = [0]
  const downMove: number[] = [0]
  for (let i = 1; i < n; i++) {
    upMove.push(klines[i].high - klines[i - 1].high)
    downMove.push(klines[i - 1].low - klines[i].low)
  }
  const plusDM: number[] = [0]
  const minusDM: number[] = [0]
  for (let i = 1; i < n; i++) {
    const up = upMove[i]; const down = downMove[i]
    if (up > down && up > 0) { plusDM.push(up); minusDM.push(0) }
    else if (down > up && down > 0) { plusDM.push(0); minusDM.push(down) }
    else { plusDM.push(0); minusDM.push(0) }
  }
  const atr = calcATR(klines, period)
  const smoothedPlus = calcEMA(plusDM, period)
  const smoothedMinus = calcEMA(minusDM, period)
  const dx: number[] = []
  for (let i = 0; i < n; i++) {
    if (i < period || !atr[i] || atr[i] === 0) { dx.push(NaN); continue }
    const pDi = 100 * (smoothedPlus[i] / atr[i])
    const mDi = 100 * (smoothedMinus[i] / atr[i])
    dx.push(100 * Math.abs(pDi - mDi) / (pDi + mDi))
  }
  return calcEMA(dx.map((v) => (isNaN(v) ? 0 : v)), period)
}

/* ────────── #1: 订单簿不平衡率 ────────── */

/** 从订单簿快照获取不平衡信号 */
export function getImbalanceSignal(ob: OrderBookSnapshot): {
  ratio: number
  signal: 'aggressive_buy' | 'buy' | 'neutral' | 'sell' | 'aggressive_sell'
  description: string
} {
  const { imbalanceRatio } = ob
  let signal: ReturnType<typeof getImbalanceSignal>['signal']
  let description: string

  if (imbalanceRatio > 0.3) { signal = 'aggressive_buy'; description = '买方极度占优，做多信号' }
  else if (imbalanceRatio > 0.1) { signal = 'buy'; description = '买方占优，倾向做多' }
  else if (imbalanceRatio < -0.3) { signal = 'aggressive_sell'; description = '卖方极度占优，做空信号' }
  else if (imbalanceRatio < -0.1) { signal = 'sell'; description = '卖方占优，倾向做空' }
  else { signal = 'neutral'; description = '买卖均衡，无方向偏好' }

  return { ratio: imbalanceRatio, signal, description }
}

/* ────────── #2: 多时间框架EMA交叉 ────────── */

/** 从K线计算 EMA9-21 交叉状态 */
export function getEMACrossover(klines: Kline[]): {
  ema9: number[]
  ema21: number[]
  cross: EMAcrossStatus
  currentEma9: number
  currentEma21: number
} {
  const closes = klines.map((k) => k.close)
  const ema9 = calcEMA(closes, 9)
  const ema21 = calcEMA(closes, 21)
  const lastIdx = closes.length - 1
  const currentEma9 = ema9[lastIdx]
  const currentEma21 = ema21[lastIdx]

  let cross: EMAcrossStatus = 'neutral'
  if (currentEma9 > currentEma21) cross = 'bullish'
  else if (currentEma9 < currentEma21) cross = 'bearish'

  return { ema9, ema21, cross, currentEma9, currentEma21 }
}

/** 计算多时间框架EMA交叉（5m + 15m） */
export function getMultiTimeframeEMA(
  klines5m: Kline[],
  klines15m: Kline[],
): MultiTimeframeEMA {
  const cross5m = getEMACrossover(klines5m)
  const cross15m = getEMACrossover(klines15m)

  return {
    ema9_5m: cross5m.currentEma9,
    ema21_5m: cross5m.currentEma21,
    cross5m: cross5m.cross,
    ema9_15m: cross15m.currentEma9,
    ema21_15m: cross15m.currentEma21,
    cross15m: cross15m.cross,
  }
}

/* ────────── #3: 自适应止损 ────────── */

/** 基于ATR + ADX的自适应止损 */
export function calcAdaptiveStopLoss(
  price: number,
  atr14: number,
  adx: number,
  marketRegime: MarketRegime,
  direction: 'long' | 'short',
): AdaptiveStopLoss {
  // ADX 调整乘数：强趋势用更紧止损，弱趋势用宽松止损
  let baseMultiplier = 2.0
  if (adx > 35) baseMultiplier = 1.5      // 极强趋势 → 紧止损
  else if (adx > 25) baseMultiplier = 2.0  // 正常趋势
  else if (adx > 20) baseMultiplier = 2.5  // 弱趋势 → 宽松
  else baseMultiplier = 3.0                // 震荡 → 最宽松（或者不开仓）

  // 市场状态微调
  if (marketRegime === 'bull_trend' || marketRegime === 'bear_trend') {
    baseMultiplier *= 0.9 // 趋势市场略紧
  } else {
    baseMultiplier *= 1.2 // 非趋势市场放宽
  }

  const stopDistance = atr14 * baseMultiplier
  const stopPrice = direction === 'long'
    ? price - stopDistance
    : price + stopDistance
  const stopPercent = (stopDistance / price) * 100

  let riskLevel: AdaptiveStopLoss['riskLevel'] = 'normal'
  if (baseMultiplier <= 1.5) riskLevel = 'tight'
  else if (baseMultiplier >= 2.5) riskLevel = 'loose'

  return {
    baseATR: atr14,
    multiplier: baseMultiplier,
    stopPrice,
    stopPercent,
    adxAdjustedMultiplier: baseMultiplier,
    riskLevel,
  }
}

/* ────────── 综合指标快照 ────────── */

export function getIndicatorSnapshot(
  klines: Kline[],
  obSnapshot: OrderBookSnapshot | null,
  mtfEMA: MultiTimeframeEMA | null,
): IndicatorSnapshot | null {
  if (klines.length < 55) return null

  const closes = klines.map((k) => k.close)
  const ema21 = calcEMA(closes, 21)
  const ema55 = calcEMA(closes, 55)
  const atr = calcATR(klines, 14)
  const adx = calcADX(klines, 14)

  const lastIdx = klines.length - 1
  const price = closes[lastIdx]

  // ATR 20 均值
  let atr20Sum = 0; let atr20Count = 0
  for (let i = Math.max(0, lastIdx - 19); i <= lastIdx; i++) {
    if (!isNaN(atr[i]) && atr[i] > 0) { atr20Sum += atr[i]; atr20Count++ }
  }
  const atr20avg = atr20Count > 0 ? atr20Sum / atr20Count : 0

  // 订单簿不平衡率
  const imbalanceRatio = obSnapshot?.imbalanceRatio ?? 0

  // 多时间框架 EMA 交叉
  const emaCrossover5m = mtfEMA?.cross5m ?? 'neutral'
  const emaCrossover15m = mtfEMA?.cross15m ?? 'neutral'

  // 自适应止损（做多方向默认）
  const stopLoss = calcAdaptiveStopLoss(price, atr[lastIdx], adx[lastIdx], determineRegime({ ema21: ema21[lastIdx], ema55: ema55[lastIdx], adx: adx[lastIdx], atr14: atr[lastIdx], atr20avg, atrExpanding: atr[lastIdx] > atr20avg, price, imbalanceRatio, emaCrossover5m: 'neutral', emaCrossover15m: 'neutral', stopLossPrice: 0, stopLossPercent: 0 }), 'long')

  return {
    ema21: ema21[lastIdx],
    ema55: ema55[lastIdx],
    adx: adx[lastIdx],
    atr14: atr[lastIdx],
    atr20avg,
    atrExpanding: atr[lastIdx] > atr20avg,
    price,
    imbalanceRatio,
    emaCrossover5m,
    emaCrossover15m,
    stopLossPrice: stopLoss.stopPrice,
    stopLossPercent: stopLoss.stopPercent,
  }
}

/* ────────── 市场状态判定 ────────── */

export function determineRegime(snap: IndicatorSnapshot): MarketRegime {
  const { ema21, ema55, adx, atrExpanding } = snap
  const bullStructure = ema21 > ema55
  const strongTrend = adx > 25
  const weakTrend = adx < 20
  const transitionZone = adx >= 20 && adx <= 25

  if (bullStructure && strongTrend && atrExpanding) return 'bull_trend'
  if (!bullStructure && strongTrend && atrExpanding) return 'bear_trend'
  if (weakTrend) return 'range'
  if (transitionZone) return 'transition'
  if (bullStructure && adx > 20) return 'bull_trend'
  if (!bullStructure && adx > 20) return 'bear_trend'
  return 'range'
}

/* ────────── 量化评分 ────────── */

export function calcQuantScore(snap: IndicatorSnapshot): QuantScore {
  const { ema21, ema55, adx, atr14, atr20avg, imbalanceRatio, emaCrossover5m, emaCrossover15m } = snap

  // 1. 趋势强度 (0-35)
  const trendStrength = Math.min(35, Math.max(0, (adx / 50) * 35))

  // 2. 方向一致性 (0-25)
  const emaDiff = Math.abs(ema21 - ema55) / ema55
  const directionAlignment = Math.min(25, Math.max(0, (emaDiff / 0.05) * 25))

  // 3. 波动扩张 (0-15)
  const atrRatio = atr20avg > 0 ? atr14 / atr20avg : 1
  const volatilityExpansion = Math.min(15, Math.max(0, (atrRatio - 0.8) / 0.4 * 15))

  // 4. 订单簿不平衡 (0-15) ← 新增
  const absImbalance = Math.abs(imbalanceRatio)
  const orderBookScore = Math.min(15, absImbalance / 0.5 * 15)

  // 5. 多时间框架EMA确认 (0-10) ← 新增
  let mtfScore = 0
  if (emaCrossover5m === 'bullish') mtfScore += 5
  if (emaCrossover15m === 'bullish') mtfScore += 5
  if (emaCrossover5m === 'bearish') mtfScore -= 5
  if (emaCrossover15m === 'bearish') mtfScore -= 5
  const mtfAdjusted = Math.max(0, Math.min(10, 5 + mtfScore))

  const total = Math.min(100, Math.max(0,
    trendStrength + directionAlignment + volatilityExpansion + orderBookScore + mtfAdjusted
  ))

  return { total, trendStrength, directionAlignment, volatilityExpansion, volumeScore: orderBookScore + mtfAdjusted }
}

/* ────────── 生成策略信号 ────────── */

/** 调试辅助：返回各维度数值，用于UI展示为什么没出信号 */
export interface SignalDebug {
  score: number
  buyConfirmations: number
  sellConfirmations: number
  regimeBull: boolean
  regimeBear: boolean
  imbalanceBull: boolean
  imbalanceBear: boolean
  mtfBull: boolean
  mtfBear: boolean
  scoreThreshold: number
  confirmThreshold: number
}

const SIGNAL_SCORE_THRESHOLD = 45  // 降低门槛: 原60 → 45
const SIGNAL_CONFIRM_THRESHOLD = 2  // 保持至少2个确认

export function generateSignal(snap: IndicatorSnapshot, regime: MarketRegime, score: QuantScore) {
  const { imbalanceRatio, emaCrossover5m, emaCrossover15m, adx } = snap

  // 子信号汇总
  const regimeBull = regime === 'bull_trend'
  const regimeBear = regime === 'bear_trend'
  const imbalanceBull = imbalanceRatio > 0.1
  const imbalanceBear = imbalanceRatio < -0.1
  // 放宽MTF确认: 任一周期金叉/死叉都算1个确认 (不需要双周期同时)
  const mtfBull = emaCrossover5m === 'bullish' || emaCrossover15m === 'bullish'
  const mtfBear = emaCrossover5m === 'bearish' || emaCrossover15m === 'bearish'

  // 多信号确认计数
  let buyConfirmations = 0
  let sellConfirmations = 0
  if (regimeBull) buyConfirmations++
  if (regimeBear) sellConfirmations++
  if (imbalanceBull) buyConfirmations++
  if (imbalanceBear) sellConfirmations++
  if (mtfBull) buyConfirmations++
  if (mtfBear) sellConfirmations++

  if (score.total >= SIGNAL_SCORE_THRESHOLD && buyConfirmations >= SIGNAL_CONFIRM_THRESHOLD && !imbalanceBear) {
    return {
      action: 'BUY' as const,
      reason: `趋势=${regime} · 不平衡=${(imbalanceRatio * 100).toFixed(0)}% · EMA交叉5m=${emaCrossover5m}/15m=${emaCrossover15m} · 确认数=${buyConfirmations} · 评分${score.total.toFixed(0)}`,
      confidence: (score.total >= 65 && buyConfirmations >= 3 ? 'high' : 'medium') as 'high' | 'medium',
      allowLeverage: score.total >= 65 && buyConfirmations >= 3,
    }
  }

  if (score.total >= SIGNAL_SCORE_THRESHOLD && sellConfirmations >= SIGNAL_CONFIRM_THRESHOLD && !imbalanceBull) {
    return {
      action: 'SELL' as const,
      reason: `趋势=${regime} · 不平衡=${(imbalanceRatio * 100).toFixed(0)}% · EMA交叉5m=${emaCrossover5m}/15m=${emaCrossover15m} · 确认数=${sellConfirmations} · 评分${score.total.toFixed(0)}`,
      confidence: (score.total >= 65 && sellConfirmations >= 3 ? 'high' : 'medium') as 'high' | 'medium',
      allowLeverage: score.total >= 65 && sellConfirmations >= 3,
    }
  }

  if (regime === 'range') {
    return {
      action: 'HOLD' as const,
      reason: `震荡市场禁止交易 · ADX=${adx.toFixed(1)} · 不平衡=${(imbalanceRatio * 100).toFixed(0)}% · 评分${score.total.toFixed(0)}  (需分≥${SIGNAL_SCORE_THRESHOLD} + ≥${SIGNAL_CONFIRM_THRESHOLD}确认)`,
      confidence: 'low' as const,
      allowLeverage: false,
    }
  }

  // WAIT 状态下给出详细的调试信息：缺什么
  const debugParts: string[] = []
  if (score.total < SIGNAL_SCORE_THRESHOLD) debugParts.push(`评分${score.total.toFixed(0)}<${SIGNAL_SCORE_THRESHOLD}`)
  if (buyConfirmations < SIGNAL_CONFIRM_THRESHOLD) {
    if (!regimeBull) debugParts.push('非牛市趋势')
    if (!imbalanceBull) debugParts.push(`不平衡${(imbalanceRatio*100).toFixed(0)}%`)
    if (!mtfBull) debugParts.push('MTF无金叉')
  }
  if (sellConfirmations < SIGNAL_CONFIRM_THRESHOLD) {
    if (!regimeBear) debugParts.push('非熊市趋势')
    if (!imbalanceBear) debugParts.push(`不平衡${(imbalanceRatio*100).toFixed(0)}%`)
    if (!mtfBear) debugParts.push('MTF无死叉')
  }

  return {
    action: 'WAIT' as const,
    reason: `信号不足 · 评分${score.total.toFixed(0)} 确认B${buyConfirmations}S${sellConfirmations} · 缺: ${debugParts.join(', ')}`,
    confidence: 'low' as const,
    allowLeverage: false,
  }
}

/** 返回调试快照（UI展示用） */
export function getSignalDebug(snap: IndicatorSnapshot, regime: MarketRegime, score: QuantScore): SignalDebug {
  const regimeBull = regime === 'bull_trend'
  const regimeBear = regime === 'bear_trend'
  const imbalanceBull = snap.imbalanceRatio > 0.1
  const imbalanceBear = snap.imbalanceRatio < -0.1
  const mtfBull = snap.emaCrossover5m === 'bullish' || snap.emaCrossover15m === 'bullish'
  const mtfBear = snap.emaCrossover5m === 'bearish' || snap.emaCrossover15m === 'bearish'

  let buyConfirmations = 0
  let sellConfirmations = 0
  if (regimeBull) buyConfirmations++
  if (regimeBear) sellConfirmations++
  if (imbalanceBull) buyConfirmations++
  if (imbalanceBear) sellConfirmations++
  if (mtfBull) buyConfirmations++
  if (mtfBear) sellConfirmations++

  return {
    score: score.total,
    buyConfirmations, sellConfirmations,
    regimeBull, regimeBear,
    imbalanceBull, imbalanceBear,
    mtfBull, mtfBear,
    scoreThreshold: SIGNAL_SCORE_THRESHOLD,
    confirmThreshold: SIGNAL_CONFIRM_THRESHOLD,
  }
}

/* ────────── 回测 ────────── */

export function generateBacktestData(klines: Kline[]) {
  if (klines.length < 60) return null
  const closes = klines.map((k) => k.close)
  const ema21 = calcEMA(closes, 21)
  const ema55 = calcEMA(closes, 55)
  const adx = calcADX(klines, 14)

  let trades = 0; let wins = 0; let totalReturn = 0; let maxDrawdown = 0; let peak = 0
  let inPosition = false; let entryPrice = 0

  for (let i = 55; i < klines.length; i++) {
    const price = closes[i]
    const snap: IndicatorSnapshot = {
      ema21: ema21[i], ema55: ema55[i], adx: adx[i],
      atr14: 0, atr20avg: 0, atrExpanding: false, price,
      imbalanceRatio: 0, emaCrossover5m: 'neutral', emaCrossover15m: 'neutral',
      stopLossPrice: 0, stopLossPercent: 0,
    }
    const regime = determineRegime(snap)
    const score = calcQuantScore(snap)

    if (regime === 'bull_trend' && score.total >= 60 && !inPosition) {
      inPosition = true; entryPrice = price
    } else if ((regime !== 'bull_trend' || score.total < 60) && inPosition) {
      inPosition = false; trades++
      const ret = (price - entryPrice) / entryPrice * 100
      totalReturn += ret; if (ret > 0) wins++
    }
    peak = Math.max(peak, price)
    maxDrawdown = Math.max(maxDrawdown, (peak - price) / peak * 100)
  }

  const sharpe = trades > 0 ? (totalReturn / Math.max(1, trades)) * Math.sqrt(365 * 24) / 10 : 0
  return {
    trades, winRate: trades > 0 ? (wins / trades) * 100 : 0,
    totalReturn, maxDrawdown,
    sharpe: Math.min(5, Math.max(-5, sharpe)),
    avgReturn: trades > 0 ? totalReturn / trades : 0,
  }
}

/* ────────── #4: 入场信号评分 (1-100) ────────── */

/**
 * 当 generateSignal 返回 BUY/SELL 时，对此笔入场做 1-100 评分
 *
 * 5 个维度：
 *   市场状态对齐 30分 — 趋势市场 + 方向一致 = 满分
 *   订单簿确认   20分 — imbalance 强度
 *   MTF-EMA确认  15分 — 5m+15m 双周期金叉/死叉
 *   量化评分质量 20分 — quant score 映射
 *   波动率       15分 — ATR 扩张 + 合理波动
 */
export function calcEntryScore(
  snap: IndicatorSnapshot,
  regime: MarketRegime,
  signal: { action: string; confidence: string },
  score: QuantScore,
): EntryScore {
  const direction = signal.action === 'BUY' ? 'bull' : 'bear'

  // 1. 市场状态对齐 (0-30)
  let regimeScore = 0
  if (direction === 'bull' && regime === 'bull_trend') regimeScore = 30
  else if (direction === 'bear' && regime === 'bear_trend') regimeScore = 30
  else if (regime === 'bull_trend' || regime === 'bear_trend') regimeScore = 15
  else if (regime === 'transition') regimeScore = 8

  // 2. 订单簿确认 (0-20)
  const absImbalance = Math.abs(snap.imbalanceRatio)
  const orderBookScore = Math.min(20, (absImbalance / 0.5) * 20)

  // 3. MTF-EMA确认 (0-15)
  const bullishCross = snap.emaCrossover5m === 'bullish' || snap.emaCrossover15m === 'bullish'
  const bearishCross = snap.emaCrossover5m === 'bearish' || snap.emaCrossover15m === 'bearish'
  const bothBull = snap.emaCrossover5m === 'bullish' && snap.emaCrossover15m === 'bullish'
  const bothBear = snap.emaCrossover5m === 'bearish' && snap.emaCrossover15m === 'bearish'
  let mtfScore = 0
  if (direction === 'bull') {
    if (bothBull) mtfScore = 15
    else if (bullishCross) mtfScore = 8
    else mtfScore = 3
  } else {
    if (bothBear) mtfScore = 15
    else if (bearishCross) mtfScore = 8
    else mtfScore = 3
  }

  // 4. 量化评分质量 (0-20)
  const quantScore = Math.min(20, Math.max(0, (score.total / 100) * 20))

  // 5. 波动率 (0-15)
  let atrScore = 0
  if (snap.atrExpanding) atrScore = 10
  else atrScore = 5
  // ATR 占价格比在 0.5%~2% 之间 +5 分
  const atrRatio = snap.atr14 / snap.price * 100
  if (atrRatio >= 0.5 && atrRatio <= 2.0) atrScore += 5
  atrScore = Math.min(15, atrScore)

  const total = regimeScore + orderBookScore + mtfScore + quantScore + atrScore
  const clamped = Math.min(100, Math.max(1, total))

  let level: EntryScore['level'] = 'fair'
  if (clamped >= 80) level = 'excellent'
  else if (clamped >= 65) level = 'good'
  else if (clamped >= 45) level = 'fair'
  else level = 'poor'

  return {
    total: clamped,
    regimeScore, orderBookScore, mtfScore,
    quantScore, atrScore,
    breakdown: `状态${regimeScore}/30 · 订单簿${orderBookScore.toFixed(0)}/20 · MTF${mtfScore}/15 · 量化${quantScore.toFixed(0)}/20 · 波动${atrScore}/15`,
    level,
  }
}

/* ────────── #5: 入场计划（入场点/止损/止盈） ────────── */

/**
 * 生成清晰的入场计划
 * - 入场价：当前市场价 + 滑点区间
 * - 止损：ATR × ADX调整乘数
 * - 止盈：3档 (1.5x / 3x / 5x ATR)
 * - R:R 比率
 */
export function calcEntryPlan(
  price: number,
  atr14: number,
  adx: number,
  regime: MarketRegime,
  direction: 'long' | 'short',
  entryScore: EntryScore,
): EntryPlan {
  // --- 止损乘数 (同 calcAdaptiveStopLoss 逻辑) ---
  let slMultiplier = 2.0
  if (adx > 35) slMultiplier = 1.5
  else if (adx > 25) slMultiplier = 2.0
  else if (adx > 20) slMultiplier = 2.5
  else slMultiplier = 3.0
  if (regime === 'bull_trend' || regime === 'bear_trend') slMultiplier *= 0.9
  else slMultiplier *= 1.2

  const slDistance = atr14 * slMultiplier
  const stopLoss = direction === 'long' ? price - slDistance : price + slDistance
  const stopLossPercent = (slDistance / price) * 100

  // --- 止盈 3 档 ---
  const tp1Dist = atr14 * 1.5
  const tp2Dist = atr14 * 3.0
  const tp3Dist = atr14 * 5.0

  const takeProfit1 = direction === 'long' ? price + tp1Dist : price - tp1Dist
  const takeProfit2 = direction === 'long' ? price + tp2Dist : price - tp2Dist
  const takeProfit3 = direction === 'long' ? price + tp3Dist : price - tp3Dist
  const takeProfit1Percent = (tp1Dist / price) * 100
  const takeProfit2Percent = (tp2Dist / price) * 100
  const takeProfit3Percent = (tp3Dist / price) * 100

  // --- R:R ---
  const risk = slDistance
  const riskReward1 = tp1Dist / risk
  const riskReward2 = tp2Dist / risk
  const riskReward3 = tp3Dist / risk

  // --- 仓位建议 ---
  let positionSize: string
  if (entryScore.total >= 80) positionSize = '重仓 8-10%'
  else if (entryScore.total >= 65) positionSize = '正常 5-7%'
  else if (entryScore.total >= 45) positionSize = '轻仓 2-4%'
  else positionSize = '极小仓 1% 或不入场'

  // --- 入场滑点区间 ---
  const slippage = price * 0.001 // 0.1%
  const entrySlippage = direction === 'long'
    ? `$${(price - slippage).toFixed(0)} ~ $${(price + slippage * 2).toFixed(0)}`
    : `$${(price - slippage * 2).toFixed(0)} ~ $${(price + slippage).toFixed(0)}`

  return {
    direction,
    entryPrice: price,
    entrySlippage,
    stopLoss,
    stopLossPercent,
    stopLossReason: direction === 'long'
      ? `${slMultiplier.toFixed(1)}x ATR($${atr14.toFixed(1)}) 下方 · ADX=${adx.toFixed(1)}`
      : `${slMultiplier.toFixed(1)}x ATR($${atr14.toFixed(1)}) 上方 · ADX=${adx.toFixed(1)}`,
    takeProfit1, takeProfit1Percent,
    takeProfit2, takeProfit2Percent,
    takeProfit3, takeProfit3Percent,
    riskReward1, riskReward2, riskReward3,
    positionSize,
    score: entryScore,
  }
}

// ═════════════════════════════════════════════════════════════
// Bollinger V4 策略计算
// ═════════════════════════════════════════════════════════════

import type { BBandsResult, BBStage, V4ScoreBreakdown, V4ScoreResult } from '../types'

/** 计算布林带 (20,2) */
export function calcBollingerBands(close: number[], period = 20, std = 2): BBandsResult {
  const middle = calcSMA(close, period)
  const upper: (number | null)[] = []
  const lower: (number | null)[] = []
  const width: (number | null)[] = []
  for (let i = 0; i < close.length; i++) {
    if (i < period - 1 || middle[i] === null || isNaN(middle[i]!)) {
      upper.push(null); lower.push(null); width.push(null)
      continue
    }
    let sumSq = 0
    for (let j = i - period + 1; j <= i; j++) sumSq += (close[j] - middle[i]!) ** 2
    const sd = Math.sqrt(sumSq / period)
    const u = middle[i]! + std * sd
    const l = middle[i]! - std * sd
    upper.push(u)
    lower.push(l)
    width.push((u - l) / middle[i]!)
  }
  return { upper, middle, lower, width }
}

/** 检测布林带阶段 */
export function detectBBStage(bb: BBandsResult, closes: number[], i: number): BBStage {
  if (i < 5 || bb.upper[i] === null) return 'neutral'
  const wSlice = bb.width.slice(Math.max(0, i - 5), i + 1).filter(x => x !== null) as number[]
  const mSlice = bb.middle.slice(Math.max(0, i - 5), i + 1).filter(x => x !== null) as number[]
  if (wSlice.length < 3) return 'neutral'
  const expanding = wSlice[wSlice.length - 1] > wSlice[0]
  const midUp = mSlice.length >= 2 && mSlice[mSlice.length - 1] > mSlice[0]
  const aboveMid = closes[i] > bb.middle[i]!
  const squeezing = wSlice.length >= 4 && wSlice[wSlice.length - 1] < wSlice[0] * 0.95
  if (expanding && aboveMid && midUp) return 'expansion_bull'
  if (expanding && !aboveMid && !midUp) return 'expansion_bear'
  if (squeezing) return 'squeeze'
  if (expanding && i > 0 && closes[i] > bb.upper[i]! && closes[i - 1] <= bb.upper[i - 1]!) return 'breakout_up'
  return 'neutral'
}

/** 计算 V4 评分 */
export function calcV4Score(klines: Kline[]): V4ScoreResult {
  const i = klines.length - 1
  if (i < 20) return { total: 0, breakdown: {} as V4ScoreBreakdown, stage: 'neutral', allowTrade: false, entry: null, stopLoss: null, takeProfit: null, currentATR: 0 }

  const closes = klines.map(k => k.close)
  const highs = klines.map(k => k.high)
  const lows = klines.map(k => k.low)
  const bb = calcBollingerBands(closes)
  const atrVals = calcATR(klines, 14)

  const sortedW = bb.width.slice(Math.max(0, i - 100), i + 1).filter(w => w !== null).sort((a, b) => a! - b!) as number[]
  const curW = bb.width[i]!
  const wp = sortedW.length > 0 ? sortedW.indexOf(curW) / (sortedW.length - 1) : 0.5

  const wc5 = (bb.width[i] !== null && bb.width[i - 5] !== null) ? (bb.width[i]! - bb.width[i - 5]!) / bb.width[i - 5]! : 0
  const avgA = atrVals.slice(Math.max(0, i - 100), i + 1).filter(a => !isNaN(a))
  const aMean = avgA.length > 0 ? avgA.reduce((a, b) => a + b, 0) / avgA.length : 0

  const bd: V4ScoreBreakdown = {
    widthLow: wp <= 0.2 ? 20 : 0,
    widthExpanding: (wc5 > 0.02 && wp <= 0.2) ? 20 : (wc5 > 0.02 ? 10 : 0),
    midSlope: (bb.middle[i] && bb.middle[i - 3] && bb.middle[i]! > bb.middle[i - 3]! * 1.001) ? 10 : 0,
    bandDirection: (bb.upper[i] && bb.upper[i - 3] && bb.lower[i] && bb.lower[i - 3] && bb.upper[i]! > bb.upper[i - 3]! && bb.lower[i]! > bb.lower[i - 3]!) ? 10 : 0,
    upperBreak: (i > 0 && closes[i] > bb.upper[i]! && closes[i - 1] <= bb.upper[i - 1]!) ? 15 : 0,
    pullbackSuccess: 0,
    newHigh: closes[i] >= Math.max(...closes.slice(Math.max(0, i - 10), i + 1)) ? 5 : 0,
    atrNormal: (atrVals[i] && aMean > 0 && atrVals[i] < aMean * 2) ? 5 : 0,
  }
  if (bd.upperBreak > 0 && closes[i - 1] > bb.middle[i - 1]! && closes[i - 1] <= bb.upper[i - 1]!) {
    bd.pullbackSuccess = 15
  }

  const total = Object.values(bd).reduce((a, b) => a + b, 0)
  const stage = detectBBStage(bb, closes, i)
  const allow = total >= 85
  const curA = atrVals[i] || 0
  const avgW = bb.width.slice(Math.max(0, i - 50), i + 1).filter(w => w !== null).reduce((a, b) => a + b!, 0) / Math.max(1, bb.width.slice(Math.max(0, i - 50), i + 1).filter(w => w !== null).length)

  let entry = null, sl = null, tp = null
  if (allow && bd.upperBreak > 0) {
    entry = closes[i]
    const sm = (bb.width[i]! < avgW) ? 1.0 : 2.0
    sl = entry - curA * sm
    tp = entry + curA * 4
  }
  return { total, breakdown: bd, stage, allowTrade: allow, entry, stopLoss: sl, takeProfit: tp, currentATR: curA }
}
