# 方案B：Freqtrade 自动交易

**推荐方案** — 部署到任意有网络的服务器（VPS / 云服务器），24/7 运行。

## 文件清单

| 文件 | 说明 |
|------|------|
| `strategy_market_regime.py` | 策略主文件（核心） |
| `freqtrade-config.json.example` | 配置文件模板 |
| `docker-compose.yml` | Docker 一键部署 |
| `setup_freqtrade.cmd` | 部署助手脚本 |

## 部署步骤

### 方式一：Docker 部署（推荐）

```bash
# 1. 复制配置文件
cp freqtrade-config.json.example user_data/config.json

# 2. 编辑配置文件 → 填入你的 Binance API Key
#    (需要合约交易权限: Enable Futures)

# 3. 启动
docker compose up -d

# 4. 查看日志
docker compose logs -f
```

### 方式二：本地 Python

```bash
# 1. 安装
pip install freqtrade

# 2. 创建策略目录
mkdir -p user_data/strategies
cp strategy_market_regime.py user_data/strategies/

# 3. 复制并编辑配置
cp freqtrade-config.json.example user_data/config.json

# 4. 先回测验证
freqtrade backtesting \
  --strategy MarketRegimeStrategy \
  --config user_data/config.json \
  --timerange 20250101-

# 5. 干跑测试（不下真单）
freqtrade trade \
  --strategy MarketRegimeStrategy \
  --config user_data/config.json \
  --dry-run

# 6. 确认无误后改为实盘
#    → 修改 config.json: "dry_run": false
#    → 启动交易
freqtrade trade \
  --strategy MarketRegimeStrategy \
  --config user_data/config.json
```

## 策略核心逻辑

```
1. 每根15分钟K线计算:
   - EMA21/55（趋势方向）
   - ADX（趋势强度）
   - ATR（波动率）
   → 判定市场状态: bull_trend / bear_trend / range / transition

2. 做多条件:
   - 市场状态 = bull_trend
   - 量化评分 ≥ 45
   - ADX ≥ 25 且 ADX 在上升
   - 成交量有效
   - 不在价格顶部

3. 出场条件:
   - 市场状态变为 bear_trend / range
   - EMA9 跌破 EMA21（短线死叉）
   - 自定义止损: 强趋势 -5% / 正常 -3.5% / 弱趋势 -2.5%

4. 保护机制:
   - 冷却期: 平仓后等4根K线
   - 止损保护: 24根K线内止损超3次暂停6根
   - 最长持仓: 120根K线强制平仓
```
