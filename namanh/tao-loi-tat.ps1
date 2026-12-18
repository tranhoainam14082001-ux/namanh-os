# NAMANH.OS - tao bieu tuong "NAMANH.OS" tren Desktop va Start Menu (Windows), giong cac app khac.
# install.ps1 tu goi file nay; tu-cap-nhat.ps1 goi lai neu may chua co bieu tuong (may cai ban cu).
# Chay tay: powershell -ExecutionPolicy Bypass -File namanh\tao-loi-tat.ps1
#
# Bam bieu tuong -> open-javis.vbs: server dang chay thi chi mo cua so, chua chay thi bat len roi mo.
# (Khong tro thang vao start-javis.vbs: file do luon tat ban cu truoc, bam lan hai se khoi dong lai server.)
# Chi dung ky tu ASCII trong file nay: PowerShell 5.1 doc file khong BOM bang ANSI codepage.
$ErrorActionPreference = 'Stop'
$Root = Split-Path $PSScriptRoot -Parent
$Vbs = Join-Path $Root 'open-javis.vbs'
$Ico = Join-Path $PSScriptRoot 'namanh.ico'
if (-not (Test-Path $Vbs)) { Write-Host "NAMANH.OS: thieu $Vbs, chua tao duoc bieu tuong." -ForegroundColor Yellow; exit 1 }

$sh = New-Object -ComObject WScript.Shell
$made = @()
foreach ($dir in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {
  if (-not $dir) { continue }
  try {
    $lnk = $sh.CreateShortcut((Join-Path $dir 'NAMANH.OS.lnk'))
    $lnk.TargetPath = Join-Path $env:SystemRoot 'System32\wscript.exe'
    $lnk.Arguments = "//nologo `"$Vbs`""
    $lnk.WorkingDirectory = $Root
    $lnk.Description = 'Mo NAMANH.OS'
    if (Test-Path $Ico) { $lnk.IconLocation = "$Ico,0" }
    $lnk.Save()
    $made += $dir
  } catch {
    Write-Host "NAMANH.OS: khong tao duoc bieu tuong trong $dir ($($_.Exception.Message))" -ForegroundColor Yellow
  }
}
if ($made.Count) {
  Write-Host 'NAMANH.OS: da tao bieu tuong NAMANH.OS tren Desktop va Start Menu.' -ForegroundColor Green
  # Dau "da tao": tu-cap-nhat.ps1 thay file nay thi khong tao lai (nguoi dung xoa bieu tuong la xoa luon).
  Add-Content (Join-Path $PSScriptRoot 'tao-loi-tat.log') "$(Get-Date -Format 'yyyy-MM-dd HH:mm') da tao bieu tuong NAMANH.OS"
}
