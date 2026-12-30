@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ====================================================================
echo   Antigravity x 流浪地球2 · 550W (MOSS) 全家桶 - 一键安装
echo ====================================================================
echo.
echo [1/2] 同步《流浪地球2 · 550W MOSS》双模式原生主题与开机动画素材...
echo [2/2] 校验并写入左侧额度卡 + 原生首屏开机引擎（保留猫娘观察窗与汉化补丁）...
echo.
node setup.cjs --kill --relaunch
if errorlevel 1 (
  echo.
  echo [!] 安装失败，请确认 Node.js 18+ 已安装且具有 Antigravity 目录写入权限。
  pause
  exit /b 1
)
echo.
echo [√] 安装成功！Antigravity 已自动重启：
echo     - 请在 Settings -^> Appearance -^> Preset 选择「流浪地球2 · MOSS」主题
echo     - 随时按 Ctrl + Alt + M 重播 550W / MOSS 电影级开机动画
echo     - 如需把 MOSS 语音里的「操作员」改成你的专属称呼，双击「定制我的MOSS称呼.bat」
timeout /t 4 >nul
