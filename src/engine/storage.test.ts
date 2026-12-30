import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_EXPRESSION,
  DEFAULT_GUIDED_SETTINGS,
  DEFAULT_LESSON_PROGRESS,
  MAX_STORED_ATTEMPTS,
  STORAGE_KEYS,
  loadAttempts,
  loadFlashConfig,
  loadGuidedSettings,
  loadLessonProgress,
  loadTheme,
  saveAttempts,
  saveFlashConfig,
  saveGuidedSettings,
  saveLessonProgress,
  saveTheme,
} from './storage';
import { DEFAULT_FLASH_CONFIG, type FlashConfig } from './flash';
import type { Attempt } from './stats';

function createStorage() {
  const data = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => Array.from(data.keys())[index] ?? null,
    removeItem: (key) => {
      data.delete(key);
    },
    setItem: (key, value) => {
      data.set(key, String(value));
    },
  };
  return { data, storage };
}

let fake: ReturnType<typeof createStorage>;

beforeEach(() => {
  fake = createStorage();
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fake.storage },
    configurable: true,
    writable: true,
  });
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'window');
});

function attempt(overrides: Partial<Attempt> = {}): Attempt {
  return {
    id: 'a1',
    timestamp: 1_800_000_000_000,
    digits: 3,
    count: 8,
    operations: 'mixed',
    visibleMs: 550,
    gapMs: 150,
    sorobanMode: 'challenge',
    correct: true,
    answer: 42,
    expected: 42,
    responseMs: 4200,
    ...overrides,
  };
}

describe('local persistence', () => {
  it('falls back to defaults when storage is empty', () => {
    expect(loadTheme()).toBe('dark');
    expect(loadGuidedSettings()).toEqual(DEFAULT_GUIDED_SETTINGS);
    expect(loadFlashConfig()).toEqual(DEFAULT_FLASH_CONFIG);
    expect(loadAttempts()).toEqual([]);
    expect(loadLessonProgress()).toEqual({ ...DEFAULT_LESSON_PROGRESS, completed: [] });
  });

  it('survives corrupted JSON and throwing storage', () => {
    fake.storage.setItem(STORAGE_KEYS.guided, '{not json');
    fake.storage.setItem(STORAGE_KEYS.flashConfig, '[1,2,3]');
    fake.storage.setItem(STORAGE_KEYS.attempts, '"oops"');
    fake.storage.setItem(STORAGE_KEYS.lessons, 'null');
    expect(loadGuidedSettings()).toEqual(DEFAULT_GUIDED_SETTINGS);
    expect(loadFlashConfig()).toEqual(DEFAULT_FLASH_CONFIG);
    expect(loadAttempts()).toEqual([]);
    expect(loadLessonProgress().completed).toEqual([]);

    Object.defineProperty(globalThis, 'window', {
      value: {
        localStorage: {
          getItem: () => {
            throw new Error('blocked');
          },
          setItem: () => {
            throw new Error('quota');
          },
        },
      },
      configurable: true,
    });
    expect(loadTheme()).toBe('dark');
    expect(loadGuidedSettings()).toEqual(DEFAULT_GUIDED_SETTINGS);
    expect(() => saveAttempts([attempt()])).not.toThrow();
  });

  it('round-trips the theme', () => {
    saveTheme('light');
    expect(fake.storage.getItem(STORAGE_KEYS.theme)).toBe('light');
    expect(loadTheme()).toBe('light');
    saveTheme('dark');
    expect(loadTheme()).toBe('dark');
    fake.storage.setItem(STORAGE_KEYS.theme, 'sepia');
    expect(loadTheme()).toBe('dark');
  });

  it('normalizes and round-trips guided settings', () => {
    saveGuidedSettings({ expression: '100 - 1', speed: 2, slowMo: true });
    expect(loadGuidedSettings()).toEqual({ expression: '100 - 1', speed: 2, slowMo: true });

    fake.storage.setItem(
      STORAGE_KEYS.guided,
      JSON.stringify({ expression: '10 - 20', speed: 99, slowMo: 'yes' }),
    );
    expect(loadGuidedSettings()).toEqual({
      expression: DEFAULT_EXPRESSION,
      speed: 1,
      slowMo: false,
    });

    fake.storage.setItem(
      STORAGE_KEYS.guided,
      JSON.stringify({ expression: '27 − 16', speed: 0.5, slowMo: false }),
    );
    expect(loadGuidedSettings()).toEqual({ expression: '27 - 16', speed: 0.5, slowMo: false });
  });

  it('clamps stored flash configs and recomputes the preset id', () => {
    saveFlashConfig({ ...DEFAULT_FLASH_CONFIG, presetId: 'beginner' });
    expect(loadFlashConfig()).toEqual(DEFAULT_FLASH_CONFIG);

    const custom: FlashConfig = {
      presetId: 'custom',
      digits: 4,
      count: 12,
      visibleMs: 420,
      gapMs: 90,
      operations: 'mixed',
      rounds: 7,
      sorobanMode: 'demo',
    };
    saveFlashConfig(custom);
    expect(loadFlashConfig()).toEqual(custom);

    fake.storage.setItem(
      STORAGE_KEYS.flashConfig,
      JSON.stringify({ ...custom, digits: 99, rounds: 0, operations: 'bogus', sorobanMode: 'bogus' }),
    );
    const clamped = loadFlashConfig();
    expect(clamped.digits).toBe(10);
    expect(clamped.rounds).toBe(1);
    expect(clamped.operations).toBe('add');
    expect(clamped.sorobanMode).toBe('challenge');
    expect(clamped.presetId).toBe('custom');
  });

  it('persists attempts and filters corrupted records', () => {
    const valid = [
      attempt({ id: 'one', timestamp: 1000 }),
      attempt({ id: 'two', timestamp: 2000, correct: false, answer: 41 }),
    ];
    saveAttempts(valid);
    expect(loadAttempts()).toEqual(valid);

    fake.storage.setItem(
      STORAGE_KEYS.attempts,
      JSON.stringify([
        valid[0],
        { id: 'bad-number', timestamp: 123 },
        { ...valid[1], correct: 'yes' },
        { ...valid[1], responseMs: -5 },
        valid[1],
      ]),
    );
    expect(loadAttempts()).toEqual(valid);
  });

  it('caps stored attempts at the storage limit', () => {
    const many = Array.from({ length: MAX_STORED_ATTEMPTS + 25 }, (_, index) =>
      attempt({ id: `a-${index}`, timestamp: 1000 + index }),
    );
    saveAttempts(many);
    const loaded = loadAttempts();
    expect(loaded).toHaveLength(MAX_STORED_ATTEMPTS);
    expect(loaded[0].id).toBe('a-25');
    expect(loaded[loaded.length - 1].id).toBe(`a-${MAX_STORED_ATTEMPTS + 24}`);
  });

  it('persists lesson progress, removes unknown ids, and deduplicates', () => {
    saveLessonProgress({ completed: ['anatomy', 'digits', 'anatomy'], lastLessonId: 'digits' });
    expect(loadLessonProgress()).toEqual({ completed: ['anatomy', 'digits'], lastLessonId: 'digits' });

    fake.storage.setItem(
      STORAGE_KEYS.lessons,
      JSON.stringify({
        completed: ['anatomy', 'ghost-lesson', 42, 'carrying'],
        lastLessonId: 'ghost-lesson',
      }),
    );
    expect(loadLessonProgress()).toEqual({
      completed: ['anatomy', 'carrying'],
      lastLessonId: DEFAULT_LESSON_PROGRESS.lastLessonId,
    });
  });
});
