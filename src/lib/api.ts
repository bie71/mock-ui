export const HTTP_CODES: [number, string][] = [
  [200, '200 OK'], [201, '201 Created'], [202, '202 Accepted'], [204, '204 No Content'],
  [301, '301 Moved Permanently'], [302, '302 Found'], [304, '304 Not Modified'],
  [400, '400 Bad Request'], [401, '401 Unauthorized'], [403, '403 Forbidden'],
  [404, '404 Not Found'], [405, '405 Method Not Allowed'], [409, '409 Conflict'],
  [422, '422 Unprocessable Entity'], [429, '429 Too Many Requests'],
  [500, '500 Internal Server Error'], [502, '502 Bad Gateway'],
  [503, '503 Service Unavailable'], [504, '504 Gateway Timeout'],
];

export function codeColor(c: number): string {
  return c >= 200 && c < 300 ? '#34d399' : c >= 300 && c < 400 ? '#38bdf8' : '#f87171';
}

let unauthorizedHandler: (() => void) | null = null;

export function onUnauthorized(fn: () => void): void {
  unauthorizedHandler = fn;
}

export async function api(path: string, opts: RequestInit = {}): Promise<Response> {
  const res = await fetch('/_ui' + path, { credentials: 'same-origin', ...opts });
  if (res.status === 401 && path !== '/api/login') {
    unauthorizedHandler?.();
    throw new Error('Unauthorized');
  }
  return res;
}
