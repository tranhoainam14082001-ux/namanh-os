#!/usr/bin/env python3
"""
Cho NAMANH.OS chay SONG SONG voi Javis OS goc tren cung mot may Windows (build.py goi file nay moi lan build).

Ma goc cua Javis gia dinh mot may chi co mot ban, nen hai ban se tat nham nhau. 18/12/2026, may chu kho chay ca
Javis goc (cong 7777, chatbot Zalo/Telegram qua ngrok) lan NAMANH.OS: trinh cai NAMANH tat Javis goc de lay cong
7777 va ghi de muc tu khoi dong "JavisOS". Cac cho dung chung, va cach tach:

  1. stop-javis.ps1 tat MOI python co "server\\main.py" va moi thu giu cong 7777
       -> chi tat tien trinh cua CHINH thu muc nay (exe hoac tien trinh cha nam trong .venv cua no), va cong cua no.
  2. NAMANH chay "server\\main.py" giong het Javis goc, nen stop-javis cua Javis goc cung tat NAMANH
       -> NAMANH chay "server/main.py" (gach xuoi, Python tren Windows chap nhan): bo loc cua Javis goc khong khop.
  3. Cong 7777 co dinh trong trinh cai va hai file .vbs (chi doc bien moi truong JAVIS_PORT)
       -> doc them JAVIS_PORT trong .env; trinh cai thay cong 7777 do app KHAC giu thi chon cong trong ke tiep
          (7778...) va ghi vao .env, KHONG tat app do.
  4. Muc tu khoi dong "JavisOS" va tac vu "JavisOS Watchdog" trung ten -> "NAMANH.OS", "NAMANH.OS Watchdog".
  5. Cookie phien dang nhap "javis_session": trinh duyet gan cookie theo TEN MAY chu khong theo cong, nen
     localhost:7777 (Javis goc) va localhost:7778 (NAMANH.OS) dung chung 1 cookie, dang nhap ben nay xoa phien ben kia
     (19/12/2026: security_log.jsonl cua hai ban co cac lan login_ok xen ke nhau cach vai giay)
       -> ten cookie theo cong: 7777 (hoac khong dat JAVIS_PORT) giu "javis_session", cong khac them duoi _<cong>.

May khong co Javis goc: van cong 7777, moi thu nhu cu (ten cookie giu nguyen, khach khong phai dang nhap lai).
Ma goc doi cho nao ma khong tim thay doan can sua: dung build (Action bao loi, nhanh main giu ban cu).
"""
import pathlib, re, sys

AUTOSTART = 'NAMANH.OS'
WATCHDOG = 'NAMANH.OS Watchdog'

# VBScript: doc JAVIS_PORT tu .env canh file .vbs (bien moi truong JAVIS_PORT van duoc uu tien).
VBS_PORT_FN = r'''
' NAMANH.OS (namanh/song_song.py): cong doc tu .env, de chay song song voi Javis OS goc (7777).
Function NamanhPort(r)
  Dim f, ln, p, k
  NamanhPort = "7777"
  On Error Resume Next
  Set f = CreateObject("Scripting.FileSystemObject").OpenTextFile(r & "\.env", 1)
  If Err.Number <> 0 Then
    Err.Clear
    Exit Function
  End If
  Do While Not f.AtEndOfStream
    ln = Trim(f.ReadLine)
    k = InStr(ln, "=")
    If k > 0 Then
      If LCase(Trim(Left(ln, k - 1))) = "javis_port" Then
        p = Trim(Replace(Replace(Mid(ln, k + 1), """", ""), "'", ""))
        If p <> "" And IsNumeric(p) Then NamanhPort = p
      End If
    End If
  Loop
  f.Close
End Function
'''

STOP_OWN = r'''# NAMANH.OS (namanh/song_song.py): chi tat tien trinh cua CHINH thu muc nay - exe hoac tien trinh cha nam trong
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
} | ForEach-Object {'''

