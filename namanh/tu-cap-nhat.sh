#!/usr/bin/env bash
# NAMANH.OS - tu cap nhat tu kho GitHub cua NAMANH.OS (Linux/macOS). Cron chay moi dem luc 3:30.
# Du lieu (brain, tai khoan, cai dat, ket noi) nam ngoai git nen KHONG bi xoa.
cd "$(dirname "$0")/.." || exit 1
LOG=namanh/tu-cap-nhat.log
say() { echo "$1"; echo "$(date '+%F %H:%M') $1" >> "$LOG"; }
git fetch origin main || { say "Khong ket noi duoc GitHub."; exit 1; }
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] && { say "Dang la ban moi nhat ($(cat VERSION))."; exit 0; }
OLD="$(cat VERSION)"
git reset --hard origin/main
[ -x .venv/bin/python ] && .venv/bin/python -m pip install --quiet --prefer-binary -r requirements.txt
if systemctl list-units --type=service 2>/dev/null | grep -q javis; then sudo systemctl restart javis
else pkill -f "uvicorn main:app" || true; ./install.sh >/dev/null 2>&1 || true; fi
say "Da cap nhat: $OLD -> $(cat VERSION)"
