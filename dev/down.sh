#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_DIR="$ROOT_DIR/.run"

if [[ -f "$RUN_DIR/idebox-api.pid" ]]; then
  PID="$(cat "$RUN_DIR/idebox-api.pid")"
  if kill -0 "$PID" 2>/dev/null; then
    kill "$PID" && echo "[down] idebox-api dihentikan (pid $PID)"
  fi
  rm -f "$RUN_DIR/idebox-api.pid"
fi

for c in mockoon-local idebox-db-local; do
  if podman container exists "$c" >/dev/null 2>&1; then
    podman stop "$c" >/dev/null 2>&1 || true
    echo "[down] container $c dihentikan"
  fi
done

if [[ "${1:-}" == "--remove" ]]; then
  podman rm -f mockoon-local idebox-db-local >/dev/null 2>&1 || true
  podman volume rm idebox-db-local-data >/dev/null 2>&1 || true
  podman network rm idebox-local >/dev/null 2>&1 || true
  echo "[down] container, volume, dan network dihapus"
fi
