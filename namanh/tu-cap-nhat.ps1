# NAMANH.OS - tu cap nhat tu kho GitHub cua NAMANH.OS (Windows).
# Task Scheduler chay file nay moi dem luc 3:30. Chay tay: powershell -ExecutionPolicy Bypass -File namanh\tu-cap-nhat.ps1
# Du lieu (brain, tai khoan, cai dat, ket noi) nam ngoai git nen KHONG bi xoa.
param([int]$HealthTimeoutSec = 90)

$ErrorActionPreference = 'Continue'
$Dir = Split-Path $PSScriptRoot -Parent
Set-Location $Dir
$Log = Join-Path $Dir 'namanh\tu-cap-nhat.log'
$Lock = Join-Path $Dir 'namanh\tu-cap-nhat.lock'

function Say($t) {
  Write-Host $t
  try {
    if ((Test-Path $Log) -and ((Get-Item $Log).Length -gt 524288)) {
      $kept = @(Get-Content $Log -Tail 200 -ErrorAction SilentlyContinue)
      Set-Content -Path $Log -Value $kept -Encoding UTF8 -ErrorAction SilentlyContinue
    }
    Add-Content -Path $Log -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm') $t" -Encoding UTF8 -ErrorAction SilentlyContinue
  } catch { }
}

function Get-NamanhPort($dir) {
  if ($env:JAVIS_PORT -and ($env:JAVIS_PORT -match '^\d+$')) {
    return $env:JAVIS_PORT
  }
  $envPath = Join-Path $dir '.env'
  if (Test-Path $envPath) {
    $m = Select-String -Path $envPath -Pattern '^\s*JAVIS_PORT\s*=\s*["'']?(\d+)' | Select-Object -Last 1
    if ($m) { return $m.Matches[0].Groups[1].Value }
  }
  return '7777'
}

function Test-NamanhHealthOnce($port) {
  try {
    $resp = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$port/health" -TimeoutSec 4 -ErrorAction Stop
    return ($resp.StatusCode -eq 200)
  } catch {
    return $false
  }
}

function Wait-NamanhHealth($port, $timeoutSec) {
  $deadline = [DateTime]::UtcNow.AddSeconds($timeoutSec)
  while ($true) {
    if (Test-NamanhHealthOnce $port) { return $true }
    if ([DateTime]::UtcNow -ge $deadline) { return $false }
    Start-Sleep -Seconds 3
  }
}

