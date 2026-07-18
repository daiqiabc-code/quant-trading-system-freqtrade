/**
 * 📲 微信通知服务
 *
 * 支持两种推送方式：
 *   1. Server酱 (sct.ftqq.com) — 免费额度
 *   2. PushPlus (pushplus.plus) — 免费额度
 *
 * 用户需自行申请 Token 并在前端配置。
 * 通知仅在产生 BUY/SELL 信号时触发。
 */

import type { EntryPlan, StrategySignal } from '../types'

const CONFIG_KEY = 'market_regime_notify_config'

export interface NotifyConfig {
  provider: 'serverchan' | 'pushplus' | 'none'
  token: string
  enabled: boolean
}

/* ────────── 配置管理 ────────── */

export function getNotifyConfig(): NotifyConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* ignore */ }
  return { provider: 'none', token: '', enabled: false }
}

export function saveNotifyConfig(config: NotifyConfig) {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config))
}

/* ────────── 推送 ────────── */

export async function sendSignalNotification(
  signal: StrategySignal,
  plan: EntryPlan,
): Promise<{ ok: boolean; msg: string }> {
  const config = getNotifyConfig()
  if (!config.enabled || !config.token || config.provider === 'none') {
    return { ok: false, msg: '通知未配置或已禁用' }
  }

  const direction = signal.action === 'BUY' ? '🟢 做多' : '🔴 做空'
  const emoji = signal.action === 'BUY' ? '🟢' : '🔴'
  const score = plan.score.level === 'excellent' ? '🌟🌟🌟' : plan.score.level === 'good' ? '✅' : '⚠️'

  const title = `${emoji} BTC ${direction} 信号 | 评分 ${plan.score.total}`
  const content = [
    `## ${title}`,
    `**评分**: ${plan.score.total}/100 (${plan.score.level})`,
    `**入场价**: $${plan.entryPrice.toLocaleString()}`,
    `**止损**: $${plan.stopLoss.toLocaleString()} (-${plan.stopLossPercent.toFixed(2)}%)`,
    `**TP1**: $${plan.takeProfit1.toLocaleString()} (+${plan.takeProfit1Percent.toFixed(2)}%)`,
    `**TP2**: $${plan.takeProfit2.toLocaleString()} (+${plan.takeProfit2Percent.toFixed(2)}%)`,
    `**TP3**: $${plan.takeProfit3.toLocaleString()} (+${plan.takeProfit3Percent.toFixed(2)}%)`,
    `**R:R**: 1:${plan.riskReward1.toFixed(1)} / ${plan.riskReward2.toFixed(1)} / ${plan.riskReward3.toFixed(1)}`,
    `**仓位**: ${plan.positionSize}`,
    `**${score} ${plan.score.breakdown}**`,
    '',
    `*Market Regime 量化交易系统 · 自动推送*`,
  ].join('\n')

  try {
    if (config.provider === 'serverchan') {
      const resp = await fetch(`https://sctapi.ftqq.com/${config.token}.send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, desp: content }),
      })
      const data = await resp.json()
      if (data.code === 0) return { ok: true, msg: 'Server酱推送成功' }
      return { ok: false, msg: `Server酱错误: ${data.message}` }
    }

    if (config.provider === 'pushplus') {
      const resp = await fetch('https://www.pushplus.plus/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: config.token,
          title,
          content,
          template: 'markdown',
        }),
      })
      const data = await resp.json()
      if (data.code === 200) return { ok: true, msg: 'PushPlus推送成功' }
      return { ok: false, msg: `PushPlus错误: ${data.msg}` }
    }

    return { ok: false, msg: '不支持的推送方式' }
  } catch (e) {
    return { ok: false, msg: `推送失败: ${(e as Error).message}` }
  }
}

/** 测试通知连通性 */
export async function testNotify(): Promise<{ ok: boolean; msg: string }> {
  const config = getNotifyConfig()
  if (!config.token) return { ok: false, msg: '请先配置 Token' }

  const testContent = `## 🔔 通知测试\n\n推送配置测试成功！\n\n*Market Regime 量化交易系统*`
  try {
    if (config.provider === 'serverchan') {
      const resp = await fetch(`https://sctapi.ftqq.com/${config.token}.send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'BTC 量化系统 · 通知测试', desp: testContent }),
      })
      const data = await resp.json()
      return data.code === 0
        ? { ok: true, msg: '测试消息已发送到微信' }
        : { ok: false, msg: `Server酱错误: ${data.message}` }
    }
    if (config.provider === 'pushplus') {
      const resp = await fetch('https://www.pushplus.plus/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: config.token, title: 'BTC 量化系统 · 通知测试', content: testContent, template: 'markdown' }),
      })
      const data = await resp.json()
      return data.code === 200
        ? { ok: true, msg: '测试消息已发送到微信' }
        : { ok: false, msg: `PushPlus错误: ${data.msg}` }
    }
    return { ok: false, msg: '不支持的推送方式' }
  } catch (e) {
    return { ok: false, msg: `推送失败: ${(e as Error).message}` }
  }
}
