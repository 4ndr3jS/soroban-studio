import { useEffect, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { OperationRail } from '../components/OperationRail';
import { SorobanBoard } from '../components/SorobanBoard';
import { TransportControls } from '../components/TransportControls';
import { Icon } from '../components/Icon';
import {
  DEFAULT_EXPRESSION,
  loadGuidedSettings,
  saveGuidedSettings,
  type GuidedSettings,
} from '../engine/storage';
import {
  formatNumber,
  rodTitle,
  valueFromState,
  withRodDigit,
  zeroState,
  type SorobanState,
} from '../engine/soroban';
import {
  buildTimelineFromTerms,
  parseExpression,
  type Timeline,
} from '../engine/timeline';
import { useTimelinePlayer } from '../hooks/useTimelinePlayer';

type WorkspaceMode = 'guided' | 'free';

const EXAMPLES = [
  { label: '27 + 16 + 38 − 12', expression: '27 + 16 + 38 - 12' },
  { label: '48 + 26 − 19', expression: '48 + 26 - 19' },
  { label: '100 − 1', expression: '100 - 1' },
  { label: '43 − 16', expression: '43 - 16' },
];

function createTimeline(expression: string): { timeline: Timeline; editable: string } {
  const parsed = parseExpression(expression);
  if (!parsed.ok) throw new Error(parsed.error);
  return {
    timeline: buildTimelineFromTerms(parsed.terms, { expression: parsed.pretty }),
    editable: parsed.text,
  };
}

function loadInitial(expression: string): { timeline: Timeline; editable: string } {
  try {
    return createTimeline(expression);
  } catch {
    return createTimeline(DEFAULT_EXPRESSION);
  }
}

export function GuidedPage() {
  const [initialSettings] = useState<GuidedSettings>(() => loadGuidedSettings());
  const [initial] = useState(() => loadInitial(initialSettings.expression));
  const player = useTimelinePlayer(initial.timeline, {
    initialSpeed: initialSettings.speed,
    initialSlowMo: initialSettings.slowMo,
  });
  const [draft, setDraft] = useState(initial.editable);
  const [loadedEditable, setLoadedEditable] = useState(initial.editable);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<WorkspaceMode>('guided');
  const [manualState, setManualState] = useState<SorobanState>(() => zeroState());

  useEffect(() => {
    saveGuidedSettings({
      expression: loadedEditable,
      speed: player.speed,
      slowMo: player.slowMo,
    });
  }, [loadedEditable, player.speed, player.slowMo]);

  const timeline = player.timeline;
  const frame = player.frame;

  const applyExpression = (raw: string, autoplay = false): boolean => {
    const parsed = parseExpression(raw);
    if (!parsed.ok) {
      setError(parsed.error);
      return false;
    }
    try {
      const nextTimeline = buildTimelineFromTerms(parsed.terms, { expression: parsed.pretty });
      player.loadTimeline(nextTimeline, { autoplay });
      setDraft(parsed.text);
      setLoadedEditable(parsed.text);
      setError(null);
      setMode('guided');
      return true;
    } catch (buildError) {
      setError(buildError instanceof Error ? buildError.message : 'Could not build this calculation.');
      return false;
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    applyExpression(draft);
  };

  const handleExample = (expression: string) => {
    applyExpression(expression);
  };

  const switchMode = (nextMode: WorkspaceMode) => {
    if (nextMode === mode) return;
    if (nextMode === 'free') player.pause();
    setMode(nextMode);
  };

  const handleManualChange = (rod: number, digit: number) => {
    setManualState((previous) => withRodDigit(previous, rod, digit));
  };

  const useManualInGuided = () => {
    const value = valueFromState(manualState);
    if (value <= 0) return;
    if (applyExpression(String(value))) setMode('guided');
  };

  const handleModeKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    switchMode(mode === 'guided' ? 'free' : 'guided');
  };

  if (!timeline || !frame) return null;

  const isGuided = mode === 'guided';
  const manualValue = valueFromState(manualState);
  const displayValue = isGuided ? frame.displayValue : manualValue;
  const activeStep = frame.activeStep;
  const stepNumber = activeStep ? activeStep.id + 1 : timeline.steps.length;
  const loadedOperation = activeStep
    ? timeline.operations[activeStep.opIndex]
    : timeline.operations[timeline.operations.length - 1];

  let statusLabel = 'Ready';
  let statusTone = 'ready';
  if (timeline.steps.length === 0) {
    statusLabel = 'Cleared';
  } else if (player.isPlaying) {
    statusLabel = 'Playing';
    statusTone = 'playing';
  } else if (player.isAtEnd) {
    statusLabel = 'Complete';
    statusTone = 'complete';
  } else if (player.isTweening) {
    statusLabel = 'Stepping';
    statusTone = 'playing';
  } else if (!player.isAtStart) {
    statusLabel = 'Paused';
    statusTone = 'paused';
  }

  return (
    <div className="page guide-page">
      <header className="page-head">
        <div className="page-head__copy">
          <span className="eyebrow">
            <span className="eyebrow__line" />
            Watch · understand
          </span>
          <h1>Guided calculation</h1>
          <p>Watch a real soroban solve each sum — one bead, one complement, one carry at a time.</p>
        </div>
        <div
          className="segmented segmented--mode"
          role="group"
          aria-label="Workspace mode"
          onKeyDown={handleModeKeyDown}
        >
          <button
            type="button"
            className={`segmented__option ${isGuided ? 'is-active' : ''}`}
            aria-pressed={isGuided}
            onClick={() => switchMode('guided')}
            data-testid="mode-guided"
          >
            <Icon name="abacus" size={17} />
            Guided
          </button>
          <button
            type="button"
            className={`segmented__option ${!isGuided ? 'is-active' : ''}`}
            aria-pressed={!isGuided}
            onClick={() => switchMode('free')}
            data-testid="mode-free"
          >
            <Icon name="hand" size={17} />
            Free play
          </button>
        </div>
      </header>

      <div className="guide-layout">
        <section className="stage-card guided-stage" aria-label={isGuided ? 'Guided soroban stage' : 'Free play soroban stage'}>
          <div
            className="stage-progress"
            aria-hidden="true"
            style={{ transform: `scaleX(${isGuided ? frame.totalProgress : 0})` }}
          />
          <div className="stage-card__head">
            <div className="readout">
              <span className="eyebrow eyebrow--plain">
                {isGuided ? 'Soroban value' : 'Hands-on value'}
              </span>
              <div className="readout__value" key={`${isGuided ? frame.completedSteps : manualValue}-${mode}`} data-testid="readout-value">
                {formatNumber(displayValue)}
              </div>
            </div>
            <div className="stage-card__meta">
              {isGuided ? (
                <>
                  <span className={`status-pill status-pill--${statusTone}`} data-testid="playback-status">
                    <span className="status-pill__dot" />
                    {statusLabel}
                  </span>
                  {timeline.steps.length > 0 && (
                    <span className="stage-counter" data-testid="step-counter">
                      Step <strong>{stepNumber}</strong> of {timeline.steps.length}
                    </span>
                  )}
                </>
              ) : (
                <span className="status-pill status-pill--free">
                  <span className="status-pill__dot" />
                  Interactive
                </span>
              )}
            </div>
          </div>

          <div className="stage-card__board">
            {isGuided ? (
              <SorobanBoard timeline={timeline} clock={player.clock} />
            ) : (
              <SorobanBoard
                state={manualState}
                interactive
                onRodChange={handleManualChange}
              />
            )}
          </div>

          <div className="stage-card__foot">
            {isGuided ? (
              <OperationRail
                timeline={timeline}
                activeOperationIndex={frame.activeOperationIndex}
                completedSteps={frame.completedSteps}
                atEnd={frame.atEnd}
                onJump={player.jumpToOperation}
              />
            ) : (
              <div className="free-hint">
                <Icon name="hand" size={18} />
                <span>
                  Tap a bead to move it, drag it vertically to slide a group, or focus a rod and
                  use <kbd>↑</kbd> <kbd>↓</kbd>.
                  <span className="free-hint__swipe"> Swipe the board sideways to see every rod.</span>
                </span>
              </div>
            )}
          </div>
        </section>

        <aside className="guide-side" aria-label="Calculation controls">
          {isGuided ? (
            <>
              <section className="panel expression-panel">
                <div className="panel__head">
                  <div>
                    <span className="eyebrow eyebrow--plain">Expression</span>
                    <h2>What shall we solve?</h2>
                  </div>
                </div>
                <form className="expression-form" onSubmit={handleSubmit}>
                  <div className={`expression-field ${error ? 'has-error' : ''}`}>
                    <input
                      type="text"
                      inputMode="text"
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      value={draft}
                      onChange={(event) => {
                        setDraft(event.target.value);
                        if (error) setError(null);
                      }}
                      aria-label="Arithmetic expression"
                      aria-invalid={Boolean(error)}
                      aria-describedby="expression-hint"
                      placeholder="e.g. 27 + 16 + 38 - 12"
                      data-testid="expression-input"
                    />
                    <button
                      type="submit"
                      className="btn btn--secondary expression-form__load"
                      disabled={!error && draft.trim() === loadedEditable}
                      data-testid="load-expression"
                    >
                      Load
                    </button>
                  </div>
                  <div id="expression-hint" className={`expression-hint ${error ? 'is-error' : ''}`} role={error ? 'alert' : undefined}>
                    {error ?? (
                      <>
                        <Icon name="check" size={14} />
                        <span>Loaded. Use + and − between whole numbers.</span>
                      </>
                    )}
                  </div>
                </form>
                <div className="example-row" aria-label="Example expressions">
                  <span className="example-row__label">Try an example</span>
                  <div className="example-chips">
                    {EXAMPLES.map((example) => (
                      <button
                        key={example.expression}
                        type="button"
                        className="chip"
                        onClick={() => handleExample(example.expression)}
                        title={`Load ${example.label}`}
                      >
                        {example.label}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              <section className="panel transport-panel">
                <TransportControls player={player} showSpeed />
              </section>

              <section className="panel now-panel" aria-live="polite" data-testid="now-panel">
                {timeline.steps.length === 0 ? (
                  <div className="now-card__body" key="empty">
                    <div className="now-card__top">
                      <span className="eyebrow eyebrow--plain">Now happening</span>
                      <span className="step-tag">Settled</span>
                    </div>
                    <h3 className="now-title">The board is cleared</h3>
                    <p className="now-detail">
                      This expression equals zero, so every bead can stay at rest. Load a
                      calculation with more than zero to watch the soroban move.
                    </p>
                  </div>
                ) : activeStep ? (
                  <div
                    className={`now-card__body now-card__body--${activeStep.category}`}
                    key={`step-${activeStep.id}`}
                  >
                    <div className="now-card__top">
                      <span className="eyebrow eyebrow--plain">Now happening</span>
                      <span className={`step-tag step-tag--${activeStep.category}`}>{activeStep.tag}</span>
                    </div>
                    <h3 className="now-title">{activeStep.title}</h3>
                    <p className="now-detail">{activeStep.detail}</p>
                    <div className="now-meta">
                      <span className="now-meta__item">
                        <span className="now-meta__label">Rod</span>
                        {rodTitle(activeStep.rod)}
                      </span>
                      <span className="now-meta__item">
                        <span className="now-meta__label">Digit</span>
                        <span className="digit-shift">
                          {activeStep.digitBefore}
                          <span aria-hidden="true">→</span>
                          <strong>{activeStep.digitAfter}</strong>
                        </span>
                      </span>
                      {loadedOperation && (
                        <span className="now-meta__item now-meta__item--op">
                          <span className="now-meta__label">Operation</span>
                          {loadedOperation.label}
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="now-card__body now-card__body--done" key="done">
                    <div className="now-card__top">
                      <span className="eyebrow eyebrow--plain">Calculation complete</span>
                      <span className="step-tag step-tag--complete">
                        <Icon name="check" size={13} /> Final
                      </span>
                    </div>
                    <h3 className="now-title">
                      {timeline.expression} <span className="now-title__equals">=</span>{' '}
                      <span className="now-title__result">{formatNumber(timeline.finalValue)}</span>
                    </h3>
                    <p className="now-detail">
                      Every bead has settled. Use step back to revisit a carry, a borrow, or a
                      friend of five — or load another expression to keep going.
                    </p>
                    <div className="now-meta">
                      <span className="now-meta__item">
                        <span className="now-meta__label">Bead moves</span>
                        {timeline.steps.length}
                      </span>
                      <span className="now-meta__item">
                        <span className="now-meta__label">Operations</span>
                        {timeline.operations.length}
                      </span>
                    </div>
                  </div>
                )}
              </section>
            </>
          ) : (
            <>
              <section className="panel hands-panel">
                <span className="eyebrow eyebrow--plain">Free play</span>
                <h2>Move the beads yourself.</h2>
                <p className="panel__lead">
                  This is a real soroban, not a calculator. Every rod can be changed by hand, and
                  the number above the frame updates only from the beads touching the bar.
                </p>
                <ul className="how-list">
                  <li>
                    <span className="how-list__num">1</span>
                    <div>
                      <strong>Tap a lower bead</strong>
                      <p>
                        It and every bead between it and the bar move up. Tap an active bead to
                        send it and the beads beyond it back down.
                      </p>
                    </div>
                  </li>
                  <li>
                    <span className="how-list__num">2</span>
                    <div>
                      <strong>Tap the upper bead</strong>
                      <p>One bead at the bar is worth 5. Tap it to switch its five on or off.</p>
                    </div>
                  </li>
                  <li>
                    <span className="how-list__num">3</span>
                    <div>
                      <strong>Drag vertically</strong>
                      <p>
                        Grab a bead and pull. Lower beads move one step per 30-unit slide; the
                        upper bead snaps at the middle of its run.
                      </p>
                    </div>
                  </li>
                </ul>
                <div className="bead-legend" aria-label="Bead values">
                  <div className="bead-legend__item">
                    <span className="legend-dot legend-dot--upper" />
                    <div>
                      <strong>Upper bead</strong>
                      <span>Worth 5 at the bar</span>
                    </div>
                  </div>
                  <div className="bead-legend__item">
                    <span className="legend-dot legend-dot--lower" />
                    <div>
                      <strong>Lower beads</strong>
                      <span>Worth 1 each at the bar</span>
                    </div>
                  </div>
                  <div className="bead-legend__item">
                    <span className="legend-dot legend-dot--bar" />
                    <div>
                      <strong>Reckoning bar</strong>
                      <span>Only touching beads count</span>
                    </div>
                  </div>
                </div>
              </section>

              <section className="panel manual-actions">
                <div className="manual-actions__value">
                  <span className="eyebrow eyebrow--plain">Your soroban reads</span>
                  <strong data-testid="manual-value">{formatNumber(manualValue)}</strong>
                </div>
                <div className="manual-actions__buttons">
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => setManualState(zeroState())}
                    disabled={manualValue === 0}
                    data-testid="manual-clear"
                  >
                    <Icon name="restart" size={16} />
                    Clear board
                  </button>
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={useManualInGuided}
                    disabled={manualValue === 0}
                    data-testid="use-manual"
                  >
                    Use {formatNumber(manualValue)} in Guided
                    <Icon name="arrow-right" size={17} />
                  </button>
                </div>
                <p className="manual-actions__note">
                  {manualValue === 0
                    ? 'Move a bead to begin — the units rod is the rightmost column.'
                    : `Tip: press ↑ / ↓ on a focused rod to step its digit up or down.`}
                </p>
              </section>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
