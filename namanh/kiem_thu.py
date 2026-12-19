#!/usr/bin/env python3
"""
Chot kiem thu tu dong cho NAMANH.OS (chay o buoc cuoi cua namanh/build.py hoac chay doc lap).
Kiem tra: file bat buoc, VERSION, ban quyen LICENSE, cac lop va NAMANH.OS,
cu phap Python/JS/bash/PowerShell, va chuan xuong dong LF (.sh) / CRLF (.bat).
"""
import concurrent.futures
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys

SKIP_DIRS = {
    '.venv', '__pycache__', 'node_modules', 'repos', 'tools',
    'plugins', 'plugin-data', 'connector-home', 'connector-cred',
    'connector-files', 'accounts', 'purge-trash', 'cache',
}

REQUIRED_FILES = [
    'VERSION', 'LICENSE', 'README.md',
    'server/main.py', 'server/updater.py', 'server/update_state.py',
    'dashboard/index.html', 'dashboard/i18n/index.js',
    'install.ps1', 'install.sh', 'stop-javis.ps1',
    'start-javis.vbs', 'open-javis.vbs',
    'javis-autostart.ps1', 'javis-watchdog.ps1', 'server/windows_watchdog.py',
    'CAI-DAT-NAMANH.bat', 'setup.bat',
    'namanh/tu-cap-nhat.ps1', 'namanh/tu-cap-nhat.sh',
    'namanh/cai-tu-cap-nhat.ps1', 'namanh/cai-tu-cap-nhat.sh',
    'namanh/ho_tro_cap_nhat.py', 'namanh/bat-tu-cap-nhat.ps1', 'namanh/bat-tu-cap-nhat.sh',
    'namanh/namanh_license.py', 'namanh/namanh_license_ui.js',
    'server/namanh_license.py', 'dashboard/namanh-license.js',
]

SH_FILES = [
    'install.sh', 'update.sh', 'watchdog.sh',
    'namanh/tu-cap-nhat.sh', 'namanh/cai-tu-cap-nhat.sh', 'namanh/tao-loi-tat.sh',
    'namanh/bat-tu-cap-nhat.sh',
    'packaging/macos/bootstrap.sh', 'packaging/macos/launcher.sh',
    'bin/javis-autostart.sh', 'bin/javis-start.sh', 'bin/javis-stop.sh',
]

PS1_FILES = [
    'install.ps1', 'stop-javis.ps1', 'javis-autostart.ps1', 'javis-watchdog.ps1',
    'namanh/tu-cap-nhat.ps1', 'namanh/cai-tu-cap-nhat.ps1',
    'namanh/cai-namanh.ps1', 'namanh/tao-loi-tat.ps1', 'namanh/bat-tu-cap-nhat.ps1',
]

BAT_FILES = ['CAI-DAT-NAMANH.bat', 'setup.bat']


def _find_bash():
    if os.name == 'nt':
        for cand in (
            r'C:\Program Files\Git\bin\bash.exe',
            r'C:\Program Files\Git\usr\bin\bash.exe',
        ):
            if os.path.isfile(cand):
                return cand
    return shutil.which('bash')


def _read_text(path):
    return path.read_text(encoding='utf-8', errors='replace')


def _check_js_file(node_bin, path):
    r = subprocess.run([node_bin, '--check', str(path)], capture_output=True, text=True)
    if r.returncode != 0:
        msg = (r.stderr or r.stdout or 'syntax error').strip().splitlines()[0][:240]
        return f'JS syntax error in {path}: {msg}'
    return None


def _kiem_cookie_theo_cong(path):
    """Chay thu session_cookie_name() trong server/config.py: cong 7777 hoac khong dat -> ten cu, cong khac -> them _<cong>."""
    import ast
    try:
        tree = ast.parse(path.read_bytes())
        fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'session_cookie_name')
        ns = {'os': os, 're': re}
        exec(compile(ast.Module(body=[fn], type_ignores=[]), str(path), 'exec'), ns)
    except Exception as exc:
        return [f'server/config.py khong co ham session_cookie_name() chay duoc: {exc!r}']
    errs = []
    saved = os.environ.get('JAVIS_PORT')
    try:
        for val, want in ((None, 'javis_session'), ('', 'javis_session'), ('7777', 'javis_session'),
                          ('7778', 'javis_session_7778'), (' 07778 ', 'javis_session_7778'), ('abc', 'javis_session')):
            if val is None:
                os.environ.pop('JAVIS_PORT', None)
            else:
                os.environ['JAVIS_PORT'] = val
            got = ns['session_cookie_name']()
            if got != want:
                errs.append(f'session_cookie_name() voi JAVIS_PORT={val!r} tra {got!r}, can {want!r}')
    finally:
        if saved is None:
            os.environ.pop('JAVIS_PORT', None)
        else:
            os.environ['JAVIS_PORT'] = saved
    return errs


