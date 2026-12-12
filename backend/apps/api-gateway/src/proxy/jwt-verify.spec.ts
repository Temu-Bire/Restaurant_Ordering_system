import { createHmac } from 'node:crypto';
import { verifyHs256Jwt, JwtVerificationError, extractBearerToken } from './jwt-verify.js';

const SECRET = 'test-secret';

function sign(payload: Record<string, unknown>, secret = SECRET, header: Record<string, unknown> = { alg: 'HS256', typ: 'JWT' }): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const signingInput = `${encode(header)}.${encode(payload)}`;
  const signature = createHmac('sha256', secret).update(signingInput).digest('base64url');
  return `${signingInput}.${signature}`;
}

function validPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Math.floor(Date.now() / 1000);
  return {
    sub: 'user-1',
    email: 'cashier@example.com',
    globalRole: 'CASHIER',
    branchMemberships: [{ branchId: 'branch-a', role: 'CASHIER', isDefault: true }],
    iat: now,
    exp: now + 3600,
    ...overrides,
  };
}

describe('verifyHs256Jwt', () => {
  it('accepts a valid token', () => {
    const payload = verifyHs256Jwt(sign(validPayload()), SECRET);
    expect(payload.sub).toBe('user-1');
    expect(payload.globalRole).toBe('CASHIER');
  });

  it('rejects an expired token', () => {
    const now = Math.floor(Date.now() / 1000);
    expect(() => verifyHs256Jwt(sign(validPayload({ exp: now - 10 })), SECRET)).toThrow(JwtVerificationError);
  });

  it('rejects a token signed with the wrong secret', () => {
    expect(() => verifyHs256Jwt(sign(validPayload(), 'other-secret'), SECRET)).toThrow(JwtVerificationError);
  });

  it('rejects a tampered signature', () => {
    const token = sign(validPayload());
    const tampered = `${token.slice(0, -2)}aa`;
    expect(() => verifyHs256Jwt(tampered, SECRET)).toThrow(JwtVerificationError);
  });

  it('rejects alg=none tokens', () => {
    const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const unsigned = `${encode({ alg: 'none' })}.${encode(validPayload())}.`;
    expect(() => verifyHs256Jwt(unsigned, SECRET)).toThrow(JwtVerificationError);
  });

  it('rejects malformed tokens', () => {
    expect(() => verifyHs256Jwt('not-a-jwt', SECRET)).toThrow(JwtVerificationError);
    expect(() => verifyHs256Jwt('a.b', SECRET)).toThrow(JwtVerificationError);
    expect(() => verifyHs256Jwt('', SECRET)).toThrow(JwtVerificationError);
  });

  it('rejects a token without exp', () => {
    const payload = validPayload();
    delete payload.exp;
    expect(() => verifyHs256Jwt(sign(payload), SECRET)).toThrow(JwtVerificationError);
  });

  it('enforces issuer and audience only when configured', () => {
    const token = sign(validPayload({ iss: 'habesha-identity', aud: 'habesha-api' }));
    expect(() => verifyHs256Jwt(token, SECRET)).not.toThrow();
    expect(() =>
      verifyHs256Jwt(token, SECRET, { issuer: 'other', audience: 'habesha-api' }),
    ).toThrow(JwtVerificationError);
    expect(() =>
      verifyHs256Jwt(token, SECRET, { issuer: 'habesha-identity', audience: 'other-api' }),
    ).toThrow(JwtVerificationError);
    expect(() =>
      verifyHs256Jwt(token, SECRET, { issuer: 'habesha-identity', audience: 'habesha-api' }),
    ).not.toThrow();
  });

  it('rejects a token with a future nbf', () => {
    const now = Math.floor(Date.now() / 1000);
    expect(() => verifyHs256Jwt(sign(validPayload({ nbf: now + 600 })), SECRET)).toThrow(JwtVerificationError);
  });
});

describe('extractBearerToken', () => {
  it('extracts the token', () => {
    expect(extractBearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi');
    expect(extractBearerToken('bearer abc')).toBe('abc');
  });

  it('returns null for missing or non-bearer headers', () => {
    expect(extractBearerToken(undefined)).toBeNull();
    expect(extractBearerToken('Basic abc')).toBeNull();
    expect(extractBearerToken('')).toBeNull();
  });
});
