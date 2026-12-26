import { MODE_META, PLAY_TYPES, PROXIMITY_BY_ID } from './constants.js';
import { formatPuzzleNumber } from './istTime.js';

/**
 * Generate a spoiler-free Wordle-style share string representing the player's
 * sequence of warm-to-cold proximity guesses without revealing the answer.
 */
export function buildShareText({ mode, playType, puzzleNumber, guesses, status }) {
  const modeLabel = MODE_META[mode]?.label || mode;
  const headerTag =
    playType === PLAY_TYPES.DAILY
      ? `${modeLabel} ${formatPuzzleNumber(puzzleNumber)}`
      : `${modeLabel} (Practice)`;

  const outcomeLine =
    status === 'solved'
      ? `Solved in ${guesses.length} ${guesses.length === 1 ? 'guess' : 'guesses'}`
      : `Gave up after ${guesses.length} ${guesses.length === 1 ? 'guess' : 'guesses'}`;

  const emojis = guesses.map((g) => PROXIMITY_BY_ID[g.proximityId]?.emoji || '⬜');

  // Group into rows of 8 for clean readability on long games
  const rows = [];
  for (let i = 0; i < emojis.length; i += 8) {
    rows.push(emojis.slice(i, i + 8).join(' '));
  }

  return `indiadle. — ${headerTag}\n${outcomeLine}\n\n${rows.join('\n')}`;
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
