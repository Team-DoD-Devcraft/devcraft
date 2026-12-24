import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BookOpenIcon, CompassIcon, FileTextIcon, SparklesIcon, XIcon } from 'lucide-react';
import { toast } from 'sonner';
import { BackLink } from '../../../components/ui/BackLink';
import { Panel } from '../../../components/ui/Panel';
import { Button } from '../../../components/ui/Button';
import { MentorHelpButton } from '../../../components/ui/MentorHelpButton';
import { StreakFlame } from '../../../components/ui/StreakFlame';
import { CountUp } from '../../../components/ui/CountUp';
import { Reveal } from '../../../components/ui/Reveal';
import { ProgressRow } from '../components/progress/ProgressRow';
import { AnswerReviewItem } from '../components/result/AnswerReviewItem';
import {
  fetchAttemptReview,
  fetchCourses,
  fetchLessons,
  fetchUserProgress,
  getCachedCoursesSnapshot,
  getCachedLessonsSnapshot,
  getCachedUserProgressSnapshot,
  type ApiCourse,
  type ApiLessonSummary,
} from '../services/theoryDojoApi';
import { MERN_ROADMAP_TRACKS } from '../components/mern/mernRoadmapData';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import type {
  AttemptReviewData,
  ProgressInsight,
  ProgressLesson,
  ProgressStats,
} from '../types/learning';

type Filter = 'all' | 'completed' | 'practice';

const filters: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'completed', label: 'Completed' },
  { id: 'practice', label: 'Needs practice' },
];

