import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRightIcon } from 'lucide-react';
import { toast } from 'sonner';
import { LessonHeader } from '../components/lesson/LessonHeader';
import { CourseSidebar } from '../components/lesson/CourseSidebar';
import { LessonContentPanel, LessonTab } from '../components/lesson/LessonContentPanel';
import { ButtonLink } from '../../../components/ui/ButtonLink';
import { Button } from '../../../components/ui/Button';
import { MentorHelpButton } from '../../../components/ui/MentorHelpButton';
import { Panel } from '../../../components/ui/Panel';
import {
  fetchCourse,
  fetchLessonDetail,
  fetchLessons,
  fetchUserProgress,
  mapLessonToNotes,
  mapLessonToResources,
  mapLessonToSidebarItems,
  mapLessonToVideo,
  verifyCheckpoint,
  type ApiCourse,
  type ApiLessonDetail,
  type ApiProgressPayload,
} from '../services/theoryDojoApi';
import type { CourseInfo, LessonResource } from '../types/learning';

export function Lesson() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab: LessonTab = params.get('tab') === 'video' ? 'video' : 'notes';
  const paramLesson = params.get('lesson');

  const [courseMeta, setCourseMeta] = useState<ApiCourse | null>(null);
  const [lessonsList, setLessonsList] = useState<ApiLessonDetail[]>([]);
  const [activeLesson, setActiveLesson] = useState<ApiLessonDetail | null>(null);
  const [progress, setProgress] = useState<ApiProgressPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCurriculum = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [courseRes, lessonsRes, progressRes] = await Promise.all([
        fetchCourse('react-fundamentals'),
        fetchLessons('react-fundamentals'),
        fetchUserProgress('react-fundamentals').catch(() => null),
      ]);

      setCourseMeta(courseRes);
      setLessonsList(lessonsRes);
      setProgress(progressRes);

      const requestedId = paramLesson ? parseInt(paramLesson, 10) : NaN;
      const targetId =
        Number.isInteger(requestedId) && lessonsRes.some((l) => l.lessonId === requestedId)
          ? requestedId
          : progressRes?.currentLessonId && lessonsRes.some((l) => l.lessonId === progressRes.currentLessonId)
            ? progressRes.currentLessonId
            : lessonsRes[0]?.lessonId;

      if (targetId) {
        const detail = await fetchLessonDetail(targetId);
        setActiveLesson(detail);
      } else {
        setActiveLesson(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load lesson data from server.');
    } finally {
      setLoading(false);
    }
  }, [paramLesson]);

  useEffect(() => {
    loadCurriculum();
  }, [loadCurriculum]);

  const activeLessonId = activeLesson?.lessonId ?? (paramLesson ? parseInt(paramLesson, 10) : 1);

  const headerCourse: Partial<CourseInfo> | undefined = useMemo(() => {
    if (!courseMeta && !activeLesson) return undefined;
    return {
      id: courseMeta?.courseId,
      title: courseMeta?.title ?? 'Theory Dojo',
      lessonTitle: activeLesson?.title ?? 'Select a lesson',
      lessonIndex: activeLesson?.order ?? 1,
      totalLessons: lessonsList.length || courseMeta?.totalLessons || 0,
      level: activeLesson?.level ?? courseMeta?.level ?? 'Beginner',
      streakDays: progress?.stats?.streakDays ?? 0,
      attempt: 1,
    };
  }, [courseMeta, activeLesson, lessonsList.length, progress?.stats?.streakDays]);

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
    return {
      title: n.title,
      meta: `Lesson ${n.order} of ${total} · ${n.minutes} min`,
      to: `/theory-dojo?lesson=${n.lessonId}`,
    };
  }, [activeLesson?.nextLesson, lessonsList.length, courseMeta?.totalLessons]);

  const handleLevelChange = (nextLevel: string) => {
    const match = lessonsList.find((l) => l.level === nextLevel);
    if (match) {
      navigate(`/theory-dojo?lesson=${match.lessonId}`);
    }
  };

  const handleResourceClick = async (resource: LessonResource) => {
    if (resource.kind === 'code' && noteSections[0]?.code) {
      try {
        await navigator.clipboard?.writeText(noteSections[0].code);
        toast.success('Starter code copied to clipboard');
      } catch {
        toast.info('Starter code preview is displayed in Notes');
      }
      return;
    }
    toast.success(`Opened ${resource.label.toLowerCase()}`);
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
            courseTitle={courseMeta?.title}
            lessons={sidebarLessons}
            resources={lessonResources}
            selectedLevel={activeLesson?.level ?? 'Beginner'}
            onLevelChange={handleLevelChange}
            onResourceClick={handleResourceClick}
          />
        </div>
        <div className="order-1 min-w-0 lg:order-2">
          <LessonContentPanel
            tab={tab}
            onTabChange={(next) => {
              const nextParams: Record<string, string> = {};
              if (activeLessonId) nextParams.lesson = String(activeLessonId);
              if (next === 'video') nextParams.tab = 'video';
              setParams(nextParams, { replace: true });
            }}
            courseTitle={courseMeta?.title}
            sections={noteSections}
            keyTakeaway={activeLesson?.keyTakeaway}
            video={videoData}
            learningOutcomes={activeLesson?.learningOutcomes ?? []}
            nextLesson={nextLessonCard}
            onVerifyCheckpoint={(sec, answer) => verifyCheckpoint(activeLessonId, sec, answer)}
          />

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <ButtonLink to={`/theory-dojo/puzzle?lesson=${activeLessonId}`} size="lg">
              Start puzzle
              <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 ease-snappy group-hover:translate-x-0.5" />
            </ButtonLink>
            <MentorHelpButton size="lg" />
          </div>
        </div>
      </div>
    </div>
  );
}
