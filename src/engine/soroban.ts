/**
 * Core soroban state model.
 *
 * Rods are stored least-significant first: rods[0] is the units rod,
 * rods[1] is the tens rod, and so on. A rod holds one upper bead (5) and
 * four lower beads (1 each). Beads touching the reckoning bar are active.
 */

export const ROD_COUNT = 13;
/** Largest value a 13-rod soroban can hold: 9,999,999,999,999. */
export const MAX_VALUE = 10 ** ROD_COUNT - 1;

export type BeadId = 'upper' | 'lower-1' | 'lower-2' | 'lower-3' | 'lower-4';
export const LOWER_BEAD_IDS: readonly BeadId[] = ['lower-1', 'lower-2', 'lower-3', 'lower-4'];

export interface RodState {
  /** true when the upper bead touches the reckoning bar (worth 5). */
  upper: boolean;
  /** Number of lower beads touching the reckoning bar, 0..4. */
  lower: number;
}

export interface SorobanState {
  rods: RodState[];
}

export interface BeadMove {
  bead: BeadId;
  from: 0 | 1;
  to: 0 | 1;
}

export interface RodMoveResult {
  rod: RodState;
  delta: number;
}

export function isValidDigit(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 9;
}

/** Split a decimal digit 0..9 into its upper flag and active lower-bead count. */
export function partsForDigit(digit: number): RodState {
  if (!isValidDigit(digit)) {
    throw new RangeError(`A rod can only hold digits 0–9, received ${digit}`);
  }
  return digit >= 5 ? { upper: true, lower: digit - 5 } : { upper: false, lower: digit };
}

/** Read a rod as a decimal digit 0..9. */
export function rodDigit(rod: RodState): number {
  return (rod.upper ? 5 : 0) + rod.lower;
}

/** The digit a rod would show after clicking the given bead. */
export function beadTogglePreview(rod: RodState, bead: BeadId): number {
  if (bead === 'upper') {
    return (rod.upper ? 0 : 5) + rod.lower;
  }
  const index = Number(bead.slice('lower-'.length));
  if (!Number.isInteger(index) || index < 1 || index > 4) {
    throw new RangeError(`Unknown bead ${bead}`);
  }
  return (rod.upper ? 5 : 0) + clickLowerBead(rod.lower, index);
}

/** Click behaviour for a lower bead: activate up to it, or deactivate it and everything farther out. */
export function clickLowerBead(currentLower: number, beadIndex: number): number {
  if (beadIndex < 1 || beadIndex > 4) throw new RangeError(`Invalid lower bead ${beadIndex}`);
  return beadIndex <= currentLower ? beadIndex - 1 : beadIndex;
}

export function makeRod(upper = false, lower = 0): RodState {
  if (!Number.isInteger(lower) || lower < 0 || lower > 4) {
    throw new RangeError('lower bead count must be an integer from 0 to 4');
  }
  return { upper, lower };
}

export function cloneRod(rod: RodState): RodState {
  return { upper: rod.upper, lower: rod.lower };
}

export function cloneState(state: SorobanState): SorobanState {
  return { rods: state.rods.map(cloneRod) };
}

export function zeroState(rodCount = ROD_COUNT): SorobanState {
  return { rods: Array.from({ length: rodCount }, () => makeRod()) };
}

/** Replace one rod, returning a fresh state. */
export function withRod(state: SorobanState, rodIndex: number, rod: RodState): SorobanState {
  if (rodIndex < 0 || rodIndex >= state.rods.length) {
    throw new RangeError(`Rod ${rodIndex} is outside the soroban`);
  }
  const rods = state.rods.map(cloneRod);
  rods[rodIndex] = cloneRod(rod);
  return { rods };
}

/** Set a rod from a digit 0..9. */
export function withRodDigit(state: SorobanState, rodIndex: number, digit: number): SorobanState {
  return withRod(state, rodIndex, partsForDigit(digit));
}

