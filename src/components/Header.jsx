import { BarChart2, HelpCircle, Settings } from 'lucide-react';

export function Header({ onOpenStats, onOpenHelp, onOpenSettings, onGoHome }) {
  return (
    <header className="w-full border-b border-[var(--border)] bg-[var(--bg)]">
      <div className="mx-auto flex h-13 max-w-[1180px] items-center justify-between px-4 sm:px-6">
        <button
          type="button"
          onClick={onGoHome}
          className="group flex items-baseline gap-2.5 text-left focus-visible:rounded"
          aria-label="Indiadle home"
        >
          <span className="font-wordmark text-[1.45rem] font-bold leading-none text-[var(--text-primary)]">
            indiadle<span className="text-[var(--correct)]">.</span>
          </span>
          <span className="hidden text-xs font-medium tracking-wide text-[var(--text-secondary)] sm:inline">
            Guess closer. Discover India.
          </span>
        </button>

        <nav className="flex items-center gap-1" aria-label="Utility navigation">
          <button
            type="button"
            onClick={onOpenStats}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
            aria-label="Open statistics"
            title="Statistics"
          >
            <BarChart2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={onOpenHelp}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
            aria-label="Open how to play"
            title="How to play"
          >
            <HelpCircle className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]"
            aria-label="Open settings"
            title="Settings"
          >
            <Settings className="h-[18px] w-[18px]" strokeWidth={1.8} />
          </button>
        </nav>
      </div>
    </header>
  );
}
