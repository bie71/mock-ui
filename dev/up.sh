#!/usr/bin/env bash
# Nyalakan stack lokal untuk development mockoon-ui.
# DB & idebox-api memakai stack lokal idebox-api yang sudah ada (shared):
#   - network : idebox-local
#   - postgres: container "idebox-db" (network alias "db" agar cocok dengan DATABASE_URL idebox-api-local,
#               volume idebox-local-pgdata, 127.0.0.1:5432, idebox/secret)
#   - api     : container "idebox-api-local" (127.0.0.1:3100)
#   - mockoon : container "mockoon-local" (127.0.0.1:3001, mount ./data)
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

NETWORK="idebox-local"
PG_CONTAINER="idebox-db"
PG_VOLUME="idebox-local-pgdata"
PG_PORT="${PG_PORT:-5432}"
API_CONTAINER="idebox-api-local"
API_PORT="${API_PORT:-3100}"
MOCKOON_CONTAINER="mockoon-local"
MOCKOON_PORT="${MOCKOON_PORT:-3001}"
API_BIN="${API_BIN:-$ROOT_DIR/../idebox-api/target/release/idebox-api}"
RUN_DIR="$ROOT_DIR/.run"
ADMIN_USERNAME="${ADMIN_USERNAME:-admin}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-admin12345}"

mkdir -p "$RUN_DIR" "$ROOT_DIR/data"

if [[ ! -f "$ROOT_DIR/data/mockoon.json" ]]; then
  echo "[up] data/mockoon.json belum ada. Jalankan: bash dev/seed.sh"
  exit 1
fi

# Shared network
if ! podman network exists "$NETWORK" >/dev/null 2>&1; then
  podman network create "$NETWORK" >/dev/null
fi

# Shared PostgreSQL milik idebox-api lokal
if ! podman container exists "$PG_CONTAINER" >/dev/null 2>&1; then
  echo "[up] membuat container PostgreSQL bersama '$PG_CONTAINER' (volume $PG_VOLUME, port $PG_PORT)"
  podman run -d --name "$PG_CONTAINER" --network "$NETWORK" --network-alias db \
    -p "127.0.0.1:${PG_PORT}:5432" \
    -e POSTGRES_USER=idebox \
    -e POSTGRES_PASSWORD=secret \
    -e POSTGRES_DB=idebox \
    -v "${PG_VOLUME}:/var/lib/postgresql/data" \
    docker.io/library/postgres:16-alpine >/dev/null
else
  podman start "$PG_CONTAINER" >/dev/null 2>&1 || true
fi

echo -n "[up] menunggu PostgreSQL bersama siap"
for i in $(seq 1 30); do
  if podman exec "$PG_CONTAINER" pg_isready -U idebox -d idebox >/dev/null 2>&1; then
    echo " ✓"
    break
  fi
  echo -n "."
  sleep 1
  if [[ $i -eq 30 ]]; then
    echo " ✗ timeout"
    exit 1
  fi
done

# idebox-api lokal (pakai container yang sudah ada; fallback ke binary host)
if podman container exists "$API_CONTAINER" >/dev/null 2>&1; then
  podman start "$API_CONTAINER" >/dev/null 2>&1 || true
  echo "[up] idebox-api container '$API_CONTAINER' jalan (shared DB '$PG_CONTAINER')"
else
  if [[ -f "$RUN_DIR/idebox-api.pid" ]] && kill -0 "$(cat "$RUN_DIR/idebox-api.pid")" 2>/dev/null; then
    echo "[up] idebox-api host sudah jalan (pid $(cat "$RUN_DIR/idebox-api.pid"))"
  else
    if [[ ! -x "$API_BIN" ]]; then
      echo "[up] Container '$API_CONTAINER' tidak ada dan binary idebox-api tidak ditemukan di $API_BIN"
      echo "     Build dulu: (cd ../idebox-api && cargo build --release)"
      exit 1
    fi
    echo "[up] start idebox-api host di 127.0.0.1:$API_PORT (shared DB '$PG_CONTAINER')"
    (
      export DATABASE_URL="postgres://idebox:secret@127.0.0.1:${PG_PORT}/idebox"
      export PORT="$API_PORT"
      export PUBLIC_BASE_URL="http://127.0.0.1:${API_PORT}"
      export ADMIN_USERNAME
      export ADMIN_PASSWORD
      export ALLOWED_ORIGINS="http://127.0.0.1:5173,http://localhost:5173"
      export RUST_LOG="${RUST_LOG:-idebox_api=info}"
      nohup "$API_BIN" > "$RUN_DIR/idebox-api.log" 2>&1 &
      echo $! > "$RUN_DIR/idebox-api.pid"
    )
  fi
fi

echo -n "[up] menunggu idebox-api siap"
for i in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${API_PORT}/health" >/dev/null 2>&1; then
    echo " ✓"
    break
  fi
  echo -n "."
  sleep 1
  if [[ $i -eq 30 ]]; then
    echo " ✗ timeout (cek container '$API_CONTAINER' / $RUN_DIR/idebox-api.log)"
    exit 1
  fi
done

# Mockoon lokal
if ! podman image exists docker.io/mockoon/cli:latest; then
  echo "[up] pull image mockoon/cli:latest (sekali saja, ~335MB)"
  podman pull docker.io/mockoon/cli:latest
fi

if podman container exists "$MOCKOON_CONTAINER" >/dev/null 2>&1; then
  podman rm -f "$MOCKOON_CONTAINER" >/dev/null
fi

echo "[up] start Mockoon $MOCKOON_CONTAINER di 127.0.0.1:$MOCKOON_PORT"
podman run -d --name "$MOCKOON_CONTAINER" --network "$NETWORK" \
  -p "127.0.0.1:${MOCKOON_PORT}:3001" \
  -v "$ROOT_DIR/data:/data" \
  docker.io/mockoon/cli:latest \
  --data /data/mockoon.json --port 3001 -w --polling-interval 1000 >/dev/null

# Seed mock_user (RBAC test) via idebox-api ke DB bersama
echo "[up] memastikan user mock_user ada di database bersama"
TOKEN="$(curl -fsS -X POST "http://127.0.0.1:${API_PORT}/v1/auth/login" \
  -H 'Content-Type: application/json' \
  -d "{\"username\":\"${ADMIN_USERNAME}\",\"password\":\"${ADMIN_PASSWORD}\"}" \
  | sed -E 's/.*"token":"([^"]+)".*/\1/')"
USERS="$(curl -fsS "http://127.0.0.1:${API_PORT}/v1/users?limit=100" -H "Authorization: Bearer $TOKEN")"
if [[ "$USERS" != *'"username":"mock_user"'* ]]; then
  curl -fsS -X POST "http://127.0.0.1:${API_PORT}/v1/users" \
    -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
    -d '{"username":"mock_user","password":"mockuser12345","role":"mock_user"}' >/dev/null
  echo "[up] user mock_user dibuat di DB bersama (password: mockuser12345)"
else
  echo "[up] user mock_user sudah ada di DB bersama"
fi

echo "[up] selesai:"
echo "     Postgres (shared) : 127.0.0.1:${PG_PORT} — container '$PG_CONTAINER', volume '$PG_VOLUME' (idebox/secret, db idebox)"
echo "     idebox-api        : http://127.0.0.1:${API_PORT} (admin/admin12345, mock_user/mockuser12345)"
echo "     Mockoon           : http://127.0.0.1:${MOCKOON_PORT} (container $MOCKOON_CONTAINER)"
echo "     Selanjutnya       : bun run dev"
