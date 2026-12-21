#!/usr/bin/env bash
# Stop service lokal mockoon-ui.
# Catatan: container 'db' dan 'idebox-api-local' adalah stack bersama milik idebox-api lokal.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_DIR="$ROOT_DIR/.run"

if [[ -f "$RUN_DIR/idebox-api.pid" ]]; then
  PID="$(cat "$RUN_DIR/idebox-api.pid")"
  if kill -0 "$PID" 2>/dev/null; then
    kill "$PID" && echo "[down] idebox-api host dihentikan (pid $PID)"
  fi
  rm -f "$RUN_DIR/idebox-api.pid"
fi

if podman container exists mockoon-local >/dev/null 2>&1; then
  podman stop mockoon-local >/dev/null 2>&1 || true
  echo "[down] container mockoon-local dihentikan"
fi

if [[ "${1:-}" == "--stop-shared" ]]; then
  for c in idebox-api-local idebox-db; do
    if podman container exists "$c" >/dev/null 2>&1; then
      podman stop "$c" >/dev/null 2>&1 || true
      echo "[down] container shared $c dihentikan"
    fi
  done
fi

if [[ "${1:-}" == "--remove" ]]; then
  podman rm -f mockoon-local >/dev/null 2>&1 || true
  echo "[down] container mockoon-local dihapus (container/volume shared idebox-api tidak disentuh)"
fi
