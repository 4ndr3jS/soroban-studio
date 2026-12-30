import { describe, expect, it } from 'vitest';
import {
  buildDailySeries,
  computeStats,
  highestSolvedDigits,
  localDateKey,
  sortAttempts,
  type Attempt,
} from './stats';

let idCounter = 0;

function attempt(overrides: Partial<Attempt> = {}): Attempt {
  idCounter += 1;
  return {
    id: `attempt-${idCounter}`,
    timestamp: new Date(2026, 11, 30, 12, 0, 0).getTime(),
    digits: 2,
    count: 5,
    operations: 'add',
    visibleMs: 900,
    gapMs: 250,
    sorobanMode: 'challenge',
    correct: true,
    answer: 42,
    expected: 42,
    responseMs: 4800,
    ...overrides,
  };
}

describe('stats persistence model', () => {
  it('returns zeroed stats for an empty history', () => {
    const { summary, daily } = computeStats([], {
      seriesDays: 7,
      now: new Date(2026, 11, 30, 18, 0, 0).getTime(),
    });
    expect(summary.totalAttempts).toBe(0);
    expect(summary.correctAttempts).toBe(0);
    expect(summary.accuracy).toBe(0);
    expect(summary.avgTimeMs).toBe(0);
    expect(summary.currentStreak).toBe(0);
    expect(summary.bestStreak).toBe(0);
    expect(summary.highestReached).toBeNull();
    expect(summary.firstAttemptAt).toBeNull();
    expect(summary.byDifficulty).toHaveLength(5);
    expect(summary.byDifficulty.every((row) => row.attempts === 0 && row.accuracy === null)).toBe(true);
    expect(daily).toHaveLength(7);
    expect(daily.every((day) => day.attempts === 0 && day.accuracy === null)).toBe(true);
    expect(daily[6].date).toBe('2026-12-30');
  });

  it('computes totals, accuracy, average time, and streaks', () => {
    const attempts = [
      attempt({ correct: true, responseMs: 4000 }),
      attempt({ correct: true, responseMs: 6000 }),
      attempt({ correct: false, responseMs: 8000 }),
      attempt({ correct: true, responseMs: 3000 }),
      attempt({ correct: true, responseMs: 5000 }),
      attempt({ correct: true, responseMs: 7000 }),
    ];
    const { summary } = computeStats(attempts);
    expect(summary.totalAttempts).toBe(6);
    expect(summary.correctAttempts).toBe(5);
    expect(summary.accuracy).toBeCloseTo(5 / 6, 10);
    expect(summary.avgTimeMs).toBeCloseTo(5500, 6);
    expect(summary.totalTimeMs).toBe(33000);
    expect(summary.currentStreak).toBe(3);
    expect(summary.bestStreak).toBe(3);
  });

  it('resets the current streak after a wrong answer and finds the best streak', () => {
    const attempts = [
      attempt({ correct: true }),
      attempt({ correct: true }),
      attempt({ correct: true }),
      attempt({ correct: false }),
      attempt({ correct: true }),
    ];
    const { summary } = computeStats(attempts);
    expect(summary.currentStreak).toBe(1);
    expect(summary.bestStreak).toBe(3);
  });

  it('sorts by timestamp before computing streaks so out-of-order records are safe', () => {
    const base = new Date(2026, 11, 30, 10, 0, 0).getTime();
    const attempts = [
      attempt({ timestamp: base + 3000, correct: false }),
      attempt({ timestamp: base + 1000, correct: true }),
      attempt({ timestamp: base + 2000, correct: true }),
    ];
    const sorted = sortAttempts(attempts);
    expect(sorted.map((item) => item.timestamp)).toEqual([base + 1000, base + 2000, base + 3000]);
    expect(attempts[0].timestamp).toBe(base + 3000);
    const { summary } = computeStats(attempts);
    expect(summary.currentStreak).toBe(0);
    expect(summary.bestStreak).toBe(2);
  });

  it('reports the highest difficulty reached from correct answers only', () => {
    const attempts = [
      attempt({ digits: 1, correct: true }),
      attempt({ digits: 7, correct: false }),
      attempt({ digits: 4, correct: true }),
      attempt({ digits: 5, correct: false }),
    ];
    const { summary } = computeStats(attempts);
    expect(summary.highestReached?.digits).toBe(4);
    expect(summary.highestReached?.band.label).toBe('Intermediate');
    expect(highestSolvedDigits(attempts)).toBe(4);

    const noneCorrect = computeStats([attempt({ digits: 9, correct: false })]);
    expect(noneCorrect.summary.highestReached).toBeNull();
    expect(highestSolvedDigits([attempt({ digits: 9, correct: false })])).toBe(0);
  });

  it('groups performance by difficulty band', () => {
    const attempts = [
      attempt({ digits: 1, correct: true, responseMs: 2000 }),
      attempt({ digits: 2, correct: false, responseMs: 4000 }),
      attempt({ digits: 3, correct: true, responseMs: 5000 }),
      attempt({ digits: 4, correct: true, responseMs: 7000 }),
      attempt({ digits: 6, correct: false, responseMs: 9000 }),
      attempt({ digits: 10, correct: true, responseMs: 12000 }),
    ];
    const { summary } = computeStats(attempts);
    const rows = Object.fromEntries(summary.byDifficulty.map((row) => [row.band.id, row]));
    expect(rows.foundation).toMatchObject({ attempts: 2, correct: 1, accuracy: 0.5, avgTimeMs: 3000 });
    expect(rows.intermediate).toMatchObject({ attempts: 2, correct: 2, accuracy: 1, avgTimeMs: 6000 });
    expect(rows.advanced).toMatchObject({ attempts: 1, correct: 0, accuracy: 0, avgTimeMs: 9000 });
    expect(rows.expert).toMatchObject({ attempts: 0, correct: 0, accuracy: null, avgTimeMs: null });
    expect(rows.master).toMatchObject({ attempts: 1, correct: 1, accuracy: 1, avgTimeMs: 12000 });
    expect(summary.highestReached).toMatchObject({ digits: 10, band: { id: 'master' } });
  });

  it('builds a filled local-day series ending today', () => {
    const now = new Date(2026, 11, 30, 18, 0, 0).getTime();
    const day = (offset: number, hour = 10) => {
      const date = new Date(2026, 11, 30, hour, 0, 0);
      date.setDate(date.getDate() - offset);
      return date.getTime();
    };
    const attempts = [
      attempt({ timestamp: day(0, 9), correct: true, responseMs: 3000 }),
      attempt({ timestamp: day(0, 11), correct: false, responseMs: 5000 }),
      attempt({ timestamp: day(2), correct: true, responseMs: 4000 }),
      // Outside a 7-day window:
      attempt({ timestamp: day(20), correct: true, responseMs: 1000 }),
    ];
    const series = buildDailySeries(attempts, 7, now);
    expect(series).toHaveLength(7);
    expect(series.map((item) => item.date)).toEqual([
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
    ]);
    const today = series[6];
    expect(today.attempts).toBe(2);
    expect(today.correct).toBe(1);
    expect(today.accuracy).toBe(0.5);
    expect(today.avgTimeMs).toBe(4000);
    const twoDaysAgo = series[4];
    expect(twoDaysAgo.attempts).toBe(1);
    expect(twoDaysAgo.accuracy).toBe(1);
    expect(twoDaysAgo.avgTimeMs).toBe(4000);
    expect(series[5].attempts).toBe(0);
    expect(series[5].accuracy).toBeNull();
    expect(today.label).toMatch(/Dec/);
  });

  it('handles month boundaries in daily series generation', () => {
    const now = new Date(2027, 0, 2, 8, 0, 0).getTime();
    const series = buildDailySeries([], 5, now);
    expect(series.map((item) => item.date)).toEqual([
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('formats local date keys from actual local time', () => {
    const date = new Date(2026, 0, 5, 23, 59, 0);
    expect(localDateKey(date.getTime())).toBe('2026-01-05');
  });

  it('keeps demo and challenge attempts together in the totals', () => {
    const attempts = [
      attempt({ sorobanMode: 'demo', correct: true }),
      attempt({ sorobanMode: 'challenge', correct: false }),
      attempt({ sorobanMode: 'challenge', correct: true }),
    ];
    const { summary } = computeStats(attempts);
    expect(summary.totalAttempts).toBe(3);
    expect(summary.accuracy).toBeCloseTo(2 / 3, 10);
    expect(summary.currentStreak).toBe(1);
  });
});
