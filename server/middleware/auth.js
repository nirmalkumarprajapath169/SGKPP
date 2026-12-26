import jwt from 'jsonwebtoken';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { User, Session } from '../models/index.js';
import { fail } from '../utils/errors.js';

const ACCESS_MS = 15 * 60 * 1000;
const CUSTOMER_REFRESH_MS = 180 * 24 * 60 * 60 * 1000;
const ADMIN_REFRESH_MS = 12 * 60 * 60 * 1000;
const digest = value => createHash('sha256').update(value).digest('hex');
const matches = (left, right) => {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) return false;
  return timingSafeEqual(Buffer.from(left), Buffer.from(right));
};

export function authMiddleware(config) {
  const accessCookie = { httpOnly: true, secure: config.production, sameSite: 'lax', path: '/' };
  const refreshCookie = { ...accessCookie, path: '/api' };
  const refreshName = config.refreshCookieName || `${config.cookieName}_refresh`;
  const sessionLifetime = role => role === 'admin' ? ADMIN_REFRESH_MS : CUSTOMER_REFRESH_MS;
  const setTokens = (res, user, sessionId, secret, lifetime) => {
    const token = jwt.sign({ sub: String(user._id), version: user.sessionVersion, role: user.role }, config.jwtSecret,
      { jwtid: sessionId, expiresIn: '15m', issuer: 'sgkpp', audience: 'sgkpp-web', algorithm: 'HS256' });
    res.cookie(config.cookieName, token, { ...accessCookie, maxAge: ACCESS_MS });
    res.cookie(refreshName, `${sessionId}.${secret}`, { ...refreshCookie, maxAge: lifetime });
  };
  const clear = res => {
    res.clearCookie(config.cookieName, accessCookie);
    res.clearCookie(refreshName, refreshCookie);
  };
  const issue = async (res, user) => {
    const sessionId = randomUUID(), secret = randomBytes(48).toString('base64url');
    const lifetime = sessionLifetime(user.role);
    await Session.create({ _id: sessionId, user: user._id, role: user.role, version: user.sessionVersion || 0,
      refreshTokenHash: digest(secret), expiresAt: new Date(Date.now() + lifetime) });
    setTokens(res, user, sessionId, secret, lifetime);
  };
  const renew = async (req, res) => {
    const session = await Session.findById(req.sessionId).select('+refreshTokenHash');
    if (!session || session.user.toString() !== String(req.user._id)) return false;
    const raw = req.cookies[refreshName] || '';
    const dot = raw.indexOf('.');
    const secret = dot > 0 && raw.slice(0, dot) === session.id ? raw.slice(dot + 1) : '';
    if (!matches(session.refreshTokenHash, digest(secret))) return false;
    const lifetime = sessionLifetime(req.user.role);
    session.role = req.user.role;
    session.version = req.user.sessionVersion || 0;
    session.expiresAt = new Date(Date.now() + lifetime);
    await session.save();
    setTokens(res, req.user, session.id, secret, lifetime);
    return true;
  };
  const requireAuth = async (req, res, next) => {
    let payload = null;
    try {
      payload = jwt.verify(req.cookies[config.cookieName] || '', config.jwtSecret,
        { issuer: 'sgkpp', audience: 'sgkpp-web', algorithms: ['HS256'] });
    } catch { /* use the refresh cookie below when possible */ }

    let session = payload?.jti ? await Session.findById(payload.jti).select('+refreshTokenHash') : null;
    let user = payload?.sub ? await User.findById(payload.sub).select('+sessionVersion') : null;
    const accessValid = Boolean(payload && session && user && session.user.toString() === String(user._id) &&
      session.expiresAt > new Date() && user.active && user.sessionVersion === payload.version &&
      (session.version == null || session.version === user.sessionVersion));

    if (!accessValid) {
      const raw = req.cookies[refreshName] || '';
      const dot = raw.indexOf('.');
      const sessionId = dot > 0 ? raw.slice(0, dot) : '';
      const secret = dot > 0 ? raw.slice(dot + 1) : '';
      session = sessionId ? await Session.findById(sessionId).select('+refreshTokenHash') : null;
      user = session ? await User.findById(session.user).select('+sessionVersion') : null;
      const valid = Boolean(session && user && user.active && session.expiresAt > new Date() &&
        session.user.toString() === String(user._id) &&
        (session.version == null || session.version === user.sessionVersion) &&
        (session.role == null || session.role === user.role) &&
        matches(session.refreshTokenHash, digest(secret)));
      if (!valid) {
        clear(res);
        fail(401, 'Your session has expired. Please sign in again.');
      }
      const lifetime = sessionLifetime(user.role);
      session.role = user.role;
      session.version = user.sessionVersion || 0;
      session.expiresAt = new Date(Date.now() + lifetime);
      await session.save();
      setTokens(res, user, session.id, secret, lifetime);
    } else if (!session.refreshTokenHash) {
      // Upgrade a valid pre-refresh session without forcing an existing user to sign in again.
      const nextSecret = randomBytes(48).toString('base64url');
      const lifetime = sessionLifetime(user.role);
      session.refreshTokenHash = digest(nextSecret);
      session.role = user.role;
      session.version = user.sessionVersion || 0;
      session.expiresAt = new Date(Date.now() + lifetime);
      await session.save();
      setTokens(res, user, session.id, nextSecret, lifetime);
    }

    const authPath = req.originalUrl.split('?')[0];
    if (user.mustChangePassword && !['/api/auth/me', '/api/auth/password', '/api/auth/logout'].includes(authPath))
      fail(403, 'Change your temporary password before continuing.');
    req.user = user;
    req.sessionId = session.id;
    next();
  };
  const logout = async (req, res) => {
    const raw = req.cookies[refreshName] || '';
    const dot = raw.indexOf('.');
    const sessionId = dot > 0 ? raw.slice(0, dot) : '';
    const secret = dot > 0 ? raw.slice(dot + 1) : '';
    if (sessionId && secret) {
      const session = await Session.findById(sessionId).select('+refreshTokenHash');
      if (session && matches(session.refreshTokenHash, digest(secret))) await Session.deleteOne({ _id: sessionId });
    }
    clear(res);
    res.json({ ok: true });
  };
  const admin = (req, res, next) => {
    if (req.user.role !== 'admin') fail(403, 'Administrator access required.');
    next();
  };
  return { issue, clear, renew, logout, requireAuth, admin };
}
