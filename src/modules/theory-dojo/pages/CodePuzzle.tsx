import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRightIcon, CircleCheckIcon } from 'lucide-react';
import { toast } from 'sonner';
import { BackLink } from '../../../components/ui/BackLink';
import { Breadcrumbs } from '../../../components/ui/Breadcrumbs';
import { Panel } from '../../../components/ui/Panel';
import { Button } from '../../../components/ui/Button';
import { ButtonLink } from '../../../components/ui/ButtonLink';
import { MentorHelpButton } from '../../../components/ui/MentorHelpButton';
import { CodeBlock } from '../components/code/CodeBlock';
import { QuestionStepper } from '../components/puzzle/QuestionStepper';
import { HintPanel } from '../components/puzzle/HintPanel';
import { usePuzzle } from '../hooks/usePuzzle';
import {
  createIdempotencyKey,
  fetchCourse,
  fetchCourses,
  fetchLessonDetail,
  fetchPuzzlesByLesson,
  fetchUserProgress,
  getCachedCourseSnapshot,
  getCachedLessonDetailSnapshot,
  getCachedPuzzlesSnapshot,
  getCachedUserProgressSnapshot,
  submitPuzzleBatch,
} from '../services/theoryDojoApi';
import type { CourseInfo, PuzzleQuestion } from '../types/learning';

