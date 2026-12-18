#!/usr/bin/env bash
# NAMANH.OS - bat tu cap nhat moi dem luc 3:30. install.sh tu goi file nay; tu-cap-nhat.sh cung goi lai tren Mac
# de chuyen may cai ban cu (cron) sang LaunchAgent.
#   Linux: cron.
#   macOS: LaunchAgent. cron tren Mac BO QUA lan chay neu luc 3:30 may dang ngu (MacBook gap nap); launchd thi
#          chay bu ngay khi may thuc day.
DIR="$(cd "$(dirname "$0")/.." && pwd)"

if [ "$(uname -s)" = "Darwin" ]; then
  LABEL="com.namanh.os.tu-cap-nhat"
  AGENTS="$HOME/Library/LaunchAgents"
  PLIST="$AGENTS/$LABEL.plist"
  # Duong dan nam trong XML: thoat & < > (thu muc ten la, vd "R&D").
  xml() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }
  XDIR="$(xml "$DIR")"
  mkdir -p "$AGENTS"
  cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key><string>$LABEL</string>
    <key>ProgramArguments</key>
    <array>
        <string>/bin/bash</string>
        <string>$XDIR/namanh/tu-cap-nhat.sh</string>
    </array>
    <key>WorkingDirectory</key><string>$XDIR</string>
    <key>StartCalendarInterval</key>
    <dict>
        <key>Hour</key><integer>3</integer>
        <key>Minute</key><integer>30</integer>
    </dict>
    <key>EnvironmentVariables</key>
    <dict>
        <key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    </dict>
    <key>StandardOutPath</key><string>$XDIR/namanh/tu-cap-nhat-launchd.log</string>
    <key>StandardErrorPath</key><string>$XDIR/namanh/tu-cap-nhat-launchd.log</string>
</dict>
</plist>
EOF
  launchctl unload "$PLIST" 2>/dev/null || true
  if launchctl load "$PLIST"; then
    # Bo dong cron cua ban cu, neu co: khong thi moi dem chay hai lan.
    if crontab -l 2>/dev/null | grep -q "namanh tu-cap-nhat"; then
      crontab -l 2>/dev/null | grep -v "namanh tu-cap-nhat" | crontab - 2>/dev/null || true
    fi
    echo "NAMANH.OS: da bat tu cap nhat moi dem luc 3:30 (LaunchAgent, may ngu thi cap nhat bu khi thuc day)."
    case "$DIR" in
      "$HOME/Documents"*|"$HOME/Desktop"*|"$HOME/Downloads"*)
        echo "NAMANH.OS: [!] Thu muc cai nam trong Documents/Desktop/Downloads: macOS co the chan tu cap nhat chay nen."
        echo "           Nen cai vao thu muc nha (vd ~/namanh), hoac bam Update trong app de cap nhat." ;;
    esac
  else
    echo "NAMANH.OS: chua bat duoc tu cap nhat. Chay tay: bash namanh/tu-cap-nhat.sh, hoac bam Update trong app."
  fi
  exit 0
fi

( crontab -l 2>/dev/null | grep -v "namanh tu-cap-nhat"; echo "30 3 * * * bash $DIR/namanh/tu-cap-nhat.sh >/dev/null 2>&1 # namanh tu-cap-nhat" ) | crontab - \
  && echo "NAMANH.OS: da bat tu cap nhat moi dem luc 3:30." || echo "NAMANH.OS: chua bat duoc cron, chay tay: bash namanh/tu-cap-nhat.sh"
