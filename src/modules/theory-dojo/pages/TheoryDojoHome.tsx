import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownIcon,
  ArrowRightIcon,
  AtomIcon,
  BookOpenIcon,
  CheckCircle2Icon,
  DatabaseIcon,
  FolderGit2Icon,
  ServerIcon,
  TerminalIcon,
} from 'lucide-react';
import { Panel } from '../../../components/ui/Panel';
import { Button } from '../../../components/ui/Button';
import { ButtonLink } from '../../../components/ui/ButtonLink';
import { ProgressBar } from '../../../components/ui/ProgressBar';
import { StreakFlame } from '../../../components/ui/StreakFlame';
import { Typewriter } from '../../../components/ui/Typewriter';
import {
  fetchCourses,
  fetchLessons,
  fetchUserProgress,
  getCachedCoursesSnapshot,
  getCachedLessonsSnapshot,
  getCachedUserProgressSnapshot,
  prefetchCourseWorkspace,
  prefetchLessonDetail,
  prefetchUserProgress,
  type ApiCourse,
  type ApiLessonSummary,
  type ApiProgressPayload,
} from '../services/theoryDojoApi';
import {
  CORE_TECHNOLOGY_TRACKS,
  MERN_ROADMAP_TRACKS,
  type MernTrackDefinition,
  type MernTrackId,
} from '../components/mern/mernRoadmapData';

interface LiveTrackData {
  course: ApiCourse;
  lessons: ApiLessonSummary[];
  progress: ApiProgressPayload | null;
}

const HERO_TYPEWRITER_PHRASES = [
  'Learn one technology at a time.',
  'Build stronger programming fundamentals.',
  'Practise through coding challenges.',
  'Grow into a confident developer.',
] as const;

const TECH_VISUALS: Record<
  MernTrackId,
  {
    icon: typeof DatabaseIcon;
    iconBox: string;
    cardHover: string;
    accentText: string;
    dotBg: string;
    stepBadge: string;
    roadmapSurface: string;
  }
> = {
  mongodb: {
    icon: DatabaseIcon,
    iconBox: 'bg-node-50 text-node-600 ring-1 ring-node-600/20',
    cardHover: 'hover:-translate-y-0.5 hover:border-node-600/35 hover:shadow-card',
    accentText: 'text-node-600',
    dotBg: 'bg-node-600/75',
    stepBadge: 'bg-node-50 text-node-600 ring-1 ring-node-600/20',
    roadmapSurface: 'border-node-600/20 bg-node-50/35',
  },
  expressjs: {
    icon: ServerIcon,
    iconBox: 'bg-ink-100 text-ink-700 ring-1 ring-ink-300/70',
    cardHover: 'hover:-translate-y-0.5 hover:border-ink-400/50 hover:shadow-card',
    accentText: 'text-ink-700',
    dotBg: 'bg-ink-600/75',
    stepBadge: 'bg-ink-100 text-ink-700 ring-1 ring-ink-300/70',
    roadmapSurface: 'border-line bg-subtle/45',
  },
  reactjs: {
    icon: AtomIcon,
    iconBox: 'bg-react-50 text-react-500 ring-1 ring-react-500/25',
    cardHover: 'border-primary/25 hover:-translate-y-0.5 hover:border-react-500/50 hover:shadow-card',
    accentText: 'text-react-500',
    dotBg: 'bg-react-500/80',
    stepBadge: 'bg-react-50 text-react-500 ring-1 ring-react-500/25',
    roadmapSurface: 'border-react-500/25 bg-react-50/35',
  },
  nodejs: {
    icon: TerminalIcon,
    iconBox: 'bg-node-50 text-node-600 ring-1 ring-node-600/20',
    cardHover: 'hover:-translate-y-0.5 hover:border-node-600/35 hover:shadow-card',
    accentText: 'text-node-600',
    dotBg: 'bg-node-600/75',
    stepBadge: 'bg-node-50 text-node-600 ring-1 ring-node-600/20',
    roadmapSurface: 'border-node-600/20 bg-node-50/35',
  },
};

function buildInitialLiveMap(initialCourses: ApiCourse[]): Record<string, LiveTrackData> {
  const map: Record<string, LiveTrackData> = {};
  for (const course of initialCourses) {
    const lessons = getCachedLessonsSnapshot(course.courseId, undefined, 'summary');
    const progress = getCachedUserProgressSnapshot(course.courseId);
    if (lessons || progress) {
      map[course.courseId] = {
        course,
        lessons: lessons ?? [],
        progress,
      };
    }
  }
  return map;
}

