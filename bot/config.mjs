/**
 * 🔐 自动交易机器人配置
 *
 * 使用方式：
 *   1. 复制此文件为 config.local.mjs
 *   2. 填入你的 Binance API Key 和 Secret Key
 *   3. 设置 TRADING_MODE 为 'live' 或 'paper'
 *
 * API Key 需要开通合约交易权限（Enable Futures）
 * 建议先用 paper 模式测试
 */

export default {

  /* ─── 交易参数 ─── */

  SYMBOL: 'BTCUSDT',
  TIMEFRAME: '15m',         // 检测周期: 1m | 5m | 15m | 1h | 4h
  TRADING_MODE: 'paper',    // 'paper' = 只记录日志不下单 | 'live' = 真实下单
  QUANTITY: 0.001,           // 每单 BTC 数量（0.001 = 约 $50-70）

  // 信号阈值（与前端一致）
  SCORE_THRESHOLD: 45,
  CONFIRM_THRESHOLD: 2,

  // 每轮检测间隔（毫秒）
  SCAN_INTERVAL: 5 * 60 * 1000,  // 5分钟

  // 止损止盈（ATR 倍数）
  STOP_LOSS_ATR: 2.0,
  TAKE_PROFIT_ATR: 3.0,

  // 最大持仓数（同时只能有一单）
  MAX_POSITIONS: 1,

  /* ─── Binance API ─── */

  // 填入你的 API Key（或者保持空，在 config.local.mjs 中填入）
  API_KEY: '',
  SECRET_KEY: '',

  // API 端点（现货用 api, 合约用 fapi）
  BASE_URL: 'https://fapi.binance.com',
}
