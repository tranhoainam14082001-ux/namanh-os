# Dang trang web NAMANH.OS len GitHub Pages: chep namanh/web sang nhanh gh-pages roi day len.
#   powershell -ExecutionPolicy Bypass -File namanh\web\dang-web.ps1
# Dia chi trang: https://<ten-github>.github.io/<ten-kho>/  (GitHub can 1-2 phut de cap nhat)
$ErrorActionPreference = 'Stop'
$web = $PSScriptRoot
$root = Split-Path (Split-Path $web -Parent) -Parent
$tmp = Join-Path $env:TEMP "namanh-web-$(Get-Random)"
$url = (git -C $root remote get-url origin)
New-Item -ItemType Directory $tmp | Out-Null
Get-ChildItem $web | Where-Object { $_.Name -ne 'dang-web.ps1' } | Copy-Item -Destination $tmp -Recurse   # ca thu muc anh shots/
# Anh Tu hoc CHUA CHE (co handle GitHub): khong dua len Pages. Chi dung ban da che tu-hoc-an*.jpg.
$khongDua = @('tu-hoc.jpg', 'tu-hoc-828.jpg')
foreach ($f in $khongDua) { Remove-Item (Join-Path $tmp "shots\$f") -Force -ErrorAction SilentlyContinue }
foreach ($f in $khongDua) { if (Test-Path (Join-Path $tmp "shots\$f")) { throw "Con file chua che trong ban dang: $f" } }
New-Item -ItemType File (Join-Path $tmp '.nojekyll') | Out-Null   # phuc vu file nguyen ban, khong qua Jekyll
Push-Location $tmp
try {
  git init -q -b gh-pages
  git add -A
  git -c user.name="$(git -C $root config user.name)" -c user.email="$(git -C $root config user.email)" commit -q -m "Trang web NAMANH.OS"
  git push -q -f $url gh-pages
  if ($LASTEXITCODE -ne 0) { throw 'Day len GitHub that bai' }
} finally { Pop-Location; Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
Write-Host 'Da dang. Trang se cap nhat sau 1-2 phut.'
