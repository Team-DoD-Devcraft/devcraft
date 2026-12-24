import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRightIcon, CheckCircle2Icon, FileTextIcon, XIcon } from 'lucide-react';
import { toast } from 'sonner';
import { LessonHeader } from '../components/lesson/LessonHeader';
import { CourseSidebar } from '../components/lesson/CourseSidebar';
import { LessonContentPanel, LessonTab } from '../components/lesson/LessonContentPanel';
import { ButtonLink } from '../../../components/ui/ButtonLink';
import { Button } from '../../../components/ui/Button';
import { MentorHelpButton } from '../../../components/ui/MentorHelpButton';
import { Panel } from '../../../components/ui/Panel';
import {
  completeLesson,
  fetchCourse,
  fetchCourses,
  fetchLessonDetail,
  fetchLessons,
  fetchUserProgress,
  getCachedCourseSnapshot,
  getCachedCoursesSnapshot,
  getCachedLessonDetailSnapshot,
  getCachedLessonsSnapshot,
  getCachedUserProgressSnapshot,
  mapLessonToNotes,
  mapLessonToResources,
  mapLessonToSidebarItems,
  mapLessonToVideo,
  prefetchLessonDetail,
  prefetchPuzzlesByLesson,
  verifyCheckpoint,
  type ApiCourse,
  type ApiLessonDetail,
  type ApiLessonSummary,
  type ApiProgressPayload,
} from '../services/theoryDojoApi';
import { formatTime } from '../utils/math';
import type { CourseInfo, LessonResource } from '../types/learning';

