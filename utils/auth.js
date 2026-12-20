const crypto = require('crypto');

const CLIENT_COOKIE_NAME = 'reso_client_session';
const ADMIN_COOKIE_NAME = 'reso_admin_session';

const ALLOWED_APPEAL_STATUSES = [
  'Зарегистрировано',
  'В работе',
  'На экспертизе',
  'Требует уточнения',
  'Рассмотрено',
  'Отклонено'
];

/**
 * Возвращает секрет для подписи сессионных cookie.
 */
function getSessionSecret() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  const seed = process.env.DB_PASSWORD || process.env.ADMIN_PASSWORD || 'reso-med-perm-2026';
  return crypto.createHash('sha256').update(`reso-med-session:${seed}`).digest('hex');
}

/**
 * Хэширует пароль с помощью scrypt и случайной соли.
 */
function hashPassword(password) {
  const raw = String(password || '');
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(raw, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

/**
 * Проверяет пароль по сохранённому хэшу scrypt.
 */
function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;

  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  try {
    const actual = crypto.scryptSync(String(password || ''), salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/**
 * Подписывает полезную нагрузку сессии (HMAC-SHA256).
 */
function signSessionToken(payload, maxAgeSeconds = 60 * 60 * 24 * 7) {
  const exp = Math.floor(Date.now() / 1000) + maxAgeSeconds;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

/**
 * Проверяет подпись и срок действия токена сессии.
 */
function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const body = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!body || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!decoded || typeof decoded.exp !== 'number') return null;
    if (decoded.exp <= Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

/**
 * Разбирает заголовок Cookie запроса.
 */
function parseCookies(req) {
  const header = req && req.headers ? req.headers.cookie : '';
  const cookies = {};
  if (!header) return cookies;

  header.split(';').forEach((part) => {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) return;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) return;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  });

  return cookies;
}

function isHttpsRequest(req) {
  if (!req) return false;
  if (req.secure) return true;
  const proto = req.headers && req.headers['x-forwarded-proto'];
  return String(proto || '').toLowerCase().includes('https');
}

function setSessionCookie(res, req, cookieName, payload, maxAgeSeconds = 60 * 60 * 24 * 7) {
  const token = signSessionToken(payload, maxAgeSeconds);
  const parts = [
    `${cookieName}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res, req, cookieName) {
  const parts = [
    `${cookieName}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function getClientSession(req) {
  const cookies = parseCookies(req);
  const payload = verifySessionToken(cookies[CLIENT_COOKIE_NAME]);
  if (!payload || payload.type !== 'client' || !payload.clientId) return null;
  return payload;
}

function getAdminSession(req) {
  const cookies = parseCookies(req);
  const payload = verifySessionToken(cookies[ADMIN_COOKIE_NAME]);
  if (!payload || payload.type !== 'admin' || !payload.adminId) return null;
  return payload;
}

module.exports = {
  CLIENT_COOKIE_NAME,
  ADMIN_COOKIE_NAME,
  ALLOWED_APPEAL_STATUSES,
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  setSessionCookie,
  clearSessionCookie,
  getClientSession,
  getAdminSession
};
