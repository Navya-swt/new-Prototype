@echo off
setlocal
cd /d "%~dp0"
set NEXT_TELEMETRY_DISABLED=1

echo [1/2] 检查本机 3100 是否有服务...
powershell -NoProfile -Command "try { (Invoke-WebRequest -Uri 'http://127.0.0.1:3100/api/state' -UseBasicParsing -TimeoutSec 3) | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 (
  echo     没有检测到服务，先起一个生产服务器窗口...
  start "TimeLedger Server" cmd /c "start-prod.cmd"
  timeout /t 12 >nul
)

echo [2/2] 通过 SSH 建立临时公网链接（Ctrl+C 结束）...
echo.
echo ============================================================
echo  几秒后会打印一行 https://xxxx.app.lhr.life 的地址，
echo  把那个地址交给评审即可。关掉本窗口，链接立即失效。
echo  提示：免费通道的域名会不定期轮换，重新运行会拿到新地址。
echo ============================================================
echo.

ssh -T -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -R 80:localhost:3100 nokey@localhost.run

echo.
echo 隧道已结束。
pause
