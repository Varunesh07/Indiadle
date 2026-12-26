import { PROXIMITY_LEVELS, UNGUESSED_COLOR } from '../lib/constants.js';

export function ProximityLegend({ theme = 'light' }) {
  const unguessedBg = theme === 'dark' ? UNGUESSED_COLOR.dark : UNGUESSED_COLOR.light;
  const scaleLevels = PROXIMITY_LEVELS.filter((l) => l.id !== 'correct');
  const correctLevel = PROXIMITY_LEVELS.find((l) => l.id === 'correct');

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[11px]"
      aria-label="Proximity colour legend"
    >
      <div className="flex flex-1 items-center gap-2 min-w-[200px]">
        <span className="shrink-0 font-medium text-[var(--text-secondary)]">Farther</span>
        <div className="flex flex-1 overflow-hidden rounded border border-black/10" role="list">
          {scaleLevels.map((lvl) => (
            <div
              key={lvl.id}
              role="listitem"
              className="h-3.5 flex-1"
              style={{ backgroundColor: theme === 'dark' ? lvl.darkColor : lvl.lightColor }}
              title={lvl.label}
              aria-label={lvl.label}
            />
          ))}
        </div>
        <span className="shrink-0 font-medium text-[var(--text-secondary)]">Closer</span>
      </div>

      <div className="flex shrink-0 items-center gap-3 text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-3 w-3 rounded-sm border border-black/15"
            style={{ backgroundColor: unguessedBg }}
            aria-hidden="true"
          />
          Unguessed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-3 w-3 rounded-sm border border-black/15"
            style={{
              backgroundColor:
                theme === 'dark' ? correctLevel.darkColor : correctLevel.lightColor,
            }}
            aria-hidden="true"
          />
          Exact match
        </span>
      </div>
    </div>
  );
}
