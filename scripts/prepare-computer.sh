#!/bin/sh
set -eu
if [ "$(uname -s)" != Darwin ]; then exit 0; fi
mkdir -p vendor/computer
if [ ! -x vendor/computer/aven-computer ] || [ native/ComputerUse.swift -nt vendor/computer/aven-computer ]; then
  xcrun swiftc -O native/ComputerUse.swift -o vendor/computer/aven-computer -framework AppKit -framework ApplicationServices -framework CoreGraphics
fi
