import { useState } from 'react';
import { Check, RotateCcw, Share2 } from 'lucide-react';
import { ModalShell } from './ModalShell.jsx';
import {
  MAX_GUESSES_BY_MODE,
  MODE_LIST,
  MODE_META,
  PLAY_TYPES,
  PROXIMITY_BY_ID,
} from '../lib/constants.js';
import { formatPuzzleNumber } from '../lib/istTime.js';
import { formatElapsedTime } from '../lib/timer.js';
import { buildShareText, shareResultText } from '../lib/share.js';
import { getDisambiguationSubtitle } from '../lib/search.js';

export function ResultModal({
  game,
  targetItem,
  stats,
  theme,
  onClose,
  onPlayAgain,
  onSwitchMode,
}) {
  const [shareState, setShareState] = useState('idle'); // 'idle' | 'copied' | 'failed'
  const isSolved = game.status === 'solved';
  const isLost = game.status === 'lost';
  const modeLabel = MODE_META[game.mode]?.label || game.mode;
  const maxGuesses = MAX_GUESSES_BY_MODE[game.mode] ?? null;
  const playLabel =
    game.playType === PLAY_TYPES.DAILY
      ? `${modeLabel} ${formatPuzzleNumber(game.puzzleNumber)}`
      : `${modeLabel} Practice`;

  const bucket = stats?.[game.mode]?.[game.playType];
  const subtitle = targetItem ? getDisambiguationSubtitle(targetItem, game.mode) : '';
  const attemptsDisplay = maxGuesses ? `${game.guesses.length}/${maxGuesses}` : `${game.guesses.length}`;
  const timeDisplay = formatElapsedTime(game.elapsedMs || 0);

  const modalTitle = isSolved
    ? `Solved — ${playLabel}`
    : isLost
      ? `Out of guesses — ${playLabel}`
      : `Round ended — ${playLabel}`;

  const handleShare = async () => {
    const text = buildShareText({
      mode: game.mode,
      playType: game.playType,
      puzzleNumber: game.puzzleNumber,
      guesses: game.guesses,
      status: game.status,
      elapsedMs: game.elapsedMs || 0,
    });
    const res = await shareResultText(text);
    if (res.ok && res.method !== 'cancelled') {
      setShareState('copied');
      window.setTimeout(() => setShareState('idle'), 2200);
    } else if (res.method === 'failed') {
      setShareState('failed');
    }
  };

  return (
    <ModalShell title={modalTitle} onClose={onClose}>
      <div className="flex flex-col gap-5">
        <div
          className="rounded-lg border px-4 py-3.5 text-center"
          style={{
            borderColor: isSolved ? 'var(--correct)' : isLost ? 'var(--danger)' : 'var(--border)',
            backgroundColor: isSolved
              ? 'var(--correct-soft)'
              : isLost
                ? 'var(--danger-soft)'
                : 'var(--surface-muted)',
          }}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            {isSolved ? 'You found it' : isLost ? 'Out of guesses — the answer was' : 'The answer was'}
          </p>
          <p className="font-wordmark mt-1 text-2xl font-bold text-[var(--text-primary)]">
            {targetItem?.name || '—'}
          </p>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{subtitle}</p>
          )}
        </div>

        {/* Summary stats row */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] py-2.5">
            <div className="tabular-nums text-lg font-bold text-[var(--text-primary)]">
              {attemptsDisplay}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              {maxGuesses || game.guesses.length !== 1 ? 'Guesses' : 'Guess'}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] py-2.5">
            <div className="tabular-nums text-lg font-bold text-[var(--text-primary)]">
              {timeDisplay}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">Time</div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] py-2.5">
            <div className="tabular-nums text-lg font-bold text-[var(--text-primary)]">
              {bucket?.currentStreak ?? 0}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              {game.playType === PLAY_TYPES.DAILY ? 'Streak' : 'Run'}
            </div>
          </div>
        </div>

        {/* Compact proximity trail preview (no spoilers) */}
        {game.guesses.length > 0 && (
          <div className="flex flex-wrap justify-center gap-1.5" aria-label="Guess colour trail">
            {game.guesses.map((g) => {
              const p = PROXIMITY_BY_ID[g.proximityId];
              return (
                <span
                  key={g.id}
                  className="h-4 w-4 rounded-sm border border-black/10"
                  style={{ backgroundColor: theme === 'dark' ? p?.darkColor : p?.lightColor }}
                  title={p?.label}
                />
              );
            })}
          </div>
        )}

        {/* Primary actions */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={handleShare}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--btn-primary-bg)] text-sm font-semibold text-[var(--btn-primary-text)] transition-colors hover:bg-[var(--btn-primary-hover)]"
          >
            {shareState === 'copied' ? (
              <>
                <Check className="h-4 w-4" strokeWidth={2} />
                Copied spoiler-free result
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" strokeWidth={1.9} />
                Share result
              </>
            )}
          </button>

          {shareState === 'failed' && (
            <p className="text-center text-xs text-[var(--danger)]">
              Could not copy automatically. Please check clipboard permissions.
            </p>
          )}

          {game.playType === PLAY_TYPES.PRACTICE && (
            <button
              type="button"
              onClick={onPlayAgain}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={1.9} />
              Play another {modeLabel}
            </button>
          )}
        </div>

        {/* Switch to other modes */}
        <div className="border-t border-[var(--border)] pt-3.5">
          <p className="mb-2 text-center text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Try another mode
          </p>
          <div className="flex justify-center gap-2">
            {MODE_LIST.filter((m) => m !== game.mode).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSwitchMode(m)}
                className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-muted)]"
              >
                {MODE_META[m].label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
