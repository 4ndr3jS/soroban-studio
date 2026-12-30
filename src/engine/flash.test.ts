import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FLASH_CONFIG,
  DIFFICULTY_BANDS,
  FLASH_LIMITS,
  FLASH_PRESETS,
  buildDemoSchedule,
  clampFlashConfig,
  createSeededRng,
  difficultyForDigits,
  difficultyIndexForDigits,
  evaluateFlashTerms,
  formatTermForDisplay,
  formatVisibleTime,
  generateFlashRound,
  matchingPresetId,
  numberRangeForDigits,
  sampleDemoSchedule,
  summarizeConfig,
  validateFlashConfig,
  visibleTermCount,
  type FlashConfig,
} from './flash';
import { buildTermsTimeline, sampleTimeline } from './timeline';
import { MAX_VALUE } from './soroban';

function config(overrides: Partial<FlashConfig> = {}): FlashConfig {
  return { ...DEFAULT_FLASH_CONFIG, ...overrides };
}

describe('flash configuration', () => {
  it('keeps the default configuration aligned with a preset', () => {
    expect(validateFlashConfig(DEFAULT_FLASH_CONFIG)).toBeNull();
    expect(DEFAULT_FLASH_CONFIG.presetId).toBe(
      matchingPresetId({
        digits: DEFAULT_FLASH_CONFIG.digits,
        count: DEFAULT_FLASH_CONFIG.count,
        visibleMs: DEFAULT_FLASH_CONFIG.visibleMs,
        gapMs: DEFAULT_FLASH_CONFIG.gapMs,
        operations: DEFAULT_FLASH_CONFIG.operations,
        rounds: DEFAULT_FLASH_CONFIG.rounds,
      }),
    );
    for (const preset of FLASH_PRESETS) {
      expect(validateFlashConfig({ ...preset, presetId: preset.id, sorobanMode: 'challenge' })).toBeNull();
    }
  });

  it('clamps out-of-range fields and marks altered presets as custom', () => {
    const clamped = clampFlashConfig({
      presetId: 'advanced',
      digits: 99,
      count: -3,
      visibleMs: 5,
      gapMs: 99999,
      operations: 'mixed',
      rounds: 100,
      sorobanMode: 'demo',
    });
    expect(clamped.digits).toBe(FLASH_LIMITS.maxDigits);
    expect(clamped.count).toBe(FLASH_LIMITS.minCount);
    expect(clamped.visibleMs).toBe(FLASH_LIMITS.minVisibleMs);
    expect(clamped.gapMs).toBe(FLASH_LIMITS.maxGapMs);
    expect(clamped.rounds).toBe(FLASH_LIMITS.maxRounds);
    expect(clamped.presetId).toBe('custom');
    expect(clamped.sorobanMode).toBe('demo');
    expect(validateFlashConfig(clamped)).toBeNull();

    // A preset tweaked by one setting becomes custom; restoring it re-matches.
    const custom = clampFlashConfig({ ...config(), digits: 2 });
    expect(custom.presetId).toBe('custom');
    const restored = clampFlashConfig({ ...custom, digits: DEFAULT_FLASH_CONFIG.digits });
    expect(restored.presetId).toBe('beginner');
  });

  it('validates configuration limits for every field', () => {
    expect(validateFlashConfig(config({ digits: 0 }))).toContain('Digits');
    expect(validateFlashConfig(config({ digits: 11 }))).toContain('Digits');
    expect(validateFlashConfig(config({ count: 1 }))).toContain('Numbers per round');
    expect(validateFlashConfig(config({ count: 21 }))).toContain('Numbers per round');
    expect(validateFlashConfig(config({ visibleMs: 100 }))).toContain('Visible time');
    expect(validateFlashConfig(config({ gapMs: 2000 }))).toContain('Gap');
    expect(validateFlashConfig(config({ rounds: 0 }))).toContain('Rounds');
  });

  it('maps digit counts to the five difficulty bands', () => {
    expect(DIFFICULTY_BANDS.map((band) => band.label)).toEqual([
      'Foundation',
      'Intermediate',
      'Advanced',
      'Expert',
      'Master',
    ]);
    expect(difficultyForDigits(1).id).toBe('foundation');
    expect(difficultyForDigits(2).id).toBe('foundation');
    expect(difficultyForDigits(3).id).toBe('intermediate');
    expect(difficultyForDigits(4).id).toBe('intermediate');
    expect(difficultyForDigits(5).id).toBe('advanced');
    expect(difficultyForDigits(6).id).toBe('advanced');
    expect(difficultyForDigits(7).id).toBe('expert');
    expect(difficultyForDigits(8).id).toBe('expert');
    expect(difficultyForDigits(9).id).toBe('master');
    expect(difficultyForDigits(10).id).toBe('master');
    expect(difficultyIndexForDigits(10)).toBe(4);
  });

  it('describes ranges and timing for the UI', () => {
    expect(numberRangeForDigits(1)).toEqual({ min: 1, max: 9 });
    expect(numberRangeForDigits(2)).toEqual({ min: 10, max: 99 });
    expect(numberRangeForDigits(10)).toEqual({ min: 1_000_000_000, max: 9_999_999_999 });
    expect(formatVisibleTime(900)).toBe('900 ms');
    expect(formatVisibleTime(1000)).toBe('1 s');
    expect(formatVisibleTime(1500)).toBe('1.5 s');
    expect(formatVisibleTime(350)).toBe('350 ms');
    expect(summarizeConfig(config({ digits: 3, count: 8, visibleMs: 550, gapMs: 150, operations: 'mixed', rounds: 10 }))).toBe(
      '3 digits · 8 numbers · 550 ms each · Mixed + / − · 10 rounds',
    );
  });
});

