import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);

export const SESSION_COOKIE_NAME = 'nhipngay_session';
export const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60; // 30 days
export const USER_KEY_PREFIX = 'nhipngay:v2:user:';

function getSessionSecret() {
  if (process.env.AUTH_SECRET && process.env.AUTH_SECRET.trim()) {
    return process.env.AUTH_SECRET.trim();
  }
  if (process.env.SYNC_SECRET && process.env.SYNC_SECRET.trim()) {
    return `auth:${process.env.SYNC_SECRET.trim()}`;
  }
  const redisToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  if (redisToken) {
    return crypto.createHash('sha256').update(`nhipngay-session-v1:${redisToken}`).digest('hex');
  }
  return 'nhip-ngay-local-dev-secret-change-me';
}

export function normalizeUsername(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.length < 3 || trimmed.length > 64) return null;
  if (!/^[a-z0-9._@-]+$/.test(trimmed)) return null;
  return trimmed;
}

export function validatePassword(raw) {
  if (typeof raw !== 'string') return null;
  if (raw.length < 6 || raw.length > 128) return null;
  return raw;
}

export function sanitizeDisplayName(raw, fallbackUsername) {
  const cleaned = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ').slice(0, 48) : '';
  return cleaned || fallbackUsername;
}

export function buildUserRedisKey(normalizedUsername) {
  return `${USER_KEY_PREFIX}${normalizedUsername}`;
}

export function generateAccountWorkspaceKey() {
  return `nhipngay:v2:acc_${crypto.randomBytes(18).toString('hex')}`;
}

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, salt, 64);
  return `scrypt$${salt}$${Buffer.from(derived).toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  const derived = await scryptAsync(password, salt, 64);
  const actualBuf = Buffer.from(derived);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function signTokenPayload(payloadB64) {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
}

export function createSessionToken(user) {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    uid: user.id,
    u: user.username,
    name: user.displayName || user.username,
    wk: user.workspaceKey,
    iat: nowSec,
    exp: nowSec + SESSION_MAX_AGE_SEC
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signTokenPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payloadB64 || !sig) return null;

  const expectedSig = signTokenPayload(payloadB64);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload || typeof payload !== 'object') return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload.exp || Number(payload.exp) <= nowSec) return null;
    if (typeof payload.wk !== 'string' || !payload.wk.startsWith('nhipngay:v2:')) return null;
    if (typeof payload.u !== 'string' || !payload.u) return null;
    return payload;
  } catch (_) {
    return null;
  }
}

export function parseCookies(req) {
  const header = (req && req.headers && req.headers.cookie) || '';
  const map = {};
  if (!header || typeof header !== 'string') return map;
  header.split(';').forEach((part) => {
    const eq = part.indexOf('=');
    if (eq === -1) return;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) {
      try {
        map[k] = decodeURIComponent(v);
      } catch (_) {
        map[k] = v;
      }
    }
  });
  return map;
}

export function getAuthenticatedSession(req) {
  const cookies = parseCookies(req);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  return verifySessionToken(rawToken);
}

function isSecureRequest(req) {
  const proto = String((req && req.headers && req.headers['x-forwarded-proto']) || '').split(',')[0].trim();
  if (proto === 'https') return true;
  if (process.env.VERCEL === '1') return true;
  return false;
}

export function buildSetSessionCookieHeader(req, token) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_MAX_AGE_SEC}`
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearSessionCookieHeader(req) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}
