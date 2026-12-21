#!/usr/bin/env python3
"""
Dung ban NAMANH.OS tu ban Javis OS moi nhat + lop ao trong thu muc namanh/.
GitHub Action (namanh-sync.yml) chay file nay moi ngay va moi khi ban sua thu muc namanh/,
roi day ket qua len nhanh main. Moi may cai NAMANH.OS cap nhat tu nhanh main do.

Chay tay (de thu):  python namanh/build.py [--upstream <thu-muc-javis-os-da-tai>]
"""
import json, os, re, shutil, subprocess, sys, tempfile, time, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
NM = ROOT / 'namanh'
CFG = json.loads((NM / 'config.json').read_text(encoding='utf-8'))
OWNER, REPO, BRANCH = CFG['github_owner'], CFG['repo'], CFG.get('branch', 'main')
UPSTREAM_URL = CFG.get('upstream', 'https://git.javisos.com/javis-os.git')
KEEP = {'.git', 'namanh'}                      # khong bao gio xoa
OUR_WORKFLOW = 'namanh-sync.yml'


def sh(*a, **k):
    return subprocess.run(a, check=True, text=True, capture_output=True, **k).stdout.strip()


def tai_ban_goc(dich, so_lan=3, cho=30):
    """Tai Javis OS goc, thu lai vai lan: may chu goc thinh thoang chap chon, khong de hong ca ban phat hanh."""
    for lan in range(1, so_lan + 1):
        r = subprocess.run(['git', 'clone', '--depth', '1', '--branch', 'main', UPSTREAM_URL, str(dich)],
                           text=True, capture_output=True)
        if r.returncode == 0:
            return
        loi = ' '.join((r.stderr or '').split())[-300:]
        print(f'Tai ban goc that bai (lan {lan}/{so_lan}): {loi}', flush=True)
        shutil.rmtree(dich, ignore_errors=True)
        if lan < so_lan:
            time.sleep(cho * lan)
    sys.exit(f'Khong tai duoc Javis OS goc: {loi}')


