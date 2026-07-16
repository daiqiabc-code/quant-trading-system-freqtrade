@echo off
chcp 65001 >nul
title Market Regime - 本地自动交易

echo ════════════════════════════════════════
echo  🤖 本地自动交易启动器
echo  原理: 用浏览器内核保持运行
echo  注意: 本窗口最小化即可，不要关闭
echo ════════════════════════════════════════
echo.

:: 启动开发服务器（如果还没运行）
echo [1/2] 检查开发服务器...
curl -s -o NUL http://localhost:5173/ 2>nul
if %errorlevel% neq 0 (
    echo 正在启动 Vite 开发服务器...
    start /B "" "C:\Users\Administrator\.workbuddy\binaries\node\versions\22.12.0\node.exe" node_modules/vite/bin/vite.js --host 0.0.0.0 --port 5173
    timeout /t 5 /nobreak >nul
)
echo ✅ 开发服务器就绪

:: 用 Microsoft Edge 打开页面（无痕模式，避免缓存问题）
echo [2/2] 打开交易面板...
start msedge --new-window --incognito http://localhost:5173/

echo.
echo ════════════════════════════════════════
echo  ✅ 已完成！
echo.
echo  👉 在网页上找到「⚡ 自动交易」面板
echo  👉 点击「运行中」
echo  👉 把本窗口最小化即可（不要关闭）
echo.
echo  ⚠️ 防休眠设置：
echo     控制面板 → 电源选项 → 关闭显示器: 从不
echo                              睡眠: 从不
echo.
echo  📊 查看交易记录：
echo     打开浏览器按 F12 → Console
echo     或查看 bot/trades.json
echo ════════════════════════════════════════
echo.
pause
