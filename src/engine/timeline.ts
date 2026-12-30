/**
 * Arithmetic choreography for the soroban.
 *
 * Every calculation is compiled into atomic, physically valid rod moves:
 *   - each step edits exactly one rod,
 *   - every intermediate rod state is still a legal digit 0..9,
 *   - carrying, borrowing and 5/10 complements are decomposed into the
 *     same bead operations a person performs on a real soroban.
 */

import {
  MAX_VALUE,
  ROD_COUNT,
  type BeadMove,
  type RodState,
  type SorobanState,
  cloneState,
  deriveMoves,
  digitAtRod,
  formatNumber,
  formatSigned,
  rodDigit,
  rodName,
  significantRodCount,
  valueFromState,
  withRod,
  zeroState,
} from './soroban';

export type TermSign = 1 | -1;

export interface Term {
  sign: TermSign;
  value: number;
}

export interface ParseSuccess {
  ok: true;
  terms: Term[];
  /** Editable, ASCII expression without grouping separators. */
  text: string;
  /** Human-readable expression with typographic minus and grouping. */
  pretty: string;
}

export interface ParseFailure {
  ok: false;
  error: string;
}

export type ParseResult = ParseSuccess | ParseFailure;

export type OperationKind = 'set' | 'add' | 'subtract';

export type StepCategory =
  | 'set'
  | 'add'
  | 'subtract'
  | 'complement'
  | 'carry'
  | 'borrow';

export type StepTag =
  | 'Place'
  | 'Add'
  | 'Subtract'
  | 'Friend of 5'
  | 'Friend of 10'
  | 'Carry'
  | 'Borrow';

export interface Step {
  id: number;
  opIndex: number;
  rod: number;
  digitBefore: number;
  digitAfter: number;
  moves: BeadMove[];
  durationMs: number;
  compound: boolean;
  category: StepCategory;
  tag: StepTag;
  title: string;
  detail: string;
  before: SorobanState;
  after: SorobanState;
  startMs: number;
  endMs: number;
}

export interface Operation {
  index: number;
  kind: OperationKind;
  sign: TermSign;
  value: number;
  label: string;
  beforeValue: number;
  afterValue: number;
  firstStep: number;
  lastStep: number;
  startMs: number;
  endMs: number;
}

export interface Timeline {
  expression: string;
  terms: Term[];
  steps: Step[];
  operations: Operation[];
  /** states[i] is the settled soroban after the first i steps. */
  states: SorobanState[];
  /** values[i] is the number shown after the first i steps. */
  values: number[];
  totalMs: number;
  finalValue: number;
}

export interface TimelineFrame {
  completedSteps: number;
  baseState: SorobanState;
  displayValue: number;
  activeStep: Step | null;
  activeStepIndex: number;
  stepProgress: number;
  activeOperationIndex: number | null;
  totalProgress: number;
  atStart: boolean;
  atEnd: boolean;
}

export const SIMPLE_STEP_MS = 600;
export const COMPOUND_STEP_MS = 820;
export const FLASH_DEMO_DURATION_SCALE = 0.72;
export const MAX_TERMS = 40;
const TIME_EPSILON = 0.02;

/* ------------------------------------------------------------------ */
/* Parsing and validation                                              */
/* ------------------------------------------------------------------ */

export function formatTermsPretty(terms: readonly Term[]): string {
  return terms
    .map((term, index) => {
      if (index === 0) return formatNumber(term.value);
      return `${term.sign === 1 ? '+' : '−'} ${formatNumber(term.value)}`;
    })
    .join(' ');
}

export function formatTermsInput(terms: readonly Term[]): string {
  return terms
    .map((term, index) => {
      if (index === 0) return String(term.value);
      return `${term.sign === 1 ? '+' : '-'} ${term.value}`;
    })
    .join(' ');
}

/** Validate running totals and 13-rod bounds for a signed term list. */
export function validateTerms(terms: readonly Term[]): ParseFailure | { ok: true; finalValue: number } {
  if (terms.length === 0) return { ok: false, error: 'Enter a calculation, such as 27 + 16 + 38 - 12.' };
  if (terms.length > MAX_TERMS) {
    return { ok: false, error: `Use at most ${MAX_TERMS} numbers in one expression.` };
  }
  if (terms[0].sign !== 1 || terms[0].value < 0) {
    return { ok: false, error: 'Start with a whole number of zero or more.' };
  }
  let running = 0;
  for (let index = 0; index < terms.length; index += 1) {
    const term = terms[index];
    if (!Number.isInteger(term.value) || term.value < 0) {
      return { ok: false, error: 'Only whole numbers are supported.' };
    }
    running += term.sign === 1 ? term.value : -term.value;
    if (running < 0) {
      return {
        ok: false,
        error: `After “${formatSigned(term.sign, term.value)}” the running total would drop below zero. A soroban can only show zero and positive numbers.`,
      };
    }
    if (running > MAX_VALUE) {
      return {
        ok: false,
        error: 'The running total exceeds 13 digits, the largest value this soroban can hold.',
      };
    }
  }
  return { ok: true, finalValue: running };
}

