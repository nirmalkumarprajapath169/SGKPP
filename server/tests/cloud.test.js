import { describe, it, expect, vi } from 'vitest';
import { proxyTarget, signClientIp, forward } from '../../deployment/proxy.js';
import { readEnv } from '../config/env.js';
import { createLiveHub, publishChange } from '../services/live.js';

describe('cloud configuration', () => {
  const production = {
    NODE_ENV: 'production', MONGODB_URI: 'mongodb+srv://cluster.mongodb.net/sgkpp',
    JWT_SECRET: 'j'.repeat(48), PROXY_SHARED_SECRET: 'p'.repeat(48),
    CLIENT_ORIGINS: 'https://shop.example.com', CLOUDINARY_CLOUD_NAME: 'test',
    CLOUDINARY_API_KEY: 'key', CLOUDINARY_API_SECRET: 'secret'
  };
  it('requires cloud credentials and explicit HTTPS origins in production', () => {
    expect(readEnv(production).origins).toEqual(['https://shop.example.com']);
    for (const change of [{ CLIENT_ORIGINS: '' }, { CLIENT_ORIGINS: 'http://localhost:5173' },
      { CLIENT_ORIGINS: 'https://localhost' }, { MONGODB_URI: 'mongodb://localhost/sgkpp' },
      { PROXY_SHARED_SECRET: '' }, { CLOUDINARY_API_SECRET: '' }])
      expect(() => readEnv({ ...production, ...change })).toThrow();
  });
  it('only forwards API paths to the configured HTTPS origin', () => {
    expect(String(proxyTarget('/api/orders?pickupDate=2026-01-01', 'https://sgkpp-api.onrender.com')))
      .toBe('https://sgkpp-api.onrender.com/api/orders?pickupDate=2026-01-01');
    for (const path of ['https://evil.example/api/orders', '//evil.example/api/orders', '/api/../private'])
      expect(() => proxyTarget(path, 'https://sgkpp-api.onrender.com')).toThrow();
    expect(() => proxyTarget('/api/orders', 'http://localhost:5000')).toThrow();
    expect(signClientIp('192.0.2.1', '123', 'secret')).toMatch(/^[a-f0-9]{64}$/);
  });
  it('publishes only scoped invalidations', () => {
    const hub = createLiveHub(), events = [];
    hub.on('change', e => events.push(e));
    publishChange(hub, { ns: { coll: 'orders' }, fullDocument: { customer: 'buyer', secret: 'hidden' } });
    publishChange(hub, { ns: { coll: 'notifications' }, fullDocument: { user: 'owner', message: 'private' } });
    publishChange(hub, { ns: { coll: 'products' } });
    expect(events).toEqual([{ topic: 'orders', customer: 'buyer' }, { topic: 'notifications', user: 'owner' }, { topic: 'catalog' }]);
  });
  it('forwards bodies, cookies and optimistic concurrency headers without caching', async () => {
    vi.stubEnv('RENDER_API_ORIGIN', 'https://sgkpp-api.onrender.com');
    vi.stubEnv('PROXY_SHARED_SECRET', 'p'.repeat(48));
    const fetchMock = vi.fn(async (url, options) => {
      expect(String(url)).toBe('https://sgkpp-api.onrender.com/api/products/123');
      expect(options.headers.get('if-match')).toBe('version');
      expect(options.headers.get('cookie')).toBe('sgkpp_session=abc');
      expect(options.headers.get('x-sgkpp-signature')).toMatch(/^[a-f0-9]{64}$/);
      expect(await new Response(options.body).text()).toBe('{"stock":2}');
      return new Response('{"ok":true}', { headers: { 'content-type': 'application/json',
        'set-cookie': 'sgkpp_session=next; Path=/; HttpOnly; Secure; SameSite=Lax' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    try {
      const response = await forward(new Request('https://shop.example.com/api/products/123', {
        method: 'PATCH', body: '{"stock":2}', headers: { cookie: 'sgkpp_session=abc', 'if-match': 'version',
          origin: 'https://shop.example.com', 'x-vercel-forwarded-for': '192.0.2.1' }
      }));
      expect(response.status).toBe(200);
      expect(response.headers.getSetCookie()[0]).toContain('HttpOnly');
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toEqual({ ok: true });
      expect(fetchMock).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); vi.unstubAllEnvs(); }
  });
});
