import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clamp01,
  easeInOutCubic,
  sampleTimeline,
  type Timeline,
  type TimelineFrame,
} from '../engine/timeline';

export type TransportState = 'paused' | 'playing' | 'tween';

export interface TimelinePlayer {
  timeline: Timeline | null;
  clock: number;
  frame: TimelineFrame | null;
  transport: TransportState;
  isPlaying: boolean;
  isTweening: boolean;
  isAtStart: boolean;
  isAtEnd: boolean;
  speed: number;
  slowMo: boolean;
  effectiveSpeed: number;
  loadTimeline: (timeline: Timeline, options?: { autoplay?: boolean }) => void;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  restart: () => void;
  stepForward: () => void;
  stepBackward: () => void;
  jumpToOperation: (operationIndex: number) => void;
  tweenToClock: (target: number, durationMs?: number) => void;
  setSpeed: (speed: number) => void;
  setSlowMo: (enabled: boolean) => void;
}

interface TweenState {
  from: number;
  to: number;
  start: number;
  duration: number;
}

export interface TimelinePlayerOptions {
  initialSpeed?: number;
  initialSlowMo?: boolean;
  /** Playback rate used when slow-motion mode is enabled. */
  slowMoRate?: number;
}

/**
 * Time-based transport for a Timeline.
 *
 * Clock time advances at `effectiveSpeed` milliseconds of timeline per real
 * millisecond. Rendered bead positions and the numeric readout are both pure
 * functions of the clock, so pause, slow motion, stepping forward/backward and
 * scrubbing can never desynchronise the value from the bead mechanics.
 */