export function CodePuzzle() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const paramCourse = params.get('course')?.trim() || '';
  const paramLesson = params.get('lesson');

  const parsedParamLesson = paramLesson ? parseInt(paramLesson, 10) : NaN;
  const validParamLesson =
    Number.isInteger(parsedParamLesson) && parsedParamLesson > 0 ? parsedParamLesson : 0;

  const initialCourseCached = paramCourse ? getCachedCourseSnapshot(paramCourse) : null;
  const initialLessonCached = validParamLesson
    ? getCachedLessonDetailSnapshot(validParamLesson)
    : null;
  const initialPuzzlesCached =
    paramCourse && validParamLesson
      ? getCachedPuzzlesSnapshot(validParamLesson, paramCourse)
      : null;
  const initialProgressCached = paramCourse ? getCachedUserProgressSnapshot(paramCourse) : null;

  const [courseId, setCourseId] = useState<string>(paramCourse);
  const [lessonId, setLessonId] = useState<number>(validParamLesson || 1);
  const [nextLessonId, setNextLessonId] = useState<number | null>(
    () => initialLessonCached?.nextLesson?.lessonId ?? null
  );
  const [courseInfo, setCourseInfo] = useState<Partial<CourseInfo> | undefined>(() => {
    if (!initialCourseCached || !initialLessonCached) return undefined;
    const existingRow = initialProgressCached?.lessons?.find(
      (l) => Number(l.id) === validParamLesson
    );
    return {
      id: initialCourseCached.courseId,
      title: initialCourseCached.title,
      lessonTitle: initialLessonCached.title,
      lessonIndex: initialLessonCached.order,
      totalLessons: initialCourseCached.totalLessons,
      level: initialLessonCached.level,
      streakDays: initialProgressCached?.stats?.streakDays ?? 0,
      attempt: (existingRow?.attempts?.length ?? 0) + 1,
    };
  });
  const [questions, setQuestions] = useState<PuzzleQuestion[]>(() => initialPuzzlesCached ?? []);
  const [loading, setLoading] = useState<boolean>(() => !initialPuzzlesCached);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null);

  const loadPuzzleData = useCallback(async () => {
    if (!getCachedPuzzlesSnapshot(validParamLesson, paramCourse)) {
      setLoading(true);
    }
    setError(null);
    try {
      let resolvedCourseId = paramCourse;
      if (!resolvedCourseId) {
        const availableCourses = await fetchCourses();
        resolvedCourseId = availableCourses[0]?.courseId || '';
      }
      if (!resolvedCourseId) {
        throw new Error('No courses available.');
      }

      if (validParamLesson > 0) {
        const [courseRes, progressRes, lessonRes, puzzlesRes] = await Promise.all([
          fetchCourse(resolvedCourseId),
          fetchUserProgress(resolvedCourseId).catch(() => null),
          fetchLessonDetail(validParamLesson),
          fetchPuzzlesByLesson(validParamLesson, resolvedCourseId),
        ]);

        const existingLessonProgress = progressRes?.lessons?.find(
          (l) => Number(l.id) === validParamLesson
        );
        const nextAttempt = (existingLessonProgress?.attempts?.length ?? 0) + 1;

        setCourseId(courseRes.courseId);
        setLessonId(validParamLesson);
        setNextLessonId(lessonRes.nextLesson?.lessonId ?? null);
        setQuestions(puzzlesRes);
        setCourseInfo({
          id: courseRes.courseId,
          title: courseRes.title,
          lessonTitle: lessonRes.title,
          lessonIndex: lessonRes.order,
          totalLessons: courseRes.totalLessons,
          level: lessonRes.level,
          streakDays: progressRes?.stats?.streakDays ?? 0,
          attempt: nextAttempt,
        });
        return;
      }

      const [courseRes, progressRes] = await Promise.all([
        fetchCourse(resolvedCourseId),
        fetchUserProgress(resolvedCourseId).catch(() => null),
      ]);

      const targetLessonId = progressRes?.currentLessonId || 1;
      const [lessonRes, puzzlesRes] = await Promise.all([
        fetchLessonDetail(targetLessonId),
        fetchPuzzlesByLesson(targetLessonId, resolvedCourseId),
      ]);

      const existingLessonProgress = progressRes?.lessons?.find((l) => Number(l.id) === targetLessonId);
      const nextAttempt = (existingLessonProgress?.attempts?.length ?? 0) + 1;

      setCourseId(courseRes.courseId);
      setLessonId(targetLessonId);
      setNextLessonId(lessonRes.nextLesson?.lessonId ?? null);
      setQuestions(puzzlesRes);
      setCourseInfo({
        id: courseRes.courseId,
        title: courseRes.title,
        lessonTitle: lessonRes.title,
        lessonIndex: lessonRes.order,
        totalLessons: courseRes.totalLessons,
        level: lessonRes.level,
        streakDays: progressRes?.stats?.streakDays ?? 0,
        attempt: nextAttempt,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load code puzzles.');
    } finally {
      setLoading(false);
    }
  }, [paramCourse, validParamLesson]);

  useEffect(() => {
    loadPuzzleData();
  }, [loadPuzzleData]);

  const puzzle = usePuzzle(questions, 0);
  const { current, index, direction, isLast, answers } = puzzle;
  const total = questions.length;
  const value = current ? answers[current.id] ?? '' : '';

  const submit = async () => {
    if (submitting || total === 0 || !courseId) return;
    const hasAnswer = Object.values(answers).some((v) => v.trim().length > 0);
    if (!hasAnswer) {
      toast.error('Please enter at least one answer before submitting.');
      return;
    }

    const signature = JSON.stringify({ courseId, lessonId, answers });
    if (!idempotencyRef.current || idempotencyRef.current.signature !== signature) {
      idempotencyRef.current = { signature, key: createIdempotencyKey() };
    }

    setSubmitting(true);
    try {
      const result = await submitPuzzleBatch(
        lessonId,
        answers,
        courseId,
        idempotencyRef.current.key
      );
      idempotencyRef.current = null;
      const target = result.passed ? '/theory-dojo/result/complete' : '/theory-dojo/result/practice';
      const nextParams = new URLSearchParams({
        course: courseId,
        lesson: String(lessonId),
      });
      if (result.attemptId) nextParams.set('attemptId', result.attemptId);

      navigate(`${target}?${nextParams.toString()}`, {
        state: {
          result,
          lessonId,
          nextLessonId,
          course: courseInfo,
        },
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Submission failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const advance = () => (isLast ? submit() : puzzle.next());

  if (loading) {
    return (
      <Panel className="p-8 text-center">
        <p className="text-sm font-medium text-muted">Loading code puzzles...</p>
      </Panel>
    );
  }

  if (error) {
    return (
      <Panel className="mx-auto max-w-xl p-8 text-center">
        <h2 className="text-xl font-bold text-ink">Unable to load puzzles</h2>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <Button className="mt-5" onClick={loadPuzzleData}>
          Retry
        </Button>
      </Panel>
    );
  }

  const courseQuery = courseId ? `course=${encodeURIComponent(courseId)}&` : '';

  return (
    <div>
      <BackLink to={`/theory-dojo?${courseQuery}lesson=${lessonId}`} label="Back to lesson" />
      <div className="mt-5">
        <Breadcrumbs
          items={[
            { label: 'Theory Dojo', to: `/theory-dojo?${courseQuery}lesson=${lessonId}` },
            {
              label: courseInfo?.title ?? 'Course',
              to: courseId ? `/theory-dojo/progress?course=${encodeURIComponent(courseId)}` : '/theory-dojo/progress',
            },
            { label: courseInfo?.lessonTitle ?? 'Lesson' },
          ]}
        />
      </div>
      <h1 className="mt-4 text-3xl font-bold tracking-tight md:text-[40px] md:leading-tight">Code Puzzle</h1>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-sm font-medium text-muted">
        <span>
          Attempt {courseInfo?.attempt ?? 1} · Question {total > 0 ? index + 1 : 0} of {total}
        </span>
        {current && (
          <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-xs font-semibold text-primary">
            +{current.xpReward ?? 25} XP for this puzzle · +50 XP lesson bonus on pass
          </span>
        )}
      </div>
      <p className="mt-3 text-muted">Answer all questions correctly to earn the lesson completion bonus (awarded once per puzzle and lesson).</p>

      {total === 0 || !current ? (
        <Panel className="mt-6 p-6 md:p-7">
          <p className="text-sm text-muted">
            No puzzle questions are published for this lesson yet. You can mark the lesson complete after reading the notes or video.
          </p>
          <div className="mt-4">
            <ButtonLink to={`/theory-dojo?${courseQuery}lesson=${lessonId}`} variant="secondary" size="sm">
              Back to lesson
            </ButtonLink>
          </div>
        </Panel>
      ) : (
        <>
          <div className="mt-6">
            <QuestionStepper
              questions={questions}
              currentIndex={index}
              isAnswered={puzzle.isAnswered}
              onSelect={puzzle.goTo}
            />
          </div>

          <Panel className="mt-6 overflow-hidden p-5 md:p-7">
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              <motion.div
                key={current.id}
                custom={direction}
                initial={{ opacity: 0, x: direction * 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -16 }}
                transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              >
                <p className="font-mono text-xs font-medium text-primary">{current.topic}</p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight md:text-3xl">{current.prompt}</h2>
                <p className="mt-2 text-muted">{current.instruction}</p>

                <CodeBlock
                  className="mt-6"
                  code={current.code}
                  label={current.fileName}
                  meta="JavaScript (React)"
                  lineNumbers
                  renderBlank={() => (
                    <input
                      key={current.id}
                      autoFocus
                      value={value}
                      onChange={(e) => puzzle.setAnswer(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && value.trim()) advance();
                      }}
                      aria-label={`Answer for question ${index + 1}`}
                      placeholder="type here"
                      autoComplete="off"
                      spellCheck={false}
                      className="mx-1 h-8 w-44 rounded-md border border-white/25 bg-white/5 px-2 align-middle font-mono text-code-string outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-code-muted focus:border-primary-400 focus:ring-2 focus:ring-primary/40"
                    />
                  )}
                />

                {current.hint && (
                  <div className="mt-6">
                    <HintPanel key={current.id} id={`hint-${current.id}`} hint={current.hint} />
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
              <MentorHelpButton
                context={{
                  courseId,
                  courseTitle: courseInfo?.title,
                  lessonId,
                  lessonTitle: courseInfo?.lessonTitle,
                }}
              />
              <div className="flex flex-1 flex-wrap items-center justify-end gap-3">
                <AnimatePresence>
                  {value.trim() && (
                    <motion.span
                      initial={{ opacity: 0, x: 6 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="mr-auto inline-flex items-center gap-1.5 text-sm font-medium text-success sm:mr-2"
                      aria-live="polite"
                    >
                      <CircleCheckIcon className="h-4 w-4" />
                      Answer saved
                    </motion.span>
                  )}
                </AnimatePresence>
                <Button variant="secondary" onClick={puzzle.previous} disabled={index === 0 || submitting}>
                  Previous
                </Button>
                <Button onClick={advance} disabled={submitting}>
                  {submitting ? 'Submitting...' : isLast ? 'Submit answers' : 'Next question'}
                  <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 ease-snappy group-hover:translate-x-0.5" />
                </Button>
              </div>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
