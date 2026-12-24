import { createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { ipKeyGenerator } from 'express-rate-limit';

export function verifiedClientIp(secret) {
  return (req, res, next) => {
    const ip = req.get('x-sgkpp-client-ip'), timestamp = req.get('x-sgkpp-timestamp'), signature = req.get('x-sgkpp-signature');
    if (secret && ip && isIP(ip) && /^\d{13}$/.test(timestamp || '') &&
        Math.abs(Date.now() - Number(timestamp)) < 60000 && /^[a-f0-9]{64}$/.test(signature || '')) {
      const expected = createHmac('sha256', secret).update(timestamp + ':' + ip).digest();
      if (timingSafeEqual(expected, Buffer.from(signature, 'hex'))) req.verifiedClientIp = ip;
    }
    next();
  };
}
export const rateLimitClient = req => ipKeyGenerator(req.verifiedClientIp || req.ip);
