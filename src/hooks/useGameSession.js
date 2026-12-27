import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GAME_MODES,
  MAX_GUESSES_BY_MODE,
  MODE_LIST,
  PLAY_TYPES,
  TAMILNADU_STATE_ID,
} from '../lib/constants.js';
import { evaluateGuess, isWarmerProximity } from '../lib/proximity.js';
import { getISTDateKey } from '../lib/istTime.js';
import { getDailyChallengeBundle, selectPracticeTarget } from '../lib/puzzleSelector.js';
import {
  STATES_BY_ID,
  STATES_META,
  TN_DISTRICTS_META,
  getCitiesForState,
  getDistrictsForState,
  getItemById,
  getRegionExtentKm,
  getRegionIdForGuess,
  getTargetCitiesForState,
} from '../lib/mapData.js';
import {
  computeElapsedMs,
  ensureTimerFields,
  pauseTimerState,
  resumeTimerState,
} from '../lib/timer.js';
import {
  loadAllStats,
  loadDailyCompletion,
  loadDailyState,
  loadPracticeState,
  recordDailyFullCompletion,
  recordGameOutcome,
  resetAllStats as clearStoredStats,
  runStorageMigration,
  saveDailyState,
  savePracticeState,
} from '../lib/storage.js';

function persistGame(game) {
  if (!game) return;
  if (game.playType === PLAY_TYPES.DAILY) {
    saveDailyState(game.mode, game.dateKey, game);
  } else {
    savePracticeState(game.mode, game, game.scopeStateId || null);
  }
}

function buildDailyBundle(dateKey) {
  return getDailyChallengeBundle(dateKey, {
    statesPool: STATES_META,
    getDistricts: getDistrictsForState,
    getTargetCities: getTargetCitiesForState,
    tnDistricts: TN_DISTRICTS_META,
  });
}

function createDailyGameForMode(mode, dateKey, bundle) {
  const info = bundle[mode];
  const scopeStateId = info.scopeStateId || null;
  const saved = loadDailyState(mode, dateKey);

  // Preserve saved game strictly if it matches today's target AND parent state scope
  if (
    saved &&
    info.available &&
    saved.targetId === info.target?.id &&
    (mode === GAME_MODES.STATELE || saved.scopeStateId === scopeStateId)
  ) {
    const normalized = ensureTimerFields(saved);
    return normalized;
  }

  return {
    mode,
    playType: PLAY_TYPES.DAILY,
    dateKey,
    puzzleNumber: bundle.puzzleNumber,
    scopeStateId,
    targetId: info.target?.id || null,
    guesses: [],
    status: info.available ? 'playing' : 'unavailable',
    elapsedMs: 0,
    timerStarted: false,
    timerLastResumedAt: null,
    startedAt: Date.now(),
    completedAt: null,
  };
}

function loadAllDailyGames(dateKey, bundle) {
  return {
    [GAME_MODES.STATELE]: createDailyGameForMode(GAME_MODES.STATELE, dateKey, bundle),
    [GAME_MODES.DISTRICTLE]: createDailyGameForMode(GAME_MODES.DISTRICTLE, dateKey, bundle),
    [GAME_MODES.CITYLE]: createDailyGameForMode(GAME_MODES.CITYLE, dateKey, bundle),
    [GAME_MODES.TAMILNADLE]: createDailyGameForMode(GAME_MODES.TAMILNADLE, dateKey, bundle),
  };
}

function getPracticePool(mode, practiceStateId) {
  if (mode === GAME_MODES.STATELE) return STATES_META;
  if (mode === GAME_MODES.TAMILNADLE) return TN_DISTRICTS_META;
  if (mode === GAME_MODES.DISTRICTLE) return getDistrictsForState(practiceStateId);
  if (mode === GAME_MODES.CITYLE) return getTargetCitiesForState(practiceStateId);
  return [];
}

