import type { TimelinePlayer } from '../hooks/useTimelinePlayer';
import { SPEED_OPTIONS } from '../engine/storage';
import { Icon } from './Icon';

export interface TransportControlsProps {
  player: TimelinePlayer;
  compact?: boolean;
  showSpeed?: boolean;
  className?: string;
}

export function TransportControls({ player, compact = false, showSpeed = true, className }: TransportControlsProps) {
  const hasSteps = Boolean(player.timeline && player.timeline.steps.length > 0);
  const playLabel = player.isPlaying
    ? 'Pause'
    : player.isAtEnd
      ? 'Replay'
      : player.isAtStart
        ? 'Play'
        : 'Resume';

  return (
    <div
      className={`transport ${compact ? 'transport--compact' : ''} ${className ?? ''}`}
      data-testid="transport"
      data-state={player.transport}
    >
      <div className="transport__main">
        <button
          type="button"
          className="btn btn--primary transport__play"
          onClick={player.togglePlay}
          disabled={!hasSteps}
          aria-label={playLabel}
          data-testid="play-button"
        >
          <Icon name={player.isPlaying ? 'pause' : 'play'} size={18} />
          <span>{playLabel}</span>
        </button>
        <div className="transport__steps" role="group" aria-label="Step controls">
          <button
            type="button"
            className="icon-btn"
            onClick={player.stepBackward}
            disabled={!hasSteps || player.isAtStart}
            aria-label="Step backward"
            title="Step backward — rewind one bead move"
            data-testid="step-back"
          >
            <Icon name="step-back" size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={player.stepForward}
            disabled={!hasSteps || player.isAtEnd}
            aria-label="Step forward"
            title="Step forward — play one bead move"
            data-testid="step-forward"
          >
            <Icon name="step-forward" size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={player.restart}
            disabled={!hasSteps}
            aria-label="Restart"
            title="Restart from the first bead"
            data-testid="restart"
          >
            <Icon name="restart" size={18} />
          </button>
        </div>
      </div>

      {showSpeed && (
        <div className="transport__extras">
          <div className="speed-group" role="group" aria-label="Playback speed">
            <span className="speed-group__label">Speed</span>
            <div className="segmented segmented--small">
              {SPEED_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`segmented__option ${player.speed === option ? 'is-active' : ''}`}
                  aria-pressed={player.speed === option}
                  disabled={player.slowMo}
                  title={player.slowMo ? 'Turn off slow motion to change speed' : `Play at ${option}× speed`}
                  onClick={() => player.setSpeed(option)}
                >
                  {option}×
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            className={`slowmo-toggle ${player.slowMo ? 'is-active' : ''}`}
            aria-pressed={player.slowMo}
            onClick={() => player.setSlowMo(!player.slowMo)}
            title="Slow motion plays each bead move at 0.3× so you can follow every movement"
            data-testid="slowmo-toggle"
          >
            <Icon name="turtle" size={17} />
            <span>Slow-mo</span>
            <span className="slowmo-toggle__rate">{player.slowMo ? '0.3×' : '0.3×'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
