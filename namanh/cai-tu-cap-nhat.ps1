# NAMANH.OS - bat tu cap nhat moi dem luc 3:30 (Windows Task Scheduler). install.ps1 tu goi file nay.
$Dir = Split-Path $PSScriptRoot -Parent
$script = Join-Path $PSScriptRoot 'tu-cap-nhat.ps1'
try {
  $act = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`"" -WorkingDirectory $Dir
  $trg = New-ScheduledTaskTrigger -Daily -At 3:30am
  $set = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries
  Register-ScheduledTask -TaskName 'NAMANH.OS - tu cap nhat' -Action $act -Trigger $trg -Settings $set -Description 'Cap nhat NAMANH.OS tu GitHub moi dem' -Force | Out-Null
  Write-Host 'NAMANH.OS: da bat tu cap nhat moi dem luc 3:30.' -ForegroundColor Green
} catch { Write-Host "NAMANH.OS: chua bat duoc tu cap nhat ($_). Co the chay tay namanh\tu-cap-nhat.ps1." -ForegroundColor Yellow }