/**
 * Parse an expression containing whole numbers joined by + and −.
 * Evaluation is strictly left to right and must stay inside 0..MAX_VALUE.
 */
export function parseExpression(input: string): ParseResult {
  const raw = input.trim();
  if (!raw) {
    return { ok: false, error: 'Enter a calculation, such as 27 + 16 + 38 - 12.' };
  }

  const normalized = raw
    .replace(/[−–—]/g, '-')
    .replace(/＋/g, '+')
    .replace(/\u00a0/g, ' ');

  if (/[^0-9+\-\s]/.test(normalized)) {
    return { ok: false, error: 'Use whole numbers with + and − only (for example 27 + 16 - 5).' };
  }
  if (/\d\s+\d/.test(normalized)) {
    return { ok: false, error: 'Enter whole numbers separated by + or −, such as 27 + 16 + 38 - 12.' };
  }

  const compact = normalized.replace(/\s+/g, '');
  if (!compact) {
    return { ok: false, error: 'Enter a calculation, such as 27 + 16 + 38 - 12.' };
  }
  if (/^[+-]/.test(compact)) {
    return { ok: false, error: 'Start with a whole number — a soroban cannot begin with a negative value.' };
  }
  if (/[+-]$/.test(compact)) {
    return { ok: false, error: 'The expression cannot end with + or −. Add another number.' };
  }
  if (/[+-]{2,}/.test(compact)) {
    return { ok: false, error: 'Put only one + or − between two numbers.' };
  }
  if (!/^\d+([+-]\d+)*$/.test(compact)) {
    return { ok: false, error: 'Enter whole numbers separated by + or −, such as 27 + 16 + 38 - 12.' };
  }

  const tokens = compact.match(/\d+|[+-]/g) ?? [];
  const terms: Term[] = [];
  let pendingSign: TermSign = 1;

  for (const token of tokens) {
    if (token === '+') {
      pendingSign = 1;
      continue;
    }
    if (token === '-') {
      pendingSign = -1;
      continue;
    }
    const digits = token.replace(/^0+(?=\d)/, '');
    if (digits.length > ROD_COUNT) {
      return {
        ok: false,
        error: `“${token}” has more than 13 digits. This soroban has 13 rods and can hold numbers up to ${formatNumber(MAX_VALUE)}.`,
      };
    }
    const value = Number(digits);
    if (!Number.isSafeInteger(value)) {
      return { ok: false, error: 'One of the numbers is too large for this soroban.' };
    }
    terms.push({ sign: pendingSign, value });
    if (terms.length > MAX_TERMS) {
      return { ok: false, error: `Use at most ${MAX_TERMS} numbers in one expression.` };
    }
  }

  const validation = validateTerms(terms);
  if (!validation.ok) return validation;

  return {
    ok: true,
    terms,
    text: formatTermsInput(terms),
    pretty: formatTermsPretty(terms),
  };
}

/* ------------------------------------------------------------------ */
/* Timeline construction                                               */
/* ------------------------------------------------------------------ */

interface StepDraft {
  rod: number;
  to: RodState;
  category: StepCategory;
  tag: StepTag;
  title: string;
  detail: string;
}

interface RawOperation {
  kind: OperationKind;
  sign: TermSign;
  value: number;
  firstStep: number;
  lastStep: number;
}

interface OpenOperation {
  kind: OperationKind;
  sign: TermSign;
  value: number;
  firstStep: number;
}

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return count === 1 ? singular : pluralForm;
}

function lowerBeads(count: number): string {
  return `${count} lower ${plural(count, 'bead')}`;
}

class TimelineBuilder {
  state: SorobanState = zeroState();
  private steps: Step[] = [];
  private rawOps: RawOperation[] = [];
  private open: OpenOperation | null = null;
  private readonly scale: number;

