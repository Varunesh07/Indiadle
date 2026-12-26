import { useCallback, useEffect, useState } from 'react';
import { Header } from './components/Header.jsx';
import { ModeControls } from './components/ModeControls.jsx';
import { IndiaMap } from './components/IndiaMap.jsx';
import { ProximityLegend } from './components/ProximityLegend.jsx';
import { GuessInput } from './components/GuessInput.jsx';
import { GuessHistory } from './components/GuessHistory.jsx';
import { ResultModal } from './components/ResultModal.jsx';
import { StatsModal } from './components/StatsModal.jsx';
import { HelpModal } from './components/HelpModal.jsx';
import { SettingsModal } from './components/SettingsModal.jsx';
import { GiveUpDialog } from './components/GiveUpDialog.jsx';
import { AttributionView } from './components/AttributionView.jsx';
import { useGameSession } from './hooks/useGameSession.js';
import { GUESS_POOLS } from './lib/mapData.js';
import { loadSettings, saveSettings } from './lib/storage.js';
import { MODE_META } from './lib/constants.js';

export function App() {
  const [settings, setSettings] = useState(() => loadSettings());
  const [view, setView] = useState(() =>
    window.location.hash === '#attribution' ? 'attribution' : 'game'
  );
  const [activeModal, setActiveModal] = useState(null); // 'stats' | 'help' | 'settings' | 'giveup' | null
  const [focusRequest, setFocusRequest] = useState(null);

  const session = useGameSession(settings.lastMode, settings.lastPlayType);

  // Sync theme attribute to root html element and theme-color meta tag
  useEffect(() => {
    const theme = settings.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#1C1612' : '#FAF8F3');
    }
  }, [settings.theme]);

  // Listen for hash navigation so #attribution behaves like a clean dedicated view
  useEffect(() => {
    const onHashChange = () => {
      setView(window.location.hash === '#attribution' ? 'attribution' : 'game');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleSelectMode = useCallback(
    (nextMode) => {
      updateSettings({ lastMode: nextMode });
      session.switchSession(nextMode, session.playType);
      setFocusRequest(null);
    },
    [session, updateSettings]
  );

  const handleSelectPlayType = useCallback(
    (nextPlayType) => {
      updateSettings({ lastPlayType: nextPlayType });
      session.switchSession(session.mode, nextPlayType);
      setFocusRequest(null);
    },
    [session, updateSettings]
  );

  const handleRequestGiveUp = useCallback(() => {
    if (settings.confirmGiveUp) {
      setActiveModal('giveup');
    } else {
      session.giveUp();
    }
  }, [settings.confirmGiveUp, session]);

  const handleConfirmGiveUp = useCallback(() => {
    setActiveModal(null);
    session.giveUp();
  }, [session]);

  const handleInspectGuess = useCallback((regionId) => {
    setFocusRequest({ regionId, token: Date.now() });
  }, []);

  const handleClearFocus = useCallback(() => {
    setFocusRequest(null);
  }, []);

  const openAttribution = useCallback(() => {
    window.location.hash = 'attribution';
    setView('attribution');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const goHome = useCallback(() => {
    if (window.location.hash === '#attribution') {
      window.history.pushState(null, '', window.location.pathname + window.location.search);
    }
    setView('game');
  }, []);

  const handleSwitchModeFromResult = useCallback(
    (nextMode) => {
      updateSettings({ lastMode: nextMode });
      session.switchSession(nextMode, session.playType);
      setFocusRequest(null);
    },
    [session, updateSettings]
  );

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <Header
        onOpenStats={() => setActiveModal('stats')}
        onOpenHelp={() => setActiveModal('help')}
        onOpenSettings={() => setActiveModal('settings')}
        onGoHome={goHome}
      />

      {view === 'attribution' ? (
        <div className="flex-1">
          <AttributionView onBack={goHome} />
        </div>
      ) : (
        <main className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col gap-3 px-3 py-3 sm:gap-4 sm:px-6 sm:py-4">
          <h1 className="sr-only">
            Indiadle — {MODE_META[session.mode].label} Indian Geography Guessing Game
          </h1>

          <ModeControls
            mode={session.mode}
            playType={session.playType}
            puzzleNumber={session.game.puzzleNumber}
            attempts={session.game.guesses.length}
            status={session.game.status}
            onSelectMode={handleSelectMode}
            onSelectPlayType={handleSelectPlayType}
            onDayRollover={session.handleDayRollover}
            onRequestGiveUp={handleRequestGiveUp}
            onNewPractice={session.startNewPractice}
            onOpenResults={() => session.setShowResultModal(true)}
          />

          {/* Map-first layout: stacked on mobile, side-by-side on wide screens */}
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[minmax(0,1fr)_350px] lg:items-start lg:gap-5">
            <div className="flex flex-col gap-2.5">
              <IndiaMap
                mode={session.mode}
                theme={settings.theme}
                regionColors={session.regionColors}
                guessedRegionTooltips={session.guessedRegionTooltips}
                focusRequest={focusRequest}
                onClearFocus={handleClearFocus}
              />
              <ProximityLegend theme={settings.theme} />
            </div>

            <aside className="flex flex-col gap-3">
              {/* Compact finished banner when modal is dismissed */}
              {session.game.status !== 'playing' && session.targetItem && (
                <div
                  className="flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs"
                  style={{
                    borderColor:
                      session.game.status === 'solved' ? 'var(--correct)' : 'var(--border)',
                    backgroundColor:
                      session.game.status === 'solved'
                        ? 'var(--correct-soft)'
                        : 'var(--surface-muted)',
                  }}
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {session.game.status === 'solved' ? 'Solved: ' : 'Answer: '}
                      {session.targetItem.name}
                    </span>
                    <span className="ml-1.5 text-[var(--text-secondary)] tabular-nums">
                      ({session.game.guesses.length}{' '}
                      {session.game.guesses.length === 1 ? 'guess' : 'guesses'})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => session.setShowResultModal(true)}
                    className="shrink-0 font-semibold text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-2"
                  >
                    Share
                  </button>
                </div>
              )}

              <GuessInput
                mode={session.mode}
                items={GUESS_POOLS[session.mode]}
                guessedIds={session.guessedIds}
                disabled={session.game.status !== 'playing'}
                feedbackMessage={session.feedbackMessage}
                onSubmitGuess={session.submitGuess}
              />

              <GuessHistory
                mode={session.mode}
                guesses={session.game.guesses}
                theme={settings.theme}
                onInspectGuess={handleInspectGuess}
              />
            </aside>
          </div>
        </main>
      )}

      <footer className="mt-auto border-t border-[var(--border)] bg-[var(--bg)] py-3">
        <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-2 px-4 text-[11px] text-[var(--text-muted)] sm:px-6">
          <span>
            <span className="font-wordmark font-semibold text-[var(--text-secondary)]">
              indiadle.
            </span>{' '}
            Guess closer. Discover India.
          </span>
          <button
            type="button"
            onClick={openAttribution}
            className="underline decoration-[var(--border-strong)] underline-offset-2 transition-colors hover:text-[var(--text-primary)]"
          >
            Data &amp; Attribution
          </button>
        </div>
      </footer>

      {/* Dialogs */}
      {session.showResultModal && session.game.status !== 'playing' && (
        <ResultModal
          game={session.game}
          targetItem={session.targetItem}
          stats={session.stats}
          theme={settings.theme}
          onClose={() => session.setShowResultModal(false)}
          onPlayAgain={session.startNewPractice}
          onSwitchMode={handleSwitchModeFromResult}
        />
      )}

      {activeModal === 'stats' && (
        <StatsModal
          stats={session.stats}
          initialMode={session.mode}
          initialPlayType={session.playType}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'help' && (
        <HelpModal theme={settings.theme} onClose={() => setActiveModal(null)} />
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          settings={settings}
          onUpdateSettings={updateSettings}
          onResetStats={session.resetStats}
          onOpenAttribution={openAttribution}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'giveup' && (
        <GiveUpDialog
          playType={session.playType}
          onConfirm={handleConfirmGiveUp}
          onCancel={() => setActiveModal(null)}
        />
      )}
    </div>
  );
}

export default App;
