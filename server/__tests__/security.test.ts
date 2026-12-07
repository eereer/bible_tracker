import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  checkPasswordBreached,
  hashPassword,
  hashSessionToken,
  validatePasswordPolicy,
  verifyPassword,
} from '../security.js';

describe('Backend Security Primitives', () => {
  it('hashes passwords with unique salts, scrypt parameters, and optional pepper', async () => {
    const pepper = 'test-pepper-secret';
    const hash1 = await hashPassword('Correct-Horse-Battery-99!', pepper);
    const hash2 = await hashPassword('Correct-Horse-Battery-99!', pepper);

    expect(hash1).toMatch(/^scrypt\$N=32768,r=8,p=1\$[^$]+\$[^$]+$/);
    expect(hash1).not.toBe(hash2);
    expect(hash1).not.toContain('Correct-Horse-Battery-99!');

    await expect(verifyPassword('Correct-Horse-Battery-99!', hash1, pepper)).resolves.toBe(true);
    await expect(verifyPassword('Wrong-Password-Here-11!', hash1, pepper)).resolves.toBe(false);
    await expect(verifyPassword('Correct-Horse-Battery-99!', hash1, 'wrong-pepper')).resolves.toBe(
      false
    );
  });

  it('enforces password policy and local breach blocklist', () => {
    expect(validatePasswordPolicy('short123', 'user@example.com').valid).toBe(false);
    expect(validatePasswordPolicy('          ', 'user@example.com').valid).toBe(false);
    expect(validatePasswordPolicy('password1234', 'user@example.com').valid).toBe(false);
    expect(validatePasswordPolicy('My-johnathan-pass!', 'johnathan@example.com').valid).toBe(false);
    expect(validatePasswordPolicy('SelaH-Read-2026-Strong!', 'reader@example.com').valid).toBe(
      true
    );
  });

  it('checks HIBP k-anonymity API sending only the 5-char SHA-1 prefix', async () => {
    const samplePwd = 'Unique-Leaked-Test-Pass-2026!';
    const sha1 = crypto.createHash('sha1').update(samplePwd, 'utf8').digest('hex').toUpperCase();
    const expectedPrefix = sha1.slice(0, 5);
    const expectedSuffix = sha1.slice(5);

    let requestedUrl = '';
    const leakedFetch: typeof fetch = async (input) => {
      requestedUrl = String(input);
      const body = [
        '00000000000000000000000000000000000:0',
        `${expectedSuffix}:42`,
        'FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:0',
      ].join('\r\n');
      return new Response(body, { status: 200 });
    };

    const leakedRes = await checkPasswordBreached(samplePwd, { fetchFn: leakedFetch });
    expect(requestedUrl).toBe(`https://api.pwnedpasswords.com/range/${expectedPrefix}`);
    expect(requestedUrl).not.toContain(expectedSuffix);
    expect(leakedRes).toEqual({ breached: true, count: 42, checked: true });

    // Padded ':0' count must NOT trigger breach
    const paddedOnlyFetch: typeof fetch = async () =>
      new Response(`${expectedSuffix}:0\r\n`, { status: 200 });
    const cleanRes = await checkPasswordBreached(samplePwd, { fetchFn: paddedOnlyFetch });
    expect(cleanRes).toEqual({ breached: false, count: 0, checked: true });

    // Network failure fails open cleanly
    const failingFetch: typeof fetch = async () => {
      throw new Error('network down');
    };
    const fallbackRes = await checkPasswordBreached(samplePwd, { fetchFn: failingFetch });
    expect(fallbackRes).toEqual({ breached: false, count: 0, checked: false });
  });

  it('hashes session tokens deterministically with SHA-256', () => {
    const token = 'raw-session-token-example';
    const digest = hashSessionToken(token);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).not.toBe(token);
    expect(hashSessionToken(token)).toBe(digest);
  });
});
