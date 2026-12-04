@echo off
setlocal
cd /d "%~dp0"
set NEXT_TELEMETRY_DISABLED=1

if not exist "cloudflared.exe" (
  echo [1/3] 下载 cloudflared（约 40MB，只需一次）...
  curl.exe -L --fail -o cloudflared.exe https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
  if errorlevel 1 (
    echo [x] 下载失败。可以手动下载后放到本目录：
    echo     https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
    pause
    exit /b 1
  )
)

echo [2/3] 检查本机 3100 是否有服务...
powershell -NoProfile -Command "try { (Invoke-WebRequest -Uri 'http://127.0.0.1:3100/api/state' -UseBasicParsing -TimeoutSec 3) | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  echo     没有检测到服务，先帮你起一个生产服务器窗口...
  start "TimeLedger Server" cmd /c "start-prod.cmd"
  timeout /t 12 >nul
)

echo [3/3] 创建公网临时链接（按 Ctrl+C 结束）...
echo.
echo ============================================================
echo  下面会打印一个 https://xxxx.trycloudflare.com 的地址，
echo  把那个地址交给评审即可。关掉本窗口，链接立即失效。
echo ============================================================
echo.
cloudflared.exe tunnel --url http://localhost:3100

echo.
echo 隧道已结束。
pause
