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
      elapsedMs: 90_000,
      dateKey: '2026-12-25',
    });
    stats = recordGameOutcome(stats, {
      mode: GAME_MODES.STATELE,
      playType: PLAY_TYPES.DAILY,
      outcome: 'solved',
      attempts: 2,
      elapsedMs: 30_000,
      dateKey: '2026-12-26',
    });
    stats = recordGameOutcome(stats, {
      mode: GAME_MODES.STATELE,
      playType: PLAY_TYPES.PRACTICE,
      outcome: 'lost',
      attempts: 7,
      elapsedMs: 120_000,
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
    expect(daily.fastestSolve).toBe('00:30');
    expect(daily.averageSolveTime).toBe('01:00');
    expect(daily.lastCompletedTime).toBe('00:30');

    expect(practice.played).toBe(1);
    expect(practice.lost).toBe(1);
    expect(practice.abandoned).toBe(0);
    expect(practice.solved).toBe(0);
    expect(practice.currentStreak).toBe(0);
    expect(practice.lastCompletedTime).toBe('02:00');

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
      elapsedMs: 45_000,
      dateKey: '2026-12-25',
    });
    stats = recordGameOutcome(stats, {
      mode: GAME_MODES.CITYLE,
      playType: PLAY_TYPES.DAILY,
      outcome: 'abandoned',
      attempts: 6,
      elapsedMs: 110_000,
      dateKey: '2026-12-26',
    });
    expect(stats.cityle.daily.currentStreak).toBe(0);
    expect(stats.cityle.daily.maxStreak).toBe(1);
    expect(stats.cityle.daily.abandoned).toBe(1);
  });

  it('generates spoiler-free share text for solved and failed Statele games with time', () => {
    const solvedText = buildShareText({
      mode: GAME_MODES.STATELE,
      playType: PLAY_TYPES.DAILY,
      puzzleNumber: 24,
      status: 'solved',
      elapsedMs: 98_000,
      guesses: [
        { name: 'Kerala', proximityId: 'very_cold' },
        { name: 'Maharashtra', proximityId: 'warm' },
        { name: 'Rajasthan', proximityId: 'correct' },
      ],
    });
    expect(solvedText).toContain('indiadle. — Statele #024');
    expect(solvedText).toContain('Solved in 3/7 guesses');
    expect(solvedText).toContain('Time: 01:38');
    expect(solvedText).toContain('🟩');
    expect(solvedText).not.toContain('Rajasthan');
    expect(solvedText).not.toContain('Kerala');
    expect(solvedText).not.toContain('km');

    const lostText = buildShareText({
      mode: GAME_MODES.STATELE,
      playType: PLAY_TYPES.DAILY,
      puzzleNumber: 25,
      status: 'lost',
      elapsedMs: 134_000,
      guesses: Array.from({ length: 7 }, (_, i) => ({ name: `S${i}`, proximityId: 'warm' })),
    });
    expect(lostText).toContain('X/7 guesses');
    expect(lostText).toContain('Time: 02:14');
  });
});
