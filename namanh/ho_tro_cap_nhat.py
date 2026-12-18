#!/usr/bin/env python3
"""
Tro giup cap nhat NAMANH.OS da nen tang (chi dung stdlib):
  - attach-git <root>: gan .git cho ban tai ZIP neu may co Git (khong cham du lieu khach).
  - zip-check <root>: kiem tra VERSION online khi may khong co Git.
  - zip-apply <root> <backup_dir>: tai va cap nhat tu goi ZIP kem sao luu rollback.
  - zip-rollback <root> <backup_dir>: khoi phuc ban cu neu /health khong len.
"""
import argparse
import hashlib
import json
import os
import pathlib
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

PROTECTED_PREFIXES = (
    '.git/',
    '.venv/',
    'brains/',
    'brains-backup/',
    'vault/',
    'videos/',
    'brain/memory/',
    'brain default/',
    'brain/brain default/memory/',
    'brain/brain default/05 - data cache/',
    'brain/brain default/attachments/',
    'server/connector-cred/',
    'server/connector-home/',
    'server/connector-files/',
    'server/accounts/',
    'server/plugins/',
    'server/plugin-data/',
    'server/purge-trash/',
    'server/tools/',
    'server/repos/',
    'server/cache/',
    'server/logs/',
    'server/brain-trash/',
    'server/chatbot-logs/',
    'server/bin/',
    'server/packs/',
    'server/packs-state/',
    'server/packs-staging/',
    'server/improvement/',
    'server/stt_bench/',
    'server/reply_policy_cwd/',
    'server/stt_gate/',
    'server/.javis-agy/',
)

PROTECTED_EXACT = {
    '.env',
    'server/settings.json',
    'server/.secret_key',
    'server/.accounts.json',
    'server/.sessions.json',
    'server/.sessions_meta.json',
    'server/.auth_stamp.json',
    'server/.hub_token',
    'server/.api_tokens.json',
    'server/.oauth_mcp.json',
    'server/.login_networks.json',
    'server/javis.log',
    'server/stopped-on-purpose',
    'server/user_profile.md',
    'server/mcp_servers.json',
    'server/.mcp_config.json',
    'server/core-off.json',
    'server/chatbots.json',
    'server/inbox.json',
    'server/vapid.json',
    'server/push_subs.json',
    'server/channel_accounts.json',
    'brain/brain default/javis/automations.json',
    'namanh/tu-cap-nhat.log',
    'namanh/tu-cap-nhat.lock',
    'namanh/tao-loi-tat.log',
    'namanh/.khong-tu-cap-nhat',
}


def _win_path(p):
    p = pathlib.Path(p)
    if os.name == 'nt':
        s = str(p.resolve())
        if len(s) >= 240 and not s.startswith('\\\\?\\'):
            return pathlib.Path('\\\\?\\' + s)
    return p


def _norm_rel(rel_str):
    return rel_str.replace('\\', '/').lstrip('./').lower()


def is_protected(rel_str):
    norm = _norm_rel(rel_str)
    if not norm:
        return True
    if norm in PROTECTED_EXACT:
        return True
    for pref in PROTECTED_PREFIXES:
        if norm == pref[:-1] or norm.startswith(pref):
            return True
    return False


def _load_cfg(root):
    cfg_path = root / 'namanh' / 'config.json'
    cfg = {}
    if cfg_path.is_file():
        try:
            cfg = json.loads(cfg_path.read_text(encoding='utf-8'))
        except Exception:
            cfg = {}
    owner = cfg.get('github_owner', 'tranhoainam14082001-ux')
    repo = cfg.get('repo', 'namanh-os')
    branch = cfg.get('branch', 'main')
    repo_url = os.getenv('NAMANH_REPO_URL', '').strip() or f'https://github.com/{owner}/{repo}.git'
    ver_url = os.getenv('NAMANH_VERSION_URL', '').strip() or f'https://raw.githubusercontent.com/{owner}/{repo}/{branch}/VERSION'
    zip_url = os.getenv('NAMANH_ZIP_URL', '').strip() or f'https://github.com/{owner}/{repo}/archive/refs/heads/{branch}.zip'
    return {
        'owner': owner,
        'repo': repo,
        'branch': branch,
        'repo_url': repo_url,
        'ver_url': ver_url,
        'zip_url': zip_url,
    }


