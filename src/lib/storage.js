import { DATASET_VERSION, GAME_MODES, MODE_LIST, PLAY_TYPES } from './constants.js';
import { isConsecutiveDay } from './istTime.js';
import { ensureTimerFields, formatElapsedTime } from './timer.js';

const STORAGE_PREFIX = 'indiadle:v1:';
export const STORAGE_SCHEMA_VERSION = 2;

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

function safeRemove(key) {
  try {
    window.localStorage.removeItem(STORAGE_PREFIX + key);
  } catch {
    // ignore storage errors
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

export function createEmptyDailyCompletion() {
  return {
    completedDays: 0,
    currentStreak: 0,
    maxStreak: 0,
    lastCompletedDateKey: null,
    completedDateKeys: [],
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

/**
 * Safely migrate older localStorage structures to schema v2 (connected daily challenges + Tamilnadle).
 * - Preserves historical stats for Statele, Districtle, and Cityle and initializes Tamilnadle defaults.
 * - Preserves saved theme preferences and compatible practice sessions.
 * - Drops only incompatible old nationwide active daily Districtle/Cityle records lacking scopeStateId.
 * - Idempotent and safe against malformed/missing entries.
 */
export function runStorageMigration(todayDateKey = null) {
  const meta = safeGet('meta', { schemaVersion: 1 });
  if (meta && meta.schemaVersion >= STORAGE_SCHEMA_VERSION) {
    return;
  }

  // Ensure stats contain all 4 modes cleanly without losing historical numbers
  const existingStats = safeGet('stats', null);
  if (existingStats && typeof existingStats === 'object') {
    const migratedStats = {};
    for (const mode of MODE_LIST) {
      migratedStats[mode] = {
        [PLAY_TYPES.DAILY]: {
          ...createEmptyStats(),
          ...(existingStats?.[mode]?.daily || {}),
          distribution: {
            ...createEmptyStats().distribution,
            ...(existingStats?.[mode]?.daily?.distribution || {}),
          },
        },
        [PLAY_TYPES.PRACTICE]: {
          ...createEmptyStats(),
          ...(existingStats?.[mode]?.practice || {}),
          distribution: {
            ...createEmptyStats().distribution,
            ...(existingStats?.[mode]?.practice?.distribution || {}),
          },
        },
      };
    }
    safeSet('stats', migratedStats);
  }

  // Remove incompatible old nationwide daily Districtle/Cityle records lacking scopeStateId
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const toRemove = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const fullKey = window.localStorage.key(i);
        if (!fullKey || !fullKey.startsWith(STORAGE_PREFIX + 'daily:')) continue;
        const shortKey = fullKey.slice(STORAGE_PREFIX.length);
        if (
          shortKey.startsWith('daily:districtle:') ||
          shortKey.startsWith('daily:cityle:')
        ) {
          const parsed = safeGet(shortKey, null);
          if (!parsed || !parsed.scopeStateId) {
            toRemove.push(shortKey);
          }
        }
      }
      for (const k of toRemove) safeRemove(k);
    } catch {
      // ignore iteration issues
    }
  }

  // Migrate settings preserving user theme & preferences
  const settings = safeGet('settings', {});
  safeSet('settings', {
    ...DEFAULT_SETTINGS,
    ...(settings && typeof settings === 'object' ? settings : {}),
  });

  // Initialize daily completion tracker if missing
  if (!safeGet('daily-completion', null)) {
    safeSet('daily-completion', createEmptyDailyCompletion());
  }

  safeSet('meta', {
    schemaVersion: STORAGE_SCHEMA_VERSION,
    migratedAt: todayDateKey || new Date().toISOString().slice(0, 10),
  });
}

export function loadAllStats() {
  runStorageMigration();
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

export function loadDailyCompletion() {
  const stored = safeGet('daily-completion', null);
  return {
    ...createEmptyDailyCompletion(),
    ...(stored && typeof stored === 'object' ? stored : {}),
    completedDateKeys: Array.isArray(stored?.completedDateKeys) ? stored.completedDateKeys : [],
  };
}

export function recordDailyFullCompletion(dateKey) {
  if (!dateKey) return loadDailyCompletion();
  const current = loadDailyCompletion();
  if (current.completedDateKeys.includes(dateKey)) {
    return current;
  }

  const nextStreak = isConsecutiveDay(current.lastCompletedDateKey, dateKey)
    ? current.currentStreak + 1
    : 1;

  const updated = {
    completedDays: current.completedDays + 1,
    currentStreak: nextStreak,
    maxStreak: Math.max(current.maxStreak, nextStreak),
    lastCompletedDateKey: dateKey,
    completedDateKeys: [...current.completedDateKeys.slice(-90), dateKey],
  };
  safeSet('daily-completion', updated);
  return updated;
}

/**
 * Record completion (solved, lost, or abandoned) into the appropriate mode + playType stats bucket.
 * For daily mode, tracks calendar-day streaks across IST date keys and guards against duplicate recording.
 */
export function recordGameOutcome(
  stats,
  { mode, playType, outcome, attempts, elapsedMs = null, dateKey }
) {
  if (!stats?.[mode]?.[playType]) return stats;
  const next = structuredClone(stats);
  const bucket = next[mode][playType];

  // Prevent duplicate recording for the same daily puzzle date
  if (playType === PLAY_TYPES.DAILY && dateKey && bucket.lastCompletedDateKey === dateKey) {
    return next;
  }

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

export function loadPracticeState(mode, scopeStateId = null) {
  // Scope Districtle and Cityle practice sessions by state ID so switching states preserves progress
  const key =
    (mode === GAME_MODES.DISTRICTLE || mode === GAME_MODES.CITYLE) && scopeStateId
      ? `practice:${mode}:${scopeStateId}`
      : `practice:${mode}`;
  const state = safeGet(key, null);
  if (!state || state.datasetVersion !== DATASET_VERSION) {
    return null;
  }
  return ensureTimerFields(state);
}

export function savePracticeState(mode, state, scopeStateId = null) {
  const effectiveScope = scopeStateId || state?.scopeStateId || null;
  const key =
    (mode === GAME_MODES.DISTRICTLE || mode === GAME_MODES.CITYLE) && effectiveScope
      ? `practice:${mode}:${effectiveScope}`
      : `practice:${mode}`;
  return safeSet(key, { ...state, datasetVersion: DATASET_VERSION });
}

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  confirmGiveUp: true,
  lastMode: GAME_MODES.STATELE,
  lastPlayType: PLAY_TYPES.DAILY,
  practiceStateId: 'in-ka',
};

export function resolveTheme(themePref, systemPrefersDark = true) {
  if (themePref === 'light') return 'light';
  if (themePref === 'dark') return 'dark';
  if (themePref === 'system') return systemPrefersDark ? 'dark' : 'light';
  return 'dark';
}

export function loadSettings() {
  const saved = safeGet('settings', {});
  const merged = { ...DEFAULT_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}) };
  if (!MODE_LIST.includes(merged.lastMode)) {
    merged.lastMode = GAME_MODES.STATELE;
  }
  return merged;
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
  safeSet('daily-completion', createEmptyDailyCompletion());
  return fresh;
}

export function computeDerivedStats(bucket) {
  const safe = { ...createEmptyStats(), ...(bucket || {}) };
  const solveRate = safe.played > 0 ? Math.round((safe.solved / safe.played) * 100) : 0;
  const averageAttempts =
    safe.solved > 0 ? (safe.totalSolvedAttempts / safe.solved).toFixed(1) : '—';
  const fastestSolve =
    safe.fastestSolveMs !== null && safe.fastestSolveMs !== undefined
      ? formatElapsedTime(safe.fastestSolveMs)
      : '—';
  const averageSolveTime =
    safe.solved > 0 && Number.isFinite(safe.totalSolvedTimeMs) && safe.totalSolvedTimeMs >= 0
      ? formatElapsedTime(safe.totalSolvedTimeMs / safe.solved)
      : '—';
  const lastCompletedTime =
    safe.lastCompletedTimeMs !== null && safe.lastCompletedTimeMs !== undefined
      ? formatElapsedTime(safe.lastCompletedTimeMs)
      : '—';

  return {
    ...safe,
    lost: safe.lost || 0,
    abandoned: safe.abandoned || 0,
    solveRate,
    averageAttempts,
    fastestSolve,
    averageSolveTime,
    lastCompletedTime,
  };
}
