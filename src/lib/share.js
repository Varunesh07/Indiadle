import {
  MAX_GUESSES_BY_MODE,
  MODE_LIST,
  MODE_META,
  PLAY_TYPES,
  PROXIMITY_BY_ID,
} from './constants.js';
import { formatPuzzleNumber } from './istTime.js';
import { formatElapsedTime } from './timer.js';

/**
 * Generate a spoiler-free Wordle-style share string representing an individual game's
 * sequence of warm-to-cold proximity guesses and elapsed time without revealing the answer.
 */
export function buildShareText({ mode, playType, puzzleNumber, guesses, status, elapsedMs = null }) {
  const modeLabel = MODE_META[mode]?.label || mode;
  const maxGuesses = MAX_GUESSES_BY_MODE[mode] ?? null;
  const headerTag =
    playType === PLAY_TYPES.DAILY
      ? `${modeLabel} ${formatPuzzleNumber(puzzleNumber)}`
      : `${modeLabel} (Practice)`;

  const attemptText = maxGuesses ? `${guesses.length}/${maxGuesses}` : `${guesses.length}`;
  const guessWord = maxGuesses || guesses.length !== 1 ? 'guesses' : 'guess';

  let outcomeLine;
  if (status === 'solved') {
    outcomeLine = `Solved in ${attemptText} ${guessWord}`;
  } else if (status === 'lost') {
    outcomeLine = maxGuesses ? `X/${maxGuesses} guesses` : `Not solved (${guesses.length} guesses)`;
  } else {
    outcomeLine = `Gave up after ${attemptText} ${guessWord}`;
  }

  const timeLine =
    Number.isFinite(elapsedMs) && elapsedMs >= 0 ? `\nTime: ${formatElapsedTime(elapsedMs)}` : '';

  const emojis = guesses.map((g) => PROXIMITY_BY_ID[g.proximityId]?.emoji || '⬜');

  const rows = [];
  for (let i = 0; i < emojis.length; i += 8) {
    rows.push(emojis.slice(i, i + 8).join(' '));
  }

  return `indiadle. — ${headerTag}\n${outcomeLine}${timeLine}\n\n${rows.join('\n')}`;
}

/**
 * Generate a spoiler-free combined summary for the connected daily challenge.
 * Never reveals any state, district, or city name.
 */
export function buildDailySummaryShareText({ puzzleNumber, statuses }) {
  const lines = [];
  let completedCount = 0;
  let availableCount = 0;
  let totalTimeMs = 0;

  for (const mode of MODE_LIST) {
    const info = statuses[mode];
    const label = MODE_META[mode].label;
    const maxGuesses = MAX_GUESSES_BY_MODE[mode] ?? null;

    if (!info || info.status === 'unavailable') {
      lines.push(`${label}: Unavailable`);
      continue;
    }

    availableCount += 1;

    if (info.status === 'solved') {
      completedCount += 1;
      const gText = maxGuesses ? `${info.attempts}/${maxGuesses}` : `${info.attempts} guesses`;
      const tText = formatElapsedTime(info.elapsedMs || 0);
      totalTimeMs += info.elapsedMs || 0;
      lines.push(`${label}: ${gText} — ${tText}`);
    } else if (info.status === 'lost') {
      completedCount += 1;
      const gText = maxGuesses ? `X/${maxGuesses}` : `Lost (${info.attempts})`;
      const tText = formatElapsedTime(info.elapsedMs || 0);
      totalTimeMs += info.elapsedMs || 0;
      lines.push(`${label}: ${gText} — ${tText}`);
    } else if (info.status === 'abandoned') {
      completedCount += 1;
      const gText = maxGuesses ? `Given up (${info.attempts}/${maxGuesses})` : `Given up (${info.attempts})`;
      const tText = formatElapsedTime(info.elapsedMs || 0);
      totalTimeMs += info.elapsedMs || 0;
      lines.push(`${label}: ${gText} — ${tText}`);
    } else if (info.status === 'locked') {
      lines.push(`${label}: Locked`);
    } else {
      lines.push(`${label}: —`);
    }
  }

  return [
    `indiadle. — Daily Challenge ${formatPuzzleNumber(puzzleNumber)}`,
    '',
    ...lines,
    '',
    `Challenges completed: ${completedCount}/${availableCount}`,
    `Total active time: ${formatElapsedTime(totalTimeMs)}`,
  ].join('\n');
}

/**
 * Share using the Web Share API when available, falling back to clipboard copy.
 */
export async function shareResultText(text) {
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ text });
      return { method: 'share', ok: true };
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { method: 'cancelled', ok: false };
      }
      // Fall through to clipboard
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return { method: 'clipboard', ok: true };
    } catch {
      // Fall through to legacy textarea copy
    }
  }

  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return { method: 'clipboard', ok };
  } catch {
    return { method: 'failed', ok: false };
  }
}
