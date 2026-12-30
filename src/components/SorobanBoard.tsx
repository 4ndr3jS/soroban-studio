import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ALL_BEAD_IDS,
  BOARD,
  UNIT_DOT_RODS,
  beadY,
  isBeadActive,
  lerp,
  lowerIndexOf,
  rodPositionsLeftToRight,
  rodX,
  settledBeadY,
} from '../engine/geometry';
import {
  ROD_COUNT,
  PLACE_LABELS,
  type BeadId,
  type SorobanState,
  clickLowerBead,
  formatNumber,
  rodDigit,
  rodTitle,
  zeroState,
} from '../engine/soroban';
import {
  type Timeline,
  moveProgress,
  sampleTimeline,
} from '../engine/timeline';

export interface SorobanBoardProps {
  /** Playback mode: a timeline plus a clock sample. */
  timeline?: Timeline | null;
  clock?: number;
  /** Manual / static mode: an explicit bead state. */
  state?: SorobanState;
  interactive?: boolean;
  onRodChange?: (rod: number, digit: number) => void;
  /** Highlight a specific rod; defaults to the active playback step. */
  activeRod?: number | null;
  showGuides?: boolean;
  className?: string;
  ariaLabel?: string;
}

const BEAD_PATH =
  'M -28 0 C -24 -5.4 -17 -8.4 -11 -12 C -6 -16 6 -16 11 -12 C 17 -8.4 24 -5.4 28 0 C 24 5.4 17 8.4 11 12 C 6 16 -6 16 -11 12 C -17 8.4 -24 5.4 -28 0 Z';

const BEAD_GLOSS_PATH =
  'M -22 -2.6 C -19 -6.4 -14.5 -9.2 -9.2 -11.6 C -6.2 -12.8 -3.4 -10.6 -6 -8.8 C -11.4 -5.8 -15.8 -2.8 -18.6 0.8 C -20.4 2.4 -23 0.2 -22 -2.6 Z';

interface DragState {
  pointerId: number;
  rod: number;
  bead: BeadId;
  target: SVGGElement | null;
  startClientX: number;
  startClientY: number;
  startSvgY: number;
  startLower: number;
  upperGrabOffset: number;
  moved: boolean;
}