  constructor(durationScale: number) {
    this.scale = durationScale;
  }

  beginOperation(kind: OperationKind, sign: TermSign, value: number): void {
    if (this.open) throw new Error('An operation is already open');
    this.open = { kind, sign, value, firstStep: this.steps.length };
  }

  endOperation(): void {
    if (!this.open) return;
    const lastStep = this.steps.length - 1;
    if (lastStep >= this.open.firstStep) {
      this.rawOps.push({ ...this.open, lastStep });
    }
    this.open = null;
  }

  pushStep(draft: StepDraft): void {
    if (!this.open) throw new Error('A step must belong to an operation');
    const beforeRod = this.state.rods[draft.rod];
    const moves = deriveMoves(beforeRod, draft.to);
    if (moves.length === 0) {
      throw new Error(`Empty bead step on ${rodName(draft.rod)} rod`);
    }
    const digitBefore = rodDigit(beforeRod);
    const digitAfter = rodDigit(draft.to);
    const hasUpper = moves.some((move) => move.bead === 'upper');
    const hasLower = moves.some((move) => move.bead !== 'upper');
    const compound = hasUpper && hasLower;
    const durationMs = Math.round((compound ? COMPOUND_STEP_MS : SIMPLE_STEP_MS) * this.scale);
    const before = this.state;
    const after = withRod(this.state, draft.rod, draft.to);
    const step: Step = {
      id: this.steps.length,
      opIndex: this.rawOps.length,
      rod: draft.rod,
      digitBefore,
      digitAfter,
      moves,
      durationMs,
      compound,
      category: draft.category,
      tag: draft.tag,
      title: draft.title,
      detail: draft.detail,
      before,
      after,
      startMs: 0,
      endMs: 0,
    };
    this.steps.push(step);
    this.state = after;
  }

  finish(terms: readonly Term[], expression: string): Timeline {
    if (this.open) throw new Error('Operation was not closed');
    const states: SorobanState[] = [zeroState()];
    const steps = this.steps.map((step) => ({ ...step }));
    const values: number[] = [0];
    let clock = 0;
    for (const step of steps) {
      step.startMs = clock;
      clock += step.durationMs;
      step.endMs = clock;
      states.push(step.after);
      values.push(valueFromState(step.after));
    }
    const operations: Operation[] = this.rawOps.map((raw, index) => {
      const first = steps[raw.firstStep];
      const last = steps[raw.lastStep];
      const label =
        raw.kind === 'set'
          ? `Set ${formatNumber(raw.value)}`
          : `${raw.kind === 'add' ? '+' : '−'} ${formatNumber(raw.value)}`;
      return {
        index,
        kind: raw.kind,
        sign: raw.sign,
        value: raw.value,
        label,
        beforeValue: values[raw.firstStep],
        afterValue: values[raw.lastStep + 1],
        firstStep: raw.firstStep,
        lastStep: raw.lastStep,
        startMs: first.startMs,
        endMs: last.endMs,
      };
    });
    return {
      expression,
      terms: terms.map((term) => ({ ...term })),
      steps,
      operations,
      states,
      values,
      totalMs: clock,
      finalValue: values[values.length - 1],
    };
  }
}

/* ------------------------------------------------------------------ */
/* Choreographer: standard soroban bead algorithms                     */
/* ------------------------------------------------------------------ */

type AddWithinMode = 'set' | 'add' | 'borrow-add' | 'borrow-zero';
type SubtractWithinMode = 'subtract' | 'add-complement';

class Choreographer {
  constructor(private readonly builder: TimelineBuilder) {}

