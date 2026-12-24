import { DateTime } from 'luxon';
import { PickupSlot } from '../models/index.js';
import { fail } from '../utils/errors.js';

export const defaultSchedule = () => ({
  days: [1,2,3,4,5,6,7], opensAt: '09:00', closesAt: '18:00', durationMinutes: 30, maxOrders: 10
});
export function scheduleValues(value) {
  const s = { ...defaultSchedule(), ...(value?.toObject ? value.toObject() : value || {}) };
  return { days: [...s.days].sort((a,b) => a-b), opensAt: s.opensAt, closesAt: s.closesAt,
    durationMinutes: s.durationMinutes, maxOrders: s.maxOrders };
}
// Generate complete slots in the shop timezone. UTC instants uniquely identify slots.
export function generateSlots(schedule, timezone, now = new Date()) {
  const s = scheduleValues(schedule);
  const today = DateTime.fromJSDate(now, { zone: timezone }).startOf('day');
  const slots = [];
  for (let n = 0; n < 14; n++) {
    const day = today.plus({ days: n });
    if (!s.days.includes(day.weekday)) continue;
    const date = day.toISODate();
    const open = DateTime.fromISO(date + 'T' + s.opensAt, { zone: timezone });
    const close = DateTime.fromISO(date + 'T' + s.closesAt, { zone: timezone });
    // Skip days whose opening or closing wall time does not exist during a DST change.
    if (!open.isValid || !close.isValid || open.toFormat('HH:mm') !== s.opensAt || close.toFormat('HH:mm') !== s.closesAt) continue;
    for (let start = open; ; start = start.plus({ minutes: s.durationMinutes })) {
      const end = start.plus({ minutes: s.durationMinutes });
      if (end > close) break;
      if (start.toMillis() <= now.getTime()) continue;
      slots.push({ date, startsAt: start.toUTC().toISO(), endsAt: end.toUTC().toISO(), timezone });
    }
  }
  return slots;
}
export async function availableSlots(settings, timezone, date) {
  if (!settings?.open) return [];
  const slots = generateSlots(settings.pickupSchedule, timezone).filter(s => !date || s.date === date);
  if (!slots.length) return [];
  const reservations = await PickupSlot.find({ _id: { $in: slots.map(s => s.startsAt) } }).select('_id reserved').lean();
  const counts = new Map(reservations.map(r => [r._id, r.reserved]));
  const max = scheduleValues(settings.pickupSchedule).maxOrders;
  return slots.map(s => ({ ...s, remaining: max - (counts.get(s.startsAt) || 0) })).filter(s => s.remaining > 0);
}
// Called inside the checkout transaction after locking the shop settings document.
export async function reserveSlot(startsAt, settings, timezone, session) {
  const slot = generateSlots(settings.pickupSchedule, timezone).find(s => s.startsAt === startsAt);
  if (!slot) fail(409, 'That pickup slot is no longer available. Select a future slot.');
  const max = scheduleValues(settings.pickupSchedule).maxOrders;
  const existing = await PickupSlot.findById(slot.startsAt).session(session);
  if (existing) {
    const result = await PickupSlot.updateOne({ _id: slot.startsAt, reserved: { $lt: max } }, { $inc: { reserved: 1 } }, { session });
    if (!result.modifiedCount) fail(409, 'That pickup slot is full. Select another slot.');
  } else {
    await PickupSlot.create([{ _id: slot.startsAt, startsAt: slot.startsAt, endsAt: slot.endsAt, reserved: 1 }], { session });
  }
  return slot;
}
export async function releaseSlot(order, session) {
  if (!order.pickup?.startsAt || order.slotReleased) return;
  const key = new Date(order.pickup.startsAt).toISOString();
  const result = await PickupSlot.updateOne({ _id: key, reserved: { $gt: 0 } }, { $inc: { reserved: -1 } }, { session });
  if (!result.modifiedCount) fail(409, 'Pickup reservation could not be released.');
  order.slotReleased = true;
}
