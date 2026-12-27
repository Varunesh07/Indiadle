import { DATASET_VERSION, PUZZLE_RULE_VERSION } from './constants.js';
import { getDailyPuzzleNumber } from './istTime.js';

/**
 * FNV-1a 32-bit string hash for deterministic cross-browser seeding.
 */
function hashString(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Mulberry32 deterministic PRNG.
 */
function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle(items, seedString) {
  const arr = [...items];
  const rng = createRng(hashString(seedString));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Return eligible target items sorted canonically by stable identifier so
 * dataset reordering never alters daily puzzle answers.
 */
export function getCanonicalTargetPool(items) {
  return [...items].sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * Deterministically select the daily target for a mode and IST dateKey.
 * Uses full-pool cycle shuffling so every eligible target appears once per cycle
 * before repeating (e.g., all 36 states & UTs before any Statele repeat).
 */
export function selectDailyTarget(mode, dateKey, targetPool) {
  if (!targetPool || targetPool.length === 0) {
    throw new Error(`Empty target pool for mode: ${mode}`);
  }
  const canonical = getCanonicalTargetPool(targetPool);
  const puzzleNumber = getDailyPuzzleNumber(dateKey);
  const zeroBased = puzzleNumber - 1;
  const cycleIndex = Math.floor(zeroBased / canonical.length);
  const indexInCycle = zeroBased % canonical.length;

  const seed = `${PUZZLE_RULE_VERSION}:${DATASET_VERSION}:${mode}:cycle-${cycleIndex}`;
  const shuffled = seededShuffle(canonical, seed);

  // Guard against same item appearing on last day of cycle N and first day of cycle N+1
  if (cycleIndex > 0 && indexInCycle === 0 && canonical.length > 1) {
    const prevSeed = `${PUZZLE_RULE_VERSION}:${DATASET_VERSION}:${mode}:cycle-${cycleIndex - 1}`;
    const prevShuffled = seededShuffle(canonical, prevSeed);
    const prevLastId = prevShuffled[canonical.length - 1].id;
    if (shuffled[0].id === prevLastId) {
      [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
    }
  }

  return {
    target: shuffled[indexInCycle],
    puzzleNumber,
    dateKey,
    datasetVersion: DATASET_VERSION,
  };
}

/**
 * Deterministically pick a single item from a pool using a custom seed string.
 */
export function selectSeededItem(pool, seedString) {
  if (!pool || pool.length === 0) return null;
  const canonical = getCanonicalTargetPool(pool);
  const rng = createRng(hashString(seedString));
  const idx = Math.floor(rng() * canonical.length);
  return canonical[Math.min(idx, canonical.length - 1)];
}

/**
 * Generate the complete deterministic connected daily challenge bundle for an IST date.
 * - Statele: full-cycle shuffle across all 36 states & UTs (preserves existing schedule)
 * - Districtle: deterministically selected from today's Statele state's districts
 * - Cityle: deterministically selected from today's Statele state's eligible target cities
 * - Tamilnadle: independent full-cycle shuffle across all 38 Tamil Nadu districts
 */
export function getDailyChallengeBundle(dateKey, { statesPool, getDistricts, getTargetCities, tnDistricts }) {
  const stateleInfo = selectDailyTarget('statele', dateKey, statesPool);
  const state = stateleInfo.target;

  const stateDistricts = getDistricts(state.id) || [];
  const stateTargetCities = getTargetCities(state.id) || [];

  const distTarget =
    stateDistricts.length > 0
      ? selectSeededItem(
          stateDistricts,
          `${PUZZLE_RULE_VERSION}:${DATASET_VERSION}:daily-districtle:${dateKey}:${state.id}`
        )
      : null;

  const cityTarget =
    stateTargetCities.length > 0
      ? selectSeededItem(
          stateTargetCities,
          `${PUZZLE_RULE_VERSION}:${DATASET_VERSION}:daily-cityle:${dateKey}:${state.id}`
        )
      : null;

  const tnInfo =
    tnDistricts && tnDistricts.length > 0
      ? selectDailyTarget('tamilnadle', dateKey, tnDistricts)
      : { target: null, puzzleNumber: stateleInfo.puzzleNumber };

  return {
    dateKey,
    puzzleNumber: stateleInfo.puzzleNumber,
    datasetVersion: DATASET_VERSION,
    statele: {
      target: state,
      eligibleCount: statesPool.length,
      available: true,
    },
    districtle: {
      scopeStateId: state.id,
      scopeStateName: state.name,
      target: distTarget,
      eligibleCount: stateDistricts.length,
      available: stateDistricts.length > 0 && Boolean(distTarget),
    },
    cityle: {
      scopeStateId: state.id,
      scopeStateName: state.name,
      target: cityTarget,
      eligibleCount: stateTargetCities.length,
      available: stateTargetCities.length > 0 && Boolean(cityTarget),
    },
    tamilnadle: {
      scopeStateId: 'in-tn',
      scopeStateName: 'Tamil Nadu',
      target: tnInfo.target,
      eligibleCount: tnDistricts?.length || 0,
      available: Boolean(tnInfo.target),
    },
  };
}

/**
 * Randomly pick an eligible target for unlimited practice mode,
 * avoiding immediate repetition of the previous target id when possible.
 */
export function selectPracticeTarget(targetPool, previousTargetId = null, randomFn = Math.random) {
  if (!targetPool || targetPool.length === 0) {
    throw new Error('Empty practice target pool');
  }
  const candidates =
    targetPool.length > 1 && previousTargetId
      ? targetPool.filter((item) => item.id !== previousTargetId)
      : targetPool;
  const idx = Math.floor(randomFn() * candidates.length);
  return candidates[Math.min(idx, candidates.length - 1)];
}