export function MyProgress() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const paramCourse = params.get('course')?.trim() || '';

  const initialCourses = getCachedCoursesSnapshot() ?? [];
  const initialResolvedCourse =
    (paramCourse && initialCourses.some((c) => c.courseId === paramCourse) && paramCourse) ||
    paramCourse ||
    initialCourses[0]?.courseId ||
    '';
  const initialProgressCached = initialResolvedCourse
    ? getCachedUserProgressSnapshot(initialResolvedCourse)
    : null;
  const initialLessonsCached = initialResolvedCourse
    ? getCachedLessonsSnapshot(initialResolvedCourse) ?? []
    : [];

  const [courses, setCourses] = useState<ApiCourse[]>(initialCourses);
  const [courseId, setCourseId] = useState<string>(initialResolvedCourse);
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(
    () => initialProgressCached?.lessons[0]?.id ?? null
  );
  const [stats, setStats] = useState<ProgressStats>(
    () => initialProgressCached?.stats ?? { lessonsCompleted: 0, streakDays: 0, week: [] }
  );
  const [totalXp, setTotalXp] = useState<number>(() => initialProgressCached?.totalXp ?? 0);
  const [currentLessonId, setCurrentLessonId] = useState<number>(
    () => initialProgressCached?.currentLessonId ?? 1
  );
  const [courseLessons, setCourseLessons] = useState<ApiLessonSummary[]>(initialLessonsCached);
  const [completedIds, setCompletedIds] = useState<number[]>(
    () => initialProgressCached?.completedLessons ?? []
  );
  const [insight, setInsight] = useState<ProgressInsight | null>(
    () => initialProgressCached?.insight ?? null
  );
  const [lessons, setLessons] = useState<ProgressLesson[]>(
    () => initialProgressCached?.lessons ?? []
  );
  const [reviewData, setReviewData] = useState<AttemptReviewData | null>(null);
  const [reviewLoadingId, setReviewLoadingId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(() => !initialProgressCached);
  const [error, setError] = useState<string | null>(null);

  const loadProgress = useCallback(async () => {
    const cachedBefore = paramCourse ? getCachedUserProgressSnapshot(paramCourse) : null;
    if (!cachedBefore) {
      setLoading((prev) => (lessons.length === 0 ? true : prev));
    }
    setError(null);
    try {
      const availableCourses = await fetchCourses();
      setCourses(availableCourses);

      const resolvedCourseId =
        (paramCourse && availableCourses.some((c) => c.courseId === paramCourse) && paramCourse) ||
        paramCourse ||
        availableCourses[0]?.courseId ||
        '';

      setCourseId(resolvedCourseId);
      if (!resolvedCourseId) {
        setLessons([]);
        return;
      }

      const [payload, summaryLessons] = await Promise.all([
        fetchUserProgress(resolvedCourseId, true),
        fetchLessons(resolvedCourseId, undefined, 'summary').catch(() => []),
      ]);
      setStats(payload.stats);
      setTotalXp(payload.totalXp ?? 0);
      setCurrentLessonId(payload.currentLessonId ?? 1);
      setCompletedIds(payload.completedLessons ?? []);
      setCourseLessons(summaryLessons);
      setInsight(payload.insight);
      setLessons(payload.lessons);
      setOpenId((prev) => prev ?? payload.lessons[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load learner progress.');
    } finally {
      setLoading(false);
    }
  }, [paramCourse]);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  const handleReviewAttempt = async (attemptId: string) => {
    setReviewLoadingId(attemptId);
    try {
      const data = await fetchAttemptReview(attemptId);
      setReviewData(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load attempt answers.');
    } finally {
      setReviewLoadingId(null);
    }
  };

  const visible = lessons.filter((lesson) => {
    const latest = lesson.attempts[0];
    const completed = Boolean(
      lesson.completed ||
        (latest && (latest.passed ?? (latest.total > 0 && latest.score === latest.total)))
    );
    if (filter === 'completed') return completed;
    if (filter === 'practice') return Boolean(latest) && !completed;
    return true;
  });

  const activeCourseTitle = courses.find((c) => c.courseId === courseId)?.title;
  const totalInCourse = courseLessons.length || courses.find((c) => c.courseId === courseId)?.totalLessons || 0;
  const incompleteLessons = courseLessons.filter((l) => !completedIds.includes(l.lessonId));
  const missedTopicsList = Array.from(
    new Set(lessons.flatMap((l) => l.attempts[0]?.missedTopics ?? []))
  );
  const backTo = courseId ? `/theory-dojo?course=${encodeURIComponent(courseId)}` : '/theory-dojo';

  if (loading) {
    return (
      <Panel className="p-8 text-center">
        <p className="text-sm font-medium text-muted">Loading your progress...</p>
      </Panel>
    );
  }

  if (error) {
    return (
      <Panel className="mx-auto max-w-xl p-8 text-center">
        <h2 className="text-xl font-bold text-ink">Unable to load progress</h2>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <Button className="mt-5" onClick={loadProgress}>
          Retry
        </Button>
      </Panel>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-4">
        <BackLink to={backTo} label="Back to lessons" />
        <BackLink to="/theory-dojo" label="MERN Learning Path" />
      </div>
      <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight md:text-[40px] md:leading-tight">My Progress</h1>
          <p className="mt-2 text-muted">See how far you've come and what to practise next.</p>
          {courses.length > 1 && (
            <div className="mt-3">
              <select
                aria-label="Filter progress by course"
                value={courseId}
                onChange={(e) => navigate(`/theory-dojo/progress?course=${encodeURIComponent(e.target.value)}`)}
                className="rounded-xl border border-line bg-white px-3 py-2 text-sm font-medium text-ink outline-none focus:border-primary"
              >
                {courses.map((c) => (
                  <option key={c.courseId} value={c.courseId}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <MentorHelpButton
          context={{
            courseId,
            courseTitle: activeCourseTitle,
            lessonTitle: insight?.lesson,
          }}
        />
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-3">
        <Panel className="flex items-center gap-5 p-6">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-success-50 text-success">
            <BookOpenIcon className="h-8 w-8" />
          </span>
          <div>
            <p className="text-4xl font-bold tracking-tight">
              <CountUp value={stats.lessonsCompleted} />
            </p>
            <p className="text-muted">lessons completed</p>
          </div>
        </Panel>
        <Panel className="flex items-center gap-5 p-6">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-primary-50 text-primary">
            <SparklesIcon className="h-8 w-8" />
          </span>
          <div>
            <p className="text-4xl font-bold tracking-tight">
              <CountUp value={totalXp} />
            </p>
            <p className="text-muted">total XP earned</p>
          </div>
        </Panel>
        <Panel className="flex items-center gap-5 p-6">
          <StreakFlame className="h-14 w-14 shrink-0" />
          <div className="flex-1">
            <p className="text-2xl font-bold tracking-tight">{stats.streakDays}-day streak</p>
            <p className="text-muted">Keep learning. You're on a roll!</p>
            {stats.week.length > 0 && (
              <ol className="mt-3 flex gap-1.5" aria-label="This week's activity">
                {stats.week.map((d, i) => (
                  <li key={i} className="flex flex-col items-center gap-1">
                    <motion.span
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.2, delay: 0.1 + i * 0.04 }}
                      className={`block h-2.5 w-7 rounded-full ${d.active ? 'bg-flame' : 'bg-subtle'}`}
                      aria-label={d.active ? 'Active' : 'Inactive'}
                    />
                    <span className="text-[10px] font-medium text-muted">{d.day}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </Panel>
      </div>

      {/* Technology coverage + Learning recommendations */}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel className="p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
            Progress by Technology
          </h2>
          <ul className="mt-3 space-y-3">
            {MERN_ROADMAP_TRACKS.map((track) => {
              const matched = courses.find((c) => track.matchCourseIds.includes(c.courseId));
              const isSelectedCourse = matched && matched.courseId === courseId;
              const pct =
                isSelectedCourse && totalInCourse > 0
                  ? Math.round((stats.lessonsCompleted / totalInCourse) * 100)
                  : 0;
              return (
                <li key={track.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink">
                      {track.name} ({track.tagline})
                    </span>
                    <span className="text-muted">
                      {matched
                        ? isSelectedCourse
                          ? `${stats.lessonsCompleted}/${totalInCourse} lessons (${pct}%)`
                          : 'Published'
                        : 'Coming Soon'}
                    </span>
                  </div>
                  {matched ? (
                    <ProgressBar value={pct} label={`${track.name} completion`} />
                  ) : (
                    <div className="h-1.5 w-full rounded-full bg-subtle" />
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel className="flex flex-col justify-between p-5">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted">
              <CompassIcon className="h-4 w-4 text-primary" />
              Learning Recommendations
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-ink">
              <li>
                <span className="font-semibold">Next lesson:</span>{' '}
                Lesson {currentLessonId} in {activeCourseTitle || courseId}{' '}
                ({incompleteLessons.length} remaining)
              </li>
              {missedTopicsList.length > 0 && (
                <li>
                  <span className="font-semibold">Topics to review:</span>{' '}
                  {missedTopicsList.join(', ')}
                </li>
              )}
            </ul>
          </div>
          <p className="mt-4 rounded-xl bg-subtle/60 px-3 py-2 text-xs text-muted">
            How XP works: +50 XP per completed lesson (once) · +25 to +30 XP per solved puzzle (once) · 0 XP checkpoints.
          </p>
        </Panel>
      </div>

      {insight && (
        <div className="mt-5 flex items-center gap-4 rounded-2xl border border-primary-100 bg-primary-50 px-5 py-4">
          <SparklesIcon className="h-6 w-6 shrink-0 text-primary" />
          <p className="text-ink">
            <span className="font-semibold">{insight.lesson}:</span> {insight.message}
          </p>
        </div>
      )}

      <div role="tablist" aria-label="Filter lessons" className="mt-8 flex flex-wrap gap-2">
        {filters.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(f.id)}
              className={`relative h-10 rounded-xl px-5 text-sm font-semibold transition-colors duration-150 ${
                active ? 'text-white' : 'border border-line bg-white text-muted hover:border-primary/40 hover:text-ink'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="progress-filter"
                  className="absolute inset-0 rounded-xl bg-primary"
                  transition={{ type: 'spring', stiffness: 520, damping: 42 }}
                />
              )}
              <span className="relative">{f.label}</span>
            </button>
          );
        })}
      </div>

      <Reveal className="mt-5">
        <Panel className="overflow-hidden">
          <div className="hidden grid-cols-[auto_minmax(0,1fr)_170px_230px_150px] gap-3 border-b border-line px-6 py-4 text-sm font-medium text-muted md:grid">
            <span className="w-8" />
            <span>Lesson</span>
            <span>Latest attempt</span>
            <span>Result</span>
            <span className="text-right">Action</span>
          </div>
          {visible.length === 0 ? (
            <p className="px-6 py-12 text-center text-muted">No lessons here yet.</p>
          ) : (
            <ul>
              {visible.map((lesson) => (
                <ProgressRow
                  key={lesson.id}
                  courseId={courseId}
                  lesson={lesson}
                  open={openId === lesson.id}
                  onToggle={() => setOpenId((id) => (id === lesson.id ? null : lesson.id))}
                  onReviewAttempt={handleReviewAttempt}
                  reviewLoadingId={reviewLoadingId}
                />
              ))}
            </ul>
          )}
        </Panel>
      </Reveal>

      {reviewData && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="attempt-review-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <Panel className="max-h-[85vh] w-full max-w-2xl overflow-hidden p-6">
            <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
              <div className="flex items-center gap-2.5">
                <FileTextIcon className="h-5 w-5 text-primary" />
                <div>
                  <h2 id="attempt-review-title" className="text-lg font-bold text-ink">
                    {reviewData.lessonTitle} — Attempt {reviewData.attempt}
                  </h2>
                  <p className="text-xs text-muted">
                    Score {reviewData.score}/{reviewData.total}
                    {reviewData.xpAwarded > 0 ? ` · +${reviewData.xpAwarded} XP` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReviewData(null)}
                aria-label="Close answer review"
                className="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 max-h-[60vh] space-y-3 overflow-y-auto pr-1">
              {reviewData.results.length === 0 ? (
                <p className="text-sm text-muted">No answer breakdown stored for this attempt.</p>
              ) : (
                reviewData.results.map((item, idx) => (
                  <AnswerReviewItem
                    key={item.puzzleId}
                    topic={item.topic}
                    number={idx + 1}
                    userAnswer={item.userAnswer}
                    correctAnswer={item.correctAnswer}
                    explanation={item.explanation}
                    correct={item.isCorrect}
                  />
                ))
              )}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
