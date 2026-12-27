import { Lock } from 'lucide-react';
import { MODE_META } from '../lib/constants.js';

export function LockedChallengeCard({ mode, onGoToStatele }) {
  return (
    <div
      className="flex w-full flex-col items-center justify-center gap-3.5 rounded-xl border border-[var(--border)] bg-[var(--map-bg)] px-6 py-16 text-center"
      style={{ minHeight: '360px' }}
      data-testid="locked-challenge-card"
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]">
        <Lock className="h-5 w-5" strokeWidth={1.8} />
      </div>
      <div className="max-w-xs space-y-1.5">
        <h2 className="font-wordmark text-xl font-bold text-[var(--text-primary)]">
          {MODE_META[mode]?.label} is locked
        </h2>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          Complete today’s Statele to unlock this challenge.
        </p>
      </div>
      <button
        type="button"
        onClick={onGoToStatele}
        className="mt-1 inline-flex h-10 items-center justify-center rounded-lg bg-[var(--btn-primary-bg)] px-5 text-sm font-semibold text-[var(--btn-primary-text)] transition-colors hover:bg-[var(--btn-primary-hover)]"
      >
        Play today’s Statele
      </button>
    </div>
  );
}
