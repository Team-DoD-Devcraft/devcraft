import { getArenaAccessToken, rejectAccessToken } from './authToken';
import type {
  Challenge,
  Difficulty,
  LeaderboardPeriod,
  LeaderboardResponseDTO,
  ProgressDTO,
  RewardStateListDTO,
  SessionAttemptDTO,
  SessionDTO,
  SessionStartResponseDTO,
  SubmitAttemptResponseDTO,
  Tech,
  XpBadgeCatalogResponseDTO,
  XpHistoryResponseDTO,
} from '../types/arena';

export type ArenaApiErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'validation'
  | 'rate_limited'
  | 'unavailable'
  | 'server_error'
  | 'timeout'
  | 'network';

export class ArenaApiError extends Error {
  readonly status: number;
  readonly code: ArenaApiErrorCode;
  readonly retryAfterSeconds?: number;

  constructor(status: number, code: ArenaApiErrorCode, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'ArenaApiError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function resolveArenaBaseUrl(): string {
  const configured =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_ARENA_API_URL
      ? String(import.meta.env.VITE_ARENA_API_URL).trim()
      : '';
  return (configured || 'http://localhost:5003').replace(/\/+$/, '');
}

function mapStatusToCode(status: number): ArenaApiErrorCode {
  switch (status) {
    case 401:
      return 'unauthorized';
    case 403:
      return 'forbidden';
    case 404:
      return 'not_found';
    case 409:
      return 'conflict';
    case 400:
    case 413:
    case 422:
      return 'validation';
    case 429:
      return 'rate_limited';
    case 503:
      return 'unavailable';
    default:
      return 'server_error';
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  baseUrl?: string;
  tokenProvider?: () => string | null;
  onUnauthorized?: (token: string) => void;
  skipUnauthorizedCallback?: boolean;
  fetchImpl?: typeof fetch;
}

export async function arenaRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const baseUrl = (options.baseUrl ?? resolveArenaBaseUrl()).replace(/\/+$/, '');
  const fetchFn = options.fetchImpl ?? fetch;
  const tokenProvider = options.tokenProvider ?? getArenaAccessToken;
  const token = tokenProvider();
  if (!token) throw new ArenaApiError(401, 'unauthorized', 'Sign in to access Debug Arena.');
  const timeoutMs = options.timeoutMs ?? 10_000;

  const headers = new Headers(options.headers);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  headers.set('Authorization', 'Bearer ' + token);

  let response: Response;
  try {
    response = await fetchFn(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new ArenaApiError(408, 'timeout', 'Request timed out. Please retry.');
    }
    throw new ArenaApiError(0, 'network', 'Unable to reach Debug Arena backend.');
  }

  let parsed: unknown = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    parsed = await response.json().catch(() => null);
  }

  if (tokenProvider() !== token) throw new ArenaApiError(401, 'unauthorized', 'Authentication changed during this request.');

  if (!response.ok) {
    if (response.status === 401 && !options.skipUnauthorizedCallback) {
      const onUnauthorized = options.onUnauthorized ?? (options.tokenProvider ? undefined : rejectAccessToken);
      onUnauthorized?.(token);
    }
    const serverMsg =
      parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `Request failed with status ${response.status}`;
    const retryHeader = response.headers.get('retry-after');
    const retryAfter = retryHeader && /^\d+$/.test(retryHeader) ? Number(retryHeader) : undefined;
    throw new ArenaApiError(response.status, mapStatusToCode(response.status), serverMsg, retryAfter);
  }

  return parsed as T;
}

export interface BackendChallengeGuidance {
  shortProblem: string;
  bugLine: string;
  practise: string[];
  hint: string;
  checkMessage: string;
  insight: string;
  tip: string;
}

export interface BackendChallengeListItem {
  slug: string;
  displayOrder: number;
  revisionId: string;
  revisionNumber: number;
  title: string;
  technology: string;
  difficulty: Difficulty;
  description: string;
  baseXP: number;
  timeLimitSeconds: number;
}

export interface BackendChallengeDetail extends BackendChallengeListItem {
  prompt: string;
  expectedBehavior: string[];
  starterFiles: Array<{ path: string; content: string }>;
  editablePaths: string[];
  terminalLogs: string[];
  browserLogs: string[];
  guidance?: BackendChallengeGuidance;
}

function normalizeTech(technology: string): Tech {
  return technology === 'React' ? 'React' : 'Node.js';
}

export function mapChallengeListItem(item: BackendChallengeListItem): Challenge {
  return {
    id: item.slug,
    title: item.title,
    tech: normalizeTech(item.technology),
    technology: item.technology,
    difficulty: item.difficulty,
    xp: item.baseXP,
    minutes: Math.max(1, Math.round(item.timeLimitSeconds / 60)),
    timeLimitSeconds: item.timeLimitSeconds,
    summary: item.description,
    problem: item.description,
    shortProblem: item.description,
    expected: [],
    practise: [],
    fileName: '',
    language: item.technology === 'React' ? 'JavaScript (React)' : `JavaScript (${item.technology})`,
    code: '',
    starterFiles: [],
    editablePaths: [],
    terminalLogs: [],
    browserLogs: [],
    bugLine: '',
    hint: '',
    checkMessage: '',
    insight: '',
    tip: '',
    revisionId: item.revisionId,
    revisionNumber: item.revisionNumber,
  };
}

