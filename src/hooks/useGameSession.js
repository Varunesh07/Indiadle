import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GAME_MODES, MAX_GUESSES_BY_MODE, PLAY_TYPES } from '../lib/constants.js';
import { evaluateGuess, isWarmerProximity } from '../lib/proximity.js';
import { getISTDateKey } from '../lib/istTime.js';
import { selectDailyTarget, selectPracticeTarget } from '../lib/puzzleSelector.js';
import { TARGET_POOLS, getItemById, getRegionIdForGuess } from '../lib/mapData.js';
import {
  computeElapsedMs,
  ensureTimerFields,
  pauseTimerState,
  resumeTimerState,
} from '../lib/timer.js';
import {
  loadAllStats,
  loadDailyState,
  loadPracticeState,
  recordGameOutcome,
  resetAllStats as clearStoredStats,
  saveDailyState,
  savePracticeState,
} from '../lib/storage.js';

function persistGame(game) {
  if (!game) return;
  if (game.playType === PLAY_TYPES.DAILY) {
    saveDailyState(game.mode, game.dateKey, game);
  } else {
    savePracticeState(game.mode, game);
  }
}

function createInitialDailyGame(mode, dateKey) {
  const { target, puzzleNumber } = selectDailyTarget(mode, dateKey, TARGET_POOLS[mode]);
  const saved = loadDailyState(mode, dateKey);
  if (saved && saved.targetId === target.id) {
    const normalized = ensureTimerFields(saved);
    if (normalized.status === 'playing' && normalized.timerStarted) {
      return resumeTimerState(normalized);
    }
    return normalized;
  }
  return {
    mode,
    playType: PLAY_TYPES.DAILY,
    dateKey,
    puzzleNumber,
    targetId: target.id,
    guesses: [], // [{ id, name, stateName, districtName, regionId, proximityId }]
    status: 'playing', // 'playing' | 'solved' | 'lost' | 'abandoned'
    elapsedMs: 0,
    timerStarted: false,
    timerLastResumedAt: null,
    startedAt: Date.now(),
    completedAt: null,
  };
}

function createInitialPracticeGame(mode, previousTargetId = null, forceNew = false) {
  if (!forceNew) {
    const saved = loadPracticeState(mode);
    if (saved && getItemById(mode, saved.targetId)) {
      const normalized = ensureTimerFields(saved);
      if (normalized.status === 'playing' && normalized.timerStarted) {
        return resumeTimerState(normalized);
      }
      return normalized;
    }
  }
  const target = selectPracticeTarget(TARGET_POOLS[mode], previousTargetId);
  const fresh = {
    mode,
    playType: PLAY_TYPES.PRACTICE,
    dateKey: null,
    puzzleNumber: null,
    targetId: target.id,
    guesses: [],
    status: 'playing',
    elapsedMs: 0,
    timerStarted: false,
    timerLastResumedAt: null,
    startedAt: Date.now(),
    completedAt: null,
  };
  savePracticeState(mode, fresh);
  return fresh;
}

/**
 * Compute regionId -> proximityId coloring map.
 * For Cityle, multiple cities within the same district retain the warmest achieved
 * proximity color; green ('correct') only happens on exact target city match.
 * On loss or give-up, we keep guessed region colors intact and render the revealed
 * target region distinctly via `revealedRegionId`.
 */
export function computeRegionColors(guesses) {
  const colorMap = {};
  for (const g of guesses) {
    const regionId = g.regionId;
    if (!colorMap[regionId] || isWarmerProximity(g.proximityId, colorMap[regionId])) {
      colorMap[regionId] = g.proximityId;
    }
  }
  return colorMap;
}

