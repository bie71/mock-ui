# Mockoon UI (Bun + Vue 3 + TypeScript)

Web UI pengelola Mockoon (`mock.idebox.my.id/_ui/`) — versi lokal yang bisa dijalankan dan dites sebelum deploy ke VPS.

## Fitur (parity dengan versi VPS)

- Login/logout via `idebox-api` (PostgreSQL + Argon2id, session cookie `mockoon_ui_session`)
- RBAC server-side: `mock_read`, `mock_edit`, `mock_delete`, `mock_logs`, `mock_restart`
- Folder tree + search, CRUD folder & route, pindah route antar folder
- Editor response: method, endpoint, status code (standar/custom), latency, label, headers, body, beautify JSON, multi-response + default response, response mode (Rules/Default/Sequential/Random)
- Test Live ke Mockoon, Export/Import JSON, Save & Reload (hot-reload Mockoon), Logs container + clear
- Backup otomatis `mockoon.json.bak` sebelum menyimpan

## Prasyarat

- Bun (`bun --version`)
- Podman (rootless)
- Stack lokal `idebox-api` yang sudah ada: container `idebox-api-local` + PostgreSQL `idebox-db`
  (network `idebox-local` + alias `db`, volume `idebox-local-pgdata`, port `127.0.0.1:5432`, `idebox`/`secret`, db `idebox`)
  — atau binary `../idebox-api/target/release/idebox-api` sebagai fallback (tetap memakai DB bersama yang sama)
- `mockoon-ui` **tidak punya database sendiri**; auth memakai database bersama milik `idebox-api`

## Setup awal

```bash
bun install
cp .env.example .env

# seed data mockoon dari VPS (read-only) -> data/mockoon.json
bash dev/seed.sh

# nyalakan stack bersama (Postgres `idebox-db` + `idebox-api-local`) + Mockoon lokal
bash dev/up.sh
```

Akun lokal yang tersedia:

| User | Password | Role |
|---|---|---|
| `admin` | `admin12345` | admin (semua izin) |
| `mock_user` | `mockuser12345` | mock_user (tanpa delete/restart) |

## Development

```bash
bun run dev
```

- UI (Vite + HMR): <http://127.0.0.1:5173/_ui/>
- Backend Bun: <http://127.0.0.1:3002> (di-proxy oleh Vite di `/_ui`)
- Mockoon lokal: <http://127.0.0.1:3001> (Test Live di-proxy lewat `/_mock`)
- idebox-api lokal: <http://127.0.0.1:3100> (container `idebox-api-local`)
- PostgreSQL bersama: `127.0.0.1:5432` (`idebox`/`secret`, db `idebox`, container `idebox-db`, alias `db`, volume `idebox-local-pgdata`)

Perintah lain:

```bash
bun run dev:server   # hanya backend Bun (watch)
bun run dev:web      # hanya Vite
bun run typecheck
bun test server
bun run build        # hasil di dist/
bun run start        # serve dist/ + API di 127.0.0.1:3002 (mode produksi lokal)
bash dev/down.sh     # stop Mockoon (+ idebox-api host jika fallback)
bash dev/down.sh --stop-shared  # stop juga container shared idebox-db & idebox-api-local
bash dev/down.sh --remove       # hapus container mockoon-local (DB bersama tidak disentuh)
```

## Struktur

```
server/
  index.ts        # Bun.serve: API + static dist/ (kontrak sama dengan VPS)
  lib.ts          # helper (cookies, RBAC, hasDeletedRoutes) + unit test
  lib.test.ts
src/
  App.vue
  components/     # LoginView, TopBar, RouteSidebar, FolderGroup, RouteItem, RouteEditor, LogsModal, Toast
  stores/mockoon.ts
  lib/api.ts
  types.ts
  style.css
dev/
  up.sh           # start Postgres shared `idebox-db` + idebox-api-local + Mockoon lokal + seed user
  down.sh
  seed.sh         # scp data/mockoon.json dari VPS (data mock, bukan DB)
scripts/dev.ts    # jalankan server + vite bersamaan
```

## Auto deploy (GitHub Actions → GHCR → Podman Quadlet VPS)

