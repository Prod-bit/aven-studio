#!/bin/sh
set -eu
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"
cd "$(dirname "$0")/.."

npm run package:mac
source_app="$(pwd)/release/mac-arm64/Aven Studio.app"
target_app="/Applications/Aven Studio.app"
staged_app="/Applications/.Aven Studio installation $$.app"
backup_app="/Applications/Aven Studio - sauvegarde $(date +%Y%m%d-%H%M%S)-$$.app"
ditto "$source_app" "$staged_app"

was_open=0
if pgrep -f '^/Applications/Aven Studio.app/Contents/MacOS/Aven Studio' >/dev/null 2>&1; then
  was_open=1
  osascript -e 'tell application "Aven Studio" to quit' >/dev/null 2>&1 || true
  i=0
  while pgrep -f '^/Applications/Aven Studio.app/Contents/MacOS/Aven Studio' >/dev/null 2>&1 && [ "$i" -lt 50 ]; do
    sleep 0.2
    i=$((i + 1))
  done
  if pgrep -f '^/Applications/Aven Studio.app/Contents/MacOS/Aven Studio' >/dev/null 2>&1; then
    echo "Aven Studio est encore ouvert. Installation annulée ; aucun processus n’a été forcé à quitter." >&2
    exit 1
  fi
fi
if [ -e "$target_app" ]; then mv "$target_app" "$backup_app"; fi
if ! mv "$staged_app" "$target_app"; then
  if [ -e "$backup_app" ]; then mv "$backup_app" "$target_app"; fi
  exit 1
fi
touch "$target_app"
if [ "$was_open" -eq 1 ]; then open -g -a "$target_app" || open -a "$target_app" || true; fi
echo "Application mise à jour : $target_app"
[ ! -e "$backup_app" ] || echo "Version précédente conservée : $backup_app"