export function useGameSession(initialMode = GAME_MODES.STATELE, initialPlayType = PLAY_TYPES.DAILY) {
  const [mode, setMode] = useState(initialMode);
  const [playType, setPlayType] = useState(initialPlayType);
  const [dateKey, setDateKey] = useState(() => getISTDateKey());
  const [stats, setStats] = useState(() => loadAllStats());
  const [feedbackMessage, setFeedbackMessage] = useState(null);
  const [showResultModal, setShowResultModal] = useState(false);

  const [game, setGame] = useState(() =>
    initialPlayType === PLAY_TYPES.DAILY
      ? createInitialDailyGame(initialMode, getISTDateKey())
      : createInitialPracticeGame(initialMode)
  );

  // Keep latest game ref for pagehide/visibilitychange persistence without stale closures
  const gameRef = useRef(game);
  gameRef.current = game;

  // Persist game state whenever it changes
  useEffect(() => {
    persistGame(game);
  }, [game]);

  // Pause timer when tab is hidden or page unloads; resume when user returns to an active puzzle
  useEffect(() => {
    const handlePause = () => {
      const current = gameRef.current;
      if (current.status !== 'playing' || !current.timerStarted || !current.timerLastResumedAt) {
        return;
      }
      const paused = pauseTimerState(current, Date.now());
      persistGame(paused);
      setGame(paused);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        handlePause();
      } else {
        const current = gameRef.current;
        if (current.status === 'playing' && current.timerStarted && !current.timerLastResumedAt) {
          setGame((prev) => resumeTimerState(prev, Date.now()));
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePause);
    window.addEventListener('beforeunload', handlePause);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePause);
      window.removeEventListener('beforeunload', handlePause);
    };
  }, []);

  // Clear transient feedback after a brief pause
  useEffect(() => {
    if (!feedbackMessage) return undefined;
    const t = window.setTimeout(() => setFeedbackMessage(null), 2600);
    return () => window.clearTimeout(t);
  }, [feedbackMessage]);

  const switchSession = useCallback(
    (nextMode, nextPlayType, nextDateKey = dateKey) => {
      // Bank elapsed time for the outgoing unfinished puzzle before switching
      const outgoing = pauseTimerState(gameRef.current, Date.now());
      persistGame(outgoing);

      setMode(nextMode);
      setPlayType(nextPlayType);
      setDateKey(nextDateKey);
      setFeedbackMessage(null);
      setShowResultModal(false);
      const nextGame =
        nextPlayType === PLAY_TYPES.DAILY
          ? createInitialDailyGame(nextMode, nextDateKey)
          : createInitialPracticeGame(nextMode);
      setGame(nextGame);
    },
    [dateKey]
  );

  const handleDayRollover = useCallback(
    (newDateKey) => {
      setDateKey(newDateKey);
      if (playType === PLAY_TYPES.DAILY) {
        const outgoing = pauseTimerState(gameRef.current, Date.now());
        persistGame(outgoing);
        setGame(createInitialDailyGame(mode, newDateKey));
        setShowResultModal(false);
      }
    },
    [mode, playType]
  );

  const submitGuess = useCallback(
    (guessItem, options = {}) => {
      const { autoOpenResult = true } = options;
      if (!guessItem || game.status !== 'playing') return { ok: false, reason: 'not_playing' };

      const alreadyGuessed = game.guesses.some((g) => g.id === guessItem.id);
      if (alreadyGuessed) {
        setFeedbackMessage({ type: 'warn', text: `Already guessed ${guessItem.name}.` });
        return { ok: false, reason: 'duplicate' };
      }

      const targetItem = getItemById(mode, game.targetId);
      if (!targetItem) return { ok: false, reason: 'missing_target' };

      const now = Date.now();
      const maxGuesses = MAX_GUESSES_BY_MODE[mode] ?? null;
      const proximityId = evaluateGuess(guessItem, targetItem, mode);
      const regionId = getRegionIdForGuess(mode, guessItem);
      const isSolved = proximityId === 'correct';

      const entry = {
        id: guessItem.id,
        name: guessItem.name,
        stateName: guessItem.stateName || null,
        districtName: guessItem.districtName || null,
        type: guessItem.type || null,
        regionId,
        proximityId,
      };

      const nextGuesses = [...game.guesses, entry];
      const isLost = !isSolved && maxGuesses !== null && nextGuesses.length >= maxGuesses;
      const isFinished = isSolved || isLost;

      const currentElapsedMs = game.timerStarted ? computeElapsedMs(game, now) : 0;
      const nextStatus = isSolved ? 'solved' : isLost ? 'lost' : 'playing';
      const nextGame = {
        ...game,
        guesses: nextGuesses,
        status: nextStatus,
        timerStarted: true,
        elapsedMs: currentElapsedMs,
        timerLastResumedAt: isFinished ? null : now,
        completedAt: isFinished ? now : null,
      };

      setGame(nextGame);

      if (isSolved || isLost) {
        const nextStats = recordGameOutcome(stats, {
          mode,
          playType,
          outcome: isSolved ? 'solved' : 'lost',
          attempts: nextGuesses.length,
          elapsedMs: currentElapsedMs,
          dateKey: game.dateKey,
        });
        setStats(nextStats);
        if (autoOpenResult) setShowResultModal(true);
        setFeedbackMessage(null);
      } else {
        setFeedbackMessage(null);
      }

      return {
        ok: true,
        entry,
        solved: isSolved,
        lost: isLost,
        focusRegionId: isLost ? getRegionIdForGuess(mode, targetItem) : regionId,
      };
    },
    [game, mode, playType, stats]
  );

  const giveUp = useCallback(
    (options = {}) => {
      const { autoOpenResult = true } = options;
      if (game.status !== 'playing') return { ok: false };
      const now = Date.now();
      const target = getItemById(mode, game.targetId);
      const finalElapsedMs = game.timerStarted ? computeElapsedMs(game, now) : 0;
      const nextGame = {
        ...game,
        status: 'abandoned',
        elapsedMs: finalElapsedMs,
        timerLastResumedAt: null,
        completedAt: now,
      };
      setGame(nextGame);
      const nextStats = recordGameOutcome(stats, {
        mode,
        playType,
        outcome: 'abandoned',
        attempts: game.guesses.length,
        elapsedMs: finalElapsedMs,
        dateKey: game.dateKey,
      });
      setStats(nextStats);
      if (autoOpenResult) setShowResultModal(true);
      return {
        ok: true,
        focusRegionId: target ? getRegionIdForGuess(mode, target) : null,
      };
    },
    [game, mode, playType, stats]
  );

  const startNewPractice = useCallback(() => {
    if (playType !== PLAY_TYPES.PRACTICE) return;
    const nextGame = createInitialPracticeGame(mode, game.targetId, true);
    setGame(nextGame);
    setShowResultModal(false);
    setFeedbackMessage(null);
  }, [mode, playType, game.targetId]);

  const resetStats = useCallback(() => {
    const fresh = clearStoredStats();
    setStats(fresh);
  }, []);

  const maxGuesses = MAX_GUESSES_BY_MODE[mode] ?? null;

  const targetItem = useMemo(
    () => (game.status !== 'playing' ? getItemById(mode, game.targetId) : null),
    [game.status, game.targetId, mode]
  );

  const revealedRegionId = useMemo(() => {
    if ((game.status !== 'lost' && game.status !== 'abandoned') || !targetItem) {
      return null;
    }
    return getRegionIdForGuess(mode, targetItem);
  }, [game.status, targetItem, mode]);

  const regionColors = useMemo(() => computeRegionColors(game.guesses), [game.guesses]);

  const guessedIds = useMemo(() => new Set(game.guesses.map((g) => g.id)), [game.guesses]);

  // Build map of guessed region metadata for non-spoiler hover tooltips (ONLY guessed or revealed regions!)
  const guessedRegionTooltips = useMemo(() => {
    const tips = {};
    for (const g of game.guesses) {
      if (!tips[g.regionId]) {
        tips[g.regionId] = {
          labels: [g.name],
          bestProximityId: g.proximityId,
        };
      } else {
        tips[g.regionId].labels.push(g.name);
        if (isWarmerProximity(g.proximityId, tips[g.regionId].bestProximityId)) {
          tips[g.regionId].bestProximityId = g.proximityId;
        }
      }
    }
    if (revealedRegionId && targetItem) {
      tips[revealedRegionId] = {
        labels: [targetItem.name],
        bestProximityId: 'revealed',
        customLabel: 'Answer revealed',
      };
    }
    return tips;
  }, [game.guesses, revealedRegionId, targetItem]);

  return {
    mode,
    playType,
    dateKey,
    maxGuesses,
    game,
    stats,
    targetItem,
    revealedRegionId,
    regionColors,
    guessedIds,
    guessedRegionTooltips,
    feedbackMessage,
    showResultModal,
    setShowResultModal,
    switchSession,
    handleDayRollover,
    submitGuess,
    giveUp,
    startNewPractice,
    resetStats,
  };
}
