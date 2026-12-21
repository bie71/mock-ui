export interface Session {
  username: string;
  role: string;
  permissions: Record<string, boolean>;
  token: string;
}

export interface MockoonLikeConfig {
  routes?: unknown[];
}

export function parseCookies(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  (raw || '').split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  });
  return out;
}

export function hasPerm(session: Session | null, perm: string): boolean {
  if (!session) return false;
  if (session.role === 'admin') return true;
  return Boolean(session.permissions && session.permissions[perm]);
}

export function hasDeletedRoutes(existingConfig: MockoonLikeConfig | null, incomingConfig: MockoonLikeConfig | null): boolean {
  const oldRoutes = Array.isArray(existingConfig?.routes) ? existingConfig.routes : [];
  const newRoutes = Array.isArray(incomingConfig?.routes) ? incomingConfig.routes : [];
  if (oldRoutes.length === 0) return false;

  const newIds = new Set(
    newRoutes.map((r) => (r as { uuid?: string } | null)?.uuid).filter(Boolean)
  );
  for (const oldRoute of oldRoutes) {
    const uuid = (oldRoute as { uuid?: string } | null)?.uuid;
    if (uuid && !newIds.has(uuid)) {
      return true;
    }
  }
  return newRoutes.length < oldRoutes.length;
}

export function stripUiPrefix(pathname: string): string {
  const stripped = pathname.replace(/^\/_ui/, '');
  return stripped || '/';
}

export function getClientIp(headers: Headers, fallback: string): string {
  const fwd = headers.get('x-forwarded-for');
  if (fwd && fwd.trim()) return fwd.split(',')[0].trim();
  const realIp = headers.get('x-real-ip');
  if (realIp && realIp.trim()) return realIp.trim();
  return fallback || 'unknown';
}

export function buildSessionCookie(token: string, opts: { secure: boolean; maxAge: number }): string {
  const parts = [
    `mockoon_ui_session=${encodeURIComponent(token)}`,
    'Path=/_ui',
    'HttpOnly',
    `SameSite=Strict`,
    `Max-Age=${opts.maxAge}`,
  ];
  if (opts.secure) parts.push('Secure');
  return parts.join('; ');
}

export function buildLogoutCookie(secure: boolean): string {
  const parts = ['mockoon_ui_session=', 'Path=/_ui', 'HttpOnly', 'SameSite=Strict', 'Max-Age=0'];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}
