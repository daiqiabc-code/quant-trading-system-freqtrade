#!/bin/bash
# ============================================
# Market Regime Freqtrade 一键部署脚本
# 适用: 任何 Linux VPS / 云服务器
# 用法: bash start_freqtrade_quick.sh
# ============================================

set -e

echo "======================================"
echo " 🤖 Market Regime 一键部署"
echo "======================================"

# 1. 检查 Docker
if ! command -v docker &> /dev/null; then
    echo ">>> 安装 Docker..."
    curl -fsSL https://get.docker.com | bash
    sudo usermod -aG docker $USER
fi
echo "✅ Docker 已就绪"

# 2. 拉取 Freqtrade 镜像
echo ">>> 拉取 Freqtrade 镜像..."
docker pull freqtradeorg/freqtrade:stable

# 3. 创建目录结构
echo ">>> 创建目录结构..."
mkdir -p ~/freqtrade/user_data/strategies
mkdir -p ~/freqtrade/user_data/config

# 4. 下载策略文件和配置
echo ">>> 下载策略文件..."
curl -sL -o ~/freqtrade/user_data/strategies/strategy_market_regime.py \
  https://raw.githubusercontent.com/你的仓库/main/strategy_market_regime.py

# 5. 创建配置文件
echo ">>> 请现在配置 API Key"
cat > ~/freqtrade/user_data/config.json << 'CONFIGEOF'
{
    "max_open_trades": 1,
    "stake_currency": "USDT",
    "stake_amount": 50,
    "dry_run": true,
    "trading_mode": "futures",
    "margin_mode": "isolated",
    "exchange": {
        "name": "binance",
        "key": "你的API_KEY",
        "secret": "你的SECRET_KEY"
    },
    "pair_whitelist": ["BTC/USDT"],
    "api_server": {
        "enabled": true,
        "listen_ip_address": "0.0.0.0",
        "listen_port": 8080,
        "username": "admin",
        "password": "your_password"
    }
}
CONFIGEOF

echo ""
echo "======================================"
echo " 🎯 部署完成！接下来："
echo "======================================"
echo ""
echo "  1. 编辑配置文件："
echo "     nano ~/freqtrade/user_data/config.json"
echo "     → 填入你的 API Key 和 Secret"
echo ""
echo "  2. 先干跑测试："
echo "     docker run --rm -it \\"
echo "       -v ~/freqtrade/user_data:/freqtrade/user_data \\"
echo "       freqtradeorg/freqtrade:stable \\"
echo "       trade --strategy MarketRegimeStrategy \\"
echo "       --config /freqtrade/user_data/config.json \\"
echo "       --dry-run"
echo ""
echo "  3. 确认无误后后台运行："
echo "     docker run -d --name market_regime_bot \\"
echo "       --restart unless-stopped \\"
echo "       -v ~/freqtrade/user_data:/freqtrade/user_data \\"
echo "       freqtradeorg/freqtrade:stable \\"
echo "       trade --strategy MarketRegimeStrategy \\"
echo "       --config /freqtrade/user_data/config.json"
echo ""
echo "  4. 查看日志："
echo "     docker logs -f market_regime_bot"
echo ""
echo "======================================"
