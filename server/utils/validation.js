import { z } from 'zod';

export const text = (max = 100) => z.string().trim().min(1).max(max);
export const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid ID');
export const phone = z.string().trim().regex(/^\+?[1-9]\d{9,14}$/, 'Enter a valid phone number with country code if applicable');
export const normalizeIndianMobile = value => {
  let normalized = value.trim().replace(/[\s()-]/g, '');
  if (normalized.startsWith('+91')) normalized = normalized.slice(3);
  else if (normalized.startsWith('91') && normalized.length === 12) normalized = normalized.slice(2);
  return normalized;
};
export const indianMobile = z.string().trim().transform(normalizeIndianMobile)
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'));
export const email = z.string().trim().email().max(254).transform(s => s.toLowerCase());
export const password = z.string().min(10).max(72).refine(s => Buffer.byteLength(s, 'utf8') <= 72, 'Password exceeds 72 bytes');
export const identifier = z.union([email, indianMobile]);
export const integer = (min, max = 1000000000) => z.number().int().min(min).max(max);
export const registerSchema = z.object({
  name: text(), phone: indianMobile, password
}).strict();
export const loginSchema = z.object({ identifier, password: z.string().min(1).max(72) }).strict();
export const mediaSchema = z.object({ url: z.string().url().max(1000), publicId: z.string().regex(/^sgkpp\/[\w/-]+$/) }).strict();
export const categorySchema = z.object({ name: text(), description: z.string().trim().max(500).optional(), image: mediaSchema.optional().nullable() }).strict();
const productVariantInput = z.object({
  _id: id.optional(), name: text(50), pricePaise: integer(1), stock: integer(0, 100000000), image: mediaSchema.nullable().optional()
}).strict();
export const productSchema = z.object({
  name: text(150), description: text(3000), category: id, pricePaise: integer(1),
  moq: integer(1, 1000000), stock: integer(0, 100000000), unit: text(30),
  enabled: z.boolean(), featured: z.boolean(), images: z.array(mediaSchema).max(5),
  variants: z.array(productVariantInput).max(30).optional()
}).strict().refine(value => new Set((value.variants || []).map(variant => variant.name.trim().toLocaleLowerCase())).size === (value.variants || []).length,
  { message: 'Colour names must be unique.', path: ['variants'] });
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const pickupScheduleInput = z.object({
  days: z.array(z.number().int().min(1).max(7)).min(1).max(7).refine(v => new Set(v).size === v.length, 'Duplicate days'),
  opensAt: clockTime, closesAt: clockTime, durationMinutes: integer(5, 240), maxOrders: integer(1, 1000)
}).strict().refine(v => v.closesAt > v.opensAt &&
  (Number(v.closesAt.slice(0,2)) * 60 + Number(v.closesAt.slice(3))) -
  (Number(v.opensAt.slice(0,2)) * 60 + Number(v.opensAt.slice(3))) >= v.durationMinutes,
  'Closing time must allow at least one complete slot after opening');
export const orderInput = z.object({
  requestKey: z.string().uuid(), expectedTotalPaise: integer(1, 1000000000000),
  contact: z.object({ name: text(), phone }).strict(),
  pickupStart: z.iso.datetime(),
  paymentMethod: z.enum(['cash', 'upi']),
  items: z.array(z.object({ product: id, variantId: id.optional(), quantity: integer(1, 1000000) }).strict()).min(1).max(100)
}).strict().refine(v => new Set(v.items.map(i => i.product + ':' + (i.variantId || ''))).size === v.items.length, 'Duplicate product colours');
export const settingsInput = z.object({
  shopName: text(), phone: z.union([phone, z.literal('')]), email: z.union([email, z.literal('')]),
  address: z.string().trim().max(500), minOrderPaise: integer(0), open: z.boolean(),
  pickupSchedule: pickupScheduleInput.optional(),
  logo: mediaSchema.nullable().optional(), banner: mediaSchema.nullable().optional()
}).strict();
