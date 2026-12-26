import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { CosmicBackdrop } from './CosmicBackdrop';

describe('CosmicBackdrop on low-power phones', () => {
  afterEach(() => { vi.restoreAllMocks(); document.documentElement.dataset.theme = ''; });

  it('limits the starfield paint loop to about 30fps on a coarse-pointer device', () => {
    document.documentElement.dataset.theme = 'night';
    const frames = new Map(); let frameId = 0, paints = 0;
    const context = { clearRect: () => { paints++; }, setTransform: vi.fn(), beginPath: vi.fn(), arc: vi.fn(), fill: vi.fn(),
      stroke: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), fillRect: vi.fn(), createLinearGradient: () => ({ addColorStop: vi.fn() }) };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    vi.spyOn(window, 'matchMedia').mockImplementation(query => ({ matches: query.includes('prefers-reduced-motion') ? false : query.includes('pointer: coarse'), addEventListener: vi.fn() }));
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { const id = ++frameId; frames.set(id, callback); return id; });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => frames.delete(id));
    render(<CosmicBackdrop/>);
    for (let time = 0; time < 1000; time += 16) {
      const [id, callback] = frames.entries().next().value;
      frames.delete(id);
      callback(time);
    }
    expect(paints).toBeGreaterThanOrEqual(28);
    expect(paints).toBeLessThanOrEqual(33);
  });
});
