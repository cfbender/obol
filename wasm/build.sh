#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p dist
blood check --all-errors
blood lint
blood test --release
blood build --release --target wasm32-unknown-unknown --emit cdylib -o dist/obol.wasm
cp index.html favicon.svg styles.css bridge.js host.js dist/
ls -lh dist/obol.wasm
