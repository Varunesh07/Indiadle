import { describe, expect, it } from 'vitest';
import {
  computeElapsedMs,
  ensureTimerFields,
  formatElapsedTime,
  pauseTimerState,
  resumeTimerState,
} from '../../src/lib/timer.js';

describe('gameplay timer helpers', () => {
  it('formats MM:SS and switches to HH:MM:SS after one hour', () => {
    expect(formatElapsedTime(0)).toBe('00:00');
    expect(formatElapsedTime(900)).toBe('00:00');
    expect(formatElapsedTime(84_000)).toBe('01:24');
    expect(formatElapsedTime(3_599_000)).toBe('59:59');
    expect(formatElapsedTime(3_600_000)).toBe('01:00:00');
    expect(formatElapsedTime(3_725_000)).toBe('01:02:05');
    expect(formatElapsedTime(-5000)).toBe('00:00');
  });

  it('pauses and resumes cleanly without drift', () => {
    const started = {
      status: 'playing',
      timerStarted: true,
      elapsedMs: 12_000,
      timerLastResumedAt: 100_000,
    };
    expect(computeElapsedMs(started, 105_000)).toBe(17_000);

    const paused = pauseTimerState(started, 105_000);
    expect(paused.elapsedMs).toBe(17_000);
    expect(paused.timerLastResumedAt).toBeNull();
    expect(computeElapsedMs(paused, 999_999)).toBe(17_000);

    const resumed = resumeTimerState(paused, 200_000);
    expect(resumed.timerLastResumedAt).toBe(200_000);
    expect(computeElapsedMs(resumed, 203_000)).toBe(20_000);
  });

  it('backfills legacy saved games safely', () => {
    const legacyNoGuesses = { mode: 'statele', guesses: [], status: 'playing' };
    const normEmpty = ensureTimerFields(legacyNoGuesses);
    expect(normEmpty.elapsedMs).toBe(0);
    expect(normEmpty.timerStarted).toBe(false);
    expect(normEmpty.timerLastResumedAt).toBeNull();

    const legacyWithGuesses = {
      mode: 'districtle',
      guesses: [{ id: 'in-mh-pune' }],
      status: 'playing',
    };
    const normActive = ensureTimerFields(legacyWithGuesses);
    expect(normActive.elapsedMs).toBe(0);
    expect(normActive.timerStarted).toBe(true);
    expect(normActive.timerLastResumedAt).toBeNull();
  });
});