describe('flash sequence generation', () => {
  it('generates the configured count of full-width numbers in range', () => {
    const rng = createSeededRng(12345);
    for (let digits = 1; digits <= 10; digits += 1) {
      const { min, max } = numberRangeForDigits(digits);
      const round = generateFlashRound(
        config({ digits, count: 12, operations: digits % 2 === 0 ? 'mixed' : 'add' }),
        rng,
      );
      expect(round.terms).toHaveLength(12);
      for (const term of round.terms) {
        expect(Number.isInteger(term.value)).toBe(true);
        expect(term.value).toBeGreaterThanOrEqual(min);
        expect(term.value).toBeLessThanOrEqual(max);
        if (digits === 1) expect(String(term.value)).toHaveLength(1);
        else expect(String(term.value)).toHaveLength(digits);
      }
    }
  });

  it('keeps addition-only sequences strictly additive and increasing', () => {
    const rng = createSeededRng(42);
    for (let trial = 0; trial < 100; trial += 1) {
      const round = generateFlashRound(config({ digits: 2, count: 10, operations: 'add' }), rng);
      expect(round.terms.every((term) => term.sign === 1)).toBe(true);
      let running = 0;
      for (const term of round.terms) {
        running += term.value;
        expect(running).toBeGreaterThan(0);
      }
      expect(round.total).toBe(running);
      expect(evaluateFlashTerms(round.terms)).toBe(round.total);
    }
  });

  it('never lets a mixed running total reach zero or become negative', () => {
    const rng = createSeededRng(7);
    let mixedRounds = 0;
    let roundsWithSubtraction = 0;
    for (let trial = 0; trial < 400; trial += 1) {
      const digits = 1 + (trial % 5);
      const round = generateFlashRound(
        config({ digits, count: 4 + (trial % 7), operations: 'mixed' }),
        rng,
      );
      mixedRounds += 1;
      let running = 0;
      let hasSubtraction = false;
      for (const term of round.terms) {
        expect(term.value).toBeGreaterThan(0);
        if (term.sign === -1) hasSubtraction = true;
        running += term.sign === 1 ? term.value : -term.value;
        expect(running).toBeGreaterThanOrEqual(1);
        expect(running).toBeLessThanOrEqual(MAX_VALUE);
      }
      if (hasSubtraction) roundsWithSubtraction += 1;
      expect(running).toBe(round.total);
      expect(evaluateFlashTerms(round.terms)).toBe(round.total);
    }
    expect(mixedRounds).toBe(400);
    // With 4+ numbers at these ranges, mixed sessions should almost always subtract.
    expect(roundsWithSubtraction).toBeGreaterThan(380);
  });

  it('forces at least one subtraction in a mixed round when one is mathematically possible', () => {
    // A sequence of rng values that would otherwise choose addition every time.
    for (let seed = 1; seed < 60; seed += 1) {
      const round = generateFlashRound(
        config({ digits: 2, count: 6, operations: 'mixed' }),
        createSeededRng(seed),
      );
      expect(round.terms.some((term) => term.sign === -1)).toBe(true);
      expect(round.total).toBeGreaterThan(0);
    }
  });

  it('is deterministic for a fixed seed', () => {
    const cfg = config({ digits: 4, count: 9, operations: 'mixed', visibleMs: 420, gapMs: 110 });
    const a = generateFlashRound(cfg, createSeededRng(999));
    const b = generateFlashRound(cfg, createSeededRng(999));
    expect(a).toEqual(b);
    const c = generateFlashRound(cfg, createSeededRng(1000));
    expect(c).not.toEqual(a);
  });

  it('keeps extreme configured sequences inside the 13-rod soroban', () => {
    const rng = createSeededRng(2026);
    for (const operations of ['add', 'mixed'] as const) {
      const round = generateFlashRound(
        config({ digits: 10, count: 20, operations }),
        rng,
      );
      expect(round.terms).toHaveLength(20);
      expect(round.total).toBeGreaterThan(0);
      expect(round.total).toBeLessThanOrEqual(MAX_VALUE);
      const timeline = buildTermsTimeline(round.terms);
      expect(timeline.finalValue).toBe(round.total);
    }
  });

  it('rejects invalid configurations', () => {
    expect(() => generateFlashRound(config({ digits: 11 }))).toThrow();
    expect(() => generateFlashRound(config({ count: 1 }))).toThrow();
  });

  it('formats signed terms clearly', () => {
    expect(formatTermForDisplay({ sign: 1, value: 43 }, false)).toBe('43');
    expect(formatTermForDisplay({ sign: 1, value: 4300 }, true)).toBe('+ 4,300');
    expect(formatTermForDisplay({ sign: -1, value: 15 }, true)).toBe('− 15');
  });
});

