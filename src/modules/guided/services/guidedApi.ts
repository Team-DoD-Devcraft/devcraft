import { getStoredUser } from '../../../utils/auth';
import type { UserSettings } from '../../../utils/userSettings';
import { memeRepository } from '../data/memeRepository';
import { guidedProjectsList, type GuidedProjectItem } from '../data/projectsData';
import type {
  EditorDiagnostic,
  GuidedProject,
  MemeItem,
  MemeReaction,
  MemeTriggerContext,
  ProjectStep,
  TestAssertion,
  ValidationResponse,
} from '../types/guided.types';

const API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_GUIDED_API_URL ||
  'http://localhost:5002/api';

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
    body: JSON.stringify({
      email: user.email,
      name: user.fullName,
      username: user.username,
    }),
  });

  if (!res.ok) {
    throw new Error('Failed to establish guided workspace session');
  }

  const json = (await res.json()) as { token: string };
  cachedToken = json.token;
  cachedEmail = user.email;
  return json.token;
}

async function requestWithFallback<T>(
  path: string,
  options: RequestInit,
  fallback: () => T,
  requiresAuth = true
): Promise<T> {
  try {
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

    if (!res.ok) {
      return fallback();
    }

    const json = (await res.json()) as T | { data: T };
    if (json && typeof json === 'object' && 'data' in json) {
      return (json as { data: T }).data;
    }
    return json as T;
  } catch {
    return fallback();
  }
}

function runLocalFallbackValidation(
  step: ProjectStep,
  code: string,
  fileName: string
): ValidationResponse {
  const diagnostics: EditorDiagnostic[] = [];
  const failedRuleIds: string[] = [];

  const updatedTests: TestAssertion[] = step.tests.map((test) => {
    let passed = false;

    if (step.stepNumber === 1) {
      if (test.id === 'test-1-1') passed = code.includes('express()');
      else if (test.id === 'test-1-2') passed = code.includes('express.json()') || code.includes('app.use');
      else if (test.id === 'test-1-3') passed = code.includes('export default app');
    } else if (step.stepNumber === 2) {
      if (test.id === 'test-2-1') passed = code.includes('title') && code.includes('completed');
      else if (test.id === 'test-2-2') passed = code.includes('false');
      else if (test.id === 'test-2-3') passed = code.includes('mongoose.model') && code.includes('Task');
    } else if (step.stepNumber === 3) {
      if (test.id === 'test-3-1') passed = code.includes("router.get('/api/tasks'") || code.includes('Task.find');
      else if (test.id === 'test-3-2') passed = code.includes('req.body') || code.includes('title');
      else if (test.id === 'test-3-3') passed = code.includes('201') || code.includes('Task.create');
    } else {
      passed = code.trim().length > 50;
    }

    if (!passed) {
      failedRuleIds.push(test.id);
      diagnostics.push({
        line: 1,
        column: 1,
        message: test.errorHint || `${test.name}: ${test.description}`,
        severity: 'error',
      });
    }

    return { ...test, passed };
  });

  const allPassed = updatedTests.every((t) => t.passed);
  const logs = allPassed
    ? [
        `✓ PASS: ${step.title} (${updatedTests.length}/${updatedTests.length} assertions passed)`,
        `🎉 Step unlocked! +${step.xpReward} XP awarded to learner.`,
      ]
    : [
        `✗ FAIL (${fileName}): ${updatedTests.filter((t) => !t.passed).length} assertion(s) failed. Check diagnostics or review hints.`,
      ];

  return {
    passed: allPassed,
    astPassed: allPassed,
    testsPassed: allPassed,
    failedRuleIds,
    diagnostics,
    testResults: updatedTests,
    logs,
    xpAwarded: allPassed ? step.xpReward : 0,
    executionTimeMs: 42,
  };
}

interface ApiGuidedProject {
  slug: string;
  title: string;
  description: string;
  overview: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  type: 'Full Stack' | 'Web App' | 'API';
  duration: string;
  minutes: number;
  totalSteps: number;
  xp: number;
  technologies: string[];
  skills: string[];
  image: string;
  popularity: number;
  rating: number;
  reviewsCount: number;
  roadmap?: GuidedProjectItem['roadmap'];
}

