import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { Icon, type IconName } from '../components/Icon';
import { SorobanBoard } from '../components/SorobanBoard';
import {
  DIFFICULTY_BANDS,
  FLASH_LIMITS,
  FLASH_PRESETS,
  buildDemoSchedule,
  clampFlashConfig,
  difficultyForDigits,
  difficultyIndexForDigits,
  formatTermCompact,
  formatTermForDisplay,
  formatVisibleTime,
  generateFlashRound,
  numberRangeForDigits,
  sampleDemoSchedule,
  summarizeConfig,
  type DemoBeat,
  type FlashConfig,
  type FlashPreset,
  type FlashRound,
} from '../engine/flash';
import { formatNumber, MAX_VALUE } from '../engine/soroban';
import { buildTermsTimeline } from '../engine/timeline';
import { makeAttemptId, type Attempt } from '../engine/stats';

interface FlashPageProps {
  config: FlashConfig;
  onConfigChange: (config: FlashConfig) => void;
  onAttempt: (attempt: Attempt) => void;
}

type SessionPhase = 'countdown' | 'flashing' | 'demo' | 'answering' | 'feedback' | 'summary';
type DemoPhase = 'demo' | 'answering' | 'feedback';

interface RoundResult {
  roundIndex: number;
  correct: boolean;
  answer: number;
  expected: number;
  responseMs: number;
}

function scrollPageTop() {
  requestAnimationFrame(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  });
}

function formatAnswerTime(ms: number): string {
  if (ms >= 60_000) {
    const totalSeconds = Math.round(ms / 1000);
    return `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s`;
  }
  return `${(ms / 1000).toFixed(1)} s`;
}

function termSizeClass(text: string): string {
  const length = text.replace(/\s+/g, '').length;
  if (length <= 2) return 'is-xl';
  if (length <= 4) return 'is-lg';
  if (length <= 6) return 'is-md';
  if (length <= 9) return 'is-sm';
  return 'is-xs';
}

/* ------------------------------------------------------------------ */
/* Setup screen                                                        */
/* ------------------------------------------------------------------ */

interface FlashSetupProps {
  config: FlashConfig;
  onConfigChange: (config: FlashConfig) => void;
  onStart: () => void;
}

interface RangeFieldProps {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  testId: string;
  hint?: string;
}

function RangeField({ label, value, display, min, max, step, onChange, testId, hint }: RangeFieldProps) {
  const percent = ((value - min) / (max - min)) * 100;
  return (
    <label className="range-field">
      <span className="range-field__top">
        <span className="range-field__label">{label}</span>
        <output className="range-field__value">{display}</output>
      </span>
      <input
        type="range"
        className="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        style={{ '--fill': `${percent}%` } as CSSProperties}
        aria-label={label}
        data-testid={testId}
      />
      <span className="range-field__foot">
        <span>{min}</span>
        {hint && <span className="range-field__hint">{hint}</span>}
        <span>{max}</span>
      </span>
    </label>
  );
}

const PRESET_META: Record<string, { level: string; icon: IconName }> = {
  beginner: { level: '01', icon: 'spark' },
  intermediate: { level: '02', icon: 'layers' },
  advanced: { level: '03', icon: 'bolt' },
  expert: { level: '04', icon: 'flame' },
};

