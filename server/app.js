import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import mongoose from 'mongoose';
import { authMiddleware } from './middleware/auth.js';
import { authRoutes } from './routes/auth.js';
import { catalogRoutes } from './routes/catalog.js';
import { orderRoutes } from './routes/orders.js';
import { adminRoutes, notificationRoutes } from './routes/admin.js';
import { uploadImage } from './services/media.js';
import { errorHandler, fail } from './utils/errors.js';
import { verifiedClientIp, rateLimitClient } from './middleware/client-ip.js';
import { liveRoutes } from './routes/live.js';
import { createLiveHub } from './services/live.js';

export function createApp(config, hub = createLiveHub()) {
  const app = express();
  app.disable('x-powered-by');
  if (config.production) app.set('trust proxy', 1);
  app.use(helmet());
  app.use(verifiedClientIp(config.proxySecret));
  app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use(cors({ origin(origin, callback) {
    callback(null, !origin || config.origins.includes(origin));
  }, credentials: true, methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'] }));
  // Require a trusted browser origin on every state-changing request.
  app.use((req, res, next) => {
    if (!['GET','HEAD','OPTIONS'].includes(req.method) && !config.origins.includes(req.get('origin'))) {
      return res.status(403).json({ error: 'Untrusted request origin.' });
    }
    next();
  });
  app.use(rateLimit({ windowMs: 60 * 1000, limit: 300, keyGenerator: rateLimitClient, standardHeaders: 'draft-8', legacyHeaders: false }));
  app.use(express.json({ limit: '128kb' }));
  app.use(cookieParser());
  app.get('/api/health', (req, res) => {
    const ok = mongoose.connection.readyState === 1;
    res.status(ok ? 200 : 503).json({ ok });
  });
  const auth = authMiddleware(config);
  app.use('/api/live', liveRoutes(auth, hub, config));
  app.use('/api/auth', authRoutes(auth));
  app.use('/api', catalogRoutes(auth, config));
  app.use('/api/orders', orderRoutes(auth, config));
  app.use('/api/admin', adminRoutes(auth, config));
  app.use('/api/notifications', notificationRoutes(auth));
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 1, fields: 0 } });
  app.post('/api/media', auth.requireAuth, auth.admin, upload.single('image'), async (req, res) => {
    res.status(201).json(await uploadImage(req.file, config));
  });
  app.use((req, res) => res.status(404).json({ error: 'Endpoint not found.' }));
  app.use(errorHandler);
  return app;
}
