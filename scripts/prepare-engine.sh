#!/bin/sh
set -eu
if [ -x vendor/llama/llama-server ]; then exit 0; fi
work_dir=$(mktemp -d)
trap 'rm -r "$work_dir"' EXIT
curl -fL --retry 2 -o "$work_dir/llama.tar.gz" https://github.com/ggml-org/llama.cpp/releases/download/b12774/llama-b12774-bin-macos-arm64.tar.gz
printf '%s  %s\n' 70311c4751ed3221e63f47769327dd088d7400f76dcfb81c66ec843db165814d "$work_dir/llama.tar.gz" | shasum -a 256 -c -
tar -xzf "$work_dir/llama.tar.gz" -C "$work_dir"
mkdir -p vendor/llama
for file in llama-server LICENSE libllama-server-impl.dylib libllama-common.1.dylib libmtmd.1.dylib libllama.1.dylib libggml.1.dylib libggml-cpu.1.dylib libggml-blas.1.dylib libggml-metal.1.dylib libggml-rpc.1.dylib libggml-base.1.dylib; do cp -L "$work_dir/llama-b12774/$file" "vendor/llama/$file"; done
