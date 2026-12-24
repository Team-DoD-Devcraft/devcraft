import { getAccessToken, getAccessTokenSubject, rejectAccessToken, subscribeAccessToken } from '../../../utils/accessToken';
import { getStoredUser } from '../../../utils/auth';
import { restore } from '../../../utils/centralSession';
import type {
  AttemptReviewData,
  CourseLesson,
  LessonResource,
  LessonTranscript,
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

const IS_DEV = Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);

let devFallbackToken: string | null = null;
let devFallbackEmail: string | null = null;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const CACHE_TTL_MS = 30_000;
const responseCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();
let activeCacheScope = 'anon';
let cacheAuthSubscribed = false;

function resolveUserCacheScope(): string {
  const tokenSubject = getAccessTokenSubject();
  if (tokenSubject) return tokenSubject;
  const user = getStoredUser();
  return user.subject || user.email || 'anon';
}

function clearUserScopedCache(): void {
  for (const key of Array.from(responseCache.keys())) {
    if (key.startsWith('user:')) {
      responseCache.delete(key);
    }
  }
  for (const key of Array.from(inflightRequests.keys())) {
    if (key.startsWith('user:')) {
      inflightRequests.delete(key);
    }
  }
  devFallbackToken = null;
  devFallbackEmail = null;
}

function syncCacheScope(): void {
  const nextScope = resolveUserCacheScope();
  if (nextScope !== activeCacheScope || nextScope === 'anon') {
    if (nextScope !== activeCacheScope) {
      clearUserScopedCache();
      activeCacheScope = nextScope;
    } else if (!getAccessTokenSubject()) {
      clearUserScopedCache();
    }
  }
}

function ensureAuthCacheIsolation(): void {
  if (typeof window === 'undefined' || cacheAuthSubscribed) return;
  cacheAuthSubscribed = true;
  activeCacheScope = resolveUserCacheScope();
  subscribeAccessToken(syncCacheScope);
  window.addEventListener('devcraft_user_changed', syncCacheScope);
}

function userCacheKey(suffix: string): string {
  ensureAuthCacheIsolation();
  syncCacheScope();
  return `user:${activeCacheScope}:${suffix}`;
}

