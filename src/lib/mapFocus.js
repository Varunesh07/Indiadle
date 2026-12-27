import { GAME_MODES } from './constants.js';

export const MAP_WIDTH = 800;
export const MAP_HEIGHT = 860;
export const FOCUS_ANIMATION_MS = 650;

const MODE_FOCUS_LIMITS = {
  [GAME_MODES.STATELE]: {
    fillFraction: 0.42,
    minScale: 1.4,
    maxScale: 4.2,
  },
  [GAME_MODES.DISTRICTLE]: {
    fillFraction: 0.28,
    minScale: 2.4,
    maxScale: 6.5,
  },
  [GAME_MODES.CITYLE]: {
    fillFraction: 0.28,
    minScale: 2.4,
    maxScale: 6.5,
  },
  [GAME_MODES.TAMILNADLE]: {
    fillFraction: 0.34,
    minScale: 1.9,
    maxScale: 5.5,
  },
};

/**
 * Compute a D3-zoom transform { x, y, k } that centers a region's projected
 * bounding box [[x0, y0], [x1, y1]] while keeping enough surrounding context
 * and preventing excessive zoom on geographically tiny states, UTs, or districts.
 */
export function computeFocusTransform(bounds, mode = GAME_MODES.STATELE) {
  if (!bounds || bounds.length !== 2) return null;
  const [[x0, y0], [x1, y1]] = bounds;
  if (
    !Number.isFinite(x0) ||
    !Number.isFinite(y0) ||
    !Number.isFinite(x1) ||
    !Number.isFinite(y1)
  ) {
    return null;
  }

  const limits = MODE_FOCUS_LIMITS[mode] || MODE_FOCUS_LIMITS[GAME_MODES.DISTRICTLE];
  const dx = Math.max(6, x1 - x0);
  const dy = Math.max(6, y1 - y0);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;

  const rawScale = limits.fillFraction / Math.max(dx / MAP_WIDTH, dy / MAP_HEIGHT);
  const k = Math.max(limits.minScale, Math.min(limits.maxScale, rawScale));

  const x = MAP_WIDTH / 2 - k * cx;
  const y = MAP_HEIGHT / 2 - k * cy;

  return { x, y, k };
}

/**
 * Detect the user's reduced-motion preference safely in browser and test environments.
 */
export function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
