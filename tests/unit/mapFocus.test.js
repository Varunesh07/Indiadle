import { describe, expect, it } from 'vitest';
import { MAP_HEIGHT, MAP_WIDTH, computeFocusTransform } from '../../src/lib/mapFocus.js';
import { GAME_MODES } from '../../src/lib/constants.js';
import { DEFAULT_SETTINGS, loadSettings, resolveTheme, saveSettings } from '../../src/lib/storage.js';

describe('map focus calculations', () => {
  it('zooms gently on large states like Rajasthan while keeping context visible', () => {
    // Representative large-state projected bounds
    const rajasthanBounds = [
      [115, 210],
      [330, 415],
    ];
    const t = computeFocusTransform(rajasthanBounds, GAME_MODES.STATELE);
    expect(t.k).toBeGreaterThanOrEqual(1.4);
    expect(t.k).toBeLessThan(2.5);
    // Center of bounds lands at center of SVG viewport
    const cx = (rajasthanBounds[0][0] + rajasthanBounds[1][0]) / 2;
    const cy = (rajasthanBounds[0][1] + rajasthanBounds[1][1]) / 2;
    expect(Math.round(t.k * cx + t.x)).toBe(MAP_WIDTH / 2);
    expect(Math.round(t.k * cy + t.y)).toBe(MAP_HEIGHT / 2);
  });

  it('caps maximum zoom for tiny states like Goa and small UTs', () => {
    const goaBounds = [
      [215, 575],
      [245, 608],
    ];
    const tinyUtBounds = [
      [260, 180],
      [266, 186],
    ];
    const tGoa = computeFocusTransform(goaBounds, GAME_MODES.STATELE);
    const tUt = computeFocusTransform(tinyUtBounds, GAME_MODES.STATELE);
    expect(tGoa.k).toBeLessThanOrEqual(4.2);
    expect(tUt.k).toBe(4.2);
  });

  it('uses tighter zoom limits for small and large districts', () => {
    const largeDist = [
      [210, 40],
      [410, 175],
    ];
    const smallDist = [
      [340, 620],
      [348, 629],
    ];
    const tLarge = computeFocusTransform(largeDist, GAME_MODES.DISTRICTLE);
    const tSmall = computeFocusTransform(smallDist, GAME_MODES.DISTRICTLE);
    const tCity = computeFocusTransform(smallDist, GAME_MODES.CITYLE);

    expect(tLarge.k).toBeGreaterThanOrEqual(2.4);
    expect(tLarge.k).toBeLessThan(tSmall.k);
    expect(tSmall.k).toBe(6.5);
    expect(tCity).toEqual(tSmall);
  });

  it('returns null safely for invalid bounds', () => {
    expect(computeFocusTransform(null, GAME_MODES.STATELE)).toBeNull();
    expect(computeFocusTransform([[NaN, 0], [10, 10]], GAME_MODES.STATELE)).toBeNull();
  });
});

describe('default dark theme and resolution', () => {
  it('defaults first-time visitors to dark mode', () => {
    expect(DEFAULT_SETTINGS.theme).toBe('dark');
    expect(loadSettings().theme).toBe('dark');
  });

  it('respects saved light, dark, and system theme preferences', () => {
    saveSettings({ ...DEFAULT_SETTINGS, theme: 'light' });
    expect(loadSettings().theme).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('unknown', false)).toBe('dark');
  });
});
