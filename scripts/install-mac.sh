#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if pgrep -f '^/Applications/Aven Studio.app/Contents/MacOS/Aven Studio' >/dev/null; then
  echo 'Fermez Aven Studio avant de remplacer l’application afin de préserver la session.' >&2
  exit 1
fi
npm run package:mac
source_app="$(pwd)/release/mac-arm64/Aven Studio.app"
staged_app="/Applications/.Aven Studio installation $$.app"
target_app='/Applications/Aven Studio.app'
backup_app="/Applications/Aven Studio - sauvegarde $(date '+%Y%m%d-%H%M%S')-$$.app"
trap 'if [ -d "$staged_app" ]; then rm -rf "$staged_app"; fi' EXIT HUP INT TERM
ditto "$source_app" "$staged_app"
if pgrep -f '^/Applications/Aven Studio.app/Contents/MacOS/Aven Studio' >/dev/null; then
  echo 'Aven a été ouvert pendant la construction ; installation annulée.' >&2
  exit 1
fi
if [ -e "$target_app" ]; then mv "$target_app" "$backup_app"; fi
if ! mv "$staged_app" "$target_app"; then
  if [ -e "$backup_app" ]; then mv "$backup_app" "$target_app"; fi
  exit 1
fi
echo "Application installée : $target_app"
