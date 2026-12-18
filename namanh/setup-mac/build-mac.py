#!/usr/bin/env python3
"""Dong goi NAMANH.OS-Mac.zip: ung dung NAMANH.OS.app, bam dup la cai (lan dau) hoac mo app (cac lan sau).

    python namanh/setup-mac/build-mac.py [--out <file.zip>] [--publish]

Ruot app la 2 file cua tac gia goc da duoc build.py doi sang NAMANH.OS (packaging/macos/launcher.sh, bootstrap.sh):
  - lan dau: mo Terminal chay bootstrap.sh -> cai Git (Command Line Tools), Python, git clone kho cua ban vao
    ~/namanh, chay install.sh (cai xong tu mo app va tao bieu tuong trong Launchpad).
  - da cai: mo thang NAMANH.OS.
Chay duoc tren Windows: zip ghi kem quyen chay (755) theo kieu Unix nen tren Mac app chay ngay.
Chi can lam lai khi ban sua cac file nay: bootstrap.sh luon tai ban NAMANH.OS moi nhat.
"""
import argparse, json, pathlib, stat, subprocess, sys, zipfile

NM = pathlib.Path(__file__).resolve().parent.parent      # thu muc namanh/
ROOT = NM.parent
CFG = json.loads((NM / 'config.json').read_text(encoding='utf-8'))
OWNER, REPO = CFG['github_owner'], CFG['repo']
APP = 'NAMANH.OS.app'
EXE = 'namanh'


def plist(version):
    return f'''<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleName</key><string>NAMANH.OS</string>
    <key>CFBundleDisplayName</key><string>NAMANH.OS</string>
    <key>CFBundleIdentifier</key><string>com.namanh.os.app</string>
    <key>CFBundleVersion</key><string>{version}</string>
    <key>CFBundleShortVersionString</key><string>{version}</string>
    <key>CFBundlePackageType</key><string>APPL</string>
    <key>CFBundleExecutable</key><string>{EXE}</string>
    <key>CFBundleIconFile</key><string>namanh</string>
    <key>LSMinimumSystemVersion</key><string>11.0</string>
    <key>LSUIElement</key><true/>
    <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
'''


def add(z, name, data, mode):
    zi = zipfile.ZipInfo(name, date_time=(2000, 1, 1, 0, 0, 0))
    zi.create_system = 3                                   # Unix: Mac doc quyen trong external_attr
    zi.external_attr = (mode | stat.S_IFREG) << 16
    zi.compress_type = zipfile.ZIP_DEFLATED
    z.writestr(zi, data)


def add_dir(z, name):
    zi = zipfile.ZipInfo(name.rstrip('/') + '/', date_time=(2000, 1, 1, 0, 0, 0))
    zi.create_system = 3
    zi.external_attr = (0o755 | stat.S_IFDIR) << 16 | 0x10
    z.writestr(zi, b'')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=str(ROOT / 'dist' / 'NAMANH.OS-Mac.zip'))
    ap.add_argument('--publish', action='store_true')
    a = ap.parse_args()

    mac = ROOT / 'packaging' / 'macos'
    launcher = (mac / 'launcher.sh').read_bytes().replace(b'\r\n', b'\n')
    boot = (mac / 'bootstrap.sh').read_bytes().replace(b'\r\n', b'\n')
    git_url = f'https://github.com/{OWNER}/{REPO}.git'.encode()
    if b'$HOME/namanh}' not in launcher or b'$HOME/namanh}' not in boot or git_url not in boot:
        sys.exit('launcher.sh/bootstrap.sh chua duoc build.py doi sang NAMANH.OS: git pull ban moi nhat roi chay lai')
    version = (ROOT / 'VERSION').read_text().strip()

    out = pathlib.Path(a.out); out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out, 'w') as z:
        for d in (APP, f'{APP}/Contents', f'{APP}/Contents/MacOS', f'{APP}/Contents/Resources'):
            add_dir(z, d)
        add(z, f'{APP}/Contents/Info.plist', plist(version).encode(), 0o644)
        add(z, f'{APP}/Contents/MacOS/{EXE}', launcher, 0o755)
        add(z, f'{APP}/Contents/Resources/bootstrap.sh', boot, 0o755)
        add(z, f'{APP}/Contents/Resources/namanh.icns', (NM / 'namanh.icns').read_bytes(), 0o644)
    print('Da tao', out, f'({out.stat().st_size // 1024} KB, ban {version})')

    if a.publish:
        rp = f'{OWNER}/{REPO}'
        if subprocess.run(['gh', 'release', 'view', 'cai-dat', '-R', rp], capture_output=True).returncode != 0:
            sys.exit('Chua co release "cai-dat": chay namanh/setup-exe/build-exe.ps1 -Publish truoc')
        r = subprocess.run(['gh', 'release', 'upload', 'cai-dat', '-R', rp, '--clobber', str(out)])
        if r.returncode != 0: sys.exit('Dua len GitHub that bai')
        print(f'Link tai: https://github.com/{rp}/releases/latest/download/{out.name}')


if __name__ == '__main__':
    main()
