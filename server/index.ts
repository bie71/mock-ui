import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  buildLogoutCookie,
  buildSessionCookie,
  getClientIp,
  hasDeletedRoutes,
  hasPerm,
  parseCookies,
  stripUiPrefix,
  type Session,
} from './lib';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const PORT = Number(process.env.UI_PORT || 3002);
const HOST = process.env.UI_HOST || '127.0.0.1';
const MOCKOON_FILE = path.resolve(process.env.MOCKOON_FILE || path.join(ROOT_DIR, 'data/mockoon.json'));
const CONTAINER_NAME = process.env.CONTAINER_NAME || 'mockoon-local';
const AUTH_API_URL = (process.env.AUTH_API_URL || 'http://127.0.0.1:3100').replace(/\/+$/, '');
const COOKIE_SECURE = (process.env.COOKIE_SECURE ?? 'true') !== 'false';
const DIST_DIR = path.resolve(process.env.DIST_DIR || path.join(ROOT_DIR, 'dist'));
const PODMAN_BIN = process.env.PODMAN_BIN || 'podman';

const COOKIE_NAME = 'mockoon_ui_session';
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;
const MAX_BODY_BYTES = 10 * 1024 * 1024;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

let logsClearedAt: string | null = null;

interface PresenceEntry {
  username: string;
  role: string;
  lastSeen: number;
}

const PRESENCE_TTL_MS = 60_000;
const presence = new Map<string, PresenceEntry>();

function touchPresence(session: Session): void {
  presence.set(session.token, {
    username: session.username,
    role: session.role,
    lastSeen: Date.now(),
  });
}

function listActiveUsers(currentToken: string): Array<{
  username: string;
  role: string;
  lastSeen: string;
  current: boolean;
}> {
  const now = Date.now();
  const byUser = new Map<string, { username: string; role: string; lastSeen: number; current: boolean }>();
  for (const [token, entry] of presence) {
    if (now - entry.lastSeen > PRESENCE_TTL_MS) {
      presence.delete(token);
      continue;
    }
    const existing = byUser.get(entry.username);
    if (!existing) {
      byUser.set(entry.username, {
        username: entry.username,
        role: entry.role,
        lastSeen: entry.lastSeen,
        current: token === currentToken,
      });
    } else {
      existing.lastSeen = Math.max(existing.lastSeen, entry.lastSeen);
      if (token === currentToken) existing.current = true;
    }
  }
  return Array.from(byUser.values())
    .sort((a, b) => b.lastSeen - a.lastSeen)
    .map((u) => ({
      username: u.username,
      role: u.role,
      lastSeen: new Date(u.lastSeen).toISOString(),
      current: u.current,
    }));
}

function sendJson(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
      ...extraHeaders,
    },
  });
}

function jsonError(status: number, error: string): Response {
  return sendJson({ error }, status);
}

async function readBody(req: Request, maxBytes = MAX_BODY_BYTES): Promise<string> {
  const buf = await req.arrayBuffer();
  if (buf.byteLength > maxBytes) throw new Error('Payload too large');
  return new TextDecoder().decode(buf);
}

async function getAuthSession(req: Request): Promise<Session | null> {
  const cookies = parseCookies(req.headers.get('cookie') || '');
  const token = cookies[COOKIE_NAME];
  if (!token) return null;

  try {
    const res = await fetch(`${AUTH_API_URL}/v1/auth/me`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      authenticated?: boolean;
      username?: string;
      role?: string;
      permissions?: Record<string, boolean>;
    };
    if (!data?.authenticated) return null;
    const session: Session = {
      username: data.username || '',
      role: data.role || 'mock_user',
      permissions: data.permissions || {},
      token,
    };
    touchPresence(session);
    return session;
  } catch {
    return null;
  }
}

async function reloadMockoonContainer(): Promise<void> {
  await execFileAsync(PODMAN_BIN, ['restart', CONTAINER_NAME], { timeout: 20000 });
}

