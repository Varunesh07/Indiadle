import { useState } from 'react';
import { Monitor, Moon, Sun, Trash2, BookOpen } from 'lucide-react';
import { ModalShell } from './ModalShell.jsx';

export function SettingsModal({
  settings,
  onUpdateSettings,
  onResetStats,
  onOpenAttribution,
  onClose,
}) {
  const [confirmingReset, setConfirmingReset] = useState(false);

  return (
    <ModalShell title="Settings" onClose={onClose} maxWidth="max-w-sm">
      <div className="flex flex-col divide-y divide-[var(--border)]">
        {/* Theme selector */}
        <div className="flex flex-col gap-2.5 py-3.5 first:pt-0">
          <div>
            <div className="text-sm font-medium text-[var(--text-primary)]">Appearance</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Dark umber, warm parchment, or match your system
            </div>
          </div>
          <div
            className="grid grid-cols-3 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-0.5"
            role="group"
            aria-label="Theme preference"
          >
            {[
              { id: 'dark', label: 'Dark', icon: Moon },
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'system', label: 'System', icon: Monitor },
            ].map((option) => {
              const active = settings.theme === option.id;
              const ThemeIcon = option.icon;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdateSettings({ theme: option.id })}
                  className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-md text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <ThemeIcon className="h-3.5 w-3.5" strokeWidth={1.9} />
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Confirm give-up preference */}
        <div className="flex items-center justify-between gap-4 py-3.5">
          <div>
            <div className="text-sm font-medium text-[var(--text-primary)]">Confirm give up</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Ask before revealing the answer
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.confirmGiveUp}
            onClick={() => onUpdateSettings({ confirmGiveUp: !settings.confirmGiveUp })}
            className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${
              settings.confirmGiveUp
                ? 'border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)]'
                : 'border-[var(--border-strong)] bg-[var(--surface-muted)]'
            }`}
          >
            <span
              className={`absolute top-0.5 h-4.5 w-4.5 rounded-full bg-[var(--surface)] transition-transform ${
                settings.confirmGiveUp ? 'left-[22px]' : 'left-0.5'
              }`}
            />
          </button>
        </div>

        {/* Data Attribution link */}
        <div className="flex items-center justify-between gap-4 py-3.5">
          <div>
            <div className="text-sm font-medium text-[var(--text-primary)]">Data & sources</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Map licensing, vintage, and methodology
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAttribution();
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-muted)]"
          >
            <BookOpen className="h-3.5 w-3.5" strokeWidth={1.9} />
            View
          </button>
        </div>

        {/* Reset statistics */}
        <div className="pt-3.5">
          {!confirmingReset ? (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-xs font-medium text-[var(--danger)] transition-colors hover:border-[var(--danger)] hover:bg-[var(--danger-soft)]"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.9} />
              Reset all statistics
            </button>
          ) : (
            <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-3 text-center">
              <p className="mb-2.5 text-xs font-medium text-[var(--text-primary)]">
                Clear all Daily and Unlimited statistics?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="h-8 flex-1 rounded-md border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetStats();
                    setConfirmingReset(false);
                  }}
                  className="h-8 flex-1 rounded-md bg-[var(--danger)] text-xs font-semibold text-white"
                >
                  Confirm reset
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  );
}
