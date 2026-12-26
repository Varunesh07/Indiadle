import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { MODE_META } from '../lib/constants.js';
import {
  buildSearchIndex,
  getDisambiguationSubtitle,
  searchLocations,
} from '../lib/search.js';

export function GuessInput({ mode, items, guessedIds, disabled, feedbackMessage, onSubmitGuess }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedItem, setSelectedItem] = useState(null);
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Build normalized search index once per mode/dataset (strictly target-independent!)
  const searchIndex = useMemo(() => buildSearchIndex(items), [items]);

  // Clear input when switching game modes or finishing
  useEffect(() => {
    setQuery('');
    setSelectedItem(null);
    setOpen(false);
    setActiveIndex(0);
  }, [mode, disabled]);

  // Close dropdown when tapping/clicking outside
  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, []);

  const suggestions = useMemo(() => {
    if (!query.trim()) return [];
    return searchLocations(searchIndex, query, 10);
  }, [searchIndex, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  // Keep highlighted item visible during keyboard navigation
  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.children[activeIndex];
    if (activeEl && activeEl.scrollIntoView) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, open]);

  const commitGuess = (item) => {
    if (!item || disabled) return;
    const result = onSubmitGuess(item);
    if (result?.ok) {
      setQuery('');
      setSelectedItem(null);
      setOpen(false);
      setActiveIndex(0);
    } else if (result?.reason === 'duplicate') {
      setOpen(false);
    }
  };

  const handleSelectSuggestion = (item) => {
    setSelectedItem(item);
    setQuery(item.name);
    setOpen(false);
    commitGuess(item);
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (disabled) return;
    if (selectedItem) {
      commitGuess(selectedItem);
      return;
    }
    if (suggestions.length > 0) {
      const pick = suggestions[activeIndex] || suggestions[0];
      commitGuess(pick);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open && suggestions.length > 0) setOpen(true);
      setActiveIndex((idx) => (suggestions.length ? (idx + 1) % suggestions.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((idx) =>
        suggestions.length ? (idx - 1 + suggestions.length) % suggestions.length : 0
      );
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const placeholder = disabled
    ? 'Round complete'
    : MODE_META[mode]?.placeholder || 'Search a location…';

  const showEmpty = open && query.trim().length > 0 && suggestions.length === 0;
  const listboxId = `indiadle-suggestions-${mode}`;

  return (
    <div ref={containerRef} className="relative w-full">
      <form onSubmit={handleFormSubmit} className="flex items-stretch gap-2" noValidate>
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            strokeWidth={1.8}
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            disabled={disabled}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedItem(null);
              setOpen(true);
            }}
            onFocus={() => {
              if (query.trim()) setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="words"
            spellCheck="false"
            role="combobox"
            aria-expanded={open && (suggestions.length > 0 || showEmpty)}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={
              open && suggestions[activeIndex]
                ? `${listboxId}-opt-${activeIndex}`
                : undefined
            }
            aria-label={`Search ${MODE_META[mode]?.pluralLabel || 'locations'}`}
            className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pr-3 pl-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:border-[var(--text-secondary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]/35 disabled:cursor-not-allowed disabled:opacity-60"
          />
        </div>

        <button
          type="submit"
          disabled={disabled || (!selectedItem && suggestions.length === 0)}
          className="h-11 shrink-0 rounded-lg bg-[var(--btn-primary-bg)] px-5 text-sm font-semibold text-[var(--btn-primary-text)] transition-colors hover:bg-[var(--btn-primary-hover)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          Guess
        </button>
      </form>

      {/* Autocomplete suggestions dropdown */}
      {open && suggestions.length > 0 && !disabled && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          className="subtle-scroll absolute right-0 left-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] py-1 shadow-lg"
        >
          {suggestions.map((item, idx) => {
            const isDuplicate = guessedIds.has(item.id);
            const subtitle = getDisambiguationSubtitle(item, mode);
            const isActive = idx === activeIndex;

            return (
              <li
                key={item.id}
                id={`${listboxId}-opt-${idx}`}
                role="option"
                aria-selected={isActive}
                onPointerDown={(e) => {
                  // Use pointerdown so selection fires cleanly before blur on mobile/desktop
                  e.preventDefault();
                  if (!isDuplicate) {
                    handleSelectSuggestion(item);
                  }
                }}
                onPointerEnter={() => setActiveIndex(idx)}
                className={`flex cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-sm transition-colors ${
                  isDuplicate
                    ? 'cursor-not-allowed opacity-50'
                    : isActive
                      ? 'bg-[var(--surface-muted)] text-[var(--text-primary)]'
                      : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{item.name}</div>
                  {subtitle && (
                    <div className="truncate text-xs text-[var(--text-secondary)]">{subtitle}</div>
                  )}
                </div>
                {isDuplicate && (
                  <span className="shrink-0 rounded bg-[var(--surface-muted)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                    Guessed
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {showEmpty && !disabled && (
        <div
          id={listboxId}
          role="status"
          className="absolute right-0 left-0 z-30 mt-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-xs text-[var(--text-secondary)] shadow-md"
        >
          No matching {MODE_META[mode]?.shortLabel.toLowerCase() || 'location'} found for “{query}”.
        </div>
      )}

      {feedbackMessage && (
        <p
          role="status"
          aria-live="polite"
          className="mt-1.5 text-xs font-medium text-[var(--text-secondary)]"
        >
          {feedbackMessage.text}
        </p>
      )}
    </div>
  );
}
