#!/usr/bin/env bash
# NAMANH.OS - tu cap nhat tu kho GitHub cua NAMANH.OS (Linux/macOS). Moi dem luc 3:30:
#   Linux: cron.  macOS: LaunchAgent com.namanh.os.tu-cap-nhat (xem cai-tu-cap-nhat.sh).
# Du lieu (brain, tai khoan, cai dat, ket noi) nam ngoai git nen KHONG bi xoa.
#
# Toan bo nam trong main(): bash doc HET ham truoc khi chay. File nay tu ghi de chinh no o buoc git reset; neu chay
# tung dong nhu truoc, bash se doc tiep file MOI tu giua chung.

main() {
  cd "$(dirname "$0")/.." || exit 1
  LOG=namanh/tu-cap-nhat.log
  say() { echo "$1"; echo "$(date '+%F %H:%M') $1" >> "$LOG"; }
  local mac=0
  [ "$(uname -s)" = "Darwin" ] && mac=1

  # May Mac cai ban cu dung cron (bo lo khi may ngu): chuyen sang LaunchAgent mot lan.
  if [ "$mac" = 1 ] && [ ! -f "$HOME/Library/LaunchAgents/com.namanh.os.tu-cap-nhat.plist" ] && [ -f namanh/cai-tu-cap-nhat.sh ]; then
    say "$(bash namanh/cai-tu-cap-nhat.sh 2>&1 | head -n 1)"
  fi

  # May Mac chua co bieu tuong NAMANH.OS (cai tu ban cu): tao MOT lan. tao-loi-tat.sh ghi dau vao tao-loi-tat.log
  # (git bo qua *.log), nen nguoi dung da xoa bieu tuong thi khong bi tao lai.
  if [ "$mac" = 1 ] && [ ! -f namanh/tao-loi-tat.log ] && [ -f namanh/tao-loi-tat.sh ]; then
    say "$(bash namanh/tao-loi-tat.sh 2>&1 | tail -n 1)"
  fi

  git fetch origin main || { say "Khong ket noi duoc GitHub."; exit 1; }
  [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] && { say "Dang la ban moi nhat ($(cat VERSION))."; exit 0; }
  local OLD
  OLD="$(cat VERSION)"
  git reset --hard origin/main
  [ -x .venv/bin/python ] && .venv/bin/python -m pip install --quiet --prefer-binary -r requirements.txt

  # Khoi dong lai server.
  local label="${JAVIS_LAUNCHD_LABEL:-com.javis.os}"
  if [ "$mac" = 1 ] && launchctl list "$label" >/dev/null 2>&1; then
    # Mac: server chay bang LaunchAgent KeepAlive -> doi ca bang kickstart -k, giong nut Update trong app.
    # (Khong kill + chay lai install.sh: launchd tu bat lai server cu va hai ban gianh cong 7777.)
    launchctl kickstart -k "gui/$(id -u)/$label"
  elif systemctl list-units --type=service 2>/dev/null | grep -q javis; then
    sudo systemctl restart javis
  else
    pkill -f "uvicorn main:app" || true
    ./install.sh >/dev/null 2>&1 || true
  fi
  say "Da cap nhat: $OLD -> $(cat VERSION)"
}

main "$@"
exit $?
