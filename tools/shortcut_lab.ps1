# Creates (or updates) the "PineWASM Lab" shortcut on the desktop, pointing at tools\launch_lab.ps1.
# Run once:  powershell -NoProfile -File tools\shortcut_lab.ps1
$repo = Split-Path -Parent $PSScriptRoot
$desktop = [Environment]::GetFolderPath('Desktop')
$lnk = Join-Path $desktop 'PineWASM Lab.lnk'
$ws = New-Object -ComObject WScript.Shell
$s = $ws.CreateShortcut($lnk)
$s.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
# -ExecutionPolicy Bypass applies to this one launch of this one local script only; nothing system-wide changes.
$s.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$repo\tools\launch_lab.ps1`""
$s.WorkingDirectory = $repo
$s.IconLocation = "$env:SystemRoot\System32\imageres.dll,144"
$s.Description = 'Open the PineWASM Lab dashboard (latest run)'
$s.WindowStyle = 7   # minimized
$s.Save()
Write-Output "Shortcut: $lnk"
