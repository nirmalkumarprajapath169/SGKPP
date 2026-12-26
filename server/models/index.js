import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const ref = (name, required = true) => ({ type: Schema.Types.ObjectId, ref: name, required });
const opts = { timestamps: true, strict: 'throw' };
const media = new Schema({ url: { type: String, required: true }, publicId: { type: String, required: true } }, { _id: false });
const userSchema = new Schema({
  name: { type: String, required: true, maxlength: 100 },
  email: { type: String, lowercase: true, trim: true },
  phone: { type: String, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  active: { type: Boolean, default: true },
  mustChangePassword: { type: Boolean, default: false },
  sessionVersion: { type: Number, default: 0, select: false }
}, opts);
userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
userSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string' } } });
const categorySchema = new Schema({
  name: { type: String, required: true, maxlength: 100 },
  nameKey: { type: String, required: true, unique: true },
  description: { type: String, maxlength: 500, default: '' }, image: media
}, opts);
const productVariantSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 50 },
  pricePaise: { type: Number, required: true, min: 1 },
  stock: { type: Number, required: true, min: 0 },
  image: media
});
const productSchema = new Schema({
  name: { type: String, required: true, maxlength: 150 },
  nameKey: { type: String, required: true, index: true },
  nameGrams: { type: [String], index: true, select: false },
  description: { type: String, required: true, maxlength: 3000 },
  category: { ...ref('Category'), index: true },
  pricePaise: { type: Number, required: true, min: 1 },
  moq: { type: Number, required: true, min: 1 },
  stock: { type: Number, required: true, min: 0 },
  unit: { type: String, required: true, maxlength: 30 },
  enabled: { type: Boolean, default: true },
  featured: { type: Boolean, default: false },
  archived: { type: Boolean, default: false, index: true },
  images: { type: [media], validate: v => v.length <= 5 },
  variants: { type: [productVariantSchema], default: [], validate: v => v.length <= 30 }
}, opts);
productSchema.index({ enabled: 1, createdAt: -1 });
const statuses = ['pending', 'accepted', 'preparing', 'ready', 'completed', 'cancelled'];
export { statuses };
const itemSchema = new Schema({
  product: ref('Product'), variantId: Schema.Types.ObjectId, variantName: String, name: String, unit: String,
  pricePaise: Number, quantity: Number, subtotalPaise: Number
}, { _id: false });
const orderSchema = new Schema({
  token: { type: String, required: true, unique: true },
  requestKey: { type: String, required: true },
  customer: { ...ref('User'), index: true },
  contact: { name: String, phone: String },
  // Optional for historical orders created before pickup scheduling.
  pickup: {
    date: String, startsAt: Date, endsAt: Date, timezone: String
  },
  slotReleased: { type: Boolean, default: false },
  items: [itemSchema], totalPaise: { type: Number, required: true },
  paymentMethod: { type: String, enum: ['cash', 'upi'], required: true },
  paid: { type: Boolean, default: false }, paidAt: Date,
  status: { type: String, enum: statuses, default: 'pending', index: true },
  history: [{ _id: false, status: { type: String, enum: statuses }, at: Date }],
  stockRestored: { type: Boolean, default: false }
}, opts);
orderSchema.index({ createdAt: -1 });
orderSchema.index({ customer: 1, createdAt: -1 });
orderSchema.index({ customer: 1, requestKey: 1 }, { unique: true });
orderSchema.index({ 'pickup.date': 1, 'pickup.startsAt': 1 });
const settingsSchema = new Schema({
  _id: String, shopName: { type: String, default: 'Shree Sundha Plast' },
  logo: media, banner: media, phone: String, email: String, address: String,
  minOrderPaise: { type: Number, default: 0, min: 0 },
  checkoutVersion: { type: Number, default: 0, select: false },
  pickupSchedule: {
    type: new Schema({
      days: { type: [Number], default: () => [1,2,3,4,5,6,7] },
      opensAt: { type: String, default: '09:00' },
      closesAt: { type: String, default: '18:00' },
      durationMinutes: { type: Number, default: 30 },
      maxOrders: { type: Number, default: 10 }
    }, { _id: false }),
    default: () => ({})
  },
  open: { type: Boolean, default: false }
}, opts);
const notificationSchema = new Schema({
  user: { ...ref('User'), index: true }, message: { type: String, required: true },
  order: ref('Order', false), read: { type: Boolean, default: false }
}, opts);
notificationSchema.index({ user: 1, createdAt: -1 });
const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });
const inventorySchema = new Schema({
  product: { ...ref('Product'), index: true }, variantId: Schema.Types.ObjectId, variantName: String, delta: Number,
  reason: { type: String, enum: ['order', 'cancellation', 'adjustment'] },
  order: ref('Order', false), actor: ref('User', false)
}, opts);
export const User = model('User', userSchema);
export const Session = model('Session', new Schema({
  _id: String, user: { ...ref('User'), index: true }, role: { type: String, enum: ['customer', 'admin'] },
  version: Number, refreshTokenHash: { type: String, select: false },
  expiresAt: { type: Date, required: true, expires: 0 }
}));
export const Category = model('Category', categorySchema);
export const Product = model('Product', productSchema);
export const Order = model('Order', orderSchema);
export const ShopSettings = model('ShopSettings', settingsSchema);
export const Notification = model('Notification', notificationSchema);
export const DailyOrderCounter = model('DailyOrderCounter', counterSchema);
export const InventoryTransaction = model('InventoryTransaction', inventorySchema);
export const PickupSlot = model('PickupSlot', new Schema({
  _id: String, startsAt: { type: Date, required: true, index: true },
  endsAt: { type: Date, required: true }, reserved: { type: Number, required: true, min: 0, default: 0 }
}, opts));
export const Media = model('Media', new Schema({
  publicId: { type: String, required: true, unique: true }, url: { type: String, required: true }
}, opts));
export const safeUser = u => ({ id: u._id, name: u.name, email: u.email, phone: u.phone, role: u.role,
  active: u.active, mustChangePassword: u.mustChangePassword || false });
