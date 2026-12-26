import { describe, it, expect, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import vm from 'node:vm';

const workerSource = await readFile(resolve(process.cwd(), 'public/sw.js'), 'utf8');
function loadWorker() {
  const listeners = {};
  const cache = { addAll: vi.fn(), put: vi.fn() };
  const caches = { open: vi.fn(async () => cache), keys: vi.fn(async () => ['sgkpp-shell-v0']), delete: vi.fn(), match: vi.fn(async () => undefined) };
  const self = { location: { origin: 'https://shop.example' }, clients: { claim: vi.fn() }, skipWaiting: vi.fn(),
    addEventListener: (name, callback) => { listeners[name] = callback; } };
  const fetch = vi.fn(async () => new Response('asset'));
  vm.runInNewContext(workerSource, { self, caches, URL, fetch, Response });
  return { listeners, cache, caches, self, fetch };
}

describe('PWA service worker', () => {
  it('pre-caches shell icons and removes older app shell caches', async () => {
    const { listeners, caches, cache } = loadWorker();
    let installPromise;
    listeners.install({ waitUntil: promise => { installPromise = promise; } });
    await installPromise;
    expect(cache.addAll).toHaveBeenCalledWith(expect.arrayContaining([
      '/index.html', '/manifest.webmanifest?v=shree-sundha-plast-v2',
      '/icons/icon-512-maskable.png?v=shree-sundha-plast-v1',
      '/icons/app-logo-transparent.png?v=shree-sundha-plast-v2',
      '/icons/apple-startup-1290x2796-day.png?v=shree-sundha-plast-v2',
      '/icons/apple-startup-1290x2796-night.png?v=shree-sundha-plast-v2'
    ]));
    let activatePromise;
    listeners.activate({ waitUntil: promise => { activatePromise = promise; } });
    await activatePromise;
    expect(caches.delete).toHaveBeenCalledWith('sgkpp-shell-v0');
  });
  it.each(['/api', '/api/orders', '/api/products?stock=true'])('leaves %s entirely to the network', path => {
    const { listeners, caches } = loadWorker();
    let intercepted = false;
    listeners.fetch({ request: new Request('https://shop.example' + path), respondWith: () => { intercepted = true; } });
    expect(intercepted).toBe(false);
    expect(caches.match).not.toHaveBeenCalled();
    expect(caches.open).not.toHaveBeenCalled();
  });
  it('handles static assets while leaving non-GET requests alone', async () => {
    const { listeners, fetch } = loadWorker();
    let calls = 0;
    let responsePromise;
    listeners.fetch({ request: { method: 'GET', url: 'https://shop.example/assets/app.js', destination: 'script' }, respondWith: promise => { calls++; responsePromise = promise; } });
    listeners.fetch({ request: { method: 'POST', url: 'https://shop.example/api/orders', destination: '' }, respondWith: () => { calls++; } });
    expect(calls).toBe(1);
    await responsePromise;
    expect(fetch).toHaveBeenCalledOnce();
  });
});