  /**
   * Add `amount` (1..9) to one rod when the result stays on the rod (no carry).
   * Used for placing digits, direct addition, and adding a complement after borrowing.
   */
  addWithinRod(
    rod: number,
    amount: number,
    mode: AddWithinMode,
    meta: { subtractDigit?: number } = {},
  ): void {
    const current = this.state.rods[rod];
    const beforeDigit = rodDigit(current);
    if (amount < 1 || amount > 9 || beforeDigit + amount > 9) {
      throw new Error(`Invalid within-rod addition ${beforeDigit} + ${amount}`);
    }
    const name = rodName(rod);
    const result = beforeDigit + amount;

    if (amount >= 5) {
      if (current.upper) {
        throw new Error('Cannot add 5 to a rod whose upper bead is already active');
      }
      const digitAfterUpper = beforeDigit + 5;
      if (mode === 'set') {
        this.builder.pushStep({
          rod,
          to: { upper: true, lower: current.lower },
          category: 'set',
          tag: 'Place',
          title: `Place 5 on the ${name} rod`,
          detail: `Push the upper bead down to the reckoning bar. It is worth 5, so the ${name} rod now shows 5.`,
        });
      } else if (mode === 'add') {
        this.builder.pushStep({
          rod,
          to: { upper: true, lower: current.lower },
          category: 'add',
          tag: 'Add',
          title: `Add 5 on the ${name} rod`,
          detail: `Push the upper bead to the bar to add 5: ${beforeDigit} + 5 = ${digitAfterUpper}.`,
        });
      } else if (mode === 'borrow-add') {
        const subtracted = meta.subtractDigit ?? 0;
        this.builder.pushStep({
          rod,
          to: { upper: true, lower: current.lower },
          category: 'borrow',
          tag: 'Borrow',
          title: `Add ${amount} after borrowing`,
          detail: `After borrowing ten, give back ${amount} — the complement of ${subtracted} to 10. Start with 5 from the upper bead: ${beforeDigit} + 5 = ${digitAfterUpper}.`,
        });
      } else {
        // borrow-zero is only called with amount 9 from an empty rod.
        this.builder.pushStep({
          rod,
          to: { upper: true, lower: current.lower },
          category: 'borrow',
          tag: 'Borrow',
          title: `Borrowing across zero on the ${name} rod`,
          detail: 'This rod was empty. Borrowing from the left makes it 10; lending 1 onward leaves 9. Drop the upper bead for 5 first.',
        });
      }

      const remainder = amount - 5;
      if (remainder > 0) {
        const lowerAfter = current.lower + remainder;
        if (mode === 'set') {
          this.builder.pushStep({
            rod,
            to: { upper: true, lower: lowerAfter },
            category: 'set',
            tag: 'Place',
            title: `Add ${lowerBeads(remainder)} on the ${name} rod`,
            detail: `Each lower bead is worth 1. Raise ${lowerBeads(remainder)} to the bar: 5 + ${remainder} = ${result}.`,
          });
        } else if (mode === 'add') {
          this.builder.pushStep({
            rod,
            to: { upper: true, lower: lowerAfter },
            category: 'add',
            tag: 'Add',
            title: `Add ${remainder} more on the ${name} rod`,
            detail: `Each lower bead is worth 1. Raise ${lowerBeads(remainder)} to the bar: ${digitAfterUpper} + ${remainder} = ${result}.`,
          });
        } else if (mode === 'borrow-add') {
          const subtracted = meta.subtractDigit ?? 0;
          this.builder.pushStep({
            rod,
            to: { upper: true, lower: lowerAfter },
            category: 'borrow',
            tag: 'Borrow',
            title: `Finish adding ${amount} on the ${name} rod`,
            detail: `Raise ${lowerBeads(remainder)}: ${digitAfterUpper} + ${remainder} = ${result}. Borrowing ten and adding ${amount} has the same effect as subtracting ${subtracted}.`,
          });
        } else {
          this.builder.pushStep({
            rod,
            to: { upper: true, lower: lowerAfter },
            category: 'borrow',
            tag: 'Borrow',
            title: `Complete the 9 on the ${name} rod`,
            detail: `Raise ${lowerBeads(4)}: 5 + 4 = 9. One ten has now been passed down the borrowing chain.`,
          });
        }
      }
      return;
    }

    // amount is 1..4
    if (current.lower + amount <= 4) {
      const to: RodState = { upper: current.upper, lower: current.lower + amount };
      if (mode === 'set') {
        this.builder.pushStep({
          rod,
          to,
          category: 'set',
          tag: 'Place',
          title: `Place ${amount} on the ${name} rod`,
          detail: `Raise ${lowerBeads(amount)} to the reckoning bar. Each is worth 1, so the ${name} rod shows ${result}.`,
        });
      } else if (mode === 'add') {
        this.builder.pushStep({
          rod,
          to,
          category: 'add',
          tag: 'Add',
          title: `Add ${amount} on the ${name} rod`,
          detail: `Raise ${lowerBeads(amount)} to the bar: ${beforeDigit} + ${amount} = ${result}.`,
        });
      } else if (mode === 'borrow-add') {
        const subtracted = meta.subtractDigit ?? 0;
        this.builder.pushStep({
          rod,
          to,
          category: 'borrow',
          tag: 'Borrow',
          title: `Add ${amount} after borrowing`,
          detail: `After borrowing ten, give back ${amount} — the complement of ${subtracted} to 10. Raise ${lowerBeads(amount)}: ${beforeDigit} + ${amount} = ${result}.`,
        });
      } else {
        this.builder.pushStep({
          rod,
          to,
          category: 'borrow',
          tag: 'Borrow',
          title: `Fill the empty ${name} rod`,
          detail: `Raise ${lowerBeads(amount)}: ${beforeDigit} + ${amount} = ${result}.`,
        });
      }
      return;
    }

    // Not enough lower beads: use the friend of 5 (add 5, take away 5 - amount).
    if (current.upper) {
      throw new Error('Five-complement addition requires an inactive upper bead');
    }
    const removed = 5 - amount;
    const to: RodState = { upper: true, lower: current.lower - removed };
    if (mode === 'add') {
      this.builder.pushStep({
        rod,
        to,
        category: 'complement',
        tag: 'Friend of 5',
        title: `Add ${amount} using the friend of 5`,
        detail: `${beforeDigit} + ${amount} needs more than four lower beads. Add 5 and take away ${removed}: ${beforeDigit} + 5 − ${removed} = ${result}. Drop the upper bead to the bar and push ${lowerBeads(removed)} away.`,
      });
    } else if (mode === 'borrow-add') {
      const subtracted = meta.subtractDigit ?? 0;
      this.builder.pushStep({
        rod,
        to,
        category: 'complement',
        tag: 'Friend of 5',
        title: `Add ${amount} using the friend of 5`,
        detail: `Adding ${amount} (the complement of ${subtracted} to 10) to ${beforeDigit} needs the friend of 5. Add 5 and take away ${removed}: ${beforeDigit} + 5 − ${removed} = ${result}. Drop the upper bead and push ${lowerBeads(removed)} away.`,
      });
    } else {
      // Only reachable for unusual direct calls; keep the rule explicit.
      this.builder.pushStep({
        rod,
        to,
        category: 'complement',
        tag: 'Friend of 5',
        title: `Use the friend of 5 on the ${name} rod`,
        detail: `Add 5 and take away ${removed}: ${beforeDigit} + 5 − ${removed} = ${result}.`,
      });
    }
  }

