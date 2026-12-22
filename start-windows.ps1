<#
.SYNOPSIS
    Starts both the FastAPI backend and Vite React frontend on Windows.
#>

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not (Test-Path "$Root\.env")) {
    Write-Host "Creating .env from .env.example..." -ForegroundColor Yellow
    Copy-Item "$Root\.env.example" "$Root\.env"
}

$BackendPython = "$Root\backend\.venv\Scripts\python.exe"
if (-not (Test-Path $BackendPython)) {
    Write-Host "Creating Python virtual environment and installing backend requirements..." -ForegroundColor Cyan
    python -m venv "$Root\backend\.venv"
    & $BackendPython -m pip install -r "$Root\backend\requirements.txt"
}

if (-not (Test-Path "$Root\frontend\node_modules")) {
    Write-Host "Installing frontend npm dependencies..." -ForegroundColor Cyan
    Push-Location "$Root\frontend"
    npm.cmd install
    Pop-Location
}

Write-Host "Starting FastAPI backend on http://127.0.0.1:8000 ..." -ForegroundColor Green
$BackendProc = Start-Process -FilePath $BackendPython `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--reload", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory "$Root\backend" `
    -PassThru

Write-Host "Starting React frontend on http://localhost:5173 ..." -ForegroundColor Green
try {
    Push-Location "$Root\frontend"
    npm.cmd run dev
}
finally {
    Pop-Location
    if ($BackendProc -and -not $BackendProc.HasExited) {
        Write-Host "Stopping backend server..." -ForegroundColor Yellow
        Stop-Process -Id $BackendProc.Id -Force
    }
}