function getCached<T>(key: string): T | null {
  const entry = responseCache.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached<T>(key: string, value: T): T {
  responseCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

async function withCache<T>(key: string, fetcher: () => Promise<T>, force = false): Promise<T> {
  if (!force) {
    const cached = getCached<T>(key);
    if (cached !== null) return cached;
    const inflight = inflightRequests.get(key) as Promise<T> | undefined;
    if (inflight) return inflight;
  }
  const promise = fetcher()
    .then((data) => setCached(key, data))
    .finally(() => {
      inflightRequests.delete(key);
    });
  inflightRequests.set(key, promise);
  return promise;
}

export function invalidateTheoryDojoCache(courseId?: string): void {
  if (!courseId) {
    responseCache.clear();
    inflightRequests.clear();
    return;
  }
  for (const key of Array.from(responseCache.keys())) {
    if (
      key.includes(courseId) ||
      key.includes(':progress:') ||
      key.includes(':attempt:') ||
      key === 'courses:list'
    ) {
      responseCache.delete(key);
    }
  }
}

export function getCachedCoursesSnapshot(): ApiCourse[] | null {
  return getCached<ApiCourse[]>('courses:list');
}

export function getCachedCourseSnapshot(courseId: string): ApiCourse | null {
  if (!courseId) return null;
  return getCached<ApiCourse>(`course:${courseId}`);
}

export function getCachedLessonsSnapshot(
  courseId: string,
  level?: string,
  view: 'summary' | 'full' = 'summary'
): ApiLessonSummary[] | null {
  if (!courseId) return null;
  return getCached<ApiLessonSummary[]>(`lessons:${courseId}:${level || 'all'}:${view}`);
}

export function getCachedLessonDetailSnapshot(lessonId: number): ApiLessonDetail | null {
  if (!Number.isInteger(lessonId) || lessonId <= 0) return null;
  return getCached<ApiLessonDetail>(`lesson:${lessonId}`);
}

export function getCachedPuzzlesSnapshot(lessonId: number, courseId: string): PuzzleQuestion[] | null {
  if (!courseId || !Number.isInteger(lessonId) || lessonId <= 0) return null;
  return getCached<PuzzleQuestion[]>(`puzzles:${courseId}:${lessonId}`);
}

export function getCachedUserProgressSnapshot(courseId: string): ApiProgressPayload | null {
  if (!courseId) return null;
  return getCached<ApiProgressPayload>(userCacheKey(`progress:${courseId}`));
}

async function ensureSessionToken(): Promise<string> {
  const centralToken = getAccessToken();
  if (centralToken) {
    return centralToken;
  }

  // Attempt silent central-auth session refresh first
  await restore().catch(() => undefined);
  const refreshedCentral = getAccessToken();
  if (refreshedCentral) {
    return refreshedCentral;
  }

  // Development-only convenience fallback when running standalone without central-auth cookie
  const user = getStoredUser();
  if (IS_DEV && user.email) {
    if (devFallbackToken && devFallbackEmail === user.email) {
      return devFallbackToken;
    }

    const res = await fetch(`${API_BASE}/auth/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email, name: user.fullName || user.email.split('@')[0] }),
    });

    if (res.ok) {
      const json = await res.json();
      devFallbackToken = json.token;
      devFallbackEmail = user.email;
      return json.token;
    }
  }

  throw new Error('Authentication required. Please sign in to continue.');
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

  let usedToken: string | null = null;
  if (requiresAuth) {
    usedToken = await ensureSessionToken();
    headers.Authorization = `Bearer ${usedToken}`;
  }

  let res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && requiresAuth) {
    if (usedToken && usedToken === getAccessToken()) {
      rejectAccessToken(usedToken);
    }
    devFallbackToken = null;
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

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export interface ApiCourse {
  courseId: string;
  title: string;
  description: string;
  level: string;
  totalLessons: number;
  category?: string;
  icon?: string;
  status?: 'draft' | 'published';
}

export interface ApiLessonSummary {
  lessonId: number;
  courseId: string;
  moduleId?: string | null;
  moduleTitle?: string | null;
  moduleOrder?: number | null;
  title: string;
  level: string;
  minutes: number;
  order: number;
  glyph?: string;
  tone?: string;
  status?: 'draft' | 'published';
}

export interface ApiLessonDetail extends ApiLessonSummary {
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
    kind: 'code' | 'transcript' | 'pdf' | 'link';
    url?: string;
  }>;
  transcript?: LessonTranscript | null;
  video?: {
    title?: string;
    url?: string;
    durationSeconds?: number;
    startSec?: number;
    caption?: string;
    code?: string;
    captions?: string[];
    provider?: string;
    thumbnailUrl?: string;
    markers?: Array<{ sec: number; label: string; description?: string; checkpoint?: boolean }>;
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
  streakDays?: number;
  stats: ProgressStats;
  insight: ProgressInsight | null;
  lessons: ProgressLesson[];
}

export async function fetchCourses(force = false): Promise<ApiCourse[]> {
  return withCache(
    'courses:list',
    async () => {
      const json = await apiRequest<{ data: ApiCourse[] }>('/courses?limit=100');
      return json.data;
    },
    force
  );
}

export async function fetchCourse(courseId: string, force = false): Promise<ApiCourse> {
  return withCache(
    `course:${courseId}`,
    async () => {
      const json = await apiRequest<{ data: ApiCourse }>(`/courses/${encodeURIComponent(courseId)}`);
      return json.data;
    },
    force
  );
}

export async function fetchLessons(
  courseId: string,
  level?: string,
  view: 'summary' | 'full' = 'summary',
  force = false
): Promise<ApiLessonSummary[]> {
  const params = new URLSearchParams({ courseId, view });
  if (level) params.set('level', level);
  const key = `lessons:${courseId}:${level || 'all'}:${view}`;
  return withCache(
    key,
    async () => {
      const json = await apiRequest<{ data: ApiLessonSummary[] }>(`/lessons?${params.toString()}`);
      return json.data;
    },
    force
  );
}

export async function fetchLessonDetail(lessonId: number, force = false): Promise<ApiLessonDetail> {
  return withCache(
    `lesson:${lessonId}`,
    async () => {
      const json = await apiRequest<{ data: ApiLessonDetail }>(`/lessons/${lessonId}`);
      return json.data;
    },
    force
  );
}

export async function completeLesson(
  lessonId: number,
  courseId: string
): Promise<{
  xpAwarded: number;
  data: { completedLessons: number[]; currentLessonId: number; totalXp: number; streakDays: number };
}> {
  const res = await apiRequest<{
    xpAwarded: number;
    data: { completedLessons: number[]; currentLessonId: number; totalXp: number; streakDays: number };
  }>(
    '/progress/complete-lesson',
    {
      method: 'POST',
      body: JSON.stringify({ lessonId, courseId }),
    },
    true
  );
  invalidateTheoryDojoCache(courseId);
  return res;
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
  courseId: string
): Promise<PuzzleQuestion[]> {
  const params = new URLSearchParams({ courseId, lessonId: String(lessonId) });
  return withCache(`puzzles:${courseId}:${lessonId}`, async () => {
    const json = await apiRequest<{
      data: Array<{
        puzzleId: number;
        topic: string;
        prompt: string;
        instruction: string;
        fileName: string;
        code: string;
        hint: string;
        xpReward?: number;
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
      xpReward: p.xpReward ?? 25,
    }));
  });
}

export async function submitPuzzleBatch(
  lessonId: number,
  answers: Record<number, string>,
  courseId: string,
  idempotencyKey?: string
): Promise<PuzzleSubmitResult> {
  const key = idempotencyKey || createIdempotencyKey();
  const json = await apiRequest<{ data: PuzzleSubmitResult }>(
    '/puzzles/submit',
    {
      method: 'POST',
      headers: {
        'X-Idempotency-Key': key,
      },
      body: JSON.stringify({ lessonId, courseId, answers }),
    },
    true
  );
  invalidateTheoryDojoCache(courseId);
  return json.data;
}

export async function fetchUserProgress(courseId: string, force = false): Promise<ApiProgressPayload> {
  const params = new URLSearchParams({ courseId });
  const key = userCacheKey(`progress:${courseId}`);
  return withCache(
    key,
    async () => {
      const json = await apiRequest<{ data: ApiProgressPayload }>(`/progress?${params.toString()}`, {}, true);
      return json.data;
    },
    force
  );
}

export async function fetchAttemptReview(attemptId: string): Promise<AttemptReviewData> {
  const key = userCacheKey(`attempt:${attemptId}`);
  return withCache(key, async () => {
    const json = await apiRequest<{ data: AttemptReviewData }>(
      `/progress/attempts/${encodeURIComponent(attemptId)}`,
      {},
      true
    );
    return json.data;
  });
}

export function prefetchLessonDetail(lessonId: number): void {
  if (!Number.isInteger(lessonId) || lessonId <= 0) return;
  void fetchLessonDetail(lessonId).catch(() => undefined);
}

export function prefetchPuzzlesByLesson(lessonId: number, courseId: string): void {
  if (!courseId || !Number.isInteger(lessonId) || lessonId <= 0) return;
  void fetchPuzzlesByLesson(lessonId, courseId).catch(() => undefined);
}

export function prefetchUserProgress(courseId: string): void {
  if (!courseId) return;
  void fetchUserProgress(courseId).catch(() => undefined);
}

export function prefetchAttemptReview(attemptId: string): void {
  if (!attemptId) return;
  void fetchAttemptReview(attemptId).catch(() => undefined);
}

export function prefetchCourseWorkspace(courseId: string, lessonId?: number): void {
  if (!courseId) return;
  void fetchCourse(courseId).catch(() => undefined);
  void fetchLessons(courseId, undefined, 'summary').catch(() => undefined);
  void fetchUserProgress(courseId).catch(() => undefined);
  if (lessonId && Number.isInteger(lessonId) && lessonId > 0) {
    void fetchLessonDetail(lessonId).catch(() => undefined);
  }
}

export function mapLessonToSidebarItems(
  rawLessons: ApiLessonSummary[],
  completedIds: number[],
  activeLessonId: number
): CourseLesson[] {
  const completedSet = new Set(completedIds);
  return rawLessons.map((l) => ({
    id: l.lessonId,
    title: l.title,
    minutes: l.minutes,
    level: l.level,
    order: l.order,
    moduleId: l.moduleId ?? null,
    moduleTitle: l.moduleTitle ?? null,
    moduleOrder: l.moduleOrder ?? null,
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
    url: r.url,
  }));
}

export function mapLessonToVideo(raw: ApiLessonDetail): VideoLessonData | null {
  if (!raw.video?.url) return null;
  const markers = [...(raw.video.markers || [])].sort((a, b) => a.sec - b.sec);
  const checkpoints = [...(raw.video.checkpoints || [])].sort((a, b) => a.sec - b.sec);
  return {
    title: raw.video.title || raw.title,
    durationSec: raw.video.durationSeconds || 0,
    startSec: raw.video.startSec || 0,
    caption: raw.video.caption || '',
    code: raw.video.code || '',
    videoUrl: raw.video.url,
    thumbnailUrl: raw.video.thumbnailUrl || '',
    captions: raw.video.captions || [],
    markers,
    checkpoints,
  };
}
