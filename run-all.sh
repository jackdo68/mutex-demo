#!/usr/bin/env bash
# Run all three mutex demos with one command.
set -euo pipefail

cd "$(dirname "$0")"

echo "=== PYTHON (threading.Lock) ==="
python3 python/demo.py

echo
echo "=== GO (sync.Mutex) ==="
( cd go && go run . )

echo
echo "=== NODE (custom async Mutex, TypeScript) ==="
node node/demo.ts
