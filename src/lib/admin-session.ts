import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';

export const adminCookieName = 'twa_admin_session';
const sessionDurationSeconds = 60 * 60 * 8;

function sessionSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) throw new Error('Set ADMIN_SESSION_SECRET to enable admin sessions.');
  return secret;
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

export function validateAdminCredentials(username: string, password: string) {
  const expectedUsername = process.env.ADMIN_USERNAME;
  const expectedPassword = process.env.ADMIN_PASSWORD;
  if (!expectedUsername || !expectedPassword) {
    throw new Error('Set ADMIN_USERNAME and ADMIN_PASSWORD to enable admin access.');
  }
  const usernameMatches = safeEqual(username, expectedUsername);
  const passwordMatches = safeEqual(password, expectedPassword);
  return usernameMatches && passwordMatches;
}

export function createAdminSession() {
  const expiresAt = Math.floor(Date.now() / 1000) + sessionDurationSeconds;
  const value = String(expiresAt);
  const signature = createHmac('sha256', sessionSecret()).update(value).digest('hex');
  return { token: `${value}.${signature}`, maxAge: sessionDurationSeconds };
}

export function hasAdminSession(request: NextRequest) {
  try {
    const token = request.cookies.get(adminCookieName)?.value;
    if (!token) return false;
    const separator = token.indexOf('.');
    if (separator < 1) return false;
    const expiresAt = token.slice(0, separator);
    if (!/^\d+$/.test(expiresAt) || Number(expiresAt) <= Math.floor(Date.now() / 1000)) return false;
    const signature = token.slice(separator + 1);
    const expected = createHmac('sha256', sessionSecret()).update(expiresAt).digest('hex');
    return safeEqual(signature, expected);
  } catch {
    return false;
  }
}