export function useTimelinePlayer(
  initialTimeline: Timeline | null,
  options: TimelinePlayerOptions = {},
): TimelinePlayer {
  const slowMoRate = options.slowMoRate ?? 0.3;
  const [timeline, setTimeline] = useState<Timeline | null>(initialTimeline);
  const timelineRef = useRef<Timeline | null>(initialTimeline);
  const [clock, setClockState] = useState(0);
  const clockRef = useRef(0);
  const [transport, setTransportState] = useState<TransportState>('paused');
  const transportRef = useRef<TransportState>('paused');
  const [speed, setSpeedState] = useState(options.initialSpeed ?? 1);
  const [slowMo, setSlowMoState] = useState(options.initialSlowMo ?? false);
  const effectiveSpeed = slowMo ? slowMoRate : speed;
  const speedRef = useRef(effectiveSpeed);
  const tweenRef = useRef<TweenState | null>(null);

  useEffect(() => {
    speedRef.current = effectiveSpeed;
  }, [effectiveSpeed]);

  const setClock = useCallback((next: number) => {
    clockRef.current = next;
    setClockState(next);
  }, []);

  const setTransport = useCallback((next: TransportState) => {
    transportRef.current = next;
    setTransportState(next);
  }, []);

  useEffect(() => {
    if (transport === 'paused') return undefined;
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const tl = timelineRef.current;
      const mode = transportRef.current;
      if (!tl || mode === 'paused') return;
      const dt = Math.min(64, Math.max(0, now - last));
      last = now;

      if (mode === 'playing') {
        const next = clockRef.current + dt * speedRef.current;
        if (next >= tl.totalMs) {
          setClock(tl.totalMs);
          setTransport('paused');
          return;
        }
        setClock(next);
      } else {
        const tween = tweenRef.current;
        if (!tween) {
          setTransport('paused');
          return;
        }
        const progress = tween.duration <= 0 ? 1 : clamp01((now - tween.start) / tween.duration);
        const next = tween.from + (tween.to - tween.from) * easeInOutCubic(progress);
        if (progress >= 1) {
          const target = tween.to;
          tweenRef.current = null;
          setClock(target);
          setTransport('paused');
          return;
        }
        setClock(next);
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [transport, setClock, setTransport]);

  const loadTimeline = useCallback(
    (nextTimeline: Timeline, loadOptions: { autoplay?: boolean } = {}) => {
      timelineRef.current = nextTimeline;
      setTimeline(nextTimeline);
      tweenRef.current = null;
      setClock(0);
      if (nextTimeline.totalMs <= 0) {
        setTransport('paused');
        return;
      }
      setTransport(loadOptions.autoplay ? 'playing' : 'paused');
    },
    [setClock, setTransport],
  );

  const play = useCallback(() => {
    const tl = timelineRef.current;
    if (!tl || tl.totalMs <= 0) return;
    tweenRef.current = null;
    if (clockRef.current >= tl.totalMs - 0.01) {
      setClock(0);
    }
    setTransport('playing');
  }, [setClock, setTransport]);

  const pause = useCallback(() => {
    if (transportRef.current === 'paused') return;
    tweenRef.current = null;
    setTransport('paused');
  }, [setTransport]);

  const togglePlay = useCallback(() => {
    if (transportRef.current === 'playing') pause();
    else play();
  }, [pause, play]);

  const restart = useCallback(() => {
    const tl = timelineRef.current;
    if (!tl || tl.totalMs <= 0) {
      setClock(0);
      setTransport('paused');
      return;
    }
    tweenRef.current = null;
    setClock(0);
    setTransport('playing');
  }, [setClock, setTransport]);

  const tweenTo = useCallback(
    (target: number, durationMs?: number) => {
      const tl = timelineRef.current;
      if (!tl) return;
      const clampedTarget = Math.min(tl.totalMs, Math.max(0, target));
      const from = clockRef.current;
      const delta = Math.abs(clampedTarget - from);
      if (delta < 0.05) {
        tweenRef.current = null;
        setTransport('paused');
        return;
      }
      const duration =
        durationMs ?? Math.min(900, Math.max(180, (delta / Math.max(0.25, speedRef.current)) * 0.4));
      tweenRef.current = {
        from,
        to: clampedTarget,
        start: performance.now(),
        duration: Math.max(0, duration),
      };
      setTransport('tween');
    },
    [setTransport],
  );

  const stepForward = useCallback(() => {
    const tl = timelineRef.current;
    if (!tl || tl.steps.length === 0) return;
    const current = clockRef.current;
    const step = tl.steps.find((candidate) => candidate.endMs > current + 0.02);
    if (!step) {
      setTransport('paused');
      return;
    }
    const delta = Math.max(1, step.endMs - current);
    tweenTo(step.endMs, Math.max(140, delta / Math.max(0.05, speedRef.current)));
  }, [setTransport, tweenTo]);

  const stepBackward = useCallback(() => {
    const tl = timelineRef.current;
    if (!tl || tl.steps.length === 0) return;
    const current = clockRef.current;
    if (current <= 0.02) return;
    let target = 0;
    if (current >= tl.totalMs - 0.02) {
      // At the end, rewind the final bead step.
      target = tl.steps[tl.steps.length - 1].startMs;
    } else {
      const active = tl.steps.find((candidate) => candidate.endMs > current + 0.02);
      if (active && current > active.startMs + 0.02) {
        target = active.startMs;
      } else if (active && active.id > 0) {
        target = tl.steps[active.id - 1].startMs;
      } else {
        target = 0;
      }
    }
    const delta = Math.max(1, current - target);
    tweenTo(target, Math.max(140, delta / Math.max(0.05, speedRef.current)));
  }, [tweenTo]);

  const jumpToOperation = useCallback(
    (operationIndex: number) => {
      const tl = timelineRef.current;
      const operation = tl?.operations[operationIndex];
      if (!tl || !operation) return;
      const delta = Math.abs(clockRef.current - operation.startMs);
      const duration = Math.min(900, Math.max(180, (delta / Math.max(0.4, speedRef.current)) * 0.42));
      tweenTo(operation.startMs, duration);
    },
    [tweenTo],
  );

  const tweenToClock = useCallback(
    (target: number, durationMs?: number) => {
      tweenTo(target, durationMs);
    },
    [tweenTo],
  );

  const setSpeed = useCallback((nextSpeed: number) => {
    if (!Number.isFinite(nextSpeed) || nextSpeed <= 0) return;
    setSpeedState(nextSpeed);
  }, []);

  const setSlowMo = useCallback((enabled: boolean) => {
    setSlowMoState(enabled);
  }, []);

  const frame = useMemo(() => {
    if (!timeline) return null;
    return sampleTimeline(timeline, clock);
  }, [timeline, clock]);

  return {
    timeline,
    clock,
    frame,
    transport,
    isPlaying: transport === 'playing',
    isTweening: transport === 'tween',
    isAtStart: clock <= 0.02,
    isAtEnd: timeline ? clock >= timeline.totalMs - 0.02 : true,
    speed,
    slowMo,
    effectiveSpeed,
    loadTimeline,
    play,
    pause,
    togglePlay,
    restart,
    stepForward,
    stepBackward,
    jumpToOperation,
    tweenToClock,
    setSpeed,
    setSlowMo,
  };
}
