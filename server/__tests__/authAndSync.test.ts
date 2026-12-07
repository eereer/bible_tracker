import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppServer } from '../app.js';
import { openDatabase } from '../db.js';

const LEAKED_PASSWORD = 'Leaked-Password-In-HIBP-99!';
const STRONG_PASSWORD = 'Cedar-Olive-Psalm23-Strong!';
const SECOND_STRONG_PASSWORD = 'Jordan-River-Grace-8842!';

function makeMockHibpFetch(): typeof fetch {
  const leakedSha1 = crypto
    .createHash('sha1')
    .update(LEAKED_PASSWORD, 'utf8')
    .digest('hex')
    .toUpperCase();
  const leakedPrefix = leakedSha1.slice(0, 5);
  const leakedSuffix = leakedSha1.slice(5);

  return async (input) => {
    const url = String(input);
    if (url.endsWith(`/${leakedPrefix}`)) {
      return new Response(`${leakedSuffix}:157\r\n`, { status: 200 });
    }
    return new Response('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:0\r\n', { status: 200 });
  };
}

function extractCookie(res: Response): string {
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  return raw.split(';')[0];
}

describe('Auth & Progress Sync API', () => {
  const cleanups: (() => Promise<void>)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
  });

  async function startTestServer() {
    const db = openDatabase(':memory:');
    const server = createAppServer({
      db,
      pepper: 'unit-test-pepper',
      hibpEnabled: true,
      hibpFetch: makeMockHibpFetch(),
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });

    const address = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}`;

    cleanups.push(async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      db.close();
    });

    return { db, baseUrl };
  }

  it('rejects leaked passwords, hashes credentials & sessions, and syncs progress across logins', async () => {
    const { db, baseUrl } = await startTestServer();

    // 1. CSRF header enforcement
    const csrfFail = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'reader@example.com', password: STRONG_PASSWORD }),
    });
    expect(csrfFail.status).toBe(403);

    // 2. Breached password rejected via HIBP mock
    const breachRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SelahApp',
      },
      body: JSON.stringify({ email: 'reader@example.com', password: LEAKED_PASSWORD }),
    });
    expect(breachRes.status).toBe(400);
    const breachBody = (await breachRes.json()) as { code?: string; error: string };
    expect(breachBody.code).toBe('PASSWORD_BREACHED');

    const userCountAfterBreach = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as {
      cnt: number;
    };
    expect(userCountAfterBreach.cnt).toBe(0);

    // 3. Register with strong password + initial guest state migration
    const initialState = {
      version: 1,
      readChapters: { 'gen:1': '2026-12-06', 'gen:2': '2026-12-06' },
      dailyGoal: { chaptersPerDay: 4, minutesPerDay: 16 },
      plans: [],
      activePlanId: null,
      translation: 'ESV',
      theme: 'light',
    };

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SelahApp',
      },
      body: JSON.stringify({
        email: 'Reader@Example.com',
        displayName: 'Hannah',
        password: STRONG_PASSWORD,
        initialState,
      }),
    });
    expect(regRes.status).toBe(201);
    const setCookieHeader = regRes.headers.get('set-cookie') ?? '';
    expect(setCookieHeader).toContain('HttpOnly');
    expect(setCookieHeader).toContain('SameSite=Lax');

    const cookie = extractCookie(regRes);
    const rawToken = decodeURIComponent(cookie.split('=')[1] ?? '');

    // Verify DB stores hashed password (not plaintext) and hashed session token (not raw cookie)
    const dbUser = db
      .prepare('SELECT email, password_hash FROM users WHERE email = ?')
      .get('reader@example.com') as { email: string; password_hash: string };
    expect(dbUser.email).toBe('reader@example.com');
    expect(dbUser.password_hash.startsWith('scrypt$N=32768,r=8,p=1$')).toBe(true);
    expect(dbUser.password_hash).not.toContain(STRONG_PASSWORD);

    const dbSession = db.prepare('SELECT token_hash FROM sessions').get() as { token_hash: string };
    expect(dbSession.token_hash).not.toBe(rawToken);
    expect(dbSession.token_hash).toMatch(/^[a-f0-9]{64}$/);

    // 4. Duplicate registration returns 409
    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SelahApp',
      },
      body: JSON.stringify({
        email: 'reader@example.com',
        password: STRONG_PASSWORD,
      }),
    });
    expect(dupRes.status).toBe(409);

    // 5. Fetch & update state on server
    const stateRes1 = await fetch(`${baseUrl}/api/state`, {
      headers: { Cookie: cookie },
    });
    expect(stateRes1.status).toBe(200);
    const stateBody1 = (await stateRes1.json()) as { state: typeof initialState };
    expect(stateBody1.state.readChapters).toEqual({ 'gen:1': '2026-12-06', 'gen:2': '2026-12-06' });

    const updatedState = {
      ...initialState,
      readChapters: { ...initialState.readChapters, 'jhn:1': '2026-12-06' },
    };
    const putRes = await fetch(`${baseUrl}/api/state`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SelahApp',
        Cookie: cookie,
      },
      body: JSON.stringify({ state: updatedState }),
    });
    expect(putRes.status).toBe(200);

    // 6. Logout and verify session is revoked
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { 'X-Requested-With': 'SelahApp', Cookie: cookie },
    });
    expect(logoutRes.status).toBe(200);

    const unauthState = await fetch(`${baseUrl}/api/state`, {
      headers: { Cookie: cookie },
    });
    expect(unauthState.status).toBe(401);

    // 7. Wrong password returns 401
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SelahApp',
      },
      body: JSON.stringify({ email: 'reader@example.com', password: 'Wrong-Password-99!' }),
    });
    expect(badLogin.status).toBe(401);

    // 8. Re-login restores saved state
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SelahApp',
      },
      body: JSON.stringify({ email: 'reader@example.com', password: STRONG_PASSWORD }),
    });
    expect(loginRes.status).toBe(200);
    const cookie2 = extractCookie(loginRes);

    const restoredRes = await fetch(`${baseUrl}/api/state`, {
      headers: { Cookie: cookie2 },
    });
    const restoredBody = (await restoredRes.json()) as { state: typeof updatedState };
    expect(restoredBody.state.readChapters['jhn:1']).toBe('2026-12-06');

    // 9. Password change rejects leaked password, accepts strong password, and rotates session
    const pwdBreachRes = await fetch(`${baseUrl}/api/auth/password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SelahApp',
        Cookie: cookie2,
      },
      body: JSON.stringify({
        currentPassword: STRONG_PASSWORD,
        newPassword: LEAKED_PASSWORD,
      }),
    });
    expect(pwdBreachRes.status).toBe(400);

    const pwdOkRes = await fetch(`${baseUrl}/api/auth/password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SelahApp',
        Cookie: cookie2,
      },
      body: JSON.stringify({
        currentPassword: STRONG_PASSWORD,
        newPassword: SECOND_STRONG_PASSWORD,
      }),
    });
    expect(pwdOkRes.status).toBe(200);
    const cookie3 = extractCookie(pwdOkRes);
    expect(cookie3).not.toBe(cookie2);

    // Old session cookie2 is now revoked
    const staleRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookie2 },
    });
    const staleBody = (await staleRes.json()) as { user: unknown };
    expect(staleBody.user).toBeNull();

    // New session cookie3 is valid
    const freshRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookie3 },
    });
    const freshBody = (await freshRes.json()) as { user: { email: string } | null };
    expect(freshBody.user?.email).toBe('reader@example.com');
  });

  it('rate-limits repeated failed logins with HTTP 429', async () => {
    const { baseUrl } = await startTestServer();

    for (let i = 0; i < 10; i += 1) {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'SelahApp',
        },
        body: JSON.stringify({ email: 'nobody@example.com', password: 'SomePassword123!' }),
      });
      expect(res.status).toBe(401);
    }

    const limitedRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SelahApp',
      },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'SomePassword123!' }),
    });
    expect(limitedRes.status).toBe(429);
    expect(limitedRes.headers.get('retry-after')).toBeTruthy();
  });
});
