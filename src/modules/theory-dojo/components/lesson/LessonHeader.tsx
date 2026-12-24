import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon, SparklesIcon } from 'lucide-react';
import { BackLink } from '../../../../components/ui/BackLink';
import { StreakFlame } from '../../../../components/ui/StreakFlame';
import { prefetchUserProgress } from '../../services/theoryDojoApi';
import type { CourseInfo } from '../../types/learning';

interface LessonHeaderProps {
  course?: Partial<CourseInfo>;
}

export function LessonHeader({ course }: LessonHeaderProps) {
  const title = course?.title ?? 'Theory Dojo';
  const lessonTitle = course?.lessonTitle ?? 'No lesson selected';
  const lessonIndex = course?.lessonIndex ?? 0;
  const totalLessons = course?.totalLessons ?? 0;
  const level = course?.level ?? '—';
  const streakDays = course?.streakDays ?? 0;
  const totalXp = course?.totalXp;
  const progressTo = course?.id
    ? `/theory-dojo/progress?course=${encodeURIComponent(course.id)}`
    : '/theory-dojo/progress';

  return (
    <header className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <div>
        <BackLink to="/theory-dojo" label="All technologies" />
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-ink md:text-[40px] md:leading-tight">
          {lessonTitle}
        </h1>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-muted">
          {title}
          <span aria-hidden>·</span>
          Lesson {lessonIndex} of {totalLessons}
          <span aria-hidden>·</span>
          {level}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        {typeof totalXp === 'number' && (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-3 py-1 text-sm font-semibold text-primary">
              <SparklesIcon className="h-4 w-4" />
              {totalXp} XP
            </span>
            <span aria-hidden className="h-6 w-px bg-line" />
          </>
        )}
        <div className="flex items-center gap-2.5">
          <StreakFlame className="h-7 w-7" />
          <span className="text-lg font-bold">{streakDays}-day streak</span>
        </div>
        <span aria-hidden className="h-6 w-px bg-line" />
        <Link
          to={progressTo}
          onMouseEnter={() => course?.id && prefetchUserProgress(course.id)}
          onFocus={() => course?.id && prefetchUserProgress(course.id)}
          className="group inline-flex items-center gap-1.5 text-sm font-semibold text-primary"
        >
          My progress
          <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 ease-snappy group-hover:translate-x-0.5" />
        </Link>
      </div>
    </header>
  );
}
