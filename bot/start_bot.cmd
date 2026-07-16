@echo off
chcp 65001 >nul
title 🤖 Market Regime 自动交易机器人

set PYTHON=C:\Users\Administrator\.workbuddy\binaries\python\versions\3.13.12\python.exe
if not exist "%PYTHON%" set PYTHON=python

echo.
echo  ╔═══════════════════════════════════════════╗
echo  ║   🤖  Market Regime 自动交易机器人        ║
echo  ║                                           ║
echo  ║   周期: 15m     模式: paper（纸交）        ║
echo  ║   检测间隔: 5分钟                          ║
echo  ║                                           ║
echo  ║   ✅ 本窗口可最小化，不要关闭              ║
echo  ║   ✅ 浏览器可关，完全独立运行              ║
echo  ║                                           ║
echo  ║   查看日志: type bot.log                   ║
echo  ║   查看交易: type trades.json               ║
echo  ╚═══════════════════════════════════════════╝
echo.

"%PYTHON%" "%~dp0bot.py"

pause