def _find_git():
    override = os.getenv('NAMANH_GIT_BIN', '').strip()
    if override.lower() == 'none':
        return None
    if override:
        return override
    g = shutil.which('git')
    if g:
        return g
    if os.name == 'nt':
        cands = (
            os.path.join(os.environ.get('ProgramFiles', r'C:\Program Files'), 'Git', 'cmd', 'git.exe'),
            os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Programs', 'Git', 'cmd', 'git.exe'),
        )
        for cand in cands:
            if cand and os.path.isfile(cand):
                return cand
    return None


def _rm_readonly(func, path, exc_info):
    try:
        os.chmod(path, stat.S_IWRITE)
        func(path)
    except Exception:
        pass


def _rmtree(path):
    p = pathlib.Path(path)
    if p.exists():
        shutil.rmtree(str(p), onerror=_rm_readonly)


def _download_bytes(url, timeout=15):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'NAMANH.OS-Updater'})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read()
    except Exception as first_err:
        if url.startswith(('http://', 'https://')):
            curl = shutil.which('curl')
            if curl:
                r = subprocess.run(
                    [curl, '-fsSL', '--max-time', str(timeout), url],
                    capture_output=True,
                )
                if r.returncode == 0:
                    return r.stdout
        raise first_err


def _download_file(url, dst, timeout=120):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'NAMANH.OS-Updater'})
        with urllib.request.urlopen(req, timeout=timeout) as resp, open(str(_win_path(dst)), 'wb') as f:
            shutil.copyfileobj(resp, f)
    except Exception as first_err:
        if url.startswith(('http://', 'https://')):
            curl = shutil.which('curl')
            if curl:
                r = subprocess.run(
                    [curl, '-fsSL', '--max-time', str(timeout), '-o', str(dst), url],
                    capture_output=True,
                    text=True,
                )
                if r.returncode == 0:
                    return
        raise first_err


def _git(git_bin, root, *args):
    return subprocess.run(
        [git_bin, '-C', str(root), *args],
        capture_output=True,
        text=True,
    )


def _git_bytes(git_bin, root, *args):
    return subprocess.run(
        [git_bin, '-C', str(root), *args],
        capture_output=True,
    )


