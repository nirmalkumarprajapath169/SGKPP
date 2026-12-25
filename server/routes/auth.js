import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { User, Session, safeUser } from '../models/index.js';
import { parse, fail } from '../utils/errors.js';
import { registerSchema, loginSchema, text, phone, indianMobile, password } from '../utils/validation.js';
import { rateLimitClient } from '../middleware/client-ip.js';

export function authRoutes(auth) {
  const router = Router();
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, keyGenerator: rateLimitClient, standardHeaders: 'draft-8', legacyHeaders: false });
  router.post('/register', limiter, async (req, res) => {
    const data = parse(registerSchema, req.body);
    const phoneAliases = [data.phone, '+91' + data.phone, '91' + data.phone];
    if (await User.exists({ phone: { $in: phoneAliases } })) fail(409, 'An account with that mobile number already exists.');
    const passwordHash = await bcrypt.hash(data.password, 12);
    const user = await User.create({ name: data.name, email: data.email, phone: data.phone, passwordHash, role: 'customer' });
    await auth.issue(res, user);
    res.status(201).json(safeUser(user));
  });
  router.post('/login', limiter, async (req, res) => {
    const data = parse(loginSchema, req.body);
    const byEmail = data.identifier.includes('@');
    const candidates = byEmail
      ? await User.find({ email: data.identifier }).select('+passwordHash +sessionVersion')
      : await User.find({ phone: { $in: [data.identifier, '+91' + data.identifier, '91' + data.identifier] } })
        .select('+passwordHash +sessionVersion');
    const dummyHash = '$2b$12$C6UzMDM.H6dfI/f/IKcEe.7KCqHWnpTHQWqGlS66g0Zf9Ngc4X7pK';
    let user = null;
    for (const candidate of candidates) {
      if (await bcrypt.compare(data.password, candidate.passwordHash || dummyHash) && !user) user = candidate;
    }
    if (!candidates.length) await bcrypt.compare(data.password, dummyHash);
    if (!user || !user.active) fail(401, 'Invalid credentials or inactive account.');
    await auth.issue(res, user);
    res.json(safeUser(user));
  });
  router.get('/me', auth.requireAuth, (req, res) => res.json(safeUser(req.user)));
  router.post('/logout', auth.requireAuth, async (req, res) => {
    await Session.deleteOne({ _id: req.sessionId, user: req.user._id });
    auth.clear(res);
    res.json({ ok: true });
  });
  router.patch('/profile', auth.requireAuth, async (req, res) => {
    const schema = req.user.role === 'customer'
      ? z.object({ name: text(), phone: indianMobile }).strict()
      : z.object({ name: text(), phone: z.union([phone, z.literal('')]).optional() }).strict();
    const data = parse(schema, req.body);
    const update = { $set: { name: data.name } };
    if (req.user.role === 'customer') {
      const phoneAliases = [data.phone, '+91' + data.phone, '91' + data.phone];
      if (await User.exists({ _id: { $ne: req.user._id }, phone: { $in: phoneAliases } }))
        fail(409, 'An account with that mobile number already exists.');
      update.$set.phone = data.phone;
    } else if (data.phone === '') update.$unset = { phone: 1 };
    else if (data.phone) update.$set.phone = data.phone;
    const user = await User.findByIdAndUpdate(req.user._id, update, { returnDocument: 'after', runValidators: true });
    res.json(safeUser(user));
  });
  router.post('/password', auth.requireAuth, limiter, async (req, res) => {
    const data = parse(z.object({ current: z.string().min(1).max(72), password }).strict(), req.body);
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!await bcrypt.compare(data.current, user.passwordHash)) fail(400, 'Current password is incorrect.');
    await User.updateOne({ _id: user._id }, { $set: { passwordHash: await bcrypt.hash(data.password, 12), mustChangePassword: false }, $inc: { sessionVersion: 1 } });
    auth.clear(res);
    res.json({ ok: true });
  });
  return router;
}
