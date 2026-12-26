import { describe, expect, it } from 'vitest';
import {
  distanceToProximityId,
  evaluateGuess,
  haversineDistanceKm,
  isWarmerProximity,
} from '../../src/lib/proximity.js';
import { GAME_MODES, MODE_LIST, PROXIMITY_BY_ID } from '../../src/lib/constants.js';
import { computeRegionColors } from '../../src/hooks/useGameSession.js';

describe('proximity engine', () => {
  it('computes accurate Haversine distances between known Indian cities', () => {
    const mumbai = { lat: 19.0728, lon: 72.8826 };
    const pune = { lat: 18.5196, lon: 73.8554 };
    const d = haversineDistanceKm(mumbai.lat, mumbai.lon, pune.lat, pune.lon);
    expect(d).toBeGreaterThan(110);
    expect(d).toBeLessThan(130);
    expect(haversineDistanceKm(mumbai.lat, mumbai.lon, mumbai.lat, mumbai.lon)).toBe(0);
  });

  it('enforces monotonicity across all three modes', () => {
    const distances = [0, 20, 80, 120, 220, 280, 350, 450, 550, 650, 850, 950, 1000, 1350, 1400, 1450, 1900, 2500];
    for (const mode of MODE_LIST) {
      let prevRank = PROXIMITY_BY_ID[distanceToProximityId(distances[0], mode)].rank;
      for (const dist of distances) {
        const proxId = distanceToProximityId(dist, mode);
        expect(proxId).not.toBe('correct'); // green reserved strictly for exact ID match
        const rank = PROXIMITY_BY_ID[proxId].rank;
        expect(rank).toBeLessThanOrEqual(prevRank);
        prevRank = rank;
      }
    }
  });

  it('gives identical categories for identical distances', () => {
    for (const mode of MODE_LIST) {
      expect(distanceToProximityId(420, mode)).toBe(distanceToProximityId(420, mode));
    }
  });

  it('only marks exact identifier matches as correct', () => {
    const a = { id: 'city-a', lat: 28.62, lon: 77.21 };
    const b = { id: 'city-b', lat: 28.62, lon: 77.21 }; // identical coordinates, different ID!
    expect(evaluateGuess(a, b, GAME_MODES.CITYLE)).toBe('very_hot');
    expect(evaluateGuess(a, a, GAME_MODES.CITYLE)).toBe('correct');
  });

  it('retains the warmest proximity color for Cityle districts with multiple guesses', () => {
    expect(isWarmerProximity('hot', 'warm')).toBe(true);
    expect(isWarmerProximity('cold', 'hot')).toBe(false);

    const guesses = [
      { id: 'c1', regionId: 'dist-1', proximityId: 'warm' },
      { id: 'c2', regionId: 'dist-1', proximityId: 'cold' }, // colder guess must NOT overwrite warmer!
      { id: 'c3', regionId: 'dist-2', proximityId: 'very_cold' },
    ];
    const colors = computeRegionColors(guesses, 'playing', 'c-target', GAME_MODES.CITYLE);
    expect(colors['dist-1']).toBe('warm');
    expect(colors['dist-2']).toBe('very_cold');

    // Warmer subsequent guess upgrades the district color
    const upgraded = [
      ...guesses,
      { id: 'c4', regionId: 'dist-1', proximityId: 'very_hot' },
    ];
    const colors2 = computeRegionColors(upgraded, 'playing', 'c-target', GAME_MODES.CITYLE);
    expect(colors2['dist-1']).toBe('very_hot');
  });
});