def _sha256_file(path):
    p = _win_path(path)
    if not p.is_file():
        return ''
    h = hashlib.sha256()
    with open(str(p), 'rb') as f:
        while True:
            chunk = f.read(65536)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def cmd_attach_git(root):
    cfg = _load_cfg(root)
    git_dir = root / '.git'
    git_bin = _find_git()

    if git_dir.exists():
        if git_bin and _git(git_bin, root, 'rev-parse', '--is-inside-work-tree').returncode == 0:
            return 0
        print('Thu muc .git da ton tai nhung khong hop le.', file=sys.stderr)
        return 1

    if not git_bin:
        print('Khong tim thay Git tren may.')
        return 2

    branch = cfg['branch']
    repo_url = cfg['repo_url']

    try:
        r = _git(git_bin, root, 'init')
        if r.returncode != 0:
            print(r.stderr or r.stdout, file=sys.stderr)
            _rmtree(git_dir)
            return 1

        _git(git_bin, root, 'config', 'core.longpaths', 'true')
        _git(git_bin, root, 'config', 'user.name', 'NAMANH Local')
        _git(git_bin, root, 'config', 'user.email', 'local@namanh.os')
        _git(git_bin, root, 'remote', 'add', 'origin', repo_url)

        fetched = _git(git_bin, root, 'fetch', '--filter=blob:none', 'origin', branch)
        if fetched.returncode != 0:
            fetched = _git(git_bin, root, 'fetch', 'origin', branch)
        if fetched.returncode != 0:
            print('Khong tai duoc lich su tu kho GitHub:', (fetched.stderr or fetched.stdout).strip(), file=sys.stderr)
            _rmtree(git_dir)
            return 1

        tree_res = _git_bytes(git_bin, root, 'ls-tree', '-r', '-z', '--name-only', f'origin/{branch}')
        if tree_res.returncode != 0:
            print('Khong doc duoc danh sach file tu origin/' + branch, file=sys.stderr)
            _rmtree(git_dir)
            return 1

        candidates = [
            raw.decode('utf-8', errors='surrogateescape')
            for raw in tree_res.stdout.split(b'\x00')
            if raw
        ]
        to_add = []
        for rel in candidates:
            if is_protected(rel):
                continue
            target = _win_path(root / rel)
            if not target.is_symlink() and target.is_file():
                to_add.append(rel)

        batch_size = 150
        for idx in range(0, len(to_add), batch_size):
            batch = to_add[idx:idx + batch_size]
            add_res = _git(git_bin, root, 'add', '-f', '--', *batch)
            if add_res.returncode != 0:
                print('git add that bai:', (add_res.stderr or add_res.stdout).strip(), file=sys.stderr)
                _rmtree(git_dir)
                return 1

        commit_res = _git(git_bin, root, 'commit', '--allow-empty', '--no-verify', '-m', 'backup-before-git-convert')
        if commit_res.returncode != 0:
            print('git commit that bai:', (commit_res.stderr or commit_res.stdout).strip(), file=sys.stderr)
            _rmtree(git_dir)
            return 1

        _git(git_bin, root, 'branch', '-M', branch)
        _git(git_bin, root, 'branch', f'--set-upstream-to=origin/{branch}', branch)

        head_tree = _git(git_bin, root, 'rev-parse', 'HEAD^{tree}')
        if head_tree.returncode == 0:
            ht = head_tree.stdout.strip()
            log_res = _git(git_bin, root, 'log', '--format=%H %T', f'origin/{branch}')
            if log_res.returncode == 0:
                for line in log_res.stdout.splitlines():
                    parts = line.strip().split()
                    if len(parts) == 2 and parts[1] == ht:
                        _git(git_bin, root, 'reset', '--mixed', parts[0])
                        break

        print('ATTACH_GIT=OK')
        return 0
    except Exception as exc:
        print(f'Loi attach-git: {exc}', file=sys.stderr)
        _rmtree(git_dir)
        return 1


def cmd_zip_check(root):
    cfg = _load_cfg(root)
    try:
        raw = _download_bytes(cfg['ver_url'], timeout=15)
        remote_ver = raw.decode('utf-8', errors='replace').strip()
    except Exception as exc:
        print(f'Khong kiem tra duoc phien ban online: {exc}', file=sys.stderr)
        return 1

    if not re.fullmatch(r'\d+\.\d+\.\d+-\d+', remote_ver):
        print(f'Dinh dang VERSION online khong hop le: {remote_ver!r}', file=sys.stderr)
        return 1

    local_ver = ''
    vp = _win_path(root / 'VERSION')
    if vp.is_file():
        local_ver = vp.read_text(encoding='utf-8', errors='replace').strip()

    print(f'REMOTE_VER={remote_ver}')
    print(f'LOCAL_VER={local_ver}')
    if remote_ver == local_ver:
        return 10
    return 0


