import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { User, Session } from '../models/index.js';
import { fail } from '../utils/errors.js';

export function authMiddleware(config) {
  const cookieOptions = { httpOnly: true, secure: config.production, sameSite: 'lax', path: '/' };
  const issue = async (res, user) => {
    const sessionId = randomUUID();
    await Session.create({ _id: sessionId, user: user._id, expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000) });
    const token = jwt.sign({ sub: String(user._id), version: user.sessionVersion }, config.jwtSecret,
      { jwtid: sessionId, expiresIn: '8h', issuer: 'sgkpp', audience: 'sgkpp-web', algorithm: 'HS256' });
    res.cookie(config.cookieName, token, { ...cookieOptions, maxAge: 8 * 60 * 60 * 1000 });
  };
  const clear = res => res.clearCookie(config.cookieName, cookieOptions);
  const requireAuth = async (req, res, next) => {
    let payload;
    try {
      payload = jwt.verify(req.cookies[config.cookieName] || '', config.jwtSecret,
        { issuer: 'sgkpp', audience: 'sgkpp-web', algorithms: ['HS256'] });
    } catch { fail(401, 'Please sign in to continue.'); }
    if (!payload.jti || !await Session.exists({ _id: payload.jti, user: payload.sub, expiresAt: { $gt: new Date() } }))
      fail(401, 'Your session has expired.');
    const user = await User.findById(payload.sub).select('+sessionVersion');
    if (!user || !user.active || user.sessionVersion !== payload.version) fail(401, 'Your session has expired.');
    const authPath = req.originalUrl.split('?')[0];
    if (user.mustChangePassword && !['/api/auth/me', '/api/auth/password', '/api/auth/logout'].includes(authPath))
      fail(403, 'Change your temporary password before continuing.');
    req.user = user;
    req.sessionId = payload.jti;
    next();
  };
  const admin = (req, res, next) => {
    if (req.user.role !== 'admin') fail(403, 'Administrator access required.');
    next();
  };
  return { issue, clear, requireAuth, admin };
}