def main():
    args = sys.argv[1:]
    up = pathlib.Path(args[args.index('--upstream') + 1]) if '--upstream' in args else None
    tmp = None
    if up is None:
        tmp = pathlib.Path(tempfile.mkdtemp())
        up = tmp / 'javis-os'
        print('Tai Javis OS moi nhat:', UPSTREAM_URL)
        tai_ban_goc(up)
    up_version = (up / 'VERSION').read_text(encoding='utf-8').strip()

    # 1. Thay toan bo ma bang ban goc moi nhat (giu .git va namanh/)
    for p in ROOT.iterdir():
        if p.name in KEEP: continue
        if p.name == '.github':
            for f in (p / 'workflows').glob('*') if (p / 'workflows').exists() else []:
                if f.name != OUR_WORKFLOW: f.unlink()
            for f in p.iterdir():
                if f.name != 'workflows': shutil.rmtree(f) if f.is_dir() else f.unlink()
            continue
        shutil.rmtree(p) if p.is_dir() and not p.is_symlink() else p.unlink()
    for p in up.iterdir():
        if p.name in ('.git',): continue
        dst = ROOT / p.name
        if p.name == '.github':
            for f in p.iterdir():
                if f.name == 'workflows': continue      # bo workflow phat hanh cua tac gia (can tai khoan cua ho)
                shutil.copytree(f, dst / f.name, symlinks=True) if f.is_dir() else shutil.copy2(f, dst / f.name)
            continue
        shutil.copytree(p, dst, symlinks=True) if p.is_dir() and not p.is_symlink() else shutil.copy2(p, dst, follow_symlinks=False)

    # 2. Doi ten, mau, logo
    r = subprocess.run([sys.executable, str(NM / 'namanh_rebrand.py'), str(ROOT)], text=True, capture_output=True)
    print(r.stdout.strip())
    if r.returncode not in (0, 10): print(r.stderr); sys.exit('Doi giao dien that bai')

    # 3. Cap nhat lay tu kho GitHub cua ban thay vi kho cua tac gia
    git_url = f'https://github.com/{OWNER}/{REPO}.git'
    raw_url = f'https://raw.githubusercontent.com/{OWNER}/{REPO}/{BRANCH}'
    patch('server/updater.py', 'return "https://git.javisos.com/javis-os.git", "main"', f'return "{git_url}", "{BRANCH}"')
    patch('server/main.py', 'RELEASE_RAW = "https://git.javisos.com/javis-os/raw"', f'RELEASE_RAW = "{raw_url}"')
    # So phien ban 4 phan: 0.758.0-12 (phan cuoi = so lan ban sua lop ao), de may nguoi dung biet co ban moi
    us = ROOT / 'server' / 'update_state.py'
    t = us.read_text(encoding='utf-8')
    t2 = t.replace('.lstrip("vV"))[:3] if x.isdigit()]', '.lstrip("vV"))[:4] if x.isdigit()]') \
          .replace('while len(parts) < 3:', 'while len(parts) < 4:').replace('return tuple(parts[:3])', 'return tuple(parts[:4])')
    if t2 == t: sys.exit('Khong sua duoc server/update_state.py (tac gia da doi code?) - can kiem tra lai build.py')
    us.write_text(t2, encoding='utf-8')

    # 3a. NAMANH.OS cho nguoi Viet: chua ai chon ngon ngu thi TIENG VIET, khong theo ngon ngu trinh duyet
    # (Edge/Chrome o VN hay de tieng Anh -> trang dang nhap va man hinh cai dat dau tien hien tieng Anh).
    # Doi ngon ngu trong Cai dat van duoc, lua chon luu tren may nhu cu.
    patch('dashboard/i18n/index.js', 'var chon = luu ? Promise.resolve(luu) : _doan_tu_trinh_duyet();',
          'var chon = luu ? Promise.resolve(luu) : Promise.resolve(GOC);   // NAMANH.OS: mac dinh tieng Viet')

    # 3c. Mac: bo cai cua tac gia (packaging/macos) -> cai NAMANH.OS tu kho cua ban vao ~/namanh.
    # namanh/setup-mac/build-mac.py dong goi 2 file nay thanh NAMANH.OS-Mac.zip (GitHub Releases), va lenh
    # mot dong cho Terminal chay thang bootstrap.sh: bash <(curl -fsSL .../packaging/macos/bootstrap.sh)
    for rel in ('packaging/macos/bootstrap.sh', 'packaging/macos/launcher.sh'):
        p = ROOT / rel
        if not p.exists():
            print('Canh bao: thieu', rel, '- bo cai Mac se dung ban cu'); continue
        t = p.read_bytes().decode('utf-8')
        t = t.replace('${JAVIS_HOME:-$HOME/JavisOS}', '${JAVIS_HOME:-$HOME/namanh}') \
             .replace('${JAVIS_REPO:-https://git.javisos.com/javis-os.git}', '${JAVIS_REPO:-' + git_url + '}') \
             .replace('JavisOS-macOS.zip', 'NAMANH.OS-Mac.zip').replace('~/JavisOS', '~/namanh') \
             .replace('JAVIS OS', 'NAMANH.OS').replace('Javis', 'NAMANH.OS')
        if '$HOME/namanh}' not in t or (rel.endswith('bootstrap.sh') and git_url not in t):
            sys.exit(f'Khong doi duoc thu muc/kho trong {rel} (tac gia da doi code?) - can kiem tra lai build.py')
        p.write_bytes(t.encode('utf-8'))

    # 3b. Chay song song voi Javis OS goc tren cung may (cong, ten tu khoi dong, khong tat nham nhau)
    r = subprocess.run([sys.executable, str(NM / 'song_song.py'), str(ROOT)], text=True, capture_output=True)
    print(r.stdout.strip())
    if r.returncode != 0: print(r.stderr); sys.exit('song_song.py that bai')

    # 3e. Ke toan NAMANH (menu trai, duoi Nhiem vu) + tro ly Ke Toan AI: cong cu tinh, script mo khung phu, skill ke toan
    shutil.copy2(NM / 'ketoan' / 'index.html', ROOT / 'dashboard' / 'namanh-ketoan.html')
    shutil.copy2(NM / 'namanh_ketoan_ui.js', ROOT / 'dashboard' / 'namanh-ketoan-ui.js')
    (ROOT / '.claude' / 'skills' / 'ke-toan-viet-nam').mkdir(parents=True, exist_ok=True)
    shutil.copy2(NM / 'ketoan' / 'SKILL.md', ROOT / '.claude' / 'skills' / 'ke-toan-viet-nam' / 'SKILL.md')
    idx_html = ROOT / 'dashboard' / 'index.html'
    html_txt = idx_html.read_text(encoding='utf-8')
    if 'namanh-ketoan-ui.js' not in html_txt:
        idx_html.write_text(
            html_txt.replace('</body>', '  <script src="/static/namanh-ketoan-ui.js?v=5"></script>\n</body>', 1),
            encoding='utf-8',
        )

    # 3f. Ban va on dinh (namanh/va/*.patch). Day la cai tien, khong bat buoc: tac gia doi code lam ban va
    # khong khop thi canh bao va bo qua, khong chan ban cap nhat hang dem.
    for f in sorted((NM / 'va').glob('*.patch')):
        g = lambda *a: subprocess.run(['git', 'apply', *a, str(f)], cwd=ROOT, capture_output=True).returncode == 0
        if g('--check') and g():
            print('Da ap ban va', f.name)
        else:
            print('Canh bao: bo qua ban va', f.name, '(khong khop ma moi)')

    # 4. Trinh cai: gan .git cho ban tai ZIP, roi bat tu cap nhat moi dem
    add_line(
        'install.ps1',
        "\n# NAMANH.OS: gan git cho ban ZIP (neu may co Git va thu muc chua co .git)\n"
        "if (-not (Test-Path (Join-Path $PSScriptRoot '.git')) -and (Test-Path (Join-Path $PSScriptRoot 'namanh\\ho_tro_cap_nhat.py'))) {\n"
        "  $pyGit = Join-Path $PSScriptRoot '.venv\\Scripts\\python.exe'\n"
        "  if (-not (Test-Path $pyGit)) { $pyGit = 'python' }\n"
        "  & $pyGit (Join-Path $PSScriptRoot 'namanh\\ho_tro_cap_nhat.py') attach-git $PSScriptRoot | Out-Null\n"
        "}\n",
        marker='NAMANH.OS: gan git cho ban ZIP',
    )
    add_line(
        'install.sh',
        '\n# NAMANH.OS: gan git cho ban ZIP (neu may co Git va thu muc chua co .git)\n'
        'if [ ! -d "$(dirname "$0")/.git" ] && [ -f "$(dirname "$0")/namanh/ho_tro_cap_nhat.py" ]; then\n'
        '  _PY_GIT="$(dirname "$0")/.venv/bin/python"; [ -x "$_PY_GIT" ] || _PY_GIT="python3"\n'
        '  "$_PY_GIT" "$(dirname "$0")/namanh/ho_tro_cap_nhat.py" attach-git "$(dirname "$0")" >/dev/null 2>&1 || true\n'
        'fi\n',
        marker='NAMANH.OS: gan git cho ban ZIP',
    )
    add_line('install.ps1', "\n# NAMANH.OS: tu cap nhat moi dem\nif (Test-Path (Join-Path $PSScriptRoot 'namanh\\cai-tu-cap-nhat.ps1')) { & (Join-Path $PSScriptRoot 'namanh\\cai-tu-cap-nhat.ps1') }\n")
    add_line('install.sh', '\n# NAMANH.OS: tu cap nhat moi dem\n[ -f "$(dirname "$0")/namanh/cai-tu-cap-nhat.sh" ] && bash "$(dirname "$0")/namanh/cai-tu-cap-nhat.sh" || true\n')
    # 4a. Windows: bieu tuong NAMANH.OS tren Desktop va Start Menu
    add_line('install.ps1', "\n# NAMANH.OS: bieu tuong Desktop\nif (Test-Path (Join-Path $PSScriptRoot 'namanh\\tao-loi-tat.ps1')) { & (Join-Path $PSScriptRoot 'namanh\\tao-loi-tat.ps1') }\n",
             marker='NAMANH.OS: bieu tuong Desktop')
    add_line('install.sh', '\n# NAMANH.OS: bieu tuong Desktop\n[ -f "$(dirname "$0")/namanh/tao-loi-tat.sh" ] && bash "$(dirname "$0")/namanh/tao-loi-tat.sh" || true\n',
             marker='NAMANH.OS: bieu tuong Desktop')

    # 4c. Khach tai file ZIP (Code -> Download ZIP): ban ZIP khong co .git nen khong tu cap nhat, va setup.bat goc
    # doi Python co san. Dat CAI-DAT-NAMANH.bat o ngoai cung: bam dup la chay lenh cai mot dong (tu cai Git,
    # git clone ve %USERPROFILE%\namanh, chay install.ps1). setup.bat chay tu ban ZIP (khong co .git) cung chuyen sang do.
    # Doc/ghi bang byte de giu CRLF: file .bat doi sang LF thi cmd.exe co the doc sai nhan goto.
    bat = (NM / 'CAI-DAT-NAMANH.bat').read_bytes().replace(b'{{OWNER}}', OWNER.encode()).replace(b'{{REPO}}', REPO.encode())
    (ROOT / 'CAI-DAT-NAMANH.bat').write_bytes(bat)
    sb = ROOT / 'setup.bat'
    if sb.exists():
        b = sb.read_bytes()
        nl = b'\r\n' if b'\r\n' in b else b'\n'
        cd = b'cd /d "%~dp0"' + nl
        if b'NAMANH.OS: ban ZIP' not in b:
            if cd not in b: sys.exit('Khong tim thay dong cd /d trong setup.bat - can kiem tra lai build.py')
            b = b.replace(cd, cd + b'REM NAMANH.OS: ban ZIP (khong co .git) -> cai ban day du, tu cap nhat duoc' + nl
                          + b'if not exist "%~dp0.git\\" (' + nl + b'  call "%~dp0CAI-DAT-NAMANH.bat"' + nl
                          + b'  exit /b' + nl + b')' + nl, 1)
            sb.write_bytes(b)

    # 4b. LICENSE: giu nguyen dong ban quyen cua tac gia goc (dieu kien MIT), them dong cua chu NAMANH.OS ngay duoi
    add_license_line(CFG.get('license_them', ''))

    # 5. README va so phien ban
    readme = (NM / 'README.md').read_text(encoding='utf-8').replace('{{OWNER}}', OWNER).replace('{{REPO}}', REPO)
    (ROOT / 'README.md').write_text(readme, encoding='utf-8')
    try:
        build_no = int(sh('git', 'rev-list', '--count', 'HEAD', '--', 'namanh', cwd=str(ROOT)) or 0)
    except Exception:
        build_no = 0
    version = f'{up_version}-{max(build_no, 1)}'
    (ROOT / 'VERSION').write_text(version + '\n', encoding='utf-8')
    print('NAMANH.OS', version, '(Javis OS', up_version + ')')
    if tmp: shutil.rmtree(tmp, ignore_errors=True)

    # 6. Kiem thu tu dong: loi cu phap hoac lech lop va thi dung build, khong day ban hong len main
    r = subprocess.run([sys.executable, str(NM / 'kiem_thu.py'), str(ROOT)], text=True, capture_output=True)
    if r.stdout.strip():
        print(r.stdout.strip())
    if r.returncode != 0:
        if r.stderr.strip():
            print(r.stderr.strip())
        sys.exit('kiem_thu.py that bai - dung build de khong day ban loi len main')


