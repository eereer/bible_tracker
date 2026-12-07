import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { TrackerRepository, type SafeUser } from './db.js';
import { RateLimiter } from './rateLimit.js';
import {
  checkPasswordBreached,
  createDummyHash,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  isValidEmail,
  normalizeEmail,
  validatePasswordPolicy,
  verifyPassword,
} from './security.js';

export interface AppServerOptions {
  db: DatabaseSync;
  pepper?: string;
  hibpEnabled?: boolean;
  hibpFetch?: typeof fetch;
  staticDir?: string;
  trustProxy?: boolean;
  cookieSecure?: boolean;
  allowedOrigin?: string;
}

const SESSION_COOKIE_NAME = 'selah_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const AUTH_BODY_LIMIT = 8 * 1024;
const STATE_BODY_LIMIT = 1024 * 1024;
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string
  ) {
    super(message);
  }
}

function setSecurityHeaders(res: http.ServerResponse, isApi: boolean): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (isApi) {
    res.setHeader('Cache-Control', 'no-store');
  }
}

function sendJson(res: http.ServerResponse, status: number, data: unknown): void {
  const payload = JSON.stringify(data);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(payload);
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function shouldUseSecureCookie(
  req: http.IncomingMessage,
  options: AppServerOptions
): boolean {
  if (options.cookieSecure) return true;
  if (options.trustProxy) {
    const proto = req.headers['x-forwarded-proto'];
    if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') {
      return true;
    }
  }
  return false;
}

function buildSessionCookie(
  token: string,
  maxAgeSec: number,
  secure: boolean
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function getClientIp(req: http.IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
      return forwarded.split(',')[0].trim();
    }
  }
  return req.socket.remoteAddress ?? 'unknown';
}

function verifyCsrf(
  req: http.IncomingMessage,
  allowedOrigin?: string
): { ok: boolean; error?: string } {
  const requestedWith = req.headers['x-requested-with'];
  if (requestedWith !== 'SelahApp') {
    return { ok: false, error: 'Missing required CSRF header.' };
  }

  const origin = req.headers.origin;
  if (origin) {
    try {
      const originUrl = new URL(origin);
      if (allowedOrigin) {
        const expectedOrigin = new URL(allowedOrigin);
        if (originUrl.origin !== expectedOrigin.origin) {
          return { ok: false, error: 'Origin mismatch.' };
        }
      } else if (req.headers.host && originUrl.host !== req.headers.host) {
        return { ok: false, error: 'Origin host mismatch.' };
      }
    } catch {
      return { ok: false, error: 'Invalid Origin header.' };
    }
  }

  return { ok: true };
}

async function readJsonBody(
  req: http.IncomingMessage,
  maxBytes: number
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        settled = true;
        reject(new HttpError(413, 'Request payload too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new HttpError(400, 'Expected a JSON object body.'));
          return;
        }
        resolve(parsed as Record<string, unknown>);
      } catch {
        reject(new HttpError(400, 'Malformed JSON payload.'));
      }
    });

    req.on('error', () => {
      if (settled) return;
      settled = true;
      reject(new HttpError(400, 'Failed to read request body.'));
    });
  });
}

function isValidTrackerStateShape(raw: unknown): raw is Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const obj = raw as Record<string, unknown>;
  if (!obj.readChapters || typeof obj.readChapters !== 'object' || Array.isArray(obj.readChapters)) {
    return false;
  }
  if (!obj.dailyGoal || typeof obj.dailyGoal !== 'object' || Array.isArray(obj.dailyGoal)) {
    return false;
  }
  if (!Array.isArray(obj.plans)) return false;
  if (typeof obj.translation !== 'string') return false;
  if (obj.theme !== 'light' && obj.theme !== 'dark') return false;
  return true;
}

function hasMeaningfulState(raw: Record<string, unknown>): boolean {
  const readCount = Object.keys(raw.readChapters as Record<string, unknown>).length;
  const plansCount = (raw.plans as unknown[]).length;
  return readCount > 0 || plansCount > 0;
}

