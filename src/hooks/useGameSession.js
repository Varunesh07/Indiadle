import { useCallback, useEffect, useMemo, useState } from 'react';
import { GAME_MODES, PLAY_TYPES } from '../lib/constants.js';
import { evaluateGuess, isWarmerProximity } from '../lib/proximity.js';
import { getISTDateKey } from '../lib/istTime.js';
import { selectDailyTarget, selectPracticeTarget } from '../lib/puzzleSelector.js';
import { TARGET_POOLS, getItemById, getRegionIdForGuess } from '../lib/mapData.js';
import {
  loadAllStats,
  loadDailyState,
  loadPracticeState,
  recordGameOutcome,
  resetAllStats as clearStoredStats,
  saveDailyState,
  savePracticeState,
} from '../lib/storage.js';

function createInitialDailyGame(mode, dateKey) {
  const { target, puzzleNumber } = selectDailyTarget(mode, dateKey, TARGET_POOLS[mode]);
  const saved = loadDailyState(mode, dateKey);
  if (saved && saved.targetId === target.id) {
    return saved;
  }
  return {
    mode,
    playType: PLAY_TYPES.DAILY,
    dateKey,
    puzzleNumber,
    targetId: target.id,
    guesses: [], // [{ id, name, stateName, districtName, regionId, proximityId }]
    status: 'playing', // 'playing' | 'solved' | 'abandoned'
    startedAt: Date.now(),
    completedAt: null,
  };
}

function createInitialPracticeGame(mode, previousTargetId = null, forceNew = false) {
  if (!forceNew) {
    const saved = loadPracticeState(mode);
    if (saved && getItemById(mode, saved.targetId)) {
      return saved;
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
 */
export function computeRegionColors(guesses, status, targetId, mode) {
  const colorMap = {};
  for (const g of guesses) {
    const regionId = g.regionId;
    if (!colorMap[regionId] || isWarmerProximity(g.proximityId, colorMap[regionId])) {
      colorMap[regionId] = g.proximityId;
    }
  }
  // If player gave up, reveal the target region in green on the map
  if (status === 'abandoned' && targetId) {
    const targetItem = getItemById(mode, targetId);
    if (targetItem) {
      const targetRegionId = getRegionIdForGuess(mode, targetItem);
      colorMap[targetRegionId] = 'correct';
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

  // Persist game state whenever it changes
  useEffect(() => {
    if (game.playType === PLAY_TYPES.DAILY) {
      saveDailyState(game.mode, game.dateKey, game);
    } else {
      savePracticeState(game.mode, game);
    }
  }, [game]);

  // Clear transient feedback after a brief pause
  useEffect(() => {
    if (!feedbackMessage) return undefined;
    const t = window.setTimeout(() => setFeedbackMessage(null), 2600);
    return () => window.clearTimeout(t);
  }, [feedbackMessage]);

  const switchSession = useCallback(
    (nextMode, nextPlayType, nextDateKey = dateKey) => {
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
      const nextStatus = isSolved ? 'solved' : 'playing';
      const nextGame = {
        ...game,
        guesses: nextGuesses,
        status: nextStatus,
        completedAt: isSolved ? Date.now() : null,
      };

      setGame(nextGame);

      if (isSolved) {
        const nextStats = recordGameOutcome(stats, {
          mode,
          playType,
          outcome: 'solved',
          attempts: nextGuesses.length,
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
        focusRegionId: regionId,
      };
    },
    [game, mode, playType, stats]
  );

  const giveUp = useCallback(
    (options = {}) => {
      const { autoOpenResult = true } = options;
      if (game.status !== 'playing') return { ok: false };
      const target = getItemById(mode, game.targetId);
      const nextGame = {
        ...game,
        status: 'abandoned',
        completedAt: Date.now(),
      };
      setGame(nextGame);
      const nextStats = recordGameOutcome(stats, {
        mode,
        playType,
        outcome: 'abandoned',
        attempts: game.guesses.length,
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

  const targetItem = useMemo(
    () => (game.status !== 'playing' ? getItemById(mode, game.targetId) : null),
    [game.status, game.targetId, mode]
  );

  const regionColors = useMemo(
    () => computeRegionColors(game.guesses, game.status, game.targetId, mode),
    [game.guesses, game.status, game.targetId, mode]
  );

  const guessedIds = useMemo(() => new Set(game.guesses.map((g) => g.id)), [game.guesses]);

  // Build map of guessed region metadata for non-spoiler hover tooltips (ONLY guessed regions!)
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
    if (game.status === 'abandoned' && targetItem) {
      const targetRegionId = getRegionIdForGuess(mode, targetItem);
      tips[targetRegionId] = {
        labels: [targetItem.name],
        bestProximityId: 'correct',
      };
    }
    return tips;
  }, [game.guesses, game.status, targetItem, mode]);

  return {
    mode,
    playType,
    dateKey,
    game,
    stats,
    targetItem,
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