def patch(rel, old, new):
    p = ROOT / rel
    t = p.read_text(encoding='utf-8')
    if old not in t and new not in t:
        sys.exit(f'Khong tim thay cho can sua trong {rel} (tac gia da doi code?) - can kiem tra lai build.py')
    p.write_text(t.replace(old, new), encoding='utf-8')


def add_line(rel, text, marker='NAMANH.OS: tu cap nhat'):
    p = ROOT / rel
    if not p.exists():
        return
    raw = p.read_bytes()
    t = raw.decode('utf-8')
    if marker in t:
        return
    # Giu LF cho script .sh khi build.py chay tren Windows; giu CRLF neu file goc la CRLF
    win = (not rel.endswith('.sh')) and (b'\r\n' in raw)
    out = t.replace('\r\n', '\n').rstrip('\n') + '\n' + text.replace('\r\n', '\n')
    if win:
        out = out.replace('\n', '\r\n')
    p.write_bytes(out.encode('utf-8'))


def add_license_line(line):
    p = ROOT / 'LICENSE'
    line = line.strip()
    if not line or not p.exists(): return
    lines = p.read_text(encoding='utf-8').split('\n')
    if line in (l.strip() for l in lines): return
    idx = [i for i, l in enumerate(lines) if l.strip().lower().startswith('copyright')]
    if not idx:
        print('Canh bao: LICENSE khong co dong Copyright, khong them dong NAMANH.OS')
        return
    lines.insert(idx[-1] + 1, line)
    p.write_text('\n'.join(lines), encoding='utf-8')


if __name__ == '__main__':
    try:
        main()
    except SystemExit as e:
        # Dong ::error:: hien ngay tren trang Action, xem duoc ma khong can dang nhap de doc nhat ky.
        if isinstance(e.code, str):
            print('::error::' + ' '.join(e.code.split()), flush=True)
        raise
