#!/bin/bash
# ============================================================
# NAMANH.OS.app (the one inside NAMANH.OS-Mac.zip, or a .dmg built on a Mac) - what a double-click runs.
#
# First run (no NAMANH.OS in ~/namanh yet): opens Terminal on bootstrap.sh, which checks the Mac,
# installs what is missing and starts NAMANH.OS. Terminal on purpose: the first install takes
# minutes and may ask for the Mac password once, so the person must SEE what happens.
# Every run after that: bin/javis-start.sh, which only opens the window when NAMANH.OS is already
# up and starts it first when it is not. It never restarts a running server.
#
# Unlike the in-repo "NAMANH.OS.app" (which must stay inside the repo folder), this bundle can
# live in /Applications: it finds NAMANH.OS through JAVIS_HOME, default ~/namanh.
# ============================================================
JAVIS_HOME="${JAVIS_HOME:-$HOME/namanh}"
RES="$(cd "$(dirname "$0")/../Resources" && pwd)"

if [ -d "${JAVIS_HOME}/.git" ] && [ -x "${JAVIS_HOME}/.venv/bin/python" ] && [ -x "${JAVIS_HOME}/bin/javis-start.sh" ]; then
  exec "${JAVIS_HOME}/bin/javis-start.sh"
fi

# macOS asks once whether "NAMANH.OS" may control Terminal. If the person clicks Don't Allow
# (or the prompt never shows), osascript fails and nothing would happen at all: fall back to
# putting the command on the clipboard, opening Terminal, and saying "paste it".
# Not `open -a Terminal bootstrap.sh`: a script copied off the downloaded .dmg carries the
# quarantine flag, and Gatekeeper blocks it when it is opened through LaunchServices.
if ! osascript - "${RES}/bootstrap.sh" "${JAVIS_HOME}" <<'AS' >/dev/null 2>&1
on run argv
  tell application "Terminal"
    activate
    do script "JAVIS_HOME=" & quoted form of (item 2 of argv) & " bash " & quoted form of (item 1 of argv)
  end tell
end run
AS
then
  # %q escapes spaces and quotes in a form both bash and zsh (the Terminal default) accept.
  printf 'JAVIS_HOME=%q bash %q\n' "${JAVIS_HOME}" "${RES}/bootstrap.sh" | pbcopy
  open -a Terminal
  osascript -e 'display alert "NAMANH.OS" message "Terminal is open. Paste (Cmd+V) and press Enter to install NAMANH.OS.\n\nTerminal da mo. Dan (Cmd+V) roi bam Enter de cai NAMANH.OS."' >/dev/null 2>&1 || true
fi
