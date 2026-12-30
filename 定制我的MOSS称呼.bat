@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ====================================================================
echo   定制你的专属 MOSS 开机称呼语音（离线合成 + 电影近场 DSP 精调）
echo ====================================================================
echo.
echo 依赖：Python 3.9+（pip install edge-tts miniaudio numpy）
echo.
set /p OP_NAME=请输入你想让 MOSS 称呼你的名字（留空则读取 prefs.json 或使用「操作员」）: 
echo.
python "boot-pack\sfx\build_moss_boot_voices.py" "%OP_NAME%" --sync-runtime
if errorlevel 1 (
  echo.
  echo [!] 生成失败，请先执行: pip install edge-tts miniaudio numpy
  pause
  exit /b 1
)
echo.
echo [√] 专属 MOSS 语音已生成并热同步到运行时目录！无需重启，直接按 Ctrl + Alt + M 即可试听！
pause