Workflow: `.github/workflows/deploy.yml`

1. Push ke branch `main` (atau `workflow_dispatch`)
2. Job `build-and-push`: `bun install --frozen-lockfile`, `bun run typecheck`, `bun test server`, build & push image `ghcr.io/bie71/mock-ui:latest` (+ `sha-<commit>`) ke GHCR
3. Job `deploy-vps` (aktif jika secrets tersedia): salin `deploy/mockoon-ui.container` ke `/etc/containers/systemd/`, login GHCR di VPS, `podman pull`, `systemctl daemon-reload && systemctl restart mockoon-ui.service`, cek `systemctl is-active`, prune image lama

### Secrets GitHub yang dibutuhkan

Set di repo **Settings → Secrets and variables → Actions** (sama seperti repo `idebox-api` / `playground`):

| Secret | Keterangan |
|---|---|
| `VPS_HOST` | IP/host VPS |
| `VPS_SSH_KEY` | Private key SSH untuk root VPS |
| `VPS_PORT` | opsional, default `20129` |
| `VPS_USER` | opsional, default `root` |

Jika `VPS_HOST` / `VPS_SSH_KEY` belum diisi, job deploy di-skip (build & push GHCR tetap jalan).

### Setup VPS sekali jalan (sebelum deploy pertama)

```bash
# di VPS sebagai root, dari clone repo (atau copy folder deploy/)
bash deploy/setup-vps.sh
```

Script ini:
- membuat `/opt/containers/mockoon-ui/.env` dari `deploy/mockoon-ui.env.example`
- backup & menghapus unit lama `/etc/systemd/system/mockoon-ui.service` (Node) ke `/opt/mockoon-ui-legacy-backup/` agar tidak bentrok dengan quadlet bernama sama
- memasang `/etc/containers/systemd/mockoon-ui.container`
- mengaktifkan `podman.socket` (dipakai `podman-remote` di dalam container untuk logs & restart `mockoon-myorbit`)

### Konfigurasi VPS setelah migrasi

- Service: quadlet `mockoon-ui.service` (container `mockoon-ui`, image `ghcr.io/bie71/mock-ui:latest`)
- Port: `127.0.0.1:3002:3002` (Caddy `/_ui/*` → `127.0.0.1:3002` tidak berubah)
- Network: `umami.network` (satu network dengan `idebox-api`, auth ke `http://idebox-api:3100`)
- Volume: `/opt/mockoon:/opt/mockoon` (baca/tulis `mockoon.json` + `.bak`), `/run/podman/podman.sock:/run/podman/podman.sock`
- Env: `/opt/containers/mockoon-ui/.env` (lihat `deploy/mockoon-ui.env.example`)
- Container Mockoon produksi `mockoon-myorbit` tetap seperti sebelumnya (manual `podman run`, mount `/opt/mockoon:/data`)

Rollback cepat: `systemctl disable --now mockoon-ui.service`, restore unit lama dari `/opt/mockoon-ui-legacy-backup/mockoon-ui.service` ke `/etc/systemd/system/`, `systemctl daemon-reload && systemctl start mockoon-ui.service` (file `/opt/mockoon-ui/{index.html,server.mjs,.env}` lama tidak dihapus).

## Catatan deploy manual (tanpa container)

1. `bun run build` → `dist/`
2. Install Bun di VPS (`/usr/local/bin/bun`)
3. Salin `dist/`, `server/`, `package.json`, `.env` ke `/opt/mockoon-ui/`
4. Ubah `mockoon-ui.service`: `ExecStart=/usr/local/bin/bun /opt/mockoon-ui/server/index.ts`, `EnvironmentFile=/opt/mockoon-ui/.env` (set `COOKIE_SECURE=true`, `MOCKOON_FILE=/opt/mockoon/mockoon.json`, `CONTAINER_NAME=mockoon-myorbit`, `AUTH_API_URL=http://127.0.0.1:3100`)
5. `systemctl daemon-reload && systemctl restart mockoon-ui.service`

Jangan menaruh data produksi (`data/mockoon.json`) di git — folder `data/` sudah di-`.gitignore`.