function createInitialPracticeGame(mode, practiceStateId, previousTargetId = null, forceNew = false) {
  const scopeStateId =
    mode === GAME_MODES.STATELE
      ? null
      : mode === GAME_MODES.TAMILNADLE
        ? TAMILNADU_STATE_ID
        : practiceStateId;

  if (!forceNew) {
    const saved = loadPracticeState(mode, scopeStateId);
    if (
      saved &&
      (mode === GAME_MODES.STATELE || saved.scopeStateId === scopeStateId || !saved.scopeStateId)
    ) {
      const targetExists = getItemById(mode, saved.targetId, scopeStateId);
      if (
        targetExists &&
        (!scopeStateId || mode === GAME_MODES.TAMILNADLE || targetExists.stateId === scopeStateId)
      ) {
        return ensureTimerFields({ ...saved, scopeStateId });
      }
    }
  }

  const pool = getPracticePool(mode, scopeStateId);
  const available = pool.length > 0;
  const target = available ? selectPracticeTarget(pool, previousTargetId) : null;

  const fresh = {
    mode,
    playType: PLAY_TYPES.PRACTICE,
    dateKey: null,
    puzzleNumber: null,
    scopeStateId,
    targetId: target?.id || null,
    guesses: [],
    status: available ? 'playing' : 'unavailable',
    elapsedMs: 0,
    timerStarted: false,
    timerLastResumedAt: null,
    startedAt: Date.now(),
    completedAt: null,
  };
  savePracticeState(mode, fresh, scopeStateId);
  return fresh;
}

