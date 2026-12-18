#!/usr/bin/env bash
# NAMANH.OS - bat tu cap nhat moi dem luc 3:30 (cron). install.sh tu goi file nay.
DIR="$(cd "$(dirname "$0")/.." && pwd)"
( crontab -l 2>/dev/null | grep -v "namanh tu-cap-nhat"; echo "30 3 * * * bash $DIR/namanh/tu-cap-nhat.sh >/dev/null 2>&1 # namanh tu-cap-nhat" ) | crontab - \
  && echo "NAMANH.OS: da bat tu cap nhat moi dem luc 3:30." || echo "NAMANH.OS: chua bat duoc cron, chay tay: bash namanh/tu-cap-nhat.sh"
