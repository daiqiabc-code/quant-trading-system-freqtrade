@echo off
chcp 65001 >nul
title Market Regime - Freqtrade Setup
cd /d "%~dp0"

echo ════════════════════════════════════════
echo  🤖 Freqtrade 策略部署助手
echo  Market Regime 自动交易
echo ════════════════════════════════════════
echo.

:check_method
echo 选择部署方式:
echo.
echo  [1] Docker 部署（推荐，最简单）
echo  [2] 本地 Python 部署
echo  [3] 查看说明后退出
echo.
set /p method="请输入 (1/2/3): "

if "%method%"=="1" goto docker_setup
if "%method%"=="2" goto local_setup
if "%method%"=="3" goto show_help
goto check_method

:docker_setup
echo.
echo [1/4] 检查 Docker...
docker --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ 未安装 Docker，请先安装: https://docker.com
    echo    然后重新运行本脚本
    pause
    exit /b
)
echo ✅ Docker 已安装

echo [2/4] 创建 user_data 目录...
mkdir user_data\strategies user_data\config 2>nul

echo [3/4] 复制策略文件...
copy strategy_market_regime.py user_data\strategies\ /Y >nul

echo [4/4] 配置提示
echo.
echo ⚠️  请编辑 freqtrade-config.json.example:
echo    1. 复制为 user_data\config.json
echo    2. 填入你的 Binance API Key 和 Secret
echo    3. 将 dry_run 改为 false（实盘时）
echo.
echo 完成后启动：
echo   docker compose up -d
echo.
echo 查看日志：
echo   docker compose logs -f
echo.
pause
exit /b

:local_setup
echo.
echo [1/4] 检查 Python...
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ 未安装 Python，请先安装 Python 3.10+
    pause
    exit /b
)
echo ✅ Python 已安装

echo [2/4] 安装 Freqtrade...
pip install freqtrade 2>nul
if %errorlevel% neq 0 (
    pip install freqtrade --user
)
echo ✅ Freqtrade 安装完成

echo [3/4] 创建策略目录...
mkdir user_data 2>nul
freqtrade create-userdir --userdir user_data 2>nul
mkdir user_data\strategies 2>nul
copy strategy_market_regime.py user_data\strategies\ /Y >nul

echo [4/4] 配置提示
echo.
echo ⚠️  复制配置文件:
echo    copy freqtrade-config.json.example user_data\config.json
echo.
echo    然后编辑 user_data\config.json，填入 API Key
echo.
echo 回测测试:
echo   freqtrade backtesting --strategy MarketRegimeStrategy --config user_data\config.json
echo.
echo 实盘启动:
echo   freqtrade trade --strategy MarketRegimeStrategy --config user_data\config.json
echo.
pause
exit /b

:show_help
echo.
echo ════════════════════════════════════════
echo  Freqtrade 策略 — 快速指南
echo ════════════════════════════════════════
echo.
echo 文件说明:
echo   strategy_market_regime.py      ← 策略主文件
echo   freqtrade-config.json.example  ← 配置文件模板
echo   docker-compose.yml             ← Docker 部署
echo.
echo 步骤:
echo   1. 注册 Binance，生成 API Key（开启 Futures 权限）
echo   2. 复制配置文件: cp freqtrade-config.json.example user_data/config.json
echo   3. 填入 API Key 和 Secret
echo   4. 先用 --dry-run 跑2周验证
echo   5. 确认无误后改为实盘
echo.
echo 推荐先用 Docker 部署:
echo   docker compose up -d
echo   docker compose logs -f
echo.
pause
exit /b