/**
 * Compute regionId -> proximityId coloring map.
 * For Cityle, multiple cities within the same district retain the warmest achieved
 * proximity color; green ('correct') only happens on exact target city match.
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

export function useGameSession(
  initialMode = GAME_MODES.STATELE,
  initialPlayType = PLAY_TYPES.DAILY,
  initialPracticeStateId = 'in-ka'
) {
  const [dateKey, setDateKey] = useState(() => {
    const key = getISTDateKey();
    runStorageMigration(key);
    return key;
  });
  const [mode, setMode] = useState(initialMode);
  const [playType, setPlayType] = useState(initialPlayType);
  const [practiceStateId, setPracticeStateId] = useState(() =>
    STATES_BY_ID.has(initialPracticeStateId) ? initialPracticeStateId : 'in-ka'
  );
  const [stats, setStats] = useState(() => loadAllStats());
  const [dailyCompletion, setDailyCompletion] = useState(() => loadDailyCompletion());
  const [feedbackMessage, setFeedbackMessage] = useState(null);
  const [showResultModal, setShowResultModal] = useState(false);

  const dailyBundle = useMemo(() => buildDailyBundle(dateKey), [dateKey]);
  const [dailyGames, setDailyGames] = useState(() => loadAllDailyGames(dateKey, dailyBundle));

  const [game, setGame] = useState(() => {
    if (initialPlayType === PLAY_TYPES.DAILY) {
      const g = loadAllDailyGames(dateKey, dailyBundle)[initialMode];
      const unlocked =
        initialMode === GAME_MODES.STATELE ||
        initialMode === GAME_MODES.TAMILNADLE ||
        loadAllDailyGames(dateKey, dailyBundle)[GAME_MODES.STATELE].status !== 'playing';
      if (unlocked && g.status === 'playing' && g.timerStarted) {
        return resumeTimerState(g);
      }
      return g;
    }
    const p = createInitialPracticeGame(initialMode, practiceStateId);
    if (p.status === 'playing' && p.timerStarted) {
      return resumeTimerState(p);
    }
    return p;
  });

  const gameRef = useRef(game);
  gameRef.current = game;
  const dailyGamesRef = useRef(dailyGames);
  dailyGamesRef.current = dailyGames;

  const isStateleDailyFinished = dailyGames[GAME_MODES.STATELE]?.status !== 'playing';
  const isCurrentModeLocked =
    playType === PLAY_TYPES.DAILY &&
    (mode === GAME_MODES.DISTRICTLE || mode === GAME_MODES.CITYLE) &&
    !isStateleDailyFinished;

  // Persist active game whenever it changes (never persist locked placeholders unnecessarily)
  useEffect(() => {
    if (!isCurrentModeLocked) {
      persistGame(game);
      if (game.playType === PLAY_TYPES.DAILY) {
        setDailyGames((prev) => {
          if (prev[game.mode] === game) return prev;
          return { ...prev, [game.mode]: game };
        });
      }
    }
  }, [game, isCurrentModeLocked]);

  // Check overall daily challenge completion whenever dailyGames change
  useEffect(() => {
    const allAvailableDone = MODE_LIST.every((m) => {
      if (!dailyBundle[m].available) return true;
      const st = dailyGames[m]?.status;
      return st === 'solved' || st === 'lost' || st === 'abandoned';
    });
    if (allAvailableDone) {
      setDailyCompletion((prev) => {
        if (prev.completedDateKeys.includes(dateKey)) return prev;
        return recordDailyFullCompletion(dateKey);
      });
    }
  }, [dailyGames, dailyBundle, dateKey]);

  // Pause timer when tab is hidden or page unloads; resume on return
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

  const pauseAndPersistCurrent = useCallback(() => {
    const current = pauseTimerState(gameRef.current, Date.now());
    persistGame(current);
    if (current.playType === PLAY_TYPES.DAILY) {
      setDailyGames((prev) => ({ ...prev, [current.mode]: current }));
      dailyGamesRef.current = { ...dailyGamesRef.current, [current.mode]: current };
    }
  }, []);

  const switchSession = useCallback(
    (nextMode, nextPlayType, nextPracticeStateId = practiceStateId, nextDateKey = dateKey) => {
      pauseAndPersistCurrent();

      setMode(nextMode);
      setPlayType(nextPlayType);
      setDateKey(nextDateKey);
      setPracticeStateId(nextPracticeStateId);
      setFeedbackMessage(null);
      setShowResultModal(false);

      if (nextPlayType === PLAY_TYPES.DAILY) {
        const activeBundle =
          nextDateKey === dateKey ? dailyBundle : buildDailyBundle(nextDateKey);
        const latestDaily =
          nextDateKey === dateKey
            ? dailyGamesRef.current
            : loadAllDailyGames(nextDateKey, activeBundle);
        const targetGame = latestDaily[nextMode] || createDailyGameForMode(nextMode, nextDateKey, activeBundle);
        const unlocked =
          nextMode === GAME_MODES.STATELE ||
          nextMode === GAME_MODES.TAMILNADLE ||
          latestDaily[GAME_MODES.STATELE]?.status !== 'playing';
        const nextGame =
          unlocked && targetGame.status === 'playing' && targetGame.timerStarted
            ? resumeTimerState(targetGame, Date.now())
            : targetGame;
        setGame(nextGame);
      } else {
        const pGame = createInitialPracticeGame(nextMode, nextPracticeStateId);
        const nextGame =
          pGame.status === 'playing' && pGame.timerStarted
            ? resumeTimerState(pGame, Date.now())
            : pGame;
        setGame(nextGame);
      }
    },
    [dateKey, dailyBundle, practiceStateId, pauseAndPersistCurrent]
  );

  const changePracticeState = useCallback(
    (nextStateId) => {
      if (!STATES_BY_ID.has(nextStateId)) return;
      pauseAndPersistCurrent();
      setPracticeStateId(nextStateId);
      setFeedbackMessage(null);
      setShowResultModal(false);
      if (playType === PLAY_TYPES.PRACTICE) {
        const pGame = createInitialPracticeGame(mode, nextStateId);
        const nextGame =
          pGame.status === 'playing' && pGame.timerStarted
            ? resumeTimerState(pGame, Date.now())
            : pGame;
        setGame(nextGame);
      }
    },
    [mode, playType, pauseAndPersistCurrent]
  );

  const handleDayRollover = useCallback(
    (newDateKey) => {
      pauseAndPersistCurrent();
      setDateKey(newDateKey);
      const freshBundle = buildDailyBundle(newDateKey);
      const freshDaily = loadAllDailyGames(newDateKey, freshBundle);
      setDailyGames(freshDaily);
      dailyGamesRef.current = freshDaily;
      if (playType === PLAY_TYPES.DAILY) {
        setGame(freshDaily[mode]);
        setShowResultModal(false);
      }
    },
    [mode, playType, pauseAndPersistCurrent]
  );

  // Determine the active geographic scope — NEVER expose daily Statele state when locked!
  const effectiveScopeStateId = useMemo(() => {
    if (mode === GAME_MODES.STATELE) return null;
    if (mode === GAME_MODES.TAMILNADLE) return TAMILNADU_STATE_ID;
    if (playType === PLAY_TYPES.DAILY) {
      if (!isStateleDailyFinished) return null;
      return dailyBundle[mode]?.scopeStateId || null;
    }
    return practiceStateId;
  }, [mode, playType, isStateleDailyFinished, dailyBundle, practiceStateId]);

  const effectiveScopeStateName = useMemo(() => {
    if (!effectiveScopeStateId) return null;
    return STATES_BY_ID.get(effectiveScopeStateId)?.name || null;
  }, [effectiveScopeStateId]);

  // Active autocomplete guess pool strictly constrained to the selected region
  const activeGuessPool = useMemo(() => {
    if (isCurrentModeLocked) return [];
    if (mode === GAME_MODES.STATELE) return STATES_META;
    if (mode === GAME_MODES.TAMILNADLE) return TN_DISTRICTS_META;
    if (!effectiveScopeStateId) return [];
    if (mode === GAME_MODES.DISTRICTLE) return getDistrictsForState(effectiveScopeStateId);
    if (mode === GAME_MODES.CITYLE) return getCitiesForState(effectiveScopeStateId);
    return [];
  }, [isCurrentModeLocked, mode, effectiveScopeStateId]);

  const activeEligibleCount = useMemo(() => {
    if (isCurrentModeLocked) return 0;
    if (mode === GAME_MODES.STATELE) return STATES_META.length;
    if (mode === GAME_MODES.TAMILNADLE) return TN_DISTRICTS_META.length;
    if (!effectiveScopeStateId) return 0;
    if (mode === GAME_MODES.DISTRICTLE) return getDistrictsForState(effectiveScopeStateId).length;
    if (mode === GAME_MODES.CITYLE) return getTargetCitiesForState(effectiveScopeStateId).length;
    return 0;
  }, [isCurrentModeLocked, mode, effectiveScopeStateId]);

  const regionExtentKm = useMemo(
    () => getRegionExtentKm(mode, effectiveScopeStateId),
    [mode, effectiveScopeStateId]
  );

  const submitGuess = useCallback(
    (guessItem, options = {}) => {
      const { autoOpenResult = true } = options;
      if (isCurrentModeLocked || !guessItem || game.status !== 'playing') {
        return { ok: false, reason: 'not_playing' };
      }

      // Strictly reject out-of-state guesses in Districtle, Cityle, and Tamilnadle
      if (effectiveScopeStateId && guessItem.stateId !== effectiveScopeStateId) {
        setFeedbackMessage({
          type: 'warn',
          text: `Choose a location inside ${effectiveScopeStateName || 'this region'}.`,
        });
        return { ok: false, reason: 'out_of_scope' };
      }

      const alreadyGuessed = game.guesses.some((g) => g.id === guessItem.id);
      if (alreadyGuessed) {
        setFeedbackMessage({ type: 'warn', text: `Already guessed ${guessItem.name}.` });
        return { ok: false, reason: 'duplicate' };
      }

      const targetItem = getItemById(mode, game.targetId, effectiveScopeStateId);
      if (!targetItem) return { ok: false, reason: 'missing_target' };

      const now = Date.now();
      const maxGuesses = MAX_GUESSES_BY_MODE[mode] ?? null;
      const proximityId = evaluateGuess(guessItem, targetItem, mode, regionExtentKm);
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
      if (game.playType === PLAY_TYPES.DAILY) {
        persistGame(nextGame);
        setDailyGames((prev) => ({ ...prev, [mode]: nextGame }));
        dailyGamesRef.current = { ...dailyGamesRef.current, [mode]: nextGame };
      }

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
    [
      isCurrentModeLocked,
      game,
      effectiveScopeStateId,
      effectiveScopeStateName,
      mode,
      regionExtentKm,
      playType,
      stats,
    ]
  );

  const giveUp = useCallback(
    (options = {}) => {
      const { autoOpenResult = true } = options;
      if (isCurrentModeLocked || game.status !== 'playing') return { ok: false };
      const now = Date.now();
      const target = getItemById(mode, game.targetId, effectiveScopeStateId);
      const finalElapsedMs = game.timerStarted ? computeElapsedMs(game, now) : 0;
      const nextGame = {
        ...game,
        status: 'abandoned',
        elapsedMs: finalElapsedMs,
        timerLastResumedAt: null,
        completedAt: now,
      };
      setGame(nextGame);
      if (game.playType === PLAY_TYPES.DAILY) {
        persistGame(nextGame);
        setDailyGames((prev) => ({ ...prev, [mode]: nextGame }));
        dailyGamesRef.current = { ...dailyGamesRef.current, [mode]: nextGame };
      }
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
    [isCurrentModeLocked, game, mode, effectiveScopeStateId, playType, stats]
  );

  const startNewPractice = useCallback(() => {
    if (playType !== PLAY_TYPES.PRACTICE) return;
    const nextGame = createInitialPracticeGame(mode, practiceStateId, game.targetId, true);
    setGame(nextGame);
    setShowResultModal(false);
    setFeedbackMessage(null);
  }, [mode, playType, practiceStateId, game.targetId]);

  const resetStats = useCallback(() => {
    const fresh = clearStoredStats();
    setStats(fresh);
    setDailyCompletion(loadDailyCompletion());
  }, []);

  const maxGuesses = MAX_GUESSES_BY_MODE[mode] ?? null;

  const targetItem = useMemo(() => {
    if (isCurrentModeLocked || game.status === 'playing' || game.status === 'unavailable') {
      return null;
    }
    return getItemById(mode, game.targetId, effectiveScopeStateId);
  }, [isCurrentModeLocked, game.status, game.targetId, mode, effectiveScopeStateId]);

  const revealedRegionId = useMemo(() => {
    if ((game.status !== 'lost' && game.status !== 'abandoned') || !targetItem) {
      return null;
    }
    return getRegionIdForGuess(mode, targetItem);
  }, [game.status, targetItem, mode]);

  const regionColors = useMemo(() => computeRegionColors(game.guesses), [game.guesses]);
  const guessedIds = useMemo(() => new Set(game.guesses.map((g) => g.id)), [game.guesses]);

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

  // Build daily challenge status map without exposing locked target state names
  const dailyStatuses = useMemo(() => {
    const map = {};
    for (const m of MODE_LIST) {
      const g = dailyGames[m];
      const info = dailyBundle[m];
      const isLocked =
        (m === GAME_MODES.DISTRICTLE || m === GAME_MODES.CITYLE) && !isStateleDailyFinished;

      if (!info.available) {
        map[m] = { status: 'unavailable', attempts: 0, elapsedMs: 0 };
      } else if (isLocked) {
        map[m] = { status: 'locked', attempts: 0, elapsedMs: 0 };
      } else if (g.status === 'solved' || g.status === 'lost' || g.status === 'abandoned') {
        map[m] = {
          status: g.status,
          attempts: g.guesses.length,
          elapsedMs: g.elapsedMs || 0,
        };
      } else if (g.guesses.length > 0 || g.timerStarted) {
        map[m] = {
          status: 'in_progress',
          attempts: g.guesses.length,
          elapsedMs: g.elapsedMs || 0,
        };
      } else {
        map[m] = { status: 'available', attempts: 0, elapsedMs: 0 };
      }
    }
    return map;
  }, [dailyGames, dailyBundle, isStateleDailyFinished]);

  return {
    mode,
    playType,
    dateKey,
    practiceStateId,
    effectiveScopeStateId,
    effectiveScopeStateName,
    activeGuessPool,
    activeEligibleCount,
    isCurrentModeLocked,
    isStateleDailyFinished,
    dailyBundle,
    dailyGames,
    dailyStatuses,
    dailyCompletion,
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
    changePracticeState,
    handleDayRollover,
    submitGuess,
    giveUp,
    startNewPractice,
    resetStats,
  };
}
