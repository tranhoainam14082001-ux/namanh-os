#!/usr/bin/env bash
# NAMANH.OS - bat tu cap nhat 1 lan cho may macOS/Linux da cai tu ban ZIP cu.
# Chay: bash <(curl -fsSL https://raw.githubusercontent.com/tranhoainam14082001-ux/namanh-os/main/namanh/bat-tu-cap-nhat.sh)
# Du lieu (brain, tai khoan, cai dat, ket noi) duoc giu nguyen hoan toan.

fetch_file() {
  local url="$1"
  local dst="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --max-time 30 "$url" -o "$dst"
    return $?
  fi
  if command -v wget >/dev/null 2>&1; then
    wget -qO "$dst" "$url"
    return $?
  fi
  echo "Thieu curl va wget de tai $url" >&2
  return 1
}

main() {
  local raw_base="https://raw.githubusercontent.com/tranhoainam14082001-ux/namanh-os/main/namanh"
  local dir="" c=""
  for c in "$PWD" "$HOME/namanh" "$HOME/Documents/namanh"; do
    if [ -f "$c/server/main.py" ]; then
      dir="$c"
      break
    fi
  done

  while [ -z "$dir" ]; do
    printf 'Nhap duong dan thu muc cai NAMANH.OS (vi du %s/namanh): ' "$HOME"
    read -r inp || return 1
    [ -z "$inp" ] && { echo "Da huy."; return 1; }
    if [ -f "$inp/server/main.py" ]; then
      dir="$inp"
    else
      echo "Khong thay server/main.py trong: $inp"
    fi
  done

  echo "Thu muc NAMANH.OS: $dir"
  mkdir -p "$dir/namanh" || return 1

  local f
  for f in ho_tro_cap_nhat.py tu-cap-nhat.sh cai-tu-cap-nhat.sh; do
    if ! fetch_file "$raw_base/$f" "$dir/namanh/$f"; then
      echo "Khong tai duoc $f" >&2
      return 1
    fi
  done
  chmod +x "$dir/namanh/ho_tro_cap_nhat.py" "$dir/namanh/tu-cap-nhat.sh" "$dir/namanh/cai-tu-cap-nhat.sh" 2>/dev/null || true

  echo "Dang bat lich tu cap nhat moi dem luc 3:30..."
  bash "$dir/namanh/cai-tu-cap-nhat.sh"

  echo "Dang gan .git va kiem tra cap nhat ngay (du lieu khach duoc giu nguyen)..."
  bash "$dir/namanh/tu-cap-nhat.sh"
  local rc=$?
  if [ "$rc" -eq 0 ]; then
    echo "Hoan tat! Tu nay NAMANH.OS se tu dong cap nhat an toan moi dem."
  else
    echo "Qua trinh kiem tra cap nhat gap su co nho (xem $dir/namanh/tu-cap-nhat.log)."
  fi
  return "$rc"
}

main "$@"
exit $?
