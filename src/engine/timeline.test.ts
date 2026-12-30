import { describe, expect, it } from 'vitest';
import {
  FLASH_DEMO_DURATION_SCALE,
  activeStepBeadProgress,
  buildExpressionTimeline,
  buildTermsTimeline,
  buildTimelineFromTerms,
  easeInOutCubic,
  moveDelay,
  moveProgress,
  parseExpression,
  sampleTimeline,
  validateTerms,
  type Term,
  type Timeline,
} from './timeline';
import {
  MAX_VALUE,
  ROD_COUNT,
  applyMovesToRod,
  cloneRod,
  partsForDigit,
  rodDigit,
  stateFromValue,
  valueFromState,
  type SorobanState,
} from './soroban';
import { isLowerBeadActive } from './geometry';
import { createSeededRng } from './flash';

function statesEqualSafe(a: SorobanState, b: SorobanState): boolean {
  return (
    a.rods.length === b.rods.length &&
    a.rods.every((rod, index) => rod.upper === b.rods[index].upper && rod.lower === b.rods[index].lower)
  );
}

function assertTimelineInvariants(timeline: Timeline, expectedFinal?: number): void {
  const { steps, states, values, operations, terms } = timeline;
  expect(states).toHaveLength(steps.length + 1);
  expect(values).toHaveLength(steps.length + 1);
  expect(timeline.totalMs).toBeGreaterThanOrEqual(0);
  expect(values[0]).toBe(0);
  expect(timeline.finalValue).toBe(values[values.length - 1]);
  expect(validateTerms(terms).ok).toBe(true);

  // States remain physically valid (one upper flag + 0..4 contiguous lower beads).
  for (const state of states) {
    expect(state.rods).toHaveLength(ROD_COUNT);
    for (const rod of state.rods) {
      expect(Number.isInteger(rod.lower)).toBe(true);
      expect(rod.lower).toBeGreaterThanOrEqual(0);
      expect(rod.lower).toBeLessThanOrEqual(4);
      expect(rodDigit(rod)).toBeGreaterThanOrEqual(0);
      expect(rodDigit(rod)).toBeLessThanOrEqual(9);
    }
  }

  let clock = 0;
  steps.forEach((step, index) => {
    expect(step.id).toBe(index);
    expect(step.rod).toBeGreaterThanOrEqual(0);
    expect(step.rod).toBeLessThan(ROD_COUNT);
    expect(step.startMs).toBe(clock);
    expect(step.endMs).toBe(step.startMs + step.durationMs);
    clock = step.endMs;

    // Exactly one rod changes; all other rods are identical.
    const before = states[index];
    const after = states[index + 1];
    for (let rod = 0; rod < ROD_COUNT; rod += 1) {
      if (rod === step.rod) continue;
      expect(after.rods[rod]).toEqual(before.rods[rod]);
    }
    expect(statesEqualSafe(step.before, before)).toBe(true);
    expect(statesEqualSafe(step.after, after)).toBe(true);
    expect(after.rods[step.rod]).not.toEqual(before.rods[step.rod]);

    expect(step.digitBefore).toBe(rodDigit(before.rods[step.rod]));
    expect(step.digitAfter).toBe(rodDigit(after.rods[step.rod]));
    expect(before.rods[step.rod]).toEqual(partsForDigit(step.digitBefore));
    expect(after.rods[step.rod]).toEqual(partsForDigit(step.digitAfter));

    // Moves are individually valid and applied together they produce the after rod.
    expect(step.moves.length).toBeGreaterThan(0);
    for (const move of step.moves) {
      expect(move.from).not.toBe(move.to);
      const beforeActive = move.bead === 'upper' ? before.rods[step.rod].upper : isLowerBeadActive(before.rods[step.rod], Number(move.bead.slice(6)));
      expect(beforeActive ? 1 : 0).toBe(move.from);
    }
    const applied = applyMovesToRod(cloneRod(before.rods[step.rod]), step.moves);
    expect(applied.rod).toEqual(after.rods[step.rod]);
    expect(applied.delta).toBe(step.digitAfter - step.digitBefore);

    // A single step can never change a rod by more than 9, and never create an invalid digit.
    expect(step.durationMs).toBeGreaterThan(0);
    expect(step.title.length).toBeGreaterThan(4);
    expect(step.detail.length).toBeGreaterThan(10);
    expect(`${step.title} ${step.detail}`).not.toMatch(/undefined|NaN|Infinity|\[object/);

    // The numeric value tracked after the step equals the actual beads.
    expect(values[index + 1]).toBe(valueFromState(after));
    expect(values[index + 1]).toBe(values[index] + applied.delta * 10 ** step.rod);
    expect(values[index + 1]).toBeGreaterThanOrEqual(0);
    expect(values[index + 1]).toBeLessThanOrEqual(MAX_VALUE);
    expect(step.opIndex).toBeGreaterThanOrEqual(0);
    expect(step.opIndex).toBeLessThan(operations.length);
  });
  expect(clock).toBe(timeline.totalMs);

  // Operations tile the steps contiguously and their values match the states.
  let expectedFirst = 0;
  operations.forEach((op, index) => {
    expect(op.index).toBe(index);
    expect(op.firstStep).toBe(expectedFirst);
    expect(op.lastStep).toBeGreaterThanOrEqual(op.firstStep);
    expectedFirst = op.lastStep + 1;
    const span = steps.slice(op.firstStep, op.lastStep + 1);
    expect(span.every((step) => step.opIndex === index)).toBe(true);
    expect(op.beforeValue).toBe(values[op.firstStep]);
    expect(op.afterValue).toBe(values[op.lastStep + 1]);
    expect(op.startMs).toBe(steps[op.firstStep].startMs);
    expect(op.endMs).toBe(steps[op.lastStep].endMs);
    expect(op.label).not.toMatch(/undefined|NaN/);
    if (op.kind === 'set') {
      expect(op.beforeValue).toBe(0);
      expect(op.afterValue).toBe(op.value);
      expect(op.label).toBe(`Set ${op.value.toLocaleString('en-US')}`);
    } else if (op.kind === 'add') {
      expect(op.afterValue).toBe(op.beforeValue + op.value);
    } else {
      expect(op.afterValue).toBe(op.beforeValue - op.value);
    }
  });
  expect(expectedFirst).toBe(steps.length);

  const nonZeroTerms = terms.filter((term) => term.value !== 0);
  expect(operations).toHaveLength(nonZeroTerms.length);
  operations.forEach((op, index) => {
    const term = nonZeroTerms[index];
    expect(op.value).toBe(term.value);
    if (index === 0) return;
    expect(op.kind).toBe(term.sign === 1 ? 'add' : 'subtract');
  });

  if (expectedFinal !== undefined) {
    expect(timeline.finalValue).toBe(expectedFinal);
    expect(valueFromState(states[states.length - 1])).toBe(expectedFinal);
  }
}

function tags(timeline: Timeline): string[] {
  return timeline.steps.map((step) => step.tag);
}

function expression(value: string): Timeline {
  return buildExpressionTimeline(value);
}

describe('expression parser', () => {
  it('parses a mixed expression left to right', () => {
    const parsed = parseExpression('27 + 16 + 38 - 12');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.terms).toEqual([
      { sign: 1, value: 27 },
      { sign: 1, value: 16 },
      { sign: 1, value: 38 },
      { sign: -1, value: 12 },
    ]);
    expect(parsed.text).toBe('27 + 16 + 38 - 12');
    expect(parsed.pretty).toBe('27 + 16 + 38 − 12');
  });

  it('accepts unicode operators, tabs, newlines, and leading zeros', () => {
    const parsed = parseExpression('  007\t− 05\n＋ 1,000 '.replace(',', ''));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.terms).toEqual([
      { sign: 1, value: 7 },
      { sign: -1, value: 5 },
      { sign: 1, value: 1000 },
    ]);
    expect(parsed.text).toBe('7 - 5 + 1000');
    expect(parsed.pretty).toBe('7 − 5 + 1,000');
  });

  it('allows zero placeholders and a zero expression', () => {
    expect(parseExpression('0')).toMatchObject({ ok: true, terms: [{ sign: 1, value: 0 }] });
    expect(parseExpression('0 + 5 - 0')).toMatchObject({
      ok: true,
      terms: [
        { sign: 1, value: 0 },
        { sign: 1, value: 5 },
        { sign: -1, value: 0 },
      ],
    });
  });

  it.each([
    ['', 'Enter a calculation'],
    ['   ', 'Enter a calculation'],
    ['+ 27', 'Start with a whole number'],
    ['-5 + 10', 'Start with a whole number'],
    ['27 +', 'cannot end'],
    ['27 + + 16', 'one + or −'],
    ['27 16', 'whole numbers separated'],
    ['27 plus 16', 'whole numbers with + and −'],
    ['27 * 2', 'whole numbers with + and −'],
    ['(27 + 16)', 'whole numbers with + and −'],
    ['1,000 + 5', 'whole numbers with + and −'],
  ])('rejects malformed input %j', (input, message) => {
    const parsed = parseExpression(input);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain(message);
  });

  it('rejects intermediate and final negative results', () => {
    const negative = parseExpression('10 - 20');
    expect(negative.ok).toBe(false);
    if (!negative.ok) expect(negative.error).toContain('below zero');

    const partial = parseExpression('5 + 3 - 10 + 20');
    expect(partial.ok).toBe(false);
    if (!partial.ok) expect(partial.error).toContain('below zero');
  });

  it('rejects numbers with more than 13 digits and running totals beyond the board', () => {
    const tooLong = parseExpression('10000000000000');
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.error).toContain('more than 13 digits');

    const overflow = parseExpression('9999999999999 + 1');
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) expect(overflow.error).toContain('exceeds 13 digits');

    const temporary = parseExpression('9999999999999 + 1 - 1');
    expect(temporary.ok).toBe(false);
  });

  it('accepts the largest 13-digit value and exact cancellation', () => {
    expect(parseExpression('9,999,999,999,999'.replace(/,/g, ''))).toMatchObject({ ok: true });
    expect(parseExpression('9999999999999 - 9999999999999')).toMatchObject({
      ok: true,
      terms: [
        { sign: 1, value: 9999999999999 },
        { sign: -1, value: 9999999999999 },
      ],
    });
  });

  it('limits the number of terms', () => {
    const many = Array.from({ length: 41 }, () => '1').join(' + ');
    const parsed = parseExpression(many);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain('at most 40');
  });
});

