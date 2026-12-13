#!/bin/sh
set -eu
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"
cd "$(dirname "$0")/.."

npm run package:mac
source_app="$(pwd)/release/mac-arm64/Aven Studio.app"
target_app="/Applications/Aven Studio.app"
staged_app="/Applications/.Aven Studio installation $$.app"
previous_app="/Applications/.Aven Studio remplacement $$.app"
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
if [ -e "$target_app" ]; then mv "$target_app" "$previous_app"; fi
if ! mv "$staged_app" "$target_app"; then
  if [ -e "$previous_app" ]; then mv "$previous_app" "$target_app"; fi
  exit 1
fi
touch "$target_app"
touch "$target_app/Contents/Info.plist"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -f "$target_app" >/dev/null 2>&1 || true
if [ -e "$previous_app" ]; then
  python3 - "$previous_app" <<'PY'
import shutil, sys
shutil.rmtree(sys.argv[1])
PY
fi
user_cache_dir="$(getconf DARWIN_USER_CACHE_DIR 2>/dev/null || true)"
if [ -n "$user_cache_dir" ]; then
  rm -f "${user_cache_dir}com.apple.dock.iconcache" >/dev/null 2>&1 || true
  rm -rf "${user_cache_dir}com.apple.iconservices"* >/dev/null 2>&1 || true
fi
killall Dock >/dev/null 2>&1 || true
if [ "$was_open" -eq 1 ]; then open -g -a "$target_app" || open -a "$target_app" || true; fi
echo "Application mise à jour : $target_app"
