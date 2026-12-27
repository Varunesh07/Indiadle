import { ModalShell } from './ModalShell.jsx';
import { PROXIMITY_LEVELS } from '../lib/constants.js';

export function HelpModal({ theme, onClose }) {
  return (
    <ModalShell title="How to play" onClose={onClose} maxWidth="max-w-md">
      <div className="flex flex-col gap-4 text-sm leading-relaxed text-[var(--text-primary)]">
        <p className="text-[var(--text-secondary)]">
          Find the hidden Indian location using only warm-to-cold map colours. No distances,
          arrows, or compass clues are shown.
        </p>

        <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3.5 text-xs">
          <div>
            <span className="font-semibold text-[var(--text-primary)]">Statele:</span>{' '}
            <span className="text-[var(--text-secondary)]">
              Guess any of India’s 28 states and 8 union territories within 7 attempts.
            </span>
          </div>
          <div>
            <span className="font-semibold text-[var(--text-primary)]">Districtle:</span>{' '}
            <span className="text-[var(--text-secondary)]">
              Unlimited guesses within today’s Statele state (or any state in Unlimited mode).
            </span>
          </div>
          <div>
            <span className="font-semibold text-[var(--text-primary)]">Cityle:</span>{' '}
            <span className="text-[var(--text-secondary)]">
              Unlimited guesses within today’s Statele state on the district map. Each district keeps its warmest guessed city colour.
            </span>
          </div>
          <div>
            <span className="font-semibold text-[var(--text-primary)]">Tamilnadle:</span>{' '}
            <span className="text-[var(--text-secondary)]">
              Independent daily challenge across all 38 districts of Tamil Nadu within 5 guesses.
            </span>
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Colour scale
          </h3>
          <div className="grid grid-cols-1 gap-1.5">
            {PROXIMITY_LEVELS.map((lvl) => (
              <div
                key={lvl.id}
                className="flex items-center justify-between rounded border border-[var(--border)]/70 px-2.5 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-4 w-4 rounded-sm border border-black/15"
                    style={{ backgroundColor: theme === 'dark' ? lvl.darkColor : lvl.lightColor }}
                    aria-hidden="true"
                  />
                  <span className="font-medium text-[var(--text-primary)]">{lvl.label}</span>
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {lvl.id === 'very_cold' && 'Far across India'}
                  {lvl.id === 'cold' && 'Distant region'}
                  {lvl.id === 'slightly_warm' && 'Getting closer'}
                  {lvl.id === 'warm' && 'Nearby zone'}
                  {lvl.id === 'hot' && 'Close by'}
                  {lvl.id === 'very_hot' && 'Very close'}
                  {lvl.id === 'correct' && 'Exact match only'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-[var(--text-muted)]">
          Daily challenges roll over at midnight Indian Standard Time (IST). Unlimited mode lets
          you practise freely with separate statistics.
        </p>
      </div>
    </ModalShell>
  );
}
