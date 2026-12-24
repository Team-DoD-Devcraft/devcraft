import React, { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { LightbulbIcon, UserRoundIcon } from 'lucide-react';
import { Breadcrumbs } from '../../../components/ui/Breadcrumbs';
import { Panel } from '../../../components/ui/Panel';
import { ButtonLink } from '../../../components/ui/ButtonLink';
import { MentorHelpButton } from '../../../components/ui/MentorHelpButton';
import { StreakFlame } from '../../../components/ui/StreakFlame';
import { Reveal } from '../../../components/ui/Reveal';
import { ScoreSegments } from '../components/result/ScoreSegments';
import { AnswerReviewItem } from '../components/result/AnswerReviewItem';
import { fetchAttemptReview } from '../services/theoryDojoApi';
import type { AttemptReviewData, CourseInfo, PuzzleSubmitResult } from '../types/learning';

export function PuzzlePractice() {
  const [params] = useSearchParams();
  const state = useLocation().state as {
    result?: PuzzleSubmitResult;
    lessonId?: number;
    course?: Partial<CourseInfo>;
  } | null;

  const queryCourse = params.get('course')?.trim() || '';
  const queryLesson = params.get('lesson');
  const queryAttemptId = params.get('attemptId')?.trim() || '';

  const [fetchedReview, setFetchedReview] = useState<AttemptReviewData | null>(null);

  const result = state?.result;
  const course = state?.course;

  useEffect(() => {
    if (result || !queryAttemptId) return;
    let cancelled = false;
    fetchAttemptReview(queryAttemptId)
      .then((data) => {
        if (!cancelled) setFetchedReview(data);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [result, queryAttemptId]);

  const courseId = course?.id || queryCourse || fetchedReview?.courseId || '';
  const lessonId =
    state?.lessonId ??
    ((queryLesson ? parseInt(queryLesson, 10) : NaN) ||
      fetchedReview?.lessonId ||
      course?.lessonIndex ||
      1);
  const courseTitle = course?.title ?? fetchedReview?.courseTitle ?? 'Theory Dojo';
  const lessonTitle = course?.lessonTitle ?? fetchedReview?.lessonTitle;
  const courseQuery = courseId ? `course=${encodeURIComponent(courseId)}&` : '';

  const reviewItems = result?.results ?? fetchedReview?.results ?? [];
  const results = reviewItems.map((r) => r.isCorrect);
  const score = result?.score ?? fetchedReview?.score ?? 0;
  const total = result?.total ?? fetchedReview?.total ?? reviewItems.length;
  const missedTopics = result?.missedTopics ?? fetchedReview?.missedTopics ?? [];
  const attemptNumber = result?.attempt ?? fetchedReview?.attempt ?? course?.attempt ?? 1;

  return (
    <div>
      <Breadcrumbs
        items={[
          { label: 'Theory Dojo', to: `/theory-dojo?${courseQuery}lesson=${lessonId}` },
          { label: 'Puzzle result' },
        ]}
      />

      <div className="mt-5 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Panel className="p-6 md:p-8">
          <p className="text-sm font-medium text-muted">{courseTitle}</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight md:text-4xl">A little more practice</h1>
          <p className="mt-2 text-muted">Get all {total} answers correct to complete this lesson.</p>
          {missedTopics.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Topics to review">
              {missedTopics.map((topic) => (
                <li key={topic} className="rounded-full bg-primary-50 px-3 py-1 text-sm font-medium text-primary">
                  {topic}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-6 flex items-end justify-between gap-6">
            <div>
              <p className="text-4xl font-bold tracking-tight">
                <span className="text-danger">{score}</span> / {total} correct
              </p>
              <p className="mt-1 text-muted">Attempt {attemptNumber}</p>
            </div>
          </div>
          {results.length > 0 && (
            <div className="mt-4">
              <ScoreSegments results={results} />
            </div>
          )}
          <div className="mt-7 grid gap-3">
            <ButtonLink to={`/theory-dojo/puzzle?${courseQuery}lesson=${lessonId}`} size="lg">
              Try new questions
            </ButtonLink>
            <ButtonLink to={`/theory-dojo?${courseQuery}lesson=${lessonId}`} variant="secondary" size="lg">
              Back to lesson
            </ButtonLink>
          </div>
        </Panel>

        <Panel className="flex flex-col p-6 md:p-8">
          <div className="flex items-center gap-4">
            <StreakFlame className="h-11 w-11" />
            <h2 className="text-2xl font-bold tracking-tight">Keep going</h2>
          </div>
          <p className="mt-4 leading-relaxed text-muted">
            Practice the concepts you missed and try a new set of questions when you're ready.
          </p>
          <div className="my-6 h-px bg-line" />
          <div className="flex gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary-50 text-primary">
              <UserRoundIcon className="h-6 w-6" />
            </span>
            <div className="flex-1">
              <h2 className="text-lg font-semibold">Get mentor help</h2>
              <p className="mt-1 text-muted">Stuck on a concept? Get guidance from a mentor.</p>
              <MentorHelpButton
                className="mt-4 w-full"
                context={{
                  courseId,
                  courseTitle,
                  lessonId,
                  lessonTitle,
                  missedTopics,
                }}
              />
            </div>
          </div>
        </Panel>
      </div>

      <Reveal className="mt-6">
        <Panel className="p-6 md:p-8">
          <h2 className="text-2xl font-bold tracking-tight">Review your answers</h2>
          <p className="mt-1 text-muted">See the correct answers and explanations to help you learn.</p>
          {reviewItems.length === 0 ? (
            <p className="mt-6 text-sm text-muted">No answers to review yet.</p>
          ) : (
            <ul className="mt-6 space-y-3">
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
            </ul>
          )}
          <div className="mt-5 flex items-start gap-4 rounded-xl bg-primary-50 p-5">
            <LightbulbIcon className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
            <div>
              <p className="font-semibold text-ink">Your next attempt uses fresh questions on the concepts you missed.</p>
              <p className="mt-0.5 text-sm text-muted">
                Focus on the topics above and review the explanations before trying again.
              </p>
            </div>
          </div>
        </Panel>
      </Reveal>
    </div>
  );
}
