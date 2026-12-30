@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ====================================================================
echo   Antigravity x 流浪地球2 · 550W (MOSS) 全家桶 - 一键卸载
echo ====================================================================
echo.
echo 正在无损剥离侧边栏额度卡与开机补丁（保留其他插件与汉化），完成后重启 Antigravity...
echo.
node setup.cjs --uninstall --kill --relaunch
if errorlevel 1 (
  echo.
  echo [!] 卸载失败，请确认 Node.js 18+ 已安装且具有目录权限。
  pause
  exit /b 1
)
echo.
echo [√] 已卸载完成！
timeout /t 3 >nul
