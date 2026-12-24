import { Router } from 'express';
import { z } from 'zod';
import { Order } from '../models/index.js';
import { parse, fail, escapeRegex } from '../utils/errors.js';
import { id, orderInput } from '../utils/validation.js';
import { placeOrder, transitionOrder } from '../services/orders.js';
import { availableSlots } from '../services/pickup.js';
import { ShopSettings } from '../models/index.js';
import { DateTime } from 'luxon';

export function orderRoutes(auth, config) {
  const router = Router();
  router.use(auth.requireAuth);
  router.get('/pickup-slots', async (req, res) => {
    const { date } = parse(z.object({ date: z.iso.date().optional() }), req.query);
    const settings = await ShopSettings.findById('shop');
    res.json({ timezone: config.timezone, slots: await availableSlots(settings, config.timezone, date) });
  });
  router.post('/', async (req, res) => {
    if (req.user.role !== 'customer') fail(403, 'Customer access required.');
    res.status(201).json(await placeOrder(req.user._id, parse(orderInput, req.body), config.timezone));
  });
  router.get('/', async (req, res) => {
    const q = parse(z.object({
      status: z.enum(['pending','accepted','preparing','ready','completed','cancelled']).optional(),
      search: z.string().trim().max(100).optional(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      pickupDate: z.iso.date().optional(), upcoming: z.enum(['true']).optional(),
      page: z.coerce.number().int().min(1).max(100000).optional()
    }), req.query);
    const filter = req.user.role === 'admin' ? {} : { customer: req.user._id };
    if (q.status) filter.status = q.status;
    if (q.search) filter.$or = [{ token: { $regex: escapeRegex(q.search), $options: 'i' } },
      { 'contact.name': { $regex: escapeRegex(q.search), $options: 'i' } }];
    if (q.date) {
      const start = new Date(q.date + 'T00:00:00.000Z');
      if (Number.isNaN(start.getTime())) fail(400, 'Invalid date.');
      // Match the shop-local calendar date regardless of UTC offset.
      filter.$expr = { $eq: [{ $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: config.timezone } }, q.date] };
    }
    if (q.pickupDate) filter['pickup.date'] = q.pickupDate;
    if (q.upcoming) {
      if (req.user.role !== 'admin') fail(403, 'Administrator access required.');
      filter['pickup.startsAt'] = { $gte: new Date() };
      const activeStatuses = ['pending','accepted','preparing','ready'];
      if (!q.status) filter.status = { $in: activeStatuses };
      else if (!activeStatuses.includes(q.status)) filter.status = { $in: [] };
    }
    const page = q.page || 1;
    const [items, total] = await Promise.all([
      Order.find(filter).sort(q.pickupDate || q.upcoming ? { 'pickup.startsAt': 1, createdAt: 1 } : { createdAt: -1 }).skip((page - 1) * 30).limit(30), Order.countDocuments(filter)
    ]);
    res.json({ items, total, page, pages: Math.ceil(total / 30) });
  });
  router.get('/:id', async (req, res) => {
    const filter = { _id: parse(id, req.params.id) };
    if (req.user.role !== 'admin') filter.customer = req.user._id;
    const order = await Order.findOne(filter);
    if (!order) fail(404, 'Order not found.');
    res.json(order);
  });
  router.post('/:id/cancel', async (req, res) => {
    res.json(await transitionOrder(parse(id, req.params.id), 'cancelled', req.user._id, req.user.role !== 'admin'));
  });
  router.patch('/:id/status', auth.admin, async (req, res) => {
    const { status } = parse(z.object({ status: z.enum(['accepted','preparing','ready','completed','cancelled']) }).strict(), req.body);
    res.json(await transitionOrder(parse(id, req.params.id), status, req.user._id));
  });
  return router;
}
