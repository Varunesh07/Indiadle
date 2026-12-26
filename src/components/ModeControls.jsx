import { memo } from 'react';
import { Flag, RotateCcw } from 'lucide-react';
import { MODE_LIST, MODE_META, PLAY_TYPES } from '../lib/constants.js';
import { formatPuzzleNumber } from '../lib/istTime.js';
import { useISTCountdown } from '../hooks/useCountdown.js';

const DailyCountdownBadge = memo(function DailyCountdownBadge({ onDayRollover }) {
  const countdown = useISTCountdown(onDayRollover);
  return (
    <span
      className="tabular-nums text-[11px] text-[var(--text-muted)]"
      title="Time remaining until next daily challenge at midnight IST"
    >
      Next IST {countdown}
    </span>
  );
});

export function ModeControls({
  mode,
  playType,
  puzzleNumber,
  attempts,
  status,
  onSelectMode,
  onSelectPlayType,
  onDayRollover,
  onRequestGiveUp,
  onNewPractice,
  onOpenResults,
}) {
  return (
    <section
      className="flex flex-col gap-2.5 border-b border-[var(--border)] pb-3 sm:gap-3"
      aria-label="Game mode and status controls"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Three game mode tabs */}
        <div
          className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-0.5"
          role="tablist"
          aria-label="Game modes"
        >
          {MODE_LIST.map((m) => {
            const active = m === mode;
            return (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectMode(m)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors sm:px-4 sm:text-[13px] ${
                  active
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(73,39,24,0.08)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {MODE_META[m].label}
              </button>
            );
          })}
        </div>

        {/* Daily vs Unlimited toggle */}
        <div
          className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-0.5"
          role="group"
          aria-label="Play type"
        >
          {[
            { id: PLAY_TYPES.DAILY, label: 'Daily' },
            { id: PLAY_TYPES.PRACTICE, label: 'Unlimited' },
          ].map((pt) => {
            const active = pt.id === playType;
            return (
              <button
                key={pt.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectPlayType(pt.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors sm:px-3 ${
                  active
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {pt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact status strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-[var(--text-primary)] tabular-nums">
            {playType === PLAY_TYPES.DAILY
              ? `Daily ${formatPuzzleNumber(puzzleNumber || 1)}`
              : 'Unlimited Practice'}
          </span>
          <span className="text-[var(--border-strong)]" aria-hidden="true">
            ·
          </span>
          <span className="tabular-nums text-[var(--text-secondary)]">
            {attempts} {attempts === 1 ? 'guess' : 'guesses'}
          </span>
          {playType === PLAY_TYPES.DAILY && (
            <>
              <span className="hidden text-[var(--border-strong)] sm:inline" aria-hidden="true">
                ·
              </span>
              <DailyCountdownBadge onDayRollover={onDayRollover} />
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {status === 'playing' && (
            <button
              type="button"
              onClick={onRequestGiveUp}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--danger)] hover:text-[var(--danger)]"
            >
              <Flag className="h-3 w-3" strokeWidth={1.8} />
              Give up
            </button>
          )}
          {status !== 'playing' && (
            <button
              type="button"
              onClick={onOpenResults}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
            >
              View summary
            </button>
          )}
          {playType === PLAY_TYPES.PRACTICE && (
            <button
              type="button"
              onClick={onNewPractice}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3 w-3" strokeWidth={1.8} />
              New puzzle
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
