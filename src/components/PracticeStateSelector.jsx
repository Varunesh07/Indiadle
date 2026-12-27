import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { STATES_BY_ID, STATES_META } from '../lib/mapData.js';
import { buildSearchIndex, searchLocations } from '../lib/search.js';

export function PracticeStateSelector({ selectedStateId, onSelectState }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const index = useMemo(() => buildSearchIndex(STATES_META), []);
  const selectedState = STATES_BY_ID.get(selectedStateId);

  const filtered = useMemo(() => {
    if (!query.trim()) return STATES_META;
    return searchLocations(index, query, 36);
  }, [index, query]);

  useEffect(() => {
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, []);

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    } else if (!open) {
      setQuery('');
    }
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-block" data-testid="practice-state-selector">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)]"
      >
        <span className="text-[var(--text-muted)]">State:</span>
        <span className="max-w-[160px] truncate font-semibold">
          {selectedState?.name || 'Select state'}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.9} />
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-1.5 w-64 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl sm:left-0 sm:right-auto">
          <div className="relative border-b border-[var(--border)] p-2">
            <Search
              className="pointer-events-none absolute top-1/2 left-4 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
              strokeWidth={1.8}
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter state or UT…"
              className="h-8 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] pr-2.5 pl-8 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--text-secondary)] focus:outline-none"
              aria-label="Filter practice state"
            />
          </div>
          <ul
            role="listbox"
            className="subtle-scroll max-h-60 overflow-y-auto py-1"
            aria-label="States and union territories"
          >
            {filtered.map((s) => {
              const active = s.id === selectedStateId;
              return (
                <li
                  key={s.id}
                  role="option"
                  aria-selected={active}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onSelectState(s.id);
                    setOpen(false);
                  }}
                  className={`flex cursor-pointer items-center justify-between px-3 py-2 text-xs transition-colors ${
                    active
                      ? 'bg-[var(--surface-muted)] font-semibold text-[var(--text-primary)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <span className="truncate">{s.name}</span>
                  <span className="ml-2 shrink-0 text-[10px] text-[var(--text-muted)]">
                    {s.type === 'ut' ? 'UT' : 'State'}
                  </span>
                </li>
              );
            })}
            {filtered.length === 0 && (
              <li className="px-3 py-2.5 text-center text-xs text-[var(--text-muted)]">
                No matching state or UT.
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
