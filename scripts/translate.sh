#!/bin/bash
# Explain text with the running EasyUnderstand, starting it if needed.
#
#   scripts/translate.sh "Some sentence to understand"
#   echo "Some sentence" | scripts/translate.sh
#
# Made for a macOS Shortcut that Spotlight can run (see README, "Translate from
# Spotlight"). The text is handed to the running app, which shows the usual popup.

set -euo pipefail

APP="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ELECTRON="$APP/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"

if [ "$#" -gt 0 ]; then
  TEXT="$*"
elif [ ! -t 0 ]; then
  TEXT="$(cat)"
else
  TEXT=''
fi

[ -n "${TEXT//[[:space:]]/}" ] || { echo 'Nothing to translate.' >&2; exit 1; }
[ -x "$ELECTRON" ] || { echo "Electron is missing at $ELECTRON. Run npm install." >&2; exit 1; }
[ -f "$APP/out/main/index.js" ] || { echo 'EasyUnderstand is not built. Run npx electron-vite build.' >&2; exit 1; }

# Fast path: the running app's private socket, without starting another process.
SOCK="$HOME/Library/Application Support/easytranslate/control.sock"
if [ -S "$SOCK" ] && curl -sS --fail --max-time 2 --unix-socket "$SOCK" -G \
    --data-urlencode "q=$TEXT" http://localhost/translate >/dev/null 2>&1; then
  exit 0
fi

# A running instance receives the text and this process exits at once. If none is
# running, this starts the app in the background, which then shows the popup.
nohup "$ELECTRON" "$APP" "--translate=$TEXT" >/dev/null 2>&1 &
