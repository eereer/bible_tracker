import crypto from 'node:crypto';

const SCRYPT_N = 32768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const SALT_BYTES = 16;

const COMMON_BREACHED_PASSWORDS = new Set([
  '1234567890',
  '12345678901',
  '123456789012',
  '0000000000',
  '1111111111',
  'password123',
  'password1234',
  'password12345',
  'password!1',
  'qwerty1234',
  'qwerty12345',
  'qwertyuiop',
  'letmein123',
  'letmein1234',
  'admin12345',
  'admin123456',
  'welcome123',
  'welcome1234',
  'iloveyou123',
  'abc1234567',
  'baseball12',
  'football12',
  'sunshine12',
  'princess12',
  'bible12345',
  'bibletracker',
  'jesus12345',
  'jesuslovesme',
  'christian123',
  'trustno123',
  'changeme12',
  'passw0rd123',
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  return normalized.length >= 3 && normalized.length <= 254 && EMAIL_REGEX.test(normalized);
}

export function validatePasswordPolicy(
  password: string,
  email?: string
): { valid: boolean; error?: string } {
  if (typeof password !== 'string' || password.length < 10) {
    return { valid: false, error: 'Password must be at least 10 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password must be 128 characters or fewer.' };
  }
  if (password.trim().length === 0) {
    return { valid: false, error: 'Password cannot be only whitespace.' };
  }

  const lower = password.toLowerCase();
  if (COMMON_BREACHED_PASSWORDS.has(lower)) {
    return {
      valid: false,
      error: 'This password is on a common breach list. Please choose a stronger, unique password.',
    };
  }

  if (email) {
    const normalizedEmail = normalizeEmail(email);
    const localPart = normalizedEmail.split('@')[0] ?? '';
    if (lower === normalizedEmail || (localPart.length >= 4 && lower.includes(localPart))) {
      return {
        valid: false,
        error: 'Password cannot contain your email address.',
      };
    }
  }

  return { valid: true };
}

export interface BreachCheckResult {
  breached: boolean;
  count: number;
  checked: boolean;
}

export async function checkPasswordBreached(
  password: string,
  options: { enabled?: boolean; fetchFn?: typeof fetch } = {}
): Promise<BreachCheckResult> {
  if (options.enabled === false) {
    return { breached: false, count: 0, checked: false };
  }

  const fetchImpl = options.fetchFn ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return { breached: false, count: 0, checked: false };
  }

  const sha1 = crypto.createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);

  try {
    const response = await fetchImpl(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: {
        'Add-Padding': 'true',
        'User-Agent': 'Selah-Bible-Tracker/1.0',
      },
      signal: AbortSignal.timeout(3500),
    });

    if (!response.ok) {
      return { breached: false, count: 0, checked: false };
    }

    const body = await response.text();
    const lines = body.split(/\r?\n/);
    for (const line of lines) {
      const sepIdx = line.indexOf(':');
      if (sepIdx === -1) continue;
      const lineSuffix = line.slice(0, sepIdx).trim().toUpperCase();
      if (lineSuffix === suffix) {
        const count = Number.parseInt(line.slice(sepIdx + 1).trim(), 10);
        if (Number.isFinite(count) && count > 0) {
          return { breached: true, count, checked: true };
        }
        return { breached: false, count: 0, checked: true };
      }
    }

    return { breached: false, count: 0, checked: true };
  } catch {
    // Fail open on external network timeout so registration remains available offline
    return { breached: false, count: 0, checked: false };
  }
}

function applyPepper(password: string, pepper?: string): string | Buffer {
  if (!pepper) return password;
  return crypto.createHmac('sha256', pepper).update(password, 'utf8').digest();
}

function deriveScrypt(
  input: string | Buffer,
  salt: Buffer,
  N: number,
  r: number,
  p: number,
  keylen: number
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(input, salt, keylen, { N, r, p, maxmem: SCRYPT_MAXMEM }, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string, pepper?: string): Promise<string> {
  const salt = crypto.randomBytes(SALT_BYTES);
  const input = applyPepper(password, pepper);
  const derived = await deriveScrypt(input, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P, SCRYPT_KEYLEN);
  return `scrypt$N=${SCRYPT_N},r=${SCRYPT_R},p=${SCRYPT_P}$${salt.toString('base64')}$${derived.toString('base64')}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string,
  pepper?: string
): Promise<boolean> {
  try {
    const parts = storedHash.split('$');
    if (parts.length !== 4 || parts[0] !== 'scrypt') return false;

    const paramParts = Object.fromEntries(
      parts[1].split(',').map((kv) => {
        const [k, v] = kv.split('=');
        return [k, Number(v)];
      })
    );

    const N = paramParts.N;
    const r = paramParts.r;
    const p = paramParts.p;
    if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) {
      return false;
    }

    const salt = Buffer.from(parts[2], 'base64');
    const expected = Buffer.from(parts[3], 'base64');
    if (salt.length === 0 || expected.length === 0) return false;

    const input = applyPepper(password, pepper);
    const derived = await deriveScrypt(input, salt, N, r, p, expected.length);
    if (derived.length !== expected.length) return false;

    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export async function createDummyHash(pepper?: string): Promise<string> {
  return hashPassword('Selah-Dummy-Timing-Guard-Value-9f3c', pepper);
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}