describe('timeline construction and invariants', () => {
  it('choreographs the flagship example 27 + 16 + 38 − 12 = 69', () => {
    const tl = expression('27 + 16 + 38 - 12');
    assertTimelineInvariants(tl, 69);
    expect(tl.totalMs).toBeGreaterThan(5000);
    expect(tl.operations.map((op) => op.label)).toEqual(['Set 27', '+ 16', '+ 38', '− 12']);
    expect(tl.operations.map((op) => [op.beforeValue, op.afterValue])).toEqual([
      [0, 27],
      [27, 43],
      [43, 81],
      [81, 69],
    ]);
    // The operations show two carries and a borrow, the heart of soroban arithmetic.
    expect(tags(tl)).toContain('Carry');
    expect(tags(tl)).toContain('Borrow');
    expect(tags(tl)).toContain('Friend of 10');
    expect(tags(tl)).toContain('Friend of 5');
  });

  it('walks through 27 + 16 with the classic complement-then-carry sequence', () => {
    const tl = expression('27 + 16');
    assertTimelineInvariants(tl, 43);
    expect(tl.values).toEqual([0, 20, 25, 27, 37, 33, 43]);
    expect(tags(tl)).toEqual(['Place', 'Place', 'Place', 'Add', 'Friend of 10', 'Carry']);
    const complementStep = tl.steps[4];
    expect(complementStep.rod).toBe(0);
    expect(complementStep.digitBefore).toBe(7);
    expect(complementStep.digitAfter).toBe(3);
    expect(complementStep.detail).toContain('7 + 6 crosses ten');
    expect(complementStep.detail).toContain('7 − 4 = 3');
    expect(complementStep.moves).toEqual([
      { bead: 'upper', from: 1, to: 0 },
      { bead: 'lower-3', from: 0, to: 1 },
    ]);
    const carryStep = tl.steps[5];
    expect(carryStep.rod).toBe(1);
    expect(carryStep.digitBefore).toBe(3);
    expect(carryStep.digitAfter).toBe(4);
    expect(carryStep.moves).toEqual([{ bead: 'lower-4', from: 0, to: 1 }]);
  });

  it('walks through 43 − 16 with borrow then ten-complement addition', () => {
    const tl = expression('43 - 16');
    assertTimelineInvariants(tl, 27);
    expect(tl.values).toEqual([0, 40, 43, 33, 23, 27]);
    expect(tags(tl)).toEqual(['Place', 'Place', 'Subtract', 'Borrow', 'Friend of 5']);
    const complement = tl.steps[4];
    expect(complement.rod).toBe(0);
    expect(complement.digitBefore).toBe(3);
    expect(complement.digitAfter).toBe(7);
    expect(complement.detail).toContain('complement of 6 to 10');
  });

  it('uses the friend of 5 for both addition and subtraction', () => {
    const add = expression('4 + 3');
    assertTimelineInvariants(add, 7);
    expect(add.values).toEqual([0, 4, 7]);
    expect(add.steps[1].tag).toBe('Friend of 5');
    expect(add.steps[1].detail).toContain('4 + 3 needs more than four lower beads');
    expect(add.steps[1].moves).toEqual([
      { bead: 'upper', from: 0, to: 1 },
      { bead: 'lower-3', from: 1, to: 0 },
      { bead: 'lower-4', from: 1, to: 0 },
    ]);

    const sub = expression('7 - 4');
    assertTimelineInvariants(sub, 3);
    expect(sub.values).toEqual([0, 5, 7, 3]);
    expect(sub.steps[2].tag).toBe('Friend of 5');
    expect(sub.steps[2].moves).toEqual([
      { bead: 'upper', from: 1, to: 0 },
      { bead: 'lower-3', from: 0, to: 1 },
    ]);
  });

  it('clears four when adding one to four, both on a rod and during a carry', () => {
    const tl = expression('4 + 1');
    assertTimelineInvariants(tl, 5);
    expect(tl.steps[1].tag).toBe('Friend of 5');
    expect(tl.steps[1].digitAfter).toBe(5);

    const carry = expression('44 + 6');
    assertTimelineInvariants(carry, 50);
    const carryStep = carry.steps.find((step) => step.tag === 'Carry');
    expect(carryStep?.rod).toBe(1);
    expect(carryStep?.digitBefore).toBe(4);
    expect(carryStep?.digitAfter).toBe(5);
    expect(carryStep?.moves).toHaveLength(5);
    expect(carry.values.slice(-2)).toEqual([40, 50]);
  });

  it('shows 8 + 7 as a ten-complement subtraction followed by a carry', () => {
    const tl = expression('8 + 7');
    assertTimelineInvariants(tl, 15);
    // Set 8, then units: 8 + 7 = 8 − 3 + 10 (borrow from the 5-bead: +2 lower), carry 1 ten.
    expect(tl.values).toEqual([0, 5, 8, 5, 15]);
    expect(tl.steps[2].digitBefore).toBe(8);
    expect(tl.steps[2].digitAfter).toBe(5);
    expect(tl.steps[2].detail).toContain('8 + 7 crosses ten');
    expect(tl.steps[2].detail).toContain('8 − 3 = 5');
    expect(tl.steps[3].tag).toBe('Carry');
  });

  it('carries through a 9 and stops on a 4 using the friend of 5', () => {
    const throughNine = expression('99 + 1');
    assertTimelineInvariants(throughNine, 100);
    // units 9→0, tens 9→0, hundreds 0→1
    expect(throughNine.steps.slice(-3).map((step) => [step.rod, step.digitBefore, step.digitAfter])).toEqual([
      [0, 9, 0],
      [1, 9, 0],
      [2, 0, 1],
    ]);

    const stopsOnFour = expression('49 + 1');
    assertTimelineInvariants(stopsOnFour, 50);
    expect(stopsOnFour.steps.slice(-2).map((step) => [step.rod, step.digitBefore, step.digitAfter, step.tag])).toEqual([
      [0, 9, 0, 'Friend of 10'],
      [1, 4, 5, 'Carry'],
    ]);
  });

  it('handles long carry chains 999 + 1 = 1000 and 444 + 6 = 450', () => {
    const a = expression('999 + 1');
    assertTimelineInvariants(a, 1000);
    expect(a.values.slice(-5)).toEqual([999, 990, 900, 0, 1000]);
    // Units clears 9 using the friend of 10; tens, hundreds and thousands are Carry steps.
    expect(tags(a).filter((tag) => tag === 'Carry')).toHaveLength(3);
    expect(a.steps.slice(-4).map((step) => step.tag)).toEqual(['Friend of 10', 'Carry', 'Carry', 'Carry']);

    const b = expression('444 + 6');
    assertTimelineInvariants(b, 450);
    expect(b.operations[1].afterValue).toBe(450);
  });

  it('borrows across one and several zeros: 100 − 1 and 1000 − 1', () => {
    const a = expression('100 - 1');
    assertTimelineInvariants(a, 99);
    expect(a.values).toEqual([0, 100, 0, 50, 90, 95, 99]);
    const titles = a.steps.map((step) => step.title);
    expect(titles.join(' | ')).toContain('Borrowing across zero on the tens rod');
    expect(a.steps.some((step) => step.detail.includes('complement of 1 to 10'))).toBe(true);

    const b = expression('1000 - 1');
    assertTimelineInvariants(b, 999);
    expect(b.steps.filter((step) => step.title.includes('across zero'))).toHaveLength(2);
    expect(b.finalValue).toBe(999);
  });

  it('borrows from a bare 5 using the friend of 5: 50 − 1 = 49 and 500 − 1 = 499', () => {
    const a = expression('50 - 1');
    assertTimelineInvariants(a, 49);
    expect(a.values).toEqual([0, 50, 40, 45, 49]);
    expect(a.steps[1].digitBefore).toBe(5);
    expect(a.steps[1].digitAfter).toBe(4);
    expect(a.steps[1].tag).toBe('Borrow');

    const b = expression('500 - 1');
    assertTimelineInvariants(b, 499);
    expect(b.finalValue).toBe(499);
  });

  it('supports a zero initial term and skips zero operands without dead operations', () => {
    const tl = expression('0 + 5 - 0 + 0');
    assertTimelineInvariants(tl, 5);
    expect(tl.operations).toHaveLength(1);
    expect(tl.operations[0].label).toBe('Set 5');
    expect(tl.expression).toBe('0 + 5 − 0 + 0');
  });

  it('represents the all-zero expression as an empty timeline', () => {
    const tl = expression('0');
    assertTimelineInvariants(tl, 0);
    expect(tl.steps).toHaveLength(0);
    expect(tl.operations).toHaveLength(0);
    expect(tl.totalMs).toBe(0);
    expect(tl.states).toHaveLength(1);
    const frame = sampleTimeline(tl, 0);
    expect(frame.atStart).toBe(true);
    expect(frame.atEnd).toBe(true);
    expect(frame.displayValue).toBe(0);
    expect(frame.activeStep).toBeNull();
    expect(frame.activeOperationIndex).toBeNull();
  });

  it('supports full cancellation and exact 13-rod boundaries', () => {
    const cancel = expression('5 - 5');
    assertTimelineInvariants(cancel, 0);

    const top = expression('9999999999999 + 0 - 1');
    assertTimelineInvariants(top, 9999999999998);
    expect(top.states[top.states.length - 1].rods[12]).toEqual(partsForDigit(9));

    const twelve = expression('1 + 999999999999');
    assertTimelineInvariants(twelve, 1000000000000);
    expect(twelve.states[twelve.states.length - 1].rods[12]).toEqual(partsForDigit(1));
  });

  it('handles multi-digit operands with carries and borrows at every position', () => {
    const cases: Array<[string, number]> = [
      ['27 + 16 + 38 - 12', 69],
      ['123456789 + 987654321', 1111111110],
      ['111111111111 - 22222222222', 88888888889],
      ['909090 + 90909 - 100000 + 9', 900008],
      ['500000 - 1 - 499999', 0],
      ['509 + 491 - 17 - 983', 0],
      ['123456 + 654321 - 111111', 666666],
      ['100000000 - 99999999', 1],
      ['100000000 - 1', 99999999],
      ['80808 + 19192', 100000],
      ['999999 + 1', 1000000],
      ['444444 + 555556', 1000000],
      ['9999999999999 - 8888888888888', 1111111111111],
    ];
    for (const [expr, expected] of cases) {
      const tl = expression(expr);
      assertTimelineInvariants(tl, expected);
    }
  });

  it('handles 200000 + 0 with empty stretches', () => {
    const tl = expression('200000 + 808');
    assertTimelineInvariants(tl, 200808);
    expect(tl.operations).toHaveLength(2);
  });

  it('marks compound steps (upper + lower together) as longer than simple steps', () => {
    const tl = expression('7 - 4');
    const simple = tl.steps[0];
    const compound = tl.steps[2];
    expect(simple.compound).toBe(false);
    expect(compound.compound).toBe(true);
    expect(compound.durationMs).toBeGreaterThan(simple.durationMs);
  });

  it('scales durations for demo pacing without changing values or steps', () => {
    const normal = expression('27 + 16');
    const demo = buildExpressionTimeline('27 + 16', { durationScale: FLASH_DEMO_DURATION_SCALE });
    assertTimelineInvariants(demo, 43);
    expect(demo.steps.map((step) => step.title)).toEqual(normal.steps.map((step) => step.title));
    expect(demo.finalValue).toBe(normal.finalValue);
    expect(demo.totalMs).toBeLessThan(normal.totalMs);
    expect(demo.totalMs / normal.totalMs).toBeCloseTo(FLASH_DEMO_DURATION_SCALE, 2);
  });

  it('builds signed flash term lists with the expected labels', () => {
    const terms: Term[] = [
      { sign: 1, value: 27 },
      { sign: -1, value: 15 },
      { sign: 1, value: 8 },
    ];
    const tl = buildTermsTimeline(terms);
    assertTimelineInvariants(tl, 20);
    expect(tl.operations.map((op) => op.label)).toEqual(['Set 27', '− 15', '+ 8']);
    expect(tl.expression).toBe('27 − 15 + 8');
  });

  it('rejects invalid term lists before building', () => {
    expect(() => buildTimelineFromTerms([{ sign: -1, value: 5 }])).toThrow();
    expect(() => buildTimelineFromTerms([{ sign: 1, value: 5 }, { sign: -1, value: 6 }])).toThrow();
    expect(() => buildTimelineFromTerms([{ sign: 1, value: MAX_VALUE }, { sign: 1, value: 1 }])).toThrow();
  });

  it('fuzzes hundreds of random calculations and checks every bead step', () => {
    const rng = createSeededRng(0x50a0ba);
    let checked = 0;
    for (let trial = 0; trial < 250; trial += 1) {
      const termCount = 1 + Math.floor(rng() * 6);
      const terms: Term[] = [];
      let running = 0;
      for (let index = 0; index < termCount; index += 1) {
        const maxDigits = 1 + Math.floor(rng() * 6);
        let value = Math.floor(rng() * (10 ** maxDigits - 1)) + 1;
        value = Math.min(value, 9_000_000);
        const subtract = index > 0 && rng() < 0.45 && running > 0;
        if (subtract) {
          const capped = Math.min(value, running);
          terms.push({ sign: -1, value: capped });
          running -= capped;
        } else {
          terms.push({ sign: 1, value });
          running += value;
        }
      }
      const validation = validateTerms(terms);
      expect(validation.ok).toBe(true);
      const tl = buildTimelineFromTerms(terms);
      assertTimelineInvariants(tl, running);
      checked += 1;
    }
    expect(checked).toBe(250);
  });
});

