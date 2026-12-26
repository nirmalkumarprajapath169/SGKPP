import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const manifest = JSON.parse(await readFile(resolve(process.cwd(), 'public/manifest.webmanifest'), 'utf8'));

describe('PWA assets', () => {
  it('declares the Shree Sundha Plast standalone identity and maskable icons', () => {
    expect(manifest.name).toBe('Shree Sundha Plast');
    expect(manifest.short_name).toBe('Sundha Plast');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#080715');
    expect(manifest.background_color).toBe('#080715');
    expect(manifest.icons).toEqual(expect.arrayContaining([
      expect.objectContaining({ sizes: '192x192', purpose: 'any' }),
      expect.objectContaining({ sizes: '512x512', purpose: 'any' }),
      expect.objectContaining({ sizes: '512x512', purpose: 'maskable' })
    ]));
  });
  it.each([
    ['icon-192.png', 192], ['icon-512.png', 512], ['icon-512-maskable.png', 512], ['apple-touch-icon.png', 180]
  ])('provides a valid %s PNG icon', async (name, size) => {
    const icon = await readFile(resolve(process.cwd(), 'public/icons', name));
    expect(icon.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(icon.readUInt32BE(16)).toBe(size);
    expect(icon.readUInt32BE(20)).toBe(size);
  });
  it.each([
    [1170, 2532], [1179, 2556], [1206, 2622], [1284, 2778], [1290, 2796]
  ])('provides light and dark iPhone startup images at %s×%s', async (width, height) => {
    for (const theme of ['day', 'night']) {
      const icon = await readFile(resolve(process.cwd(), 'public/icons', `apple-startup-${width}x${height}-${theme}.png`));
      expect(icon.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      expect(icon.readUInt32BE(16)).toBe(width);
      expect(icon.readUInt32BE(20)).toBe(height);
    }
  });
});