def cmd_zip_apply(root, backup_dir):
    cfg = _load_cfg(root)
    backup_dir.mkdir(parents=True, exist_ok=True)
    backup_files = backup_dir / 'files'
    backup_files.mkdir(parents=True, exist_ok=True)

    old_ver = ''
    vp = _win_path(root / 'VERSION')
    if vp.is_file():
        old_ver = vp.read_text(encoding='utf-8', errors='replace').strip()

    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix='namanh-zip-'))
    try:
        zip_path = tmp_dir / 'release.zip'
        extract_dir = tmp_dir / 'extract'
        extract_dir.mkdir(parents=True, exist_ok=True)

        _download_file(cfg['zip_url'], zip_path, timeout=180)
        with zipfile.ZipFile(str(_win_path(zip_path)), 'r') as zf:
            zf.extractall(str(_win_path(extract_dir)))

        top_entries = [p for p in extract_dir.iterdir() if p.name != '__MACOSX']
        if len(top_entries) == 1 and top_entries[0].is_dir():
            src_root = top_entries[0]
        else:
            src_root = extract_dir

        if not _win_path(src_root / 'VERSION').is_file():
            print('Goi ZIP khong hop le (thieu file VERSION).', file=sys.stderr)
            return 1

        new_ver = _win_path(src_root / 'VERSION').read_text(encoding='utf-8', errors='replace').strip()
        req_changed = _sha256_file(root / 'requirements.txt') != _sha256_file(src_root / 'requirements.txt')

        added = []
        for src_p in src_root.rglob('*'):
            if src_p.is_dir() or src_p.is_symlink():
                continue
            rel = src_p.relative_to(src_root).as_posix()
            if is_protected(rel):
                continue
            dst_p = _win_path(root / rel)
            if dst_p.exists() and not dst_p.is_dir():
                bak_p = _win_path(backup_files / rel)
                bak_p.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(str(dst_p), str(bak_p))
            else:
                added.append(rel)
            dst_p.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(str(_win_path(src_p)), str(dst_p))

        meta = {
            'old_version': old_ver,
            'new_version': new_ver,
            'req_changed': req_changed,
            'added': added,
        }
        _win_path(backup_dir / 'meta.json').write_text(
            json.dumps(meta, ensure_ascii=False, indent=2),
            encoding='utf-8',
        )
        print(f'REQ_CHANGED={1 if req_changed else 0}')
        print(f'NEW_VER={new_ver}')
        return 0
    except Exception as exc:
        print(f'Loi zip-apply: {exc}', file=sys.stderr)
        return 1
    finally:
        _rmtree(tmp_dir)


def cmd_zip_rollback(root, backup_dir):
    meta_path = _win_path(backup_dir / 'meta.json')
    if not meta_path.is_file():
        print(f'Khong tim thay meta rollback: {meta_path}', file=sys.stderr)
        return 1

    meta = json.loads(meta_path.read_text(encoding='utf-8'))
    backup_files = backup_dir / 'files'

    if backup_files.is_dir():
        for bak_p in backup_files.rglob('*'):
            if bak_p.is_dir():
                continue
            rel = bak_p.relative_to(backup_files).as_posix()
            if is_protected(rel):
                continue
            dst_p = _win_path(root / rel)
            dst_p.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(str(_win_path(bak_p)), str(dst_p))

    for rel in meta.get('added', []):
        if is_protected(rel):
            continue
        target = _win_path(root / rel)
        if target.is_file() or target.is_symlink():
            try:
                target.unlink()
            except Exception:
                pass
        parent = (root / rel).parent
        while parent != root and parent.exists():
            try:
                if any(parent.iterdir()):
                    break
                parent.rmdir()
                parent = parent.parent
            except Exception:
                break

    print('ZIP_ROLLBACK=OK')
    return 0


def main():
    ap = argparse.ArgumentParser(description='Tro giup cap nhat NAMANH.OS')
    sub = ap.add_subparsers(dest='cmd', required=True)

    p_att = sub.add_parser('attach-git')
    p_att.add_argument('root')

    p_chk = sub.add_parser('zip-check')
    p_chk.add_argument('root')

    p_app = sub.add_parser('zip-apply')
    p_app.add_argument('root')
    p_app.add_argument('backup_dir')

    p_rb = sub.add_parser('zip-rollback')
    p_rb.add_argument('root')
    p_rb.add_argument('backup_dir')

    args = ap.parse_args()
    root = pathlib.Path(args.root).resolve()

    if args.cmd == 'attach-git':
        return cmd_attach_git(root)
    if args.cmd == 'zip-check':
        return cmd_zip_check(root)
    if args.cmd == 'zip-apply':
        return cmd_zip_apply(root, pathlib.Path(args.backup_dir).resolve())
    if args.cmd == 'zip-rollback':
        return cmd_zip_rollback(root, pathlib.Path(args.backup_dir).resolve())
    return 1


if __name__ == '__main__':
    sys.exit(main())