  /**
   * Subtract `amount` (1..9) from one rod without borrowing.
   * In `add-complement` mode this subtracts the 10-complement of addDigit
   * as the first half of an addition that carries.
   */
  subtractWithinRod(
    rod: number,
    amount: number,
    mode: SubtractWithinMode,
    meta: { addDigit?: number } = {},
  ): void {
    const current = this.state.rods[rod];
    const beforeDigit = rodDigit(current);
    if (amount < 1 || amount > 9 || beforeDigit < amount) {
      throw new Error(`Invalid within-rod subtraction ${beforeDigit} − ${amount}`);
    }
    const name = rodName(rod);
    const result = beforeDigit - amount;
    const addDigit = meta.addDigit ?? 0;
    const carryLead =
      mode === 'add-complement'
        ? `${beforeDigit} + ${addDigit} crosses ten. Subtract ${amount} (the friend of 10, because ${amount} + ${addDigit} = 10): `
        : '';

    if (amount >= 6) {
      const removed = amount - 5;
      if (!current.upper || current.lower < removed) {
        throw new Error(`Cannot subtract ${amount} from digit ${beforeDigit}`);
      }
      const to: RodState = { upper: false, lower: current.lower - removed };
      if (mode === 'subtract') {
        this.builder.pushStep({
          rod,
          to,
          category: 'subtract',
          tag: 'Subtract',
          title: `Subtract ${amount} on the ${name} rod`,
          detail: `${beforeDigit} − ${amount} = ${result}. Lift the upper bead away from the bar and push ${lowerBeads(removed)} down.`,
        });
      } else {
        this.builder.pushStep({
          rod,
          to,
          category: 'complement',
          tag: 'Friend of 10',
          title: `Subtract ${amount} before carrying`,
          detail: `${carryLead}${beforeDigit} − ${amount} = ${result}. Lift the upper bead away and push ${lowerBeads(removed)} down, then carry ten to the next rod.`,
        });
      }
      return;
    }

    if (amount === 5) {
      if (!current.upper) throw new Error(`Cannot subtract 5 from digit ${beforeDigit}`);
      const to: RodState = { upper: false, lower: current.lower };
      if (mode === 'subtract') {
        this.builder.pushStep({
          rod,
          to,
          category: 'subtract',
          tag: 'Subtract',
          title: `Subtract 5 on the ${name} rod`,
          detail: `${beforeDigit} − 5 = ${result}. Lift the upper bead away from the bar.`,
        });
      } else {
        this.builder.pushStep({
          rod,
          to,
          category: 'complement',
          tag: 'Friend of 10',
          title: 'Subtract 5 before carrying',
          detail: `${carryLead}${beforeDigit} − 5 = ${result}. Lift the upper bead away, then carry ten to the next rod.`,
        });
      }
      return;
    }

    // amount is 1..4
    if (current.lower >= amount) {
      const to: RodState = { upper: current.upper, lower: current.lower - amount };
      if (mode === 'subtract') {
        this.builder.pushStep({
          rod,
          to,
          category: 'subtract',
          tag: 'Subtract',
          title: `Subtract ${amount} on the ${name} rod`,
          detail: `${beforeDigit} − ${amount} = ${result}. Push ${lowerBeads(amount)} away from the bar.`,
        });
      } else {
        this.builder.pushStep({
          rod,
          to,
          category: 'complement',
          tag: 'Friend of 10',
          title: `Subtract ${amount} before carrying`,
          detail: `${carryLead}${beforeDigit} − ${amount} = ${result}. Push ${lowerBeads(amount)} away from the bar, then carry ten to the next rod.`,
        });
      }
      return;
    }

    // Fewer lower beads than needed: subtract 5 and give back (5 - amount).
    if (!current.upper) throw new Error(`Cannot subtract ${amount} using five-complement from ${beforeDigit}`);
    const added = 5 - amount;
    const to: RodState = { upper: false, lower: current.lower + added };
    if (mode === 'subtract') {
      this.builder.pushStep({
        rod,
        to,
        category: 'complement',
        tag: 'Friend of 5',
        title: `Subtract ${amount} using the friend of 5`,
        detail: `There are not enough lower beads for ${beforeDigit} − ${amount}. Subtract 5 and give back ${added}: ${beforeDigit} − 5 + ${added} = ${result}. Lift the upper bead away and raise ${lowerBeads(added)}.`,
      });
    } else {
      this.builder.pushStep({
        rod,
        to,
        category: 'complement',
        tag: 'Friend of 10',
        title: `Subtract ${amount} using the friend of 5`,
        detail: `${carryLead}${beforeDigit} − ${amount} = ${result}. Since only ${lowerBeads(current.lower)} are at the bar, subtract 5 and give back ${added}: ${beforeDigit} − 5 + ${added} = ${result}. Lift the upper bead and raise ${lowerBeads(added)}, then carry ten.`,
      });
    }
  }

