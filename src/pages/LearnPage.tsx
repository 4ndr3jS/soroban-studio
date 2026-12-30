import { useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { LessonStage } from '../components/LessonStage';
import {
  LESSONS,
  getLesson,
  nextLessonId,
  previousLessonId,
  type LessonBlock,
} from '../data/lessons';
import type { LessonProgress } from '../engine/storage';

interface LearnPageProps {
  progress: LessonProgress;
  onChangeProgress: (next: LessonProgress) => void;
  onOpenFlash: () => void;
}

function BlockView({ block }: { block: LessonBlock }) {
  switch (block.type) {
    case 'paragraph':
      return <p className="lesson-block">{block.text}</p>;
    case 'bullets':
      return (
        <ul className="lesson-bullets">
          {block.items.map((item) => (
            <li key={item}>
              <span className="lesson-bullets__dot" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      );
    case 'callout':
      return (
        <div className={`lesson-callout lesson-callout--${block.tone}`}>
          <strong>{block.title}</strong>
          <p>{block.text}</p>
        </div>
      );
    case 'pairs':
      return (
        <div className="lesson-pairs">
          <div className="lesson-pairs__head">
            <strong>{block.title}</strong>
            {block.subtitle && <span>{block.subtitle}</span>}
          </div>
          <div className="lesson-pairs__grid">
            {block.pairs.map(([left, right]) => (
              <span className="pair-pill" key={`${block.title}-${left}-${right}`}>
                <b>{left}</b>
                <span aria-hidden="true">+</span>
                <b>{right}</b>
              </span>
            ))}
          </div>
        </div>
      );
    default:
      return null;
  }
}

export function LearnPage({ progress, onChangeProgress, onOpenFlash }: LearnPageProps) {
  const initialLesson = getLesson(progress.lastLessonId);
  const [selectedId, setSelectedId] = useState(initialLesson.id);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const lesson = getLesson(selectedId);
  const completedIds = new Set(progress.completed);
  const completedCount = LESSONS.filter((item) => completedIds.has(item.id)).length;
  const progressPercent = (completedCount / LESSONS.length) * 100;
  const prevId = previousLessonId(lesson.id);
  const nextId = nextLessonId(lesson.id);
  const isLastLesson = nextId === null;

  const scrollToWorkspace = () => {
    requestAnimationFrame(() => {
      const target = workspaceRef.current;
      if (!target) return;
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    });
  };

  const selectLesson = (id: string) => {
    setSelectedId(id);
    if (progress.lastLessonId !== id) {
      onChangeProgress({ ...progress, lastLessonId: id });
    }
    scrollToWorkspace();
  };

  const handleComplete = (lessonId: string) => {
    if (completedIds.has(lessonId)) return;
    onChangeProgress({
      ...progress,
      completed: [...progress.completed, lessonId],
      lastLessonId: lessonId,
    });
  };

  return (
    <div className="page learn-page">
      <header className="page-head page-head--learn">
        <div className="page-head__copy">
          <span className="eyebrow">
            <span className="eyebrow__line" />
            Nine short lessons
          </span>
          <h1>Learn the soroban</h1>
          <p>
            From your first bead to mental arithmetic. Watch each idea move, then make it happen
            with your own hands.
          </p>
        </div>
        <div className="learn-progress-card panel" aria-label="Course progress">
          <div className="learn-progress-card__top">
            <span className="eyebrow eyebrow--plain">Your path</span>
            <strong>
              {completedCount}
              <span> / {LESSONS.length}</span>
            </strong>
          </div>
          <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={LESSONS.length} aria-valuenow={completedCount} aria-label="Lessons completed">
            <span style={{ width: `${progressPercent}%` }} />
          </div>
          <span className="learn-progress-card__note">
            {completedCount === 0
              ? 'Start with the anatomy of the board.'
              : completedCount === LESSONS.length
                ? 'Every lesson complete. Keep the image sharp in Flash Anzan.'
                : `${LESSONS.length - completedCount} ${LESSONS.length - completedCount === 1 ? 'lesson' : 'lessons'} left on the path.`}
          </span>
        </div>
      </header>

      <div className="learn-layout">
        <aside className="lesson-rail panel" aria-label="Lesson curriculum">
          <div className="lesson-rail__head">
            <span className="eyebrow eyebrow--plain">Curriculum</span>
            <span className="lesson-rail__fraction">
              {completedCount}/{LESSONS.length}
            </span>
          </div>
          <ol className="lesson-rail__list">
            {LESSONS.map((item) => {
              const isActive = item.id === lesson.id;
              const isDone = completedIds.has(item.id);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`lesson-rail__item ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => selectLesson(item.id)}
                    data-testid={`lesson-nav-${item.id}`}
                  >
                    <span className="lesson-rail__number">
                      {isDone ? <Icon name="check" size={14} /> : String(item.number).padStart(2, '0')}
                    </span>
                    <span className="lesson-rail__text">
                      <strong>{item.title}</strong>
                      <span>{item.kicker}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>

        <div className="lesson-main" ref={workspaceRef}>
          <div className="lesson-intro">
            <div>
              <span className="eyebrow eyebrow--plain">
                Lesson {String(lesson.number).padStart(2, '0')} · {lesson.kicker} · {lesson.minutes} min
              </span>
              <h2>{lesson.title}</h2>
              <p>{lesson.summary}</p>
            </div>
            {completedIds.has(lesson.id) && (
              <span className="completed-pill" data-testid="lesson-completed-badge">
                <Icon name="check" size={15} />
                Completed
              </span>
            )}
          </div>

          <div className="lesson-workspace">
            <article className="lesson-copy panel">
              <div className="lesson-copy__blocks">
                {lesson.blocks.map((block, index) => (
                  <BlockView block={block} key={`${lesson.id}-block-${index}`} />
                ))}
              </div>
              <div className="lesson-copy__nav">
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  onClick={() => prevId && selectLesson(prevId)}
                  disabled={!prevId}
                  data-testid="prev-lesson"
                >
                  <Icon name="arrow-left" size={16} />
                  Previous
                </button>
                {isLastLesson ? (
                  <button
                    type="button"
                    className="btn btn--primary btn--small"
                    onClick={onOpenFlash}
                    data-testid="open-flash-from-lesson"
                  >
                    <Icon name="bolt" size={16} />
                    Open Flash Anzan
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--primary btn--small"
                    onClick={() => nextId && selectLesson(nextId)}
                    data-testid="next-lesson"
                  >
                    Next lesson
                    <Icon name="arrow-right" size={16} />
                  </button>
                )}
              </div>
            </article>

            <LessonStage
              key={lesson.id}
              lesson={lesson}
              completed={completedIds.has(lesson.id)}
              onComplete={handleComplete}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