describe('timeline sampling and easing', () => {
  it('keeps displayed values aligned with completed steps at boundaries', () => {
    const tl = expression('27 + 16');
    const frame0 = sampleTimeline(tl, 0);
    expect(frame0.completedSteps).toBe(0);
    expect(frame0.displayValue).toBe(0);
    expect(frame0.activeStepIndex).toBe(0);
    expect(frame0.atStart).toBe(true);
    expect(frame0.atEnd).toBe(false);

    tl.steps.forEach((step, index) => {
      const atEnd = sampleTimeline(tl, step.endMs);
      expect(atEnd.completedSteps).toBe(index + 1);
      expect(atEnd.displayValue).toBe(tl.values[index + 1]);
      expect(atEnd.baseState).toEqual(tl.states[index + 1]);
      if (index + 1 < tl.steps.length) {
        expect(atEnd.activeStepIndex).toBe(index + 1);
        expect(atEnd.stepProgress).toBe(0);
      } else {
        expect(atEnd.activeStep).toBeNull();
        expect(atEnd.atEnd).toBe(true);
        expect(atEnd.activeOperationIndex).toBe(tl.operations.length - 1);
      }
    });

    const finalFrame = sampleTimeline(tl, tl.totalMs + 500);
    expect(finalFrame.atEnd).toBe(true);
    expect(finalFrame.displayValue).toBe(43);
    expect(finalFrame.totalProgress).toBe(1);
  });

  it('keeps the displayed value at the previous settled state during a step', () => {
    const tl = expression('27 + 16');
    const step = tl.steps[4]; // 37 → 33 on the units rod
    const halfway = sampleTimeline(tl, (step.startMs + step.endMs) / 2);
    expect(halfway.completedSteps).toBe(4);
    expect(halfway.activeStepIndex).toBe(4);
    expect(halfway.activeStep?.id).toBe(step.id);
    expect(halfway.displayValue).toBe(37);
    expect(halfway.baseState).toEqual(tl.states[4]);
    expect(halfway.stepProgress).toBeCloseTo(0.5, 5);

    // Just before the step lands, the value is still the previous settled value.
    const beforeLanding = sampleTimeline(tl, step.endMs - 0.5);
    expect(beforeLanding.completedSteps).toBe(4);
    expect(beforeLanding.displayValue).toBe(37);
  });

  it('describes the active bead in transit from the base state, not the target state', () => {
    const tl = expression('27 + 16');
    const step = tl.steps[4];
    const middle = sampleTimeline(tl, step.startMs + step.durationMs * 0.5);
    // The base state still has 7; the moves animate from 7's beads toward 3's beads.
    expect(rodDigit(middle.baseState.rods[0])).toBe(7);
    expect(step.after.rods[0]).toEqual(partsForDigit(3));
    const progress = activeStepBeadProgress(middle, middle.stepProgress);
    expect(progress.size).toBe(step.moves.length);
    expect(Array.from(progress.values()).every((value) => value > 0 && value < 1)).toBe(true);
    const atEndProgress = activeStepBeadProgress(sampleTimeline(tl, step.startMs), 1);
    expect(Array.from(atEndProgress.values()).every((value) => value === 1)).toBe(true);
  });

  it('advances carry steps with valid intermediate values', () => {
    const tl = expression('99 + 1');
    const frames = tl.steps.map((step) => sampleTimeline(tl, step.endMs).displayValue);
    expect(frames[tl.steps.length - 1]).toBe(100);
    // every settled value is the value of a legal state
    tl.steps.forEach((_step, index) => {
      expect(frames[index]).toBe(valueFromState(tl.states[index + 1]));
    });
    const finalState = tl.states[tl.states.length - 1];
    expect(finalState).toEqual(stateFromValue(100));
  });

  it('eases smoothly from 0 to 1 with symmetric endpoints', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(0.25)).toBeCloseTo(0.0625, 6);
    expect(easeInOutCubic(0.75)).toBeCloseTo(0.9375, 6);
    let previous = -1;
    for (let i = 0; i <= 100; i += 1) {
      const value = easeInOutCubic(i / 100);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });

  it('stagger-delays moving beads inside multi-bead steps while finishing together', () => {
    expect(moveDelay(0, 1)).toBe(0);
    expect(moveDelay(0, 4)).toBe(0);
    expect(moveDelay(1, 4)).toBeGreaterThan(moveDelay(0, 4));
    expect(moveDelay(3, 4)).toBeGreaterThan(moveDelay(2, 4));
    for (let index = 0; index < 5; index += 1) {
      expect(moveProgress(index, 5, 0)).toBe(0);
      expect(moveProgress(index, 5, 1)).toBe(1);
    }
    expect(moveProgress(1, 2, 0.5)).toBeLessThan(moveProgress(0, 2, 0.5));
  });
});
