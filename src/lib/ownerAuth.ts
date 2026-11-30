import crypto from 'crypto';
import type { NextRequest } from 'next/server';

export const OWNER_COOKIE_NAME = 'carike_owner_session';
export const OWNER_SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

export function isPublicKptmFormEnabled(): boolean {
  return process.env.ENABLE_PUBLIC_KPTM_FORM === 'true';
}

export function getOwnerSecret(): string {
  return (process.env.OWNER_FORM_SECRET || '').trim();
}

export function verifyOwnerPassphrase(passphrase: string): boolean {
  const secret = getOwnerSecret();
  if (!secret || !passphrase) return false;

  const inputHash = crypto.createHash('sha256').update(passphrase).digest();
  const secretHash = crypto.createHash('sha256').update(secret).digest();
  return crypto.timingSafeEqual(inputHash, secretHash);
}

export function createOwnerSessionToken(): string | null {
  const secret = getOwnerSecret();
  if (!secret) return null;

  const issuedAt = Math.floor(Date.now() / 1000);
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`carike-owner-v1:${issuedAt}`)
    .digest('hex');

  return `${issuedAt}.${sig}`;
}

export function verifyOwnerSessionToken(token?: string): boolean {
  const secret = getOwnerSecret();
  if (!token || !secret) return false;

  const parts = token.split('.');
  if (parts.length !== 2) return false;

  const [issuedAtStr, sigHex] = parts;
  const issuedAt = Number.parseInt(issuedAtStr, 10);
  if (!Number.isFinite(issuedAt) || !/^\d+$/.test(issuedAtStr)) {
    return false;
  }

  const now = Math.floor(Date.now() / 1000);
  if (issuedAt > now + 60 || now - issuedAt > OWNER_SESSION_MAX_AGE_SEC) {
    return false;
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`carike-owner-v1:${issuedAt}`)
    .digest('hex');

  const sigBuf = Buffer.from(sigHex, 'utf8');
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  if (sigBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}

export function isOwnerAuthorized(request: NextRequest): boolean {
  if (isPublicKptmFormEnabled()) return true;
  const token = request.cookies.get(OWNER_COOKIE_NAME)?.value;
  return verifyOwnerSessionToken(token);
}
