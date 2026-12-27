/**
 * Format elapsed gameplay milliseconds as MM:SS, switching to HH:MM:SS at 1 hour+.
 */
export function formatElapsedTime(elapsedMs) {
  const safeMs = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Safely backfill timer fields for older saved games so existing saves remain compatible.
 */
export function ensureTimerFields(game) {
  if (!game) return game;
  const hasGuesses = Array.isArray(game.guesses) && game.guesses.length > 0;
  return {
    ...game,
    elapsedMs: Number.isFinite(game.elapsedMs) && game.elapsedMs >= 0 ? game.elapsedMs : 0,
    timerStarted: typeof game.timerStarted === 'boolean' ? game.timerStarted : hasGuesses,
    timerLastResumedAt: null,
  };
}

/**
 * Compute current displayed elapsed milliseconds without mutating game state.
 */
export function computeElapsedMs(game, nowMs = Date.now()) {
  const base = Number.isFinite(game?.elapsedMs) && game.elapsedMs >= 0 ? game.elapsedMs : 0;
  if (game?.status !== 'playing' || !game?.timerStarted || !game?.timerLastResumedAt) {
    return base;
  }
  const delta = Math.max(0, nowMs - game.timerLastResumedAt);
  return base + delta;
}

/**
 * Bank running elapsed time into `elapsedMs` and pause the stopwatch.
 */
export function pauseTimerState(game, nowMs = Date.now()) {
  if (!game || game.timerLastResumedAt == null) return game;
  return {
    ...game,
    elapsedMs: computeElapsedMs(game, nowMs),
    timerLastResumedAt: null,
  };
}

/**
 * Resume the stopwatch for an active, unfinished game whose first valid guess was already made.
 */
export function resumeTimerState(game, nowMs = Date.now()) {
  if (!game || game.status !== 'playing' || !game.timerStarted) return game;
  if (game.timerLastResumedAt != null) return game;
  return {
    ...game,
    timerLastResumedAt: nowMs,
  };
}
