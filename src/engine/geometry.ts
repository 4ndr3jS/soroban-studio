import { ROD_COUNT, type BeadId, LOWER_BEAD_IDS, type RodState } from './soroban';

/**
 * Shared SVG geometry for the 13-rod soroban. All coordinates are in the
 * 1160 × 620 viewBox and match the static art rendered by SorobanBoard.
 */
export const BOARD = {
  width: 1160,
  height: 620,
  frame: { x: 20, y: 16, width: 1120, height: 588, radius: 32 },
  cavity: { x: 64, y: 66, width: 1032, height: 500, radius: 14 },
  bar: { x: 56, y: 224, width: 1048, height: 26, radius: 5 },
  rodTop: 80,
  rodBottom: 560,
  rodUnitX: 1036,
  rodStepX: 76,
  beadWidth: 56,
  beadHeight: 30,
  lowerPitch: 30,
  upperInactiveY: 102,
  upperActiveY: 209,
  lowerActiveFirstY: 265,
  lowerInactiveLastY: 529,
  labelY: 589,
} as const;

/** The x coordinate of a rod; rod 0 is units on the right. */
export function rodX(rodIndex: number): number {
  return BOARD.rodUnitX - rodIndex * BOARD.rodStepX;
}

/** The 13 rod x positions, left to right (most significant first). */
export function rodPositionsLeftToRight(): Array<{ rod: number; x: number }> {
  return Array.from({ length: ROD_COUNT }, (_, column) => {
    const rod = ROD_COUNT - 1 - column;
    return { rod, x: rodX(rod) };
  });
}

/** Active lower beads are packed against the bar: indices 1..lower. */
export function isLowerBeadActive(rod: RodState, beadIndex: number): boolean {
  return beadIndex <= rod.lower;
}

export function isBeadActive(rod: RodState, bead: BeadId): boolean {
  if (bead === 'upper') return rod.upper;
  const index = Number(bead.slice('lower-'.length));
  return isLowerBeadActive(rod, index);
}

/** Resting or active y coordinate of one bead. */
export function beadY(bead: BeadId, active: boolean): number {
  if (bead === 'upper') {
    return active ? BOARD.upperActiveY : BOARD.upperInactiveY;
  }
  const index = Number(bead.slice('lower-'.length));
  if (active) {
    return BOARD.lowerActiveFirstY + (index - 1) * BOARD.lowerPitch;
  }
  return BOARD.lowerInactiveLastY - (4 - index) * BOARD.lowerPitch;
}

/** Y coordinate of a bead in a settled rod state. */
export function settledBeadY(rod: RodState, bead: BeadId): number {
  return beadY(bead, isBeadActive(rod, bead));
}

/** Linear interpolation used by the renderer. */
export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/** All bead ids top to bottom for a rod. */
export const ALL_BEAD_IDS: readonly BeadId[] = ['upper', ...LOWER_BEAD_IDS];

/** Rods that carry brass registration dots on a traditional soroban. */
export const UNIT_DOT_RODS: readonly number[] = [0, 3, 6, 9, 12];

/** Hit and layout helper: lower bead index from its id. */
export function lowerIndexOf(bead: BeadId): number {
  return bead === 'upper' ? 0 : Number(bead.slice('lower-'.length));
}