/** Convert an integer 0..MAX_VALUE into the unique physically valid bead state. */
export function stateFromValue(value: number, rodCount = ROD_COUNT): SorobanState {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`A soroban cannot show ${value}; it only holds non-negative integers`);
  }
  const max = 10 ** rodCount - 1;
  if (value > max) {
    throw new RangeError(`Value ${value} does not fit on ${rodCount} rods (max ${max})`);
  }
  const digits: number[] = [];
  let rest = value;
  for (let i = 0; i < rodCount; i += 1) {
    digits.push(rest % 10);
    rest = Math.floor(rest / 10);
  }
  return { rods: digits.map(partsForDigit) };
}

/** Read the decimal integer currently shown by a soroban state. */
export function valueFromState(state: SorobanState): number {
  let value = 0;
  for (let rod = state.rods.length - 1; rod >= 0; rod -= 1) {
    value = value * 10 + rodDigit(state.rods[rod]);
  }
  return value;
}

/** Every bead that must move to turn one rod state into another. */
export function deriveMoves(from: RodState, to: RodState): BeadMove[] {
  const moves: BeadMove[] = [];
  if (from.upper !== to.upper) {
    moves.push({ bead: 'upper', from: from.upper ? 1 : 0, to: to.upper ? 1 : 0 });
  }
  for (let index = 1; index <= 4; index += 1) {
    const wasActive = index <= from.lower;
    const willBeActive = index <= to.lower;
    if (wasActive !== willBeActive) {
      moves.push({
        bead: `lower-${index}` as BeadId,
        from: wasActive ? 1 : 0,
        to: willBeActive ? 1 : 0,
      });
    }
  }
  return moves;
}

/** Apply a list of bead moves to a rod (used for tests and invariant checks). */
export function applyMovesToRod(rod: RodState, moves: readonly BeadMove[]): RodMoveResult {
  let next = cloneRod(rod);
  let delta = 0;
  for (const move of moves) {
    if (move.bead === 'upper') {
      const before = next.upper ? 5 : 0;
      next.upper = move.to === 1;
      delta += (next.upper ? 5 : 0) - before;
    } else {
      const index = Number(move.bead.slice('lower-'.length));
      delta += (move.to === 1 ? 1 : 0) - (move.from === 1 ? 1 : 0);
      // Rebuild the lower-bead packing: moving a bead off must not leave a gap.
      const active = new Set<number>();
      for (let i = 1; i <= 4; i += 1) {
        if (i <= next.lower) active.add(i);
      }
      if (move.to === 1) active.add(index);
      else active.delete(index);
      let count = 0;
      for (let i = 1; i <= 4; i += 1) {
        if (active.has(i)) count += 1;
        else break;
      }
      next.lower = count;
    }
  }
  return { rod: next, delta };
}

export function digitAtRod(value: number, rodIndex: number): number {
  return Math.floor(value / 10 ** rodIndex) % 10;
}

/** Number of rods needed to hold every non-zero digit (at least 1). */
export function significantRodCount(value: number): number {
  return Math.max(1, String(Math.trunc(Math.abs(value))).length);
}

const FORMATTER = new Intl.NumberFormat('en-US');

export function formatNumber(value: number): string {
  return FORMATTER.format(value);
}

export function formatSigned(sign: 1 | -1, value: number, grouping = true): string {
  return `${sign === 1 ? '+' : '−'} ${grouping ? formatNumber(value) : String(value)}`;
}

const ROD_NAMES = [
  'units',
  'tens',
  'hundreds',
  'thousands',
  'ten-thousands',
  'hundred-thousands',
  'millions',
  'ten-millions',
  'hundred-millions',
  'billions',
  'ten-billions',
  'hundred-billions',
  'trillions',
] as const;

export function rodName(rodIndex: number): string {
  return ROD_NAMES[rodIndex] ?? `10^${rodIndex}`;
}

export function rodTitle(rodIndex: number): string {
  const name = rodName(rodIndex);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Compact labels engraved on the lower rail beneath each rod. */
export const PLACE_LABELS = [
  '1',
  '10',
  '100',
  '1K',
  '10K',
  '100K',
  '1M',
  '10M',
  '100M',
  '1B',
  '10B',
  '100B',
  '1T',
] as const;

export function padWithZeros(value: number, rods = ROD_COUNT): number[] {
  const digits = Array.from({ length: rods }, (_, index) => digitAtRod(value, index));
  return digits; // least significant first
}
