import { describe, expect, it } from 'vitest';
import {
  computeDerivedStats,
  createEmptyStats,
  loadAllStats,
  recordGameOutcome,
  resetAllStats,
} from '../../src/lib/storage.js';
import { buildShareText } from '../../src/lib/share.js';
import { GAME_MODES, PLAY_TYPES } from '../../src/lib/constants.js';

describe('stats persistence & spoiler-free sharing', () => {
  it('tracks daily and practice stats separately with IST streaks', () => {
    let stats = loadAllStats();
    stats = recordGameOutcome(stats, {
      mode: GAME_MODES.STATELE,
      playType: PLAY_TYPES.DAILY,
      outcome: 'solved',
      attempts: 4,
      dateKey: '2026-12-25',
    });
    stats = recordGameOutcome(stats, {
      mode: GAME_MODES.STATELE,
      playType: PLAY_TYPES.DAILY,
      outcome: 'solved',
      attempts: 2,
      dateKey: '2026-12-26',
    });
    stats = recordGameOutcome(stats, {
      mode: GAME_MODES.STATELE,
      playType: PLAY_TYPES.PRACTICE,
      outcome: 'abandoned',
      attempts: 5,
      dateKey: null,
    });

    const daily = computeDerivedStats(stats.statele.daily);
    const practice = computeDerivedStats(stats.statele.practice);

    expect(daily.played).toBe(2);
    expect(daily.solved).toBe(2);
    expect(daily.currentStreak).toBe(2);
    expect(daily.maxStreak).toBe(2);
    expect(daily.bestAttempts).toBe(2);
    expect(daily.solveRate).toBe(100);
    expect(daily.averageAttempts).toBe('3.0');

    expect(practice.played).toBe(1);
    expect(practice.abandoned).toBe(1);
    expect(practice.solved).toBe(0);
    expect(practice.currentStreak).toBe(0);

    const fresh = resetAllStats();
    expect(fresh.statele.daily).toEqual(createEmptyStats());
  });

  it('breaks daily streak when player gives up', () => {
    let stats = loadAllStats();
    stats = recordGameOutcome(stats, {
      mode: GAME_MODES.CITYLE,
      playType: PLAY_TYPES.DAILY,
      outcome: 'solved',
      attempts: 3,
      dateKey: '2026-12-25',
    });
    stats = recordGameOutcome(stats, {
      mode: GAME_MODES.CITYLE,
      playType: PLAY_TYPES.DAILY,
      outcome: 'abandoned',
      attempts: 6,
      dateKey: '2026-12-26',
    });
    expect(stats.cityle.daily.currentStreak).toBe(0);
    expect(stats.cityle.daily.maxStreak).toBe(1);
    expect(stats.cityle.daily.abandoned).toBe(1);
  });

  it('generates spoiler-free share text without revealing the target name', () => {
    const text = buildShareText({
      mode: GAME_MODES.STATELE,
      playType: PLAY_TYPES.DAILY,
      puzzleNumber: 24,
      status: 'solved',
      guesses: [
        { name: 'Kerala', proximityId: 'very_cold' },
        { name: 'Maharashtra', proximityId: 'warm' },
        { name: 'Rajasthan', proximityId: 'correct' },
      ],
    });
    expect(text).toContain('indiadle. — Statele #024');
    expect(text).toContain('Solved in 3 guesses');
    expect(text).toContain('🟩');
    expect(text).not.toContain('Rajasthan');
    expect(text).not.toContain('Kerala');
    expect(text).not.toContain('km');
  });
});
