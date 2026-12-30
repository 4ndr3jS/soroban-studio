import { MAX_VALUE, formatNumber } from './soroban';
import {
  type Term,
  type Timeline,
  type TimelineFrame,
  sampleTimeline,
} from './timeline';

export type FlashOperationMode = 'add' | 'mixed';
export type FlashSorobanMode = 'challenge' | 'demo';

export interface FlashConfig {
  presetId: string;
  digits: number;
  count: number;
  visibleMs: number;
  gapMs: number;
  operations: FlashOperationMode;
  rounds: number;
  sorobanMode: FlashSorobanMode;
}

export interface FlashLimits {
  minDigits: number;
  maxDigits: number;
  minCount: number;
  maxCount: number;
  minVisibleMs: number;
  maxVisibleMs: number;
  visibleStepMs: number;
  minGapMs: number;
  maxGapMs: number;
  gapStepMs: number;
  minRounds: number;
  maxRounds: number;
}

export const FLASH_LIMITS: FlashLimits = {
  minDigits: 1,
  maxDigits: 10,
  minCount: 2,
  maxCount: 20,
  minVisibleMs: 200,
  maxVisibleMs: 2000,
  visibleStepMs: 50,
  minGapMs: 50,
  maxGapMs: 1000,
  gapStepMs: 50,
  minRounds: 1,
  maxRounds: 20,
};

export interface DifficultyBand {
  id: 'foundation' | 'intermediate' | 'advanced' | 'expert' | 'master';
  label: string;
  minDigits: number;
  maxDigits: number;
  blurb: string;
}

export const DIFFICULTY_BANDS: readonly DifficultyBand[] = [
  { id: 'foundation', label: 'Foundation', minDigits: 1, maxDigits: 2, blurb: '1–2 digit numbers' },
  { id: 'intermediate', label: 'Intermediate', minDigits: 3, maxDigits: 4, blurb: '3–4 digit numbers' },
  { id: 'advanced', label: 'Advanced', minDigits: 5, maxDigits: 6, blurb: '5–6 digit numbers' },
  { id: 'expert', label: 'Expert', minDigits: 7, maxDigits: 8, blurb: '7–8 digit numbers' },
  { id: 'master', label: 'Master', minDigits: 9, maxDigits: 10, blurb: '9–10 digit numbers' },
];

export function difficultyForDigits(digits: number): DifficultyBand {
  const band = DIFFICULTY_BANDS.find((item) => digits >= item.minDigits && digits <= item.maxDigits);
  return band ?? DIFFICULTY_BANDS[DIFFICULTY_BANDS.length - 1];
}

export function difficultyIndexForDigits(digits: number): number {
  const band = difficultyForDigits(digits);
  return DIFFICULTY_BANDS.findIndex((item) => item.id === band.id);
}

export interface FlashPreset {
  id: string;
  name: string;
  tagline: string;
  digits: number;
  count: number;
  visibleMs: number;
  gapMs: number;
  operations: FlashOperationMode;
  rounds: number;
}

export const FLASH_PRESETS: readonly FlashPreset[] = [
  {
    id: 'beginner',
    name: 'Beginner',
    tagline: 'One digit at a time, adding only, with room to think.',
    digits: 1,
    count: 5,
    visibleMs: 900,
    gapMs: 250,
    operations: 'add',
    rounds: 5,
  },
  {
    id: 'intermediate',
    name: 'Intermediate',
    tagline: 'Three-digit numbers with signs switching between + and −.',
    digits: 3,
    count: 8,
    visibleMs: 550,
    gapMs: 150,
    operations: 'mixed',
    rounds: 10,
  },
  {
    id: 'advanced',
    name: 'Advanced',
    tagline: 'Five-digit operands at under half a second each.',
    digits: 5,
    count: 8,
    visibleMs: 450,
    gapMs: 120,
    operations: 'mixed',
    rounds: 8,
  },
  {
    id: 'expert',
    name: 'Expert',
    tagline: 'Seven digits in 350 ms — pure mental image, no shortcuts.',
    digits: 7,
    count: 8,
    visibleMs: 350,
    gapMs: 100,
    operations: 'mixed',
    rounds: 6,
  },
];