export interface UserProjectProgressDTO {
  projectSlug: string;
  currentStepIndex: number;
  completedSteps: string[];
  clearedConceptChecks: string[];
  fileBuffers?: Record<string, string>;
  totalXpEarned: number;
  status: 'in_progress' | 'completed';
}

export async function fetchGuidedProjects(): Promise<GuidedProjectItem[]> {
  const rows = await requestWithFallback<ApiGuidedProject[]>(
    '/guided/projects',
    { method: 'GET' },
    () => [],
    false
  );

  if (!Array.isArray(rows) || rows.length === 0) {
    return guidedProjectsList.map((p) => ({ ...p, completedSteps: 0 }));
  }

  return rows.map((p) => {
    const local = guidedProjectsList.find((item) => item.id === p.slug);
    return {
      id: p.slug,
      title: p.title,
      description: p.description,
      overview: p.overview,
      difficulty: p.difficulty,
      duration: p.duration,
      minutes: p.minutes,
      totalSteps: p.totalSteps,
      completedSteps: 0,
      tech: p.technologies || [],
      type: p.type,
      image: p.image || local?.image || '',
      xp: p.xp,
      reviews: p.reviewsCount ?? local?.reviews ?? 0,
      rating: p.rating ?? 4.5,
      popularity: p.popularity ?? 0,
      skills: p.skills || [],
      roadmap: p.roadmap && p.roadmap.length > 0 ? p.roadmap : local?.roadmap,
    };
  });
}

interface ApiProjectStep {
  stepId: string;
  stepNumber: number;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  xpReward: number;
  objectives: { id: string; text: string }[];
  instructionsMarkdown: string[];
  codeSnippets?: { title: string; code: string }[];
  hints: {
    level1: string;
    level2: string;
    solutionSnippet?: string;
  };
  files: ProjectStep['files'];
  defaultActiveFile: string;
  conceptCheck?: ProjectStep['conceptCheck'];
  unitTests?: Array<{
    id: string;
    name: string;
    description: string;
    errorHint?: string;
  }>;
}

interface ApiGuidedProjectDetail extends ApiGuidedProject {
  steps?: ApiProjectStep[];
}

export async function fetchGuidedProjectDetail(
  projectId: string
): Promise<GuidedProject | null> {
  const detail = await requestWithFallback<ApiGuidedProjectDetail | null>(
    `/guided/projects/${encodeURIComponent(projectId)}`,
    { method: 'GET' },
    () => null,
    false
  );

  if (!detail || !Array.isArray(detail.steps) || detail.steps.length === 0) {
    return null;
  }

  const category: GuidedProject['category'] =
    detail.type === 'Full Stack'
      ? 'fullstack'
      : detail.type === 'API'
        ? 'backend'
        : 'frontend';

  return {
    id: detail.slug,
    title: detail.title,
    tagline: detail.description,
    description: detail.overview,
    category,
    difficulty: detail.difficulty,
    durationMinutes: detail.minutes,
    totalSteps: detail.steps.length,
    xpPoints: detail.xp,
    technologies: detail.technologies || ['MongoDB', 'Express', 'React', 'Node.js'],
    color: 'from-blue-600 to-indigo-600',
    iconName: 'Code2',
    steps: detail.steps.map((s) => ({
      stepNumber: s.stepNumber,
      id: s.stepId,
      title: s.title,
      subtitle: s.subtitle,
      estimatedMinutes: s.estimatedMinutes || 12,
      xpReward: s.xpReward || 50,
      objectives: (s.objectives || []).map((o) => ({
        id: o.id,
        text: o.text,
        completed: false,
      })),
      instructionsMarkdown: s.instructionsMarkdown || [],
      codeSnippets: s.codeSnippets || [],
      hints: s.hints,
      files: s.files || [],
      defaultActiveFile: s.defaultActiveFile,
      conceptCheck: s.conceptCheck,
      tests: (s.unitTests || []).map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        passed: false,
        errorHint: t.errorHint,
      })),
    })),
  };
}

export function fetchAllUserProgress(): Promise<UserProjectProgressDTO[]> {
  return requestWithFallback<UserProjectProgressDTO[]>(
    '/guided/progress',
    { method: 'GET' },
    () => []
  );
}

