#!/usr/bin/env bash
# Tarik seed mockoon.json dari VPS (read-only) ke data/mockoon.json lokal.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VPS="${VPS:-root@185.205.222.43}"
SSH_PORT="${SSH_PORT:-20129}"
REMOTE_FILE="${REMOTE_FILE:-/opt/mockoon/mockoon.json}"

mkdir -p "$ROOT_DIR/data"
if [[ -f "$ROOT_DIR/data/mockoon.json" ]]; then
  cp "$ROOT_DIR/data/mockoon.json" "$ROOT_DIR/data/mockoon.json.prev"
  echo "[seed] backup lokal sebelumnya ke data/mockoon.json.prev"
fi

scp -P "$SSH_PORT" "$VPS:$REMOTE_FILE" "$ROOT_DIR/data/mockoon.json"
echo "[seed] data/mockoon.json siap ($(wc -c < "$ROOT_DIR/data/mockoon.json") bytes)"
