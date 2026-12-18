# NAMANH.OS - tu cap nhat tu kho GitHub cua NAMANH.OS (Windows).
# Task Scheduler chay file nay moi dem luc 3:30. Chay tay: powershell -ExecutionPolicy Bypass -File namanh\tu-cap-nhat.ps1
# Du lieu (brain, tai khoan, cai dat, ket noi) nam ngoai git nen KHONG bi xoa.
$ErrorActionPreference = 'Continue'
$Dir = Split-Path $PSScriptRoot -Parent
Set-Location $Dir
$Log = Join-Path $Dir 'namanh\tu-cap-nhat.log'
function Say($t) { Write-Host $t; Add-Content $Log "$(Get-Date -Format 'yyyy-MM-dd HH:mm') $t" }

# May cai tu ban chua co bieu tuong Desktop: tao MOT lan, moi dem deu kiem (ke ca khi khong co ban moi).
# tao-loi-tat.ps1 ghi dau vao tao-loi-tat.log (git bo qua *.log): nguoi dung da xoa bieu tuong thi khong bi tao lai.
$lt = Join-Path $Dir 'namanh\tao-loi-tat.ps1'
if ((Test-Path $lt) -and -not (Test-Path (Join-Path $Dir 'namanh\tao-loi-tat.log'))) {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $lt | Out-Null
}

git fetch origin main 2>$null
if ($LASTEXITCODE -ne 0) { Say 'Khong ket noi duoc GitHub (mat mang?). Lan sau thu lai.'; exit 1 }
if ((git rev-parse HEAD) -eq (git rev-parse origin/main)) { Say "Dang la ban moi nhat ($(Get-Content VERSION))."; exit 0 }

$old = Get-Content VERSION
Say "Co ban moi. Dang cap nhat tu $old ..."
if (Test-Path 'stop-javis.ps1') { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File 'stop-javis.ps1' | Out-Null }
git reset --hard origin/main
$vpy = Join-Path $Dir '.venv\Scripts\python.exe'
if (Test-Path $vpy) { & $vpy -m pip install --quiet --prefer-binary -r requirements.txt }
if (Test-Path 'start-javis.vbs') { Start-Process 'wscript.exe' -ArgumentList "//nologo `"$(Join-Path $Dir 'start-javis.vbs')`"" -WorkingDirectory $Dir }
Say "Da cap nhat: $old -> $(Get-Content VERSION)"
