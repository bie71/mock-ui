#!/usr/bin/env bash
# Setup sekali jalan di VPS (root) untuk migrasi mockoon-ui dari systemd Node
# ke Podman Quadlet container (image GHCR ghcr.io/bie71/mock-ui:latest).
#
# Pemakaian (di VPS, dari clone repo atau setelah copy folder deploy/):
#   bash deploy/setup-vps.sh
set -euo pipefail

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Jalankan sebagai root." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_DIR="/opt/containers/mockoon-ui"
ENV_FILE="$ENV_DIR/.env"
QUADLET_DIR="/etc/containers/systemd"
QUADLET_FILE="$QUADLET_DIR/mockoon-ui.container"
LEGACY_UNIT="/etc/systemd/system/mockoon-ui.service"
BACKUP_DIR="/opt/mockoon-ui-legacy-backup"

# 1. Env file container
mkdir -p "$ENV_DIR"
if [[ ! -f "$ENV_FILE" ]]; then
  cp "$SCRIPT_DIR/mockoon-ui.env.example" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  echo "[setup] env dibuat: $ENV_FILE"
else
  echo "[setup] env sudah ada: $ENV_FILE (tidak ditimpa)"
fi

# 2. Backup & hapus unit systemd Node lama (nama sama dengan unit quadlet)
if [[ -f "$LEGACY_UNIT" ]]; then
  echo "[setup] migrasi unit lama $LEGACY_UNIT -> quadlet"
  systemctl disable --now mockoon-ui.service >/dev/null 2>&1 || true
  mkdir -p "$BACKUP_DIR"
  cp -a "$LEGACY_UNIT" "$BACKUP_DIR/mockoon-ui.service"
  cp -a /opt/mockoon-ui/.env "$BACKUP_DIR/env" 2>/dev/null || true
  cp -a /opt/mockoon-ui/server.mjs "$BACKUP_DIR/server.mjs" 2>/dev/null || true
  rm -f "$LEGACY_UNIT"
fi

# 3. Pasang quadlet unit
mkdir -p "$QUADLET_DIR"
cp "$SCRIPT_DIR/mockoon-ui.container" "$QUADLET_FILE"
chmod 644 "$QUADLET_FILE"
echo "[setup] quadlet dipasang: $QUADLET_FILE"

# 4. Aktifkan Podman API socket (dibutuhkan untuk logs & restart mockoon-myorbit)
systemctl enable --now podman.socket
systemctl daemon-reload

echo "[setup] selesai. File lama (jika ada) dibackup ke $BACKUP_DIR"
echo "[setup] Berikutnya: push ke branch main / jalankan workflow GitHub Actions,"
echo "        atau manual di VPS:"
echo "        echo \$GH_TOKEN | podman login ghcr.io -u <github-user> --password-stdin"
echo "        podman pull ghcr.io/bie71/mock-ui:latest"
echo "        systemctl start mockoon-ui.service"
