import { Router } from 'express';
import { z } from 'zod';
import { Product, Category, ShopSettings, InventoryTransaction } from '../models/index.js';
import { parse, fail, escapeRegex } from '../utils/errors.js';
import { id, categorySchema, productSchema, integer } from '../utils/validation.js';
import { transaction, stockAlert } from '../services/orders.js';
import { validateMedia } from '../services/media.js';
import { nameGrams, searchGrams } from '../utils/search.js';

export function catalogRoutes(auth, config) {
  const router = Router();
  const manage = [auth.requireAuth, auth.admin];
  router.get('/settings', async (req, res) => {
    const settings = await ShopSettings.findById('shop');
    if (!settings) return res.json(null);
    const result = settings.toObject();
    if (['sgkpp', 'sgkpp wholesale'].includes(String(result.shopName || '').trim().toLowerCase()))
      result.shopName = 'Shree Sundha Plast';
    res.json({ ...result, timezone: config.timezone });
  });
  router.get('/categories', auth.requireAuth, async (req, res) => res.json(await Category.find().sort({ nameKey: 1 })));
  router.get('/products', auth.requireAuth, async (req, res) => {
    const q = parse(z.object({
      search: z.string().trim().max(100).optional(), category: id.optional(),
      availability: z.enum(['all','available','out','disabled','low']).optional(),
      sort: z.enum(['newest','name','price-asc','price-desc']).optional(),
      page: z.coerce.number().int().min(1).max(100000).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      manage: z.enum(['true','false']).optional()
      , featured: z.enum(['true','false']).optional()
    }), req.query);
    let isAdmin = false;
    if (q.manage === 'true') {
      auth.admin(req, res, () => { isAdmin = true; });
    }
    const filter = { archived: false };
    if (!isAdmin) filter.enabled = true;
    if (q.search) {
      filter.nameGrams = { $all: searchGrams(q.search) };
      filter.nameKey = { $regex: escapeRegex(q.search.toLowerCase()) };
    }
    if (q.category) filter.category = q.category;
    if (q.featured === 'true') filter.featured = true;
    if (q.availability === 'available') { filter.enabled = true; filter.stock = { $gt: 0 }; }
    if (q.availability === 'out') filter.stock = 0;
    if (q.availability === 'disabled') { if (!isAdmin) fail(403, 'Admin access required.'); filter.enabled = false; }
    if (q.availability === 'low') filter.stock = { $gt: 0, $lte: 10 };
    const sorts = { newest: { createdAt: -1 }, name: { nameKey: 1 }, 'price-asc': { pricePaise: 1 }, 'price-desc': { pricePaise: -1 } };
    const page = q.page || 1, limit = q.limit || 24;
    const [items, total] = await Promise.all([
      Product.find(filter).populate('category').sort(sorts[q.sort || 'newest']).skip((page - 1) * limit).limit(limit),
      Product.countDocuments(filter)
    ]);
    res.json({ items, total, page, pages: Math.ceil(total / limit) });
  });
  router.get('/products/:id', auth.requireAuth, async (req, res) => {
    const product = await Product.findOne({ _id: parse(id, req.params.id), archived: false, enabled: true }).populate('category');
    if (!product) fail(404, 'Product not found.');
    res.json(product);
  });
  router.get('/manage/products/:id', ...manage, async (req, res) => {
    const product = await Product.findOne({ _id: parse(id, req.params.id), archived: false });
    if (!product) fail(404, 'Product not found.');
    res.json(product);
  });
  router.post('/categories', ...manage, async (req, res) => {
    const data = parse(categorySchema, req.body);
    await validateMedia([data.image]);
    res.status(201).json(await Category.create({ ...data, nameKey: data.name.toLowerCase() }));
  });
  router.put('/categories/:id', ...manage, async (req, res) => {
    const data = parse(categorySchema, req.body);
    await validateMedia([data.image]);
    const doc = await Category.findByIdAndUpdate(parse(id, req.params.id), { ...data, nameKey: data.name.toLowerCase() }, { returnDocument: 'after', runValidators: true });
    if (!doc) fail(404, 'Category not found.');
    res.json(doc);
  });
  router.get('/categories/:id/usage', ...manage, async (req, res) => {
    const category = parse(id, req.params.id);
    if (!await Category.exists({ _id: category })) fail(404, 'Category not found.');
    const [productCount, activeCount, archivedCount] = await Promise.all([
      Product.countDocuments({ category }), Product.countDocuments({ category, archived: false }),
      Product.countDocuments({ category, archived: true })
    ]);
    res.json({ productCount, activeCount, archivedCount });
  });
  router.delete('/categories/:id', ...manage, async (req, res) => {
    const category = parse(id, req.params.id);
    const { moveToCategory } = parse(z.object({ moveToCategory: id.optional() }).strict(), req.body || {});
    await transaction(async session => {
      const doc = await Category.findByIdAndUpdate(category, { $set: { nameKey: '__deleting__' + category } }, { session });
      if (!doc) fail(404, 'Category not found.');
      const productCount = await Product.countDocuments({ category }).session(session);
      if (productCount && !moveToCategory) {
        fail(409, `This category contains ${productCount} products. Move them to another category before deleting.`);
      }
      if (moveToCategory) {
        if (moveToCategory === category) fail(400, 'Choose a different destination category.');
        await lockCategory(moveToCategory, session);
        await Product.updateMany({ category }, { $set: { category: moveToCategory } }, { session });
      }
      await Category.deleteOne({ _id: category }, { session });
    });
    res.json({ ok: true });
  });
  async function lockCategory(category, session) {
    const found = await Category.findOneAndUpdate({ _id: category }, { $set: { updatedAt: new Date() } }, { session, returnDocument: 'after' });
    if (!found) fail(400, 'Category does not exist.');
  }
  router.post('/products', ...manage, async (req, res) => {
    const data = parse(productSchema, req.body);
    await validateMedia(data.images);
    const product = await transaction(async session => {
      await lockCategory(data.category, session);
      const [doc] = await Product.create([{ ...data, nameKey: data.name.toLowerCase(), nameGrams: nameGrams(data.name) }], { session });
      await InventoryTransaction.create([{ product: doc._id, delta: data.stock, reason: 'adjustment', actor: req.user._id }], { session });
      await stockAlert(doc, Infinity, session);
      return doc;
    });
    res.status(201).json(product);
  });
  router.put('/products/:id', ...manage, async (req, res) => {
    const data = parse(productSchema, req.body), productId = parse(id, req.params.id);
    await validateMedia(data.images);
    const product = await transaction(async session => {
      await lockCategory(data.category, session);
      const old = await Product.findOne({ _id: productId, archived: false }).session(session);
      if (!old) fail(404, 'Product not found.');
      if (req.get('if-match') && req.get('if-match') !== old.updatedAt.toISOString()) fail(409, 'Product changed. Reload before saving.');
      const delta = data.stock - old.stock;
      const doc = await Product.findByIdAndUpdate(productId, { ...data, nameKey: data.name.toLowerCase(), nameGrams: nameGrams(data.name) }, { returnDocument: 'after', runValidators: true, session });
      if (delta) await InventoryTransaction.create([{ product: productId, delta, reason: 'adjustment', actor: req.user._id }], { session });
      if (delta) await stockAlert(doc, old.stock, session);
      return doc;
    });
    res.json(product);
  });
  router.patch('/products/:id', ...manage, async (req, res) => {
    const data = parse(z.object({ pricePaise: integer(1).optional(), stock: integer(0, 100000000).optional(), enabled: z.boolean().optional() }).strict(), req.body);
    const productId = parse(id, req.params.id);
    const product = await transaction(async session => {
      const old = await Product.findOne({ _id: productId, archived: false }).session(session);
      if (!old) fail(404, 'Product not found.');
      if (req.get('if-match') && req.get('if-match') !== old.updatedAt.toISOString()) fail(409, 'Product changed. Reload before saving.');
      const doc = await Product.findByIdAndUpdate(productId, data, { returnDocument: 'after', runValidators: true, session });
      if (data.stock !== undefined && data.stock !== old.stock)
        await InventoryTransaction.create([{ product: productId, delta: data.stock - old.stock, reason: 'adjustment', actor: req.user._id }], { session });
      if (data.stock !== undefined && data.stock !== old.stock) await stockAlert(doc, old.stock, session);
      return doc;
    });
    res.json(product);
  });
  router.delete('/products/:id', ...manage, async (req, res) => {
    const doc = await Product.findOneAndUpdate({ _id: parse(id, req.params.id), archived: false }, { archived: true, enabled: false }, { returnDocument: 'after' });
    if (!doc) fail(404, 'Product not found.');
    res.json({ ok: true });
  });
  return router;
}
