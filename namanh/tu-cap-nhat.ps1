# NAMANH.OS - tu cap nhat tu kho GitHub cua NAMANH.OS (Windows).
# Task Scheduler chay file nay moi dem luc 3:30. Chay tay: powershell -ExecutionPolicy Bypass -File namanh\tu-cap-nhat.ps1
# Du lieu (brain, tai khoan, cai dat, ket noi) nam ngoai git nen KHONG bi xoa.
param([int]$HealthTimeoutSec = 90)

$ErrorActionPreference = 'Continue'
$Dir = Split-Path $PSScriptRoot -Parent
Set-Location $Dir
$Log = Join-Path $Dir 'namanh\tu-cap-nhat.log'
$Lock = Join-Path $Dir 'namanh\tu-cap-nhat.lock'

if ($env:NAMANH_GIT_BIN -ne 'none') {
  foreach ($g in @((Join-Path $env:ProgramFiles 'Git\cmd'), (Join-Path $env:LOCALAPPDATA 'Programs\Git\cmd'))) {
    if ((Test-Path $g) -and ($env:PATH -notlike "*$g*")) { $env:PATH = "$env:PATH;$g" }
  }
}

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

function Get-NamanhPython($dir) {
  $vpy = Join-Path $dir '.venv\Scripts\python.exe'
  if (Test-Path $vpy) { return $vpy }
  foreach ($name in @('python', 'python3', 'py')) {
    $cmd = Get-Command $name -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
  }
  return $null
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

function Save-LastJavisLog($dir) {
  $javisLog = Join-Path $dir 'server\javis.log'
  if (Test-Path $javisLog) {
    $tail = @(Get-Content $javisLog -Tail 10 -ErrorAction SilentlyContinue)
    if ($tail.Count -gt 0) {
      Say ("javis.log cuoi:`n" + ($tail -join "`n"))
    }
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
  $helper = Join-Path $Dir 'namanh\ho_tro_cap_nhat.py'
  $pyBin = Get-NamanhPython $Dir
  $vpy = Join-Path $Dir '.venv\Scripts\python.exe'
  $hasGitDir = Test-Path (Join-Path $Dir '.git')
  $forceNoGit = ($env:NAMANH_GIT_BIN -eq 'none')
  $useZipFlow = $false

  if ((-not $hasGitDir) -or $forceNoGit) {
    if ((-not (Test-Path $helper)) -or (-not $pyBin)) {
      Say 'Thieu ho_tro_cap_nhat.py hoac Python de cap nhat ban khong co .git.'
      exit 1
    }
    if ((-not $forceNoGit) -and (-not $hasGitDir)) {
      Say 'Thu muc chua co .git, dang thu gan .git de tu cap nhat...'
    }
    $attOut = & $pyBin $helper attach-git $Dir 2>&1
    $attRc = $LASTEXITCODE
    if ($attRc -eq 0) {
      Say 'Da gan .git thanh cong (du lieu khach duoc giu nguyen).'
    } elseif ($attRc -eq 2) {
      $useZipFlow = $true
    } else {
      Say ("Chua gan duoc .git: " + (($attOut | ForEach-Object { "$_" }) -join ' '))
      exit 1
    }
  }

  if ($useZipFlow) {
    $chkOut = & $pyBin $helper zip-check $Dir 2>&1
    $chkRc = $LASTEXITCODE
    if ($chkRc -eq 10) {
      $curVer = ''
      if (Test-Path (Join-Path $Dir 'VERSION')) {
        $curVer = (Get-Content (Join-Path $Dir 'VERSION') -ErrorAction SilentlyContinue | Select-Object -First 1).Trim()
      }
      Say "Dang la ban moi nhat ($curVer)."
      exit 0
    }
    if ($chkRc -ne 0) {
      Say ("Khong kiem tra duoc phien ban online: " + (($chkOut | ForEach-Object { "$_" }) -join ' '))
      exit 1
    }

    $oldVer = 'chua-ro'
    if (Test-Path (Join-Path $Dir 'VERSION')) {
      $tmpVer = (Get-Content (Join-Path $Dir 'VERSION') -ErrorAction SilentlyContinue | Select-Object -First 1).Trim()
      if ($tmpVer) { $oldVer = $tmpVer }
    }
    $port = Get-NamanhPort $Dir
    $backupDir = Join-Path $env:TEMP ("namanh-rb-" + [Guid]::NewGuid().ToString('N'))

    Say "May khong co Git. Dang cap nhat qua goi ZIP tu $oldVer (cong $port)..."
    Stop-NamanhServer $Dir $port

    $applyOut = & $pyBin $helper zip-apply $Dir $backupDir 2>&1
    $applyRc = $LASTEXITCODE
    $reqChanged = $false
    $newVer = 'moi'
    foreach ($ln in @($applyOut)) {
      if ("$ln" -match '^REQ_CHANGED=1$') { $reqChanged = $true }
      if ("$ln" -match '^NEW_VER=(.+)$') { $newVer = $Matches[1].Trim() }
    }

    $zipFail = ''
    if ($applyRc -ne 0) {
      $zipFail = "zip-apply that bai (rc=$applyRc): " + (($applyOut | ForEach-Object { "$_" }) -join ' ')
    } else {
      if ($reqChanged -and (Test-Path $vpy)) {
        & $vpy -m pip install --quiet --prefer-binary -r (Join-Path $Dir 'requirements.txt') 2>&1 | Out-Null
        if ($LASTEXITCODE -ne 0) {
          Say 'Canh bao: pip install gap loi, van thu khoi dong server.'
        }
      }
      if (-not (Test-Path (Join-Path $Dir 'start-javis.vbs'))) {
        Remove-Item $backupDir -Recurse -Force -ErrorAction SilentlyContinue
        Say "Da cap nhat (khong can git) thanh cong: $oldVer -> $newVer."
        exit 0
      }
      Start-NamanhServer $Dir
      Start-Sleep -Seconds 3
      if (Wait-NamanhHealth $port $HealthTimeoutSec) {
        Remove-Item $backupDir -Recurse -Force -ErrorAction SilentlyContinue
        Say "Da cap nhat (khong can git) thanh cong: $oldVer -> $newVer (cong $port)."
        exit 0
      }
      $zipFail = "Server khong phan hoi /health tren cong $port trong $HealthTimeoutSec giay"
    }

    Save-LastJavisLog $Dir
    Say "Cap nhat (khong can git) that bai ($zipFail). Dang tu dong lui ve ban cu $oldVer..."
    Stop-NamanhServer $Dir $port
    if (Test-Path (Join-Path $backupDir 'meta.json')) {
      & $pyBin $helper zip-rollback $Dir $backupDir 2>&1 | Out-Null
    }
    if ($reqChanged -and (Test-Path $vpy)) {
      & $vpy -m pip install --quiet --prefer-binary -r (Join-Path $Dir 'requirements.txt') 2>&1 | Out-Null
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
    Remove-Item $backupDir -Recurse -Force -ErrorAction SilentlyContinue
    exit 1
  }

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
  Save-LastJavisLog $Dir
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