INSTALL_PORT = r'''# ---------------------------------------------------------------- [5] cong (NAMANH.OS: namanh/song_song.py)
# Cong 7777 do app KHAC giu (vd Javis OS goc) thi KHONG tat no: chon cong trong ke tiep va ghi vao .env.
function Get-EnvPort {
  if (Test-Path ".env") {
    $m = Select-String -Path ".env" -Pattern '^\s*JAVIS_PORT\s*=\s*["'']?(\d+)' | Select-Object -Last 1
    if ($m) { return [int]$m.Matches[0].Groups[1].Value }
  }
  return 7777
}
function Test-OwnPid([int]$id) {
  $venv = Join-Path $Root ".venv"
  $p = Get-CimInstance Win32_Process -Filter "ProcessId=$id" -ErrorAction SilentlyContinue
  foreach ($i in 1..3) {
    if (-not $p) { return $false }
    if ($p.ExecutablePath -and $p.ExecutablePath.StartsWith($venv, [StringComparison]::OrdinalIgnoreCase)) { return $true }
    $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($p.ParentProcessId)" -ErrorAction SilentlyContinue
  }
  return $false
}
Step 5 "Kiem tra cong"
$Port = Get-EnvPort
$conns = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
$others = @($conns | Where-Object { -not (Test-OwnPid $_.OwningProcess) })
if ($others.Count) {
  $old = $Port
  foreach ($cand in ($Port + 1)..($Port + 30)) {
    if (-not (Get-NetTCPConnection -LocalPort $cand -State Listen -ErrorAction SilentlyContinue)) { $Port = $cand; break }
  }
  # .env co the co chu co dau: doc va ghi UTF-8 khong BOM (Get/Set-Content cua PowerShell 5.1 se lam hong).
  $envPath = Join-Path $Root ".env"
  $lines = @()
  if (Test-Path $envPath) { $lines = @([IO.File]::ReadAllLines($envPath, [Text.Encoding]::UTF8) | Where-Object { $_ -notmatch '^\s*JAVIS_PORT\s*=' }) }
  [IO.File]::WriteAllLines($envPath, [string[]]($lines + "JAVIS_PORT=$Port"), (New-Object Text.UTF8Encoding $false))
  Warn "Cong $old dang co app khac (vd Javis OS). NAMANH.OS dung cong $Port, khong dong app kia (da ghi JAVIS_PORT=$Port vao .env)."
} else {
  foreach ($c in $conns) {
    try { Stop-Process -Id $c.OwningProcess -Force -ErrorAction Stop; Ok "Da tat NAMANH.OS cu PID $($c.OwningProcess)" }
    catch { Warn "Khong tat duoc PID $($c.OwningProcess) - dong tay roi chay lai." }
  }
  Ok "Cong $Port san sang"
}
'''


# Ham dua vao server/config.py (truoc gate_active). Doc JAVIS_PORT luc GOI (khong luc nap module) vi .env chi
# duoc nap vao moi truong trong main.py.
COOKIE_FN = r'''def session_cookie_name() -> str:
    """Session cookie name, per port (NAMANH.OS: namanh/song_song.py).

    Browsers scope cookies by HOST, not by port: Javis OS (localhost:7777) and NAMANH.OS (localhost:7778) both set
    "javis_session", so signing in to one signs the other out. Port 7777 (or no JAVIS_PORT) keeps the original
    name; any other port gets a "_<port>" suffix so two copies on one machine stay signed in side by side.
    """
    digits = re.sub(r"\D", "", os.getenv("JAVIS_PORT", "") or "").lstrip("0")
    return "javis_session" if digits in ("", "7777") else "javis_session_" + digits


'''

# File doc/ghi cookie phien -> ten module cau hinh trong file do (main.py, graph.py: cfgmod; resources.py: config)
COOKIE_FILES = (('server/main.py', 'cfgmod'), ('server/routes/graph.py', 'cfgmod'), ('server/routes/resources.py', 'config'))
COOKIE_LITERAL = re.compile(r"""["']javis_session["']""")


def sub(root, rel, old, new, regex=False, done=None):
    """Thay old -> new trong file. done: chuoi chi co sau khi da sua (de chay lai khong bao loi)."""
    p = root / rel
    if not p.exists():
        return
    t = p.read_bytes().decode('utf-8')
    if (done or (None if regex else new)) in t:
        return                                   # da sua roi
    n = len(re.findall(old, t, re.S)) if regex else t.count(old)
    if n < 1:
        sys.exit(f'song_song.py: khong tim thay doan can sua trong {rel} (tac gia da doi code?): {old[:70]!r}')
    win = t.count('\r\n') * 2 > t.count('\n')       # file nay xuong dong kieu Windows?
    t = re.sub(old, new, t, flags=re.S) if regex else t.replace(old, new)
    t = t.replace('\r\n', '\n')
    p.write_bytes((t.replace('\n', '\r\n') if win else t).encode('utf-8'))


def crlf(s):
    return s.replace('\r\n', '\n').replace('\n', '\r\n')


