#!/usr/bin/env bash
# NAMANH.OS - bieu tuong tren macOS, giong ban Windows (namanh\tao-loi-tat.ps1):
#   - app "NAMANH.OS" trong ~/Applications: hien trong Launchpad, Spotlight (Cmd+Space), keo vao Dock duoc
#   - loi tat "NAMANH.OS" tren Desktop
# Bam vao: server dang chay thi chi mo cua so; chua chay thi bat len (LaunchAgent neu co) roi mo.
# install.sh tu goi file nay; tu-cap-nhat.sh goi mot lan cho may cai ban cu. Linux: khong lam gi.
[ "$(uname -s)" = "Darwin" ] || exit 0
if [ "$(id -u)" = 0 ]; then echo "NAMANH.OS: dang chay bang root, bo qua bieu tuong (chay lai bang tai khoan thuong)."; exit 0; fi

DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP="$HOME/Applications/NAMANH.OS.app"
ICNS="$DIR/namanh/namanh.icns"

mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources" || { echo "NAMANH.OS: khong tao duoc $APP"; exit 1; }
[ -f "$ICNS" ] && cp -f "$ICNS" "$APP/Contents/Resources/namanh.icns"

cat > "$APP/Contents/Info.plist" <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleName</key><string>NAMANH.OS</string>
    <key>CFBundleDisplayName</key><string>NAMANH.OS</string>
    <key>CFBundleIdentifier</key><string>com.namanh.os.launcher</string>
    <key>CFBundleVersion</key><string>1.0</string>
    <key>CFBundleShortVersionString</key><string>1.0</string>
    <key>CFBundlePackageType</key><string>APPL</string>
    <key>CFBundleExecutable</key><string>namanh</string>
    <key>CFBundleIconFile</key><string>namanh</string>
    <key>LSMinimumSystemVersion</key><string>11.0</string>
    <key>LSUIElement</key><true/>
    <key>NSHighResolutionCapable</key><true/>
</dict>
</plist>
EOF

# Duong dan thu muc cai duoc ghi cung vao app (%q: an toan voi dau cach, dau nhay...).
{
  echo '#!/bin/bash'
  echo '# NAMANH.OS launcher - do namanh/tao-loi-tat.sh tao ra. Cai lai thu muc khac thi chay lai file do.'
  printf 'APP_DIR=%q\n' "$DIR"
  cat <<'EOF'
PORT="${JAVIS_PORT:-7777}"
URL="http://127.0.0.1:${PORT}"
LABEL="${JAVIS_LAUNCHD_LABEL:-com.javis.os}"
if [ ! -f "${APP_DIR}/bin/javis-start.sh" ]; then
  osascript -e 'display alert "NAMANH.OS" message "Khong tim thay thu muc cai NAMANH.OS. Hay cai lai theo huong dan tren GitHub."' 2>/dev/null
  exit 1
fi
# Server chay bang LaunchAgent (KeepAlive) ma dang tat: bat lai qua launchd va cho no len, de javis-start.sh
# khong bat them mot ban thu hai gianh cong.
if ! curl -sf -m 2 -o /dev/null "${URL}/" && launchctl list "${LABEL}" >/dev/null 2>&1; then
  launchctl kickstart "gui/$(id -u)/${LABEL}" 2>/dev/null
  for _ in $(seq 1 30); do curl -sf -m 2 -o /dev/null "${URL}/" && break; sleep 1; done
fi
exec /bin/bash "${APP_DIR}/bin/javis-start.sh"
EOF
} > "$APP/Contents/MacOS/namanh"
chmod +x "$APP/Contents/MacOS/namanh"

# Bao Finder/Launchpad co app moi (va lam moi bieu tuong).
touch "$APP"
LSREG=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
[ -x "$LSREG" ] && "$LSREG" -f "$APP" >/dev/null 2>&1

# Loi tat tren Desktop (macOS co the hoi quyen truy cap Desktop; tu chuyen nen thi co the bi chan - khong sao).
[ -d "$HOME/Desktop" ] && ln -sfn "$APP" "$HOME/Desktop/NAMANH.OS" 2>/dev/null

echo "NAMANH.OS: da tao app NAMANH.OS (Launchpad, Spotlight, Desktop). Keo vao Dock de ghim."
# Dau "da tao": tu-cap-nhat.sh thay file nay thi khong tao lai (nguoi dung xoa bieu tuong la xoa luon).
echo "$(date '+%F %H:%M') da tao bieu tuong NAMANH.OS" >> "$DIR/namanh/tao-loi-tat.log"
