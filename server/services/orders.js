import mongoose from 'mongoose';
import { User, Product, Order, ShopSettings, Notification, DailyOrderCounter, InventoryTransaction } from '../models/index.js';
import { fail } from '../utils/errors.js';
import { reserveSlot, releaseSlot } from './pickup.js';

export function dayKey(date, timezone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date).map(p => [p.type, p.value]));
  return parts.year + parts.month + parts.day;
}
export async function transaction(work) {
  const session = await mongoose.startSession();
  try { return await session.withTransaction(() => work(session)); }
  finally { await session.endSession(); }
}
async function notify(user, message, order, session) {
  await Notification.create([{ user, message, order }], { session });
}
async function notifyAdmins(message, order, session) {
  const admins = await User.find({ role: 'admin', active: true }).select('_id').session(session);
  if (admins.length) await Notification.insertMany(admins.map(a => ({ user: a._id, message, order })), { session });
}
export async function stockAlert(product, previous, session) {
  if (product.stock === 0 && previous > 0) await notifyAdmins(product.name + ' is out of stock.', undefined, session);
  else if (product.stock <= 10 && previous > 10) await notifyAdmins(product.name + ' is low on stock.', undefined, session);
}
export async function placeOrder(userId, input, timezone) {
  const existing = await Order.findOne({ customer: userId, requestKey: input.requestKey });
  if (existing) return existing;
  // A concurrent first order can race the daily counter upsert. Retry duplicate keys
  // outside the transaction, which MongoDB has already aborted.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await transaction(async session => {
        const prior = await Order.findOne({ customer: userId, requestKey: input.requestKey }).session(session);
        if (prior) return prior;
        const user = await User.findOneAndUpdate({ _id: userId, active: true, role: 'customer' },
          { $set: { updatedAt: new Date() } }, { returnDocument: 'after', session });
        if (!user) fail(403, 'Your account cannot place orders.');
        // Serialize checkout against shop setting changes, including closing the shop.
        const settings = await ShopSettings.findOneAndUpdate({ _id: 'shop' }, { $inc: { checkoutVersion: 1 } }, { returnDocument: 'after', session });
        if (!settings?.open) fail(409, 'The shop is closed. You can still browse products.');
        const items = [];
        let total = 0;
        for (const line of [...input.items].sort((a, b) => a.product.localeCompare(b.product))) {
          const product = await Product.findOne({ _id: line.product, archived: false, enabled: true }).session(session);
          if (!product) fail(409, 'A product is no longer available.');
          if (line.quantity < product.moq) fail(409, product.name + ' requires at least ' + product.moq + ' ' + product.unit + '.');
          if (line.quantity > product.stock) fail(409, 'Insufficient stock for ' + product.name + '.');
          const subtotalPaise = product.pricePaise * line.quantity;
          total += subtotalPaise;
          if (!Number.isSafeInteger(total) || total > 1000000000000) fail(400, 'Order value exceeds the allowed limit.');
          const updated = await Product.findOneAndUpdate(
            { _id: product._id, enabled: true, archived: false, stock: { $gte: line.quantity } },
            { $inc: { stock: -line.quantity } }, { returnDocument: 'after', session }
          );
          if (!updated) fail(409, 'Stock changed. Please review your cart.');
          await stockAlert(updated, product.stock, session);
          items.push({ product: product._id, name: product.name, unit: product.unit,
            pricePaise: product.pricePaise, quantity: line.quantity, subtotalPaise });
        }
        if (total < settings.minOrderPaise) fail(409, 'Order is below the shop minimum.');
        if (total !== input.expectedTotalPaise) fail(409, 'Prices changed. Refresh your cart and review the total.');
        const pickup = await reserveSlot(input.pickupStart, settings, timezone, session);
        const now = new Date();
        const day = dayKey(now, timezone);
        const counter = await DailyOrderCounter.findOneAndUpdate(
          { _id: day }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after', session }
        );
        const token = 'ORD-' + day + '-' + String(counter.seq).padStart(4, '0');
        const [order] = await Order.create([{ token, requestKey: input.requestKey, customer: userId,
          contact: input.contact, pickup, items, totalPaise: total, paymentMethod: input.paymentMethod,
          history: [{ status: 'pending', at: now }] }], { session });
        await InventoryTransaction.insertMany(items.map(i => ({ product: i.product, delta: -i.quantity,
          reason: 'order', order: order._id, actor: userId })), { session });
        await notify(userId, 'Order ' + token + ' placed.', order._id, session);
        await notifyAdmins('New order ' + token + ' is pending.', order._id, session);
        return order;
      });
    } catch (err) {
      if (err.code !== 11000) throw err;
      const prior = await Order.findOne({ customer: userId, requestKey: input.requestKey });
      if (prior) return prior;
      if (attempt === 4) throw err;
    }
  }
}
const nextStatus = {
  pending: ['accepted', 'cancelled'], accepted: ['preparing', 'cancelled'],
  preparing: ['ready'], ready: ['completed'], completed: [], cancelled: []
};
export async function transitionOrder(orderId, status, actor, customerCancel = false) {
  return transaction(async session => {
    const query = { _id: orderId };
    if (customerCancel) query.customer = actor;
    const order = await Order.findOne(query).session(session);
    if (!order) fail(404, 'Order not found.');
    if (order.status === status) return order;
    if (!nextStatus[order.status].includes(status) || (customerCancel && status !== 'cancelled'))
      fail(409, 'This order cannot move to that status.');
    if (status === 'cancelled' && !order.stockRestored) {
      for (const item of order.items) {
        const result = await Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }, { session });
        if (!result.matchedCount) fail(409, 'A reserved product is missing.');
      }
      await InventoryTransaction.insertMany(order.items.map(i => ({ product: i.product, delta: i.quantity,
        reason: 'cancellation', order: order._id, actor })), { session });
      order.stockRestored = true;
    }
    if (status === 'cancelled') await releaseSlot(order, session);
    order.status = status;
    order.history.push({ status, at: new Date() });
    if (status === 'completed') { order.paid = true; order.paidAt = new Date(); }
    await order.save({ session });
    const messages = { accepted: 'accepted', preparing: 'in preparation', ready: 'ready for pickup',
      completed: 'completed', cancelled: 'cancelled' };
    await notify(order.customer, 'Order ' + order.token + ' is ' + messages[status] + '.', order._id, session);
    return order;
  });
}
