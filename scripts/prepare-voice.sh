#!/bin/sh
set -eu
if [ "$(uname -s)" != Darwin ]; then exit 0; fi
mkdir -p vendor/voice
if [ ! -x vendor/voice/aven-dictation ] || [ native/Dictation.swift -nt vendor/voice/aven-dictation ]; then
  xcrun swiftc -O native/Dictation.swift -o vendor/voice/aven-dictation -framework Speech -framework AVFoundation
fi