function serveStaticFile(
  res: http.ServerResponse,
  staticDir: string,
  pathname: string
): boolean {
  const resolvedRoot = path.resolve(staticDir);
  if (!fs.existsSync(resolvedRoot)) return false;

  const cleanPath = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
  const relative = cleanPath.replace(/^\/+/, '');
  let candidate = path.resolve(resolvedRoot, relative);

  if (candidate !== resolvedRoot && !candidate.startsWith(resolvedRoot + path.sep)) {
    return false;
  }

  if (!fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
    // SPA history fallback for routes without extensions
    if (path.extname(relative)) {
      return false;
    }
    candidate = path.join(resolvedRoot, 'index.html');
    if (!fs.existsSync(candidate)) return false;
  }

  const ext = path.extname(candidate).toLowerCase();
  const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
  res.statusCode = 200;
  res.setHeader('Content-Type', mime);
  if (relative.startsWith('assets/')) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } else {
    res.setHeader('Cache-Control', 'no-cache');
  }

  fs.createReadStream(candidate).pipe(res);
  return true;
}

export function createAppServer(options: AppServerOptions): http.Server {
  const repo = new TrackerRepository(options.db);
  const limiter = new RateLimiter();
  const trustProxy = Boolean(options.trustProxy);
  const hibpEnabled = options.hibpEnabled !== false;

  const dummyHashPromise = createDummyHash(options.pepper);

  const issueSession = (
    user: SafeUser,
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): string => {
    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const now = Date.now();
    const createdAt = new Date(now).toISOString();
    const expiresAt = new Date(now + SESSION_TTL_MS).toISOString();
    const sessionId = crypto.randomUUID();
    const userAgent = String(req.headers['user-agent'] ?? '').slice(0, 200);

    repo.createSession({
      id: sessionId,
      userId: user.id,
      tokenHash,
      createdAt,
      expiresAt,
      userAgent,
    });

    res.setHeader(
      'Set-Cookie',
      buildSessionCookie(rawToken, Math.floor(SESSION_TTL_MS / 1000), shouldUseSecureCookie(req, options))
    );

    return sessionId;
  };

  const getAuthenticatedSession = (req: http.IncomingMessage) => {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    if (!rawToken) return null;
    const tokenHash = hashSessionToken(rawToken);
    const nowIso = new Date().toISOString();
    const session = repo.findSessionWithUser(tokenHash, nowIso);
    if (session) {
      repo.touchSession(session.sessionId, nowIso);
    }
    return { session, tokenHash };
  };

  const enforceRateLimit = (
    res: http.ServerResponse,
    key: string,
    limit: number,
    windowMs: number
  ): void => {
    const result = limiter.consume(key, limit, windowMs);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      throw new HttpError(
        429,
        `Too many attempts. Please try again in ${result.retryAfterSec} seconds.`,
        'RATE_LIMITED'
      );
    }
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const pathname = url.pathname;
    const method = (req.method ?? 'GET').toUpperCase();
    const isApi = pathname.startsWith('/api/');

    setSecurityHeaders(res, isApi);

    try {
      if (!isApi) {
        if ((method === 'GET' || method === 'HEAD') && options.staticDir) {
          if (serveStaticFile(res, options.staticDir, pathname)) {
            return;
          }
        }
        sendJson(res, 404, { error: 'Not found.' });
        return;
      }

      if (method === 'POST' || method === 'PUT' || method === 'DELETE') {
        const csrf = verifyCsrf(req, options.allowedOrigin);
        if (!csrf.ok) {
          throw new HttpError(403, csrf.error ?? 'Forbidden.');
        }
      }

      // 1. Health check
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, { ok: true, hibpCheckEnabled: hibpEnabled });
        return;
      }

      // 2. Current session user
      if (method === 'GET' && pathname === '/api/auth/me') {
        const auth = getAuthenticatedSession(req);
        sendJson(res, 200, { user: auth?.session?.user ?? null });
        return;
      }

      // 3. Register new account
      if (method === 'POST' && pathname === '/api/auth/register') {
        const ip = getClientIp(req, trustProxy);
        enforceRateLimit(res, `reg:${ip}`, 6, FIFTEEN_MINUTES_MS);

        const body = await readJsonBody(req, STATE_BODY_LIMIT);
        const rawEmail = typeof body.email === 'string' ? body.email : '';
        const password = typeof body.password === 'string' ? body.password : '';
        const rawDisplayName = typeof body.displayName === 'string' ? body.displayName.trim() : '';

        if (!isValidEmail(rawEmail)) {
          throw new HttpError(400, 'Please enter a valid email address.');
        }
        const email = normalizeEmail(rawEmail);
        const displayName = rawDisplayName.slice(0, 60) || email.split('@')[0];

        const policy = validatePasswordPolicy(password, email);
        if (!policy.valid) {
          throw new HttpError(400, policy.error ?? 'Password does not meet security requirements.');
        }

        const breach = await checkPasswordBreached(password, {
          enabled: hibpEnabled,
          fetchFn: options.hibpFetch,
        });
        if (breach.breached) {
          throw new HttpError(
            400,
            `This password has appeared in ${breach.count.toLocaleString()} known data breaches. Please choose a different, unique password.`,
            'PASSWORD_BREACHED'
          );
        }

        if (repo.findUserAuthByEmail(email)) {
          throw new HttpError(409, 'An account with this email already exists.');
        }

        const passwordHash = await hashPassword(password, options.pepper);
        const nowIso = new Date().toISOString();
        const user = repo.createUser({
          id: crypto.randomUUID(),
          email,
          displayName,
          passwordHash,
          createdAt: nowIso,
        });

        if (isValidTrackerStateShape(body.initialState) && hasMeaningfulState(body.initialState)) {
          repo.upsertUserProgress(user.id, JSON.stringify(body.initialState), nowIso);
        }

        issueSession(user, req, res);
        sendJson(res, 201, { user });
        return;
      }

      // 4. Login
      if (method === 'POST' && pathname === '/api/auth/login') {
        const ip = getClientIp(req, trustProxy);
        enforceRateLimit(res, `login-ip:${ip}`, 10, FIFTEEN_MINUTES_MS);

        const body = await readJsonBody(req, AUTH_BODY_LIMIT);
        const rawEmail = typeof body.email === 'string' ? body.email : '';
        const password = typeof body.password === 'string' ? body.password : '';

        if (!isValidEmail(rawEmail) || password.length === 0) {
          throw new HttpError(400, 'Please provide both email and password.');
        }

        const email = normalizeEmail(rawEmail);
        enforceRateLimit(res, `login-email:${email}`, 10, FIFTEEN_MINUTES_MS);

        const record = repo.findUserAuthByEmail(email);
        const hashToCheck = record ? record.passwordHash : await dummyHashPromise;
        const ok = await verifyPassword(password, hashToCheck, options.pepper);

        if (!record || !ok) {
          throw new HttpError(401, 'Invalid email or password.');
        }

        const safeUser: SafeUser = {
          id: record.id,
          email: record.email,
          displayName: record.displayName,
          createdAt: record.createdAt,
        };

        issueSession(safeUser, req, res);
        const progress = repo.getUserProgress(safeUser.id);
        sendJson(res, 200, {
          user: safeUser,
          hasSavedState: Boolean(progress),
        });
        return;
      }

      // 5. Logout current session
      if (method === 'POST' && pathname === '/api/auth/logout') {
        const cookies = parseCookies(req.headers.cookie);
        const rawToken = cookies[SESSION_COOKIE_NAME];
        if (rawToken) {
          repo.deleteSessionByTokenHash(hashSessionToken(rawToken));
        }
        res.setHeader(
          'Set-Cookie',
          buildSessionCookie('', 0, shouldUseSecureCookie(req, options))
        );
        sendJson(res, 200, { ok: true });
        return;
      }

      // 6. Logout all sessions
      if (method === 'POST' && pathname === '/api/auth/logout-all') {
        const auth = getAuthenticatedSession(req);
        if (!auth?.session) {
          throw new HttpError(401, 'Authentication required.');
        }
        repo.deleteAllUserSessions(auth.session.user.id);
        res.setHeader(
          'Set-Cookie',
          buildSessionCookie('', 0, shouldUseSecureCookie(req, options))
        );
        sendJson(res, 200, { ok: true });
        return;
      }

      // 7. Change password (rotates session & revokes others)
      if (method === 'POST' && pathname === '/api/auth/password') {
        const ip = getClientIp(req, trustProxy);
        enforceRateLimit(res, `pwd:${ip}`, 6, FIFTEEN_MINUTES_MS);

        const auth = getAuthenticatedSession(req);
        if (!auth?.session) {
          throw new HttpError(401, 'Authentication required.');
        }

        const body = await readJsonBody(req, AUTH_BODY_LIMIT);
        const currentPassword =
          typeof body.currentPassword === 'string' ? body.currentPassword : '';
        const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

        const userAuth = repo.findUserAuthByEmail(auth.session.user.email);
        if (!userAuth) {
          throw new HttpError(401, 'Authentication required.');
        }

        const validCurrent = await verifyPassword(
          currentPassword,
          userAuth.passwordHash,
          options.pepper
        );
        if (!validCurrent) {
          throw new HttpError(401, 'Current password is incorrect.');
        }

        const policy = validatePasswordPolicy(newPassword, userAuth.email);
        if (!policy.valid) {
          throw new HttpError(400, policy.error ?? 'New password does not meet requirements.');
        }

        const breach = await checkPasswordBreached(newPassword, {
          enabled: hibpEnabled,
          fetchFn: options.hibpFetch,
        });
        if (breach.breached) {
          throw new HttpError(
            400,
            `This password has appeared in ${breach.count.toLocaleString()} known data breaches. Please choose a different, unique password.`,
            'PASSWORD_BREACHED'
          );
        }

        const newHash = await hashPassword(newPassword, options.pepper);
        repo.updateUserPassword(userAuth.id, newHash);

        const newSessionId = issueSession(auth.session.user, req, res);
        repo.deleteOtherUserSessions(userAuth.id, newSessionId);

        sendJson(res, 200, { ok: true });
        return;
      }

      // 8. Fetch saved tracker state
      if (method === 'GET' && pathname === '/api/state') {
        const auth = getAuthenticatedSession(req);
        if (!auth?.session) {
          throw new HttpError(401, 'Authentication required.');
        }
        const record = repo.getUserProgress(auth.session.user.id);
        if (!record) {
          sendJson(res, 200, { state: null, updatedAt: null });
          return;
        }
        try {
          sendJson(res, 200, {
            state: JSON.parse(record.stateJson),
            updatedAt: record.updatedAt,
          });
        } catch {
          sendJson(res, 200, { state: null, updatedAt: null });
        }
        return;
      }

      // 9. Save tracker state
      if (method === 'PUT' && pathname === '/api/state') {
        const auth = getAuthenticatedSession(req);
        if (!auth?.session) {
          throw new HttpError(401, 'Authentication required.');
        }

        const body = await readJsonBody(req, STATE_BODY_LIMIT);
        const statePayload = body.state;
        if (!isValidTrackerStateShape(statePayload)) {
          throw new HttpError(400, 'Invalid tracker state payload.');
        }

        const updatedAt = new Date().toISOString();
        repo.upsertUserProgress(
          auth.session.user.id,
          JSON.stringify(statePayload),
          updatedAt
        );
        sendJson(res, 200, { ok: true, updatedAt });
        return;
      }

      throw new HttpError(404, 'API endpoint not found.');
    } catch (err) {
      if (err instanceof HttpError) {
        sendJson(res, err.status, {
          error: err.message,
          ...(err.code ? { code: err.code } : {}),
        });
        return;
      }
      sendJson(res, 500, { error: 'Internal server error.' });
    }
  });

  return server;
}
