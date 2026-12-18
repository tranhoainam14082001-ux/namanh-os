#!/usr/bin/env bash
# NAMANH.OS - tu cap nhat tu kho GitHub cua NAMANH.OS (Linux/macOS). Moi dem luc 3:30:
#   Linux: cron.  macOS: LaunchAgent com.namanh.os.tu-cap-nhat (xem cai-tu-cap-nhat.sh).
# Du lieu (brain, tai khoan, cai dat, ket noi) nam ngoai git nen KHONG bi xoa.
#
# Toan bo nam trong ham: bash doc HET file truoc khi goi main "$@". File nay tu ghi de chinh no o buoc
# git reset / zip-apply; neu chay tung dong nhu truoc, bash se doc tiep file MOI tu giua chung.

say() {
  local msg="$1"
  echo "$msg"
  if [ -f "$LOG" ]; then
    local sz
    sz="$(wc -c < "$LOG" 2>/dev/null || echo 0)"
    if [ "${sz:-0}" -gt 524288 ]; then
      local tmp="${LOG}.tmp"
      tail -n 200 "$LOG" > "$tmp" 2>/dev/null && mv -f "$tmp" "$LOG" || true
    fi
  fi
  printf '%s %s\n' "$(date '+%F %H:%M')" "$msg" >> "$LOG"
}

get_python() {
  if [ -x .venv/bin/python ]; then
    printf '.venv/bin/python'
    return
  fi
  if command -v python3 >/dev/null 2>&1; then
    command -v python3
    return
  fi
  if command -v python >/dev/null 2>&1; then
    command -v python
    return
  fi
  printf ''
}

get_port() {
  if [ -n "${JAVIS_PORT:-}" ] && printf '%s' "$JAVIS_PORT" | grep -qE '^[0-9]+$'; then
    printf '%s' "$JAVIS_PORT"
    return
  fi
  if [ -f .env ]; then
    local p
    p="$(grep -E '^[[:space:]]*JAVIS_PORT[[:space:]]*=' .env | tail -n 1 | sed -E 's/^[^=]*=[[:space:]]*["'\'']?([0-9]+).*/\1/' | tr -d '\r')"
    if [ -n "$p" ] && printf '%s' "$p" | grep -qE '^[0-9]+$'; then
      printf '%s' "$p"
      return
    fi
  fi
  printf '7777'
}

wait_health() {
  local port="$1"
  local timeout_sec="$2"
  local deadline=$(( $(date +%s) + timeout_sec ))
  while true; do
    if curl -sf -m 4 -o /dev/null "http://127.0.0.1:${port}/health" 2>/dev/null; then
      return 0
    fi
    if [ "$(date +%s)" -ge "$deadline" ]; then
      return 1
    fi
    sleep 3
  done
}

restart_server() {
  local mac="$1"
  local port="$2"
  local label="${JAVIS_LAUNCHD_LABEL:-com.javis.os}"
  if [ "$mac" = 1 ] && launchctl list "$label" >/dev/null 2>&1; then
    # Mac: server chay bang LaunchAgent KeepAlive -> doi ca bang kickstart -k, giong nut Update trong app.
    launchctl kickstart -k "gui/$(id -u)/$label"
  elif command -v systemctl >/dev/null 2>&1 && systemctl list-units --type=service 2>/dev/null | grep -q javis; then
    sudo systemctl restart javis
  else
    if [ -f bin/javis-stop.sh ]; then
      JAVIS_PORT="$port" bash bin/javis-stop.sh >/dev/null 2>&1 || true
    else
      pkill -f "uvicorn main:app" 2>/dev/null || true
    fi
    sleep 2
    if [ -x .venv/bin/python ]; then
      ( cd server && JAVIS_STATE_DIR="$(pwd)" JAVIS_PORT="$port" nohup ../.venv/bin/python -m uvicorn main:app --host 127.0.0.1 --port "$port" > javis.log 2>&1 & )
    elif [ -f install.sh ]; then
      ./install.sh >/dev/null 2>&1 || true
    fi
  fi
}

save_last_javis_log() {
  if [ -f server/javis.log ]; then
    say "javis.log cuoi:"
    tail -n 10 server/javis.log | while IFS= read -r line; do say "  $line"; done
  fi
}