  /** Add one carry unit to `rod`, propagating left through 9s. */
  private addOne(rod: number, fromRod: number): void {
    if (rod >= ROD_COUNT) throw new Error('Overflow beyond the 13th rod');
    const current = this.state.rods[rod];
    const digit = rodDigit(current);
    const name = rodName(rod);
    const fromName = rodName(fromRod);

    if (digit === 9) {
      if (rod + 1 >= ROD_COUNT) throw new Error('Overflow beyond the 13th rod');
      this.builder.pushStep({
        rod,
        to: { upper: false, lower: 0 },
        category: 'carry',
        tag: 'Carry',
        title: `Carry through the ${name} rod`,
        detail: `A carry arrives from the ${fromName} rod, but the ${name} rod is already at 9. Clear all beads to 0 and carry 1 on to the ${rodName(rod + 1)} rod.`,
      });
      this.addOne(rod + 1, rod);
      return;
    }

    if (digit === 4) {
      this.builder.pushStep({
        rod,
        to: { upper: true, lower: 0 },
        category: 'carry',
        tag: 'Carry',
        title: `Carry 1 to the ${name} rod`,
        detail: `A carry from the ${fromName} rod adds 1 here. 4 + 1 = 5 uses the friend of 5: drop the upper bead to the bar and push all four lower beads away.`,
      });
      return;
    }

    const to: RodState = { upper: current.upper, lower: current.lower + 1 };
    this.builder.pushStep({
      rod,
      to,
      category: 'carry',
      tag: 'Carry',
      title: `Carry 1 to the ${name} rod`,
      detail: `A carry from the ${fromName} rod adds 1 here: ${digit} + 1 = ${digit + 1}. Raise one lower bead to the bar.`,
    });
  }

