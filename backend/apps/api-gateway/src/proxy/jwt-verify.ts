import { createHmac, timingSafeEqual } from 'node:crypto';
import type { JwtPayload } from '@app/contracts/roles.js';

export interface JwtVerifyOptions {
  issuer?: string;
  audience?: string;
  clockToleranceSec?: number;
  nowSec?: number;
}

export class JwtVerificationError extends Error {}

function decodeJsonSegment(segment: string): Record<string, unknown> {
  const decoded = Buffer.from(segment, 'base64url').toString('utf8');
  const parsed = JSON.parse(decoded) as unknown;
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new JwtVerificationError('Malformed JWT segment');
  }
  return parsed as Record<string, unknown>;
}

export function verifyHs256Jwt(
  token: string,
  secret: string,
  options: JwtVerifyOptions = {},
): JwtPayload {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    throw new JwtVerificationError('Malformed token');
  }
  const [encodedHeader, encodedPayload, encodedSignature] = parts;

  let header: Record<string, unknown>;
  let payload: Record<string, unknown>;
  try {
    header = decodeJsonSegment(encodedHeader);
    payload = decodeJsonSegment(encodedPayload);
  } catch {
    throw new JwtVerificationError('Malformed token');
  }

  if (header.alg !== 'HS256') {
    throw new JwtVerificationError('Unsupported token algorithm');
  }

  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const expected = createHmac('sha256', secret).update(signingInput).digest();
  const actual = Buffer.from(encodedSignature, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    throw new JwtVerificationError('Invalid token signature');
  }

  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  const tolerance = options.clockToleranceSec ?? 0;

  const exp = payload.exp;
  if (typeof exp !== 'number' || !Number.isFinite(exp)) {
    throw new JwtVerificationError('Token has no expiration');
  }
  if (nowSec - tolerance >= exp) {
    throw new JwtVerificationError('Token expired');
  }

  if (typeof payload.nbf === 'number' && nowSec + tolerance < payload.nbf) {
    throw new JwtVerificationError('Token not yet valid');
  }

  if (options.issuer && payload.iss !== options.issuer) {
    throw new JwtVerificationError('Invalid token issuer');
  }

  if (options.audience) {
    const aud = payload.aud;
    const audiences = Array.isArray(aud) ? aud : [aud];
    if (!audiences.includes(options.audience)) {
      throw new JwtVerificationError('Invalid token audience');
    }
  }

  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    throw new JwtVerificationError('Token has no subject');
  }

  return payload as unknown as JwtPayload;
}

export function extractBearerToken(authorizationHeader: string | undefined): string | null {
  if (!authorizationHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authorizationHeader.trim());
  return match ? match[1].trim() : null;
}
