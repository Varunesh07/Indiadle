import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useGameSession } from '../../src/hooks/useGameSession.js';
import { GAME_MODES, PLAY_TYPES, STATELE_MAX_GUESSES } from '../../src/lib/constants.js';
import { TARGET_POOLS } from '../../src/lib/mapData.js';
import { getISTDateKey } from '../../src/lib/istTime.js';
import { selectDailyTarget } from '../../src/lib/puzzleSelector.js';
import { saveDailyState } from '../../src/lib/storage.js';

describe('useGameSession Statele limit & stopwatch', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('solves Statele on attempt 1 and keeps timer stopped at 00:00', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-26T10:00:00Z'));

    const dateKey = getISTDateKey();
    const { target } = selectDailyTarget(GAME_MODES.STATELE, dateKey, TARGET_POOLS.statele);
    const { result } = renderHook(() => useGameSession(GAME_MODES.STATELE, PLAY_TYPES.DAILY));

    expect(result.current.maxGuesses).toBe(STATELE_MAX_GUESSES);
    expect(result.current.game.timerStarted).toBe(false);

    act(() => {
      const res = result.current.submitGuess(target);
      expect(res.ok).toBe(true);
      expect(res.solved).toBe(true);
      expect(res.lost).toBe(false);
    });

    expect(result.current.game.status).toBe('solved');
    expect(result.current.game.guesses.length).toBe(1);
    expect(result.current.game.timerLastResumedAt).toBeNull();
    expect(result.current.game.elapsedMs).toBe(0);
    expect(result.current.stats.statele.daily.solved).toBe(1);
    expect(result.current.stats.statele.daily.currentStreak).toBe(1);
  });

  it('allows solving Statele on the 7th attempt and ignores duplicates', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-26T10:00:00Z'));

    const dateKey = getISTDateKey();
    const { target } = selectDailyTarget(GAME_MODES.STATELE, dateKey, TARGET_POOLS.statele);
    const wrongs = TARGET_POOLS.statele.filter((s) => s.id !== target.id);

    const { result } = renderHook(() => useGameSession(GAME_MODES.STATELE, PLAY_TYPES.DAILY));

    // Make 6 wrong guesses + 1 duplicate
    for (let i = 0; i < 6; i++) {
      act(() => {
        result.current.submitGuess(wrongs[i]);
      });
      act(() => {
        vi.advanceTimersByTime(5000);
      });
    }

    act(() => {
      const dup = result.current.submitGuess(wrongs[0]);
      expect(dup.ok).toBe(false);
      expect(dup.reason).toBe('duplicate');
    });
    expect(result.current.game.guesses.length).toBe(6);

    // 7th guess correct -> counts as SOLVED
    act(() => {
      const res = result.current.submitGuess(target);
      expect(res.solved).toBe(true);
      expect(res.lost).toBe(false);
    });

    expect(result.current.game.status).toBe('solved');
    expect(result.current.game.guesses.length).toBe(7);
    expect(result.current.game.elapsedMs).toBe(30_000);
    expect(result.current.stats.statele.daily.solved).toBe(1);
    expect(result.current.stats.statele.daily.lost).toBe(0);
    expect(result.current.stats.statele.daily.fastestSolveMs).toBe(30_000);
  });

  it('marks Statele as lost after 7 wrong guesses, breaks streak, and reveals target distinctly', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-26T10:00:00Z'));

    const dateKey = getISTDateKey();
    const { target } = selectDailyTarget(GAME_MODES.STATELE, dateKey, TARGET_POOLS.statele);
    const wrongs = TARGET_POOLS.statele.filter((s) => s.id !== target.id);

    const { result } = renderHook(() => useGameSession(GAME_MODES.STATELE, PLAY_TYPES.DAILY));

    for (let i = 0; i < 7; i++) {
      act(() => {
        const res = result.current.submitGuess(wrongs[i]);
        if (i === 6) {
          expect(res.lost).toBe(true);
          expect(res.focusRegionId).toBe(target.id);
        }
      });
      act(() => {
        vi.advanceTimersByTime(2000);
      });
    }

    expect(result.current.game.status).toBe('lost');
    expect(result.current.revealedRegionId).toBe(target.id);
    expect(result.current.game.timerLastResumedAt).toBeNull();
    expect(result.current.game.elapsedMs).toBe(12_000);
    expect(result.current.stats.statele.daily.lost).toBe(1);
    expect(result.current.stats.statele.daily.currentStreak).toBe(0);
    expect(result.current.guessedRegionTooltips[target.id].bestProximityId).toBe('revealed');

    // Further guesses must be rejected
    act(() => {
      const blocked = result.current.submitGuess(target);
      expect(blocked.ok).toBe(false);
    });
  });

  it('applies 7-guess limit to Districtle and maintains independent timers across modes', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-26T10:00:00Z'));

    const { result } = renderHook(() =>
      useGameSession(GAME_MODES.DISTRICTLE, PLAY_TYPES.PRACTICE, 'in-up')
    );
    expect(result.current.maxGuesses).toBe(7);

    const distPool = result.current.activeGuessPool;
    const distWrongs = distPool.filter((d) => d.id !== result.current.game.targetId);

    for (let i = 0; i < 4; i++) {
      act(() => {
        result.current.submitGuess(distWrongs[i]);
      });
    }
    expect(result.current.game.status).toBe('playing');
    expect(result.current.game.guesses.length).toBe(4);

    act(() => {
      vi.advanceTimersByTime(10_000);
    });

    // Switch to Cityle practice -> pauses Districtle at 10s, Cityle starts fresh at 0s with 7-guess limit
    act(() => {
      result.current.switchSession(GAME_MODES.CITYLE, PLAY_TYPES.PRACTICE, 'in-up');
    });
    expect(result.current.maxGuesses).toBe(7);
    expect(result.current.game.elapsedMs).toBe(0);
    expect(result.current.game.timerStarted).toBe(false);

    // Advance while on Cityle without guessing -> Districtle must NOT accumulate time
    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    act(() => {
      result.current.switchSession(GAME_MODES.DISTRICTLE, PLAY_TYPES.PRACTICE, 'in-up');
    });
    expect(result.current.game.elapsedMs).toBe(10_000);
    expect(result.current.game.timerLastResumedAt).not.toBeNull();

    // Exhausting remaining 3 wrong guesses (total 7) marks Districtle as lost
    for (let i = 4; i < 7; i++) {
      act(() => {
        result.current.submitGuess(distWrongs[i]);
      });
    }
    expect(result.current.game.status).toBe('lost');
    expect(result.current.game.guesses.length).toBe(7);
  });

  it('loads legacy saved game without timer fields cleanly', () => {
    const dateKey = getISTDateKey();
    const { target } = selectDailyTarget(GAME_MODES.STATELE, dateKey, TARGET_POOLS.statele);
    const wrong = TARGET_POOLS.statele.find((s) => s.id !== target.id);

    saveDailyState(GAME_MODES.STATELE, dateKey, {
      mode: GAME_MODES.STATELE,
      playType: PLAY_TYPES.DAILY,
      dateKey,
      puzzleNumber: 361,
      targetId: target.id,
      guesses: [
        {
          id: wrong.id,
          name: wrong.name,
          type: wrong.type,
          regionId: wrong.id,
          proximityId: 'warm',
        },
      ],
      status: 'playing',
      startedAt: Date.now() - 1000,
      completedAt: null,
    });

    const { result } = renderHook(() => useGameSession(GAME_MODES.STATELE, PLAY_TYPES.DAILY));
    expect(result.current.game.guesses.length).toBe(1);
    expect(result.current.game.elapsedMs).toBe(0);
    expect(result.current.game.timerStarted).toBe(true);
  });
});