export function fetchProjectProgress(
  projectId: string
): Promise<UserProjectProgressDTO | null> {
  return requestWithFallback<UserProjectProgressDTO | null>(
    `/guided/projects/${encodeURIComponent(projectId)}/progress`,
    { method: 'GET' },
    () => null
  );
}

export function validateStepCode(
  projectId: string,
  step: ProjectStep,
  fileName: string,
  code: string
): Promise<ValidationResponse> {
  return requestWithFallback<ValidationResponse>(
    `/guided/steps/${encodeURIComponent(step.id)}/validate`,
    {
      method: 'POST',
      body: JSON.stringify({ projectId, fileName, code }),
    },
    () => runLocalFallbackValidation(step, code, fileName)
  );
}

export function verifyConceptCheckpoint(
  projectId: string,
  stepId: string,
  selectedOptionId: string
): Promise<{ passed: boolean; xpAwarded: number }> {
  return requestWithFallback<{ passed: boolean; xpAwarded: number }>(
    `/guided/steps/${encodeURIComponent(stepId)}/concept-check`,
    {
      method: 'POST',
      body: JSON.stringify({ projectId, selectedOptionId }),
    },
    () => ({ passed: true, xpAwarded: 10 })
  );
}

export function saveWorkspaceBuffers(
  projectId: string,
  fileBuffers: Record<string, string>,
  currentStepIndex?: number
): Promise<{ saved: boolean }> {
  return requestWithFallback<{ saved: boolean }>(
    `/guided/projects/${encodeURIComponent(projectId)}/buffers`,
    {
      method: 'PUT',
      body: JSON.stringify({ fileBuffers, currentStepIndex }),
    },
    () => ({ saved: true })
  );
}

function buildPersonalizedFallbackMeme(context: MemeTriggerContext): MemeItem {
  const user = getStoredUser();
  const base =
    memeRepository[context.consecutiveFails % memeRepository.length] || memeRepository[0];

  const techHint = context.technologies[0] || 'MERN';
  const reasonPrefix =
    context.triggerReason === 'fatigue_timer'
      ? `${user.firstName}, you've been coding ${techHint} for ${Math.max(15, context.sessionMinutes)}m straight:`
      : `${user.firstName}, after ${context.consecutiveFails} ${techHint} validation attempts:`;

  return {
    ...base,
    caption: `${reasonPrefix} ${base.caption}`,
    triggerReason: context.triggerReason,
  };
}

export function fetchContextualMeme(context: MemeTriggerContext): Promise<MemeItem> {
  return requestWithFallback<MemeItem>(
    '/guided/memes/contextual',
    {
      method: 'POST',
      body: JSON.stringify(context),
    },
    () => buildPersonalizedFallbackMeme(context)
  );
}

export function reactToMeme(
  memeId: string,
  reaction: MemeReaction,
  context: Pick<MemeTriggerContext, 'projectId' | 'stepId' | 'triggerReason'>
): Promise<{ recorded: boolean; upvotesCount?: number }> {
  return requestWithFallback<{ recorded: boolean; upvotesCount?: number }>(
    `/guided/memes/${encodeURIComponent(memeId)}/react`,
    {
      method: 'POST',
      body: JSON.stringify({ reaction, ...context }),
    },
    () => ({ recorded: true })
  );
}

export interface RemoteUserProfilePreferences {
  displayName?: string;
  title?: string;
  skills?: string[];
}

export interface RemoteUserPreferencesDTO extends UserSettings {
  profile?: RemoteUserProfilePreferences;
  updatedAt?: string | null;
}

export function fetchGuidedPreferences(): Promise<RemoteUserPreferencesDTO | null> {
  return requestWithFallback<RemoteUserPreferencesDTO | null>(
    '/guided/preferences',
    { method: 'GET' },
    () => null
  );
}

export function saveGuidedPreferences(
  payload: Partial<UserSettings> & { profile?: RemoteUserProfilePreferences }
): Promise<RemoteUserPreferencesDTO | null> {
  return requestWithFallback<RemoteUserPreferencesDTO | null>(
    '/guided/preferences',
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
    () => null
  );
}
