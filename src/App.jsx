import { useCallback, useEffect, useRef, useState } from 'react';
import { Header } from './components/Header.jsx';
import { ModeControls } from './components/ModeControls.jsx';
import { DailyProgress } from './components/DailyProgress.jsx';
import { LockedChallengeCard } from './components/LockedChallengeCard.jsx';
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
import { loadSettings, resolveTheme, saveSettings } from './lib/storage.js';
import { GAME_MODES, MODE_META, PLAY_TYPES } from './lib/constants.js';

function getSystemPrefersDark() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function App() {
  const [settings, setSettings] = useState(() => loadSettings());
  const [systemPrefersDark, setSystemPrefersDark] = useState(() => getSystemPrefersDark());
  const [view, setView] = useState(() =>
    window.location.hash === '#attribution' ? 'attribution' : 'game'
  );
  const [activeModal, setActiveModal] = useState(null); // 'stats' | 'help' | 'settings' | 'giveup' | null
  const [focusRequest, setFocusRequest] = useState(null);
  const focusTokenRef = useRef(0);
  const pendingResultTokenRef = useRef(null);

  const session = useGameSession(
    settings.lastMode,
    settings.lastPlayType,
    settings.practiceStateId || 'in-ka'
  );
  const resolvedTheme = resolveTheme(settings.theme, systemPrefersDark);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemPrefersDark(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', resolvedTheme === 'dark' ? '#1C1612' : '#FAF8F3');
    }
  }, [resolvedTheme]);

  useEffect(() => {
    const onHashChange = () => {
      setView(window.location.hash === '#attribution' ? 'attribution' : 'game');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const triggerFocus = useCallback((regionId, notifyOnComplete = false) => {
    if (!regionId) return null;
    focusTokenRef.current += 1;
    const token = focusTokenRef.current;
    setFocusRequest({ regionId, token, notifyOnComplete });
    return token;
  }, []);

  const handleFocusComplete = useCallback(
    (token) => {
      if (pendingResultTokenRef.current === token) {
        pendingResultTokenRef.current = null;
        session.setShowResultModal(true);
      }
    },
    [session]
  );

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const handleSelectMode = useCallback(
    (nextMode) => {
      pendingResultTokenRef.current = null;
      updateSettings({ lastMode: nextMode });
      session.switchSession(nextMode, session.playType);
      setFocusRequest(null);
    },
    [session, updateSettings]
  );

  const handleSelectPlayType = useCallback(
    (nextPlayType) => {
      pendingResultTokenRef.current = null;
      updateSettings({ lastPlayType: nextPlayType });
      session.switchSession(session.mode, nextPlayType);
      setFocusRequest(null);
    },
    [session, updateSettings]
  );

  const handleSelectPracticeState = useCallback(
    (nextStateId) => {
      pendingResultTokenRef.current = null;
      updateSettings({ practiceStateId: nextStateId });
      session.changePracticeState(nextStateId);
      setFocusRequest(null);
    },
    [session, updateSettings]
  );

  const handleSubmitGuess = useCallback(
    (guessItem) => {
      const res = session.submitGuess(guessItem, { autoOpenResult: false });
      if (res?.ok && res.focusRegionId) {
        const shouldDeferModal = Boolean(res.solved || res.lost);
        const token = triggerFocus(res.focusRegionId, shouldDeferModal);
        if (shouldDeferModal && token !== null) {
          pendingResultTokenRef.current = token;
        }
      }
      return res;
    },
    [session, triggerFocus]
  );

  const executeGiveUp = useCallback(() => {
    const res = session.giveUp({ autoOpenResult: false });
    if (res?.ok && res.focusRegionId) {
      const token = triggerFocus(res.focusRegionId, true);
      pendingResultTokenRef.current = token;
    } else if (res?.ok) {
      session.setShowResultModal(true);
    }
  }, [session, triggerFocus]);

  const handleRequestGiveUp = useCallback(() => {
    if (settings.confirmGiveUp) {
      setActiveModal('giveup');
    } else {
      executeGiveUp();
    }
  }, [settings.confirmGiveUp, executeGiveUp]);

  const handleConfirmGiveUp = useCallback(() => {
    setActiveModal(null);
    executeGiveUp();
  }, [executeGiveUp]);

  const handleInspectGuess = useCallback(
    (regionId) => {
      triggerFocus(regionId, false);
    },
    [triggerFocus]
  );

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
      pendingResultTokenRef.current = null;
      updateSettings({ lastMode: nextMode });
      session.switchSession(nextMode, session.playType);
      setFocusRequest(null);
    },
    [session, updateSettings]
  );

  const isUnavailable = session.game.status === 'unavailable';
  const showLimitedNotice =
    !session.isCurrentModeLocked &&
    !isUnavailable &&
    session.mode !== GAME_MODES.STATELE &&
    session.activeEligibleCount === 1;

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
        <main className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col gap-3 px-3 py-3 sm:gap-3.5 sm:px-6 sm:py-4">
          <h1 className="sr-only">
            Indiadle — Daily Indian Geography Guessing Game ({MODE_META[session.mode].label})
          </h1>

          <ModeControls
            mode={session.mode}
            playType={session.playType}
            puzzleNumber={session.dailyBundle.puzzleNumber}
            scopeStateName={session.effectiveScopeStateName}
            practiceStateId={session.practiceStateId}
            dailyStatuses={session.dailyStatuses}
            isLocked={session.isCurrentModeLocked}
            attempts={session.game.guesses.length}
            maxGuesses={session.maxGuesses}
            elapsedMs={session.game.elapsedMs}
            timerStarted={session.game.timerStarted}
            timerLastResumedAt={session.game.timerLastResumedAt}
            status={session.game.status}
            onSelectMode={handleSelectMode}
            onSelectPlayType={handleSelectPlayType}
            onSelectPracticeState={handleSelectPracticeState}
            onDayRollover={session.handleDayRollover}
            onRequestGiveUp={handleRequestGiveUp}
            onNewPractice={session.startNewPractice}
            onOpenResults={() => session.setShowResultModal(true)}
          />

          {session.playType === PLAY_TYPES.DAILY && (
            <DailyProgress
              puzzleNumber={session.dailyBundle.puzzleNumber}
              dailyStatuses={session.dailyStatuses}
              activeMode={session.mode}
              onSelectMode={handleSelectMode}
            />
          )}

          {/* Limited eligible locations notice for single-district / single-city UTs */}
          {showLimitedNotice && (
            <div
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/70 px-3 py-2 text-xs text-[var(--text-secondary)]"
              role="status"
            >
              This region has limited eligible{' '}
              {session.mode === GAME_MODES.DISTRICTLE ? 'districts' : 'cities'} in the current
              dataset (1 eligible answer).
            </div>
          )}

          {session.isCurrentModeLocked ? (
            <LockedChallengeCard
              mode={session.mode}
              onGoToStatele={() => handleSelectMode(GAME_MODES.STATELE)}
            />
          ) : isUnavailable ? (
            <div
              className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--map-bg)] px-6 py-16 text-center"
              role="status"
            >
              <h2 className="font-wordmark text-xl font-bold text-[var(--text-primary)]">
                Challenge unavailable
              </h2>
              <p className="max-w-sm text-sm text-[var(--text-secondary)]">
                {session.effectiveScopeStateName || 'This region'} does not have eligible{' '}
                {session.mode === GAME_MODES.DISTRICTLE ? 'districts' : 'cities'} in the current
                dataset. This does not affect your statistics or streaks.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[minmax(0,1fr)_350px] lg:items-start lg:gap-5">
              <div className="flex flex-col gap-2.5">
                <IndiaMap
                  mode={session.mode}
                  scopeStateId={session.effectiveScopeStateId}
                  theme={resolvedTheme}
                  regionColors={session.regionColors}
                  guessedRegionTooltips={session.guessedRegionTooltips}
                  revealedRegionId={session.revealedRegionId}
                  focusRequest={focusRequest}
                  onClearFocus={handleClearFocus}
                  onFocusComplete={handleFocusComplete}
                />
                <ProximityLegend theme={resolvedTheme} />
              </div>

              <aside className="flex flex-col gap-3">
                {session.game.status !== 'playing' && session.targetItem && (
                  <div
                    className="flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs"
                    style={{
                      borderColor:
                        session.game.status === 'solved'
                          ? 'var(--correct)'
                          : session.game.status === 'lost'
                            ? 'var(--danger)'
                            : 'var(--border)',
                      backgroundColor:
                        session.game.status === 'solved'
                          ? 'var(--correct-soft)'
                          : session.game.status === 'lost'
                            ? 'var(--danger-soft)'
                            : 'var(--surface-muted)',
                    }}
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {session.game.status === 'solved' ? 'Solved: ' : 'Answer: '}
                        {session.targetItem.name}
                      </span>
                      <span className="ml-1.5 text-[var(--text-secondary)] tabular-nums">
                        (
                        {session.maxGuesses
                          ? `${session.game.guesses.length}/${session.maxGuesses}`
                          : session.game.guesses.length}
                        )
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
                  items={session.activeGuessPool}
                  guessedIds={session.guessedIds}
                  disabled={session.game.status !== 'playing'}
                  feedbackMessage={session.feedbackMessage}
                  onSubmitGuess={handleSubmitGuess}
                />

                <GuessHistory
                  mode={session.mode}
                  guesses={session.game.guesses}
                  theme={resolvedTheme}
                  onInspectGuess={handleInspectGuess}
                />
              </aside>
            </div>
          )}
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

      {session.showResultModal &&
        !session.isCurrentModeLocked &&
        session.game.status !== 'playing' &&
        session.game.status !== 'unavailable' && (
          <ResultModal
            game={session.game}
            targetItem={session.targetItem}
            stats={session.stats}
            dailyStatuses={session.dailyStatuses}
            theme={resolvedTheme}
            onClose={() => session.setShowResultModal(false)}
            onPlayAgain={session.startNewPractice}
            onSwitchMode={handleSwitchModeFromResult}
          />
        )}

      {activeModal === 'stats' && (
        <StatsModal
          stats={session.stats}
          dailyCompletion={session.dailyCompletion}
          initialMode={session.mode}
          initialPlayType={session.playType}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'help' && (
        <HelpModal theme={resolvedTheme} onClose={() => setActiveModal(null)} />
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