export function Lesson() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab: LessonTab = params.get('tab') === 'video' ? 'video' : 'notes';
  const paramCourse = params.get('course')?.trim() || '';
  const paramLesson = params.get('lesson');
  const initialLessonRef = useRef(paramLesson);
  initialLessonRef.current = paramLesson;

  const initialLessonIdNum = paramLesson ? parseInt(paramLesson, 10) : NaN;
  const validInitialLessonId =
    Number.isInteger(initialLessonIdNum) && initialLessonIdNum > 0 ? initialLessonIdNum : 0;

  const [coursesList, setCoursesList] = useState<ApiCourse[]>(
    () => getCachedCoursesSnapshot() ?? []
  );
  const [activeCourseId, setActiveCourseId] = useState<string>(paramCourse);
  const [courseMeta, setCourseMeta] = useState<ApiCourse | null>(
    () => (paramCourse ? getCachedCourseSnapshot(paramCourse) : null)
  );
  const [lessonsList, setLessonsList] = useState<ApiLessonSummary[]>(
    () => (paramCourse ? getCachedLessonsSnapshot(paramCourse) ?? [] : [])
  );
  const [activeLesson, setActiveLesson] = useState<ApiLessonDetail | null>(
    () => (validInitialLessonId ? getCachedLessonDetailSnapshot(validInitialLessonId) : null)
  );
  const [progress, setProgress] = useState<ApiProgressPayload | null>(
    () => (paramCourse ? getCachedUserProgressSnapshot(paramCourse) : null)
  );
  const [loading, setLoading] = useState<boolean>(
    () => !(paramCourse && getCachedCourseSnapshot(paramCourse) && getCachedLessonsSnapshot(paramCourse))
  );
  const [lessonLoading, setLessonLoading] = useState(false);
  const [markingComplete, setMarkingComplete] = useState(false);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lessonReqSeqRef = useRef(0);

  const loadCurriculum = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const requestedId = initialLessonRef.current ? parseInt(initialLessonRef.current, 10) : NaN;
      const hasRequestedLesson = Number.isInteger(requestedId) && requestedId > 0;

      if (paramCourse) {
        const [availableCourses, courseRes, lessonsRes, progressRes, prefetchedDetail] =
          await Promise.all([
            fetchCourses().catch(() => []),
            fetchCourse(paramCourse),
            fetchLessons(paramCourse, undefined, 'summary'),
            fetchUserProgress(paramCourse).catch(() => null),
            hasRequestedLesson ? fetchLessonDetail(requestedId).catch(() => null) : Promise.resolve(null),
          ]);

        setCoursesList(availableCourses.length > 0 ? availableCourses : [courseRes]);
        setActiveCourseId(courseRes.courseId);
        setCourseMeta(courseRes);
        setLessonsList(lessonsRes);
        setProgress(progressRes);
        if (prefetchedDetail && prefetchedDetail.courseId === courseRes.courseId) {
          setActiveLesson(prefetchedDetail);
        }
        return;
      }

      const [availableCourses, prefetchedDetail] = await Promise.all([
        fetchCourses(),
        hasRequestedLesson ? fetchLessonDetail(requestedId).catch(() => null) : Promise.resolve(null),
      ]);
      setCoursesList(availableCourses);

      const resolvedCourseId =
        prefetchedDetail?.courseId || availableCourses[0]?.courseId || '';

      if (!resolvedCourseId) {
        setCourseMeta(null);
        setLessonsList([]);
        setProgress(null);
        setActiveCourseId('');
        return;
      }

      setActiveCourseId(resolvedCourseId);

      const [courseRes, lessonsRes, progressRes] = await Promise.all([
        fetchCourse(resolvedCourseId),
        fetchLessons(resolvedCourseId, undefined, 'summary'),
        fetchUserProgress(resolvedCourseId).catch(() => null),
      ]);

      setCourseMeta(courseRes);
      setLessonsList(lessonsRes);
      setProgress(progressRes);
      if (prefetchedDetail && prefetchedDetail.courseId === resolvedCourseId) {
        setActiveLesson(prefetchedDetail);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load lesson data from server.');
    } finally {
      setLoading(false);
    }
  }, [paramCourse]);

  useEffect(() => {
    loadCurriculum();
  }, [loadCurriculum]);

  const targetLessonId = useMemo(() => {
    if (lessonsList.length === 0) return null;
    const requestedId = paramLesson ? parseInt(paramLesson, 10) : NaN;
    if (Number.isInteger(requestedId) && lessonsList.some((l) => l.lessonId === requestedId)) {
      return requestedId;
    }
    if (
      progress?.currentLessonId &&
      lessonsList.some((l) => l.lessonId === progress.currentLessonId)
    ) {
      return progress.currentLessonId;
    }
    return lessonsList[0].lessonId;
  }, [lessonsList, paramLesson, progress?.currentLessonId]);

  useEffect(() => {
    let cancelled = false;
    if (!targetLessonId) {
      setActiveLesson(null);
      return;
    }
    setTranscriptOpen(false);
    const cachedDetail = getCachedLessonDetailSnapshot(targetLessonId);
    if (cachedDetail) {
      setActiveLesson(cachedDetail);
      setLessonLoading(false);
      return;
    }

    const reqId = ++lessonReqSeqRef.current;
    setLessonLoading(true);
    fetchLessonDetail(targetLessonId)
      .then((detail) => {
        if (!cancelled && reqId === lessonReqSeqRef.current) {
          setActiveLesson(detail);
        }
      })
      .catch((err) => {
        if (!cancelled && reqId === lessonReqSeqRef.current) {
          toast.error(err instanceof Error ? err.message : 'Failed to load lesson details.');
        }
      })
      .finally(() => {
        if (!cancelled && reqId === lessonReqSeqRef.current) {
          setLessonLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [targetLessonId]);

  useEffect(() => {
    if (!activeLesson?.lessonId || !activeCourseId) return;
    const timer = window.setTimeout(() => {
      prefetchPuzzlesByLesson(activeLesson.lessonId, activeCourseId);
      if (activeLesson.nextLesson?.lessonId) {
        prefetchLessonDetail(activeLesson.nextLesson.lessonId);
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [activeLesson?.lessonId, activeLesson?.nextLesson?.lessonId, activeCourseId]);

  const activeLessonId = activeLesson?.lessonId ?? targetLessonId ?? 1;
  const activeSummary = useMemo(
    () => lessonsList.find((l) => l.lessonId === activeLessonId) ?? null,
    [lessonsList, activeLessonId]
  );

  const isLessonCompleted = useMemo(
    () => Boolean(progress?.completedLessons?.includes(activeLessonId)),
    [progress?.completedLessons, activeLessonId]
  );

  const headerCourse: Partial<CourseInfo> | undefined = useMemo(() => {
    if (!courseMeta && !activeLesson && !activeSummary) return undefined;
    return {
      id: courseMeta?.courseId || activeCourseId,
      title: courseMeta?.title ?? 'Theory Dojo',
      lessonTitle: activeLesson?.title ?? activeSummary?.title ?? 'Select a lesson',
      lessonIndex: activeLesson?.order ?? activeSummary?.order ?? 1,
      totalLessons: lessonsList.length || courseMeta?.totalLessons || 0,
      level: activeLesson?.level ?? activeSummary?.level ?? courseMeta?.level ?? 'Beginner',
      streakDays: progress?.stats?.streakDays ?? progress?.streakDays ?? 0,
      totalXp: progress?.totalXp,
      attempt: 1,
    };
  }, [
    courseMeta,
    activeCourseId,
    activeLesson,
    activeSummary,
    lessonsList.length,
    progress?.stats?.streakDays,
    progress?.streakDays,
    progress?.totalXp,
  ]);

  const sidebarLessons = useMemo(
    () => mapLessonToSidebarItems(lessonsList, progress?.completedLessons ?? [], activeLessonId),
    [lessonsList, progress?.completedLessons, activeLessonId]
  );

  const noteSections = useMemo(
    () => (activeLesson ? mapLessonToNotes(activeLesson) : []),
    [activeLesson]
  );

  const lessonResources = useMemo(
    () => (activeLesson ? mapLessonToResources(activeLesson) : []),
    [activeLesson]
  );

  const videoData = useMemo(
    () => (activeLesson ? mapLessonToVideo(activeLesson) : null),
    [activeLesson]
  );

  const nextLessonCard = useMemo(() => {
    if (!activeLesson?.nextLesson) return null;
    const n = activeLesson.nextLesson;
    const total = lessonsList.length || courseMeta?.totalLessons || 0;
    const courseQuery = activeCourseId ? `course=${encodeURIComponent(activeCourseId)}&` : '';
    return {
      title: n.title,
      meta: `Lesson ${n.order} of ${total} · ${n.minutes} min`,
      to: `/theory-dojo?${courseQuery}lesson=${n.lessonId}`,
    };
  }, [activeLesson?.nextLesson, activeCourseId, lessonsList.length, courseMeta?.totalLessons]);

  const handleCourseChange = (nextCourseId: string) => {
    navigate(`/theory-dojo?course=${encodeURIComponent(nextCourseId)}`);
  };

  const handleLevelChange = (nextLevel: string) => {
    const match = lessonsList.find((l) => l.level === nextLevel);
    if (match) {
      const courseQuery = activeCourseId ? `course=${encodeURIComponent(activeCourseId)}&` : '';
      navigate(`/theory-dojo?${courseQuery}lesson=${match.lessonId}`);
    }
  };

  const handleMarkComplete = async () => {
    if (!activeLessonId || !activeCourseId || markingComplete) return;
    setMarkingComplete(true);
    try {
      const res = await completeLesson(activeLessonId, activeCourseId);
      setProgress((prev) =>
        prev
          ? {
              ...prev,
              completedLessons: res.data.completedLessons,
              currentLessonId: res.data.currentLessonId,
              totalXp: res.data.totalXp,
              stats: {
                ...prev.stats,
                lessonsCompleted: res.data.completedLessons.length,
                streakDays: res.data.streakDays,
              },
            }
          : prev
      );
      toast.success(
        res.xpAwarded > 0
          ? `Lesson marked completed! +${res.xpAwarded} XP`
          : 'Lesson marked completed!'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to mark lesson complete.');
    } finally {
      setMarkingComplete(false);
    }
  };

  const handleResourceClick = async (resource: LessonResource) => {
    if (resource.kind === 'code') {
      if (noteSections[0]?.code) {
        try {
          await navigator.clipboard?.writeText(noteSections[0].code);
          toast.success('Starter code copied to clipboard');
        } catch {
          toast.info('Starter code preview is displayed in Notes');
        }
        return;
      }
      if (resource.url) {
        window.open(resource.url, '_blank', 'noopener,noreferrer');
        return;
      }
    }

    if (resource.kind === 'transcript') {
      setTranscriptOpen(true);
      return;
    }

    if ((resource.kind === 'pdf' || resource.kind === 'link') && resource.url) {
      window.open(resource.url, '_blank', 'noopener,noreferrer');
      toast.success(`Opened ${resource.label}`);
      return;
    }

    toast.info(`${resource.label} is not uploaded for this lesson yet.`);
  };

  if (loading && !activeLesson) {
    return (
      <Panel className="p-8 text-center">
        <p className="text-sm font-medium text-muted">Loading Theory Dojo curriculum...</p>
      </Panel>
    );
  }

  if (error) {
    return (
      <Panel className="mx-auto max-w-xl p-8 text-center">
        <h2 className="text-xl font-bold text-ink">Unable to connect to Theory Dojo backend</h2>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <Button className="mt-5" onClick={loadCurriculum}>
          Try again
        </Button>
      </Panel>
    );
  }

  return (
    <div>
      <LessonHeader course={headerCourse} />
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="order-2 lg:order-1">
          <CourseSidebar
            courseId={activeCourseId}
            courseTitle={courseMeta?.title}
            courses={coursesList}
            lessons={sidebarLessons}
            resources={lessonResources}
            selectedLevel={activeLesson?.level ?? activeSummary?.level ?? 'Beginner'}
            onCourseChange={handleCourseChange}
            onLevelChange={handleLevelChange}
            onResourceClick={handleResourceClick}
          />
        </div>
        <div className="order-1 min-w-0 lg:order-2">
          <div className={lessonLoading ? 'opacity-70 transition-opacity' : ''}>
            <LessonContentPanel
              tab={tab}
              onTabChange={(next) => {
                const nextParams: Record<string, string> = {};
                if (activeCourseId) nextParams.course = activeCourseId;
                if (activeLessonId) nextParams.lesson = String(activeLessonId);
                if (next === 'video') nextParams.tab = 'video';
                setParams(nextParams, { replace: true });
              }}
              courseTitle={courseMeta?.title}
              lessonId={activeLessonId}
              sections={noteSections}
              keyTakeaway={activeLesson?.keyTakeaway}
              video={videoData}
              hasTranscript={Boolean(
                activeLesson?.transcript?.text || activeLesson?.transcript?.segments?.length
              )}
              onOpenTranscript={() => setTranscriptOpen(true)}
              learningOutcomes={activeLesson?.learningOutcomes ?? []}
              nextLesson={nextLessonCard}
              onVerifyCheckpoint={(sec, answer) => verifyCheckpoint(activeLessonId, sec, answer)}
            />
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Button
              variant={isLessonCompleted ? 'secondary' : 'primary'}
              size="lg"
              onClick={handleMarkComplete}
              disabled={markingComplete || isLessonCompleted || !activeLesson}
            >
              <CheckCircle2Icon className={`h-4 w-4 ${isLessonCompleted ? 'text-success' : ''}`} />
              {markingComplete
                ? 'Saving...'
                : isLessonCompleted
                  ? 'Lesson completed'
                  : 'Mark lesson complete'}
            </Button>
            <ButtonLink
              to={`/theory-dojo/puzzle?${activeCourseId ? `course=${encodeURIComponent(activeCourseId)}&` : ''}lesson=${activeLessonId}`}
              onMouseEnter={() =>
                activeCourseId && prefetchPuzzlesByLesson(activeLessonId, activeCourseId)
              }
              onFocus={() =>
                activeCourseId && prefetchPuzzlesByLesson(activeLessonId, activeCourseId)
              }
              size="lg"
            >
              Start puzzle
              <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 ease-snappy group-hover:translate-x-0.5" />
            </ButtonLink>
            <MentorHelpButton
              size="lg"
              context={{
                courseId: activeCourseId,
                courseTitle: courseMeta?.title,
                lessonId: activeLessonId,
                lessonTitle: activeLesson?.title ?? activeSummary?.title,
              }}
            />
          </div>
        </div>
      </div>

      {transcriptOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lesson-transcript-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <Panel className="max-h-[82vh] w-full max-w-2xl overflow-hidden p-6">
            <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
              <div className="flex items-center gap-2.5">
                <FileTextIcon className="h-5 w-5 text-primary" />
                <div>
                  <h2 id="lesson-transcript-title" className="text-lg font-bold text-ink">
                    Lesson Transcript
                  </h2>
                  <p className="text-xs text-muted">{activeLesson?.title}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTranscriptOpen(false)}
                aria-label="Close transcript"
                className="rounded-lg p-1.5 text-muted hover:bg-subtle hover:text-ink"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 max-h-[58vh] space-y-3 overflow-y-auto pr-1">
              {activeLesson?.transcript?.segments?.length ? (
                activeLesson.transcript.segments.map((seg, idx) => (
                  <div
                    key={`${seg.sec}-${idx}`}
                    className="flex items-start gap-3 rounded-xl border border-line bg-subtle/40 px-3.5 py-2.5"
                  >
                    <span className="shrink-0 rounded-md bg-white px-2 py-0.5 font-mono text-xs font-semibold text-primary ring-1 ring-line">
                      {formatTime(seg.sec)}
                    </span>
                    <p className="text-sm leading-relaxed text-ink">{seg.text}</p>
                  </div>
                ))
              ) : activeLesson?.transcript?.text ? (
                <p className="whitespace-pre-line text-sm leading-relaxed text-ink">
                  {activeLesson.transcript.text}
                </p>
              ) : (
                <p className="text-sm text-muted">
                  Transcript is not available for this lesson yet.
                </p>
              )}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
