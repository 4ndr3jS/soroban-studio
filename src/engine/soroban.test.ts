import { describe, expect, it } from 'vitest';
import {
  MAX_VALUE,
  ROD_COUNT,
  applyMovesToRod,
  beadTogglePreview,
  clickLowerBead,
  cloneState,
  deriveMoves,
  formatNumber,
  formatSigned,
  partsForDigit,
  rodDigit,
  stateFromValue,
  valueFromState,
  withRodDigit,
  zeroState,
} from './soroban';
import {
  BOARD,
  ALL_BEAD_IDS,
  beadY,
  isBeadActive,
  rodPositionsLeftToRight,
  rodX,
  settledBeadY,
} from './geometry';

describe('soroban rod model', () => {
  it('maps every digit 0–9 to the unique upper/lower bead configuration', () => {
    const expected: Array<[number, boolean, number]> = [
      [0, false, 0],
      [1, false, 1],
      [2, false, 2],
      [3, false, 3],
      [4, false, 4],
      [5, true, 0],
      [6, true, 1],
      [7, true, 2],
      [8, true, 3],
      [9, true, 4],
    ];
    for (const [digit, upper, lower] of expected) {
      const rod = partsForDigit(digit);
      expect(rod).toEqual({ upper, lower });
      expect(rodDigit(rod)).toBe(digit);
    }
  });

  it('rejects digits and bead counts outside the physical range', () => {
    expect(() => partsForDigit(-1)).toThrow();
    expect(() => partsForDigit(10)).toThrow();
    expect(() => partsForDigit(2.5)).toThrow();
    expect(() => partsForDigit(Number.NaN)).toThrow();
  });

  it('uses 13 rods with units on the right and reads values with place value', () => {
    expect(ROD_COUNT).toBe(13);
    expect(MAX_VALUE).toBe(9_999_999_999_999);
    const state = stateFromValue(4072);
    expect(state.rods[0]).toEqual({ upper: false, lower: 2 });
    expect(state.rods[1]).toEqual({ upper: true, lower: 2 });
    expect(state.rods[2]).toEqual({ upper: false, lower: 0 });
    expect(state.rods[3]).toEqual({ upper: false, lower: 4 });
    expect(valueFromState(state)).toBe(4072);
  });

  it('round-trips values across all rods, including the maximum', () => {
    const samples = [
      0, 1, 5, 9, 10, 42, 99, 100, 407, 690, 1000, 12345, 123456789,
      1_000_000_000_000, MAX_VALUE, MAX_VALUE - 123456789,
    ];
    for (const value of samples) {
      expect(valueFromState(stateFromValue(value))).toBe(value);
    }
  });

  it('refuses negative, fractional, or oversized values', () => {
    expect(() => stateFromValue(-1)).toThrow();
    expect(() => stateFromValue(1.5)).toThrow();
    expect(() => stateFromValue(MAX_VALUE + 1)).toThrow();
    expect(() => stateFromValue(1, 1)).not.toThrow();
    expect(() => stateFromValue(10, 1)).toThrow();
  });

  it('sets a single rod without mutating the source state', () => {
    const zero = zeroState();
    const changed = withRodDigit(zero, 2, 7);
    expect(valueFromState(zero)).toBe(0);
    expect(valueFromState(changed)).toBe(700);
    expect(changed.rods).not.toBe(zero.rods);
    expect(changed.rods[2]).toEqual({ upper: true, lower: 2 });
    expect(() => withRodDigit(zero, 13, 1)).toThrow();
  });

  it('clones states deeply', () => {
    const original = stateFromValue(83);
    const copy = cloneState(original);
    copy.rods[0].upper = true;
    expect(original.rods[0].upper).toBe(false);
  });
});

describe('interactive bead semantics', () => {
  it('previews toggling the upper or a lower bead', () => {
    expect(beadTogglePreview(partsForDigit(2), 'upper')).toBe(7);
    expect(beadTogglePreview(partsForDigit(7), 'upper')).toBe(2);
    expect(beadTogglePreview(partsForDigit(1), 'lower-2')).toBe(2);
    expect(beadTogglePreview(partsForDigit(3), 'lower-2')).toBe(1);
    expect(beadTogglePreview(partsForDigit(6), 'lower-3')).toBe(8);
  });

  it('implements click-to-count for lower beads', () => {
    expect(clickLowerBead(0, 1)).toBe(1);
    expect(clickLowerBead(0, 3)).toBe(3);
    expect(clickLowerBead(2, 4)).toBe(4);
    expect(clickLowerBead(3, 2)).toBe(1);
    expect(clickLowerBead(4, 1)).toBe(0);
    expect(() => clickLowerBead(0, 5)).toThrow();
  });
});

