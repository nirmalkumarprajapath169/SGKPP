import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { once } from 'node:events';
import { forward } from '../../deployment/proxy.js';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../app.js';
import { User, Session, Product, Category, Order, ShopSettings, DailyOrderCounter, InventoryTransaction, Notification, PickupSlot } from '../models/index.js';
import { dayKey } from '../services/orders.js';
import { createLiveHub, watchChanges } from '../services/live.js';

const origin = 'http://localhost:5173';
const config = { production: false, jwtSecret: crypto.randomUUID() + crypto.randomUUID(), origins: [origin], cookieName: 'sgkpp_session', timezone: 'Asia/Kolkata' };
let db, app, admin, customer, other, category, product, pickupStart;
const password = crypto.randomUUID();
const mutate = (agent, method, path, body) => agent[method]('/api' + path).set('Origin', origin).send(body || {});
const makeAgent = () => request.agent(app);
const orderBody = (quantity = 5, total = quantity * 10000) => ({
  requestKey: crypto.randomUUID(), expectedTotalPaise: total, contact: { name: 'Buyer', phone: '9876543210' }, pickupStart,
  paymentMethod: 'cash', items: [{ product: String(product._id), quantity }]
});
beforeAll(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await mongoose.connect(db.getUri());
  await Promise.all(Object.values(mongoose.models).map(m => m.init()));
  app = createApp(config);
  await ShopSettings.create({ _id: 'shop', open: true, minOrderPaise: 10000 });
  await User.create({ name: 'Owner', email: 'owner@example.com', passwordHash: await bcrypt.hash(password, 12), role: 'admin' });
  admin = makeAgent(); customer = makeAgent(); other = makeAgent();
  await mutate(admin, 'post', '/auth/login', { identifier: 'owner@example.com', password }).expect(200);
  await User.create({ name: 'Buyer', email: 'buyer@example.com', phone: '9876543210', passwordHash: await bcrypt.hash(password, 12), role: 'customer' });
  await mutate(customer, 'post', '/auth/login', { identifier: '9876543210', password }).expect(200);
  await mutate(other, 'post', '/auth/register', { name: 'Other', phone: '9876543211', password }).expect(201);
  pickupStart = (await customer.get('/api/orders/pickup-slots').expect(200)).body.slots[2].startsAt;
  category = (await mutate(admin, 'post', '/categories', { name: 'Stationery' }).expect(201)).body;
  product = (await mutate(admin, 'post', '/products', { name: 'Graph Paper', description: 'Ruled paper',
    category: category._id, pricePaise: 10000, moq: 5, stock: 100, unit: 'pack', enabled: true, featured: true, images: [] }).expect(201)).body;
}, 180000);
afterAll(async () => { await mongoose.disconnect(); if (db) await db.stop(); });

