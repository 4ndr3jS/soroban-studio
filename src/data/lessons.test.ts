import { describe, expect, it } from 'vitest';
import { LESSONS, getLesson, nextLessonId, previousLessonId } from './lessons';
import { buildExpressionTimeline, parseExpression } from '../engine/timeline';
import { MAX_VALUE } from '../engine/soroban';

describe('lesson curriculum', () => {
  it('has nine uniquely identified lessons in order', () => {
    expect(LESSONS).toHaveLength(9);
    expect(new Set(LESSONS.map((lesson) => lesson.id)).size).toBe(9);
    expect(LESSONS.map((lesson) => lesson.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(LESSONS[0].id).toBe('anatomy');
    expect(LESSONS[LESSONS.length - 1].id).toBe('speed');
  });

  it('covers every required topic', () => {
    const text = LESSONS.map((lesson) => `${lesson.title} ${lesson.kicker} ${lesson.summary} ${JSON.stringify(lesson.blocks)}`).join(' ').toLowerCase();
    for (const keyword of [
      'bead', 'place value', 'zero', 'addition', 'subtraction', 'friend of 5', 'friend of 10',
      'carry', 'borrow', 'flash anzan', 'speed',
    ]) {
      expect(text).toContain(keyword);
    }
  });

  it('gives every lesson at least one valid demo and practice', () => {
    for (const lesson of LESSONS) {
      expect(lesson.demos.length).toBeGreaterThanOrEqual(1);
      expect(lesson.blocks.length).toBeGreaterThanOrEqual(3);
      expect(lesson.summary.length).toBeGreaterThan(20);
      expect(lesson.minutes).toBeGreaterThan(0);
      expect(Number.isInteger(lesson.practice.target)).toBe(true);
      expect(lesson.practice.target).toBeGreaterThanOrEqual(0);
      expect(lesson.practice.target).toBeLessThanOrEqual(MAX_VALUE);
      expect(lesson.practice.prompt.length).toBeGreaterThan(8);
      expect(lesson.practice.hint.length).toBeGreaterThan(8);
      expect(lesson.title.length).toBeGreaterThan(3);

      for (const demo of lesson.demos) {
        const parsed = parseExpression(demo.expression);
        expect(parsed.ok, `${lesson.id} demo ${demo.expression}`).toBe(true);
        const timeline = buildExpressionTimeline(demo.expression);
        expect(timeline.steps.length).toBeGreaterThan(0);
        expect(timeline.finalValue).toBeGreaterThanOrEqual(0);
        expect(timeline.steps.every((step) => step.title.length > 0 && step.detail.length > 0)).toBe(true);
      }
    }
  });

  it('contains the specific teaching examples the copy promises', () => {
    const expectedDemos: Record<string, string[]> = {
      anatomy: ['5', '3'],
      digits: ['3', '5', '7', '9'],
      'place-value': ['46', '308', '2405'],
      addition: ['23 + 15'],
      subtraction: ['48 - 15'],
      complements: ['4 + 3', '8 + 7'],
      carrying: ['27 + 16', '99 + 1'],
      borrowing: ['43 - 16', '100 - 1'],
      speed: ['48 + 26'],
    };
    for (const lesson of LESSONS) {
      expect(lesson.demos.map((demo) => demo.expression)).toEqual(expectedDemos[lesson.id]);
    }
  });

  it('matches the practice target to the stated arithmetic', () => {
    const targets: Record<string, number> = {
      anatomy: 8,
      digits: 6,
      'place-value': 402,
      addition: 12 + 36,
      subtraction: 67 - 42,
      complements: 3 + 4,
      carrying: 38 + 26,
      borrowing: 52 - 16,
      speed: 48 + 26,
    };
    for (const lesson of LESSONS) {
      expect(lesson.practice.target).toBe(targets[lesson.id]);
    }
  });

  it('only places callout guides on the anatomy lesson', () => {
    expect(LESSONS.filter((lesson) => lesson.showGuides).map((lesson) => lesson.id)).toEqual(['anatomy']);
  });

  it('navigates prev/next and falls back to the first lesson for unknown ids', () => {
    expect(getLesson('does-not-exist').id).toBe('anatomy');
    expect(nextLessonId('anatomy')).toBe('digits');
    expect(nextLessonId('speed')).toBeNull();
    expect(previousLessonId('anatomy')).toBeNull();
    expect(previousLessonId('borrowing')).toBe('carrying');
  });
});
