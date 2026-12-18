# ============================================================
# NAMANH.OS - cai dat mot dong tren Windows. Khach mo PowerShell va dan:
#
#   irm https://raw.githubusercontent.com/tranhoainam14082001-ux/namanh-os/main/namanh/cai-namanh.ps1 | iex
#
# Lam gi: (1) may chua co Git thi cai Git (winget, khong co winget thi bo cai chinh thuc, cai rieng cho
# tai khoan nen khong can quyen admin); (2) tai NAMANH.OS ve %USERPROFILE%\namanh bang git clone (de tu cap
# nhat moi dem duoc); (3) chay install.ps1: Python, thu vien, bieu tuong Desktop, tu khoi dong, tu cap nhat,
# roi mo app. May dang co Javis OS goc thi khong dung vao no (thu muc rieng, cong rieng).
#
# Chay lai lan nua: ban da tai giu nguyen (khong mat du lieu), chi chay lai trinh cai de bu buoc con thieu.
# Moi thu nam trong & { } de khong de lai bien nao trong cua so PowerShell cua khach.
# Chi ky tu ASCII: PowerShell 5.1 doc file khong BOM bang ANSI codepage.
# ============================================================
& {
  $Repo = 'https://github.com/tranhoainam14082001-ux/namanh-os.git'
  $Dir = Join-Path $env:USERPROFILE 'namanh'
  $ErrorActionPreference = 'Continue'
  $ProgressPreference = 'SilentlyContinue'   # thanh tien trinh cua PS 5.1 lam tai file cham ~10 lan
  try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch { }
  try { $Host.UI.RawUI.WindowTitle = 'NAMANH.OS - cai dat' } catch { }

  function Line($t) { Write-Host $t }
  function Step($n, $t) { Write-Host ''; Write-Host "[$n] $t" -ForegroundColor Cyan }
  function Ok($t) { Write-Host "    OK  $t" -ForegroundColor Green }
  function Warn($t) { Write-Host "    [!] $t" -ForegroundColor Yellow }
  function Err($t) { Write-Host "    [LOI] $t" -ForegroundColor Red }
  function Have($c) { [bool](Get-Command $c -ErrorAction SilentlyContinue) }
  function Refresh-Path {
    $m = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    $u = [Environment]::GetEnvironmentVariable('Path', 'User')
    $env:PATH = (@($m, $u) | Where-Object { $_ }) -join ';'
    foreach ($g in @((Join-Path $env:ProgramFiles 'Git\cmd'), (Join-Path $env:LOCALAPPDATA 'Programs\Git\cmd'))) {
      if ((Test-Path $g) -and ($env:PATH -notlike "*$g*")) { $env:PATH = "$env:PATH;$g" }
    }
  }
  # Chay mot chuong trinh ngoai, cho DUNG tien trinh do, toi da $Minutes phut (bo cai bi treo khong giu mai).
  function Invoke-Capped([string]$File, [string]$Arguments, [int]$Minutes = 20) {
    try {
      $p = Start-Process -FilePath $File -ArgumentList $Arguments -NoNewWindow -PassThru `
        -RedirectStandardOutput ([IO.Path]::GetTempFileName()) -RedirectStandardError ([IO.Path]::GetTempFileName())
      $null = $p.Handle
      if ($p.WaitForExit($Minutes * 60000)) { return $p.ExitCode }
      & taskkill.exe /PID $p.Id /T /F 2>&1 | Out-Null
      Warn "Qua $Minutes phut chua xong, da dung: $File"
      return -2
    } catch { Warn "Khong chay duoc $File ($($_.Exception.Message))"; return -1 }
  }
  function Stop-Here($msg) {
    Err $msg
    Line '    Sua xong thi dan lai lenh cai, cac buoc da xong se duoc bo qua.'
    Read-Host 'Nhan Enter de dong' | Out-Null
  }

  Line ''
  Line ' =========================================='
  Line '  NAMANH.OS - cai dat'
  Line "  Thu muc cai: $Dir"
  Line ' =========================================='

  # ------------------------------------------------------------ [1] Git
  Step 1 'Kiem tra Git'
  Refresh-Path
  if (-not (Have 'git') -and (Have 'winget')) {
    Line '    Chua co Git, dang cai bang winget (1-3 phut). Windows hoi quyen thi bam Yes.'
    Invoke-Capped (Get-Command winget).Source 'install -e --id Git.Git --source winget --accept-source-agreements --accept-package-agreements' | Out-Null
    Refresh-Path
  }
  if (-not (Have 'git')) {
    try {
      Line '    Dang tai Git for Windows (khoang 65 MB)...'
      $rel = Invoke-RestMethod -Uri 'https://api.github.com/repos/git-for-windows/git/releases/latest' -UseBasicParsing -TimeoutSec 60
      $asset = $rel.assets | Where-Object { $_.name -match '^Git-[0-9.]+-64-bit\.exe$' } | Select-Object -First 1
      if ($asset) {
        $out = Join-Path $env:TEMP $asset.name
        Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $out -UseBasicParsing
        Line '    Dang cai Git...'
        Invoke-Capped $out '/VERYSILENT /NORESTART /NOCANCEL /SP- /SUPPRESSMSGBOXES /CURRENTUSER' | Out-Null
        Refresh-Path
      }
    } catch { Warn "Khong tai duoc Git: $($_.Exception.Message)" }
  }
  if (-not (Have 'git')) { Stop-Here 'Chua cai duoc Git. Cai tay o https://git-scm.com/download/win roi dan lai lenh.'; return }
  Ok ((git --version) 2>&1)

  # ------------------------------------------------------------ [2] tai NAMANH.OS
  Step 2 'Tai NAMANH.OS ve may'
  if (Test-Path (Join-Path $Dir '.git')) {
    Ok "Da co NAMANH.OS o $Dir, giu nguyen (app tu cap nhat moi dem)"
  } else {
    if ((Test-Path $Dir) -and (Get-ChildItem -Force $Dir | Select-Object -First 1)) {
      Stop-Here "Thu muc $Dir da co file nhung khong phai NAMANH.OS. Doi ten hoac xoa no roi dan lai lenh."
      return
    }
    # core.longpaths: kho co file ten dai, thieu no Windows bao "Filename too long" va cai thieu file.
    & git clone -c core.longpaths=true $Repo $Dir
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path (Join-Path $Dir 'install.ps1'))) {
      Stop-Here 'Tai NAMANH.OS khong thanh cong (mat mang?).'
      return
    }
    Ok "Da tai ve $Dir"
  }

  # ------------------------------------------------------------ [3] trinh cai
  Step 3 'Cai NAMANH.OS (Python, thu vien, bieu tuong, tu cap nhat) - lau nhat 2-5 phut'
  & (Join-Path $PSHOME 'powershell.exe') -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Dir 'install.ps1')
  if ($LASTEXITCODE -ne 0) { Stop-Here 'Trinh cai bao loi (xem cac dong mau do o tren).'; return }
  Line ''
  Ok 'Xong! Lan sau mo NAMANH.OS bang bieu tuong NAMANH.OS tren Desktop hoac Start Menu.'
}
