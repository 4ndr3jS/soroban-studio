import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { formatNumber } from '../engine/soroban';
import { computeStats, type Attempt, type DailyStat } from '../engine/stats';
import { DIFFICULTY_BANDS } from '../engine/flash';

interface ProgressPageProps {
  attempts: readonly Attempt[];
  onStartTraining: () => void;
}

const RANGE_OPTIONS = [7, 14, 30] as const;
type RangeDays = (typeof RANGE_OPTIONS)[number];

function formatAnswerTime(ms: number): string {
  if (ms <= 0) return '—';
  if (ms >= 60_000) {
    const totalSeconds = Math.round(ms / 1000);
    return `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s`;
  }
  return `${(ms / 1000).toFixed(1)} s`;
}

function formatPercent(ratio: number | null): string {
  if (ratio === null) return '—';
  return `${Math.round(ratio * 100)}%`;
}

function formatDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(timestamp);
}

function formatDuration(ms: number): string {
  if (ms >= 60_000) {
    const totalSeconds = Math.round(ms / 1000);
    return `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s`;
  }
  return `${(ms / 1000).toFixed(0)}s`;
}

function accuracyLinePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const [p] = points;
    return `M ${p.x} ${p.y}`;
  }
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    const midX = (previous.x + current.x) / 2;
    path += ` C ${midX} ${previous.y}, ${midX} ${current.y}, ${current.x} ${current.y}`;
  }
  return path;
}

interface ProgressChartProps {
  daily: DailyStat[];
  rangeDays: RangeDays;
  onRangeChange: (days: RangeDays) => void;
  hasAttempts: boolean;
  onStartTraining: () => void;
}

