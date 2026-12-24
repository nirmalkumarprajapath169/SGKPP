import { createHmac } from 'node:crypto';

export function proxyTarget(rawUrl, base) {
  const upstream = new URL(base);
  if (upstream.protocol !== 'https:' || upstream.username || upstream.password ||
      upstream.pathname !== '/' || upstream.search || upstream.hash) throw new Error('Invalid API origin');
  const path = new URL(rawUrl, 'https://proxy.invalid');
  if (path.origin !== 'https://proxy.invalid' || !path.pathname.startsWith('/api/')) throw new Error('Invalid API path');
  return new URL(path.pathname + path.search, upstream.origin);
}
export function signClientIp(ip, timestamp, secret) {
  return createHmac('sha256', secret).update(timestamp + ':' + ip).digest('hex');
}
export async function forward(request) {
  let target;
  const secret = process.env.PROXY_SHARED_SECRET;
  try {
    if (!secret || secret.length < 32) throw new Error('Missing proxy secret');
    const url = new URL(request.url);
    target = proxyTarget(url.pathname + url.search, process.env.RENDER_API_ORIGIN);
  } catch {
    return Response.json({ error: 'API proxy is not configured.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  const headers = new Headers();
  for (const key of ['accept', 'content-type', 'cookie', 'origin', 'last-event-id', 'if-match']) {
    if (request.headers.has(key)) headers.set(key, request.headers.get(key));
  }
  const ip = (request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-forwarded-for') || '').split(',')[0].trim();
  if (ip) {
    const timestamp = String(Date.now());
    headers.set('x-sgkpp-client-ip', ip);
    headers.set('x-sgkpp-timestamp', timestamp);
    headers.set('x-sgkpp-signature', signClientIp(ip, timestamp, secret));
  }
  try {
    const upstream = await fetch(target, { method: request.method, headers, redirect: 'manual',
      ...(request.body ? { body: request.body, duplex: 'half' } : {}), signal: request.signal });
    const responseHeaders = new Headers({ 'Cache-Control': 'no-store' });
    for (const key of ['content-type', 'retry-after', 'x-content-type-options']) {
      if (upstream.headers.has(key)) responseHeaders.set(key, upstream.headers.get(key));
    }
    for (const cookie of upstream.headers.getSetCookie()) responseHeaders.append('Set-Cookie', cookie);
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json({ error: 'API temporarily unavailable.' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