export function SorobanBoard({
  timeline = null,
  clock = 0,
  state,
  interactive = false,
  onRodChange,
  activeRod: activeRodProp,
  showGuides = false,
  className,
  ariaLabel,
}: SorobanBoardProps) {
  const rawId = useId();
  const uid = `sb${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const stateRef = useRef<SorobanState>(state ?? zeroState());
  const [focusRod, setFocusRod] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  const frame = timeline ? sampleTimeline(timeline, clock) : null;
  const baseState = frame ? frame.baseState : (state ?? zeroState());
  stateRef.current = baseState;
  const displayValue = frame ? frame.displayValue : stateValue(baseState);
  const activeStep = frame?.activeStep ?? null;
  const stepT = frame?.stepProgress ?? 0;
  const activeRod =
    activeRodProp !== undefined
      ? activeRodProp
      : activeStep
        ? activeStep.rod
        : interactive
          ? focusRod
          : null;

  // On narrow interactive layouts the board scrolls horizontally; start at the units side.
  useEffect(() => {
    if (!interactive) return;
    const scroller = scrollRef.current;
    if (scroller && scroller.scrollWidth > scroller.clientWidth) {
      scroller.scrollLeft = scroller.scrollWidth;
    }
  }, [interactive]);

  const computeSvgY = (clientY: number): number | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0) return null;
    return ((clientY - rect.top) * BOARD.width) / rect.width;
  };

  const emitChange = (rod: number, digit: number) => {
    const current = stateRef.current.rods[rod];
    if (!current) return;
    if (rodDigit(current) === digit) return;
    onRodChange?.(rod, digit);
  };

  const handleBeadPointerDown = (
    event: ReactPointerEvent<SVGGElement>,
    rod: number,
    bead: BeadId,
  ) => {
    if (!interactive) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const svgY = computeSvgY(event.clientY);
    if (svgY === null) return;
    const rodState = stateRef.current.rods[rod];
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      rod,
      bead,
      target: event.currentTarget,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startSvgY: svgY,
      startLower: rodState.lower,
      upperGrabOffset: svgY - settledBeadY(rodState, 'upper'),
      moved: false,
    };
    setFocusRod(rod);
  };

  const handleBeadPointerMove = (event: ReactPointerEvent<SVGGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startClientX;
    const dy = event.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (!drag.moved) {
      drag.moved = true;
      // While a bead is being dragged, follow the pointer without a trailing transition.
      setDragging(true);
    }
    const currentRod = stateRef.current.rods[drag.rod];
    const svgY = computeSvgY(event.clientY);
    if (svgY === null) return;

    if (drag.bead === 'upper') {
      const candidateCenter = svgY - drag.upperGrabOffset;
      const threshold = (BOARD.upperInactiveY + BOARD.upperActiveY) / 2;
      const nextUpper = candidateCenter > threshold;
      emitChange(drag.rod, (nextUpper ? 5 : 0) + currentRod.lower);
      return;
    }

    const deltaSvg = drag.startSvgY - svgY;
    const deltaBeads = deltaSvg / BOARD.lowerPitch;
    const nextLower = Math.min(4, Math.max(0, Math.round(drag.startLower + deltaBeads)));
    emitChange(drag.rod, (currentRod.upper ? 5 : 0) + nextLower);
  };

  const finishDrag = (event: ReactPointerEvent<SVGGElement>, cancelled: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    try {
      if (drag.target?.hasPointerCapture?.(event.pointerId)) {
        drag.target.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Pointer capture may already be gone.
    }
    if (cancelled || drag.moved) return;

    // A tap/click (no drag): apply the classic bead click rules.
    const currentRod = stateRef.current.rods[drag.rod];
    if (drag.bead === 'upper') {
      const nextUpper = !currentRod.upper;
      emitChange(drag.rod, (nextUpper ? 5 : 0) + currentRod.lower);
    } else {
      const index = lowerIndexOf(drag.bead);
      const nextLower = clickLowerBead(currentRod.lower, index);
      emitChange(drag.rod, (currentRod.upper ? 5 : 0) + nextLower);
    }
  };

  const handleBeadPointerUp = (event: ReactPointerEvent<SVGGElement>) => finishDrag(event, false);
  const handleBeadPointerCancel = (event: ReactPointerEvent<SVGGElement>) => finishDrag(event, true);
  const handleBeadLostCapture = (event: ReactPointerEvent<SVGGElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      setDragging(false);
    }
  };

  const handleRodKeyDown = (event: ReactKeyboardEvent<SVGGElement>, rod: number) => {
    if (!interactive) return;
    const current = stateRef.current.rods[rod];
    const digit = rodDigit(current);
    let next = digit;
    let handled = true;
    switch (event.key) {
      case 'ArrowUp':
      case 'ArrowRight':
        next = Math.min(9, digit + 1);
        break;
      case 'ArrowDown':
      case 'ArrowLeft':
        next = Math.max(0, digit - 1);
        break;
      case 'PageUp':
        next = Math.min(9, digit + 5);
        break;
      case 'PageDown':
        next = Math.max(0, digit - 5);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = 9;
        break;
      case 'Backspace':
      case 'Delete':
        next = 0;
        break;
      default:
        handled = false;
    }
    if (!handled) return;
    event.preventDefault();
    setFocusRod(rod);
    if (next !== digit) onRodChange?.(rod, next);
  };

  const rodItems = rodPositionsLeftToRight();
  const moveMap = new Map<BeadId, { from: 0 | 1; to: 0 | 1; index: number }>();
  if (activeStep) {
    activeStep.moves.forEach((move, index) => {
      moveMap.set(move.bead, { from: move.from, to: move.to, index });
    });
  }
  const passiveLabel =
    ariaLabel ??
    (interactive
      ? 'Interactive soroban. Click, drag, or use arrow keys on a focused rod to move beads.'
      : `Soroban showing ${formatNumber(displayValue)}`);

  return (
    <div
      className={`soroban-board ${interactive ? 'soroban-board--interactive' : ''} ${dragging ? 'is-dragging' : ''} ${className ?? ''}`}
    >
      <div className="soroban-board__scroll" ref={scrollRef}>
        <svg
          ref={svgRef}
          className="soroban-svg"
          viewBox={`0 0 ${BOARD.width} ${BOARD.height}`}
          role={interactive ? 'group' : 'img'}
          aria-label={passiveLabel}
          data-testid="soroban-svg"
          data-value={displayValue}
          data-active-rod={activeRod ?? ''}
        >
          <defs>
            <linearGradient id={`${uid}-frame-wood`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--wood-a)" />
              <stop offset="0.45" stopColor="var(--wood-b)" />
              <stop offset="1" stopColor="var(--wood-c)" />
            </linearGradient>
            <linearGradient id={`${uid}-frame-sheen`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
              <stop offset="0.35" stopColor="#fff" stopOpacity="0.02" />
              <stop offset="1" stopColor="#000" stopOpacity="0.16" />
            </linearGradient>
            <linearGradient id={`${uid}-bar-wood`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--wood-bar-a)" />
              <stop offset="0.5" stopColor="var(--wood-bar-b)" />
              <stop offset="1" stopColor="var(--wood-bar-c)" />
            </linearGradient>
            <linearGradient id={`${uid}-cavity`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--cavity-top)" />
              <stop offset="0.5" stopColor="var(--cavity-mid)" />
              <stop offset="1" stopColor="var(--cavity-bottom)" />
            </linearGradient>
            <radialGradient id={`${uid}-cavity-glow`} cx="50%" cy="42%" r="62%">
              <stop offset="0" stopColor="var(--cavity-glow)" stopOpacity="0.9" />
              <stop offset="1" stopColor="var(--cavity-glow)" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-inner-top`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--cavity-shadow)" stopOpacity="0.75" />
              <stop offset="1" stopColor="var(--cavity-shadow)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${uid}-inner-bottom`} x1="0" y1="1" x2="0" y2="0">
              <stop offset="0" stopColor="var(--cavity-shadow)" stopOpacity="0.5" />
              <stop offset="1" stopColor="var(--cavity-shadow)" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${uid}-rod`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="var(--rod-dark)" />
              <stop offset="0.42" stopColor="var(--rod-light)" />
              <stop offset="0.72" stopColor="var(--rod-mid)" />
              <stop offset="1" stopColor="var(--rod-dark)" />
            </linearGradient>
            <linearGradient id={`${uid}-bar-shadow`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#000" stopOpacity="0.45" />
              <stop offset="1" stopColor="#000" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`${uid}-bead-rest`} x1="0.1" y1="0" x2="0.2" y2="1">
              <stop offset="0" stopColor="var(--bead-hi)" />
              <stop offset="0.42" stopColor="var(--bead-mid)" />
              <stop offset="1" stopColor="var(--bead-dark)" />
            </linearGradient>
            <linearGradient id={`${uid}-bead-active`} x1="0.1" y1="0" x2="0.2" y2="1">
              <stop offset="0" stopColor="var(--bead-hi-active)" />
              <stop offset="0.42" stopColor="var(--bead-mid-active)" />
              <stop offset="1" stopColor="var(--bead-dark-active)" />
            </linearGradient>
            <linearGradient id={`${uid}-bead-gloss`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
              <stop offset="0.6" stopColor="#fff" stopOpacity="0.06" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <radialGradient id={`${uid}-label-halo`} cx="50%" cy="50%" r="50%">
              <stop offset="0" stopColor="var(--brass)" stopOpacity="0.28" />
              <stop offset="1" stopColor="var(--brass)" stopOpacity="0" />
            </radialGradient>
            <pattern id={`${uid}-grain`} width="260" height="76" patternUnits="userSpaceOnUse">
              <path
                d="M 0 13 C 42 5 74 21 116 13 S 194 7 260 15"
                fill="none"
                stroke="var(--wood-grain)"
                strokeWidth="1.4"
              />
              <path
                d="M 0 33 C 36 27 82 41 132 32 S 208 28 260 36"
                fill="none"
                stroke="var(--wood-grain)"
                strokeWidth="0.9"
              />
              <path
                d="M 0 56 C 48 48 86 67 140 56 S 214 50 260 58"
                fill="none"
                stroke="var(--wood-grain)"
                strokeWidth="1.2"
              />
              <path
                d="M 0 70 C 30 65 60 74 98 68 S 190 64 260 71"
                fill="none"
                stroke="var(--wood-grain)"
                strokeWidth="0.7"
              />
            </pattern>
            <clipPath id={`${uid}-cavity-clip`}>
              <rect
                x={BOARD.cavity.x}
                y={BOARD.cavity.y}
                width={BOARD.cavity.width}
                height={BOARD.cavity.height}
                rx={BOARD.cavity.radius}
              />
            </clipPath>
          </defs>

          {/* Wooden frame */}
          <g>
            <rect
              x={BOARD.frame.x}
              y={BOARD.frame.y}
              width={BOARD.frame.width}
              height={BOARD.frame.height}
              rx={BOARD.frame.radius}
              fill={`url(#${uid}-frame-wood)`}
              stroke="var(--wood-outline)"
              strokeWidth="2"
            />
            <rect
              x={BOARD.frame.x}
              y={BOARD.frame.y}
              width={BOARD.frame.width}
              height={BOARD.frame.height}
              rx={BOARD.frame.radius}
              fill={`url(#${uid}-grain)`}
              opacity="0.62"
            />
            <rect
              x={BOARD.frame.x}
              y={BOARD.frame.y}
              width={BOARD.frame.width}
              height={BOARD.frame.height}
              rx={BOARD.frame.radius}
              fill={`url(#${uid}-frame-sheen)`}
            />
            <rect
              x={BOARD.frame.x + 2.5}
              y={BOARD.frame.y + 2.5}
              width={BOARD.frame.width - 5}
              height={BOARD.frame.height - 5}
              rx={BOARD.frame.radius - 2.5}
              fill="none"
              stroke="var(--wood-edge)"
              strokeWidth="1.4"
              opacity="0.8"
            />
            {/* Mitre seams on the frame corners */}
            <g stroke="var(--wood-seam)" strokeWidth="1.4" opacity="0.45" fill="none">
              <path d="M 38 34 L 58 54 M 1122 34 L 1102 54 M 38 586 L 58 566 M 1122 586 L 1102 566" />
            </g>
            {/* Top rail relief */}
            <rect
              x={BOARD.cavity.x - 8}
              y={BOARD.cavity.y - 8}
              width={BOARD.cavity.width + 16}
              height={BOARD.cavity.height + 16}
              rx={BOARD.cavity.radius + 6}
              fill="none"
              stroke="var(--wood-seam)"
              strokeWidth="2"
              opacity="0.55"
            />
          </g>

          {/* Cavity */}
          <g>
            <rect
              x={BOARD.cavity.x}
              y={BOARD.cavity.y}
              width={BOARD.cavity.width}
              height={BOARD.cavity.height}
              rx={BOARD.cavity.radius}
              fill={`url(#${uid}-cavity)`}
            />
            <g clipPath={`url(#${uid}-cavity-clip)`}>
              <rect
                x={BOARD.cavity.x}
                y={BOARD.cavity.y}
                width={BOARD.cavity.width}
                height={BOARD.cavity.height}
                fill={`url(#${uid}-cavity-glow)`}
              />
              <rect
                x={BOARD.cavity.x}
                y={BOARD.cavity.y}
                width={BOARD.cavity.width}
                height={32}
                fill={`url(#${uid}-inner-top)`}
              />
              <rect
                x={BOARD.cavity.x}
                y={BOARD.cavity.y + BOARD.cavity.height - 28}
                width={BOARD.cavity.width}
                height={28}
                fill={`url(#${uid}-inner-bottom)`}
              />
            </g>
            <rect
              x={BOARD.cavity.x}
              y={BOARD.cavity.y}
              width={BOARD.cavity.width}
              height={BOARD.cavity.height}
              rx={BOARD.cavity.radius}
              fill="none"
              stroke="var(--cavity-rim)"
              strokeWidth="2.4"
            />
          </g>

          {/* Rods */}
          <g>
            {rodItems.map(({ rod, x }) => (
              <g key={`rod-art-${rod}`}>
                <line
                  x1={x}
                  y1={BOARD.rodTop}
                  x2={x}
                  y2={BOARD.rodBottom}
                  stroke="var(--rod-shadow)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  opacity="0.6"
                />
                <rect
                  x={x - 2.4}
                  y={BOARD.rodTop}
                  width="4.8"
                  height={BOARD.rodBottom - BOARD.rodTop}
                  rx="2.4"
                  fill={`url(#${uid}-rod)`}
                />
              </g>
            ))}
          </g>

          {/* Active rod highlight */}
          {activeRod !== null && activeRod >= 0 && activeRod < ROD_COUNT && (
            <g key={`focus-${activeRod}`} className="rod-highlight" aria-hidden="true">
              <rect
                x={rodX(activeRod) - 33}
                y={BOARD.bar.y + BOARD.bar.height + 5}
                width="66"
                height={BOARD.cavity.y + BOARD.cavity.height - (BOARD.bar.y + BOARD.bar.height) - 15}
                rx="30"
                fill="var(--accent)"
                opacity="0.085"
              />
              <rect
                x={rodX(activeRod) - 31}
                y={BOARD.upperInactiveY - 22}
                width="62"
                height="46"
                rx="18"
                fill="var(--accent)"
                opacity="0.055"
              />
              <circle cx={rodX(activeRod)} cy={BOARD.bar.y + BOARD.bar.height / 2} r="6.5" fill="var(--accent)" opacity="0.22" />
              <circle cx={rodX(activeRod)} cy={BOARD.bar.y + BOARD.bar.height / 2} r="3.4" fill="var(--accent)" />
            </g>
          )}

          {/* Rods, beads and interaction targets */}
          {rodItems.map(({ rod, x }) => {
            const rodState = baseState.rods[rod];
            const digit = rodDigit(rodState);
            const isStepRod = activeStep?.rod === rod;
            return (
              <g
                key={`rod-unit-${rod}`}
                className={`rod-unit ${interactive ? 'rod-unit--interactive' : ''}`}
                data-rod={rod}
                data-digit={digit}
                role={interactive ? 'slider' : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-label={interactive ? `${rodTitle(rod)} rod` : undefined}
                aria-valuemin={interactive ? 0 : undefined}
                aria-valuemax={interactive ? 9 : undefined}
                aria-valuenow={interactive ? digit : undefined}
                aria-valuetext={interactive ? `${digit} on the ${rodTitle(rod)} rod` : undefined}
                aria-orientation={interactive ? 'vertical' : undefined}
                onKeyDown={(event) => handleRodKeyDown(event, rod)}
                onFocus={() => {
                  if (interactive) setFocusRod(rod);
                }}
                onBlur={() => {
                  setFocusRod((current) => (current === rod ? null : current));
                }}
              >
                <rect
                  className="rod-focus-ring"
                  x={x - 36}
                  y={BOARD.cavity.y + 8}
                  width="72"
                  height={BOARD.cavity.height - 16}
                  rx="26"
                  fill="none"
                  stroke="var(--gold)"
                  strokeWidth="2.5"
                  strokeDasharray="6 6"
                  opacity="0"
                />
                {ALL_BEAD_IDS.map((bead) => {
                  const moving = isStepRod ? moveMap.get(bead) : undefined;
                  let y: number;
                  if (moving && activeStep) {
                    const fromY = beadY(bead, moving.from === 1);
                    const toY = beadY(bead, moving.to === 1);
                    const progress = moveProgress(moving.index, activeStep.moves.length, stepT);
                    y = lerp(fromY, toY, progress);
                  } else {
                    y = settledBeadY(rodState, bead);
                  }
                  const active = isBeadActive(rodState, bead);
                  const isUpper = bead === 'upper';
                  const hitHeight = isUpper ? 48 : BOARD.lowerPitch;
                  return (
                    <g
                      key={`${rod}-${bead}`}
                      className={`bead ${active ? 'bead--active' : ''} ${isUpper ? 'bead--upper' : 'bead--lower'} ${interactive ? 'bead--interactive' : ''}`}
                      style={{ transform: `translate(${x}px, ${y.toFixed(3)}px)` }}
                      data-bead={`${rod}:${bead}`}
                      data-active={active ? '1' : '0'}
                      onPointerDown={
                        interactive
                          ? (event) => handleBeadPointerDown(event, rod, bead)
                          : undefined
                      }
                      onPointerMove={interactive ? handleBeadPointerMove : undefined}
                      onPointerUp={interactive ? handleBeadPointerUp : undefined}
                      onPointerCancel={interactive ? handleBeadPointerCancel : undefined}
                      onLostPointerCapture={interactive ? handleBeadLostCapture : undefined}
                    >
                      <path
                        d={BEAD_PATH}
                        transform="translate(0 4.6)"
                        fill="var(--bead-cast-shadow)"
                        opacity="0.42"
                      />
                      <path
                        d={BEAD_PATH}
                        fill={`url(#${uid}-bead-${active ? 'active' : 'rest'})`}
                        stroke={active ? 'var(--bead-rim-active)' : 'var(--bead-rim)'}
                        strokeWidth={active ? 1.6 : 1.2}
                      />
                      <path d={BEAD_GLOSS_PATH} fill={`url(#${uid}-bead-gloss)`} opacity="0.62" />
                      <ellipse
                        cx="-11.5"
                        cy="-6.2"
                        rx="8"
                        ry="2.2"
                        fill="#fff"
                        opacity="0.24"
                        transform="rotate(-24 -11.5 -6.2)"
                      />
                      <path
                        d="M -18 4.3 Q 0 9.6 18 4.3"
                        fill="none"
                        stroke="var(--bead-engrave)"
                        strokeWidth="1.1"
                        opacity="0.3"
                        strokeLinecap="round"
                      />
                      <path
                        d="M -20 -3.4 Q -15 -8.6 -7 -11.3"
                        fill="none"
                        stroke="var(--bead-rim)"
                        strokeWidth="1.15"
                        opacity="0.5"
                        strokeLinecap="round"
                      />
                      {interactive && (
                        <rect
                          className="bead-hit"
                          x="-32"
                          y={-hitHeight / 2}
                          width="64"
                          height={hitHeight}
                          rx="12"
                          fill="transparent"
                        />
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Reckoning bar */}
          <g>
            <rect
              x={BOARD.bar.x + 4}
              y={BOARD.bar.y + BOARD.bar.height - 2}
              width={BOARD.bar.width - 8}
              height="16"
              rx="8"
              fill={`url(#${uid}-bar-shadow)`}
              opacity="0.55"
            />
            <rect
              x={BOARD.bar.x}
              y={BOARD.bar.y}
              width={BOARD.bar.width}
              height={BOARD.bar.height}
              rx={BOARD.bar.radius}
              fill={`url(#${uid}-bar-wood)`}
              stroke="var(--wood-bar-outline)"
              strokeWidth="1.6"
            />
            <rect
              x={BOARD.bar.x + 4}
              y={BOARD.bar.y + 2.2}
              width={BOARD.bar.width - 8}
              height="2.6"
              rx="1.3"
              fill="var(--wood-bar-highlight)"
              opacity="0.55"
            />
            <rect
              x={BOARD.bar.x + 4}
              y={BOARD.bar.y + BOARD.bar.height - 5}
              width={BOARD.bar.width - 8}
              height="2.4"
              rx="1.2"
              fill="var(--wood-bar-lowlight)"
              opacity="0.6"
            />
            <g>
              {UNIT_DOT_RODS.map((rod) => (
                <g key={`dot-${rod}`}>
                  {rod === 0 && (
                    <circle
                      cx={rodX(0)}
                      cy={BOARD.bar.y + BOARD.bar.height / 2}
                      r="11"
                      fill={`url(#${uid}-label-halo)`}
                    />
                  )}
                  <circle
                    cx={rodX(rod)}
                    cy={BOARD.bar.y + BOARD.bar.height / 2}
                    r={rod === 0 ? 3.5 : 2.7}
                    fill="var(--brass)"
                    stroke="var(--brass-shadow)"
                    strokeWidth="0.8"
                  />
                  <circle
                    cx={rodX(rod) - 0.8}
                    cy={BOARD.bar.y + BOARD.bar.height / 2 - 0.9}
                    r="0.9"
                    fill="var(--brass-highlight)"
                  />
                </g>
              ))}
            </g>
          </g>

          {/* Place-value labels engraved on the lower rail */}
          <g>
            {rodItems.map(({ rod, x }) => (
              <text
                key={`label-${rod}`}
                x={x}
                y={BOARD.labelY}
                textAnchor="middle"
                className={`place-label ${activeRod === rod ? 'place-label--active' : ''}`}
              >
                {PLACE_LABELS[rod] ?? `10^${rod}`}
              </text>
            ))}
          </g>

          {/* Lesson 1 anatomy callouts */}
          {showGuides && (
            <g className="board-callouts" aria-hidden="true">
              <g>
                <path d="M 160 98 L 137 101" stroke="var(--gold)" strokeWidth="1.6" strokeLinecap="round" />
                <circle cx="132" cy="101.4" r="3.4" fill="var(--gold)" />
                <rect x="160" y="82" width="160" height="32" rx="10" fill="var(--callout-bg)" stroke="var(--callout-border)" strokeWidth="1.2" />
                <text x="174" y="103" className="callout-text">Upper bead = 5</text>
              </g>
              <g>
                <path d="M 270 195 L 352 222" stroke="var(--gold)" strokeWidth="1.6" strokeLinecap="round" />
                <circle cx="354.5" cy="223" r="3.4" fill="var(--gold)" />
                <rect x="160" y="164" width="156" height="32" rx="10" fill="var(--callout-bg)" stroke="var(--callout-border)" strokeWidth="1.2" />
                <text x="174" y="185" className="callout-text">Reckoning bar</text>
              </g>
              <g>
                <path d="M 160 486 L 137 483" stroke="var(--gold)" strokeWidth="1.6" strokeLinecap="round" />
                <circle cx="132" cy="482.6" r="3.4" fill="var(--gold)" />
                <rect x="160" y="470" width="202" height="32" rx="10" fill="var(--callout-bg)" stroke="var(--callout-border)" strokeWidth="1.2" />
                <text x="174" y="491" className="callout-text">Lower beads = 1 each</text>
              </g>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

function stateValue(state: SorobanState): number {
  let value = 0;
  for (let rod = state.rods.length - 1; rod >= 0; rod -= 1) {
    value = value * 10 + rodDigit(state.rods[rod]);
  }
  return value;
}
