#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

PG_CONTAINER="idebox-db-local"
MOCKOON_CONTAINER="mockoon-local"
NETWORK="idebox-local"
PG_PORT="${PG_PORT:-15432}"
API_PORT="${API_PORT:-3100}"
MOCKOON_PORT="${MOCKOON_PORT:-3001}"
API_BIN="${API_BIN:-$ROOT_DIR/../idebox-api/target/release/idebox-api}"
RUN_DIR="$ROOT_DIR/.run"
PG_PASSWORD="${PG_PASSWORD:-idebox}"

mkdir -p "$RUN_DIR" "$ROOT_DIR/data"

if [[ ! -f "$ROOT_DIR/data/mockoon.json" ]]; then
  echo "[up] data/mockoon.json belum ada. Jalankan: bash dev/seed.sh"
  exit 1
fi

if [[ ! -x "$API_BIN" ]]; then
  echo "[up] Binary idebox-api tidak ditemukan di $API_BIN"
  echo "     Build dulu: (cd ../idebox-api && cargo build --release)"
  exit 1
fi

# Network
if ! podman network exists "$NETWORK" >/dev/null 2>&1; then
  podman network create "$NETWORK" >/dev/null
fi

# PostgreSQL
if ! podman container exists "$PG_CONTAINER"; then
  echo "[up] membuat container PostgreSQL $PG_CONTAINER (port $PG_PORT)"
  podman run -d --name "$PG_CONTAINER" --network "$NETWORK" \
    -p "127.0.0.1:${PG_PORT}:5432" \
    -e POSTGRES_USER=idebox \
    -e POSTGRES_PASSWORD="$PG_PASSWORD" \
    -e POSTGRES_DB=idebox \
    -v idebox-db-local-data:/var/lib/postgresql/data \
    docker.io/library/postgres:16-alpine >/dev/null
else
  podman start "$PG_CONTAINER" >/dev/null 2>&1 || true
fi

echo -n "[up] menunggu PostgreSQL siap"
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

# idebox-api (host binary, auth + PostgreSQL)
if [[ -f "$RUN_DIR/idebox-api.pid" ]] && kill -0 "$(cat "$RUN_DIR/idebox-api.pid")" 2>/dev/null; then
  echo "[up] idebox-api sudah jalan (pid $(cat "$RUN_DIR/idebox-api.pid"))"
else
  echo "[up] start idebox-api di 127.0.0.1:$API_PORT"
  (
    export DATABASE_URL="postgres://idebox:${PG_PASSWORD}@127.0.0.1:${PG_PORT}/idebox"
    export PORT="$API_PORT"
    export PUBLIC_BASE_URL="http://127.0.0.1:${API_PORT}"
    export ADMIN_USERNAME="${ADMIN_USERNAME:-admin}"
    export ADMIN_PASSWORD="${ADMIN_PASSWORD:-admin12345}"
    export ALLOWED_ORIGINS="http://127.0.0.1:5173,http://localhost:5173"
    export RUST_LOG="${RUST_LOG:-idebox_api=info}"
    nohup "$API_BIN" > "$RUN_DIR/idebox-api.log" 2>&1 &
    echo $! > "$RUN_DIR/idebox-api.pid"
  )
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
    echo " ✗ timeout (lihat $RUN_DIR/idebox-api.log)"
    exit 1
  fi
done

# Mockoon
if ! podman image exists docker.io/mockoon/cli:latest; then
  echo "[up] pull image mockoon/cli:latest (sekali saja, ~335MB)"
  podman pull docker.io/mockoon/cli:latest
fi

if podman container exists "$MOCKOON_CONTAINER"; then
  podman rm -f "$MOCKOON_CONTAINER" >/dev/null
fi

echo "[up] start Mockoon $MOCKOON_CONTAINER di 127.0.0.1:$MOCKOON_PORT"
podman run -d --name "$MOCKOON_CONTAINER" --network "$NETWORK" \
  -p "127.0.0.1:${MOCKOON_PORT}:3001" \
  -v "$ROOT_DIR/data:/data" \
  docker.io/mockoon/cli:latest \
  --data /data/mockoon.json --port 3001 -w --polling-interval 1000 >/dev/null

# Seed mock_user (RBAC test) via idebox-api
echo "[up] memastikan user mock_user ada di database lokal"
TOKEN="$(curl -fsS -X POST "http://127.0.0.1:${API_PORT}/v1/auth/login" \
  -H 'Content-Type: application/json' \
  -d "{\"username\":\"${ADMIN_USERNAME:-admin}\",\"password\":\"${ADMIN_PASSWORD:-admin12345}\"}" \
  | sed -E 's/.*"token":"([^"]+)".*/\1/')"
USERS="$(curl -fsS "http://127.0.0.1:${API_PORT}/v1/users?limit=100" -H "Authorization: Bearer $TOKEN")"
if [[ "$USERS" != *'"username":"mock_user"'* ]]; then
  curl -fsS -X POST "http://127.0.0.1:${API_PORT}/v1/users" \
    -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
    -d '{"username":"mock_user","password":"mockuser12345","role":"mock_user"}' >/dev/null
  echo "[up] user mock_user dibuat (password: mockuser12345)"
else
  echo "[up] user mock_user sudah ada"
fi

echo "[up] selesai:"
echo "     Postgres : 127.0.0.1:${PG_PORT} (idebox/idebox)"
echo "     idebox-api: http://127.0.0.1:${API_PORT} (admin/admin12345, mock_user/mockuser12345)"
echo "     Mockoon   : http://127.0.0.1:${MOCKOON_PORT} (container $MOCKOON_CONTAINER)"
echo "     Selanjutnya: bun run dev"
