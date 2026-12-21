import { describe, expect, test } from 'bun:test';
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

describe('stripUiPrefix', () => {
  test('strips /_ui prefix', () => {
    expect(stripUiPrefix('/_ui/api/me')).toBe('/api/me');
    expect(stripUiPrefix('/_ui/')).toBe('/');
    expect(stripUiPrefix('/_ui')).toBe('/');
  });

  test('leaves other paths untouched', () => {
    expect(stripUiPrefix('/api/me')).toBe('/api/me');
  });
});

describe('parseCookies', () => {
  test('parses multiple cookies and decodes values', () => {
    expect(parseCookies('a=1; mockoon_ui_session=abc%20def; b=2')).toEqual({
      a: '1',
      mockoon_ui_session: 'abc def',
      b: '2',
    });
  });

  test('handles empty header', () => {
    expect(parseCookies('')).toEqual({});
  });
});

describe('hasPerm', () => {
  const admin: Session = { username: 'admin', role: 'admin', permissions: {}, token: 't' };
  const user: Session = {
    username: 'mock_user',
    role: 'mock_user',
    permissions: { mock_read: true, mock_edit: true, mock_delete: false, mock_logs: true },
    token: 't',
  };

  test('admin has every permission', () => {
    expect(hasPerm(admin, 'mock_delete')).toBe(true);
    expect(hasPerm(admin, 'mock_restart')).toBe(true);
  });

  test('mock_user respects explicit permissions', () => {
    expect(hasPerm(user, 'mock_read')).toBe(true);
    expect(hasPerm(user, 'mock_delete')).toBe(false);
    expect(hasPerm(user, 'mock_restart')).toBe(false);
  });

  test('null session has no permission', () => {
    expect(hasPerm(null, 'mock_read')).toBe(false);
  });
});

describe('hasDeletedRoutes', () => {
  const existing = { routes: [{ uuid: 'a' }, { uuid: 'b' }] };

  test('detects removed uuid', () => {
    expect(hasDeletedRoutes(existing, { routes: [{ uuid: 'a' }] })).toBe(true);
  });

  test('allows edits and additions', () => {
    expect(hasDeletedRoutes(existing, { routes: [{ uuid: 'a' }, { uuid: 'b' }, { uuid: 'c' }] })).toBe(false);
  });

  test('allows deletion when existing config is empty', () => {
    expect(hasDeletedRoutes({ routes: [] }, { routes: [] })).toBe(false);
  });
});

describe('cookies and client ip', () => {
  test('session cookie flags', () => {
    const prod = buildSessionCookie('tok', { secure: true, maxAge: 60 });
    expect(prod).toContain('mockoon_ui_session=tok');
    expect(prod).toContain('Path=/_ui');
    expect(prod).toContain('HttpOnly');
    expect(prod).toContain('SameSite=Strict');
    expect(prod).toContain('Secure');
    const dev = buildSessionCookie('tok', { secure: false, maxAge: 60 });
    expect(dev).not.toContain('Secure');
  });

  test('logout cookie clears session', () => {
    expect(buildLogoutCookie(true)).toContain('Max-Age=0');
  });

  test('getClientIp prefers x-forwarded-for', () => {
    const h = new Headers({ 'x-forwarded-for': '203.0.113.5, 10.0.0.1', 'x-real-ip': '10.0.0.2' });
    expect(getClientIp(h, '127.0.0.1')).toBe('203.0.113.5');
  });

  test('getClientIp falls back to socket address', () => {
    expect(getClientIp(new Headers(), '127.0.0.1')).toBe('127.0.0.1');
  });
});
