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
- Podman (rootless, untuk PostgreSQL & Mockoon lokal)
- Binary `idebox-api` di `../idebox-api/target/release/idebox-api`
  (build: `cd ../idebox-api && cargo build --release`)

## Setup awal

```bash
bun install
cp .env.example .env

# seed data mockoon dari VPS (read-only) -> data/mockoon.json
bash dev/seed.sh

# nyalakan Postgres + idebox-api + Mockoon lokal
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
- idebox-api lokal: <http://127.0.0.1:3100>
- PostgreSQL lokal: `127.0.0.1:15432` (`idebox`/`idebox`, db `idebox`)

Perintah lain:

```bash
bun run dev:server   # hanya backend Bun (watch)
bun run dev:web      # hanya Vite
bun run typecheck
bun test server
bun run build        # hasil di dist/
bun run start        # serve dist/ + API di 127.0.0.1:3002 (mode produksi lokal)
bash dev/down.sh     # stop semua service lokal
bash dev/down.sh --remove  # stop + hapus container/volume/network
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
  up.sh           # Postgres + idebox-api + Mockoon lokal + seed user
  down.sh
  seed.sh         # scp data/mockoon.json dari VPS
scripts/dev.ts    # jalankan server + vite bersamaan
```

## Catatan deploy ke VPS (nanti)

1. `bun run build` → `dist/`
2. Install Bun di VPS (`/usr/local/bin/bun`)
3. Salin `dist/`, `server/`, `package.json`, `.env` ke `/opt/mockoon-ui/`
4. Ubah `mockoon-ui.service`: `ExecStart=/usr/local/bin/bun /opt/mockoon-ui/server/index.ts`, `EnvironmentFile=/opt/mockoon-ui/.env` (set `COOKIE_SECURE=true`, `MOCKOON_FILE=/opt/mockoon/mockoon.json`, `CONTAINER_NAME=mockoon-myorbit`, `AUTH_API_URL=http://127.0.0.1:3100`)
5. `systemctl daemon-reload && systemctl restart mockoon-ui.service`

Jangan menaruh data produksi (`data/mockoon.json`) di git — folder `data/` sudah di-`.gitignore`.