describe('bead move derivation', () => {
  it('derives no moves for an unchanged rod', () => {
    expect(deriveMoves(partsForDigit(7), partsForDigit(7))).toEqual([]);
  });

  it('moves the upper bead and lower beads needed for 7 → 3', () => {
    const moves = deriveMoves(partsForDigit(7), partsForDigit(3));
    expect(moves).toEqual([
      { bead: 'upper', from: 1, to: 0 },
      { bead: 'lower-3', from: 0, to: 1 },
    ]);
    const applied = applyMovesToRod(partsForDigit(7), moves);
    expect(applied.rod).toEqual(partsForDigit(3));
    expect(applied.delta).toBe(-4);
  });

  it('applies every digit-to-digit transition correctly', () => {
    for (let from = 0; from <= 9; from += 1) {
      for (let to = 0; to <= 9; to += 1) {
        const moves = deriveMoves(partsForDigit(from), partsForDigit(to));
        const applied = applyMovesToRod(partsForDigit(from), moves);
        expect(applied.rod).toEqual(partsForDigit(to));
        expect(applied.delta).toBe(to - from);
        expect(moves.every((move) => move.from !== move.to)).toBe(true);
      }
    }
  });
});

describe('board geometry', () => {
  it('places 13 rods evenly with units on the right', () => {
    const positions = rodPositionsLeftToRight();
    expect(positions).toHaveLength(13);
    expect(positions[12].rod).toBe(0);
    expect(positions[12].x).toBe(rodX(0));
    expect(positions[0].x).toBe(rodX(12));
    for (let index = 1; index < positions.length; index += 1) {
      expect(positions[index].x - positions[index - 1].x).toBe(BOARD.rodStepX);
    }
    // All rods sit inside the cavity.
    expect(rodX(12) - BOARD.beadWidth / 2).toBeGreaterThan(BOARD.cavity.x);
    expect(rodX(0) + BOARD.beadWidth / 2).toBeLessThan(BOARD.cavity.x + BOARD.cavity.width);
  });

  it('touches the reckoning bar exactly when upper and lower-1 beads are active', () => {
    const half = BOARD.beadHeight / 2;
    const barBottom = BOARD.bar.y + BOARD.bar.height;
    expect(beadY('upper', true) + half).toBe(BOARD.bar.y);
    expect(beadY('lower-1', true) - half).toBe(barBottom);
    expect(beadY('upper', false) + half).toBeLessThan(BOARD.bar.y);
    expect(beadY('lower-1', false) - half).toBeGreaterThan(barBottom);
  });

  it('packs four lower beads without overlap in both positions', () => {
    const active = [1, 2, 3, 4].map((index) => beadY(`lower-${index}` as 'lower-1', true));
    const inactive = [1, 2, 3, 4].map((index) => beadY(`lower-${index}` as 'lower-1', false));
    for (let index = 1; index < 4; index += 1) {
      expect(active[index] - active[index - 1]).toBe(BOARD.lowerPitch);
      expect(inactive[index] - inactive[index - 1]).toBe(BOARD.lowerPitch);
    }
    expect(active[3] + BOARD.beadHeight / 2).toBeLessThan(inactive[0] - BOARD.beadHeight / 2);
    expect(inactive[3] + BOARD.beadHeight / 2).toBeLessThan(BOARD.cavity.y + BOARD.cavity.height);
  });

  it('keeps every bead inside the board cavity in every state', () => {
    const half = BOARD.beadHeight / 2;
    const top = BOARD.cavity.y;
    const bottom = BOARD.cavity.y + BOARD.cavity.height;
    for (let digit = 0; digit <= 9; digit += 1) {
      const rod = partsForDigit(digit);
      for (const bead of ALL_BEAD_IDS) {
        const y = settledBeadY(rod, bead);
        expect(y - half).toBeGreaterThanOrEqual(top);
        expect(y + half).toBeLessThanOrEqual(bottom);
      }
      expect(isBeadActive(rod, 'upper')).toBe(digit >= 5);
      expect(isBeadActive(rod, 'lower-1')).toBe(rod.lower >= 1);
      expect(isBeadActive(rod, 'lower-4')).toBe(rod.lower >= 4);
    }
  });
});

describe('formatting helpers', () => {
  it('formats grouped integers and signed terms', () => {
    expect(formatNumber(1234567)).toBe('1,234,567');
    expect(formatSigned(1, 2500)).toBe('+ 2,500');
    expect(formatSigned(-1, 16)).toBe('− 16');
  });
});