def cookie_theo_cong(root):
    """Cookie phien dang nhap rieng cho tung cong: 7778 -> javis_session_7778, 7777 giu nguyen (xem COOKIE_FN)."""
    sub(root, 'server/config.py', 'def gate_active():', COOKIE_FN + 'def gate_active():', done='def session_cookie_name')
    for rel, mod in COOKIE_FILES:
        p = root / rel
        if not p.exists():
            continue
        goi = f'{mod}.session_cookie_name()'
        t = p.read_bytes().decode('utf-8')
        # Chi doi dung 3 cach dung quen thuoc cua tac gia (doc, dat, xoa cookie); cho nao la se bi bat o buoc duoi.
        t2 = (t.replace('.cookies.get("javis_session"', f'.cookies.get({goi}')
               .replace('.set_cookie("javis_session"', f'.set_cookie({goi}')
               .replace('.delete_cookie("javis_session"', f'.delete_cookie({goi}'))
        if rel == 'server/main.py' and goi not in t2:
            sys.exit(f'song_song.py: khong tim thay cho doc cookie phien trong {rel} (tac gia da doi code?)')
        con = [l.strip() for l in t2.splitlines() if COOKIE_LITERAL.search(l) and not l.lstrip().startswith('#')]
        if con:
            sys.exit(f'song_song.py: con cho dung ten cookie "javis_session" co dinh trong {rel} '
                     f'(tac gia them cach dung moi?): {con[0][:90]!r}')
        if t2 != t:
            p.write_bytes(t2.encode('utf-8'))


def main(root):
    root = pathlib.Path(root)
    # 2 + 3: hai file .vbs
    for vbs in ('start-javis.vbs', 'open-javis.vbs'):
        sub(root, vbs, 'If port = "%JAVIS_PORT%" Or port = "" Then port = "7777"',
            'If port = "%JAVIS_PORT%" Or port = "" Then port = NamanhPort(root)')
        p = root / vbs
        if not p.exists():
            continue
        t = p.read_bytes().decode('utf-8')
        if 'Function NamanhPort(' not in t:
            nl = '\r\n' if t.count('\r\n') * 2 > t.count('\n') else '\n'
            p.write_bytes((t.rstrip('\r\n') + nl + VBS_PORT_FN.replace('\n', nl)).encode('utf-8'))
    sub(root, 'start-javis.vbs', r'.venv\Scripts\python.exe server\main.py', r'.venv\Scripts\python.exe server/main.py')

    # 1: stop-javis.ps1
    sub(root, 'stop-javis.ps1',
        r"""Get-CimInstance Win32_Process -Filter "Name='python.exe'" -ErrorAction SilentlyContinue \| Where-Object \{\r?\n  \$_\.CommandLine -like '\*server\\main\.py\*'\r?\n\} \| ForEach-Object \{""",
        lambda m: crlf(STOP_OWN), regex=True, done='Test-NamanhOwn')
    sub(root, 'stop-javis.ps1', 'Get-NetTCPConnection -LocalPort 7777 ', 'Get-NetTCPConnection -LocalPort $NamanhPort ')
    sub(root, 'stop-javis.ps1', '(chu port 7777)', '(chu port $NamanhPort)')

    # 3: trinh cai
    sub(root, 'install.ps1',
        r"# -{20,} \[5\] port 7777\r?\nStep 5 \"Giai phong port 7777\"\r?\n.*?  Ok \"Port 7777 dang trong\"\r?\n\}\r?\n",
        lambda m: crlf(INSTALL_PORT), regex=True, done='function Test-OwnPid')
    sub(root, 'install.ps1', 'Line "  Mo: http://localhost:7777"', 'Line "  Mo: http://localhost:$Port"')

    # 4: ten tu khoi dong va watchdog
    sub(root, 'javis-autostart.ps1', '$Name = "JavisOS"', f'$Name = "{AUTOSTART}"')
    sub(root, 'server/main.py', '_AUTOSTART_NAME = "JavisOS"', f'_AUTOSTART_NAME = "{AUTOSTART}"')
    sub(root, 'javis-watchdog.ps1', '$TaskName = "JavisOS Watchdog"', f'$TaskName = "{WATCHDOG}"')
    sub(root, 'server/windows_watchdog.py', 'TASK_NAME = "JavisOS Watchdog"', f'TASK_NAME = "{WATCHDOG}"')

    # 5: cookie phien dang nhap theo cong (de ca hai ban dang nhap cung luc tren mot trinh duyet)
    cookie_theo_cong(root)
    print('song_song.py: NAMANH.OS chay duoc song song voi Javis OS goc.')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent)
