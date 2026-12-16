$ErrorActionPreference = 'Stop'
$projectDirectory = Split-Path -Parent $PSScriptRoot
$existingListener = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($existingListener) { Write-Output 'Port 3000 already has a listener. Open http://127.0.0.1:3000/control'; exit 0 }
New-Item -ItemType Directory -Path (Join-Path $projectDirectory 'data') -Force | Out-Null
$nodeExecutable = (Get-Command node).Source
$serverScript = Join-Path $projectDirectory 'dist/server.js'
if (!(Test-Path -LiteralPath $serverScript)) { throw 'Run npm run build first.' }
$process = Start-Process -FilePath $nodeExecutable -ArgumentList @('"' + $serverScript + '"') -WorkingDirectory $projectDirectory -WindowStyle Hidden -RedirectStandardOutput (Join-Path $projectDirectory 'data/server.log') -RedirectStandardError (Join-Path $projectDirectory 'data/server-error.log') -PassThru
$process.Id | Set-Content -LiteralPath (Join-Path $projectDirectory 'data/server.pid')
Write-Output "OffScript started as process $($process.Id): http://127.0.0.1:3000/control"