export function TheoryDojoHome() {
  const techSectionRef = useRef<HTMLElement>(null);

  const initialCourses = getCachedCoursesSnapshot() ?? [];
  const initialLiveMap = buildInitialLiveMap(initialCourses);

  const [courses, setCourses] = useState<ApiCourse[]>(initialCourses);
  const [liveByCourseId, setLiveByCourseId] = useState<Record<string, LiveTrackData>>(initialLiveMap);
  const [loading, setLoading] = useState<boolean>(() => initialCourses.length === 0);
  const [error, setError] = useState<string | null>(null);

  const loadHub = useCallback(async () => {
    if ((getCachedCoursesSnapshot() ?? []).length === 0) {
      setLoading(true);
    }
    setError(null);
    try {
      const availableCourses = await fetchCourses();
      setCourses(availableCourses);

      const perCourseResults = await Promise.all(
        availableCourses.map(async (course) => {
          const [lessons, progress] = await Promise.all([
            fetchLessons(course.courseId, undefined, 'summary').catch(() => []),
            fetchUserProgress(course.courseId).catch(() => null),
          ]);
          return { course, lessons, progress };
        })
      );

      const map: Record<string, LiveTrackData> = {};
      for (const item of perCourseResults) {
        map[item.course.courseId] = item;
      }
      setLiveByCourseId(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Theory Dojo courses.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHub();
  }, [loadHub]);

  const matchTrackToCourse = useCallback(
    (track: MernTrackDefinition): LiveTrackData | null => {
      for (const id of track.matchCourseIds) {
        if (liveByCourseId[id]) return liveByCourseId[id];
        const fallbackCourse = courses.find((c) => c.courseId === id);
        if (fallbackCourse) {
          return { course: fallbackCourse, lessons: [], progress: null };
        }
      }
      return null;
    },
    [courses, liveByCourseId]
  );

  const studentOverview = useMemo(() => {
    let completedLessons = 0;
    let streakDays = 0;

    for (const item of Object.values(liveByCourseId)) {
      if (item.progress) {
        completedLessons += item.progress.completedLessons?.length ?? 0;
        streakDays = Math.max(
          streakDays,
          item.progress.stats?.streakDays ?? item.progress.streakDays ?? 0
        );
      }
    }
    return { completedLessons, streakDays };
  }, [liveByCourseId]);

  const continueTarget = useMemo(() => {
    for (const course of courses) {
      const live = liveByCourseId[course.courseId];
      if (!live || live.lessons.length === 0) continue;

      const targetLessonId = live.progress?.currentLessonId || live.lessons[0]?.lessonId;
      const targetLesson =
        live.lessons.find((l) => l.lessonId === targetLessonId) || live.lessons[0];
      if (!targetLesson) continue;

      const completedCount = live.progress?.completedLessons?.length ?? 0;
      const totalCount = live.lessons.length || live.course.totalLessons;
      const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

      return {
        course: live.course,
        lesson: targetLesson,
        completedCount,
        totalCount,
        pct,
      };
    }
    return null;
  }, [courses, liveByCourseId]);

  const recentActivity = useMemo(() => {
    const entries: Array<{
      courseId: string;
      courseTitle: string;
      lessonId: number;
      lessonTitle: string;
      date?: string;
    }> = [];

    for (const trackData of Object.values(liveByCourseId)) {
      const completedSet = new Set(trackData.progress?.completedLessons ?? []);
      const historyRows = trackData.progress?.lessons ?? [];

      for (const lessonId of completedSet) {
        const summary = trackData.lessons.find((l) => l.lessonId === lessonId);
        const historyMatch = historyRows.find((r) => Number(r.id) === lessonId);
        const date = historyMatch?.attempts?.[0]?.date;
        const lessonTitle = summary?.title || historyMatch?.title;
        if (lessonTitle) {
          entries.push({
            courseId: trackData.course.courseId,
            courseTitle: trackData.course.title,
            lessonId,
            lessonTitle,
            date,
          });
        }
      }
    }

    return entries.slice(-4).reverse();
  }, [liveByCourseId]);

  const handleExploreClick = () => {
    techSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-8">
      {/* Section 1 — Welcome Hero */}
      <Panel className="relative overflow-hidden p-6 md:p-8">
        <div
          aria-hidden="true"
          className="bg-grid-light pointer-events-none absolute inset-y-0 right-0 hidden w-1/3 opacity-60 lg:block"
        />
        <div className="relative max-w-2xl">
          <p className="font-mono text-xs font-medium text-brand">
            ~/theory-dojo · mern-learning-hub
          </p>
          <h1
            aria-label="Master the MERN Stack."
            className="mt-2.5 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl md:text-[40px] md:leading-[1.12]"
          >
            Master the <span className="text-brand">MERN Stack</span>.
          </h1>
          <div className="mt-2.5 min-h-[3.25rem] sm:min-h-[1.875rem]">
            <p className="text-lg font-semibold leading-snug text-primary sm:text-xl">
              <Typewriter
                words={HERO_TYPEWRITER_PHRASES}
                className="inline"
                textClassName="text-primary"
                cursorClassName="caret-blink ml-1 inline-block h-[0.9em] w-[2.5px] translate-y-[0.12em] bg-primary"
                hideCursorOnReducedMotion
              />
            </p>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft sm:text-[15px]">
            Choose your learning path, understand core concepts, practise coding, and improve your development skills.
          </p>
          <div className="mt-5">
            <Button size="md" onClick={handleExploreClick}>
              Explore Technologies
              <ArrowDownIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Panel>

      {/* Section 2 — Choose Your Technology */}
      <section
        ref={techSectionRef}
        id="choose-technology"
        aria-labelledby="choose-technology-heading"
        className="scroll-mt-20"
      >
        <div className="mb-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
            Core Stack Tracks
          </p>
          <h2 id="choose-technology-heading" className="mt-1 text-xl font-bold tracking-tight text-ink sm:text-2xl">
            Choose <span className="text-brand">What You Want</span> to Learn
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-ink-soft sm:text-[15px]">
            Select the technology you want to master. Start with your preferred learning area and progress at your own pace.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
          {CORE_TECHNOLOGY_TRACKS.map((track) => {
            const live = matchTrackToCourse(track);
            const visual = TECH_VISUALS[track.id];
            const Icon = visual.icon;
            const isAvailable = Boolean(live);

            const lessonCount = live ? live.lessons.length || live.course.totalLessons : 0;
            const completedCount = live?.progress?.completedLessons?.length ?? 0;
            const pct =
              isAvailable && lessonCount > 0 ? Math.round((completedCount / lessonCount) * 100) : 0;
            const statusLabel = !isAvailable
              ? 'Coming Soon'
              : pct >= 100
                ? 'Completed'
                : completedCount > 0
                  ? 'In Progress'
                  : 'Available';
            const nextLessonId = live?.progress?.currentLessonId || live?.lessons[0]?.lessonId;
            const ctaLabel =
              pct >= 100
                ? 'Review Lessons'
                : completedCount > 0
                  ? 'Continue Learning'
                  : 'Start Learning';
            const targetHref = live
              ? `/theory-dojo?course=${encodeURIComponent(live.course.courseId)}${nextLessonId ? `&lesson=${nextLessonId}` : ''}`
              : '';

            return (
              <Panel
                key={track.id}
                className={`flex h-full flex-col justify-between p-5 transition-[transform,box-shadow,border-color] duration-150 ${
                  isAvailable ? visual.cardHover : 'bg-white/95'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${visual.iconBox}`}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        !isAvailable
                          ? 'bg-subtle text-muted ring-1 ring-line'
                          : pct >= 100
                            ? 'bg-success-50 text-success-700'
                            : completedCount > 0
                              ? 'bg-primary-50 text-primary'
                              : 'bg-brand-soft text-brand'
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  <p className={`mt-4 text-[11px] font-semibold uppercase tracking-wider ${visual.accentText}`}>
                    {track.tagline}
                  </p>
                  <h3 className="mt-1 text-lg font-bold text-ink">{track.name}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                    {live?.course.description || track.description}
                  </p>

                  <ul className="mt-4 space-y-1.5 border-t border-line pt-3.5 text-xs text-ink-soft">
                    {track.plannedTopics.map((topic) => (
                      <li key={topic} className="flex items-center gap-2">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${visual.dotBg}`} />
                        <span>{topic}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 border-t border-line pt-4">
                  {isAvailable && live ? (
                    <>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-muted">
                          <span className="font-mono font-semibold text-ink">{lessonCount}</span> lessons
                        </span>
                        <span className="font-mono font-semibold text-ink">{pct}%</span>
                      </div>
                      <ProgressBar value={pct} label={`${track.name} completion`} />
                      <ButtonLink
                        to={targetHref}
                        onMouseEnter={() => prefetchCourseWorkspace(live.course.courseId, nextLessonId)}
                        onFocus={() => prefetchCourseWorkspace(live.course.courseId, nextLessonId)}
                        size="md"
                        className="mt-4 w-full"
                      >
                        {ctaLabel}
                        <ArrowRightIcon className="h-4 w-4" />
                      </ButtonLink>
                    </>
                  ) : (
                    <>
                      <p className="mb-3 text-xs text-muted">{track.prerequisiteLabel}</p>
                      <Button variant="secondary" size="md" disabled className="w-full">
                        Coming Soon
                      </Button>
                    </>
                  )}
                </div>
              </Panel>
            );
          })}
        </div>
      </section>

      {/* Section 3 — Student Learning Overview (Compact: Lessons Completed + Learning Streak) */}
      <section aria-labelledby="student-overview-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="student-overview-heading" className="text-xl font-bold tracking-tight text-ink">
            Your Learning Progress
          </h2>
          <Link
            to="/theory-dojo/progress"
            onMouseEnter={() => courses[0] && prefetchUserProgress(courses[0].courseId)}
            onFocus={() => courses[0] && prefetchUserProgress(courses[0].courseId)}
            className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
          >
            My progress
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>

        {error ? (
          <Panel className="flex flex-wrap items-center justify-between gap-3 border-danger/30 bg-danger-50/60 p-4">
            <p className="text-sm font-medium text-danger">{error}</p>
            <Button size="sm" variant="secondary" onClick={loadHub}>
              Retry
            </Button>
          </Panel>
        ) : loading ? (
          <div className="grid gap-4 sm:grid-cols-2" aria-busy="true" aria-label="Loading learning progress">
            <Panel className="flex items-center gap-3.5 p-4">
              <div className="h-10 w-10 animate-pulse rounded-xl bg-subtle" />
              <div className="space-y-1.5">
                <div className="h-5 w-12 animate-pulse rounded bg-subtle" />
                <div className="h-3 w-24 animate-pulse rounded bg-subtle" />
              </div>
            </Panel>
            <Panel className="flex items-center gap-3.5 p-4">
              <div className="h-10 w-10 animate-pulse rounded-xl bg-subtle" />
              <div className="space-y-1.5">
                <div className="h-5 w-12 animate-pulse rounded bg-subtle" />
                <div className="h-3 w-24 animate-pulse rounded bg-subtle" />
              </div>
            </Panel>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Panel className="flex items-center gap-3.5 p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-success-50 text-success">
                <BookOpenIcon className="h-5 w-5" />
              </span>
              <div>
                <p className="font-mono text-xl font-bold text-ink">{studentOverview.completedLessons}</p>
                <p className="text-xs text-muted">Lessons completed</p>
              </div>
            </Panel>

            <Panel className="flex items-center gap-3.5 p-4">
              <StreakFlame className="h-9 w-9 shrink-0" />
              <div>
                <p className="font-mono text-xl font-bold text-ink">{studentOverview.streakDays}d</p>
                <p className="text-xs text-muted">Learning streak</p>
              </div>
            </Panel>
          </div>
        )}
      </section>

      {/* Section 4 — Continue Learning (Only when student has an actual course/lesson) */}
      {continueTarget && (
        <Panel className="flex flex-col justify-between gap-4 border-primary/20 p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
              Continue Learning
            </p>
            <h2 className="mt-1 truncate text-xl font-bold text-ink">{continueTarget.lesson.title}</h2>
            <p className="mt-0.5 text-sm text-muted">
              {continueTarget.course.title} · Lesson {continueTarget.lesson.order} of {continueTarget.totalCount}
            </p>
            <div className="mt-3 max-w-md">
              <div className="mb-1 flex justify-between text-xs text-muted">
                <span>
                  {continueTarget.completedCount} of {continueTarget.totalCount} lessons completed
                </span>
                <span className="font-mono font-semibold text-ink">{continueTarget.pct}%</span>
              </div>
              <ProgressBar value={continueTarget.pct} label="Active course progress" />
            </div>
          </div>

          <ButtonLink
            to={`/theory-dojo?course=${encodeURIComponent(continueTarget.course.courseId)}&lesson=${continueTarget.lesson.lessonId}`}
            onMouseEnter={() =>
              prefetchCourseWorkspace(continueTarget.course.courseId, continueTarget.lesson.lessonId)
            }
            onFocus={() =>
              prefetchCourseWorkspace(continueTarget.course.courseId, continueTarget.lesson.lessonId)
            }
            size="md"
            className="shrink-0"
          >
            Continue Learning
            <ArrowRightIcon className="h-4 w-4" />
          </ButtonLink>
        </Panel>
      )}

      {/* Section 5 — Guided MERN Learning Roadmap */}
      <Panel className="p-5 sm:p-6">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-ink">
            Guided <span className="text-brand">MERN</span> Learning Roadmap
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Recommended sequence from database to frontend — advisory guidance only, never a mandatory lock.
          </p>
        </div>

        <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MERN_ROADMAP_TRACKS.map((stage, idx) => {
            const stageVisual = TECH_VISUALS[stage.id];
            return (
              <li
                key={stage.id}
                className={`flex flex-col justify-between rounded-xl border p-3.5 ${stageVisual.roadmapSurface}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 text-[11px] font-semibold uppercase tracking-wide">
                    <span className={`rounded-md px-2 py-0.5 ${stageVisual.stepBadge}`}>
                      Step {idx + 1}
                    </span>
                    {idx < MERN_ROADMAP_TRACKS.length - 1 && (
                      <ArrowRightIcon className="hidden h-3.5 w-3.5 text-muted lg:block" aria-hidden="true" />
                    )}
                  </div>
                  <p className="mt-2 flex items-center gap-2 text-sm font-bold text-ink">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${stageVisual.dotBg}`} />
                    <span>{stage.name}</span>
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-soft">{stage.roadmapPurpose}</p>
                </div>
                <p className="mt-2.5 text-[11px] font-medium text-muted">{stage.prerequisiteLabel}</p>
              </li>
            );
          })}
        </ol>
      </Panel>

      {/* Section 6 — Recently Completed Lessons */}
      <Panel className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-ink">Recently Completed Lessons</h2>
          <Link
            to="/theory-dojo/progress"
            onMouseEnter={() => courses[0] && prefetchUserProgress(courses[0].courseId)}
            onFocus={() => courses[0] && prefetchUserProgress(courses[0].courseId)}
            className="text-xs font-semibold text-primary hover:underline"
          >
            View all history
          </Link>
        </div>

        {recentActivity.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">
            No completed lessons yet. Start an available course above to track your progress.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {recentActivity.map((item) => (
              <li
                key={`${item.courseId}-${item.lessonId}`}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <CheckCircle2Icon className="h-4 w-4 shrink-0 text-success" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">{item.lessonTitle}</p>
                    <p className="truncate text-xs text-muted">
                      {item.courseTitle}
                      {item.date ? ` · ${item.date}` : ''}
                    </p>
                  </div>
                </div>
                <Link
                  to={`/theory-dojo?course=${encodeURIComponent(item.courseId)}&lesson=${item.lessonId}`}
                  onMouseEnter={() => prefetchLessonDetail(item.lessonId)}
                  onFocus={() => prefetchLessonDetail(item.lessonId)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  Open
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {/* Section 7 — Optional Guided Project Navigation */}
      <Panel className="flex flex-col justify-between gap-4 bg-subtle/25 p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-brand ring-1 ring-line">
            <FolderGit2Icon className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-ink">Ready to Apply What You&apos;ve Learned?</h2>
            <p className="mt-0.5 text-sm text-ink-soft">
              Explore predefined practical development projects in DevCraft Guided Workspace.
            </p>
          </div>
        </div>
        <ButtonLink to="/guided" variant="secondary" size="sm" className="shrink-0">
          Explore Guided Projects
          <ArrowRightIcon className="h-4 w-4" />
        </ButtonLink>
      </Panel>
    </div>
  );
}
