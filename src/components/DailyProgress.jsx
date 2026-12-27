import { useState } from 'react';
import { Check, Lock, Share2 } from 'lucide-react';
import { MODE_LIST, MODE_META } from '../lib/constants.js';
import { buildDailySummaryShareText, shareResultText } from '../lib/share.js';

const STATUS_LABELS = {
  locked: 'Locked',
  available: 'Available',
  in_progress: 'In progress',
  solved: 'Won',
  lost: 'Lost',
  abandoned: 'Given up',
  unavailable: 'Unavailable',
};

export function DailyProgress({ puzzleNumber, dailyStatuses, activeMode, onSelectMode }) {
  const [shared, setShared] = useState(false);

  const availableModes = MODE_LIST.filter((m) => dailyStatuses[m]?.status !== 'unavailable');
  const completedModes = availableModes.filter((m) => {
    const s = dailyStatuses[m]?.status;
    return s === 'solved' || s === 'lost' || s === 'abandoned';
  });

  const handleShareDay = async () => {
    const text = buildDailySummaryShareText({ puzzleNumber, statuses: dailyStatuses });
    const res = await shareResultText(text);
    if (res.ok && res.method !== 'cancelled') {
      setShared(true);
      window.setTimeout(() => setShared(false), 2200);
    }
  };

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[11px]"
      aria-label="Daily challenge progress"
      data-testid="daily-progress"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className="font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
          Today’s challenges — {completedModes.length}/{availableModes.length} completed
        </span>

        <div className="flex flex-wrap items-center gap-1.5">
          {MODE_LIST.map((m) => {
            const info = dailyStatuses[m] || { status: 'available' };
            const statusText = STATUS_LABELS[info.status] || info.status;
            const isActive = m === activeMode;
            const isDone =
              info.status === 'solved' || info.status === 'lost' || info.status === 'abandoned';
            const isWon = info.status === 'solved';

            return (
              <button
                key={m}
                type="button"
                onClick={() => onSelectMode(m)}
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                  isActive
                    ? 'border-[var(--text-secondary)] bg-[var(--surface-muted)] text-[var(--text-primary)]'
                    : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                title={`${MODE_META[m].label} — ${statusText}`}
              >
                {info.status === 'locked' && (
                  <Lock className="h-2.5 w-2.5 text-[var(--text-muted)]" strokeWidth={2} />
                )}
                {isWon && (
                  <Check className="h-2.5 w-2.5 text-[var(--correct)]" strokeWidth={2.5} />
                )}
                <span className="font-semibold">{MODE_META[m].label}</span>
                <span
                  className={
                    isWon
                      ? 'text-[var(--correct)]'
                      : info.status === 'lost'
                        ? 'text-[var(--danger)]'
                        : isDone
                          ? 'text-[var(--text-secondary)]'
                          : 'text-[var(--text-muted)]'
                  }
                >
                  {statusText}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {completedModes.length > 0 && (
        <button
          type="button"
          onClick={handleShareDay}
          className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-muted)]"
        >
          {shared ? (
            <>
              <Check className="h-2.5 w-2.5 text-[var(--correct)]" strokeWidth={2.5} />
              Copied
            </>
          ) : (
            <>
              <Share2 className="h-2.5 w-2.5" strokeWidth={1.9} />
              Share day
            </>
          )}
        </button>
      )}
    </div>
  );
}
