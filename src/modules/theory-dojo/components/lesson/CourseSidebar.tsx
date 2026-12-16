import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CircleCheckIcon, ExternalLinkIcon, FileCodeIcon, FileTextIcon } from 'lucide-react';
import { Panel } from '../../../../components/ui/Panel';
import { ProgressBar } from '../../../../components/ui/ProgressBar';
import type { CourseLesson, LessonResource } from '../../types/learning';

const DEFAULT_LEVELS = ['Beginner', 'Intermediate', 'Advanced'] as const;

interface CourseSidebarProps {
  courseTitle?: string;
  lessons?: CourseLesson[];
  resources?: LessonResource[];
  levels?: readonly string[];
  selectedLevel?: string;
  onLevelChange?: (level: string) => void;
  onResourceClick?: (resource: LessonResource) => void;
}

export function CourseSidebar({
  courseTitle = 'Course',
  lessons = [],
  resources = [],
  levels = DEFAULT_LEVELS,
  selectedLevel,
  onLevelChange,
  onResourceClick,
}: CourseSidebarProps) {
  const [internalLevel, setInternalLevel] = useState<string>(levels[0] ?? 'Beginner');
  const level = selectedLevel ?? internalLevel;
  const [params] = useSearchParams();
  const paramLesson = params.get('lesson');
  const currentLessonId = paramLesson ? parseInt(paramLesson, 10) : lessons.find((l) => l.status === 'current')?.id;

  const completed = lessons.filter((l) => l.status === 'completed').length;
  const pct = lessons.length > 0 ? (completed / lessons.length) * 100 : 0;

  const handleLevelClick = (next: string) => {
    if (onLevelChange) onLevelChange(next);
    else setInternalLevel(next);
  };

  return (
    <Panel className="p-5 lg:sticky lg:top-24">
      <h2 className="text-sm font-semibold">Choose your level</h2>
      <div role="radiogroup" aria-label="Lesson level" className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-subtle p-1">
        {levels.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={level === l}
            onClick={() => handleLevelClick(l)}
            className={`relative h-9 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
              level === l ? 'text-primary' : 'text-muted hover:text-ink'
            }`}
          >
            {level === l && (
              <motion.span
                layoutId="level-pill"
                className="absolute inset-0 rounded-lg bg-white shadow-sm ring-1 ring-primary/30"
                transition={{ type: 'spring', stiffness: 520, damping: 40 }}
              />
            )}
            <span className="relative">{l}</span>
          </button>
        ))}
      </div>

      <div className="my-5 h-px bg-line" />

      <p className="text-xs font-medium text-muted">Course</p>
      <p className="mt-0.5 font-semibold">{courseTitle}</p>
      <div className="mb-2 mt-4 flex justify-between text-sm text-muted">
        <span>
          {completed} of {lessons.length} lessons completed
        </span>
        <span className="font-mono text-xs leading-5">{pct.toFixed(1)}%</span>
      </div>
      <ProgressBar value={pct} label="Course progress" />

      {lessons.length === 0 ? (
        <p className="mt-5 text-sm text-muted">No lessons available.</p>
      ) : (
        <ol className="relative mt-5 space-y-1">
          <span aria-hidden className="absolute bottom-5 left-[23px] top-5 w-px bg-line" />
          {lessons.map((lesson) => {
            const current = lesson.id === currentLessonId;
            const done = lesson.status === 'completed';
            return (
              <li key={lesson.id} aria-current={current ? 'step' : undefined}>
                <Link
                  to={`/theory-dojo?lesson=${lesson.id}`}
                  className={`relative flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors duration-150 hover:bg-subtle/60 ${
                    current ? 'bg-primary-50' : ''
                  }`}
                >
                  <span
                    className={`relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full font-mono text-xs font-semibold ${
                      current ? 'bg-primary text-white' : 'bg-white text-muted ring-1 ring-line'
                    }`}
                  >
                    {lesson.id}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className={`block truncate text-sm ${
                        current ? 'font-semibold text-primary' : done ? 'text-ink' : 'text-muted'
                      }`}
                    >
                      {lesson.title}
                    </span>
                    <span className="block text-xs text-muted">{lesson.minutes} min</span>
                  </span>
                  {done && <CircleCheckIcon className="h-5 w-5 shrink-0 fill-success text-white" aria-label="Completed" />}
                </Link>
              </li>
            );
          })}
        </ol>
      )}

      <div className="my-5 h-px bg-line" />
      <h2 className="text-sm font-semibold">Lesson resources</h2>
      {resources.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No resources available.</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {resources.map((resource) => {
            const Icon = resource.kind === 'code' ? FileCodeIcon : FileTextIcon;
            return (
              <li key={resource.id}>
                <button
                  type="button"
                  onClick={() => onResourceClick?.(resource)}
                  className="group flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left text-sm transition-colors duration-150 hover:bg-subtle"
                >
                  <Icon className="h-4 w-4 text-muted group-hover:text-primary" />
                  <span className="flex-1 text-ink">{resource.label}</span>
                  <ExternalLinkIcon className="h-3.5 w-3.5 text-muted/60 opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