main() {
  cd "$(dirname "$0")/.." || exit 1
  LOG="namanh/tu-cap-nhat.log"
  LOCK="namanh/tu-cap-nhat.lock"
  local wait_sec="${NAMANH_HEALTH_WAIT_SEC:-90}"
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

  if [ -f "namanh/.khong-tu-cap-nhat" ]; then
    say "Bo qua tu cap nhat (co file namanh/.khong-tu-cap-nhat)."
    exit 0
  fi

  if [ -f "$LOCK" ]; then
    local lock_ts now_ts
    lock_ts="$(cat "$LOCK" 2>/dev/null || echo 0)"
    now_ts="$(date +%s)"
    if printf '%s' "$lock_ts" | grep -qE '^[0-9]+$' && [ $((now_ts - lock_ts)) -lt 1800 ]; then
      say "Dang co luot tu cap nhat khac chay, bo qua luot nay."
      exit 0
    fi
  fi

  date +%s > "$LOCK" 2>/dev/null || true
  trap 'rm -f "$LOCK"' EXIT

  local PY HELPER USE_ZIP_FLOW
  PY="$(get_python)"
  HELPER="namanh/ho_tro_cap_nhat.py"
  USE_ZIP_FLOW=0

  if [ ! -d .git ] || [ "${NAMANH_GIT_BIN:-}" = "none" ]; then
    if [ ! -f "$HELPER" ] || [ -z "$PY" ]; then
      say "Thieu ho_tro_cap_nhat.py hoac Python de cap nhat ban khong co .git."
      exit 1
    fi
    if [ "${NAMANH_GIT_BIN:-}" != "none" ] && [ ! -d .git ]; then
      say "Thu muc chua co .git, dang thu gan .git de tu cap nhat..."
    fi
    local att_out att_rc
    att_out="$("$PY" "$HELPER" attach-git "$PWD" 2>&1)"
    att_rc=$?
    if [ "$att_rc" -eq 0 ]; then
      say "Da gan .git thanh cong (du lieu khach duoc giu nguyen)."
    elif [ "$att_rc" -eq 2 ]; then
      USE_ZIP_FLOW=1
    else
      say "Chua gan duoc .git: $att_out"
      exit 1
    fi
  fi

  if [ "$USE_ZIP_FLOW" = 1 ]; then
    local chk_out chk_rc
    chk_out="$("$PY" "$HELPER" zip-check "$PWD" 2>&1)"
    chk_rc=$?
    if [ "$chk_rc" -eq 10 ]; then
      say "Dang la ban moi nhat ($(tr -d '\r\n' < VERSION 2>/dev/null))."
      exit 0
    fi
    if [ "$chk_rc" -ne 0 ]; then
      say "Khong kiem tra duoc phien ban online: $chk_out"
      exit 1
    fi

    local OLD PORT BACKUP_DIR apply_out apply_rc REQ_CHANGED NEW_VER ZIP_FAIL
    OLD="$(tr -d '\r\n' < VERSION 2>/dev/null || echo 'chua-ro')"
    PORT="$(get_port)"
    BACKUP_DIR="$(mktemp -d)"

    say "May khong co Git. Dang cap nhat qua goi ZIP tu $OLD (cong $PORT)..."
    apply_out="$("$PY" "$HELPER" zip-apply "$PWD" "$BACKUP_DIR" 2>&1)"
    apply_rc=$?
    REQ_CHANGED=0
    NEW_VER="moi"
    printf '%s\n' "$apply_out" | grep -q '^REQ_CHANGED=1$' && REQ_CHANGED=1
    NEW_VER="$(printf '%s\n' "$apply_out" | sed -n 's/^NEW_VER=//p' | tail -n 1 | tr -d '\r')"
    [ -z "$NEW_VER" ] && NEW_VER="moi"
    ZIP_FAIL=""

    if [ "$apply_rc" -ne 0 ]; then
      ZIP_FAIL="zip-apply that bai (rc=$apply_rc): $apply_out"
    else
      if [ "$REQ_CHANGED" = 1 ] && [ -x .venv/bin/python ]; then
        .venv/bin/python -m pip install --quiet --prefer-binary -r requirements.txt || say "Canh bao: pip install gap loi, van thu khoi dong server."
      fi
      restart_server "$mac" "$PORT"
      sleep 3
      if wait_health "$PORT" "$wait_sec"; then
        rm -rf "$BACKUP_DIR"
        say "Da cap nhat (khong can git) thanh cong: $OLD -> $NEW_VER (cong $PORT)."
        exit 0
      fi
      ZIP_FAIL="Server khong phan hoi /health tren cong $PORT trong ${wait_sec} giay"
    fi

    save_last_javis_log
    say "Cap nhat (khong can git) that bai ($ZIP_FAIL). Dang tu dong lui ve ban cu $OLD..."
    if [ -f "$BACKUP_DIR/meta.json" ]; then
      "$PY" "$HELPER" zip-rollback "$PWD" "$BACKUP_DIR" >/dev/null 2>&1 || true
    fi
    if [ "$REQ_CHANGED" = 1 ] && [ -x .venv/bin/python ]; then
      .venv/bin/python -m pip install --quiet --prefer-binary -r requirements.txt || true
    fi
    restart_server "$mac" "$PORT"
    sleep 3
    if wait_health "$PORT" "$wait_sec"; then
      say "Da tu dong lui ve ban cu $OLD thanh cong (cong $PORT)."
    else
      say "CANH BAO: Da lui ma ve $OLD nhung /health tren cong $PORT chua len."
    fi
    rm -rf "$BACKUP_DIR"
    exit 1
  fi

  git config core.longpaths true >/dev/null 2>&1 || true
  git fetch origin main || { say "Khong ket noi duoc GitHub."; exit 1; }

  local OLD_SHA NEW_SHA OLD NEW_VER PORT REQ_CHANGED RESET_RC FAIL_REASON
  OLD_SHA="$(git rev-parse HEAD 2>/dev/null)"
  NEW_SHA="$(git rev-parse origin/main 2>/dev/null)"
  if [ -z "$OLD_SHA" ] || [ -z "$NEW_SHA" ]; then
    say "Khong doc duoc ma commit git (HEAD/origin/main)."
    exit 1
  fi

  OLD="$(tr -d '\r\n' < VERSION 2>/dev/null || printf '%s' "${OLD_SHA:0:7}")"
  if [ "$OLD_SHA" = "$NEW_SHA" ]; then
    say "Dang la ban moi nhat ($OLD)."
    exit 0
  fi

  PORT="$(get_port)"
  REQ_CHANGED=0
  git diff --quiet "$OLD_SHA" "$NEW_SHA" -- requirements.txt >/dev/null 2>&1 || REQ_CHANGED=1

  say "Co ban moi (${NEW_SHA:0:7}). Dang cap nhat tu $OLD (cong $PORT)..."
  git reset --hard "$NEW_SHA"
  RESET_RC=$?
  FAIL_REASON=""

  if [ "$RESET_RC" -ne 0 ]; then
    FAIL_REASON="git reset --hard that bai (rc=$RESET_RC)"
  else
    if [ "$REQ_CHANGED" = 1 ] && [ -x .venv/bin/python ]; then
      .venv/bin/python -m pip install --quiet --prefer-binary -r requirements.txt || say "Canh bao: pip install gap loi, van thu khoi dong server."
    fi
    NEW_VER="$(tr -d '\r\n' < VERSION 2>/dev/null || printf '%s' "${NEW_SHA:0:7}")"
    restart_server "$mac" "$PORT"
    sleep 3
    if wait_health "$PORT" "$wait_sec"; then
      say "Da cap nhat thanh cong: $OLD -> $NEW_VER (cong $PORT)."
      exit 0
    fi
    FAIL_REASON="Server khong phan hoi /health tren cong $PORT trong ${wait_sec} giay"
  fi

  # Auto-rollback khi cap nhat that bai
  save_last_javis_log
  say "Cap nhat that bai ($FAIL_REASON). Dang tu dong lui ve ban cu $OLD (${OLD_SHA:0:7})..."
  git reset --hard "$OLD_SHA"
  if [ "$REQ_CHANGED" = 1 ] && [ -x .venv/bin/python ]; then
    .venv/bin/python -m pip install --quiet --prefer-binary -r requirements.txt || true
  fi
  restart_server "$mac" "$PORT"
  sleep 3
  if wait_health "$PORT" "$wait_sec"; then
    say "Da tu dong lui ve ban cu $OLD thanh cong (cong $PORT)."
  else
    say "CANH BAO: Da lui ma ve $OLD nhung /health tren cong $PORT chua len."
  fi
  exit 1
}

main "$@"
exit $?