describe('synchronised demo schedule', () => {
  const terms = [
    { sign: 1 as const, value: 12 },
    { sign: -1 as const, value: 4 },
    { sign: 1 as const, value: 7 },
  ];

  it('aligns every beat with one timeline operation', () => {
    const timeline = buildTermsTimeline(terms);
    const schedule = buildDemoSchedule(timeline, 900, 250);
    expect(schedule.beats).toHaveLength(3);
    expect(schedule.timeline).toBe(timeline);
    schedule.beats.forEach((beat, index) => {
      const operation = timeline.operations[index];
      expect(beat.index).toBe(index);
      expect(beat.term).toEqual(terms[index]);
      expect(beat.clockStart).toBe(operation.startMs);
      expect(beat.clockEnd).toBe(operation.endMs);
      expect(beat.showEnd - beat.showStart).toBeGreaterThanOrEqual(900);
      expect(beat.showEnd - beat.showStart).toBeGreaterThanOrEqual(operation.endMs - operation.startMs);
      if (index < schedule.beats.length - 1) {
        expect(beat.gapEnd).toBe(beat.showEnd + 250);
        expect(beat.nextStart).toBe(beat.gapEnd);
        expect(schedule.beats[index + 1].showStart).toBe(beat.gapEnd);
      } else {
        expect(beat.gapEnd).toBe(beat.showEnd);
        expect(schedule.totalMs).toBe(beat.showEnd);
      }
      expect(beat.animEnd - beat.showStart).toBeCloseTo(operation.endMs - operation.startMs, 6);
    });
  });

  it('extends a term’s visibility when its bead animation takes longer than the flash time', () => {
    const timeline = buildTermsTimeline(terms);
    const schedule = buildDemoSchedule(timeline, 200, 100);
    for (const beat of schedule.beats) {
      const anim = beat.clockEnd - beat.clockStart;
      expect(beat.showEnd - beat.showStart).toBe(Math.max(200, anim));
    }
  });

  it('samples visibility, gaps, and clocks across beat boundaries', () => {
    const timeline = buildTermsTimeline(terms);
    const schedule = buildDemoSchedule(timeline, 700, 200);
    const first = schedule.beats[0];
    const second = schedule.beats[1];

    const atStart = sampleDemoSchedule(schedule, 0);
    expect(atStart.finished).toBe(false);
    expect(atStart.beatIndex).toBe(0);
    expect(atStart.termVisible).toBe(true);
    expect(atStart.inGap).toBe(false);
    expect(atStart.clock).toBe(timeline.operations[0].startMs);
    expect(atStart.timelineFrame.displayValue).toBe(0);

    const mid = sampleDemoSchedule(schedule, (first.clockEnd - first.clockStart) / 2);
    expect(mid.beatIndex).toBe(0);
    expect(mid.clock).toBeCloseTo((first.clockEnd - first.clockStart) / 2, 6);
    expect(mid.time).toBeLessThan(first.showEnd);
    expect(mid.termVisible).toBe(true);

    const aboutToFinish = sampleDemoSchedule(schedule, first.animEnd - 0.01);
    expect(aboutToFinish.clock).toBeGreaterThan(first.clockEnd - 0.02);
    expect(aboutToFinish.clock).toBeLessThanOrEqual(first.clockEnd);
    expect(aboutToFinish.termVisible).toBe(true);
    // When the configured visible time is longer than the bead work, the number holds until it fades.
    const holdSchedule = buildDemoSchedule(timeline, 1100, 200);
    const holdBeat = holdSchedule.beats[0];
    const duringHold = sampleDemoSchedule(holdSchedule, holdBeat.showEnd - 1);
    expect(duringHold.clock).toBe(holdBeat.clockEnd);
    expect(duringHold.termVisible).toBe(true);
    expect(holdBeat.showEnd - holdBeat.showStart).toBe(1100);

    const inGap = sampleDemoSchedule(schedule, first.showEnd + 10);
    expect(inGap.finished).toBe(false);
    expect(inGap.beatIndex).toBe(0);
    expect(inGap.termVisible).toBe(false);
    expect(inGap.inGap).toBe(true);
    expect(inGap.clock).toBe(first.clockEnd);
    expect(inGap.timelineFrame.displayValue).toBe(timeline.operations[0].afterValue);

    const atSecondStart = sampleDemoSchedule(schedule, second.showStart);
    expect(atSecondStart.beatIndex).toBe(1);
    expect(atSecondStart.termVisible).toBe(true);
    expect(atSecondStart.inGap).toBe(false);
    expect(atSecondStart.clock).toBe(timeline.operations[1].startMs);
    expect(atSecondStart.timelineFrame.displayValue).toBe(timeline.operations[0].afterValue);

    const almostDone = sampleDemoSchedule(schedule, schedule.totalMs - 0.01);
    expect(almostDone.finished).toBe(false);
    expect(almostDone.beatIndex).toBe(2);
    expect(almostDone.clock).toBeGreaterThan(timeline.totalMs - 0.02);
    expect(almostDone.clock).toBeLessThanOrEqual(timeline.totalMs);

    const done = sampleDemoSchedule(schedule, schedule.totalMs);
    expect(done.finished).toBe(true);
    expect(done.beatIndex).toBe(-1);
    expect(done.termVisible).toBe(false);
    expect(done.clock).toBe(timeline.totalMs);
    expect(done.timelineFrame.displayValue).toBe(12 - 4 + 7);
    expect(done.timelineFrame.atEnd).toBe(true);
  });

  it('never moves the timeline clock backwards and finishes on the total', () => {
    const timeline = buildTermsTimeline(terms);
    const schedule = buildDemoSchedule(timeline, 300, 80);
    let previousClock = -1;
    let previousBeat = -1;
    const steps = 600;
    for (let index = 0; index <= steps; index += 1) {
      const time = (schedule.totalMs * index) / steps;
      const frame = sampleDemoSchedule(schedule, time);
      expect(frame.clock).toBeGreaterThanOrEqual(previousClock - 1e-9);
      if (!frame.finished) {
        expect(frame.beatIndex).toBeGreaterThanOrEqual(previousBeat);
        previousBeat = frame.beatIndex;
      }
      expect(frame.clock).toBeLessThanOrEqual(timeline.totalMs);
      previousClock = frame.clock;
    }
    const end = sampleDemoSchedule(schedule, schedule.totalMs + 5000);
    expect(end.finished).toBe(true);
    expect(end.clock).toBe(timeline.totalMs);
    expect(sampleTimeline(timeline, end.clock).displayValue).toBe(15);
    expect(visibleTermCount(schedule, 0)).toBe(1);
    expect(visibleTermCount(schedule, schedule.totalMs)).toBe(3);
  });

  it('uses demo-scaled durations and supports a custom playback rate', () => {
    const timeline = buildTermsTimeline(terms);
    expect(timeline.finalValue).toBe(15);
    const normal = buildDemoSchedule(timeline, 200, 100, 1);
    const fast = buildDemoSchedule(timeline, 200, 100, 2);
    for (let index = 0; index < normal.beats.length; index += 1) {
      const normalAnim = normal.beats[index].animEnd - normal.beats[index].showStart;
      const fastAnim = fast.beats[index].animEnd - fast.beats[index].showStart;
      expect(fastAnim).toBeCloseTo(normalAnim / 2, 6);
    }
    const frame = sampleDemoSchedule(fast, fast.beats[0].animEnd / 2);
    expect(frame.clock).toBeCloseTo((timeline.operations[0].endMs - timeline.operations[0].startMs) / 2, 5);
  });

  it('rejects non-positive rates and skips zero-valued terms when matching operations', () => {
    const timeline = buildTermsTimeline(terms);
    expect(() => buildDemoSchedule(timeline, 500, 100, 0)).toThrow();
    const zeroTermTimeline = buildTermsTimeline([{ sign: 1, value: 5 }, { sign: 1, value: 0 }]);
    // Timeline drops the zero term's operation, while non-zero terms still match one-to-one.
    const zeroSchedule = buildDemoSchedule(zeroTermTimeline, 500, 100);
    expect(zeroSchedule.beats).toHaveLength(1);
    expect(zeroSchedule.beats[0].term.value).toBe(5);
  });
});
