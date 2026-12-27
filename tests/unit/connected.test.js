import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useGameSession } from '../../src/hooks/useGameSession.js';
import {
  GAME_MODES,
  PLAY_TYPES,
  STATELE_MAX_GUESSES,
  TAMILNADLE_MAX_GUESSES,
  TAMILNADU_STATE_ID,
} from '../../src/lib/constants.js';
import {
  STATES_META,
  TN_DISTRICTS_META,
  getDistrictsForState,
  getRegionExtentKm,
  getTargetCitiesForState,
} from '../../src/lib/mapData.js';
import { getISTDateKey } from '../../src/lib/istTime.js';
import { getDailyChallengeBundle, selectDailyTarget } from '../../src/lib/puzzleSelector.js';
import {
  STORAGE_SCHEMA_VERSION,
  loadAllStats,
  loadDailyState,
  runStorageMigration,
  saveDailyState,
  saveSettings,
} from '../../src/lib/storage.js';
import { distanceToProximityId, getScaledThresholdsKm } from '../../src/lib/proximity.js';
import { buildDailySummaryShareText, buildShareText } from '../../src/lib/share.js';

describe('connected daily challenges & Tamilnadle', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('deterministically binds daily Districtle and Cityle answers to the daily Statele state', () => {
    const dateKey = '2026-12-27';
    const args = {
      statesPool: STATES_META,
      getDistricts: getDistrictsForState,
      getTargetCities: getTargetCitiesForState,
      tnDistricts: TN_DISTRICTS_META,
    };
    const b1 = getDailyChallengeBundle(dateKey, args);
    const b2 = getDailyChallengeBundle(dateKey, args);
    expect(b1).toEqual(b2);
    expect(b1.districtle.target.stateId).toBe(b1.statele.target.id);
    expect(b1.cityle.target.stateId).toBe(b1.statele.target.id);
    expect(b1.tamilnadle.scopeStateId).toBe(TAMILNADU_STATE_ID);
    expect(b1.tamilnadle.eligibleCount).toBe(38);
  });

  it('locks Districtle and Cityle initially, never leaks state, and unlocks on win, loss, or give-up', () => {
    const { result } = renderHook(() => useGameSession(GAME_MODES.DISTRICTLE, PLAY_TYPES.DAILY));
    expect(result.current.isCurrentModeLocked).toBe(true);
    expect(result.current.effectiveScopeStateId).toBeNull();
    expect(result.current.effectiveScopeStateName).toBeNull();
    expect(result.current.activeGuessPool).toEqual([]);
    expect(result.current.dailyStatuses.districtle.status).toBe('locked');
    expect(result.current.dailyStatuses.cityle.status).toBe('locked');
    expect(result.current.dailyStatuses.tamilnadle.status).toBe('available');

    // Give up Statele -> unlocks both Districtle and Cityle
    act(() => {
      result.current.switchSession(GAME_MODES.STATELE, PLAY_TYPES.DAILY);
    });
    act(() => {
      result.current.giveUp();
    });

    expect(result.current.isStateleDailyFinished).toBe(true);
    expect(result.current.dailyStatuses.districtle.status).toBe('available');
    expect(result.current.dailyStatuses.cityle.status).toBe('available');

    act(() => {
      result.current.switchSession(GAME_MODES.DISTRICTLE, PLAY_TYPES.DAILY);
    });
    expect(result.current.isCurrentModeLocked).toBe(false);
    expect(result.current.effectiveScopeStateId).toBe(
      result.current.dailyBundle.statele.target.id
    );

    // Out-of-state guess must be rejected without consuming attempts
    const otherStateDist = getDistrictsForState(
      STATES_META.find((s) => s.id !== result.current.effectiveScopeStateId).id
    )[0];
    act(() => {
      const rejected = result.current.submitGuess(otherStateDist);
      expect(rejected.ok).toBe(false);
      expect(rejected.reason).toBe('out_of_scope');
    });
    expect(result.current.game.guesses.length).toBe(0);
  });

  it('enforces all 38 Tamil Nadu districts and 7-guess limit in Tamilnadle', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-27T10:00:00Z'));

    expect(TN_DISTRICTS_META.length).toBe(38);
    expect(TN_DISTRICTS_META.some((d) => d.id === 'in-tn-mayiladuthurai')).toBe(true);

    const dateKey = getISTDateKey();
    const { target } = selectDailyTarget(GAME_MODES.TAMILNADLE, dateKey, TN_DISTRICTS_META);
    const wrongs = TN_DISTRICTS_META.filter((d) => d.id !== target.id);

    const { result } = renderHook(() => useGameSession(GAME_MODES.TAMILNADLE, PLAY_TYPES.DAILY));
    expect(result.current.maxGuesses).toBe(TAMILNADLE_MAX_GUESSES);
    expect(result.current.maxGuesses).toBe(7);
    expect(result.current.isCurrentModeLocked).toBe(false);

    // 6 wrong guesses + 1 duplicate -> still playing at 6/7
    for (let i = 0; i < 6; i++) {
      act(() => result.current.submitGuess(wrongs[i]));
      act(() => vi.advanceTimersByTime(3000));
    }
    act(() => {
      const dup = result.current.submitGuess(wrongs[0]);
      expect(dup.ok).toBe(false);
      expect(dup.reason).toBe('duplicate');
    });
    expect(result.current.game.guesses.length).toBe(6);

    // 7th attempt correct -> WIN
    act(() => {
      const res = result.current.submitGuess(target);
      expect(res.solved).toBe(true);
      expect(res.lost).toBe(false);
    });
    expect(result.current.game.status).toBe('solved');
    expect(result.current.stats.tamilnadle.daily.solved).toBe(1);
    expect(result.current.game.elapsedMs).toBe(18_000);
  });

  it('marks Tamilnadle lost after 7 incorrect guesses and reveals target', () => {
    const dateKey = getISTDateKey();
    const { target } = selectDailyTarget(GAME_MODES.TAMILNADLE, dateKey, TN_DISTRICTS_META);
    const wrongs = TN_DISTRICTS_META.filter((d) => d.id !== target.id);

    const { result } = renderHook(() => useGameSession(GAME_MODES.TAMILNADLE, PLAY_TYPES.DAILY));
    for (let i = 0; i < 7; i++) {
      act(() => result.current.submitGuess(wrongs[i]));
    }
    expect(result.current.game.status).toBe('lost');
    expect(result.current.revealedRegionId).toBe(target.id);
    expect(result.current.stats.tamilnadle.daily.lost).toBe(1);
    expect(result.current.stats.tamilnadle.daily.currentStreak).toBe(0);
  });

  it('unlocks Districtle/Cityle independently in Unlimited Practice and scopes by selected state', () => {
    const { result } = renderHook(() =>
      useGameSession(GAME_MODES.DISTRICTLE, PLAY_TYPES.PRACTICE, 'in-kl')
    );
    expect(result.current.isCurrentModeLocked).toBe(false);
    expect(result.current.effectiveScopeStateId).toBe('in-kl');
    expect(result.current.activeGuessPool.every((d) => d.stateId === 'in-kl')).toBe(true);

    // Switch practice state to Rajasthan -> map/pool switches cleanly without affecting daily
    act(() => {
      result.current.changePracticeState('in-rj');
    });
    expect(result.current.effectiveScopeStateId).toBe('in-rj');
    expect(result.current.activeGuessPool.every((d) => d.stateId === 'in-rj')).toBe(true);
    expect(result.current.dailyStatuses.districtle.status).toBe('locked');
  });

  it('calibrates proximity proportionally for both large and small states', () => {
    const tnExtent = getRegionExtentKm(GAME_MODES.TAMILNADLE, TAMILNADU_STATE_ID);
    const goaExtent = getRegionExtentKm(GAME_MODES.DISTRICTLE, 'in-ga');
    expect(tnExtent).toBeGreaterThan(450);
    expect(goaExtent).toBeLessThan(120);

    const tnThresh = getScaledThresholdsKm(tnExtent);
    const goaThresh = getScaledThresholdsKm(goaExtent);
    expect(goaThresh.hot).toBeLessThan(tnThresh.hot);

    // Monotonicity holds for calibrated Tamil Nadu thresholds
    expect(distanceToProximityId(10, GAME_MODES.TAMILNADLE, tnExtent)).toBe('very_hot');
    expect(distanceToProximityId(tnExtent, GAME_MODES.TAMILNADLE, tnExtent)).toBe('very_cold');
  });

  it('migrates v1 localStorage safely, preserves stats/theme, and drops incompatible nationwide daily district/city sessions', () => {
    saveSettings({ theme: 'light', lastMode: 'statele', lastPlayType: 'daily', confirmGiveUp: true });
    window.localStorage.setItem(
      'indiadle:v1:stats',
      JSON.stringify({
        statele: {
          daily: { played: 5, solved: 4, lost: 1, abandoned: 0, totalSolvedAttempts: 16, bestAttempts: 2 },
        },
      })
    );
    window.localStorage.setItem(
      'indiadle:v1:meta',
      JSON.stringify({ schemaVersion: 1 })
    );
    saveDailyState(GAME_MODES.DISTRICTLE, '2026-12-27', {
      mode: GAME_MODES.DISTRICTLE,
      playType: PLAY_TYPES.DAILY,
      dateKey: '2026-12-27',
      targetId: 'in-up-lucknow',
      guesses: [],
      status: 'playing',
    });

    runStorageMigration('2026-12-27');

    const meta = JSON.parse(window.localStorage.getItem('indiadle:v1:meta'));
    expect(meta.schemaVersion).toBe(STORAGE_SCHEMA_VERSION);
    expect(loadDailyState(GAME_MODES.DISTRICTLE, '2026-12-27')).toBeNull();
    const stats = loadAllStats();
    expect(stats.statele.daily.played).toBe(5);
    expect(stats.statele.daily.solved).toBe(4);
    expect(stats.tamilnadle.daily.played).toBe(0);
    expect(JSON.parse(window.localStorage.getItem('indiadle:v1:settings')).theme).toBe('light');
  });

  it('builds spoiler-free Tamilnadle and combined daily summary share text', () => {
    const tnShare = buildShareText({
      mode: GAME_MODES.TAMILNADLE,
      playType: PLAY_TYPES.DAILY,
      puzzleNumber: 25,
      status: 'solved',
      elapsedMs: 92_000,
      guesses: [
        { name: 'Chennai', proximityId: 'cold' },
        { name: 'Madurai', proximityId: 'warm' },
        { name: 'Coimbatore', proximityId: 'correct' },
      ],
    });
    expect(tnShare).toContain('Tamilnadle #025');
    expect(tnShare).toContain('Solved in 3/7 guesses');
    expect(tnShare).toContain('Time: 01:32');
    expect(tnShare).not.toContain('Coimbatore');

    const daySummary = buildDailySummaryShareText({
      puzzleNumber: 25,
      statuses: {
        statele: { status: 'solved', attempts: 4, elapsedMs: 42_000 },
        districtle: { status: 'solved', attempts: 6, elapsedMs: 134_000 },
        cityle: { status: 'lost', attempts: 7, elapsedMs: 201_000 },
        tamilnadle: { status: 'solved', attempts: 3, elapsedMs: 58_000 },
      },
    });
    expect(daySummary).toContain('Daily Challenge #025');
    expect(daySummary).toContain(`Statele: 4/${STATELE_MAX_GUESSES} — 00:42`);
    expect(daySummary).toContain('Districtle: 6/7 — 02:14');
    expect(daySummary).toContain('Cityle: X/7 — 03:21');
    expect(daySummary).toContain(`Tamilnadle: 3/${TAMILNADLE_MAX_GUESSES} — 00:58`);
    expect(daySummary).toContain('Challenges completed: 4/4');
    expect(daySummary).toContain('Total active time: 07:15');
  });
});
