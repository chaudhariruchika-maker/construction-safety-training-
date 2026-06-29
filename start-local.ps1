$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

function Test-PortListening {
  param([int]$Port)

  try {
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop | Select-Object -First 1
    return $null -ne $conn
  } catch {
    return $false
  }
}

function Start-BackgroundServer {
  param(
    [string]$Name,
    [int]$Port,
    [string]$FilePath,
    [string[]]$ArgumentList,
    [int]$StartupTimeoutSeconds = 60
  )

  if (Test-PortListening -Port $Port) {
    Write-Host "$Name already listening on port $Port"
    return
  }

  Start-Process -FilePath $FilePath -ArgumentList $ArgumentList -WorkingDirectory $root -WindowStyle Hidden | Out-Null
  $deadline = (Get-Date).AddSeconds($StartupTimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 500
    if (Test-PortListening -Port $Port) {
      Write-Host "$Name started on port $Port"
      return
    }
  }

  throw "$Name failed to start on port $Port"
}

Start-BackgroundServer -Name "Vite viewer" -Port 8080 -FilePath "npm.cmd" -ArgumentList @("run", "dev")
Start-BackgroundServer -Name "Backend API" -Port 8001 -FilePath "python" -ArgumentList @("-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", "8001")

Write-Host ""
Write-Host "Viewer:  http://localhost:8080/"
Write-Host "Backend: http://127.0.0.1:8001/api/health"
