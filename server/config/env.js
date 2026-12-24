import 'dotenv/config';

export function readEnv(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');
  if (!env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  if (production && !env.CLIENT_ORIGINS) throw new Error('CLIENT_ORIGINS is required in production');
  const origins = (env.CLIENT_ORIGINS || 'http://localhost:5173').split(',').map(s => s.trim()).filter(Boolean);
  if (!origins.length) throw new Error('CLIENT_ORIGINS must contain an origin');
  for (const origin of origins) {
    const url = new URL(origin);
    if (url.origin !== origin || (production && (url.protocol !== 'https:' || /^(localhost|127\.|\[::1\])/.test(url.hostname)))) throw new Error('Invalid CLIENT_ORIGINS');
  }
  if (production && (!env.MONGODB_URI.startsWith('mongodb+srv://') || !new URL(env.MONGODB_URI).hostname.endsWith('.mongodb.net'))) throw new Error('Production requires a MongoDB Atlas SRV URI');
  if (production && (!env.PROXY_SHARED_SECRET || env.PROXY_SHARED_SECRET.length < 32)) throw new Error('PROXY_SHARED_SECRET must contain at least 32 characters');
  if (production && ![env.CLOUDINARY_CLOUD_NAME, env.CLOUDINARY_API_KEY, env.CLOUDINARY_API_SECRET].every(Boolean)) throw new Error('Cloudinary credentials are required in production');
  const timezone = env.SHOP_TIMEZONE || 'Asia/Kolkata';
  new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format();
  return {
    production, jwtSecret, origins, timezone, mongoUri: env.MONGODB_URI,
    port: Number(env.PORT || 5000), cookieName: 'sgkpp_session', proxySecret: env.PROXY_SHARED_SECRET,
    cloudName: env.CLOUDINARY_CLOUD_NAME, cloudKey: env.CLOUDINARY_API_KEY,
    cloudSecret: env.CLOUDINARY_API_SECRET
  };
}
