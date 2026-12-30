import {
  DIFFICULTY_BANDS,
  type DifficultyBand,
  type FlashOperationMode,
  type FlashSorobanMode,
  difficultyForDigits,
} from './flash';

export interface Attempt {
  id: string;
  /** Unix epoch milliseconds when the answer was submitted. */
  timestamp: number;
  digits: number;
  count: number;
  operations: FlashOperationMode;
  visibleMs: number;
  gapMs: number;
  sorobanMode: FlashSorobanMode;
  correct: boolean;
  answer: number;
  expected: number;
  /** Time from the start of the answer prompt until submission. */
  responseMs: number;
}

export interface DifficultyStat {
  band: DifficultyBand;
  attempts: number;
  correct: number;
  /** null when there are no attempts in this band. */
  accuracy: number | null;
  /** null when there are no attempts in this band. */
  avgTimeMs: number | null;
}

export interface DailyStat {
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  /** Short axis label, e.g. "Dec 30". */
  label: string;
  attempts: number;
  correct: number;
  /** null when there are no attempts on this day. */
  accuracy: number | null;
  avgTimeMs: number | null;
}

export interface HighestReached {
  digits: number;
  band: DifficultyBand;
}

export interface StatsSummary {
  totalAttempts: number;
  correctAttempts: number;
  /** 0..1; 0 when no attempts exist. */
  accuracy: number;
  avgTimeMs: number;
  currentStreak: number;
  bestStreak: number;
  highestReached: HighestReached | null;
  byDifficulty: DifficultyStat[];
  totalTimeMs: number;
  firstAttemptAt: number | null;
  lastAttemptAt: number | null;
}

export function localDateKey(timestamp: number): string {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function shortDayLabel(timestamp: number): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(timestamp);
}

/** Sorted ascending by time without mutating the input array. */
export function sortAttempts(attempts: readonly Attempt[]): Attempt[] {
  return [...attempts].sort((a, b) => a.timestamp - b.timestamp);
}

export function computeStats(
  attempts: readonly Attempt[],
  options: { seriesDays?: number; now?: number } = {},
): { summary: StatsSummary; daily: DailyStat[] } {
  const seriesDays = Math.max(1, options.seriesDays ?? 14);
  const now = options.now ?? Date.now();
  const sorted = sortAttempts(attempts);

  const totalAttempts = sorted.length;
  const correctAttempts = sorted.filter((attempt) => attempt.correct).length;
  const totalTimeMs = sorted.reduce((sum, attempt) => sum + attempt.responseMs, 0);
  const accuracy = totalAttempts > 0 ? correctAttempts / totalAttempts : 0;
  const avgTimeMs = totalAttempts > 0 ? totalTimeMs / totalAttempts : 0;

  let currentStreak = 0;
  for (let index = sorted.length - 1; index >= 0; index -= 1) {
    if (!sorted[index].correct) break;
    currentStreak += 1;
  }

  let bestStreak = 0;
  let running = 0;
  for (const attempt of sorted) {
    if (attempt.correct) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 0;
    }
  }

  let highestDigits: number | null = null;
  for (const attempt of sorted) {
    if (attempt.correct && (highestDigits === null || attempt.digits > highestDigits)) {
      highestDigits = attempt.digits;
    }
  }
  const highestReached: HighestReached | null =
    highestDigits === null ? null : { digits: highestDigits, band: difficultyForDigits(highestDigits) };

  const byDifficulty: DifficultyStat[] = DIFFICULTY_BANDS.map((band) => {
    const bandAttempts = sorted.filter(
      (attempt) => attempt.digits >= band.minDigits && attempt.digits <= band.maxDigits,
    );
    const bandCorrect = bandAttempts.filter((attempt) => attempt.correct).length;
    const bandTime = bandAttempts.reduce((sum, attempt) => sum + attempt.responseMs, 0);
    return {
      band,
      attempts: bandAttempts.length,
      correct: bandCorrect,
      accuracy: bandAttempts.length > 0 ? bandCorrect / bandAttempts.length : null,
      avgTimeMs: bandAttempts.length > 0 ? bandTime / bandAttempts.length : null,
    };
  });

  const daily = buildDailySeries(sorted, seriesDays, now);

  return {
    summary: {
      totalAttempts,
      correctAttempts,
      accuracy,
      avgTimeMs,
      currentStreak,
      bestStreak,
      highestReached,
      byDifficulty,
      totalTimeMs,
      firstAttemptAt: sorted.length > 0 ? sorted[0].timestamp : null,
      lastAttemptAt: sorted.length > 0 ? sorted[sorted.length - 1].timestamp : null,
    },
    daily,
  };
}

/**
 * Fill the last `days` local calendar days (oldest → newest, today last).
 * Days without attempts have attempts: 0 and accuracy: null.
 */
export function buildDailySeries(
  attempts: readonly Attempt[],
  days: number,
  now: number = Date.now(),
): DailyStat[] {
  const buckets = new Map<string, Attempt[]>();
  for (const attempt of attempts) {
    const key = localDateKey(attempt.timestamp);
    const bucket = buckets.get(key);
    if (bucket) bucket.push(attempt);
    else buckets.set(key, [attempt]);
  }

  const series: DailyStat[] = [];
  const anchor = new Date(now);
  anchor.setHours(12, 0, 0, 0);
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date(anchor);
    day.setDate(anchor.getDate() - offset);
    const key = localDateKey(day.getTime());
    const bucket = buckets.get(key) ?? [];
    const correct = bucket.filter((attempt) => attempt.correct).length;
    const totalTime = bucket.reduce((sum, attempt) => sum + attempt.responseMs, 0);
    series.push({
      date: key,
      label: shortDayLabel(day.getTime()),
      attempts: bucket.length,
      correct,
      accuracy: bucket.length > 0 ? correct / bucket.length : null,
      avgTimeMs: bucket.length > 0 ? totalTime / bucket.length : null,
    });
  }
  return series;
}

/** Highest digit count with at least one correct answer (0 if none). */
export function highestSolvedDigits(attempts: readonly Attempt[]): number {
  let highest = 0;
  for (const attempt of attempts) {
    if (attempt.correct && attempt.digits > highest) highest = attempt.digits;
  }
  return highest;
}

export function makeAttemptId(timestamp: number, nonce: number): string {
  return `${timestamp.toString(36)}-${nonce.toString(36)}-${Math.floor(Math.random() * 0xffffff).toString(36)}`;
}