function Start-NamanhServer($dir) {
  $vbs = Join-Path $dir 'start-javis.vbs'
  if (Test-Path $vbs) {
    Start-Process 'wscript.exe' -ArgumentList "//nologo `"$vbs`"" -WorkingDirectory $dir
  }
}

function Stop-NamanhServer($dir, $port) {
  $stopPs = Join-Path $dir 'stop-javis.ps1'
  if (Test-Path $stopPs) {
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $stopPs | Out-Null
  }
  for ($i = 0; $i -lt 10; $i++) {
    if (-not (Test-NamanhHealthOnce $port)) { return }
    Start-Sleep -Seconds 1
  }
}

# May cai tu ban chua co bieu tuong Desktop: tao MOT lan, moi dem deu kiem (ke ca khi khong co ban moi).
# tao-loi-tat.ps1 ghi dau vao tao-loi-tat.log (git bo qua *.log): nguoi dung da xoa bieu tuong thi khong bi tao lai.
$lt = Join-Path $Dir 'namanh\tao-loi-tat.ps1'
if ((Test-Path $lt) -and -not (Test-Path (Join-Path $Dir 'namanh\tao-loi-tat.log'))) {
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $lt | Out-Null
}

if (Test-Path (Join-Path $Dir 'namanh\.khong-tu-cap-nhat')) {
  Say 'Bo qua tu cap nhat (co file namanh\.khong-tu-cap-nhat).'
  exit 0
}

if (Test-Path $Lock) {
  $age = (Get-Date) - (Get-Item $Lock).LastWriteTime
  if ($age -lt [TimeSpan]::FromMinutes(30)) {
    Say 'Dang co luot tu cap nhat khac chay, bo qua luot nay.'
    exit 0
  }
}

Set-Content -Path $Lock -Value "$PID $(Get-Date -Format 's')" -Encoding ASCII -ErrorAction SilentlyContinue

try {
  git config core.longpaths true 2>$null
  git fetch origin main 2>$null
  if ($LASTEXITCODE -ne 0) {
    Say 'Khong ket noi duoc GitHub (mat mang?). Lan sau thu lai.'
    exit 1
  }

  $oldSha = (git rev-parse HEAD 2>$null | Out-String).Trim()
  $newSha = (git rev-parse origin/main 2>$null | Out-String).Trim()
  if ((-not $oldSha) -or (-not $newSha)) {
    Say 'Khong doc duoc ma commit git (HEAD/origin/main).'
    exit 1
  }

  $oldVer = ''
  if (Test-Path (Join-Path $Dir 'VERSION')) {
    $oldVer = (Get-Content (Join-Path $Dir 'VERSION') -ErrorAction SilentlyContinue | Select-Object -First 1).Trim()
  }
  if (-not $oldVer) { $oldVer = $oldSha.Substring(0, [Math]::Min(7, $oldSha.Length)) }

  if ($oldSha -eq $newSha) {
    Say "Dang la ban moi nhat ($oldVer)."
    exit 0
  }

  $port = Get-NamanhPort $Dir
  git diff --quiet $oldSha $newSha -- requirements.txt 2>$null
  $reqChanged = ($LASTEXITCODE -ne 0)
  $vpy = Join-Path $Dir '.venv\Scripts\python.exe'
  $newShort = $newSha.Substring(0, [Math]::Min(7, $newSha.Length))

  Say "Co ban moi ($newShort). Dang cap nhat tu $oldVer (cong $port)..."
  Stop-NamanhServer $Dir $port

  git reset --hard $newSha 2>&1 | Out-Null
  $resetRc = $LASTEXITCODE
  $failReason = ''

  if ($resetRc -ne 0) {
    $failReason = "git reset --hard that bai (rc=$resetRc)"
  } else {
    if ($reqChanged -and (Test-Path $vpy)) {
      & $vpy -m pip install --quiet --prefer-binary -r requirements.txt 2>&1 | Out-Null
      if ($LASTEXITCODE -ne 0) {
        Say 'Canh bao: pip install gap loi, van thu khoi dong server.'
      }
    }

    $newVer = $newShort
    if (Test-Path (Join-Path $Dir 'VERSION')) {
      $tmpVer = (Get-Content (Join-Path $Dir 'VERSION') -ErrorAction SilentlyContinue | Select-Object -First 1).Trim()
      if ($tmpVer) { $newVer = $tmpVer }
    }

    if (-not (Test-Path (Join-Path $Dir 'start-javis.vbs'))) {
      Say "Da cap nhat ma nguon: $oldVer -> $newVer (khong thay start-javis.vbs)."
      exit 0
    }

    Start-NamanhServer $Dir
    Start-Sleep -Seconds 3
    if (Wait-NamanhHealth $port $HealthTimeoutSec) {
      Say "Da cap nhat thanh cong: $oldVer -> $newVer (cong $port)."
      exit 0
    }
    $failReason = "Server khong phan hoi /health tren cong $port trong $HealthTimeoutSec giay"
  }

  # Auto-rollback khi cap nhat that bai
  $javisLog = Join-Path $Dir 'server\javis.log'
  if (Test-Path $javisLog) {
    $tail = @(Get-Content $javisLog -Tail 10 -ErrorAction SilentlyContinue)
    if ($tail.Count -gt 0) {
      Say ("javis.log cuoi:`n" + ($tail -join "`n"))
    }
  }

  $oldShort = $oldSha.Substring(0, [Math]::Min(7, $oldSha.Length))
  Say "Cap nhat that bai ($failReason). Dang tu dong lui ve ban cu $oldVer ($oldShort)..."
  Stop-NamanhServer $Dir $port
  git reset --hard $oldSha 2>&1 | Out-Null
  if ($reqChanged -and (Test-Path $vpy)) {
    & $vpy -m pip install --quiet --prefer-binary -r requirements.txt 2>&1 | Out-Null
  }
  if (Test-Path (Join-Path $Dir 'start-javis.vbs')) {
    Start-NamanhServer $Dir
    Start-Sleep -Seconds 3
    if (Wait-NamanhHealth $port $HealthTimeoutSec) {
      Say "Da tu dong lui ve ban cu $oldVer thanh cong (cong $port)."
    } else {
      Say "CANH BAO: Da lui ma ve $oldVer nhung /health tren cong $port chua len."
    }
  }
  exit 1
} finally {
  Remove-Item $Lock -Force -ErrorAction SilentlyContinue
}