async function serveStatic(pathname: string): Promise<Response> {
  if (pathname === '/' || pathname === '/index.html') {
    return serveFile(path.join(DIST_DIR, 'index.html'), 'text/html; charset=utf-8');
  }

  const hasExtension = path.extname(pathname) !== '';
  if (hasExtension) {
    const resolved = path.resolve(DIST_DIR, '.' + pathname);
    if (!resolved.startsWith(DIST_DIR + path.sep)) {
      return jsonError(404, 'Not found');
    }
    return serveFile(resolved);
  }

  // SPA fallback
  return serveFile(path.join(DIST_DIR, 'index.html'), 'text/html; charset=utf-8');
}

async function serveFile(filePath: string, contentType?: string): Promise<Response> {
  try {
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath);
    return new Response(content, {
      status: 200,
      headers: {
        'Content-Type': contentType || MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=31536000, immutable',
        'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet',
      },
    });
  } catch {
    if (filePath.endsWith('index.html')) {
      return jsonError(404, 'UI belum di-build. Jalankan "bun run build" atau gunakan "bun run dev".');
    }
    return jsonError(404, 'Not found');
  }
}

const server = Bun.serve({
  hostname: HOST,
  port: PORT,
  async fetch(req, srv) {
    const url = new URL(req.url);
    const pathname = stripUiPrefix(url.pathname);
    const method = req.method.toUpperCase();

    try {
      // Serve built UI (production / preview)
      if ((method === 'GET' || method === 'HEAD') && !pathname.startsWith('/api/')) {
        const response = await serveStatic(pathname);
        if (method === 'HEAD') return new Response(null, { status: response.status, headers: response.headers });
        return response;
      }

      // Auth status check
      if (method === 'GET' && pathname === '/api/me') {
        const session = await getAuthSession(req);
        return sendJson({
          authenticated: Boolean(session),
          user: session ? session.username : null,
          role: session ? session.role : null,
          permissions: session ? session.permissions : null,
        });
      }

      // Login (delegated to idebox-api PostgreSQL + Argon2id + audit logs)
      if (method === 'POST' && pathname === '/api/login') {
        const body = JSON.parse((await readBody(req)) || '{}');
        const clientIp = getClientIp(req.headers, srv.requestIP(req)?.address || 'unknown');

        const authRes = await fetch(`${AUTH_API_URL}/v1/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': clientIp,
          },
          body: JSON.stringify({
            username: String(body.username || ''),
            password: String(body.password || ''),
          }),
          signal: AbortSignal.timeout(8000),
        });

        const authData = (await authRes.json().catch(() => ({}))) as {
          token?: string;
          username?: string;
          role?: string;
          permissions?: Record<string, boolean>;
          error?: string;
        };

        if (!authRes.ok || !authData.token) {
          return sendJson({ error: authData.error || 'Username atau password salah.' }, authRes.status || 401);
        }

        return sendJson(
          {
            ok: true,
            user: authData.username,
            role: authData.role || 'mock_user',
            permissions: authData.permissions || {},
          },
          200,
          {
            'Set-Cookie': buildSessionCookie(authData.token, {
              secure: COOKIE_SECURE,
              maxAge: SESSION_MAX_AGE_SECONDS,
            }),
          }
        );
      }

      // Logout (revokes session in PostgreSQL)
      if (method === 'POST' && pathname === '/api/logout') {
        const cookies = parseCookies(req.headers.get('cookie') || '');
        const token = cookies[COOKIE_NAME];
        if (token) {
          presence.delete(token);
          fetch(`${AUTH_API_URL}/v1/auth/logout`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'X-Forwarded-For': getClientIp(req.headers, srv.requestIP(req)?.address || 'unknown'),
            },
            signal: AbortSignal.timeout(5000),
          }).catch(() => {});
        }
        return sendJson({ ok: true }, 200, {
          'Set-Cookie': buildLogoutCookie(COOKIE_SECURE),
        });
      }

      // Protected API routes below
      if (pathname.startsWith('/api/')) {
        const session = await getAuthSession(req);
        if (!session) {
          return jsonError(401, 'Unauthorized');
        }

        // Currently active users (heartbeat via authenticated polling)
        if (method === 'GET' && pathname === '/api/active-users') {
          const active = listActiveUsers(session.token);
          return sendJson({ active, count: active.length });
        }

        // GET full mockoon config
        if (method === 'GET' && pathname === '/api/config') {
          if (!hasPerm(session, 'mock_read')) {
            return jsonError(403, 'Akses ditolak: tidak memiliki izin melihat route mock (mock_read).');
          }
          const raw = await fs.readFile(MOCKOON_FILE, 'utf8');
          return sendJson(JSON.parse(raw));
        }

        // PUT save mockoon config (enforces mock_edit & mock_delete)
        if (method === 'PUT' && pathname === '/api/config') {
          if (!hasPerm(session, 'mock_edit')) {
            return jsonError(403, 'Akses ditolak: akun ini tidak memiliki izin mengedit/menyimpan API mock (mock_edit).');
          }

          const raw = await readBody(req);
          const parsed = JSON.parse(raw);
          if (!parsed || !Array.isArray(parsed.routes)) {
            return jsonError(400, 'Format mockoon.json tidak valid (routes array wajib ada).');
          }

          // Strict server-side check: block deleting any existing route if user lacks mock_delete
          if (!hasPerm(session, 'mock_delete')) {
            try {
              const currentRaw = await fs.readFile(MOCKOON_FILE, 'utf8');
              const currentCfg = JSON.parse(currentRaw);
              if (hasDeletedRoutes(currentCfg, parsed)) {
                return jsonError(403, 'Akses ditolak: akun ini tidak memiliki izin untuk menghapus route API mock (mock_delete).');
              }
            } catch {
              /* ignore if file missing */
            }
          }

          try {
            await fs.copyFile(MOCKOON_FILE, `${MOCKOON_FILE}.bak`);
          } catch {
            /* ignore if missing */
          }
          await fs.writeFile(MOCKOON_FILE, JSON.stringify(parsed, null, 2), 'utf8');
          return sendJson({ ok: true, routesCount: parsed.routes.length, hotReload: true });
        }

        // GET container logs
        if (method === 'GET' && pathname === '/api/logs') {
          if (!hasPerm(session, 'mock_logs')) {
            return jsonError(403, 'Akses ditolak: tidak memiliki izin melihat log Mockoon (mock_logs).');
          }
          const args = ['logs', '--tail', '80'];
          if (logsClearedAt) args.push('--since', logsClearedAt);
          args.push(CONTAINER_NAME);
          const { stdout, stderr } = await execFileAsync(PODMAN_BIN, args, { timeout: 10000 });
          return sendJson({ logs: `${stdout}\n${stderr}`.trim() });
        }

        // Clear container logs view
        if ((method === 'POST' || method === 'DELETE') && pathname === '/api/logs/clear') {
          if (!hasPerm(session, 'mock_logs')) {
            return jsonError(403, 'Akses ditolak: tidak memiliki izin membersihkan log (mock_logs).');
          }
          logsClearedAt = new Date().toISOString();
          return sendJson({ ok: true, clearedAt: logsClearedAt });
        }

        // Manual restart
        if (method === 'POST' && pathname === '/api/restart') {
          if (!hasPerm(session, 'mock_restart')) {
            return jsonError(403, 'Akses ditolak: tidak memiliki izin restart container Mockoon (mock_restart).');
          }
          await reloadMockoonContainer();
          return sendJson({ ok: true });
        }
      }

      return jsonError(404, 'Not found');
    } catch (err) {
      console.error('Error:', err);
      return jsonError(500, err instanceof Error ? err.message : 'Internal Server Error');
    }
  },
});

console.log(`Mockoon Web UI listening on http://${HOST}:${server.port} (auth via ${AUTH_API_URL}, container ${CONTAINER_NAME})`);
