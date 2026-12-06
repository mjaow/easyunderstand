#!/bin/bash
# Install or update the EasyUnderstand Alfred workflow (macOS, Alfred Powerpack).
#
#   npm run setup:alfred        or        bash scripts/install-alfred.sh
#
# Writes the workflow from resources/alfred/info.plist into Alfred's preferences,
# pointing it at this copy of EasyUnderstand. Run it again after moving the app.
# Alfred picks the workflow up on its own; nothing needs restarting.

set -euo pipefail

die() { printf '%s\n' "$1" >&2; exit 1; }

[ "$(uname -s)" = Darwin ] || die 'The Alfred workflow is for macOS. On Windows, use the hotkeys.'

APP="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TEMPLATE="$APP/resources/alfred/info.plist"
[ -f "$TEMPLATE" ] || die "Missing $TEMPLATE."

# Alfred records where its preferences live, which differs when they are synced.
ALFRED_SUPPORT="$HOME/Library/Application Support/Alfred"
PREFS=''
if [ -f "$ALFRED_SUPPORT/prefs.json" ]; then
  PREFS="$(plutil -extract current raw -o - "$ALFRED_SUPPORT/prefs.json" 2>/dev/null || true)"
fi
[ -n "$PREFS" ] || PREFS="$ALFRED_SUPPORT/Alfred.alfredpreferences"
[ -d "$PREFS" ] || die 'Alfred preferences not found. Install Alfred and open it once, then run this again.'

# Escape the path for XML, then for sed's replacement text.
xml_path="$(printf '%s' "$APP" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g')"
sed_path="$(printf '%s' "$xml_path" | sed -e 's/[\\|&]/\\&/g')"

DEST="$PREFS/workflows/user.workflow.EASYUNDERSTAND-TSL"
mkdir -p "$DEST"
sed "s|__EASYUNDERSTAND_DIR__|$sed_path|g" "$TEMPLATE" > "$DEST/info.plist.tmp"
plutil -lint -s "$DEST/info.plist.tmp" || die 'The generated workflow is not a valid plist.'
mv -f "$DEST/info.plist.tmp" "$DEST/info.plist"

echo "Installed the EasyUnderstand workflow into Alfred ($DEST)."
echo 'Open Alfred and type: tsl <text>   (needs the Alfred Powerpack)'
