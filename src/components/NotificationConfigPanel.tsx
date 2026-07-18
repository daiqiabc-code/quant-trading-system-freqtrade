import React, { useState, useEffect } from 'react'
import { getNotifyConfig, saveNotifyConfig, testNotify } from '../utils/notification'
import type { NotifyConfig } from '../utils/notification'

export default function NotificationConfigPanel() {
  const [config, setConfig] = useState<NotifyConfig>(getNotifyConfig())
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => { setConfig(getNotifyConfig()) }, [])

  const handleSave = () => {
    saveNotifyConfig(config)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    const result = await testNotify()
    setTestResult(result)
    setTesting(false)
  }

  return (
    <div className="glass-card p-5 animate-slide-up">
      <h3 className="section-title">📲 微信通知</h3>

      <div className="text-[11px] text-gray-400 leading-relaxed mb-3">
        当系统发出 BUY/SELL 信号时，自动推送到微信。
        支持 <a href="https://sct.ftqq.com" target="_blank" rel="noreferrer" className="text-brand-400 hover:underline">Server酱</a>
        {' · '}
        <a href="https://www.pushplus.plus" target="_blank" rel="noreferrer" className="text-brand-400 hover:underline">PushPlus</a>
      </div>

      {/* 提供商选择 */}
      <div className="flex gap-2 mb-3">
        {(['none', 'serverchan', 'pushplus'] as const).map((p) => (
          <button
            key={p}
            className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-all ${
              config.provider === p
                ? 'bg-brand-600 text-white'
                : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
            }`}
            onClick={() => setConfig({ ...config, provider: p, enabled: p !== 'none' })}
          >
            {p === 'none' ? '关闭' : p === 'serverchan' ? 'Server酱' : 'PushPlus'}
          </button>
        ))}
      </div>

      {config.provider !== 'none' && (
        <>
          {/* Token 输入 */}
          <input
            className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-xs font-mono text-gray-200 placeholder-gray-600 mb-2 focus:outline-none focus:border-brand-500"
            placeholder={`输入${config.provider === 'serverchan' ? 'Server酱' : 'PushPlus'} SendKey / Token`}
            value={config.token}
            onChange={(e) => setConfig({ ...config, token: e.target.value })}
          />

          {/* 启用开关 + 操作 */}
          <div className="flex items-center gap-2">
            <button
              className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-all ${
                config.enabled ? 'bg-green-600/20 text-green-400 border border-green-600/30' : 'bg-gray-800 text-gray-500'
              }`}
              onClick={() => setConfig({ ...config, enabled: !config.enabled })}
            >
              {config.enabled ? '✅ 已启用' : '⏸ 已暂停'}
            </button>

            <button
              className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 text-gray-400 hover:bg-gray-700 font-medium transition-all"
              onClick={handleSave}
            >
              {saved ? '✅ 已保存' : '💾 保存'}
            </button>

            {config.token && (
              <button
                className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 text-gray-400 hover:bg-gray-700 font-medium transition-all disabled:opacity-50"
                onClick={handleTest}
                disabled={testing}
              >
                {testing ? '发送中...' : '📤 测试'}
              </button>
            )}
          </div>

          {/* 测试结果 */}
          {testResult && (
            <div
              className={`text-xs rounded-lg p-2 mt-2 ${
                testResult.ok ? 'text-green-400 bg-green-400/5 border border-green-400/15' : 'text-red-400 bg-red-400/5 border border-red-400/15'
              }`}
            >
              {testResult.ok ? '✅ ' : '❌ '}{testResult.msg}
            </div>
          )}
        </>
      )}

      {config.provider === 'none' && (
        <div className="text-xs text-gray-600 text-center py-2">
          选择一个推送服务并配置 Token 即可启用
        </div>
      )}
    </div>
  )
}
