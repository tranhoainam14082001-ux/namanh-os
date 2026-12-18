# Dung Javis OS - giet theo DUNG python cua venv nay (moi tien trinh cha/con), khong dua vao port/tieu de.
$killed = $false
# LUU Y: python cua venv chi la LAUNCHER - no re-exec Python goc lam tien trinh CON
# (con nay moi giu port). Vi vay chi loc theo COMMANDLINE, KHONG loc theo duong dan exe
# (se bo sot thang con vi exe cua no la Python goc, khong phai venv).
# NAMANH.OS (namanh/song_song.py): chi tat tien trinh cua CHINH thu muc nay - exe hoac tien trinh cha nam trong
# .venv cua no - de khong tat nham Javis OS goc chay song song (cung "server\main.py", khac thu muc).
$NamanhVenv = Join-Path $PSScriptRoot '.venv'
$NamanhPort = $env:JAVIS_PORT
if (-not $NamanhPort) {
  $NamanhPort = '7777'
  $envf = Join-Path $PSScriptRoot '.env'
  if (Test-Path $envf) {
    $m = Select-String -Path $envf -Pattern '^\s*JAVIS_PORT\s*=\s*["'']?(\d+)' | Select-Object -Last 1
    if ($m) { $NamanhPort = $m.Matches[0].Groups[1].Value }
  }
}
$allPy = @(Get-CimInstance Win32_Process -Filter "Name='python.exe'" -ErrorAction SilentlyContinue)
$pyById = @{}; foreach ($p in $allPy) { $pyById[[int]$p.ProcessId] = $p }
function Test-NamanhOwn($p) {
  foreach ($q in @($p, $pyById[[int]$p.ParentProcessId])) {
    if ($q -and $q.ExecutablePath -and $q.ExecutablePath.StartsWith($NamanhVenv, [StringComparison]::OrdinalIgnoreCase)) { return $true }
  }
  return $false
}
$allPy | Where-Object {
  $_.CommandLine -like '*server?main.py*' -and (Test-NamanhOwn $_)
} | ForEach-Object {
  Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
  Write-Host "  - Da tat python PID $($_.ProcessId)"
  $killed = $true
}
# Phong ho: ai dang giu port 7777 (truong hop chay bang python khac / cai dat khac)
Get-NetTCPConnection -LocalPort $NamanhPort -State Listen -ErrorAction SilentlyContinue | ForEach-Object {
  Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
  Write-Host "  - Da tat PID $($_.OwningProcess) (chu port $NamanhPort)"
  $killed = $true
}
if (-not $killed) { Write-Host '  (Khong thay server nao dang chay)' }
# Stopped on purpose: tell javis-watchdog.ps1 to leave it down. start-javis.vbs removes this file right
# after its own stop step, so a restart through start-javis.vbs never leaves the watchdog silenced.
$stateDir = $env:JAVIS_STATE_DIR
if (-not $stateDir) { $stateDir = Join-Path $PSScriptRoot "server" }
try { Set-Content -Path (Join-Path $stateDir "stopped-on-purpose") -Value (Get-Date -Format s) -Encoding ASCII -ErrorAction Stop } catch { }
exit 0