  /**
   * Take one unit away from `rod` in order to lend ten to the rod on its right.
   * Zeros borrow from further left, then become 9 as the borrowed ten passes through.
   */
  private borrowOne(rod: number): void {
    if (rod >= ROD_COUNT) throw new Error('Borrow beyond the 13th rod');
    const current = this.state.rods[rod];
    const digit = rodDigit(current);
    const name = rodName(rod);

    if (digit === 0) {
      if (rod + 1 >= ROD_COUNT) throw new Error('Borrow beyond the 13th rod');
      this.borrowOne(rod + 1);
      this.addWithinRod(rod, 9, 'borrow-zero');
      return;
    }

    if (digit === 5) {
      this.builder.pushStep({
        rod,
        to: { upper: false, lower: 4 },
        category: 'borrow',
        tag: 'Borrow',
        title: `Borrow 1 from the ${name} rod`,
        detail: `Take 1 away from 5 using the friend of 5: lift the upper bead away and raise all four lower beads. 5 → 4.`,
      });
      return;
    }

    const to: RodState = { upper: current.upper, lower: current.lower - 1 };
    this.builder.pushStep({
      rod,
      to,
      category: 'borrow',
      tag: 'Borrow',
      title: `Borrow 1 from the ${name} rod`,
      detail: `Take 1 away from the ${name} rod: ${digit} − 1 = ${digit - 1}. Push one lower bead away from the bar.`,
    });
  }

  /** Add one operand digit (1..9) to `rod`, carrying when the sum crosses ten. */
  private addDigit(rod: number, addend: number): void {
    if (rod >= ROD_COUNT) throw new Error('Overflow beyond the 13th rod');
    const before = rodDigit(this.state.rods[rod]);
    if (before + addend <= 9) {
      this.addWithinRod(rod, addend, 'add');
      return;
    }
    if (rod + 1 >= ROD_COUNT) throw new Error('Overflow beyond the 13th rod');
    const complement = 10 - addend;
    this.subtractWithinRod(rod, complement, 'add-complement', { addDigit: addend });
    this.addOne(rod + 1, rod);
  }

  /** Subtract one operand digit (1..9) from `rod`, borrowing when needed. */
  private subtractDigit(rod: number, subtrahend: number): void {
    if (rod >= ROD_COUNT) throw new Error('Borrow beyond the 13th rod');
    const before = rodDigit(this.state.rods[rod]);
    if (before >= subtrahend) {
      this.subtractWithinRod(rod, subtrahend, 'subtract');
      return;
    }
    if (rod + 1 >= ROD_COUNT) throw new Error('Borrow beyond the 13th rod');
    this.borrowOne(rod + 1);
    this.addWithinRod(rod, 10 - subtrahend, 'borrow-add', { subtractDigit: subtrahend });
  }

  placeNumber(value: number): void {
    const high = significantRodCount(value) - 1;
    for (let rod = high; rod >= 0; rod -= 1) {
      const digit = digitAtRod(value, rod);
      if (digit !== 0) this.addWithinRod(rod, digit, 'set');
    }
  }

  addNumber(value: number): void {
    const high = significantRodCount(value) - 1;
    for (let rod = high; rod >= 0; rod -= 1) {
      const digit = digitAtRod(value, rod);
      if (digit !== 0) this.addDigit(rod, digit);
    }
  }

  subtractNumber(value: number): void {
    const high = significantRodCount(value) - 1;
    for (let rod = high; rod >= 0; rod -= 1) {
      const digit = digitAtRod(value, rod);
      if (digit !== 0) this.subtractDigit(rod, digit);
    }
  }

  private get state(): SorobanState {
    return this.builder.state;
  }
}

/**
 * Build a complete bead choreography from a validated signed term list.
 * Zero-valued terms are no-ops and are skipped. The first non-zero term
 * is placed on the cleared soroban; later terms add or subtract.
 */
export function buildTimelineFromTerms(
  inputTerms: readonly Term[],
  options: { expression?: string; durationScale?: number } = {},
): Timeline {
  const terms = inputTerms.map((term) => ({ ...term }));
  const validation = validateTerms(terms);
  if (!validation.ok) {
    throw new RangeError(validation.error);
  }
  const builder = new TimelineBuilder(options.durationScale ?? 1);
  const choreographer = new Choreographer(builder);
  let started = false;

  for (const term of terms) {
    if (term.value === 0) continue;
    if (!started) {
      builder.beginOperation('set', 1, term.value);
      choreographer.placeNumber(term.value);
      builder.endOperation();
      started = true;
    } else if (term.sign === 1) {
      builder.beginOperation('add', 1, term.value);
      choreographer.addNumber(term.value);
      builder.endOperation();
    } else {
      builder.beginOperation('subtract', -1, term.value);
      choreographer.subtractNumber(term.value);
      builder.endOperation();
    }
  }

  const expression = options.expression ?? formatTermsPretty(terms);
  return builder.finish(terms, expression);
}

