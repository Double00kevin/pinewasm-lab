# PineWASM Lab launcher (used by the "PineWASM Lab" desktop shortcut).
# Starts the local dashboard for the most recent run, hidden, and opens it in the default browser.
# Local only: the server binds 127.0.0.1. Read-only: it only shows results; it places no orders.
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$port = 8765
Set-Location $repo

# Newest study = the runs/<name> folder whose study.json changed last (skip parity checks).
$newest = Get-ChildItem -Path (Join-Path $repo 'runs') -Directory |
    Where-Object { $_.Name -ne 'parity' -and (Test-Path (Join-Path $_.FullName 'study.json')) } |
    Sort-Object { (Get-Item (Join-Path $_.FullName 'study.json')).LastWriteTime } -Descending |
    Select-Object -First 1
if (-not $newest) {
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show('No runs found in runs\ yet.', 'PineWASM Lab') | Out-Null
    exit 1
}
$study = $newest.Name

# If our own dashboard server already holds the port, restart it on the newest study.
$listener = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($listener) {
    $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $($listener.OwningProcess)"
    if ($proc.CommandLine -like '*dashboard*serve.mjs*') {
        Stop-Process -Id $proc.ProcessId -Force
        Start-Sleep -Milliseconds 500
    } else {
        Add-Type -AssemblyName PresentationFramework
        [System.Windows.MessageBox]::Show("Port $port is used by another program ($($proc.Name)).", 'PineWASM Lab') | Out-Null
        exit 1
    }
}

Start-Process -FilePath 'node' -ArgumentList @('dashboard\serve.mjs', '--study', $study, '--port', "$port") `
    -WorkingDirectory $repo -WindowStyle Hidden

# Wait up to 10 s for the server, then open the browser.
for ($i = 0; $i -lt 40; $i++) {
    try { Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$port/" -TimeoutSec 1 | Out-Null; break } catch { Start-Sleep -Milliseconds 250 }
}
Start-Process "http://127.0.0.1:$port/"
