import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { User, Session } from '../models/index.js';

export function liveRoutes(auth, hub, config) {
  const router = Router();
  router.get('/', auth.requireAuth, (req, res) => {
    const userId = String(req.user._id), version = req.user.sessionVersion, role = req.user.role;
    const expires = jwt.decode(req.cookies[config.cookieName])?.exp * 1000;
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    const send = (event, data) => res.write('event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n');
    const onChange = change => {
      if (change.adminOnly && role !== 'admin') return;
      if (change.user && change.user !== userId) return;
      if (change.customer && role !== 'admin' && change.customer !== userId) return;
      send('invalidate', { topic: change.topic });
    };
    hub.on('change', onChange);
    send('ready', {});
    const heartbeat = setInterval(async () => {
      try {
        if (Date.now() >= expires || !await Session.exists({ _id: req.sessionId, user: userId, expiresAt: { $gt: new Date() } }) ||
            !await User.exists({ _id: userId, active: true, sessionVersion: version, role })) {
          res.end(); return;
        }
        res.write(': heartbeat\n\n');
      } catch { res.end(); }
    }, 15000);
    res.on('close', () => { clearInterval(heartbeat); hub.off('change', onChange); });
  });
  return router;
}
