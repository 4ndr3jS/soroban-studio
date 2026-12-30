import { formatNumber } from '../engine/soroban';
import type { Timeline } from '../engine/timeline';

interface OperationRailProps {
  timeline: Timeline;
  activeOperationIndex: number | null;
  completedSteps: number;
  atEnd: boolean;
  onJump: (operationIndex: number) => void;
}

export function OperationRail({
  timeline,
  activeOperationIndex,
  completedSteps,
  atEnd,
  onJump,
}: OperationRailProps) {
  if (timeline.operations.length === 0) {
    return (
      <div className="op-rail op-rail--empty">
        <span className="op-chip op-chip--result is-current">= {formatNumber(timeline.finalValue)}</span>
        <span className="op-rail__hint">Nothing to move yet — the board is already at zero.</span>
      </div>
    );
  }

  return (
    <div className="op-rail" aria-label="Calculation timeline" data-testid="operation-rail">
      <div className="op-rail__track">
        {timeline.operations.map((operation) => {
          const isActive = !atEnd && activeOperationIndex === operation.index;
          const isDone = atEnd || completedSteps > operation.lastStep;
          const stepCount = operation.lastStep - operation.firstStep + 1;
          return (
            <div className="op-rail__item" key={operation.index}>
              <button
                type="button"
                className={`op-chip ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
                onClick={() => onJump(operation.index)}
                aria-current={isActive ? 'step' : undefined}
                title={`${operation.label} · ${stepCount} bead ${stepCount === 1 ? 'move' : 'moves'} · click to jump here`}
                data-testid={`op-chip-${operation.index}`}
              >
                <span className="op-chip__marker" aria-hidden="true" />
                <span className="op-chip__label">{operation.label}</span>
              </button>
              {operation.index < timeline.operations.length - 1 && (
                <span className="op-rail__connector" aria-hidden="true" />
              )}
            </div>
          );
        })}
        <div className="op-rail__item op-rail__item--result">
          <span className="op-rail__connector op-rail__connector--result" aria-hidden="true" />
          <span
            className={`op-chip op-chip--result ${atEnd ? 'is-done is-current' : ''}`}
            data-testid="result-chip"
          >
            = {formatNumber(timeline.finalValue)}
          </span>
        </div>
      </div>
    </div>
  );
}
