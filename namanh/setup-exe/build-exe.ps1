# Bien dich NAMANH.OS-Setup.exe roi (tuy chon) dua len GitHub Releases.
#   powershell -ExecutionPolicy Bypass -File namanh\setup-exe\build-exe.ps1 [-Out <file.exe>] [-Publish]
# Chi can lam lai khi sua NamanhSetup.cs hoac doi ten kho: file .exe chi goi lenh cai tren GitHub, nen khong cu.
param([string]$Out = '', [switch]$Publish)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$nm = Split-Path $here -Parent
$cfg = Get-Content (Join-Path $nm 'config.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$owner = $cfg.github_owner; $repo = $cfg.repo
if (-not $Out) { $Out = Join-Path $env:TEMP 'NAMANH.OS-Setup.exe' }
$src = Join-Path $env:TEMP 'NamanhSetup.cs'
(Get-Content (Join-Path $here 'NamanhSetup.cs') -Raw).Replace('{{OWNER}}', $owner).Replace('{{REPO}}', $repo) |
  Set-Content $src -Encoding ASCII
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $csc /nologo /target:exe /platform:anycpu /optimize+ "/out:$Out" "/win32icon:$(Join-Path $nm 'namanh.ico')" "/win32manifest:$(Join-Path $here 'app.manifest')" $src
if ($LASTEXITCODE -ne 0) { throw 'csc bao loi' }
Write-Host "Da tao $Out"
if ($Publish) {
  $tag = 'cai-dat'
  $ErrorActionPreference = 'Continue'   # PS 5.1: dong loi cua gh ("release not found") se dung script neu de Stop
  gh release view $tag -R "$owner/$repo" *> $null
  if ($LASTEXITCODE -ne 0) {
    gh release create $tag -R "$owner/$repo" --latest --title 'NAMANH.OS - file cai dat Windows' `
      --notes 'Tai NAMANH.OS-Setup.exe, bam dup la cai. File nay luon cai ban NAMANH.OS moi nhat.' $Out
  } else {
    gh release upload $tag -R "$owner/$repo" --clobber $Out
  }
  if ($LASTEXITCODE -ne 0) { throw 'Dua len GitHub that bai' }
  Write-Host "Link tai: https://github.com/$owner/$repo/releases/latest/download/NAMANH.OS-Setup.exe"
}