def main():
    root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent).resolve()
    cfg_path = root / 'namanh' / 'config.json'
    if not cfg_path.exists():
        sys.exit(f'kiem_thu.py: khong tim thay {cfg_path}')

    cfg = json.loads(cfg_path.read_text(encoding='utf-8'))
    owner = cfg['github_owner']
    repo = cfg['repo']
    branch = cfg.get('branch', 'main')
    license_them = cfg.get('license_them', '').strip()

    errors = []
    warnings = []

    # 1. File bat buoc
    for rel in REQUIRED_FILES:
        if not (root / rel).is_file():
            errors.append(f'Thieu file bat buoc: {rel}')

    # 2. VERSION
    ver_path = root / 'VERSION'
    if ver_path.is_file():
        ver = _read_text(ver_path).strip()
        if not re.fullmatch(r'\d+\.\d+\.\d+-\d+', ver):
            errors.append(f'VERSION sai dinh dang (can X.Y.Z-N): {ver!r}')

    # 3. Ban quyen MIT trong LICENSE
    lic_path = root / 'LICENSE'
    if lic_path.is_file():
        lic = _read_text(lic_path)
        if 'blogminhquy' not in lic:
            errors.append('LICENSE thieu dong ban quyen tac gia goc (blogminhquy)')
        if license_them and license_them not in lic:
            errors.append(f'LICENSE thieu dong ban quyen NAMANH.OS: {license_them}')

    # 4. Tinh toan ven lop va NAMANH.OS
    patch_checks = [
        ('server/updater.py', [f'https://github.com/{owner}/{repo}.git']),
        ('server/main.py', [
            f'https://raw.githubusercontent.com/{owner}/{repo}/{branch}',
            '_AUTOSTART_NAME = "NAMANH.OS"',
            '@app.get("/health")',
            'cfgmod.session_cookie_name()',
            'namanh_license.attach(app)',
        ]),
        ('server/namanh_license.py', ['PUBLIC_KEY_HEX', '0000318486837', 'NamanhLicenseMiddleware']),
        ('server/config.py', ['def session_cookie_name']),
        ('server/update_state.py', ['[:4]']),
        ('dashboard/i18n/index.js', ['Promise.resolve(GOC)']),
        ('dashboard/index.html', ['NAMANH.OS', 'namanh-license.js']),
        ('stop-javis.ps1', ['Test-NamanhOwn', '$NamanhPort']),
        ('start-javis.vbs', ['NamanhPort', 'server/main.py']),
        ('open-javis.vbs', ['NamanhPort']),
        ('install.ps1', ['Test-OwnPid', 'cai-tu-cap-nhat.ps1', 'ho_tro_cap_nhat.py']),
        ('install.sh', ['cai-tu-cap-nhat.sh', 'ho_tro_cap_nhat.py']),
        ('javis-autostart.ps1', ['NAMANH.OS']),
        ('javis-watchdog.ps1', ['NAMANH.OS Watchdog']),
        ('server/windows_watchdog.py', ['NAMANH.OS Watchdog']),
    ]
    for rel, markers in patch_checks:
        p = root / rel
        if not p.is_file():
            continue
        content = _read_text(p)
        for m in markers:
            if m not in content:
                errors.append(f'Thieu dau va {m!r} trong {rel}')

    # 4a. Cookie phien dang nhap theo cong (song_song.py): Javis goc (7777) va NAMANH.OS (7778) tren cung may khong
    # duoc dung chung cookie, neu khong dang nhap ben nay se lam mat phien ben kia.
    for rel in ('server/main.py', 'server/routes/graph.py', 'server/routes/resources.py'):
        p = root / rel
        if not p.is_file():
            continue
        for n, line in enumerate(_read_text(p).splitlines(), 1):
            if re.search(r"""["']javis_session["']""", line) and not line.lstrip().startswith('#'):
                errors.append(f'Con ten cookie co dinh "javis_session" o {rel}:{n} (hai ban dang nhap de nhau)')
                break
    cfg_py = root / 'server' / 'config.py'
    if cfg_py.is_file():
        errors.extend(_kiem_cookie_theo_cong(cfg_py))

    mac_boot = root / 'packaging/macos/bootstrap.sh'
    if mac_boot.is_file():
        boot_txt = _read_text(mac_boot)
        for m in (f'https://github.com/{owner}/{repo}.git', '$HOME/namanh}'):
            if m not in boot_txt:
                errors.append(f'Thieu dau va {m!r} trong packaging/macos/bootstrap.sh')

    # 5. Kiem tra cu phap Python (khong tao .pyc)
    py_count = 0
    for base_name in ('server', 'namanh'):
        base_dir = root / base_name
        if not base_dir.is_dir():
            continue
        for p in base_dir.rglob('*.py'):
            rel_parts = p.relative_to(root).parts
            if any(part in SKIP_DIRS for part in rel_parts):
                continue
            py_count += 1
            try:
                compile(p.read_bytes(), str(p), 'exec')
            except Exception as exc:
                errors.append(f'Python syntax error in {p.relative_to(root)}: {exc}')

    # 6. Kiem tra cu phap JS trong dashboard/
    js_files = []
    dash_dir = root / 'dashboard'
    if dash_dir.is_dir():
        for p in dash_dir.rglob('*.js'):
            rel_parts = p.relative_to(root).parts
            if 'node_modules' in rel_parts:
                continue
            js_files.append(p)
    node_bin = shutil.which('node')
    if js_files:
        if node_bin:
            with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
                futs = [pool.submit(_check_js_file, node_bin, p) for p in js_files]
                for fut in concurrent.futures.as_completed(futs):
                    err = fut.result()
                    if err:
                        errors.append(err)
        elif os.getenv('GITHUB_ACTIONS') == 'true':
            errors.append('Thieu node tren GitHub Actions de kiem tra cu phap JS')
        else:
            warnings.append('Khong tim thay node: bo qua kiem tra cu phap JS')

    # 7. Kiem tra .sh (LF + bash -n)
    sh_checked = []
    for rel in SH_FILES:
        p = root / rel
        if not p.is_file():
            continue
        sh_checked.append((rel, p))
        if b'\r\n' in p.read_bytes():
            errors.append(f'File .sh bi CRLF (can LF): {rel}')
    bash_bin = _find_bash()
    if sh_checked:
        if bash_bin:
            for rel, p in sh_checked:
                r = subprocess.run([bash_bin, '-n', str(p)], capture_output=True, text=True)
                if r.returncode != 0:
                    msg = (r.stderr or r.stdout or 'syntax error').strip()
                    errors.append(f'Bash syntax error in {rel}: {msg}')
        elif os.getenv('GITHUB_ACTIONS') == 'true':
            errors.append('Thieu bash tren GitHub Actions de kiem tra file .sh')
        else:
            warnings.append('Khong tim thay bash: bo qua bash -n')

    # 8. Kiem tra PowerShell .ps1
    ps_checked = [str(root / rel) for rel in PS1_FILES if (root / rel).is_file()]
    ps_bin = shutil.which('pwsh') or shutil.which('powershell')
    if ps_checked:
        if ps_bin:
            env = os.environ.copy()
            env['NAMANH_PS_FILES'] = '\n'.join(ps_checked)
            ps_cmd = (
                "$err = 0; "
                "foreach ($f in ($env:NAMANH_PS_FILES -split \"`n\")) { "
                "  if (-not $f) { continue }; "
                "  $t = $null; $e = $null; "
                "  [void][System.Management.Automation.Language.Parser]::ParseFile($f, [ref]$t, [ref]$e); "
                "  if ($e.Count -gt 0) { "
                "    foreach ($item in $e) { Write-Output \"$f`: $($item.Message)\" }; "
                "    $err = 1 "
                "  } "
                "}; "
                "exit $err"
            )
            r = subprocess.run([ps_bin, '-NoProfile', '-Command', ps_cmd], env=env, capture_output=True, text=True)
            if r.returncode != 0:
                detail = (r.stdout or r.stderr or 'parse error').strip()
                errors.append(f'PowerShell syntax error:\n{detail}')
        else:
            warnings.append('Khong co pwsh/powershell: bo qua kiem tra cu phap .ps1')

    # 9. Kiem tra CRLF cho file .bat
    bat_count = 0
    for rel in BAT_FILES:
        p = root / rel
        if not p.is_file():
            continue
        bat_count += 1
        raw = p.read_bytes()
        crlf_n = raw.count(b'\r\n')
        lf_n = raw.count(b'\n')
        if crlf_n == 0 or lf_n != crlf_n:
            errors.append(f'File .bat khong dung chuan CRLF (crlf={crlf_n}, lf={lf_n}): {rel}')

    for w in warnings:
        print(f'Canh bao: {w}')

    if errors:
        print('kiem_thu.py: FAIL')
        for idx, err in enumerate(errors, 1):
            print(f'  {idx}. {err}')
        sys.exit(1)

    print(
        f'kiem_thu.py: PASS '
        f'(py={py_count}, js={len(js_files)}, sh={len(sh_checked)}, ps1={len(ps_checked)}, bat={bat_count})'
    )


if __name__ == '__main__':
    main()
