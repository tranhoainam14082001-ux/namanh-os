# ============================================================
# NAMANH.OS - bat tu cap nhat 1 lan cho may Windows da cai tu ban ZIP cu.
# Khach mo PowerShell va dan:
#   irm https://raw.githubusercontent.com/tranhoainam14082001-ux/namanh-os/main/namanh/bat-tu-cap-nhat.ps1 | iex
# Du lieu (brain, tai khoan, cai dat, ket noi) duoc giu nguyen hoan toan.
# ============================================================
& {
  $ErrorActionPreference = 'Continue'
  $ProgressPreference = 'SilentlyContinue'
  try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }

  $RawBase = 'https://raw.githubusercontent.com/tranhoainam14082001-ux/namanh-os/main/namanh'
  $cands = @(
    (Get-Location).Path,
    (Join-Path $env:USERPROFILE 'namanh'),
    (Join-Path $env:USERPROFILE 'Documents\namanh')
  )
  $Dir = $null
  foreach ($c in $cands) {
    if ($c -and (Test-Path (Join-Path $c 'server\main.py'))) {
      $Dir = $c
      break
    }
  }
  while (-not $Dir) {
    $inp = Read-Host 'Nhap duong dan thu muc cai NAMANH.OS (vi du C:\Users\Ten\namanh)'
    if (-not $inp) {
      Write-Host 'Da huy.' -ForegroundColor Yellow
      return
    }
    $inp = $inp.Trim().Trim('"')
    if (Test-Path (Join-Path $inp 'server\main.py')) {
      $Dir = $inp
    } else {
      Write-Host "Khong thay server\main.py trong: $inp" -ForegroundColor Red
    }
  }

  Write-Host "Thu muc NAMANH.OS: $Dir" -ForegroundColor Cyan
  $nmDir = Join-Path $Dir 'namanh'
  if (-not (Test-Path $nmDir)) { New-Item -ItemType Directory -Path $nmDir -Force | Out-Null }

  foreach ($f in @('ho_tro_cap_nhat.py', 'tu-cap-nhat.ps1', 'cai-tu-cap-nhat.ps1')) {
    $url = "$RawBase/$f"
    $dst = Join-Path $nmDir $f
    try {
      Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $dst -TimeoutSec 30
    } catch {
      Write-Host "Khong tai duoc $f`: $($_.Exception.Message)" -ForegroundColor Red
      return
    }
  }

  Write-Host 'Dang bat lich tu cap nhat moi dem luc 3:30...' -ForegroundColor Cyan
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $nmDir 'cai-tu-cap-nhat.ps1')

  Write-Host 'Dang gan .git va kiem tra cap nhat ngay (du lieu khach duoc giu nguyen)...' -ForegroundColor Cyan
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $nmDir 'tu-cap-nhat.ps1')
  if ($LASTEXITCODE -eq 0) {
    Write-Host 'Hoan tat! Tu nay NAMANH.OS se tu dong cap nhat an toan moi dem.' -ForegroundColor Green
  } else {
    Write-Host 'Qua trinh kiem tra cap nhat gap su co nho (xem namanh\tu-cap-nhat.log).' -ForegroundColor Yellow
  }
}