function FlashSetup({ config, onConfigChange, onStart }: FlashSetupProps) {
  const numericPatch = (patch: Partial<FlashConfig>) => {
    onConfigChange(clampFlashConfig({ ...config, ...patch }));
  };

  const applyPreset = (preset: FlashPreset) => {
    onConfigChange(
      clampFlashConfig({
        ...config,
        presetId: preset.id,
        digits: preset.digits,
        count: preset.count,
        visibleMs: preset.visibleMs,
        gapMs: preset.gapMs,
        operations: preset.operations,
        rounds: preset.rounds,
      }),
    );
  };

  const activePreset = FLASH_PRESETS.find((preset) => preset.id === config.presetId);
  const band = difficultyForDigits(config.digits);
  const range = numberRangeForDigits(config.digits);
  const bandIndex = difficultyIndexForDigits(config.digits);

  return (
    <div className="page flash-page">
      <header className="page-head page-head--flash">
        <div className="page-head__copy">
          <span className="eyebrow">
            <span className="eyebrow__line" />
            Flash Anzan training
          </span>
          <h1>Flash Anzan</h1>
          <p>
            Numbers flash and vanish. Keep the running total as a bead picture, then bring it
            back as one answer.
          </p>
        </div>
        <button
          type="button"
          className="btn btn--primary btn--large"
          onClick={onStart}
          data-testid="start-session-top"
        >
          <Icon name="play" size={18} />
          Start session
        </button>
      </header>

      <div className="flash-setup-grid">
        <section className="panel flash-config" aria-label="Session settings">
          <div className="flash-config__head">
            <div>
              <span className="eyebrow eyebrow--plain">Session setup</span>
              <h2>Tune the workout</h2>
            </div>
            <span className={`band-chip band-chip--${band.id}`}>{band.label}</span>
          </div>

          <div className="config-block">
            <div className="config-block__head">
              <h3>Difficulty preset</h3>
              {config.presetId === 'custom' && <span className="tag tag--warm">Custom</span>}
            </div>
            <div className="preset-grid" role="group" aria-label="Difficulty presets">
              {FLASH_PRESETS.map((preset) => {
                const meta = PRESET_META[preset.id] ?? { level: '0', icon: 'spark' as IconName };
                const selected = config.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`preset-card ${selected ? 'is-active' : ''}`}
                    aria-pressed={selected}
                    onClick={() => applyPreset(preset)}
                    title={preset.tagline}
                    data-testid={`preset-${preset.id}`}
                  >
                    <span className="preset-card__top">
                      <span className="preset-card__level">{meta.level}</span>
                      <Icon name={meta.icon} size={17} />
                    </span>
                    <strong>{preset.name}</strong>
                    <span className="preset-card__meta">
                      {preset.digits} {preset.digits === 1 ? 'digit' : 'digits'} · {preset.count} numbers ·{' '}
                      {formatVisibleTime(preset.visibleMs)}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="config-note">
              {activePreset
                ? activePreset.tagline
                : 'Custom blend. Pick a preset above or tune each dial yourself.'}
            </p>
          </div>

          <div className="config-block">
            <div className="config-block__head">
              <h3>Numbers &amp; timing</h3>
              <span className="config-block__static">
                Each number ranges from {formatNumber(range.min)} to {formatNumber(range.max)}
              </span>
            </div>
            <div className="range-grid">
              <RangeField
                label="Digits per number"
                value={config.digits}
                display={`${config.digits}`}
                min={FLASH_LIMITS.minDigits}
                max={FLASH_LIMITS.maxDigits}
                step={1}
                onChange={(value) => numericPatch({ digits: value })}
                testId="digits-slider"
                hint={`${formatNumber(range.min)} – ${formatNumber(range.max)}`}
              />
              <RangeField
                label="Numbers per round"
                value={config.count}
                display={`${config.count}`}
                min={FLASH_LIMITS.minCount}
                max={FLASH_LIMITS.maxCount}
                step={1}
                onChange={(value) => numericPatch({ count: value })}
                testId="count-slider"
              />
              <RangeField
                label="Visible time"
                value={config.visibleMs}
                display={formatVisibleTime(config.visibleMs)}
                min={FLASH_LIMITS.minVisibleMs}
                max={FLASH_LIMITS.maxVisibleMs}
                step={FLASH_LIMITS.visibleStepMs}
                onChange={(value) => numericPatch({ visibleMs: value })}
                testId="visible-slider"
                hint="per number"
              />
              <RangeField
                label="Gap between numbers"
                value={config.gapMs}
                display={formatVisibleTime(config.gapMs)}
                min={FLASH_LIMITS.minGapMs}
                max={FLASH_LIMITS.maxGapMs}
                step={FLASH_LIMITS.gapStepMs}
                onChange={(value) => numericPatch({ gapMs: value })}
                testId="gap-slider"
              />
              <RangeField
                label="Rounds this session"
                value={config.rounds}
                display={`${config.rounds}`}
                min={FLASH_LIMITS.minRounds}
                max={FLASH_LIMITS.maxRounds}
                step={1}
                onChange={(value) => numericPatch({ rounds: value })}
                testId="rounds-slider"
              />
              <div className="range-info">
                <span className="eyebrow eyebrow--plain">Difficulty band</span>
                <strong>{band.label}</strong>
                <span>{band.blurb}</span>
              </div>
            </div>
          </div>

          <div className="config-block config-block--split">
            <div>
              <div className="config-block__head">
                <h3>Arithmetic</h3>
              </div>
              <div className="segmented segmented--wide" role="group" aria-label="Arithmetic mode">
                <button
                  type="button"
                  className={`segmented__option ${config.operations === 'add' ? 'is-active' : ''}`}
                  aria-pressed={config.operations === 'add'}
                  onClick={() => numericPatch({ operations: 'add' })}
                  data-testid="ops-add"
                >
                  Addition only
                </button>
                <button
                  type="button"
                  className={`segmented__option ${config.operations === 'mixed' ? 'is-active' : ''}`}
                  aria-pressed={config.operations === 'mixed'}
                  onClick={() => numericPatch({ operations: 'mixed' })}
                  data-testid="ops-mixed"
                >
                  Mixed + / −
                </button>
              </div>
              <p className="config-note">
                {config.operations === 'add'
                  ? 'Every number is added. A clean rhythm to build speed.'
                  : 'Minus signs appear in vermilion. Running totals never drop below 1.'}
              </p>
            </div>
          </div>

          <div className="config-block">
            <div className="config-block__head">
              <h3>How do you want to train?</h3>
              <span className="config-block__static">Switch any time in a new session</span>
            </div>
            <div className="mode-cards" role="group" aria-label="Soroban visibility">
              <button
                type="button"
                className={`mode-card ${config.sorobanMode === 'challenge' ? 'is-active' : ''}`}
                aria-pressed={config.sorobanMode === 'challenge'}
                onClick={() => numericPatch({ sorobanMode: 'challenge' })}
                data-testid="soroban-challenge"
              >
                <span className="mode-card__icon">
                  <Icon name="eye-off" size={22} />
                </span>
                <span className="mode-card__copy">
                  <strong>
                    Challenge <span className="mode-card__tag">Mental</span>
                  </strong>
                  <span>The soroban stays hidden. Flash, hold, and answer from your mind’s eye.</span>
                </span>
                <span className="mode-card__check" aria-hidden="true">
                  <Icon name="check" size={14} />
                </span>
              </button>
              <button
                type="button"
                className={`mode-card ${config.sorobanMode === 'demo' ? 'is-active' : ''}`}
                aria-pressed={config.sorobanMode === 'demo'}
                onClick={() => numericPatch({ sorobanMode: 'demo' })}
                data-testid="soroban-demo"
              >
                <span className="mode-card__icon">
                  <Icon name="abacus" size={22} />
                </span>
                <span className="mode-card__copy">
                  <strong>
                    Demo <span className="mode-card__tag mode-card__tag--gold">Watch beads</span>
                  </strong>
                  <span>The soroban solves each number in sync while it is on screen. Then you answer.</span>
                </span>
                <span className="mode-card__check" aria-hidden="true">
                  <Icon name="check" size={14} />
                </span>
              </button>
            </div>
          </div>

          <div className="flash-config__start">
            <div className="flash-config__summary">
              <span className="eyebrow eyebrow--plain">Ready to flash</span>
              <p>{summarizeConfig(config)}</p>
            </div>
            <button type="button" className="btn btn--primary btn--large" onClick={onStart} data-testid="start-session">
              <Icon name="play" size={18} />
              Start session
            </button>
          </div>
        </section>

        <aside className="panel flash-guide" aria-label="How Flash Anzan works">
          <div className="flash-guide__hero">
            <span className="flash-guide__kanji" aria-hidden="true">
              暗算
            </span>
            <span className="eyebrow eyebrow--plain">The exercise</span>
            <h2>See it. Hold it. Solve it.</h2>
            <p>
              Flash Anzan trains the gap between seeing and knowing. The numbers are not there to
              be memorised — they are there to move beads in your imagination.
            </p>
          </div>

          <ol className="flash-steps">
            <li>
              <span className="flash-steps__num">01</span>
              <div>
                <strong>Watch</strong>
                <p>Numbers appear one at a time in the centre. In mixed rounds, vermilion minus signs mark subtraction.</p>
              </div>
            </li>
            <li>
              <span className="flash-steps__num">02</span>
              <div>
                <strong>Hold</strong>
                <p>Keep only the running total as a bead picture. Let each old number disappear.</p>
              </div>
            </li>
            <li>
              <span className="flash-steps__num">03</span>
              <div>
                <strong>Answer</strong>
                <p>When the last number vanishes, enter the total. Correctness, time, and streak feed your Progress page.</p>
              </div>
            </li>
          </ol>

          <div className="flash-guide__setup">
            <div className="flash-guide__setup-head">
              <span className="eyebrow eyebrow--plain">This session</span>
              <span className={`band-chip band-chip--${band.id}`}>{band.label}</span>
            </div>
            <dl className="flash-facts">
              <div>
                <dt>Numbers</dt>
                <dd>
                  {config.count} × {config.digits}-digit
                </dd>
              </div>
              <div>
                <dt>Flash</dt>
                <dd>{formatVisibleTime(config.visibleMs)}</dd>
              </div>
              <div>
                <dt>Gap</dt>
                <dd>{formatVisibleTime(config.gapMs)}</dd>
              </div>
              <div>
                <dt>Rounds</dt>
                <dd>{config.rounds}</dd>
              </div>
              <div>
                <dt>Arithmetic</dt>
                <dd>{config.operations === 'add' ? 'Addition' : 'Mixed + / −'}</dd>
              </div>
              <div>
                <dt>Mode</dt>
                <dd>{config.sorobanMode === 'demo' ? 'Demo · beads visible' : 'Challenge · mental'}</dd>
              </div>
            </dl>
            <div className="band-scale" aria-label={`Difficulty band ${band.label}`}>
              {DIFFICULTY_BANDS.map((item, index) => (
                <div key={item.id} className={`band-scale__seg ${index <= bandIndex ? 'is-on' : ''}`}>
                  <span className="band-scale__bar" />
                  <span className="band-scale__name">{item.label}</span>
                </div>
              ))}
            </div>
            <p className="flash-guide__note">
              {config.sorobanMode === 'demo'
                ? 'In Demo, each number stays up until its bead moves finish, so every carry and complement stays readable.'
                : 'One flash. One answer. No replay in Challenge mode — just the picture you kept.'}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Shared round pieces                                                 */
/* ------------------------------------------------------------------ */

interface AnswerCardProps {
  roundIndex: number;
  totalRounds: number;
  answerText: string;
  inputError: string | null;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

function AnswerCard({
  roundIndex,
  totalRounds,
  answerText,
  inputError,
  inputRef,
  onChange,
  onSubmit,
}: AnswerCardProps) {
  return (
    <div className="answer-card" data-testid="answer-card">
      <span className="eyebrow eyebrow--plain">
        Your turn · Round {roundIndex + 1} of {totalRounds}
      </span>
      <h2>What is the total?</h2>
      <p className="answer-card__lead">
        {totalRounds > 1 ? 'Hold the whole sequence together and enter its final total.' : 'Enter the final total.'}
      </p>
      <form className="answer-form" onSubmit={onSubmit} noValidate>
        <label htmlFor="flash-answer" className="sr-only">
          Total
        </label>
        <input
          id="flash-answer"
          ref={inputRef}
          type="text"
          className="answer-input"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          spellCheck={false}
          placeholder="0"
          value={answerText}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(inputError)}
          aria-describedby="answer-help"
          data-testid="answer-input"
        />
        <button
          type="submit"
          className="btn btn--primary btn--large"
          disabled={answerText.trim().length === 0}
          data-testid="submit-answer"
        >
          Check answer
          <Icon name="arrow-right" size={18} />
        </button>
      </form>
      {inputError ? (
        <p className="answer-error" role="alert">
          {inputError}
        </p>
      ) : (
        <p className="answer-hint" id="answer-help">
          Digits only. Press Enter to check.
        </p>
      )}
    </div>
  );
}

interface FeedbackCardProps {
  round: FlashRound;
  result: RoundResult;
  roundIndex: number;
  totalRounds: number;
  mixed: boolean;
  isLast: boolean;
  onNext: () => void;
}

function FeedbackCard({ round, result, roundIndex, totalRounds, mixed, isLast, onNext }: FeedbackCardProps) {
  const { correct, answer, expected, responseMs } = result;
  return (
    <div
      className={`feedback-card ${correct ? 'is-correct' : 'is-wrong'}`}
      data-testid="feedback-card"
      data-correct={correct ? 'true' : 'false'}
    >
      <div className="feedback-icon" aria-hidden="true">
        <Icon name={correct ? 'check' : 'close'} size={26} />
      </div>
      <span className="eyebrow eyebrow--plain">
        Round {roundIndex + 1} of {totalRounds}
      </span>
      <h2>{correct ? 'Correct.' : 'Not quite.'}</h2>
      <p className="feedback-lead">
        {correct ? (
          <>
            You answered <strong>{formatNumber(answer)}</strong> in {formatAnswerTime(responseMs)}.
          </>
        ) : (
          <>
            The total was <strong>{formatNumber(expected)}</strong>. You answered{' '}
            <strong>{formatNumber(answer)}</strong>.
          </>
        )}
      </p>
      <div className="feedback-sequence" aria-label="Number sequence">
        {round.terms.map((term, index) => (
          <span
            key={`${index}-${term.value}`}
            className={`feedback-term ${term.sign === -1 ? 'is-negative' : ''}`}
          >
            {formatTermForDisplay(term, mixed)}
          </span>
        ))}
      </div>
      <div className="feedback-meta">
        <span>
          Answer time <strong>{formatAnswerTime(responseMs)}</strong>
        </span>
        <span>
          Total <strong>{formatNumber(expected)}</strong>
        </span>
      </div>
      <button
        type="button"
        className="btn btn--primary"
        onClick={onNext}
        autoFocus
        data-testid="next-round"
      >
        {isLast ? 'See session summary' : 'Next round'}
        <Icon name="arrow-right" size={17} />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Demo stage with synchronised bead playback                          */
/* ------------------------------------------------------------------ */

interface DemoStageProps {
  config: FlashConfig;
  round: FlashRound;
  phase: DemoPhase;
  onFinished: () => void;
  children: ReactNode;
}

function DemoStage({ config, round, phase, onFinished, children }: DemoStageProps) {
  const timeline = useMemo(() => buildTermsTimeline(round.terms), [round]);
  const schedule = useMemo(
    () => buildDemoSchedule(timeline, config.visibleMs, config.gapMs),
    [timeline, config.visibleMs, config.gapMs],
  );
  const [elapsed, setElapsedState] = useState(0);
  const elapsedRef = useRef(0);
  const [paused, setPaused] = useState(false);
  const notifiedRef = useRef(false);
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;

  useEffect(() => {
    if (phase !== 'demo' || paused) return undefined;
    let raf = 0;
    let last = performance.now();
    let cancelled = false;
    const tick = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(64, Math.max(0, now - last));
      last = now;
      let next = elapsedRef.current + dt;
      if (next >= schedule.totalMs) {
        next = schedule.totalMs;
        elapsedRef.current = next;
        setElapsedState(next);
        if (!notifiedRef.current) {
          notifiedRef.current = true;
          onFinishedRef.current();
        }
        return;
      }
      elapsedRef.current = next;
      setElapsedState(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [phase, paused, schedule]);

  const frame = sampleDemoSchedule(schedule, elapsed);
  const beat: DemoBeat | null = frame.beatIndex >= 0 ? schedule.beats[frame.beatIndex] ?? null : null;
  const mixed = config.operations === 'mixed';
  const activeStep = frame.timelineFrame.activeStep;
  const numberIndex = beat ? beat.index + 1 : round.terms.length;
  const termText = beat ? formatTermForDisplay(beat.term, mixed) : '';
  const termVisible = phase === 'demo' && frame.termVisible && beat !== null;

  return (
    <div className="flash-demo" data-testid="flash-demo">
      <div className="flash-panel flash-panel--demo">
        <div className="flash-panel__top">
          <span className="eyebrow eyebrow--plain">Watching the soroban</span>
          <span className="flash-panel__counter">
            {phase === 'demo' ? `Number ${numberIndex} of ${round.terms.length}` : `${round.terms.length} numbers`}
          </span>
        </div>

        {phase === 'demo' ? (
          <>
            <div className="demo-term-slot">
              {termVisible && beat ? (
                <div
                  key={beat.index}
                  className={`demo-term ${termSizeClass(termText)} ${beat.term.sign === -1 ? 'is-negative' : ''}`}
                  style={{
                    animationDuration: `${Math.max(140, beat.showEnd - beat.showStart)}ms`,
                    animationPlayState: paused ? 'paused' : 'running',
                  }}
                  data-testid="demo-term"
                >
                  {termText}
                </div>
              ) : (
                <div className={`demo-gap ${paused ? 'is-paused' : ''}`} aria-label="Gap between numbers">
                  <span />
                  <span />
                  <span />
                </div>
              )}
            </div>
            <div className="demo-live" aria-live="polite">
              {activeStep ? (
                <>
                  <div className="demo-live__top">
                    <span className={`step-tag step-tag--${activeStep.category}`}>{activeStep.tag}</span>
                    <strong>{activeStep.title}</strong>
                  </div>
                  <p>{activeStep.detail}</p>
                </>
              ) : (
                <p>Reading the board…</p>
              )}
            </div>
            <div className="demo-controls">
              <button
                type="button"
                className="btn btn--ghost btn--small"
                onClick={() => setPaused((current) => !current)}
                aria-pressed={paused}
                data-testid="demo-pause"
              >
                <Icon name={paused ? 'play' : 'pause'} size={15} />
                {paused ? 'Resume demo' : 'Pause demo'}
              </button>
              <span className="demo-controls__note">
                {paused ? 'Paused — beads are frozen mid-move.' : 'Each number stays until its beads settle.'}
              </span>
            </div>
          </>
        ) : (
          <div className="flash-panel__answer">{children}</div>
        )}
      </div>

      <div className="flash-board-panel">
        <SorobanBoard timeline={timeline} clock={frame.clock} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Session                                                             */
/* ------------------------------------------------------------------ */

interface FlashSessionProps {
  config: FlashConfig;
  onAttempt: (attempt: Attempt) => void;
  onExit: () => void;
  onRestart: () => void;
}

function FlashSession({ config, onAttempt, onExit, onRestart }: FlashSessionProps) {
  const isDemo = config.sorobanMode === 'demo';
  const [rounds] = useState<FlashRound[]>(() =>
    Array.from({ length: config.rounds }, () => generateFlashRound(config)),
  );
  const [phase, setPhase] = useState<SessionPhase>(isDemo ? 'demo' : 'countdown');
  const [roundIndex, setRoundIndex] = useState(0);
  const [countdown, setCountdown] = useState(3);
  const [flashIndex, setFlashIndex] = useState(0);
  const [flashVisible, setFlashVisible] = useState(true);
  const [answerText, setAnswerText] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [result, setResult] = useState<RoundResult | null>(null);
  const [results, setResults] = useState<RoundResult[]>([]);
  const answerStartRef = useRef(0);
  const answerInputRef = useRef<HTMLInputElement | null>(null);
  const nonceRef = useRef(0);

  const round = rounds[roundIndex];
  const mixed = config.operations === 'mixed';

  const beginAnswering = useCallback(() => {
    answerStartRef.current = performance.now();
    setAnswerText('');
    setInputError(null);
    setPhase('answering');
  }, []);

  // Countdown: 3 → 2 → 1 → first flash.
  useEffect(() => {
    if (phase !== 'countdown') return undefined;
    const id = window.setTimeout(() => {
      if (countdown > 1) {
        setCountdown(countdown - 1);
      } else {
        setFlashIndex(0);
        setFlashVisible(true);
        setPhase('flashing');
      }
    }, 520);
    return () => window.clearTimeout(id);
  }, [phase, countdown]);

  // Challenge flash cadence: visible → gap → visible → … → answering.
  useEffect(() => {
    if (phase !== 'flashing') return undefined;
    const isLast = flashIndex >= round.terms.length - 1;
    const delay = flashVisible ? config.visibleMs : config.gapMs;
    const id = window.setTimeout(() => {
      if (flashVisible) {
        setFlashVisible(false);
      } else if (!isLast) {
        setFlashIndex(flashIndex + 1);
        setFlashVisible(true);
      } else {
        beginAnswering();
      }
    }, delay);
    return () => window.clearTimeout(id);
  }, [phase, flashIndex, flashVisible, round.terms.length, config.visibleMs, config.gapMs, beginAnswering]);

  // Keep the answer input focused as soon as the sequence ends.
  useEffect(() => {
    if (phase !== 'answering') return undefined;
    const id = window.requestAnimationFrame(() => {
      answerInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [phase, roundIndex]);

  const handleAnswerChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 13);
    setAnswerText(digits);
    if (inputError) setInputError(null);
  };

  const submitAnswer = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (phase !== 'answering') return;
    const trimmed = answerText.trim();
    if (!trimmed) {
      setInputError('Type a total before checking.');
      return;
    }
    if (!/^\d+$/.test(trimmed)) {
      setInputError('Use digits only — no commas or symbols.');
      return;
    }
    const answer = Number(trimmed);
    if (!Number.isSafeInteger(answer) || answer > MAX_VALUE) {
      setInputError('That number is larger than this soroban can show.');
      return;
    }
    const responseMs = Math.max(1, Math.round(performance.now() - answerStartRef.current));
    const correct = answer === round.total;
    const now = Date.now();
    nonceRef.current += 1;
    const attempt: Attempt = {
      id: makeAttemptId(now, nonceRef.current),
      timestamp: now,
      digits: config.digits,
      count: config.count,
      operations: config.operations,
      visibleMs: config.visibleMs,
      gapMs: config.gapMs,
      sorobanMode: config.sorobanMode,
      correct,
      answer,
      expected: round.total,
      responseMs,
    };
    onAttempt(attempt);
    const nextResult: RoundResult = {
      roundIndex,
      correct,
      answer,
      expected: round.total,
      responseMs,
    };
    setResult(nextResult);
    setResults((previous) => [...previous, nextResult]);
    setInputError(null);
    setPhase('feedback');
  };

  const handleNext = () => {
    if (roundIndex >= rounds.length - 1) {
      setPhase('summary');
      scrollPageTop();
      return;
    }
    const nextIndex = roundIndex + 1;
    setRoundIndex(nextIndex);
    setResult(null);
    setAnswerText('');
    setInputError(null);
    if (isDemo) {
      setPhase('demo');
    } else {
      setCountdown(3);
      setFlashIndex(0);
      setFlashVisible(true);
      setPhase('countdown');
    }
    scrollPageTop();
  };

  const handleEnd = () => {
    if (results.length === 0) {
      onExit();
      return;
    }
    setPhase('summary');
    scrollPageTop();
  };

  const isSummary = phase === 'summary';
  const currentTerm = round.terms[Math.min(flashIndex, round.terms.length - 1)];
  const currentTermText = formatTermForDisplay(currentTerm, mixed);

  const answerCard = (
    <AnswerCard
      roundIndex={roundIndex}
      totalRounds={rounds.length}
      answerText={answerText}
      inputError={inputError}
      inputRef={answerInputRef}
      onChange={handleAnswerChange}
      onSubmit={submitAnswer}
    />
  );

  const feedbackCard = result ? (
    <FeedbackCard
      round={round}
      result={result}
      roundIndex={roundIndex}
      totalRounds={rounds.length}
      mixed={mixed}
      isLast={roundIndex >= rounds.length - 1}
      onNext={handleNext}
    />
  ) : null;

  return (
    <div className="page flash-page flash-page--session">
      <div className="session-bar">
        <div className="session-bar__title">
          <span className="eyebrow eyebrow--plain">
            Flash Anzan · {isDemo ? 'Demo' : 'Challenge'}
          </span>
          <h1>
            {isSummary ? (
              'Session summary'
            ) : (
              <>
                Round <span>{roundIndex + 1}</span> of {rounds.length}
              </>
            )}
          </h1>
        </div>
        <div className="session-bar__center">
          <div className="round-dots" aria-label={`Round ${Math.min(roundIndex + 1, rounds.length)} of ${rounds.length}`}>
            {rounds.map((_, index) => {
              const done = results[index];
              const isCurrent = !isSummary && index === roundIndex;
              return (
                <span
                  key={index}
                  className={`round-dot ${done ? (done.correct ? 'is-correct' : 'is-wrong') : ''} ${isCurrent ? 'is-current' : ''}`}
                  title={
                    done
                      ? `Round ${index + 1}: ${done.correct ? 'correct' : 'missed'}`
                      : `Round ${index + 1}${isCurrent ? ' · current' : ''}`
                  }
                />
              );
            })}
          </div>
          <span className="session-bar__summary">
            {config.digits} {config.digits === 1 ? 'digit' : 'digits'} · {config.count} numbers ·{' '}
            {formatVisibleTime(config.visibleMs)}
            {isDemo ? ' · demo' : ''}
          </span>
        </div>
        {!isSummary && (
          <button type="button" className="btn btn--ghost btn--small" onClick={handleEnd} data-testid="end-session">
            <Icon name="close" size={15} />
            End session
          </button>
        )}
      </div>

      {isSummary ? (
        <SummaryCard
          config={config}
          rounds={rounds}
          results={results}
          onRestart={onRestart}
          onExit={onExit}
        />
      ) : isDemo ? (
        <section className="flash-stage flash-stage--demo panel" data-phase={phase} data-testid="flash-stage">
          <DemoStage
            key={roundIndex}
            config={config}
            round={round}
            phase={phase as DemoPhase}
            onFinished={beginAnswering}
          >
            {phase === 'answering' ? answerCard : feedbackCard}
          </DemoStage>
        </section>
      ) : (
        <section className={`flash-stage flash-stage--challenge panel flash-stage--${phase}`} data-phase={phase} data-testid="flash-stage">
          {phase === 'countdown' && (
            <div className="challenge-stage challenge-stage--countdown">
              <span className="eyebrow eyebrow--plain">Get ready · Round {roundIndex + 1}</span>
              <div className="countdown" key={countdown} data-testid="countdown">
                {countdown}
              </div>
              <p className="challenge-caption">Soften your gaze. Let the bead picture form.</p>
            </div>
          )}

          {phase === 'flashing' && (
            <div className="challenge-stage challenge-stage--flashing">
              <div className="challenge-stage__meta">
                <span className="eyebrow eyebrow--plain">Number {flashIndex + 1} of {round.terms.length}</span>
                <span className="challenge-stage__hint">{mixed ? '+ add   − subtract' : 'Keep the running total'}</span>
              </div>
              <div className="challenge-term-slot">
                {flashVisible ? (
                  <div
                    key={`${roundIndex}-${flashIndex}`}
                    className={`challenge-term ${termSizeClass(currentTermText)} ${currentTerm.sign === -1 ? 'is-negative' : ''}`}
                    style={{ animationDuration: `${Math.max(120, config.visibleMs)}ms` }}
                    data-testid="flash-term"
                  >
                    {currentTermText}
                  </div>
                ) : (
                  <div className="challenge-gap" aria-label="Gap between numbers">
                    <span />
                  </div>
                )}
              </div>
              <div className="term-pips" aria-hidden="true">
                {round.terms.map((_, index) => (
                  <span
                    key={index}
                    className={`term-pip ${index < flashIndex ? 'is-done' : ''} ${index === flashIndex && flashVisible ? 'is-active' : ''}`}
                  />
                ))}
              </div>
              <p className="challenge-caption">Don’t repeat the digits — just keep the bead picture moving.</p>
            </div>
          )}

          {phase === 'answering' && (
            <div className="challenge-stage challenge-stage--answering">{answerCard}</div>
          )}

          {phase === 'feedback' && result && (
            <div className="challenge-stage challenge-stage--feedback">{feedbackCard}</div>
          )}
        </section>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Session summary                                                     */
/* ------------------------------------------------------------------ */

interface SummaryCardProps {
  config: FlashConfig;
  rounds: FlashRound[];
  results: RoundResult[];
  onRestart: () => void;
  onExit: () => void;
}

function SummaryCard({ config, rounds, results, onRestart, onExit }: SummaryCardProps) {
  const total = results.length;
  const correct = results.filter((item) => item.correct).length;
  const accuracy = total > 0 ? correct / total : 0;
  const avgTime = total > 0 ? results.reduce((sum, item) => sum + item.responseMs, 0) / total : 0;
  let bestRun = 0;
  let currentRun = 0;
  for (const item of results) {
    if (item.correct) {
      currentRun += 1;
      if (currentRun > bestRun) bestRun = currentRun;
    } else {
      currentRun = 0;
    }
  }
  const accuracyPercent = Math.round(accuracy * 100);
  const band = difficultyForDigits(config.digits);
  const tightened = config.visibleMs - 100 >= FLASH_LIMITS.minVisibleMs;
  const headline =
    accuracyPercent === 100
      ? 'A perfect session.'
      : accuracyPercent >= 80
        ? 'Sharp, steady mind.'
        : accuracyPercent >= 50
          ? 'Good rhythm. Keep building.'
          : 'Every flash sharpens the image.';
  const note =
    accuracyPercent === 100
      ? tightened
        ? `Ready for a little more speed? Try ${formatVisibleTime(config.visibleMs - 100)} per number next time.`
        : 'You cleared every round at this pace. Try the next difficulty band or add a few numbers.'
      : 'Read the sequence at the end of any missed round, then run the same settings again. Repetition turns the beads into a picture.';

  return (
    <section className="flash-summary panel" data-testid="flash-summary">
      <div className="summary-hero">
        <div
          className="summary-ring"
          style={{ background: `conic-gradient(var(--green) ${accuracy * 360}deg, var(--surface-3) 0deg)` }}
          role="img"
          aria-label={`${accuracyPercent}% accuracy`}
        >
          <div className="summary-ring__inner">
            <strong data-testid="summary-accuracy">{accuracyPercent}%</strong>
            <span>accuracy</span>
          </div>
        </div>
        <div className="summary-hero__copy">
          <span className="eyebrow eyebrow--plain">Session complete · {band.label}</span>
          <h1>{headline}</h1>
          <p>{note}</p>
        </div>
      </div>

      <div className="summary-stats">
        <div className="summary-stat panel">
          <span className="eyebrow eyebrow--plain">Correct</span>
          <strong>
            {correct}
            <span> / {total}</span>
          </strong>
        </div>
        <div className="summary-stat panel">
          <span className="eyebrow eyebrow--plain">Average answer time</span>
          <strong>{formatAnswerTime(avgTime)}</strong>
        </div>
        <div className="summary-stat panel">
          <span className="eyebrow eyebrow--plain">Best run this session</span>
          <strong>
            {bestRun}
            <span> in a row</span>
          </strong>
        </div>
        <div className="summary-stat panel">
          <span className="eyebrow eyebrow--plain">Configuration</span>
          <strong className="summary-stat__small">
            {config.digits}D · {config.count} numbers · {formatVisibleTime(config.visibleMs)}
          </strong>
        </div>
      </div>

      <div className="summary-rounds-block">
        <div className="summary-rounds-block__head">
          <div>
            <span className="eyebrow eyebrow--plain">Round by round</span>
            <h2>What happened</h2>
          </div>
          <span className="summary-rounds-block__note">
            {config.sorobanMode === 'demo' ? 'Demo session' : 'Challenge session'} ·{' '}
            {config.operations === 'add' ? 'addition only' : 'mixed + / −'}
          </span>
        </div>
        <div className="summary-rounds">
          <div className="summary-row summary-row--head" aria-hidden="true">
            <span>Round</span>
            <span>Sequence</span>
            <span>Your answer</span>
            <span>Result</span>
            <span>Time</span>
          </div>
          {results.map((item, index) => {
            const sourceRound = rounds[item.roundIndex] ?? rounds[index];
            return (
              <div
                className={`summary-row ${item.correct ? 'is-correct' : 'is-wrong'}`}
                key={item.roundIndex}
                data-testid={`summary-row-${index}`}
              >
                <span className="summary-row__index">{String(item.roundIndex + 1).padStart(2, '0')}</span>
                <span className="summary-row__seq">
                  {sourceRound.terms.map((term, termIndex) => (
                    <span key={termIndex} className={term.sign === -1 ? 'is-negative' : ''}>
                      {formatTermCompact(term)}{' '}
                    </span>
                  ))}
                </span>
                <span className="summary-row__answer">
                  {formatNumber(item.answer)}
                  {!item.correct && <em>→ {formatNumber(item.expected)}</em>}
                </span>
                <span className={`summary-row__result ${item.correct ? 'is-ok' : 'is-bad'}`}>
                  <Icon name={item.correct ? 'check' : 'close'} size={14} />
                  {item.correct ? 'Correct' : 'Missed'}
                </span>
                <span className="summary-row__time">{formatAnswerTime(item.responseMs)}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="summary-actions">
        <button type="button" className="btn btn--primary btn--large" onClick={onRestart} data-testid="train-again">
          <Icon name="restart" size={17} />
          Train again — fresh numbers
        </button>
        <button type="button" className="btn btn--ghost btn--large" onClick={onExit} data-testid="change-settings">
          <Icon name="sliders" size={17} />
          Change settings
        </button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Public page                                                         */
/* ------------------------------------------------------------------ */

export function FlashPage({ config, onConfigChange, onAttempt }: FlashPageProps) {
  const [session, setSession] = useState<{ config: FlashConfig; key: number } | null>(null);
  const keyRef = useRef(0);

  const startSession = () => {
    keyRef.current += 1;
    setSession({ config: clampFlashConfig(config), key: keyRef.current });
    scrollPageTop();
  };

  const restartSession = () => {
    keyRef.current += 1;
    setSession((previous) =>
      previous ? { config: previous.config, key: keyRef.current } : previous,
    );
    scrollPageTop();
  };

  const exitSession = () => {
    setSession(null);
    scrollPageTop();
  };

  if (session) {
    return (
      <FlashSession
        key={session.key}
        config={session.config}
        onAttempt={onAttempt}
        onExit={exitSession}
        onRestart={restartSession}
      />
    );
  }

  return <FlashSetup config={config} onConfigChange={onConfigChange} onStart={startSession} />;
}
