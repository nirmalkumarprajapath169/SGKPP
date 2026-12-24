import { describe, it, expect } from 'vitest';
import { orderRequestKey } from './api';

describe('checkout request keys', () => {
  it('uses secure random bytes when randomUUID is unavailable', () => {
    const source = { getRandomValues: bytes => { bytes.fill(0xab); return bytes; } };
    expect(orderRequestKey(source)).toBe('abababab-abab-4bab-abab-abababababab');
  });
  it('fails closed without a secure random source', () => {
    expect(() => orderRequestKey({})).toThrow('Secure checkout is unavailable');
  });
});
