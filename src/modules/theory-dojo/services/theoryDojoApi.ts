import { getStoredUser } from '../../../utils/auth';
import type {
  CourseLesson,
  LessonResource,
  NoteSection,
  ProgressInsight,
  ProgressLesson,
  ProgressStats,
  PuzzleQuestion,
  PuzzleSubmitResult,
  VideoLessonData,
} from '../types/learning';

const API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_THEORY_DOJO_API_URL ||
  'http://localhost:5001/api';

let cachedToken: string | null = null;
let cachedEmail: string | null = null;

async function ensureSessionToken(): Promise<string> {
  const user = getStoredUser();
  if (cachedToken && cachedEmail === user.email) {
    return cachedToken;
  }

  const res = await fetch(`${API_BASE}/auth/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, name: user.fullName }),
  });

  if (!res.ok) {
    throw new Error('Failed to establish learner session');
  }

  const json = await res.json();
  cachedToken = json.token;
  cachedEmail = user.email;
  return json.token;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  requiresAuth = false
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (requiresAuth) {
    const token = await ensureSessionToken();
    headers.Authorization = `Bearer ${token}`;
  }

  let res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && requiresAuth) {
    cachedToken = null;
    const refreshedToken = await ensureSessionToken();
    headers.Authorization = `Bearer ${refreshedToken}`;
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.message || json.error || `Request failed (${res.status})`);
  }

  return json;
}

export interface ApiCourse {
  courseId: string;
  title: string;
  description: string;
  level: string;
  totalLessons: number;
}

export interface ApiLessonDetail {
  lessonId: number;
  courseId: string;
  title: string;
  level: string;
  minutes: number;
  order: number;
  sections: Array<{
    sectionId: string;
    title: string;
    body: string;
    label: string;
    code: string;
  }>;
  keyTakeaway: string;
  learningOutcomes: string[];
  resources: Array<{
    resourceId: string;
    label: string;
    kind: 'code' | 'transcript';
  }>;
  video?: {
    title?: string;
    url?: string;
    durationSeconds?: number;
    startSec?: number;
    caption?: string;
    code?: string;
    captions?: string[];
    markers?: Array<{ sec: number; label: string; checkpoint?: boolean }>;
    checkpoints?: Array<{ sec: number; prompt: string; label?: string; code: string }>;
  };
  nextLesson?: {
    lessonId: number;
    title: string;
    minutes: number;
    order: number;
  } | null;
}

export interface ApiProgressPayload {
  userEmail: string;
  courseId: string;
  completedLessons: number[];
  currentLessonId: number;
  totalXp: number;
  solvedPuzzles: number[];
  stats: ProgressStats;
  insight: ProgressInsight | null;
  lessons: ProgressLesson[];
}

export async function fetchCourse(courseId = 'react-fundamentals'): Promise<ApiCourse> {
  const json = await apiRequest<{ data: ApiCourse }>(`/courses/${courseId}`);
  return json.data;
}

export async function fetchLessons(courseId = 'react-fundamentals', level?: string): Promise<ApiLessonDetail[]> {
  const params = new URLSearchParams({ courseId });
  if (level) params.set('level', level);
  const json = await apiRequest<{ data: ApiLessonDetail[] }>(`/lessons?${params.toString()}`);
  return json.data;
}

export async function fetchLessonDetail(lessonId: number): Promise<ApiLessonDetail> {
  const json = await apiRequest<{ data: ApiLessonDetail }>(`/lessons/${lessonId}`);
  return json.data;
}

export async function verifyCheckpoint(
  lessonId: number,
  sec: number,
  answer: string
): Promise<{ isCorrect: boolean; explanation?: string }> {
  return apiRequest<{ isCorrect: boolean; explanation?: string }>(
    `/lessons/${lessonId}/checkpoint/verify`,
    {
      method: 'POST',
      body: JSON.stringify({ sec, answer }),
    },
    true
  );
}

export async function fetchPuzzlesByLesson(
  lessonId: number,
  courseId = 'react-fundamentals'
): Promise<PuzzleQuestion[]> {
  const params = new URLSearchParams({ courseId, lessonId: String(lessonId) });
  const json = await apiRequest<{
    data: Array<{
      puzzleId: number;
      topic: string;
      prompt: string;
      instruction: string;
      fileName: string;
      code: string;
      hint: string;
    }>;
  }>(`/puzzles?${params.toString()}`);

  return json.data.map((p) => ({
    id: p.puzzleId,
    topic: p.topic,
    prompt: p.prompt,
    instruction: p.instruction,
    fileName: p.fileName,
    code: p.code,
    hint: p.hint,
  }));
}

export async function submitPuzzleBatch(
  lessonId: number,
  answers: Record<number, string>,
  courseId = 'react-fundamentals'
): Promise<PuzzleSubmitResult> {
  const json = await apiRequest<{ data: PuzzleSubmitResult }>(
    '/puzzles/submit',
    {
      method: 'POST',
      body: JSON.stringify({ lessonId, courseId, answers }),
    },
    true
  );
  return json.data;
}

export async function fetchUserProgress(courseId = 'react-fundamentals'): Promise<ApiProgressPayload> {
  const params = new URLSearchParams({ courseId });
  const json = await apiRequest<{ data: ApiProgressPayload }>(`/progress?${params.toString()}`, {}, true);
  return json.data;
}

export function mapLessonToSidebarItems(
  rawLessons: ApiLessonDetail[],
  completedIds: number[],
  activeLessonId: number
): CourseLesson[] {
  const completedSet = new Set(completedIds);
  return rawLessons.map((l) => ({
    id: l.lessonId,
    title: l.title,
    minutes: l.minutes,
    level: l.level,
    status: l.lessonId === activeLessonId ? 'current' : completedSet.has(l.lessonId) ? 'completed' : 'upcoming',
  }));
}

export function mapLessonToNotes(raw: ApiLessonDetail): NoteSection[] {
  return (raw.sections || []).map((s) => ({
    id: s.sectionId,
    title: s.title,
    body: s.body,
    label: s.label,
    code: s.code,
  }));
}

export function mapLessonToResources(raw: ApiLessonDetail): LessonResource[] {
  return (raw.resources || []).map((r) => ({
    id: r.resourceId,
    label: r.label,
    kind: r.kind,
  }));
}

export function mapLessonToVideo(raw: ApiLessonDetail): VideoLessonData | null {
  if (!raw.video?.url) return null;
  return {
    title: raw.video.title || raw.title,
    durationSec: raw.video.durationSeconds || 0,
    startSec: raw.video.startSec || 0,
    caption: raw.video.caption || '',
    code: raw.video.code || '',
    videoUrl: raw.video.url,
    captions: raw.video.captions || [],
    markers: raw.video.markers || [],
    checkpoints: raw.video.checkpoints || [],
  };
}
