@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ^>^>^> Market Regime 自动交易机器人 ^<^<^<
echo ^>^> 使用 Ctrl+C 停止
echo.
echo [1] Paper模式（只记录，不下单）
echo [2] Live模式（真实交易）
echo.
set /p mode="选择模式 (1/2): "
if "%mode%"=="1" (
  echo 启动 Paper 模式...
  start "BTC-Trading-Bot" /B /MIN node engine.mjs
  echo 机器人已在后台启动，日志: bot.log
  echo 查看日志: type bot.log
) else if "%mode%"=="2" (
  echo 启动 Live 模式...
  echo 请先确认 config.local.mjs 中已配置 API Key!
  pause
  start "BTC-Trading-Bot" /B /MIN node engine.mjs
) else (
  echo 无效选择
  pause
)
