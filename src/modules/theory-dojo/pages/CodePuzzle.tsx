import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRightIcon, CircleCheckIcon } from 'lucide-react';
import { toast } from 'sonner';
import { BackLink } from '../../../components/ui/BackLink';
import { Breadcrumbs } from '../../../components/ui/Breadcrumbs';
import { Panel } from '../../../components/ui/Panel';
import { Button } from '../../../components/ui/Button';
import { MentorHelpButton } from '../../../components/ui/MentorHelpButton';
import { CodeBlock } from '../components/code/CodeBlock';
import { QuestionStepper } from '../components/puzzle/QuestionStepper';
import { HintPanel } from '../components/puzzle/HintPanel';
import { usePuzzle } from '../hooks/usePuzzle';
import {
  fetchCourse,
  fetchLessonDetail,
  fetchPuzzlesByLesson,
  fetchUserProgress,
  submitPuzzleBatch,
} from '../services/theoryDojoApi';
import type { CourseInfo, PuzzleQuestion } from '../types/learning';

export function CodePuzzle() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const paramLesson = params.get('lesson');

  const [lessonId, setLessonId] = useState<number>(1);
  const [courseInfo, setCourseInfo] = useState<Partial<CourseInfo> | undefined>(undefined);
  const [questions, setQuestions] = useState<PuzzleQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPuzzleData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [courseRes, progressRes] = await Promise.all([
        fetchCourse('react-fundamentals'),
        fetchUserProgress('react-fundamentals').catch(() => null),
      ]);

      const parsed = paramLesson ? parseInt(paramLesson, 10) : NaN;
      const targetLessonId =
        Number.isInteger(parsed) && parsed > 0
          ? parsed
          : progressRes?.currentLessonId || 1;

      const [lessonRes, puzzlesRes] = await Promise.all([
        fetchLessonDetail(targetLessonId),
        fetchPuzzlesByLesson(targetLessonId, 'react-fundamentals'),
      ]);

      const existingLessonProgress = progressRes?.lessons?.find((l) => Number(l.id) === targetLessonId);
      const nextAttempt = (existingLessonProgress?.attempts?.length ?? 0) + 1;

      setLessonId(targetLessonId);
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
  }, [paramLesson]);

  useEffect(() => {
    loadPuzzleData();
  }, [loadPuzzleData]);

  const puzzle = usePuzzle(questions, 0);
  const { current, index, direction, isLast, answers } = puzzle;
  const total = questions.length;
  const value = current ? answers[current.id] ?? '' : '';

  const submit = async () => {
    if (submitting || total === 0) return;
    const hasAnswer = Object.values(answers).some((v) => v.trim().length > 0);
    if (!hasAnswer) {
      toast.error('Please enter at least one answer before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitPuzzleBatch(lessonId, answers, courseInfo?.id || 'react-fundamentals');
      const target = result.passed ? '/theory-dojo/result/complete' : '/theory-dojo/result/practice';
      navigate(target, {
        state: {
          result,
          lessonId,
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

  return (
    <div>
      <BackLink to={`/theory-dojo?lesson=${lessonId}`} label="Back to lesson" />
      <div className="mt-5">
        <Breadcrumbs
          items={[
            { label: 'Theory Dojo', to: `/theory-dojo?lesson=${lessonId}` },
            { label: courseInfo?.title ?? 'Course', to: '/theory-dojo/progress' },
            { label: courseInfo?.lessonTitle ?? 'Lesson' },
          ]}
        />
      </div>
      <h1 className="mt-4 text-3xl font-bold tracking-tight md:text-[40px] md:leading-tight">Code Puzzle</h1>
      <p className="mt-2 font-medium text-muted">
        Attempt {courseInfo?.attempt ?? 1} · Question {total > 0 ? index + 1 : 0} of {total}
      </p>
      <p className="mt-3 text-muted">Answer all questions correctly to complete this lesson.</p>

      {total === 0 || !current ? (
        <Panel className="mt-6 p-6 md:p-7">
          <p className="text-sm text-muted">No puzzle questions available for this lesson yet.</p>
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
              <MentorHelpButton />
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
