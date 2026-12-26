import { ModalShell } from './ModalShell.jsx';
import { PLAY_TYPES } from '../lib/constants.js';

export function GiveUpDialog({ playType, onConfirm, onCancel }) {
  return (
    <ModalShell title="Give up this puzzle?" onClose={onCancel} maxWidth="max-w-sm">
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          The hidden location will be revealed on the map and this round will be recorded as given
          up.{' '}
          {playType === PLAY_TYPES.DAILY &&
            'Completed daily challenges cannot be restarted.'}
        </p>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="h-10 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
          >
            Keep guessing
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-10 flex-1 rounded-lg bg-[var(--danger)] text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            Reveal answer
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