function ProgressChart({ daily, rangeDays, onRangeChange, hasAttempts, onStartTraining }: ProgressChartProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const scroller = scrollRef.current;
    if (scroller && scroller.scrollWidth > scroller.clientWidth) {
      // On narrow screens the chart scrolls sideways; keep the most recent days in view.
      scroller.scrollLeft = scroller.scrollWidth;
    }
  }, [daily, rangeDays]);

  const width = 820;
  const height = 300;
  const margin = { top: 26, right: 46, bottom: 40, left: 44 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const baseline = margin.top + plotHeight;
  const maxAttemptsRaw = Math.max(1, ...daily.map((day) => day.attempts));
  // Round the volume axis up to a friendly tick value.
  const maxAttempts =
    maxAttemptsRaw <= 4 ? maxAttemptsRaw : Math.ceil(maxAttemptsRaw / 2) * 2;
  const slot = plotWidth / daily.length;
  const barWidth = Math.max(5, Math.min(28, slot * 0.46));
  const labelStep = rangeDays <= 7 ? 1 : rangeDays <= 14 ? 2 : 5;

  const points = daily
    .map((day, index) => {
      if (day.accuracy === null) return null;
      return {
        x: margin.left + (index + 0.5) * slot,
        y: margin.top + (1 - day.accuracy) * plotHeight,
        day,
      };
    })
    .filter((point): point is { x: number; y: number; day: DailyStat } => point !== null);

  const hasSeriesData = daily.some((day) => day.attempts > 0);
  const rangeTotal = daily.reduce((sum, day) => sum + day.attempts, 0);
  const rangeCorrect = daily.reduce((sum, day) => sum + day.correct, 0);

  const volumeTicks = [0, 0.5, 1].map((fraction) => ({
    value: Math.round(maxAttempts * fraction * 10) / 10,
    y: margin.top + (1 - fraction) * plotHeight,
  }));

  return (
    <section className="panel chart-panel" aria-label="Progress over time">
      <div className="chart-panel__head">
        <div>
          <span className="eyebrow eyebrow--plain">Progress over time</span>
          <h2>Daily rhythm</h2>
        </div>
        <div className="segmented segmented--small" role="group" aria-label="Chart range">
          {RANGE_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              className={`segmented__option ${rangeDays === option ? 'is-active' : ''}`}
              aria-pressed={rangeDays === option}
              onClick={() => onRangeChange(option)}
              data-testid={`range-${option}`}
            >
              {option} days
            </button>
          ))}
        </div>
      </div>
      <div className="chart-panel__body">
        {hasSeriesData ? (
          <div className="chart-wrap">
            <div className="chart-scroll" ref={scrollRef}>
            <svg
              className="progress-chart"
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={`Daily attempts and accuracy over the last ${rangeDays} days. ${rangeTotal} attempts, ${rangeCorrect} correct.`}
            >
              <defs>
                <linearGradient id="progress-bar-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--gold)" stopOpacity="0.95" />
                  <stop offset="1" stopColor="var(--accent)" stopOpacity="0.78" />
                </linearGradient>
              </defs>

              {volumeTicks.map((tick) => (
                <g key={`tick-${tick.y}`}>
                  <line
                    x1={margin.left}
                    x2={margin.left + plotWidth}
                    y1={tick.y}
                    y2={tick.y}
                    className="chart-grid"
                  />
                  <text x={margin.left - 10} y={tick.y + 4} textAnchor="end" className="chart-axis-label">
                    {tick.value}
                  </text>
                </g>
              ))}
              {[0, 0.5, 1].map((fraction) => (
                <text
                  key={`acc-tick-${fraction}`}
                  x={margin.left + plotWidth + 10}
                  y={margin.top + (1 - fraction) * plotHeight + 4}
                  textAnchor="start"
                  className="chart-axis-label"
                >
                  {fraction * 100}%
                </text>
              ))}

              {daily.map((day, index) => {
                const centerX = margin.left + (index + 0.5) * slot;
                const barHeight = day.attempts > 0 ? (day.attempts / maxAttempts) * plotHeight : 0;
                const showLabel = index % labelStep === 0 || index === daily.length - 1;
                const isLast = index === daily.length - 1;
                return (
                  <g key={day.date}>
                    {day.attempts > 0 && (
                      <g>
                        <title>
                          {day.label}: {day.attempts} {day.attempts === 1 ? 'problem' : 'problems'},{' '}
                          {day.accuracy !== null ? `${Math.round(day.accuracy * 100)}% correct` : ''}
                        </title>
                        <rect
                          x={centerX - barWidth / 2}
                          y={baseline - barHeight}
                          width={barWidth}
                          height={Math.max(barHeight, 2)}
                          rx={Math.min(6, barWidth / 2.4)}
                          fill="url(#progress-bar-grad)"
                          className="chart-bar"
                        />
                      </g>
                    )}
                    {showLabel && (
                      <text
                        x={centerX}
                        y={height - 14}
                        textAnchor={isLast && rangeDays > 7 ? 'end' : index === 0 && rangeDays > 7 ? 'start' : 'middle'}
                        className={`chart-axis-label chart-axis-label--x ${isLast ? 'is-today' : ''}`}
                      >
                        {isLast ? 'Today' : day.label}
                      </text>
                    )}
                  </g>
                );
              })}

              {points.length > 1 && (
                <path d={accuracyLinePath(points)} className="chart-line" fill="none" />
              )}
              {points.map((point) => (
                <g key={`point-${point.day.date}`}>
                  <title>
                    {point.day.label}: {Math.round((point.day.accuracy ?? 0) * 100)}% accuracy
                  </title>
                  <circle cx={point.x} cy={point.y} r="8" className="chart-dot-halo" />
                  <circle cx={point.x} cy={point.y} r="4.2" className="chart-dot" />
                </g>
              ))}
            </svg>
            </div>
            <div className="chart-legend">
              <span className="chart-legend__item">
                <span className="chart-legend__swatch chart-legend__swatch--bar" />
                Problems answered
              </span>
              <span className="chart-legend__item">
                <span className="chart-legend__swatch chart-legend__swatch--line" />
                Daily accuracy
              </span>
              <span className="chart-legend__note">
                {rangeTotal} {rangeTotal === 1 ? 'problem' : 'problems'} in the last {rangeDays} days ·{' '}
                {rangeTotal > 0 ? Math.round((rangeCorrect / rangeTotal) * 100) : 0}% correct
              </span>
            </div>
          </div>
        ) : (
          <div className="chart-empty">
            <div className="chart-empty__art" aria-hidden="true">
              <span style={{ height: '22%' }} />
              <span style={{ height: '44%' }} />
              <span style={{ height: '30%' }} />
              <span style={{ height: '68%' }} />
              <span style={{ height: '52%' }} />
              <span style={{ height: '84%' }} />
            </div>
            <h3>{hasAttempts ? `No rounds in the last ${rangeDays} days` : 'Your rhythm starts with one round'}</h3>
            <p>
              {hasAttempts
                ? 'Choose a wider range above, or jump back in to add a fresh result today.'
                : 'Finish a Flash Anzan round and its accuracy, speed, and difficulty will appear here.'}
            </p>
            <button type="button" className="btn btn--primary btn--small" onClick={onStartTraining}>
              <Icon name="bolt" size={16} />
              {hasAttempts ? 'Train today' : 'Start Flash Anzan'}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export function ProgressPage({ attempts, onStartTraining }: ProgressPageProps) {
  const [rangeDays, setRangeDays] = useState<RangeDays>(14);
  const { summary, daily } = useMemo(
    () => computeStats(attempts, { seriesDays: rangeDays, now: Date.now() }),
    [attempts, rangeDays],
  );

  const accuracyPercent = attempts.length > 0 ? Math.round(summary.accuracy * 100) : 0;
  const highest = summary.highestReached;
  const hasAttempts = attempts.length > 0;
  const recentAttempts = [...attempts].sort((a, b) => b.timestamp - a.timestamp).slice(0, 8);
  const bestBandIndex = highest ? DIFFICULTY_BANDS.findIndex((band) => band.id === highest.band.id) : -1;

  return (
    <div className="page progress-page">
      <header className="page-head page-head--progress">
        <div className="page-head__copy">
          <span className="eyebrow">
            <span className="eyebrow__line" />
            Practice · statistics
          </span>
          <h1>Your progress</h1>
          <p>
            Every answered flash leaves a trace. Watch accuracy climb, times drop, and the digit
            count grow — all stored privately in this browser.
          </p>
        </div>
        <button type="button" className="btn btn--primary btn--large" onClick={onStartTraining} data-testid="progress-train">
          <Icon name="bolt" size={18} />
          {hasAttempts ? 'New Flash Anzan session' : 'Start training'}
        </button>
      </header>

      <section className="metric-grid" aria-label="Training totals">
        <article className="metric-card panel">
          <div className="metric-card__top">
            <span className="eyebrow eyebrow--plain">Total problems</span>
            <span className="metric-card__icon">
              <Icon name="layers" size={18} />
            </span>
          </div>
          <strong className="metric-card__value" data-testid="stat-total">
            {formatNumber(summary.totalAttempts)}
          </strong>
          <span className="metric-card__note">
            {hasAttempts
              ? `${summary.correctAttempts} answered correctly`
              : 'Complete a round to begin'}
          </span>
        </article>

        <article className="metric-card panel">
          <div className="metric-card__top">
            <span className="eyebrow eyebrow--plain">Accuracy</span>
            <span className="metric-card__icon metric-card__icon--green">
              <Icon name="target" size={18} />
            </span>
          </div>
          <strong className="metric-card__value" data-testid="stat-accuracy">
            {hasAttempts ? `${accuracyPercent}%` : '—'}
          </strong>
          <div className="metric-meter" aria-hidden="true">
            <span style={{ width: `${accuracyPercent}%` }} />
          </div>
          <span className="metric-card__note">
            {hasAttempts ? `${summary.correctAttempts} of ${summary.totalAttempts} correct` : 'No answers yet'}
          </span>
        </article>

        <article className="metric-card panel">
          <div className="metric-card__top">
            <span className="eyebrow eyebrow--plain">Average time</span>
            <span className="metric-card__icon metric-card__icon--gold">
              <Icon name="clock" size={18} />
            </span>
          </div>
          <strong className="metric-card__value" data-testid="stat-avg-time">
            {hasAttempts ? formatAnswerTime(summary.avgTimeMs) : '—'}
          </strong>
          <span className="metric-card__note">
            {hasAttempts ? 'From prompt to submitted total' : 'Time starts when the last number ends'}
          </span>
        </article>

        <article className="metric-card panel">
          <div className="metric-card__top">
            <span className="eyebrow eyebrow--plain">Current streak</span>
            <span className={`metric-card__icon ${summary.currentStreak > 0 ? 'metric-card__icon--accent' : ''}`}>
              <Icon name="flame" size={18} />
            </span>
          </div>
          <strong className="metric-card__value" data-testid="stat-streak">
            {summary.currentStreak}
            {summary.currentStreak > 0 && <span className="metric-card__unit"> in a row</span>}
          </strong>
          <span className="metric-card__note">
            {hasAttempts ? `Best run: ${summary.bestStreak} correct` : 'A streak begins with a first correct answer'}
          </span>
        </article>

        <article className="metric-card metric-card--difficulty panel">
          <div className="metric-card__top">
            <span className="eyebrow eyebrow--plain">Highest difficulty</span>
            <span className="metric-card__icon metric-card__icon--gold">
              <Icon name="trophy" size={18} />
            </span>
          </div>
          <strong className="metric-card__value metric-card__value--band" data-testid="stat-highest">
            {highest ? highest.band.label : '—'}
          </strong>
          <div className="metric-pips" aria-hidden="true">
            {DIFFICULTY_BANDS.map((band, index) => (
              <span key={band.id} className={index <= bestBandIndex ? 'is-on' : ''} />
            ))}
          </div>
          <span className="metric-card__note">
            {highest
              ? `${highest.digits} ${highest.digits === 1 ? 'digit' : 'digits'} solved correctly`
              : 'Answer a round correctly to set your level'}
          </span>
        </article>
      </section>

      <div className="progress-grid">
        <div className="chart-panel-wrap">
          <ProgressChart
            daily={daily}
            rangeDays={rangeDays}
            onRangeChange={setRangeDays}
            hasAttempts={hasAttempts}
            onStartTraining={onStartTraining}
          />
        </div>

        <section className="panel difficulty-panel" aria-label="Performance by difficulty">
          <div className="difficulty-panel__head">
            <span className="eyebrow eyebrow--plain">Performance by difficulty</span>
            <h2>Five bands, one path</h2>
            <p>Accuracy in each digit range. Higher bands appear as you push the number of digits.</p>
          </div>
          <div className="difficulty-list">
            {summary.byDifficulty.map((row, index) => (
              <div
                className={`difficulty-row difficulty-row--${row.band.id}`}
                key={row.band.id}
                data-testid={`difficulty-${row.band.id}`}
              >
                <div className="difficulty-row__top">
                  <div className="difficulty-row__name">
                    <span className="difficulty-row__index">{String(index + 1).padStart(2, '0')}</span>
                    <div>
                      <strong>{row.band.label}</strong>
                      <span>{row.band.blurb}</span>
                    </div>
                  </div>
                  <div className="difficulty-row__score">
                    <strong>{formatPercent(row.accuracy)}</strong>
                    <span>
                      {row.attempts === 0
                        ? 'no attempts'
                        : `${row.correct}/${row.attempts} · avg ${formatAnswerTime(row.avgTimeMs ?? 0)}`}
                    </span>
                  </div>
                </div>
                <div className="difficulty-row__bar" aria-hidden="true">
                  <span style={{ width: `${row.accuracy === null ? 0 : Math.round(row.accuracy * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="panel recent-panel" aria-label="Recent answers">
        <div className="recent-panel__head">
          <div>
            <span className="eyebrow eyebrow--plain">Recent answers</span>
            <h2>The last few flashes</h2>
          </div>
          <span className="recent-panel__note">
            {hasAttempts
              ? `${summary.totalAttempts} total · ${formatDuration(summary.totalTimeMs)} answering time`
              : 'Nothing recorded yet'}
          </span>
        </div>
        {hasAttempts ? (
          <div className="recent-table">
            <div className="recent-row recent-row--head" aria-hidden="true">
              <span>When</span>
              <span>Setup</span>
              <span>Mode</span>
              <span>Your answer</span>
              <span>Time</span>
              <span>Result</span>
            </div>
            {recentAttempts.map((attempt) => (
              <div className={`recent-row ${attempt.correct ? 'is-correct' : 'is-wrong'}`} key={attempt.id}>
                <span className="recent-row__when">{formatDateTime(attempt.timestamp)}</span>
                <span className="recent-row__setup">
                  {attempt.digits}D · {attempt.count} numbers · {attempt.operations === 'add' ? 'add' : 'mixed'}
                </span>
                <span className="recent-row__mode">
                  {attempt.sorobanMode === 'demo' ? 'Demo' : 'Challenge'}
                </span>
                <span className="recent-row__answer">
                  {formatNumber(attempt.answer)}
                  {!attempt.correct && <em>→ {formatNumber(attempt.expected)}</em>}
                </span>
                <span className="recent-row__time">{formatAnswerTime(attempt.responseMs)}</span>
                <span className={`recent-row__result ${attempt.correct ? 'is-ok' : 'is-bad'}`}>
                  <Icon name={attempt.correct ? 'check' : 'close'} size={14} />
                  {attempt.correct ? 'Correct' : 'Missed'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="recent-empty">
            No attempts saved yet. Finish a Flash Anzan round — in Challenge or Demo — and it will
            be recorded here automatically.
          </p>
        )}
        <p className="storage-note">
          <Icon name="layers" size={14} />
          Progress is stored only in this browser’s local storage. No account, no cloud, no external
          requests.
        </p>
      </section>
    </div>
  );
}
