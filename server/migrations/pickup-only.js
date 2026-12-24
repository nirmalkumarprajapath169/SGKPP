import { Order } from '../models/index.js';

export async function migratePickupOnly() {
  // Historical orders remain unscheduled. Never invent a pickup appointment.
  await Order.collection.updateMany({ 'contact.address': { $exists: true } }, { $unset: { 'contact.address': '' } });
}
