import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeftIcon, ArrowRightIcon, CircleCheckIcon, FileTextIcon } from 'lucide-react';
import { Breadcrumbs } from '../../../components/ui/Breadcrumbs';
import { Panel } from '../../../components/ui/Panel';
import { Button } from '../../../components/ui/Button';
import { ButtonLink } from '../../../components/ui/ButtonLink';
import { MentorHelpButton } from '../../../components/ui/MentorHelpButton';
import { StreakFlame } from '../../../components/ui/StreakFlame';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { AnswerReviewItem } from '../components/result/AnswerReviewItem';
import { fetchAttemptReview, fetchCourse, fetchLessonDetail, fetchUserProgress } from '../services/theoryDojoApi';
import type { CourseInfo, GradedQuestionResult, PuzzleSubmitResult } from '../types/learning';

export function PuzzleComplete() {
  const reduce = useReducedMotion();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [showReview, setShowReview] = useState(false);

  const state = useLocation().state as {
    result?: PuzzleSubmitResult;
    lessonId?: number;
    nextLessonId?: number | null;
    course?: Partial<CourseInfo>;
  } | null;

  const queryCourse = params.get('course')?.trim() || '';
  const queryLesson = params.get('lesson');
  const queryAttemptId = params.get('attemptId')?.trim() || '';

  const [fetchedReview, setFetchedReview] = useState<{
    attempt: number;
    score: number;
    total: number;
    xpAwarded: number;
    results: GradedQuestionResult[];
    courseId: string;
    courseTitle: string;
    lessonId: number;
    lessonTitle: string;
    totalLessons: number;
    completedCount: number;
    streakDays: number;
    nextLessonId: number | null;
  } | null>(null);
  const [resolvedNextLessonId, setResolvedNextLessonId] = useState<number | null>(
    state?.nextLessonId ?? null
  );

  const result = state?.result;
  const course = state?.course;
  const courseId = course?.id || queryCourse || fetchedReview?.courseId || '';
  const lessonId =
    state?.lessonId ??
    ((queryLesson ? parseInt(queryLesson, 10) : NaN) ||
      fetchedReview?.lessonId ||
      course?.lessonIndex ||
      1);

  useEffect(() => {
    let cancelled = false;
    if (result && state?.nextLessonId !== undefined) return;

    const loadMissingContext = async () => {
      try {
        const detail = lessonId ? await fetchLessonDetail(lessonId).catch(() => null) : null;
        if (!cancelled && detail?.nextLesson?.lessonId) {
          setResolvedNextLessonId(detail.nextLesson.lessonId);
        }

        if (!result && queryAttemptId) {
          const review = await fetchAttemptReview(queryAttemptId);
          const [courseDoc, progressDoc] = await Promise.all([
            review.courseId ? fetchCourse(review.courseId).catch(() => null) : Promise.resolve(null),
            review.courseId ? fetchUserProgress(review.courseId).catch(() => null) : Promise.resolve(null),
          ]);
          if (!cancelled) {
            setFetchedReview({
              attempt: review.attempt,
              score: review.score,
              total: review.total,
              xpAwarded: review.xpAwarded,
              results: review.results,
              courseId: review.courseId,
              courseTitle: review.courseTitle,
              lessonId: review.lessonId,
              lessonTitle: review.lessonTitle,
              totalLessons: courseDoc?.totalLessons ?? 0,
              completedCount: progressDoc?.completedLessons?.length ?? 0,
              streakDays: progressDoc?.stats?.streakDays ?? 1,
              nextLessonId: detail?.nextLesson?.lessonId ?? null,
            });
          }
        }
      } catch {
        // Keep available route state
      }
    };

    void loadMissingContext();
    return () => {
      cancelled = true;
    };
  }, [result, state?.nextLessonId, queryAttemptId, lessonId]);

  const score = result?.score ?? fetchedReview?.score ?? 0;
  const total = result?.total ?? fetchedReview?.total ?? 0;
  const attempt = result?.attempt ?? fetchedReview?.attempt ?? course?.attempt ?? 1;
  const xpAwarded = result?.xpAwarded ?? fetchedReview?.xpAwarded ?? 0;
  const streakDays = result?.streakDays ?? fetchedReview?.streakDays ?? course?.streakDays ?? 1;
  const completedLessons =
    result?.completedLessons?.length ?? fetchedReview?.completedCount ?? course?.lessonIndex ?? 0;
  const totalLessons = course?.totalLessons ?? fetchedReview?.totalLessons ?? 8;
  const pct = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
  const reviewItems = result?.results ?? fetchedReview?.results ?? [];
  const nextId = state?.nextLessonId ?? resolvedNextLessonId ?? fetchedReview?.nextLessonId ?? null;
  const courseTitle = course?.title ?? fetchedReview?.courseTitle ?? 'Theory Dojo';
  const lessonTitle = course?.lessonTitle ?? fetchedReview?.lessonTitle ?? 'Lesson Result';
  const courseQuery = courseId ? `course=${encodeURIComponent(courseId)}&` : '';

  const handleNextLesson = () => {
    if (nextId) {
      navigate(`/theory-dojo?${courseQuery}lesson=${nextId}`);
      return;
    }
    navigate(courseId ? `/theory-dojo?course=${encodeURIComponent(courseId)}` : '/theory-dojo');
  };

  return (
    <div>
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <Breadcrumbs
            items={[
              { label: 'Theory Dojo', to: `/theory-dojo?${courseQuery}lesson=${lessonId}` },
              { label: 'Puzzle result' },
            ]}
          />
          <h1 className="mt-3 text-3xl font-bold tracking-tight md:text-4xl">
            {lessonTitle}
          </h1>
          <p className="mt-2 text-muted">
            {courseTitle} · Lesson {course?.lessonIndex ?? lessonId} of {totalLessons}
          </p>
        </div>
        <MentorHelpButton
          context={{
            courseId,
            courseTitle,
            lessonId,
            lessonTitle,
          }}
        />
      </div>

      <Panel className="mx-auto mt-8 max-w-2xl p-6 text-center md:p-10">
        <motion.div
          className="relative mx-auto w-fit"
          initial={reduce ? false : { scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 18 }}
        >
          <StreakFlame className="h-20 w-20" />
          <CircleCheckIcon className="absolute -bottom-1 -right-2 h-9 w-9 fill-success text-white" />
        </motion.div>
        <h2 className="mt-6 text-3xl font-bold tracking-tight md:text-[40px] md:leading-tight">Lesson completed!</h2>
        <p className="mt-2 text-lg font-medium text-muted">
          You mastered {lessonTitle}.
        </p>

        <div className="mx-auto mt-7 max-w-sm rounded-2xl border border-success-100 bg-success-50 px-6 py-5">
          <p className="text-4xl font-bold tracking-tight text-success-700">
            {score} / {total} correct
          </p>
          <p className="mt-1 text-muted">
            Attempt {attempt}
            {xpAwarded ? ` · +${xpAwarded} XP` : ''}
          </p>
          <p className="mt-3 inline-flex items-center gap-2 font-semibold text-success-700">
            <CircleCheckIcon className="h-5 w-5 fill-success text-white" />
            Passed · 100%
          </p>
        </div>

        <div className="my-7 h-px bg-line" />
        <div className="flex items-center justify-center gap-3">
          <StreakFlame className="h-7 w-7" />
          <p className="text-xl font-bold">{streakDays}-day streak</p>
        </div>
        <p className="mt-1 text-muted">Today's lesson complete!</p>
        <div className="my-7 h-px bg-line" />

        <div className="mb-2 flex items-center justify-between text-sm">
          <p>
            <span className="font-semibold">{courseTitle}</span>
            <span className="text-muted">
              {' '}
              · {completedLessons} of {totalLessons} lessons completed
            </span>
          </p>
          <span className="font-mono text-muted">{pct}%</span>
        </div>
        <ProgressBar value={pct} label="Course progress" />

        <Button size="lg" className="mt-7 w-full" onClick={handleNextLesson}>
          {nextId ? 'Next lesson' : 'Back to course'}
          <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 ease-snappy group-hover:translate-x-0.5" />
        </Button>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Button
            variant="secondary"
            size="lg"
            onClick={() => setShowReview((s) => !s)}
            aria-expanded={showReview}
            disabled={reviewItems.length === 0}
          >
            <FileTextIcon className="h-4 w-4" />
            {showReview ? 'Hide answers' : 'Review answers'}
          </Button>
          <ButtonLink to={`/theory-dojo?${courseQuery}lesson=${lessonId}`} variant="secondary" size="lg">
            <ArrowLeftIcon className="h-4 w-4 transition-transform duration-150 ease-snappy group-hover:-translate-x-0.5" />
            Back to lessons
          </ButtonLink>
        </div>

        <AnimatePresence initial={false}>
          {showReview && reviewItems.length > 0 && (
            <motion.ul
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              className="mt-6 space-y-3 overflow-hidden text-left"
            >
              {reviewItems.map((item, i) => (
                <AnswerReviewItem
                  key={item.puzzleId}
                  topic={item.topic}
                  number={i + 1}
                  userAnswer={item.userAnswer}
                  correctAnswer={item.correctAnswer}
                  explanation={item.explanation}
                  correct={item.isCorrect}
                />
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </Panel>
    </div>
  );
}
