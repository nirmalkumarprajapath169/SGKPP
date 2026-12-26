import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User, Session, Order, Product, Category, ShopSettings, Notification, PickupSlot, safeUser } from '../models/index.js';
import { parse, fail, escapeRegex } from '../utils/errors.js';
import { id, password, settingsInput } from '../utils/validation.js';
import { validateMedia } from '../services/media.js';
import { dayKey, transaction } from '../services/orders.js';
import { scheduleValues } from '../services/pickup.js';

export function adminRoutes(auth, config) {
  const router = Router();
  router.use(auth.requireAuth, auth.admin);
  router.get('/customers', async (req, res) => {
    const { search = '', page = 1 } = parse(z.object({
      search: z.string().trim().max(100).optional(), page: z.coerce.number().int().min(1).max(100000).optional()
    }), req.query);
    const filter = { role: 'customer' };
    if (search) filter.$or = ['name','email','phone'].map(k => ({ [k]: { $regex: escapeRegex(search), $options: 'i' } }));
    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * 30).limit(30), User.countDocuments(filter)
    ]);
    const counts = await Order.aggregate([{ $match: { customer: { $in: users.map(u => u._id) } } },
      { $group: { _id: '$customer', count: { $sum: 1 }, spent: { $sum: { $cond: ['$paid', '$totalPaise', 0] } } } }]);
    const map = new Map(counts.map(c => [String(c._id), c]));
    res.json({ items: users.map(u => ({ ...safeUser(u), orderCount: map.get(String(u._id))?.count || 0,
      spentPaise: map.get(String(u._id))?.spent || 0 })), total, page, pages: Math.ceil(total / 30) });
  });
  router.get('/customers/:id', async (req, res) => {
    const { page } = parse(z.object({ page: z.coerce.number().int().min(1).max(100000).default(1) }), req.query);
    const user = await User.findOne({ _id: parse(id, req.params.id), role: 'customer' });
    if (!user) fail(404, 'Customer not found.');
    const [orders, total] = await Promise.all([
      Order.find({ customer: user._id }).sort({ createdAt: -1 }).skip((page - 1) * 30).limit(30),
      Order.countDocuments({ customer: user._id })
    ]);
    res.json({ ...safeUser(user), orders, page, pages: Math.ceil(total / 30), orderCount: total });
  });
  router.patch('/customers/:id', async (req, res) => {
    const { active } = parse(z.object({ active: z.boolean() }).strict(), req.body);
    const user = await User.findOneAndUpdate({ _id: parse(id, req.params.id), role: 'customer' },
      { $set: { active }, $inc: { sessionVersion: 1 } }, { returnDocument: 'after' });
    if (!user) fail(404, 'Customer not found.');
    if (!active) await Session.deleteMany({ user: user._id });
    res.json(safeUser(user));
  });
  router.post('/customers/:id/password-reset', async (req, res) => {
    const { temporaryPassword } = parse(z.object({ temporaryPassword: password }).strict(), req.body);
    const user = await User.findOneAndUpdate({ _id: parse(id, req.params.id), role: 'customer' }, {
      $set: { passwordHash: await bcrypt.hash(temporaryPassword, 12), mustChangePassword: true },
      $inc: { sessionVersion: 1 }
    }, { returnDocument: 'after' });
    if (!user) fail(404, 'Customer not found.');
    await Session.deleteMany({ user: user._id });
    res.json({ ok: true });
  });
  router.put('/settings', async (req, res) => {
    const data = parse(settingsInput, req.body);
    await validateMedia([data.logo, data.banner]);
    const settings = await transaction(async session => {
      const current = await ShopSettings.findOneAndUpdate({ _id: 'shop' }, { $inc: { checkoutVersion: 1 } },
        { returnDocument: 'after', session });
      if (!current) fail(404, 'Shop settings not found.');
      if (data.pickupSchedule) {
        const before = scheduleValues(current.pickupSchedule), after = scheduleValues(data.pickupSchedule);
        const shape = s => JSON.stringify([s.days, s.opensAt, s.closesAt, s.durationMinutes]);
        const future = { startsAt: { $gt: new Date() }, reserved: { $gt: 0 } };
        if (shape(before) !== shape(after) && await PickupSlot.exists(future).session(session))
          fail(409, 'Operating days, hours and duration cannot change while future pickups are reserved.');
        const busiest = await PickupSlot.findOne(future).sort({ reserved: -1 }).session(session);
        if (busiest && busiest.reserved > after.maxOrders) fail(409, 'Capacity is below an existing reservation count.');
      }
      return ShopSettings.findByIdAndUpdate('shop', data, { returnDocument: 'after', runValidators: true, session });
    });
    res.json(settings);
  });
  router.get('/analytics', async (req, res) => {
    const now = new Date(), today = dayKey(now, config.timezone);
    const start = new Date(now.getTime() - 31 * 86400000);
    const [pending, completed, revenue, customers, products, low, out, distribution, daily] = await Promise.all([
      Order.countDocuments({ status: 'pending' }), Order.countDocuments({ status: 'completed' }),
      Order.aggregate([{ $match: { status: 'completed', paid: true } }, { $group: { _id: null, total: { $sum: '$totalPaise' } } }]),
      User.countDocuments({ role: 'customer' }), Product.countDocuments({ archived: false }),
      Product.find({ archived: false, $or: [
        { stock: { $gt: 0, $lte: 10 }, $or: [{ variants: { $exists: false } }, { variants: { $size: 0 } }] },
        { variants: { $elemMatch: { stock: { $gt: 0, $lte: 10 } } } }
      ] }).select('name stock unit variants').limit(50),
      Product.find({ archived: false, $or: [
        { stock: 0, $or: [{ variants: { $exists: false } }, { variants: { $size: 0 } }] },
        { variants: { $elemMatch: { stock: 0 } } }
      ] }).select('name stock unit variants').limit(50),
      Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Order.aggregate([{ $match: { createdAt: { $gte: start } } }, { $group: {
        _id: { $dateToString: { format: '%Y%m%d', date: '$createdAt', timezone: config.timezone } },
        orders: { $sum: 1 }, revenue: { $sum: { $cond: [{ $and: [{ $eq: ['$status','completed'] }, '$paid'] }, '$totalPaise', 0] } }
      } }])
    ]);
    const calendar = new Date(today.slice(0,4) + '-' + today.slice(4,6) + '-' + today.slice(6,8) + 'T12:00:00Z');
    const map = new Map(daily.map(d => [d._id, d]));
    const series = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(calendar.getTime() - (29 - i) * 86400000);
      const key = d.toISOString().slice(0,10).replaceAll('-', '');
      return { date: d.toISOString().slice(0,10), orders: map.get(key)?.orders || 0, revenuePaise: map.get(key)?.revenue || 0 };
    });
    const expandStockRows = (docs, predicate) => docs.flatMap(product => product.variants.length
      ? product.variants.filter(variant => predicate(variant.stock)).map(variant => ({ _id: product._id,
        variantId: variant._id, variantName: variant.name, name: product.name + ' (' + variant.name + ')', stock: variant.stock, unit: product.unit }))
      : predicate(product.stock) ? [product] : []);
    res.json({ todayOrders: map.get(today)?.orders || 0, pending, completed, revenuePaise: revenue[0]?.total || 0,
      customers, products, low: expandStockRows(low, stock => stock > 0 && stock <= 10),
      out: expandStockRows(out, stock => stock === 0), distribution, series });
  });
  return router;
}
export function notificationRoutes(auth) {
  const router = Router();
  router.use(auth.requireAuth);
  router.get('/', async (req, res) => {
    const [items, unread] = await Promise.all([
      Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(100),
      Notification.countDocuments({ user: req.user._id, read: false })
    ]);
    res.json({ items, unread });
  });
  router.patch('/read-all', async (req, res) => {
    await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
    res.json({ ok: true });
  });
  router.patch('/:id/read', async (req, res) => {
    const doc = await Notification.findOneAndUpdate({ _id: parse(id, req.params.id), user: req.user._id }, { read: true });
    if (!doc) fail(404, 'Notification not found.');
    res.json({ ok: true });
  });
  router.delete('/', async (req, res) => {
    const result = await Notification.deleteMany({ user: req.user._id });
    res.json({ ok: true, deleted: result.deletedCount });
  });
  router.delete('/:id', async (req, res) => {
    const result = await Notification.deleteOne({ _id: parse(id, req.params.id), user: req.user._id });
    if (!result.deletedCount) fail(404, 'Notification not found.');
    res.json({ ok: true });
  });
  return router;
}
