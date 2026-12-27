import { PROXIMITY_BY_ID } from '../lib/constants.js';
import { getDisambiguationSubtitle } from '../lib/search.js';

export function GuessHistory({ mode, guesses, theme = 'light', onInspectGuess }) {
  return (
    <section
      className="flex flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)]"
      aria-label="Guess history"
    >
      <div className="flex items-center justify-between border-b border-[var(--border)] px-3.5 py-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Guesses
        </h2>
        <span className="tabular-nums text-[11px] font-medium text-[var(--text-muted)]">
          {guesses.length}
        </span>
      </div>

      {guesses.length === 0 ? (
        <div className="px-3.5 py-7 text-center text-xs leading-relaxed text-[var(--text-muted)]">
          Pick a{' '}
          {mode === 'statele'
            ? 'state or UT'
            : mode === 'tamilnadle'
              ? 'Tamil Nadu district'
              : mode === 'districtle'
                ? 'district'
                : 'city'}{' '}
          to begin.
          <br />
          Darker brown means closer.
        </div>
      ) : (
        <ol className="subtle-scroll max-h-[340px] divide-y divide-[var(--border)]/60 overflow-y-auto lg:max-h-[490px]">
          {guesses.map((g, idx) => {
            const prox = PROXIMITY_BY_ID[g.proximityId];
            const swatch = theme === 'dark' ? prox?.darkColor : prox?.lightColor;
            const subtitle = getDisambiguationSubtitle(g, mode);
            const attemptNumber = idx + 1;

            return (
              <li key={g.id} className="animate-entry-in">
                <button
                  type="button"
                  onClick={() => onInspectGuess(g.regionId)}
                  className="flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--surface-hover)]"
                  title={`Highlight ${g.name} on the map`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="w-5 shrink-0 tabular-nums text-[11px] font-medium text-[var(--text-muted)]">
                      {attemptNumber}.
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {g.name}
                      </div>
                      {subtitle && (
                        <div className="truncate text-[11px] text-[var(--text-muted)]">
                          {subtitle}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      {prox?.label || g.proximityId}
                    </span>
                    <span
                      className="h-4 w-4 rounded-sm border border-black/15"
                      style={{ backgroundColor: swatch }}
                      aria-hidden="true"
                    />
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
