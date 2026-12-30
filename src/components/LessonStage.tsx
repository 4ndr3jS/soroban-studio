import { useState } from 'react';
import type { Lesson } from '../data/lessons';
import { formatNumber, valueFromState, withRodDigit, zeroState, type SorobanState } from '../engine/soroban';
import { buildExpressionTimeline } from '../engine/timeline';
import { useTimelinePlayer } from '../hooks/useTimelinePlayer';
import { Icon } from './Icon';
import { SorobanBoard } from './SorobanBoard';
import { TransportControls } from './TransportControls';

interface LessonStageProps {
  lesson: Lesson;
  completed: boolean;
  onComplete: (lessonId: string) => void;
}

type StageMode = 'demo' | 'practice';

export function LessonStage({ lesson, completed, onComplete }: LessonStageProps) {
  const [mode, setMode] = useState<StageMode>('demo');
  const [demoIndex, setDemoIndex] = useState(0);
  const [initialTimeline] = useState(() => buildExpressionTimeline(lesson.demos[0].expression));
  const player = useTimelinePlayer(initialTimeline);
  const [manualState, setManualState] = useState<SorobanState>(() => zeroState());
  const [showHint, setShowHint] = useState(false);

  const manualValue = valueFromState(manualState);
  const targetMet = manualValue === lesson.practice.target;

  const switchMode = (nextMode: StageMode) => {
    if (nextMode === mode) return;
    if (nextMode === 'practice') {
      player.pause();
      setManualState(zeroState());
      setShowHint(false);
    }
    setMode(nextMode);
  };

  const selectDemo = (index: number) => {
    setDemoIndex(index);
    const nextTimeline = buildExpressionTimeline(lesson.demos[index].expression);
    player.loadTimeline(nextTimeline, { autoplay: true });
    setMode('demo');
  };

  const handleManualChange = (rod: number, digit: number) => {
    const next = withRodDigit(manualState, rod, digit);
    const nextValue = valueFromState(next);
    setManualState(next);
    if (nextValue === lesson.practice.target && !completed) {
      onComplete(lesson.id);
    }
  };

  const currentFrame = player.frame;
  const timeline = player.timeline;
  const activeStep = currentFrame?.activeStep ?? null;
  const boardValue =
    mode === 'demo' && currentFrame ? currentFrame.displayValue : manualValue;

  return (
    <section
      className={`lesson-stage panel ${mode === 'practice' ? 'lesson-stage--practice' : ''}`}
      aria-label={`${lesson.title} interactive soroban`}
      data-testid="lesson-stage"
    >
      <div className="lesson-stage__top">
        <div className="segmented segmented--lesson" role="group" aria-label="Lesson stage mode">
          <button
            type="button"
            className={`segmented__option ${mode === 'demo' ? 'is-active' : ''}`}
            aria-pressed={mode === 'demo'}
            onClick={() => switchMode('demo')}
            data-testid="lesson-mode-demo"
          >
            <Icon name="eye" size={16} />
            Watch demo
          </button>
          <button
            type="button"
            className={`segmented__option ${mode === 'practice' ? 'is-active' : ''}`}
            aria-pressed={mode === 'practice'}
            onClick={() => switchMode('practice')}
            data-testid="lesson-mode-practice"
          >
            <Icon name="hand" size={16} />
            Try it yourself
          </button>
        </div>
        <div className="lesson-stage__readout">
          <span className="eyebrow eyebrow--plain">Board value</span>
          <strong data-testid="lesson-value">{formatNumber(boardValue)}</strong>
        </div>
      </div>

      {mode === 'demo' && (
        <div className="lesson-stage__demo-bar">
          <div className="lesson-variants" role="group" aria-label="Demo examples">
            {lesson.demos.map((demo, index) => (
              <button
                key={demo.expression}
                type="button"
                className={`chip chip--variant ${index === demoIndex ? 'is-active' : ''}`}
                aria-pressed={index === demoIndex}
                onClick={() => selectDemo(index)}
                data-testid={`lesson-variant-${index}`}
              >
                {demo.label}
              </button>
            ))}
          </div>
          <span className="lesson-formula" data-testid="lesson-expression">
            {timeline?.expression ?? lesson.demos[demoIndex].label}
          </span>
        </div>
      )}

      <div className="lesson-stage__board">
        {mode === 'demo' && timeline ? (
          <SorobanBoard
            timeline={timeline}
            clock={player.clock}
            showGuides={lesson.showGuides}
            ariaLabel={`Lesson soroban showing ${formatNumber(boardValue)}`}
          />
        ) : (
          <SorobanBoard
            state={manualState}
            interactive
            onRodChange={handleManualChange}
            ariaLabel="Practice soroban. Move beads with a pointer or the keyboard."
          />
        )}
      </div>

      {mode === 'demo' ? (
        <div className="lesson-stage__controls">
          <TransportControls player={player} compact showSpeed={false} />
        </div>
      ) : (
        <div className="lesson-stage__controls lesson-stage__controls--practice">
          <div className="practice-actions">
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={() => setShowHint((current) => !current)}
              aria-expanded={showHint}
              data-testid="hint-toggle"
            >
              <Icon name="spark" size={15} />
              {showHint ? 'Hide hint' : 'Show hint'}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={() => setManualState(zeroState())}
              disabled={manualValue === 0}
              data-testid="practice-reset"
            >
              <Icon name="restart" size={15} />
              Clear beads
            </button>
          </div>
          <span className="practice-readout">
            Target <strong>{formatNumber(lesson.practice.target)}</strong>
          </span>
        </div>
      )}

      <div
        className={`lesson-live ${mode === 'practice' && targetMet ? 'is-success' : ''}`}
        data-testid="lesson-live"
        aria-live="polite"
      >
        {mode === 'demo' ? (
          activeStep ? (
            <>
              <div className="lesson-live__top">
                <span className={`step-tag step-tag--${activeStep.category}`}>{activeStep.tag}</span>
                <strong>{activeStep.title}</strong>
              </div>
              <p>{activeStep.detail}</p>
            </>
          ) : timeline && timeline.steps.length > 0 ? (
            <>
              <div className="lesson-live__top">
                <span className="step-tag step-tag--complete">
                  <Icon name="check" size={13} /> Final
                </span>
                <strong>
                  {timeline.expression} = {formatNumber(timeline.finalValue)}
                </strong>
              </div>
              <p>Every bead has settled. Play the demo again, pick another example, or try it yourself.</p>
            </>
          ) : (
            <>
              <div className="lesson-live__top">
                <strong>Ready when you are</strong>
              </div>
              <p>Press Play to watch the soroban work through this example.</p>
            </>
          )
        ) : targetMet ? (
          <>
            <div className="lesson-live__top">
              <span className="step-tag step-tag--complete">
                <Icon name="check" size={13} /> Target reached
              </span>
              <strong>
                {formatNumber(lesson.practice.target)} is on the board.
              </strong>
            </div>
            <p>
              {completed
                ? 'Lesson complete. Continue to the next lesson whenever you are ready.'
                : 'Beautiful bead work. Keep exploring or move on to the next lesson.'}
            </p>
          </>
        ) : (
          <>
            <div className="lesson-live__top">
              <span className="step-tag step-tag--practice">Your turn</span>
              <strong>{lesson.practice.prompt}</strong>
            </div>
            <p>
              {showHint
                ? lesson.practice.hint
                : 'Move the beads on the board. Tap a bead, drag it, or focus a rod and use the arrow keys.'}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