export function buildExpressionTimeline(
  input: string,
  options: { durationScale?: number } = {},
): Timeline {
  const parsed = parseExpression(input);
  if (!parsed.ok) throw new RangeError(parsed.error);
  return buildTimelineFromTerms(parsed.terms, { expression: parsed.pretty, ...options });
}

/** Build a timeline for signed Flash Anzan terms. */
export function buildTermsTimeline(
  terms: readonly Term[],
  options: { durationScale?: number } = {},
): Timeline {
  return buildTimelineFromTerms(terms, {
    expression: formatTermsPretty(terms),
    durationScale: options.durationScale ?? FLASH_DEMO_DURATION_SCALE,
  });
}

/* ------------------------------------------------------------------ */
/* Sampling a timeline at an arbitrary clock time                      */
/* ------------------------------------------------------------------ */

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

/** Fractional start delay for the nth moving bead inside a compound step. */
export function moveDelay(index: number, moveCount: number): number {
  if (moveCount <= 1) return 0;
  return Math.min(0.24, index * 0.06);
}

/** Eased 0..1 progress for the nth moving bead of a step. */
export function moveProgress(index: number, moveCount: number, stepT: number): number {
  const delay = moveDelay(index, moveCount);
  const local = clamp01((clamp01(stepT) - delay) / (1 - delay));
  return easeInOutCubic(local);
}

export function sampleTimeline(timeline: Timeline, clock: number): TimelineFrame {
  const clamped = Math.min(timeline.totalMs, Math.max(0, clock));
  const { steps, states, values } = timeline;
  let completedSteps = 0;
  while (
    completedSteps < steps.length &&
    steps[completedSteps].endMs <= clamped + TIME_EPSILON
  ) {
    completedSteps += 1;
  }
  const activeStep = completedSteps < steps.length ? steps[completedSteps] : null;
  const activeStepIndex = activeStep ? completedSteps : -1;
  const baseState = states[completedSteps];
  const displayValue = values[completedSteps];
  let activeOperationIndex: number | null = null;
  if (activeStep) {
    activeOperationIndex = activeStep.opIndex;
  } else if (steps.length > 0) {
    activeOperationIndex = steps[steps.length - 1].opIndex;
  }
  const stepProgress = activeStep
    ? clamp01((clamped - activeStep.startMs) / (activeStep.endMs - activeStep.startMs))
    : 1;
  return {
    completedSteps,
    baseState,
    displayValue,
    activeStep,
    activeStepIndex,
    stepProgress,
    activeOperationIndex,
    totalProgress: timeline.totalMs > 0 ? clamp01(clamped / timeline.totalMs) : 1,
    atStart: clamped <= TIME_EPSILON,
    atEnd: clamped >= timeline.totalMs - TIME_EPSILON,
  };
}

/**
 * Compute which bead positions are in transit for the active step.
 * Returns each moving bead's eased 0..1 interpolation toward its target.
 */
export function activeStepBeadProgress(
  frame: TimelineFrame,
  stepT: number,
): Map<string, number> {
  const result = new Map<string, number>();
  const step = frame.activeStep;
  if (!step) return result;
  const count = step.moves.length;
  step.moves.forEach((move, index) => {
    result.set(move.bead, moveProgress(index, count, stepT));
  });
  return result;
}

/** True when both timelines describe the same logical state at rest. */
export function statesEqual(a: SorobanState, b: SorobanState): boolean {
  if (a.rods.length !== b.rods.length) return false;
  return a.rods.every(
    (rod, index) => rod.upper === b.rods[index].upper && rod.lower === b.rods[index].lower,
  );
}

/** Utility used by tests: clone a timeline state safely. */
export function cloneTimelineState(timeline: Timeline, index: number): SorobanState {
  return cloneState(timeline.states[index]);
}

/** Text badge describing the category for UI chips. */
export function categoryLabel(tag: StepTag): string {
  switch (tag) {
    case 'Friend of 5':
      return 'Friend of 5';
    case 'Friend of 10':
      return 'Friend of 10';
    default:
      return tag;
  }
}
