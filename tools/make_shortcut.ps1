# Creates a desktop shortcut named "PineWASM Lab" that runs "PineWASM Lab.cmd" from this repo.
# Run once, in PowerShell (no admin needed). Running it again replaces the shortcut.
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\make_shortcut.ps1
$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
$target = Join-Path $repo 'PineWASM Lab.cmd'
if (-not (Test-Path -LiteralPath $target)) { throw "Not found: $target" }

$desktop = [Environment]::GetFolderPath('Desktop')  # follows OneDrive desktop redirection
$lnk = Join-Path $desktop 'PineWASM Lab.lnk'

$shell = New-Object -ComObject WScript.Shell
$s = $shell.CreateShortcut($lnk)
$s.TargetPath = $target
$s.Arguments = ''   # clear leftovers when overwriting an older shortcut
$s.WorkingDirectory = $repo
$s.Description = 'Start the PineWASM Lab dashboard (this PC only) and open it'
$s.Save()

Write-Host "Created $lnk -> $target"
