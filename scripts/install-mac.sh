#!/bin/sh
set -eu
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"
cd "$(dirname "$0")/.."

lock_dir="/tmp/aven-studio-install.lock"
if ! mkdir "$lock_dir" 2>/dev/null; then
  old_pid="$(cat "$lock_dir/pid" 2>/dev/null || true)"
  if [ -n "$old_pid" ] && kill -0 "$old_pid" 2>/dev/null; then
    echo "Installation déjà en cours (PID $old_pid)."
    exit 0
  fi
  rm -rf "$lock_dir"
  mkdir "$lock_dir"
fi
echo "$$" > "$lock_dir/pid"

staged_app="/Applications/.Aven Studio installation $$.app"
prev_app="/Applications/.Aven Studio prev $$.app"
target_app="/Applications/Aven Studio.app"

cleanup() {
  rm -rf "$staged_app" "$prev_app" "$lock_dir"
}
trap cleanup EXIT HUP INT TERM

npm run package:mac

source_app="$(pwd)/release/mac-arm64/Aven Studio.app"
ditto "$source_app" "$staged_app"

was_open=0
if pgrep -f '^/Applications/Aven Studio.app/Contents/MacOS/Aven Studio' >/dev/null 2>&1; then
  was_open=1
  osascript -e 'tell application "Aven Studio" to quit' >/dev/null 2>&1 || true
  i=0
  while pgrep -f '^/Applications/Aven Studio.app/Contents/MacOS/Aven Studio' >/dev/null 2>&1 && [ "$i" -lt 25 ]; do
    sleep 0.2
    i=$((i + 1))
  done
  if pgrep -f '^/Applications/Aven Studio.app/Contents/MacOS/Aven Studio' >/dev/null 2>&1; then
    pkill -TERM -f '^/Applications/Aven Studio.app/Contents/MacOS/Aven Studio' >/dev/null 2>&1 || true
    sleep 0.5
  fi
fi

if [ -e "$target_app" ]; then
  mv "$target_app" "$prev_app"
fi

if ! mv "$staged_app" "$target_app"; then
  if [ -e "$prev_app" ]; then mv "$prev_app" "$target_app"; fi
  exit 1
fi

rm -rf "$prev_app"
# Nettoyage des anciennes copies de sauvegarde dans /Applications pour garder Finder propre
rm -rf /Applications/Aven\ Studio\ -\ sauvegarde\ *.app 2>/dev/null || true
touch "$target_app"

if [ "$was_open" -eq 1 ]; then
  open -g -a "$target_app" || open -a "$target_app" || true
fi

echo "Application mise à jour automatiquement : $target_app"
