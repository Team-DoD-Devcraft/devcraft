import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRightIcon } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { ButtonLink } from '../../../../components/ui/ButtonLink';
import { ScorePill } from './ScorePill';
import { StatusLabel } from './StatusLabel';
import { prefetchAttemptReview, prefetchPuzzlesByLesson } from '../../services/theoryDojoApi';
import type { GlyphTone, ProgressLesson } from '../../types/learning';

const glyphTone: Record<GlyphTone, string> = {
  primary: 'bg-primary-50 text-primary',
  tip: 'bg-tip-100 text-tip-700',
  violet: 'bg-violet-50 text-violet-600',
  success: 'bg-success-50 text-success-700',
};

interface ProgressRowProps {
  courseId?: string;
  lesson: ProgressLesson;
  open: boolean;
  onToggle: () => void;
  onReviewAttempt?: (attemptId: string) => void;
  reviewLoadingId?: string | null;
}

export function ProgressRow({
  courseId,
  lesson,
  open,
  onToggle,
  onReviewAttempt,
  reviewLoadingId,
}: ProgressRowProps) {
  const latest = lesson.attempts[0] ?? null;
  const passed = Boolean(
    lesson.completed ||
      (latest && (latest.passed ?? (latest.total > 0 && latest.score === latest.total)))
  );
  const panelId = `attempts-${lesson.id}`;
  const courseQuery = courseId ? `course=${encodeURIComponent(courseId)}&` : '';

  return (
    <li className="border-b border-line last:border-0">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-4 transition-colors duration-150 hover:bg-subtle/50 md:grid-cols-[auto_minmax(0,1fr)_170px_230px_150px] md:px-6">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`${open ? 'Hide' : 'Show'} attempts for ${lesson.title}`}
          className="grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-white hover:text-ink"
        >
          <ChevronRightIcon
            className={`h-4 w-4 transition-transform duration-200 ease-snappy ${open ? 'rotate-90' : ''}`}
          />
        </button>
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl font-mono text-sm font-bold ${
              glyphTone[lesson.tone] || glyphTone.primary
            }`}
          >
            {lesson.glyph}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="truncate font-semibold">{lesson.title}</p>
              {lesson.archived && (
                <span className="shrink-0 rounded-md bg-subtle px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">
                  Archived
                </span>
              )}
            </div>
            <p className="truncate text-sm text-muted">{lesson.course}</p>
          </div>
        </div>
        <p className="hidden text-sm md:block">
          {latest ? `Attempt ${latest.attempt} · ${latest.date.split(',')[0]}` : 'Notes / video'}
        </p>
        <div className="hidden items-center gap-3 md:flex">
          {latest ? (
            <ScorePill score={latest.score} total={latest.total} />
          ) : (
            <span className="rounded-full bg-subtle px-2.5 py-1 text-xs font-medium text-muted">
              No puzzles
            </span>
          )}
          <StatusLabel passed={passed} />
        </div>
        <div className="hidden justify-end md:flex">
          <Button variant="secondary" size="sm" onClick={onToggle} className="w-32">
            {open ? 'Hide details' : latest ? 'View attempts' : 'View details'}
          </Button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            className="overflow-hidden bg-subtle/30"
          >
            <div className="space-y-2 px-4 py-4 md:px-14">
              {lesson.attempts.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-sm shadow-sm ring-1 ring-line">
                  <span className="text-muted">
                    {lesson.completed
                      ? 'Completed directly via lesson notes or video. No puzzle attempts recorded yet.'
                      : 'No puzzle attempts recorded for this lesson yet.'}
                  </span>
                  {!lesson.archived && (
                    <ButtonLink
                      to={`/theory-dojo/puzzle?${courseQuery}lesson=${lesson.id}`}
                      variant="secondary"
                      size="sm"
                    >
                      Start puzzle
                    </ButtonLink>
                  )}
                </div>
              ) : (
                lesson.attempts.map((a) => (
                  <div
                    key={a.attemptId || a.attempt}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-sm shadow-sm ring-1 ring-line"
                  >
                    <div>
                      <span className="font-semibold">Attempt {a.attempt}</span>
                      <span className="text-muted"> · {a.date}</span>
                      {typeof a.xpAwarded === 'number' && a.xpAwarded > 0 && (
                        <span className="ml-2 rounded-full bg-success-50 px-2 py-0.5 text-xs font-semibold text-success-700">
                          +{a.xpAwarded} XP
                        </span>
                      )}
                      {a.missedTopics && a.missedTopics.length > 0 && (
                        <span className="mt-1 block text-xs text-muted">
                          Review: {a.missedTopics.join(', ')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5">
                      <ScorePill score={a.score} total={a.total} />
                      {a.attemptId && onReviewAttempt && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onMouseEnter={() => prefetchAttemptReview(a.attemptId!)}
                          onFocus={() => prefetchAttemptReview(a.attemptId!)}
                          onClick={() => onReviewAttempt(a.attemptId!)}
                          disabled={reviewLoadingId === a.attemptId}
                        >
                          {reviewLoadingId === a.attemptId ? 'Loading...' : 'View answers'}
                        </Button>
                      )}
                      {!lesson.archived && (
                        <ButtonLink
                          to={`/theory-dojo/puzzle?${courseQuery}lesson=${lesson.id}`}
                          onMouseEnter={() =>
                            courseId && prefetchPuzzlesByLesson(Number(lesson.id), courseId)
                          }
                          onFocus={() =>
                            courseId && prefetchPuzzlesByLesson(Number(lesson.id), courseId)
                          }
                          variant="ghost"
                          size="sm"
                        >
                          Retry
                        </ButtonLink>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
