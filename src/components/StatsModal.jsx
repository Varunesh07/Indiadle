import { useState } from 'react';
import { ModalShell } from './ModalShell.jsx';
import { DISTRIBUTION_BUCKETS, MODE_LIST, MODE_META, PLAY_TYPES } from '../lib/constants.js';
import { computeDerivedStats } from '../lib/storage.js';

export function StatsModal({ stats, dailyCompletion, initialMode, initialPlayType, onClose }) {
  const [selectedMode, setSelectedMode] = useState(initialMode);
  const [selectedPlayType, setSelectedPlayType] = useState(initialPlayType);

  const bucket = computeDerivedStats(stats[selectedMode]?.[selectedPlayType]);
  const maxDist = Math.max(
    1,
    ...DISTRIBUTION_BUCKETS.map((b) => bucket.distribution[b.id] || 0)
  );

  return (
    <ModalShell title="Statistics" onClose={onClose} maxWidth="max-w-lg">
      <div className="flex flex-col gap-5">
        {/* Mode selector */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex max-w-full overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-0.5">
            {MODE_LIST.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMode(m)}
                className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors sm:text-xs ${
                  selectedMode === m
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {MODE_META[m].label}
              </button>
            ))}
          </div>

          <div className="inline-flex shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-0.5">
            {[
              { id: PLAY_TYPES.DAILY, label: 'Daily' },
              { id: PLAY_TYPES.PRACTICE, label: 'Unlimited' },
            ].map((pt) => (
              <button
                key={pt.id}
                type="button"
                onClick={() => setSelectedPlayType(pt.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedPlayType === pt.id
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {pt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Stat tiles */}
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
          {[
            { label: 'Played', value: bucket.played },
            { label: 'Won', value: bucket.solved },
            { label: 'Lost / Quit', value: bucket.lost + bucket.abandoned },
            { label: 'Win rate', value: `${bucket.solveRate}%` },
            { label: 'Avg guesses', value: bucket.averageAttempts },
            { label: 'Best', value: bucket.bestAttempts ?? '—' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-2.5 text-center"
            >
              <div className="tabular-nums text-lg font-bold leading-tight text-[var(--text-primary)]">
                {stat.value}
              </div>
              <div className="mt-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                {stat.label}
              </div>
            </div>
          ))}
        </div>

        {/* Time & streak rows */}
        <div className="grid grid-cols-3 gap-2.5">
          {[
            { label: 'Fastest solve', value: bucket.fastestSolve },
            { label: 'Avg solve time', value: bucket.averageSolveTime },
            { label: 'Last puzzle', value: bucket.lastCompletedTime },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-2.5 text-center"
            >
              <div className="tabular-nums text-base font-bold text-[var(--text-primary)]">
                {item.value}
              </div>
              <div className="mt-0.5 text-[10px] text-[var(--text-secondary)]">{item.label}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-center">
            <div className="tabular-nums text-xl font-bold text-[var(--text-primary)]">
              {bucket.currentStreak}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">
              {selectedPlayType === PLAY_TYPES.DAILY ? 'Current win streak' : 'Current streak'}
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-center">
            <div className="tabular-nums text-xl font-bold text-[var(--text-primary)]">
              {bucket.maxStreak}
            </div>
            <div className="text-[11px] text-[var(--text-secondary)]">Longest win streak</div>
          </div>
        </div>

        {/* Overall daily challenge completion (separate from win streaks) */}
        {dailyCompletion && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/60 p-3">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              All daily challenges completed
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="tabular-nums text-base font-bold text-[var(--text-primary)]">
                  {dailyCompletion.completedDays}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">Days finished</div>
              </div>
              <div>
                <div className="tabular-nums text-base font-bold text-[var(--text-primary)]">
                  {dailyCompletion.currentStreak}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">Completion streak</div>
              </div>
              <div>
                <div className="tabular-nums text-base font-bold text-[var(--text-primary)]">
                  {dailyCompletion.maxStreak}
                </div>
                <div className="text-[10px] text-[var(--text-secondary)]">Best streak</div>
              </div>
            </div>
          </div>
        )}

        {/* Attempt distribution */}
        <div>
          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Guess distribution
          </h3>
          <div className="flex flex-col gap-2">
            {DISTRIBUTION_BUCKETS.map((b) => {
              const count = bucket.distribution[b.id] || 0;
              const pct = count > 0 ? Math.max(8, Math.round((count / maxDist) * 100)) : 0;
              return (
                <div key={b.id} className="flex items-center gap-2.5 text-xs">
                  <span className="w-10 shrink-0 tabular-nums font-medium text-[var(--text-secondary)]">
                    {b.label}
                  </span>
                  <div className="flex-1 rounded bg-[var(--surface-muted)]">
                    <div
                      className="flex h-6 items-center justify-end rounded px-2 text-[11px] font-semibold transition-all duration-300"
                      style={{
                        width: count > 0 ? `${pct}%` : '0%',
                        minWidth: count > 0 ? '26px' : '0px',
                        backgroundColor:
                          count > 0 ? 'var(--text-secondary)' : 'transparent',
                        color: 'var(--btn-primary-text)',
                      }}
                    >
                      {count > 0 ? count : ''}
                    </div>
                  </div>
                  {count === 0 && (
                    <span className="w-4 text-right tabular-nums text-[11px] text-[var(--text-muted)]">
                      0
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