describe('wholesale API', () => {
  it('shows the new brand for legacy SGKPP shop names', async () => {
    await ShopSettings.updateOne({ _id: 'shop' }, { $set: { shopName: 'SGKPP Wholesale' } });
    await request(app).get('/api/settings').expect(200).expect(({ body }) => {
      expect(body.shopName).toBe('Shree Sundha Plast');
    });
    await ShopSettings.updateOne({ _id: 'shop' }, { $set: { shopName: 'Shree Sundha Plast' } });
  });
  it('rejects duplicate registration, role injection and invalid credentials', async () => {
    await mutate(makeAgent(), 'post', '/auth/register', { name: 'Buyer', phone: '9876543210', password }).expect(409);
    await mutate(makeAgent(), 'post', '/auth/register', { name: 'X', phone: '9876543212', password, role: 'admin' }).expect(400);
    await mutate(makeAgent(), 'post', '/auth/login', { identifier: 'buyer@example.com', password: 'wrong' }).expect(401);
    const a = makeAgent(); await mutate(a, 'post', '/auth/login', { identifier: '9876543211', password }).expect(200);
    const me = await a.get('/api/auth/me').expect(200);
    expect(me.body).not.toHaveProperty('passwordHash');
  });
  it('issues rolling long-lived customer refresh cookies and refreshes expired access cookies', async () => {
    const device = makeAgent();
    const login = await mutate(device, 'post', '/auth/login', { identifier: '9876543211', password }).expect(200);
    const setCookies = login.headers['set-cookie'];
    expect(setCookies.some(cookie => cookie.startsWith('sgkpp_session='))).toBe(true);
    const refresh = setCookies.find(cookie => cookie.startsWith('sgkpp_session_refresh='));
    expect(refresh).toContain('Max-Age=15552000');
    expect(refresh).toMatch(/HttpOnly/i);
    const refreshPair = refresh.split(';')[0];
    const refreshed = await request(app).get('/api/auth/me').set('Origin', origin)
      .set('Cookie', [refreshPair, 'sgkpp_session=expired-access-token']).expect(200);
    expect(refreshed.headers['set-cookie'].some(cookie => cookie.startsWith('sgkpp_session_refresh='))).toBe(true);
    const row = await Session.findOne({ user: (await User.findOne({ phone: '9876543211' }))._id }).select('+refreshTokenHash');
    expect(row.refreshTokenHash).toBeTruthy();
    expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now() + 179 * 86400000);
  });
  it('keeps administrator refresh sessions shorter than customer sessions', async () => {
    const response = await mutate(makeAgent(), 'post', '/auth/login', { identifier: 'owner@example.com', password }).expect(200);
    const refresh = response.headers['set-cookie'].find(cookie => cookie.startsWith('sgkpp_session_refresh='));
    expect(refresh).toContain('Max-Age=43200');
  });
  it('normalizes Indian mobile formats and keeps email optional', async () => {
    const formatted = makeAgent();
    const created = await mutate(formatted, 'post', '/auth/register', {
      name: 'Formatted Mobile', phone: '+91 98765 43212', password: 'safe-password-123'
    }).expect(201);
    expect(created.body.phone).toBe('9876543212');
    expect(created.body.email).toBeUndefined();
    await mutate(makeAgent(), 'post', '/auth/register', { name: 'Email Not Accepted', email: 'new@example.com', phone: '9876543214', password }).expect(400);
    await mutate(makeAgent(), 'post', '/auth/register', { name: 'Duplicate Mobile', phone: '91 98765 43212', password }).expect(409);
    await mutate(makeAgent(), 'post', '/auth/register', { name: 'Bad Mobile', phone: '1234567890', password }).expect(400);
    const byPlusNineOne = await mutate(makeAgent(), 'post', '/auth/login', { identifier: '+91 98765 43212', password: 'safe-password-123' }).expect(200);
    expect(byPlusNineOne.body.email).toBeUndefined();
    await mutate(makeAgent(), 'post', '/auth/login', { identifier: '98765 43212', password: 'safe-password-123' }).expect(200);
  });
  it('lets admins reset a customer password and requires a change before app access', async () => {
    const temporaryPassword = 'temporary-password-123';
    const target = makeAgent();
    const created = await mutate(target, 'post', '/auth/register', { name: 'Reset Target', phone: '9876543213', password }).expect(201);
    await mutate(admin, 'post', '/admin/customers/' + created.body.id + '/password-reset', { temporaryPassword }).expect(200);
    await target.get('/api/auth/me').expect(401);
    const forced = makeAgent();
    const loggedIn = await mutate(forced, 'post', '/auth/login', { identifier: '+91 98765 43213', password: temporaryPassword }).expect(200);
    expect(loggedIn.body.mustChangePassword).toBe(true);
    await forced.get('/api/products').set('Origin', origin).expect(403);
    await mutate(forced, 'post', '/auth/password', { current: temporaryPassword, password: 'customer-new-password-456' }).expect(200);
    await forced.get('/api/auth/me').expect(401);
    const restored = makeAgent();
    const res = await mutate(restored, 'post', '/auth/login', { identifier: '91 98765 43213', password: 'customer-new-password-456' }).expect(200);
    expect(res.body.mustChangePassword).toBe(false);
    await restored.get('/api/auth/me').expect(200);
  }, 15000);
  it('revokes only the current device on logout', async () => {
    const deviceA = makeAgent(), deviceB = makeAgent();
    for (const device of [deviceA, deviceB])
      await mutate(device, 'post', '/auth/login', { identifier: '9876543211', password }).expect(200);
    await mutate(deviceA, 'post', '/auth/logout').expect(200);
    await deviceA.get('/api/auth/me').expect(401);
    await deviceB.get('/api/auth/me').expect(200);
    await other.get('/api/auth/me').expect(200);
  });
  it('propagates committed database changes through the live hub', async () => {
    const hub = createLiveHub(), stop = watchChanges(mongoose.connection.db, hub);
    let timer, timeout;
    try {
      const received = new Promise((resolve, reject) => {
        hub.on('change', e => { if (e.topic === 'settings') resolve(e); });
        timeout = setTimeout(() => reject(new Error('Change stream timed out')), 12000);
        timer = setInterval(() => ShopSettings.updateOne({ _id: 'shop' }, { $inc: { checkoutVersion: 1 } }).catch(reject), 250);
      });
      expect(await received).toEqual({ topic: 'settings' });
    } finally { clearInterval(timer); clearTimeout(timeout); await stop(); }
  }, 15000);
  it('enforces authentication, authorization and trusted origins', async () => {
    await request(app).get('/api/admin/analytics').expect(401);
    await customer.get('/api/admin/analytics').expect(403);
    await mutate(customer, 'post', '/categories', { name: 'Forbidden' }).expect(403);
    await request(app).post('/api/auth/login').set('Origin', 'https://evil.example').send({}).expect(403);
  });
  it('rejects oversized and invalid image uploads clearly', async () => {
    const oversized = await admin.post('/api/media').set('Origin', origin)
      .attach('image', Buffer.alloc(3 * 1024 * 1024 + 1), 'large.jpg').expect(413);
    expect(oversized.body.error).toContain('server limit');
    await admin.post('/api/media').set('Origin', origin).attach('image', Buffer.from('not a photo'), 'bad.jpg').expect(400);
  });
  it('searches and filters products and protects category references', async () => {
    const r = await customer.get('/api/products').query({ search: 'PH P', category: category._id }).expect(200);
    await request(app).get('/api/products').expect(401);
    expect(r.body.total).toBe(1);
    const blocked = await mutate(admin, 'delete', '/categories/' + category._id).expect(409);
    expect(blocked.body.error).toContain('Choose whether to move or delete');
    await mutate(admin, 'patch', '/products/' + product._id, { pricePaise: 10000, stock: 100 }).expect(200);
  });
  it('deletes empty categories and moves active plus archived products before deleting used categories', async () => {
    const empty = (await mutate(admin, 'post', '/categories', { name: 'Empty Test Category' }).expect(201)).body;
    await mutate(admin, 'delete', '/categories/' + empty._id).expect(200);
    const from = (await mutate(admin, 'post', '/categories', { name: 'Move From Category' }).expect(201)).body;
    const to = (await mutate(admin, 'post', '/categories', { name: 'Move To Category' }).expect(201)).body;
    const baseProduct = { description: 'test', pricePaise: 200, moq: 1, stock: 2, unit: 'piece', enabled: true, images: [] };
    const live = await Product.create({ ...baseProduct, name: 'Move Live Product', category: from._id, nameKey: 'move live product' });
    const hidden = await Product.create({ ...baseProduct, name: 'Move Hidden Product', category: from._id, nameKey: 'move hidden product', archived: true, enabled: false });
    const usage = await admin.get('/api/categories/' + from._id + '/usage').expect(200);
    expect(usage.body).toMatchObject({ productCount: 2, activeCount: 1, archivedCount: 1,
      products: [{ name: 'Move Hidden Product', hidden: true }, { name: 'Move Live Product', hidden: false }] });
    await mutate(admin, 'delete', '/categories/' + from._id, { moveToCategory: to._id }).expect(200);
    expect(await Category.exists({ _id: from._id })).toBeFalsy();
    expect(await Product.countDocuments({ _id: { $in: [live._id, hidden._id] }, category: to._id })).toBe(2);
    expect((await Product.findById(hidden._id)).archived).toBe(true);
  });
  it('blocks deleting products in active orders, then atomically deletes them while preserving historical orders and revenue', async () => {
    const from = (await mutate(admin, 'post', '/categories', { name: 'Delete With Products Test' }).expect(201)).body;
    const base = { description: 'test', pricePaise: 450, moq: 1, stock: 8, unit: 'piece', enabled: true, images: [] };
    const live = await Product.create({ ...base, name: 'Visible delete test item', category: from._id, nameKey: 'visible delete test item' });
    const hidden = await Product.create({ ...base, name: 'Hidden delete test item', category: from._id, nameKey: 'hidden delete test item', archived: true, enabled: false });
    await InventoryTransaction.create([{ product: live._id, delta: 8, reason: 'adjustment', actor: (await User.findOne({ role: 'admin' }))._id }]);
    const historyCustomer = (await User.findOne({ role: 'customer' }))._id;
    const makeHistoryOrder = (token, productId, status, paid = false) => Order.create({ token, requestKey: crypto.randomUUID(),
      customer: historyCustomer, contact: { name: 'History Buyer', phone: '9876543210' },
      items: [{ product: productId, name: token, unit: 'piece', pricePaise: 450, quantity: 2, subtotalPaise: 900 }],
      totalPaise: 900, paymentMethod: 'cash', paid, paidAt: paid ? new Date() : undefined, status,
      history: [{ status, at: new Date() }] });
    const active = await makeHistoryOrder('ORD-DELETE-ACTIVE', live._id, 'preparing');
    const completed = await makeHistoryOrder('ORD-DELETE-COMPLETED', live._id, 'completed', true);
    const cancelled = await makeHistoryOrder('ORD-DELETE-CANCELLED', hidden._id, 'cancelled');
    const blocked = await mutate(admin, 'delete', '/categories/' + from._id, { deleteProducts: true }).expect(409);
    expect(blocked.body.error).toContain(active.token);
    expect(blocked.body.error).toContain('preparing');
    expect(await Category.exists({ _id: from._id })).toBeTruthy();
    expect(await Product.countDocuments({ category: from._id })).toBe(2);
    await Order.updateOne({ _id: active._id }, { $set: { status: 'cancelled' } });
    const revenueBefore = (await mutate(admin, 'get', '/admin/analytics').expect(200)).body.revenuePaise;
    const removed = await mutate(admin, 'delete', '/categories/' + from._id, { deleteProducts: true }).expect(200);
    expect(removed.body).toMatchObject({ deletedProducts: 2, ok: true });
    expect(await Category.exists({ _id: from._id })).toBeFalsy();
    expect(await Product.countDocuments({ _id: { $in: [live._id, hidden._id] } })).toBe(0);
    expect(await InventoryTransaction.countDocuments({ product: { $in: [live._id, hidden._id] } })).toBe(0);
    await customer.get('/api/products/' + live._id).expect(404);
    const completedStillThere = await mutate(admin, 'get', '/orders/' + completed._id).expect(200);
    const cancelledStillThere = await mutate(admin, 'get', '/orders/' + cancelled._id).expect(200);
    expect(completedStillThere.body.items[0]).toMatchObject({ name: completed.token, quantity: 2, subtotalPaise: 900 });
    expect(cancelledStillThere.body.items[0]).toMatchObject({ name: cancelled.token, quantity: 2, subtotalPaise: 900 });
    expect((await mutate(admin, 'get', '/admin/analytics').expect(200)).body.revenuePaise).toBe(revenueBefore);
    await Order.deleteMany({ _id: { $in: [active._id, completed._id, cancelled._id] } });
  });
  it('validates MOQ, stock, price and store settings', async () => {
    await mutate(customer, 'post', '/orders', orderBody(4)).expect(409);
    await mutate(customer, 'post', '/orders', orderBody(101)).expect(409);
    await mutate(customer, 'post', '/orders', orderBody(5, 1)).expect(409);
    await mutate(customer, 'post', '/orders', orderBody(0)).expect(400);
    const settings = { shopName: 'Shop', phone: '', email: '', address: '', minOrderPaise: 60000, open: true };
    await mutate(admin, 'put', '/admin/settings', settings).expect(200);
    await mutate(customer, 'post', '/orders', orderBody()).expect(409);
    await mutate(admin, 'put', '/admin/settings', { ...settings, open: false }).expect(200);
    await mutate(customer, 'post', '/orders', orderBody(10)).expect(409);
    await mutate(admin, 'put', '/admin/settings', { ...settings, minOrderPaise: 0 }).expect(200);
    expect((await Product.findById(product._id)).stock).toBe(100);
  });
  it('places idempotently, snapshots prices, and restores stock only once', async () => {
    await DailyOrderCounter.create({ _id: '19990101', seq: 99 });
    const body = orderBody();
    const r = await mutate(customer, 'post', '/orders', body).expect(201);
    const order = r.body;
    expect(order.token).toMatch(/^ORD-\d{8}-\d{4,}$/);
    expect(order.token.endsWith('-0001')).toBe(true);
    expect(order.items[0].pricePaise).toBe(10000);
    expect((await Product.findById(product._id)).stock).toBe(95);
    expect((await mutate(customer, 'post', '/orders', body).expect(201)).body._id).toBe(order._id);
    await other.get('/api/orders/' + order._id).expect(404);
    await Promise.all([mutate(customer, 'post', '/orders/' + order._id + '/cancel').expect(200),
      mutate(customer, 'post', '/orders/' + order._id + '/cancel').expect(200)]);
    expect((await Product.findById(product._id)).stock).toBe(100);
    expect(await InventoryTransaction.countDocuments({ order: order._id, reason: 'cancellation' })).toBe(1);
  });
  it('prevents overselling under concurrent orders and issues unique tokens', async () => {
    await mutate(admin, 'patch', '/products/' + product._id, { stock: 10 }).expect(200);
    const results = await Promise.all(Array.from({ length: 4 }, () => mutate(customer, 'post', '/orders', orderBody())));
    expect(results.filter(r => r.status === 201)).toHaveLength(2);
    expect(results.filter(r => r.status === 409)).toHaveLength(2);
    const tokens = results.filter(r => r.status === 201).map(r => r.body.token);
    expect(new Set(tokens).size).toBe(2);
    expect((await Product.findById(product._id)).stock).toBe(0);
    await mutate(customer, 'post', '/orders', orderBody()).expect(409);
    const key = dayKey(new Date('2026-07-30T20:00:00Z'), config.timezone);
    expect(key).toBe('20260731');
    expect(dayKey(new Date('2026-07-30T00:00:00Z'), config.timezone)).toBe('20260730');
    expect(await DailyOrderCounter.countDocuments()).toBeGreaterThan(0);
  });
  it('enforces transitions and counts only completed paid revenue', async () => {
    const order = await Order.findOne({ status: 'pending' });
    await mutate(admin, 'patch', '/orders/' + order._id + '/status', { status: 'completed' }).expect(409);
    await mutate(customer, 'patch', '/orders/' + order._id + '/status', { status: 'accepted' }).expect(403);
    for (const status of ['accepted','preparing','ready','completed'])
      await mutate(admin, 'patch', '/orders/' + order._id + '/status', { status }).expect(200);
    const done = await Order.findById(order._id);
    expect(done.paid).toBe(true); expect(done.paidAt).toBeTruthy(); expect(done.history).toHaveLength(5);
    await mutate(customer, 'post', '/orders/' + order._id + '/cancel').expect(409);
    const stats = (await admin.get('/api/admin/analytics').expect(200)).body;
    expect(stats.revenuePaise).toBe(done.totalPaise);
    expect(stats.series).toHaveLength(30);
    expect(await Notification.countDocuments({ order: order._id })).toBeGreaterThan(1);
  });
  it('enforces future slots and capacity, releases once, and supports the pickup workflow', async () => {
    const settings = { shopName: 'Shop', phone: '', email: '', address: '', minOrderPaise: 0, open: true };
    const schedule = { days: [1,2,3,4,5,6,7], opensAt: '09:00', closesAt: '18:00', durationMinutes: 30, maxOrders: 3 };
    await mutate(admin, 'put', '/admin/settings', { ...settings, pickupSchedule: schedule }).expect(200);
    await mutate(admin, 'patch', '/products/' + product._id, { stock: 100 }).expect(200);
    const slots = (await customer.get('/api/orders/pickup-slots').expect(200)).body.slots;
    const start = slots.find(s => s.startsAt !== pickupStart).startsAt;
    await mutate(customer, 'post', '/orders', { ...orderBody(), pickupStart: '2000-01-01T00:00:00.000Z' }).expect(409);
    await mutate(customer, 'post', '/orders', { ...orderBody(), pickupStart: undefined }).expect(400);
    await mutate(customer, 'post', '/orders', { ...orderBody(), contact: { name: 'Buyer', phone: '9876543210', address: 'No delivery' } }).expect(400);
    const results = await Promise.all(Array.from({ length: 5 }, () => mutate(customer, 'post', '/orders', { ...orderBody(), pickupStart: start })));
    expect(results.filter(r => r.status === 201)).toHaveLength(3);
    expect(results.filter(r => r.status === 409)).toHaveLength(2);
    const order = results.find(r => r.status === 201).body;
    expect(order.pickup.startsAt).toBe(start);
    expect(order.paid).toBe(false);
    expect(order.paidAt).toBeUndefined();
    expect((await PickupSlot.findById(start)).reserved).toBe(3);
    const full = (await customer.get('/api/orders/pickup-slots').expect(200)).body.slots;
    expect(full.some(s => s.startsAt === start)).toBe(false);
    await mutate(admin, 'put', '/admin/settings', { ...settings, pickupSchedule: { ...schedule, durationMinutes: 60 } }).expect(409);
    await Promise.all([mutate(customer, 'post', '/orders/' + order._id + '/cancel').expect(200),
      mutate(customer, 'post', '/orders/' + order._id + '/cancel').expect(200)]);
    expect((await PickupSlot.findById(start)).reserved).toBe(2);
    const replacement = (await mutate(customer, 'post', '/orders', { ...orderBody(), pickupStart: start, paymentMethod: 'upi' }).expect(201)).body;
    const byDate = (await admin.get('/api/orders').query({ pickupDate: replacement.pickup.date }).expect(200)).body;
    expect(byDate.items.every(o => o.pickup.date === replacement.pickup.date)).toBe(true);
    const upcoming = (await admin.get('/api/orders').query({ upcoming: 'true' }).expect(200)).body;
    expect(upcoming.items.some(o => o._id === replacement._id)).toBe(true);
    await customer.get('/api/orders').query({ upcoming: 'true' }).expect(403);
    for (const status of ['accepted','preparing','ready','completed'])
      await mutate(admin, 'patch', '/orders/' + replacement._id + '/status', { status }).expect(200);
    const paid = await Order.findById(replacement._id);
    expect(paid.paid).toBe(true); expect(paid.paidAt).toBeTruthy(); expect(paid.paymentMethod).toBe('upi');
  });
  it('manages customers and invalidates inactive sessions', async () => {
    const users = (await admin.get('/api/admin/customers').expect(200)).body.items;
    const u = users.find(x => x.email === 'buyer@example.com');
    await mutate(admin, 'patch', '/admin/customers/' + u.id, { active: false }).expect(200);
    await customer.get('/api/auth/me').expect(401);
    await mutate(makeAgent(), 'post', '/auth/login', { identifier: 'buyer@example.com', password }).expect(401);
    await mutate(admin, 'patch', '/admin/customers/' + u.id, { active: true }).expect(200);
  });
  it('supports category and product editing and archival', async () => {
    const cat = (await mutate(admin, 'post', '/categories', { name: 'Tools' }).expect(201)).body;
    await mutate(admin, 'put', '/categories/' + cat._id, { name: 'Hardware' }).expect(200);
    await mutate(admin, 'delete', '/categories/' + cat._id).expect(200);
    const p = (await mutate(admin, 'post', '/products', { name: 'Pen', description: 'Blue pen', category: category._id,
      pricePaise: 100, moq: 1, stock: 4, unit: 'piece', enabled: true, featured: false, images: [] }).expect(201)).body;
    await admin.patch('/api/products/' + p._id).set('Origin', origin).set('If-Match', 'stale')
      .send({ pricePaise: 200 }).expect(409);
    const managed = await admin.get('/api/products').query({ manage: 'true', search: 'Pen' }).expect(200);
    expect(managed.body.total).toBe(1);
    await mutate(admin, 'delete', '/products/' + p._id).expect(200);
    await admin.get('/api/products/' + p._id).expect(404);
  });
  it('marks and deletes notifications only for their owner', async () => {
    const { body } = await admin.get('/api/notifications').expect(200);
    expect(body.unread).toBeGreaterThan(0);
    await mutate(admin, 'patch', '/notifications/read-all').expect(200);
    expect((await admin.get('/api/notifications').expect(200)).body.unread).toBe(0);
    const ownItem = body.items[0];
    await mutate(other, 'delete', '/notifications/' + ownItem._id).expect(404);
    await mutate(admin, 'delete', '/notifications/' + ownItem._id).expect(200);
    await mutate(admin, 'delete', '/notifications/' + ownItem._id).expect(404);
    expect((await admin.get('/api/notifications').expect(200)).body.items.some(item => item._id === ownItem._id)).toBe(false);
    const otherNotifications = (await other.get('/api/notifications').expect(200)).body;
    expect(otherNotifications.items).toHaveLength(0);
    const cleared = await mutate(admin, 'delete', '/notifications').expect(200);
    expect(cleared.body).toMatchObject({ ok: true });
    expect((await admin.get('/api/notifications').expect(200)).body.items).toHaveLength(0);
  });
  it('carries a customer order and admin session through the production proxy', async () => {
    const site = 'https://shop.example.com', secret = 'p'.repeat(48);
    const productionApp = createApp({ ...config, production: true, origins: [site], proxySecret: secret });
    const server = productionApp.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const local = `http://127.0.0.1:${server.address().port}`;
    const realFetch = globalThis.fetch;
    vi.stubEnv('RENDER_API_ORIGIN', 'https://api.example.com');
    vi.stubEnv('PROXY_SHARED_SECRET', secret);
    vi.stubGlobal('fetch', (url, options) => realFetch(new URL(new URL(url).pathname + new URL(url).search, local), options));
    async function through(path, { method = 'GET', body, cookie, origin = site } = {}) {
      const headers = { origin, 'x-vercel-forwarded-for': '192.0.2.10' };
      if (cookie) headers.cookie = cookie;
      if (body) headers['content-type'] = 'application/json';
      return forward(new Request(site + '/api' + path, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) }));
    }
    try {
      const login = async identifier => {
        const response = await through('/auth/login', { method: 'POST', body: { identifier, password } });
        expect(response.status).toBe(200);
        const cookie = response.headers.getSetCookie()[0];
        expect(cookie).toMatch(/HttpOnly/i); expect(cookie).toMatch(/Secure/i); expect(cookie).toMatch(/SameSite=Lax/i);
        return cookie.split(';')[0];
      };
      const buyerCookie = await login('buyer@example.com'), adminCookie = await login('owner@example.com');
      expect((await through('/auth/me', { cookie: buyerCookie })).status).toBe(200);
      expect((await through('/orders', { method: 'POST', cookie: buyerCookie, origin: 'https://evil.example', body: {} })).status).toBe(403);
      await ShopSettings.updateOne({ _id: 'shop' }, { $set: { open: true, minOrderPaise: 0 } });
      await Product.updateOne({ _id: product._id }, { $set: { stock: 100 } });
      const slotsResponse = await through('/orders/pickup-slots', { cookie: buyerCookie });
      expect(slotsResponse.status).toBe(200);
      const { slots } = await slotsResponse.json();
      const body = { ...orderBody(), pickupStart: slots[0].startsAt };
      const placed = await through('/orders', { method: 'POST', cookie: buyerCookie, body });
      expect(placed.status).toBe(201);
      const order = await placed.json();
      const listing = await through('/orders?pickupDate=' + order.pickup.date, { cookie: adminCookie });
      expect(listing.status).toBe(200);
      expect((await listing.json()).items.some(item => item._id === order._id)).toBe(true);
    } finally {
      vi.unstubAllGlobals(); vi.unstubAllEnvs();
      await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    }
  });
});
