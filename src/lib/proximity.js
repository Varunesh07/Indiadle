import { DISTANCE_THRESHOLDS_KM, PROXIMITY_BY_ID } from './constants.js';

const EARTH_RADIUS_KM = 6371.0088;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Compute great-circle distance in kilometres using the Haversine formula.
 * Strictly internal — must never be shown to players.
 */
export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const rLat1 = toRadians(lat1);
  const rLat2 = toRadians(lat2);

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLon = Math.sin(dLon / 2);

  const a =
    sinHalfLat * sinHalfLat + Math.cos(rLat1) * Math.cos(rLat2) * sinHalfLon * sinHalfLon;
  const clamped = Math.min(1, Math.max(0, a));
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(clamped), Math.sqrt(1 - clamped));
}

// Normalized diameter fractions for state-specific Districtle, Cityle, and Tamilnadle
export const STATE_RELATIVE_THRESHOLDS = {
  very_hot: 0.12,
  hot: 0.26,
  warm: 0.44,
  slightly_warm: 0.64,
  cold: 0.82,
};

/**
 * Compute fixed km thresholds for a given region diameter (km).
 */
export function getScaledThresholdsKm(regionExtentKm) {
  const diameter = Math.max(20, regionExtentKm);
  return {
    very_hot: diameter * STATE_RELATIVE_THRESHOLDS.very_hot,
    hot: diameter * STATE_RELATIVE_THRESHOLDS.hot,
    warm: diameter * STATE_RELATIVE_THRESHOLDS.warm,
    slightly_warm: diameter * STATE_RELATIVE_THRESHOLDS.slightly_warm,
    cold: diameter * STATE_RELATIVE_THRESHOLDS.cold,
  };
}

/**
 * Map a distance in km to a fixed warm/cold proximity level id for the given mode.
 * When `regionExtentKm` is supplied (state-scoped Districtle, Cityle, or Tamilnadle),
 * thresholds scale deterministically from that region's geographic diameter so small
 * and large states both provide meaningful colour differentiation.
 * Exact matches are handled strictly by identifier equality, never distance === 0.
 */
export function distanceToProximityId(distanceKm, mode, regionExtentKm = null) {
  let t;
  if (Number.isFinite(regionExtentKm) && regionExtentKm > 0 && mode !== 'statele') {
    t = getScaledThresholdsKm(regionExtentKm);
  } else {
    t = DISTANCE_THRESHOLDS_KM[mode];
  }
  if (!t) {
    throw new Error(`Unknown game mode for proximity calculation: ${mode}`);
  }
  if (distanceKm <= t.very_hot) return 'very_hot';
  if (distanceKm <= t.hot) return 'hot';
  if (distanceKm <= t.warm) return 'warm';
  if (distanceKm <= t.slightly_warm) return 'slightly_warm';
  if (distanceKm <= t.cold) return 'cold';
  return 'very_cold';
}

/**
 * Evaluate a guess against the hidden target.
 * Returns only the proximity category id (never exposing numeric distance to UI callers).
 */
export function evaluateGuess(guessItem, targetItem, mode, regionExtentKm = null) {
  if (guessItem.id === targetItem.id) {
    return 'correct';
  }
  const distKm = haversineDistanceKm(
    guessItem.lat,
    guessItem.lon,
    targetItem.lat,
    targetItem.lon
  );
  return distanceToProximityId(distKm, mode, regionExtentKm);
}

/**
 * Compare two proximity category IDs. Returns true if `candidate` is strictly warmer than `current`.
 * Never lets a non-correct guess become 'correct'.
 */
export function isWarmerProximity(candidateId, currentId) {
  if (!currentId) return true;
  const cRank = PROXIMITY_BY_ID[candidateId]?.rank ?? -1;
  const curRank = PROXIMITY_BY_ID[currentId]?.rank ?? -1;
  return cRank > curRank;
}

export function getProximityColor(proximityId, theme = 'light') {
  const entry = PROXIMITY_BY_ID[proximityId];
  if (!entry) return theme === 'dark' ? '#38312B' : '#E5E5E5';
  return theme === 'dark' ? entry.darkColor : entry.lightColor;
}

export function getProximityLabel(proximityId) {
  return PROXIMITY_BY_ID[proximityId]?.label || 'Unguessed';
}
