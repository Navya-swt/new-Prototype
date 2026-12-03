@echo off
setlocal
cd /d "%~dp0"
set NEXT_TELEMETRY_DISABLED=1

if not exist "node_modules" (
  echo [1/3] 安装依赖...
  call npm install --no-audit --no-fund || goto :fail
)

if not exist ".next\BUILD_ID" (
  echo [2/3] 生产构建...
  call npm run build || goto :fail
)

echo [3/3] 启动生产服务器: http://localhost:3100
start "" http://localhost:3100
call npm start
goto :eof

:fail
echo [x] 启动失败，先把上面的报错发给开发者。
pause
