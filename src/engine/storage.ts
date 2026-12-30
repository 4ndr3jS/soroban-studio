import { LESSONS } from '../data/lessons';
import { DEFAULT_FLASH_CONFIG, clampFlashConfig, type FlashConfig } from './flash';
import { parseExpression } from './timeline';
import type { Attempt } from './stats';

export type ThemeName = 'dark' | 'light';

export const STORAGE_KEYS = {
  theme: 'soroban.theme.v1',
  guided: 'soroban.guided.v1',
  flashConfig: 'soroban.flash.config.v1',
  attempts: 'soroban.stats.attempts.v1',
  lessons: 'soroban.lessons.v1',
} as const;

export const DEFAULT_EXPRESSION = '27 + 16 + 38 - 12';
export const MAX_STORED_ATTEMPTS = 5000;
export const SPEED_OPTIONS = [0.5, 1, 1.5, 2] as const;

export interface GuidedSettings {
  expression: string;
  speed: number;
  slowMo: boolean;
}

export interface LessonProgress {
  completed: string[];
  lastLessonId: string;
}

export const DEFAULT_GUIDED_SETTINGS: GuidedSettings = {
  expression: DEFAULT_EXPRESSION,
  speed: 1,
  slowMo: false,
};

export const DEFAULT_LESSON_PROGRESS: LessonProgress = {
  completed: [],
  lastLessonId: 'anatomy',
};

function hasStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function readJson(key: string): unknown {
  if (!hasStorage()) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable or full (private mode). Persistence is best-effort.
  }
}

export function loadTheme(): ThemeName {
  if (!hasStorage()) return 'dark';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.theme);
    return raw === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveTheme(theme: ThemeName): void {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.theme, theme);
  } catch {
    // ignore
  }
}

export function loadGuidedSettings(): GuidedSettings {
  const raw = readJson(STORAGE_KEYS.guided);
  const fallback = { ...DEFAULT_GUIDED_SETTINGS };
  if (!raw || typeof raw !== 'object') return fallback;
  const record = raw as Record<string, unknown>;
  let expression = fallback.expression;
  if (typeof record.expression === 'string') {
    const parsed = parseExpression(record.expression);
    if (parsed.ok) expression = parsed.text;
  }
  const rawSpeed = typeof record.speed === 'number' ? record.speed : fallback.speed;
  const speed = (SPEED_OPTIONS as readonly number[]).includes(rawSpeed) ? rawSpeed : fallback.speed;
  const slowMo = typeof record.slowMo === 'boolean' ? record.slowMo : fallback.slowMo;
  return { expression, speed, slowMo };
}

export function saveGuidedSettings(settings: GuidedSettings): void {
  writeJson(STORAGE_KEYS.guided, {
    expression: settings.expression,
    speed: settings.speed,
    slowMo: settings.slowMo,
  });
}

export function loadFlashConfig(): FlashConfig {
  const raw = readJson(STORAGE_KEYS.flashConfig);
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_FLASH_CONFIG };
  const record = raw as Record<string, unknown>;
  const merged: FlashConfig = {
    presetId: typeof record.presetId === 'string' ? record.presetId : DEFAULT_FLASH_CONFIG.presetId,
    digits: typeof record.digits === 'number' ? record.digits : DEFAULT_FLASH_CONFIG.digits,
    count: typeof record.count === 'number' ? record.count : DEFAULT_FLASH_CONFIG.count,
    visibleMs: typeof record.visibleMs === 'number' ? record.visibleMs : DEFAULT_FLASH_CONFIG.visibleMs,
    gapMs: typeof record.gapMs === 'number' ? record.gapMs : DEFAULT_FLASH_CONFIG.gapMs,
    operations: record.operations === 'mixed' ? 'mixed' : 'add',
    rounds: typeof record.rounds === 'number' ? record.rounds : DEFAULT_FLASH_CONFIG.rounds,
    sorobanMode: record.sorobanMode === 'demo' ? 'demo' : 'challenge',
  };
  return clampFlashConfig(merged);
}

export function saveFlashConfig(config: FlashConfig): void {
  writeJson(STORAGE_KEYS.flashConfig, config);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isAttempt(value: unknown): value is Attempt {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.timestamp === 'number' &&
    Number.isFinite(value.timestamp) &&
    typeof value.digits === 'number' &&
    typeof value.count === 'number' &&
    (value.operations === 'add' || value.operations === 'mixed') &&
    typeof value.visibleMs === 'number' &&
    typeof value.gapMs === 'number' &&
    (value.sorobanMode === 'challenge' || value.sorobanMode === 'demo') &&
    typeof value.correct === 'boolean' &&
    typeof value.answer === 'number' &&
    typeof value.expected === 'number' &&
    typeof value.responseMs === 'number' &&
    Number.isFinite(value.responseMs) &&
    value.responseMs >= 0
  );
}

export function loadAttempts(): Attempt[] {
  const raw = readJson(STORAGE_KEYS.attempts);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isAttempt)
    .slice(-MAX_STORED_ATTEMPTS)
    .map((attempt) => ({
      id: attempt.id,
      timestamp: attempt.timestamp,
      digits: Math.min(10, Math.max(1, Math.round(attempt.digits))),
      count: Math.min(20, Math.max(2, Math.round(attempt.count))),
      operations: attempt.operations,
      visibleMs: attempt.visibleMs,
      gapMs: attempt.gapMs,
      sorobanMode: attempt.sorobanMode,
      correct: attempt.correct,
      answer: attempt.answer,
      expected: attempt.expected,
      responseMs: attempt.responseMs,
    }));
}

export function saveAttempts(attempts: readonly Attempt[]): void {
  writeJson(STORAGE_KEYS.attempts, attempts.slice(-MAX_STORED_ATTEMPTS));
}

export function loadLessonProgress(): LessonProgress {
  const validIds = new Set(LESSONS.map((lesson) => lesson.id));
  const raw = readJson(STORAGE_KEYS.lessons);
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LESSON_PROGRESS, completed: [] };
  const record = raw as Record<string, unknown>;
  const completed = Array.isArray(record.completed)
    ? Array.from(
        new Set(
          record.completed.filter(
            (item): item is string => typeof item === 'string' && validIds.has(item),
          ),
        ),
      )
    : [];
  const storedLast = typeof record.lastLessonId === 'string' && validIds.has(record.lastLessonId)
    ? record.lastLessonId
    : DEFAULT_LESSON_PROGRESS.lastLessonId;
  return { completed, lastLessonId: storedLast };
}

export function saveLessonProgress(progress: LessonProgress): void {
  writeJson(STORAGE_KEYS.lessons, {
    completed: Array.from(new Set(progress.completed)),
    lastLessonId: progress.lastLessonId,
  });
}

/** Read theme synchronously before the first paint (called from main.tsx). */
export function applyInitialTheme(): ThemeName {
  const theme = loadTheme();
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme;
  }
  return theme;
}
