import { DATASET_VERSION, GAME_MODES, MODE_LIST, PLAY_TYPES } from './constants.js';
import { isConsecutiveDay } from './istTime.js';
import { ensureTimerFields, formatElapsedTime } from './timer.js';

const STORAGE_PREFIX = 'indiadle:v1:';

function safeGet(key, fallback = null) {
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeSet(key, value) {
  try {
    window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function createEmptyStats() {
  return {
    played: 0,
    solved: 0,
    lost: 0,
    abandoned: 0,
    totalSolvedAttempts: 0,
    bestAttempts: null,
    totalSolvedTimeMs: 0,
    fastestSolveMs: null,
    lastCompletedTimeMs: null,
    currentStreak: 0,
    maxStreak: 0,
    lastCompletedDateKey: null,
    lastSolvedDateKey: null,
    distribution: {
      '1-2': 0,
      '3-4': 0,
      '5-6': 0,
      '7-10': 0,
      '11-15': 0,
      '16+': 0,
    },
  };
}

function getBucketId(attempts) {
  if (attempts <= 2) return '1-2';
  if (attempts <= 4) return '3-4';
  if (attempts <= 6) return '5-6';
  if (attempts <= 10) return '7-10';
  if (attempts <= 15) return '11-15';
  return '16+';
}

export function loadAllStats() {
  const stored = safeGet('stats', null);
  const base = {};
  for (const mode of MODE_LIST) {
    base[mode] = {
      [PLAY_TYPES.DAILY]: { ...createEmptyStats(), ...(stored?.[mode]?.daily || {}) },
      [PLAY_TYPES.PRACTICE]: { ...createEmptyStats(), ...(stored?.[mode]?.practice || {}) },
    };
    base[mode].daily.distribution = {
      ...createEmptyStats().distribution,
      ...(stored?.[mode]?.daily?.distribution || {}),
    };
    base[mode].practice.distribution = {
      ...createEmptyStats().distribution,
      ...(stored?.[mode]?.practice?.distribution || {}),
    };
  }
  return base;
}

export function saveAllStats(stats) {
  return safeSet('stats', stats);
}

/**
 * Record completion (solved, lost, or abandoned) into the appropriate mode + playType stats bucket.
 * For daily mode, tracks calendar-day streaks across IST date keys.
 */
export function recordGameOutcome(stats, { mode, playType, outcome, attempts, elapsedMs = null, dateKey }) {
  const next = structuredClone(stats);
  const bucket = next[mode][playType];
  const validElapsed = Number.isFinite(elapsedMs) && elapsedMs >= 0 ? elapsedMs : null;

  bucket.played += 1;
  if (validElapsed !== null) {
    bucket.lastCompletedTimeMs = validElapsed;
  }

  if (outcome === 'solved') {
    bucket.solved += 1;
    bucket.totalSolvedAttempts += attempts;
    if (bucket.bestAttempts === null || attempts < bucket.bestAttempts) {
      bucket.bestAttempts = attempts;
    }
    if (validElapsed !== null) {
      bucket.totalSolvedTimeMs = (bucket.totalSolvedTimeMs || 0) + validElapsed;
      if (bucket.fastestSolveMs === null || validElapsed < bucket.fastestSolveMs) {
        bucket.fastestSolveMs = validElapsed;
      }
    }
    bucket.distribution[getBucketId(attempts)] = (bucket.distribution[getBucketId(attempts)] || 0) + 1;

    if (playType === PLAY_TYPES.DAILY) {
      if (isConsecutiveDay(bucket.lastSolvedDateKey, dateKey)) {
        bucket.currentStreak += 1;
      } else if (bucket.lastSolvedDateKey !== dateKey) {
        bucket.currentStreak = 1;
      }
      bucket.lastSolvedDateKey = dateKey;
      bucket.lastCompletedDateKey = dateKey;
      if (bucket.currentStreak > bucket.maxStreak) {
        bucket.maxStreak = bucket.currentStreak;
      }
    } else {
      bucket.currentStreak += 1;
      if (bucket.currentStreak > bucket.maxStreak) {
        bucket.maxStreak = bucket.currentStreak;
      }
    }
  } else {
    if (outcome === 'lost') {
      bucket.lost = (bucket.lost || 0) + 1;
    } else {
      bucket.abandoned = (bucket.abandoned || 0) + 1;
    }
    bucket.currentStreak = 0;
    if (playType === PLAY_TYPES.DAILY) {
      bucket.lastCompletedDateKey = dateKey;
    }
  }

  saveAllStats(next);
  return next;
}

export function loadDailyState(mode, dateKey) {
  const key = `daily:${mode}:${dateKey}`;
  const state = safeGet(key, null);
  if (!state || state.datasetVersion !== DATASET_VERSION) {
    return null;
  }
  return ensureTimerFields(state);
}

export function saveDailyState(mode, dateKey, state) {
  return safeSet(`daily:${mode}:${dateKey}`, { ...state, datasetVersion: DATASET_VERSION });
}

export function loadPracticeState(mode) {
  const state = safeGet(`practice:${mode}`, null);
  if (!state || state.datasetVersion !== DATASET_VERSION) {
    return null;
  }
  return ensureTimerFields(state);
}

export function savePracticeState(mode, state) {
  return safeSet(`practice:${mode}`, { ...state, datasetVersion: DATASET_VERSION });
}

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  confirmGiveUp: true,
  lastMode: GAME_MODES.STATELE,
  lastPlayType: PLAY_TYPES.DAILY,
};

export function resolveTheme(themePref, systemPrefersDark = true) {
  if (themePref === 'light') return 'light';
  if (themePref === 'dark') return 'dark';
  if (themePref === 'system') return systemPrefersDark ? 'dark' : 'light';
  return 'dark';
}

export function loadSettings() {
  const saved = safeGet('settings', {});
  return { ...DEFAULT_SETTINGS, ...saved };
}

export function saveSettings(settings) {
  return safeSet('settings', settings);
}

export function resetAllStats() {
  const fresh = {};
  for (const mode of MODE_LIST) {
    fresh[mode] = {
      [PLAY_TYPES.DAILY]: createEmptyStats(),
      [PLAY_TYPES.PRACTICE]: createEmptyStats(),
    };
  }
  saveAllStats(fresh);
  return fresh;
}

export function computeDerivedStats(bucket) {
  const solveRate = bucket.played > 0 ? Math.round((bucket.solved / bucket.played) * 100) : 0;
  const averageAttempts =
    bucket.solved > 0 ? (bucket.totalSolvedAttempts / bucket.solved).toFixed(1) : '—';
  const fastestSolve =
    bucket.fastestSolveMs !== null && bucket.fastestSolveMs !== undefined
      ? formatElapsedTime(bucket.fastestSolveMs)
      : '—';
  const averageSolveTime =
    bucket.solved > 0 && Number.isFinite(bucket.totalSolvedTimeMs) && bucket.totalSolvedTimeMs >= 0
      ? formatElapsedTime(bucket.totalSolvedTimeMs / bucket.solved)
      : '—';
  const lastCompletedTime =
    bucket.lastCompletedTimeMs !== null && bucket.lastCompletedTimeMs !== undefined
      ? formatElapsedTime(bucket.lastCompletedTimeMs)
      : '—';

  return {
    ...bucket,
    lost: bucket.lost || 0,
    abandoned: bucket.abandoned || 0,
    solveRate,
    averageAttempts,
    fastestSolve,
    averageSolveTime,
    lastCompletedTime,
  };
}