export function mapChallengeDetail(detail: BackendChallengeDetail): Challenge {
  const firstEditable = detail.editablePaths[0] ?? detail.starterFiles[0]?.path ?? 'index.js';
  const primaryFile = detail.starterFiles.find(file => file.path === firstEditable) ?? detail.starterFiles[0];
  const g = detail.guidance;
  return {
    id: detail.slug,
    title: detail.title,
    tech: normalizeTech(detail.technology),
    technology: detail.technology,
    difficulty: detail.difficulty,
    xp: detail.baseXP,
    minutes: Math.max(1, Math.round(detail.timeLimitSeconds / 60)),
    timeLimitSeconds: detail.timeLimitSeconds,
    summary: detail.description,
    problem: detail.prompt,
    shortProblem: g?.shortProblem ?? detail.description,
    expected: detail.expectedBehavior,
    practise: g?.practise ?? [],
    fileName: firstEditable,
    language: detail.technology === 'React' ? 'JavaScript (React)' : `JavaScript (${detail.technology})`,
    code: primaryFile?.content ?? '',
    starterFiles: detail.starterFiles,
    editablePaths: detail.editablePaths,
    terminalLogs: detail.terminalLogs,
    browserLogs: detail.browserLogs,
    bugLine: g?.bugLine ?? '',
    hint: g?.hint ?? 'Inspect the terminal and browser logs carefully before editing.',
    checkMessage: g?.checkMessage ?? 'All hidden behavioral checks passed.',
    insight: g?.insight ?? detail.description,
    tip: g?.tip ?? 'Verify edge cases before submitting your fix.',
    revisionId: detail.revisionId,
    revisionNumber: detail.revisionNumber,
  };
}

export function createArenaApiClient(config?: Pick<ApiRequestOptions, 'baseUrl' | 'tokenProvider' | 'onUnauthorized' | 'fetchImpl'>) {
  const call = <T,>(path: string, opts: ApiRequestOptions = {}) =>
    arenaRequest<T>(path, { ...config, ...opts });

  return {
    getAuthMe: () => call<{ subject: string; access: string[] }>('/api/v1/arena/auth/me'),

    listChallenges: (filters?: { difficulty?: Difficulty; tech?: string; limit?: number; cursor?: string }) => {
      const params = new URLSearchParams();
      if (filters?.difficulty) params.set('difficulty', filters.difficulty);
      if (filters?.tech) params.set('tech', filters.tech);
      if (filters?.limit !== undefined) params.set('limit', String(filters.limit));
      if (filters?.cursor) params.set('cursor', filters.cursor);
      const qs = params.toString();
      return call<{ items: BackendChallengeListItem[]; nextCursor: string | null }>(
        `/api/v1/arena/challenges${qs ? `?${qs}` : ''}`,
      );
    },

    getChallenge: (slug: string) =>
      call<BackendChallengeDetail>(`/api/v1/arena/challenges/${encodeURIComponent(slug)}`),

    startSession: (challengeSlug: string) =>
      call<SessionStartResponseDTO>('/api/v1/arena/sessions', {
        method: 'POST',
        body: { challengeSlug },
      }),

    getActiveSession: () =>
      call<SessionDTO & { serverTime: string; attempts: SessionAttemptDTO[]; challenge?: BackendChallengeDetail }>(
        '/api/v1/arena/sessions/active',
      ),

    getSession: (sessionId: string) =>
      call<SessionDTO & { serverTime: string; attempts: SessionAttemptDTO[]; challenge?: BackendChallengeDetail }>(
        `/api/v1/arena/sessions/${encodeURIComponent(sessionId)}`,
      ),

    listSessions: (limit = 20) =>
      call<{ items: SessionDTO[] }>(`/api/v1/arena/sessions?limit=${limit}`),

    getMyRewardStates: () =>
      call<RewardStateListDTO>('/api/v1/arena/sessions/reward-states', {
        skipUnauthorizedCallback: true,
      }),

    submitAttempt: (
      sessionId: string,
      files: Array<{ path: string; content: string }>,
      idempotencyKey: string,
    ) =>
      call<SubmitAttemptResponseDTO>(`/api/v1/arena/sessions/${encodeURIComponent(sessionId)}/attempts`, {
        method: 'POST',
        body: { files },
        headers: { 'Idempotency-Key': idempotencyKey },
        timeoutMs: 15_000,
      }),

    surrenderSession: (sessionId: string) =>
      call<SessionDTO & { serverTime: string }>(
        `/api/v1/arena/sessions/${encodeURIComponent(sessionId)}/surrender`,
        { method: 'POST' },
      ),

    getMyProgress: () => call<ProgressDTO>('/api/v1/arena/me/progress'),

    getMyXpHistory: (limit = 50) => call<XpHistoryResponseDTO>(`/api/v1/arena/me/xp?limit=${limit}`),

    getMyBadges: () => call<XpBadgeCatalogResponseDTO>('/api/v1/arena/me/badges'),

    getLeaderboard: (period: LeaderboardPeriod['id'], limit = 100) =>
      call<LeaderboardResponseDTO>(`/api/v1/leaderboards/${encodeURIComponent(period)}?limit=${limit}`),
  };
}

export const arenaApi = createArenaApiClient();