export const DEFAULT_FLASH_CONFIG: FlashConfig = {
  presetId: 'beginner',
  digits: 1,
  count: 5,
  visibleMs: 900,
  gapMs: 250,
  operations: 'add',
  rounds: 5,
  sorobanMode: 'challenge',
};

export function matchingPresetId(config: Omit<FlashConfig, 'presetId' | 'sorobanMode'>): string | null {
  const preset = FLASH_PRESETS.find(
    (item) =>
      item.digits === config.digits &&
      item.count === config.count &&
      item.visibleMs === config.visibleMs &&
      item.gapMs === config.gapMs &&
      item.operations === config.operations &&
      item.rounds === config.rounds,
  );
  return preset ? preset.id : null;
}

export function clampFlashConfig(config: FlashConfig): FlashConfig {
  const digits = clampInt(config.digits, FLASH_LIMITS.minDigits, FLASH_LIMITS.maxDigits);
  const count = clampInt(config.count, FLASH_LIMITS.minCount, FLASH_LIMITS.maxCount);
  const visibleMs = clampInt(config.visibleMs, FLASH_LIMITS.minVisibleMs, FLASH_LIMITS.maxVisibleMs);
  const gapMs = clampInt(config.gapMs, FLASH_LIMITS.minGapMs, FLASH_LIMITS.maxGapMs);
  const rounds = clampInt(config.rounds, FLASH_LIMITS.minRounds, FLASH_LIMITS.maxRounds);
  const operations: FlashOperationMode = config.operations === 'mixed' ? 'mixed' : 'add';
  const sorobanMode: FlashSorobanMode = config.sorobanMode === 'demo' ? 'demo' : 'challenge';
  const matched = matchingPresetId({ digits, count, visibleMs, gapMs, operations, rounds });
  return {
    presetId: matched ?? 'custom',
    digits,
    count,
    visibleMs,
    gapMs,
    operations,
    rounds,
    sorobanMode,
  };
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function validateFlashConfig(config: FlashConfig): string | null {
  if (!Number.isInteger(config.digits) || config.digits < FLASH_LIMITS.minDigits || config.digits > FLASH_LIMITS.maxDigits) {
    return `Digits must be between ${FLASH_LIMITS.minDigits} and ${FLASH_LIMITS.maxDigits}.`;
  }
  if (!Number.isInteger(config.count) || config.count < FLASH_LIMITS.minCount || config.count > FLASH_LIMITS.maxCount) {
    return `Numbers per round must be between ${FLASH_LIMITS.minCount} and ${FLASH_LIMITS.maxCount}.`;
  }
  if (config.visibleMs < FLASH_LIMITS.minVisibleMs || config.visibleMs > FLASH_LIMITS.maxVisibleMs) {
    return `Visible time must be between ${FLASH_LIMITS.minVisibleMs} and ${FLASH_LIMITS.maxVisibleMs} ms.`;
  }
  if (config.gapMs < FLASH_LIMITS.minGapMs || config.gapMs > FLASH_LIMITS.maxGapMs) {
    return `Gap must be between ${FLASH_LIMITS.minGapMs} and ${FLASH_LIMITS.maxGapMs} ms.`;
  }
  if (!Number.isInteger(config.rounds) || config.rounds < FLASH_LIMITS.minRounds || config.rounds > FLASH_LIMITS.maxRounds) {
    return `Rounds must be between ${FLASH_LIMITS.minRounds} and ${FLASH_LIMITS.maxRounds}.`;
  }
  return null;
}

export function numberRangeForDigits(digits: number): { min: number; max: number } {
  const min = digits <= 1 ? 1 : 10 ** (digits - 1);
  const max = 10 ** digits - 1;
  return { min, max };
}

export function formatVisibleTime(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(ms % 1000 === 0 ? 0 : 2).replace(/0+$/, '').replace(/\.$/, '')} s`;
  return `${ms} ms`;
}

export function summarizeConfig(config: FlashConfig): string {
  const opLabel = config.operations === 'add' ? 'Addition only' : 'Mixed + / −';
  return `${config.digits} ${config.digits === 1 ? 'digit' : 'digits'} · ${config.count} numbers · ${formatVisibleTime(config.visibleMs)} each · ${opLabel} · ${config.rounds} ${config.rounds === 1 ? 'round' : 'rounds'}`;
}

/* ------------------------------------------------------------------ */
/* Random helpers                                                     */
/* ------------------------------------------------------------------ */

export type Rng = () => number;

export function createSeededRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInt(min: number, max: number, rng: Rng): number {
  if (max <= min) return min;
  const value = min + Math.floor(rng() * (max - min + 1));
  return Math.min(max, Math.max(min, value));
}

/* ------------------------------------------------------------------ */
/* Sequence generation                                                */
/* ------------------------------------------------------------------ */

export interface FlashRound {
  terms: Term[];
  total: number;
}

interface DraftTerm {
  sign: 1 | -1;
  value: number;
  before: number;
  after: number;
}

/**
 * Generate one valid mental-arithmetic sequence.
 * Every running total stays ≥ 1 (never negative), so the whole sequence is
 * representable on the 13-rod soroban and ends on a positive integer.
 */
export function generateFlashRound(config: FlashConfig, rng: Rng = Math.random): FlashRound {
  const error = validateFlashConfig(config);
  if (error) throw new RangeError(error);
  const { min, max } = numberRangeForDigits(config.digits);
  const drafts: DraftTerm[] = [];
  let total = 0;

  for (let index = 0; index < config.count; index += 1) {
    let sign: 1 | -1 = 1;
    let value: number;

    if (index > 0 && config.operations === 'mixed' && total - 1 >= min && rng() < 0.5) {
      const largest = Math.min(max, total - 1);
      value = randomInt(min, largest, rng);
      sign = -1;
    } else {
      value = randomInt(min, max, rng);
    }

    const after = sign === 1 ? total + value : total - value;
    if (after < 1 || after > MAX_VALUE) {
      // Defensive fallback: should be unreachable under limits.
      sign = 1;
      const clamped = Math.min(max, MAX_VALUE - total);
      value = Math.max(1, Math.min(clamped, value));
    }
    const safeAfter = sign === 1 ? total + value : total - value;
    drafts.push({ sign, value, before: total, after: safeAfter });
    total = safeAfter;
  }

  // Make sure "mixed" really contains a subtraction whenever one is possible.
  if (config.operations === 'mixed' && !drafts.some((term) => term.sign === -1)) {
    for (let index = drafts.length - 1; index >= 1; index -= 1) {
      const draft = drafts[index];
      if (draft.before - draft.value >= 1) {
        draft.sign = -1;
        // The original future prefix totals all rise by 2 * value; positivity at
        // this index guarantees positivity for every later term as well.
        let running = 0;
        for (const item of drafts) {
          running += item.sign === 1 ? item.value : -item.value;
          item.after = running;
        }
        total = running;
        break;
      }
    }
  }

  if (total < 1 || total > MAX_VALUE) {
    throw new Error('Flash sequence produced an invalid total');
  }

  return {
    terms: drafts.map(({ sign, value }) => ({ sign, value })),
    total,
  };
}

export function evaluateFlashTerms(terms: readonly Term[]): number {
  return terms.reduce((sum, term) => sum + (term.sign === 1 ? term.value : -term.value), 0);
}

/* ------------------------------------------------------------------ */
/* Synchronised demonstration schedule                                */
/* ------------------------------------------------------------------ */

export interface DemoBeat {
  index: number;
  term: Term;
  /** Real milliseconds from demo start when the term appears. */
  showStart: number;
  /** Real milliseconds when the term disappears. */
  showEnd: number;
  /** Real time by which the soroban has finished this term's bead moves. */
  animEnd: number;
  /** Real time when the gap after this term ends (equal to showEnd on the last beat). */
  gapEnd: number;
  /** Real time when the next term appears (equal to gapEnd). */
  nextStart: number;
  /** Timeline clock range covered while this term is on screen. */
  clockStart: number;
  clockEnd: number;
}

export interface DemoSchedule {
  beats: DemoBeat[];
  totalMs: number;
  rate: number;
  timeline: Timeline;
}

/**
 * Build a real-time schedule for "watch the soroban solve it".
 * Each operand stays visible until both its flash duration has elapsed and
 * its bead choreography has finished, so number and beads stay synchronized.
 */
export function buildDemoSchedule(
  timeline: Timeline,
  visibleMs: number,
  gapMs: number,
  rate = 1,
): DemoSchedule {
  if (rate <= 0) throw new RangeError('rate must be positive');
  const nonZeroTerms = timeline.terms.filter((term) => term.value !== 0);
  if (nonZeroTerms.length !== timeline.operations.length) {
    throw new Error('Every non-zero term must map to one operation');
  }
  const beats: DemoBeat[] = [];
  let cursor = 0;
  for (let index = 0; index < timeline.operations.length; index += 1) {
    const operation = timeline.operations[index];
    const animDuration = (operation.endMs - operation.startMs) / rate;
    const visibleSpan = Math.max(visibleMs, animDuration);
    const showStart = cursor;
    const showEnd = showStart + visibleSpan;
    const animEnd = showStart + animDuration;
    const isLast = index === timeline.operations.length - 1;
    const gapEnd = isLast ? showEnd : showEnd + gapMs;
    beats.push({
      index,
      term: nonZeroTerms[index],
      showStart,
      showEnd,
      animEnd,
      gapEnd,
      nextStart: gapEnd,
      clockStart: operation.startMs,
      clockEnd: operation.endMs,
    });
    cursor = gapEnd;
  }
  return {
    beats,
    totalMs: cursor,
    rate,
    timeline,
  };
}

export interface DemoFrame {
  finished: boolean;
  beatIndex: number;
  termVisible: boolean;
  inGap: boolean;
  clock: number;
  time: number;
  timelineFrame: TimelineFrame;
}

/** Sample the demo schedule at a real-time offset in milliseconds. */
export function sampleDemoSchedule(schedule: DemoSchedule, elapsedMs: number): DemoFrame {
  const { timeline } = schedule;
  const time = Math.min(schedule.totalMs, Math.max(0, elapsedMs));
  for (const beat of schedule.beats) {
    const isLast = beat.index === schedule.beats.length - 1;
    const endsAt = isLast ? beat.showEnd : beat.gapEnd;
    if (time < endsAt) {
      const termVisible = time < beat.showEnd;
      const rawClock = beat.clockStart + (time - beat.showStart) * schedule.rate;
      const clock = Math.min(beat.clockEnd, Math.max(beat.clockStart, rawClock));
      return {
        finished: false,
        beatIndex: beat.index,
        termVisible,
        inGap: !termVisible,
        clock,
        time,
        timelineFrame: sampleTimeline(timeline, clock),
      };
    }
  }
  return {
    finished: true,
    beatIndex: -1,
    termVisible: false,
    inGap: false,
    clock: timeline.totalMs,
    time,
    timelineFrame: sampleTimeline(timeline, timeline.totalMs),
  };
}

export function formatTermForDisplay(term: Term, mixed: boolean, grouping = true): string {
  const magnitude = grouping ? formatNumber(term.value) : String(term.value);
  if (!mixed && term.sign === 1) return magnitude;
  return `${term.sign === 1 ? '+' : '−'} ${magnitude}`;
}

export function formatTermCompact(term: Term): string {
  return `${term.sign === 1 ? '+' : '−'}${formatNumber(term.value)}`;
}

/** Accessory for progress displays: how many of the terms have appeared. */
export function visibleTermCount(demo: DemoSchedule, elapsedMs: number): number {
  return demo.beats.filter((beat) => elapsedMs >= beat.showStart).length;
}
