import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getStoredUser } from '../../../utils/auth';
import {
  ArenaApiError,
  createArenaApiClient,
  mapChallengeDetail,
  mapChallengeListItem,
} from '../services/arenaApi';
import { connectArenaSessionSocket } from '../services/arenaSocket';
import { getArenaAccessToken, rejectAccessToken, subscribeAccessToken } from '../services/authToken';
import type {
  Attempt,
  AttemptStatus,
  Challenge,
  ChallengeFilters,
  CompletedRun,
  LeaderboardPeriod,
  Profile,
  SessionAttemptDTO,
  SessionDTO,
  XpAwardBreakdownDTO,
} from '../types/arena';
import { levelInfo } from '../utils/arena';
import { ArenaContext, type ArenaContextValue } from './ArenaContext';

const CATALOG_PAGE_SIZE = 6;
const DEFAULT_TECHNOLOGIES = ['React', 'Node.js', 'JavaScript'];

const PERIOD_LABELS: Record<LeaderboardPeriod['id'], string> = {
  global: 'Global',
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  badges: 'Badges',
};

function mapBackendSessionStatus(status: SessionDTO['status'], hasFailedAttempt: boolean): AttemptStatus {
  switch (status) {
    case 'active':
      return hasFailedAttempt ? 'incorrect' : 'running';
    case 'pending_evaluation':
      return 'pending';
    case 'completed':
      return 'completed';
    case 'no_lives':
      return 'no-lives';
    case 'expired':
      return 'expired';
    case 'surrendered':
      return 'surrendered';
  }
}

function buildFilesMap(
  session: SessionDTO,
  challenge?: Challenge,
): { filesByPath: Record<string, string>; activeFilePath: string } {
  const filesByPath: Record<string, string> = {};
  if (challenge) {
    for (const file of challenge.starterFiles) {
      filesByPath[file.path] = file.content;
    }
  }
  for (const file of session.currentFiles) {
    filesByPath[file.path] = file.content;
  }
  const activeFilePath =
    challenge?.editablePaths[0] ??
    session.currentFiles[0]?.path ??
    Object.keys(filesByPath)[0] ??
    'index.js';
  return { filesByPath, activeFilePath };
}

function toFriendlyError(err: unknown): string {
  if (err instanceof ArenaApiError) {
    if (err.code === 'unauthorized') return 'Sign in to DevCraft to continue.';
    if (err.code === 'forbidden') return 'Your current account does not have permission for this Arena action.';
    if (err.code === 'rate_limited') {
      return err.retryAfterSeconds
        ? `Too many requests. Retry in ${err.retryAfterSeconds}s.`
        : 'Too many requests. Please wait a moment.';
    }
    return err.message;
  }
  return err instanceof Error ? err.message : 'Unexpected backend communication error.';
}

export function ArenaProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(() => ({ token: getArenaAccessToken(), version: 0 }));
  useLayoutEffect(() => {
    const sync = () => {
      const token = getArenaAccessToken();
      setSession(previous => previous.token === token ? previous : { token, version: previous.version + 1 });
    };
    const unsubscribe = subscribeAccessToken(sync);
    sync();
    return unsubscribe;
  }, []);

  return <ArenaSession key={session.version} authToken={session.token}>{children}</ArenaSession>;
}

function ArenaSession({ children, authToken }: { children: ReactNode; authToken: string | null }) {
  const api = useMemo(() => createArenaApiClient({
    tokenProvider: () => getArenaAccessToken() === authToken ? authToken : null,
    onUnauthorized: rejectAccessToken,
  }), [authToken]);
  const [user, setUser] = useState(getStoredUser);
  const [hydrating, setHydrating] = useState(() => Boolean(authToken));
  const [authSubject, setAuthSubject] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [challengeCache, setChallengeCache] = useState<Record<string, Challenge>>({});
  const [challengesLoading, setChallengesLoading] = useState(false);
  const [challengesLoadingMore, setChallengesLoadingMore] = useState(false);
  const [challengesNextCursor, setChallengesNextCursor] = useState<string | null>(null);
  const [challengesError, setChallengesError] = useState<string | null>(null);
  const [challengeFilters, setChallengeFilters] = useState<ChallengeFilters>({});
  const [availableTechnologies, setAvailableTechnologies] = useState<string[]>(DEFAULT_TECHNOLOGIES);

  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [lastAttempt, setLastAttempt] = useState<SessionAttemptDTO | null>(null);
  const [lastRun, setLastRun] = useState<CompletedRun | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState(0);

  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [progressState, setProgressState] = useState({
    totalXp: 0,
    arenaXp: 0,
    dailyXp: 0,
    weeklyXp: 0,
    monthlyXp: 0,
    solved: 0,
    rank: null as number | null,
    activeBadgeCount: 0,
    streakMilestones: [] as number[],
  });
  const [xpHistory, setXpHistory] = useState<ArenaContextValue['xpHistory']>([]);
  const [badges, setBadges] = useState<ArenaContextValue['badges']>([]);

  const progressRequest = useRef(0);
  const catalogRequestRef = useRef(0);
  const catalogLoadingMoreRef = useRef(false);
  const catalogFiltersRef = useRef<ChallengeFilters>({});
  const challengesNextCursorRef = useRef<string | null>(null);
  const attemptRef = useRef<Attempt | null>(null);
  attemptRef.current = attempt;
  const challengeCacheRef = useRef<Record<string, Challenge>>({});
  challengeCacheRef.current = challengeCache;

  useEffect(() => {
    const syncUser = () => setUser(getStoredUser());
    window.addEventListener('storage', syncUser);
    window.addEventListener('devcraft_user_changed', syncUser);
    return () => {
      window.removeEventListener('storage', syncUser);
      window.removeEventListener('devcraft_user_changed', syncUser);
    };
  }, []);

  const syncServerClock = useCallback((serverTimeIso?: string) => {
    if (!serverTimeIso) return;
    const parsed = Date.parse(serverTimeIso);
    if (!Number.isNaN(parsed)) {
      setServerClockOffsetMs(parsed - Date.now());
    }
  }, []);

  const applySessionPayload = useCallback(
    (
      session: SessionDTO,
      serverTime: string | undefined,
      attempts: SessionAttemptDTO[],
      backendChallenge?: import('../services/arenaApi').BackendChallengeDetail,
      preserveUserEdits = false,
      forceStatus?: AttemptStatus,
    ) => {
      syncServerClock(serverTime);
      let mappedChallenge: Challenge | undefined = challengeCacheRef.current[session.challengeSlug];
      if (backendChallenge) {
        const nextChallenge = mapChallengeDetail(backendChallenge);
        mappedChallenge = nextChallenge;
        setChallengeCache(prev => ({ ...prev, [nextChallenge.id]: nextChallenge }));
        setChallenges(prev => prev.map(item => (item.id === nextChallenge.id ? nextChallenge : item)));
      }

      const latestAttempt = attempts.length > 0 ? attempts[attempts.length - 1] : null;
      if (latestAttempt) setLastAttempt(latestAttempt);

      const { filesByPath: serverFiles, activeFilePath } = buildFilesMap(session, mappedChallenge);
      const prevAttempt = attemptRef.current;
      const usePrevFiles =
        preserveUserEdits &&
        prevAttempt &&
        prevAttempt.sessionId === session.id &&
        Object.keys(prevAttempt.filesByPath).length > 0;

      const filesByPath = usePrevFiles ? prevAttempt.filesByPath : serverFiles;
      const chosenPath = usePrevFiles ? prevAttempt.activeFilePath : activeFilePath;
      const failedRecently = Boolean(
        latestAttempt &&
          latestAttempt.evaluationStatus !== 'passed' &&
          latestAttempt.evaluationStatus !== 'pending' &&
          latestAttempt.evaluationStatus !== 'infra_error',
      );
      const status = forceStatus ?? mapBackendSessionStatus(session.status, failedRecently);

      const nextAttempt: Attempt = {
        sessionId: session.id,
        challengeId: session.challengeSlug,
        livesLeft: session.livesRemaining,
        startedAt: Date.parse(session.startedAt),
        deadline: Date.parse(session.deadlineAt),
        code: filesByPath[chosenPath] ?? '',
        filesByPath,
        activeFilePath: chosenPath,
        status,
        stateVersion: session.stateVersion,
        feedback: latestAttempt?.feedback ?? null,
      };
      attemptRef.current = nextAttempt;
      setAttempt(nextAttempt);
      return nextAttempt;
    },
    [syncServerClock],
  );

  const refreshCatalog = useCallback(async (filters?: ChallengeFilters) => {
    const activeFilters = filters !== undefined ? filters : catalogFiltersRef.current;
    if (filters !== undefined) {
      catalogFiltersRef.current = activeFilters;
      setChallengeFilters(activeFilters);
    }
    const requestId = ++catalogRequestRef.current;
    challengesNextCursorRef.current = null;
    setChallengesNextCursor(null);
    catalogLoadingMoreRef.current = false;
    setChallengesLoadingMore(false);

    if (!authToken) {
      setChallenges([]);
      setChallengesError(null);
      setChallengesLoading(false);
      return;
    }
    setChallengesLoading(true);
    setChallengesError(null);
    try {
      const response = await api.listChallenges({ ...activeFilters, limit: CATALOG_PAGE_SIZE });
      if (requestId !== catalogRequestRef.current || getArenaAccessToken() !== authToken) return;
      const mapped = response.items.map(item => {
        const cached = challengeCacheRef.current[item.slug];
        return cached && cached.revisionId === item.revisionId ? cached : mapChallengeListItem(item);
      });
      setChallenges(mapped);
      challengesNextCursorRef.current = response.nextCursor;
      setChallengesNextCursor(response.nextCursor);
      setAvailableTechnologies(prev => {
        const next = new Set(prev);
        for (const item of response.items) {
          if (item.technology) next.add(item.technology);
        }
        return next.size === prev.length ? prev : Array.from(next);
      });
    } catch (err) {
      if (requestId !== catalogRequestRef.current || getArenaAccessToken() !== authToken) return;
      setChallengesError(toFriendlyError(err));
    } finally {
      if (requestId === catalogRequestRef.current) {
        setChallengesLoading(false);
      }
    }
  }, [api, authToken]);

  const loadMoreChallenges = useCallback(async () => {
    const cursor = challengesNextCursorRef.current;
    if (!authToken || !cursor || catalogLoadingMoreRef.current) return;
    const requestId = catalogRequestRef.current;
    const activeFilters = catalogFiltersRef.current;
    catalogLoadingMoreRef.current = true;
    setChallengesLoadingMore(true);
    setChallengesError(null);
    try {
      const response = await api.listChallenges({ ...activeFilters, cursor, limit: CATALOG_PAGE_SIZE });
      if (requestId !== catalogRequestRef.current || getArenaAccessToken() !== authToken) return;
      const mapped = response.items.map(item => {
        const cached = challengeCacheRef.current[item.slug];
        return cached && cached.revisionId === item.revisionId ? cached : mapChallengeListItem(item);
      });
      setChallenges(prev => {
        const seen = new Set(prev.map(c => c.id));
        return [...prev, ...mapped.filter(c => !seen.has(c.id))];
      });
      challengesNextCursorRef.current = response.nextCursor;
      setChallengesNextCursor(response.nextCursor);
      setAvailableTechnologies(prev => {
        const next = new Set(prev);
        for (const item of response.items) {
          if (item.technology) next.add(item.technology);
        }
        return next.size === prev.length ? prev : Array.from(next);
      });
    } catch (err) {
      if (requestId !== catalogRequestRef.current || getArenaAccessToken() !== authToken) return;
      setChallengesError(toFriendlyError(err));
    } finally {
      if (requestId === catalogRequestRef.current) {
        catalogLoadingMoreRef.current = false;
        setChallengesLoadingMore(false);
      }
    }
  }, [api, authToken]);

  const loadChallengeDetail = useCallback(
    async (slug: string): Promise<Challenge | undefined> => {
      if (!authSubject) return undefined;
      const cached = challengeCacheRef.current[slug];
      if (cached && cached.starterFiles.length > 0) return cached;
      try {
        const detail = await api.getChallenge(slug);
        const mapped = mapChallengeDetail(detail);
        setChallengeCache(prev => ({ ...prev, [slug]: mapped }));
        setChallenges(prev => {
          const exists = prev.some(c => c.id === slug);
          if (exists) return prev.map(c => (c.id === slug ? mapped : c));
          const hasFilters = Boolean(catalogFiltersRef.current.difficulty || catalogFiltersRef.current.tech);
          return hasFilters ? prev : [...prev, mapped];
        });
        return mapped;
      } catch (err) {
        setActionError(toFriendlyError(err));
        return undefined;
      }
    },
    [api, authSubject],
  );

  const refreshProgress = useCallback(async () => {
    if (!authToken) return;
    const request = ++progressRequest.current;
    try {
      const [prog, hist, badgeRes, globalBoard] = await Promise.all([
        api.getMyProgress(),
        api.getMyXpHistory(25),
        api.getMyBadges(),
        api.getLeaderboard('global', 1).catch(() => null),
      ]);
      if (request !== progressRequest.current || getArenaAccessToken() !== authToken) return;
      setCompletedIds(prog.solvedSlugs);
      setProgressState({
        totalXp: prog.totalXp,
        arenaXp: prog.arenaXp,
        dailyXp: prog.dailyXp,
        weeklyXp: prog.weeklyXp,
        monthlyXp: prog.monthlyXp,
        solved: prog.solved,
        rank: globalBoard?.you?.rank ?? null,
        activeBadgeCount: prog.activeBadgeCount,
        streakMilestones: prog.streakMilestones,
      });
      setXpHistory(hist.items);
      setBadges(badgeRes.badges);
    } catch (err) {
      if (err instanceof ArenaApiError && err.code === 'unauthorized') {
        setAuthError(toFriendlyError(err));
      }
    }
  }, [api, authToken]);

  // Initial authenticated hydration + active session recovery on mount/token change.
  useEffect(() => {
    if (!authToken) return;

    let cancelled = false;
    setHydrating(true);
    async function hydrate() {
      try {
        try {
          const me = await api.getAuthMe();
          if (cancelled) return;
          setAuthSubject(me.subject);
          setAuthError(null);
        } catch (err) {
          if (cancelled) return;
          setAuthSubject(null);
          setAuthError(toFriendlyError(err));
          return;
        }

        await Promise.all([refreshCatalog(), refreshProgress()]);
        if (cancelled) return;

        try {
          const active = await api.getActiveSession();
          if (!cancelled) {
            applySessionPayload(active, active.serverTime, active.attempts, active.challenge, false);
          }
        } catch (err) {
          if (err instanceof ArenaApiError && err.code === 'not_found') {
            // No active session — normal idle state.
          }
        }
      } finally {
        if (!cancelled) setHydrating(false);
      }
    }
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [api, authToken, refreshCatalog, refreshProgress, applySessionPayload]);

  // Socket.IO connection for the active/pending session room.
  const activeSessionId = attempt?.sessionId ?? null;
  const sessionIsLive =
    attempt?.status === 'running' || attempt?.status === 'pending' || attempt?.status === 'incorrect';

  useEffect(() => {
    if (!authSubject || !activeSessionId || !sessionIsLive) return;

    const conn = connectArenaSessionSocket(activeSessionId, {
      onSessionUpdated: envelope => {
        syncServerClock(envelope.serverTime);
        const nextStatus = envelope.status as SessionDTO['status'] | undefined;
        const nextLives = typeof envelope.livesRemaining === 'number' ? envelope.livesRemaining : undefined;
        setAttempt(prev => {
          if (!prev || prev.sessionId !== envelope.sessionId) return prev;
          if (envelope.version < prev.stateVersion) return prev;
          const mappedStatus = nextStatus
            ? mapBackendSessionStatus(nextStatus, prev.status === 'incorrect')
            : prev.status;
          return {
            ...prev,
            livesLeft: nextLives ?? prev.livesLeft,
            status: mappedStatus,
            stateVersion: envelope.version,
          };
        });
      },
      onAttemptEvaluated: envelope => {
        syncServerClock(envelope.serverTime);
        setLastAttempt(prev => ({
          id: String(envelope.attemptId ?? prev?.id ?? ''),
          sessionId: envelope.sessionId,
          attemptNo: typeof envelope.attemptNo === 'number' ? envelope.attemptNo : (prev?.attemptNo ?? 1),
          submittedAt: envelope.serverTime,
          receiptRemainingSeconds: prev?.receiptRemainingSeconds ?? 0,
          receiptLivesRemaining: prev?.receiptLivesRemaining ?? 3,
          evaluationStatus: (envelope.verdict as SessionAttemptDTO['evaluationStatus']) ?? 'infra_error',
          feedback: {
            summary: String(envelope.summary ?? ''),
            passedTests: typeof envelope.passedTests === 'number' ? envelope.passedTests : 0,
            totalTests: typeof envelope.totalTests === 'number' ? envelope.totalTests : 0,
            failedTests: Array.isArray(envelope.failedTests) ? envelope.failedTests : [],
            diagnostics: prev?.feedback?.diagnostics ?? { terminalLogs: [], browserLogs: [], compilerErrors: [] },
          },
          executionTimeMs: prev?.executionTimeMs ?? null,
          queueTimeMs: prev?.queueTimeMs ?? null,
          memoryBytes: prev?.memoryBytes ?? null,
        }));
      },
      onDiagnosticsAvailable: envelope => {
        const diag = {
          terminalLogs: Array.isArray(envelope.terminalLogs) ? envelope.terminalLogs.map(String) : [],
          browserLogs: Array.isArray(envelope.browserLogs) ? envelope.browserLogs.map(String) : [],
          compilerErrors: Array.isArray(envelope.compilerErrors) ? envelope.compilerErrors.map(String) : [],
        };
        setAttempt(prev =>
          prev && prev.sessionId === envelope.sessionId
            ? {
                ...prev,
                feedback: {
                  summary: prev.feedback?.summary ?? '',
                  passedTests: prev.feedback?.passedTests ?? 0,
                  totalTests: prev.feedback?.totalTests ?? 0,
                  failedTests: prev.feedback?.failedTests ?? [],
                  diagnostics: diag,
                },
              }
            : prev,
        );
      },
      onXpAwarded: envelope => {
        const current = attemptRef.current;
        if (!current || current.sessionId !== envelope.sessionId) return;
        const awardAmount = typeof envelope.amount === 'number' ? envelope.amount : 0;
        setLastRun({
          challengeId: current.challengeId,
          xpEarned: awardAmount,
          baseXP: typeof envelope.baseXP === 'number' ? envelope.baseXP : undefined,
          timeBonus: typeof envelope.timeBonus === 'number' ? envelope.timeBonus : undefined,
          livesBonus: typeof envelope.livesBonus === 'number' ? envelope.livesBonus : undefined,
          timeTakenMs: Math.max(0, Date.parse(envelope.serverTime) - current.startedAt),
          livesLeft: current.livesLeft,
          newlyGrantedBadges: Array.isArray(envelope.newlyGrantedBadges)
            ? envelope.newlyGrantedBadges.map(String)
            : undefined,
        });
        void refreshProgress();
      },
      onReconnect: async reconnectedSessionId => {
        try {
          const fresh = await api.getSession(reconnectedSessionId);
          applySessionPayload(fresh, fresh.serverTime, fresh.attempts, fresh.challenge, true);
          await refreshProgress();
        } catch {
          // ignore transient refresh failure
        }
      },
      onAuthExpired: () => {
        setAuthError('Your authentication session expired. Please sign in again.');
      },
    });

    return () => {
      conn.disconnect();
    };
  }, [api, authSubject, activeSessionId, sessionIsLive, syncServerClock, applySessionPayload, refreshProgress]);

  // Server-authoritative deadline expiry sync (verifies with backend instead of inventing local outcomes).
  const activeDeadline =
    attempt && (attempt.status === 'running' || attempt.status === 'incorrect') ? attempt.deadline : null;

  useEffect(() => {
    if (!activeDeadline || !attemptRef.current) return;
    const targetSessionId = attemptRef.current.sessionId;
    const msLeft = Math.max(50, activeDeadline - (Date.now() + serverClockOffsetMs) + 150);
    const timer = window.setTimeout(async () => {
      try {
        const latest = await api.getSession(targetSessionId);
        applySessionPayload(latest, latest.serverTime, latest.attempts, latest.challenge, true);
      } catch {
        // ignore if session already closed
      }
    }, msLeft);
    return () => window.clearTimeout(timer);
  }, [api, activeDeadline, serverClockOffsetMs, applySessionPayload]);

  const startAttempt = useCallback(
    async (challengeSlug: string): Promise<Attempt | null> => {
      if (!authSubject) return null;
      setActionError(null);
      try {
        const started = await api.startSession(challengeSlug);
        const created = applySessionPayload(started, started.serverTime, [], started.challenge, false, 'running');
        setLastRun(null);
        setLastAttempt(null);
        return created;
      } catch (err) {
        if (err instanceof ArenaApiError && err.code === 'conflict') {
          try {
            const active = await api.getActiveSession();
            if (active.challengeSlug === challengeSlug) {
              return applySessionPayload(active, active.serverTime, active.attempts, active.challenge, false);
            }
          } catch {
            // fall through to display conflict message
          }
        }
        setActionError(toFriendlyError(err));
        return null;
      }
    },
    [api, applySessionPayload, authSubject],
  );

  const updateCode = useCallback((code: string, filePath?: string) => {
    setAttempt(prev => {
      if (!prev || prev.status !== 'running') return prev;
      const targetPath = filePath ?? prev.activeFilePath;
      return {
        ...prev,
        code: targetPath === prev.activeFilePath ? code : prev.code,
        filesByPath: { ...prev.filesByPath, [targetPath]: code },
      };
    });
  }, []);

  const setActiveFilePath = useCallback((filePath: string) => {
    setAttempt(prev => {
      if (!prev || !Object.prototype.hasOwnProperty.call(prev.filesByPath, filePath)) return prev;
      return {
        ...prev,
        activeFilePath: filePath,
        code: prev.filesByPath[filePath] ?? '',
      };
    });
  }, []);

  const resetCode = useCallback(() => {
    setAttempt(prev => {
      if (!prev || prev.status !== 'running') return prev;
      const challenge = challengeCacheRef.current[prev.challengeId];
      if (!challenge) return prev;
      const starter = challenge.starterFiles.find(f => f.path === prev.activeFilePath);
      if (!starter) return prev;
      return {
        ...prev,
        code: starter.content,
        filesByPath: { ...prev.filesByPath, [prev.activeFilePath]: starter.content },
      };
    });
  }, []);

  const submitFix = useCallback(async () => {
    const current = attemptRef.current;
    if (!current || current.status !== 'running' || submitting) return;
    setActionError(null);
    setSubmitting(true);
    setAttempt(prev => (prev ? { ...prev, status: 'pending' } : prev));

    const challenge = challengeCacheRef.current[current.challengeId];
    const editablePaths = challenge?.editablePaths.length
      ? challenge.editablePaths
      : Object.keys(current.filesByPath);
    const files = editablePaths.map(path => ({
      path,
      content: current.filesByPath[path] ?? '',
    }));

    const idempotencyKey =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `sub-${current.sessionId}-${current.stateVersion}-${Date.now()}`;

    try {
      const result = await api.submitAttempt(current.sessionId, files, idempotencyKey);
      syncServerClock(result.serverTime);
      setLastAttempt(result.attempt);

      const isFailedSubmission =
        result.attempt.evaluationStatus !== 'passed' &&
        result.attempt.evaluationStatus !== 'pending' &&
        result.attempt.evaluationStatus !== 'infra_error';

      if (result.attempt.evaluationStatus === 'infra_error') {
        setActionError(result.attempt.feedback?.summary ?? 'Evaluator unavailable; no heart deducted.');
      }

      const nextStatus = mapBackendSessionStatus(result.session.status, isFailedSubmission);
      setAttempt(prev =>
        prev && prev.sessionId === result.session.id
          ? {
              ...prev,
              livesLeft: result.session.livesRemaining,
              status: nextStatus,
              stateVersion: result.session.stateVersion,
              feedback: result.attempt.feedback,
            }
          : prev,
      );

      if (result.session.status === 'completed') {
        const award: XpAwardBreakdownDTO | undefined = result.xpAward;
        setLastRun({
          challengeId: result.session.challengeSlug,
          xpEarned: award?.amount ?? result.session.xpAwarded,
          baseXP: award?.baseXP,
          timeBonus: award?.timeBonus,
          livesBonus: award?.livesBonus,
          timeTakenMs: Math.max(0, Date.parse(result.attempt.submittedAt) - Date.parse(result.session.startedAt)),
          livesLeft: result.session.livesRemaining,
          newlyGrantedBadges: award?.newlyGrantedBadges,
        });
        await refreshProgress();
      }
    } catch (err) {
      setActionError(toFriendlyError(err));
      try {
        const fresh = await api.getSession(current.sessionId);
        applySessionPayload(fresh, fresh.serverTime, fresh.attempts, fresh.challenge, true);
      } catch {
        setAttempt(prev => (prev && prev.status === 'pending' ? { ...prev, status: 'running' } : prev));
      }
    } finally {
      setSubmitting(false);
    }
  }, [api, submitting, syncServerClock, refreshProgress, applySessionPayload]);

  const surrenderAttempt = useCallback(async () => {
    const current = attemptRef.current;
    if (!current || submitting) return;
    setActionError(null);
    try {
      const updated = await api.surrenderSession(current.sessionId);
      syncServerClock(updated.serverTime);
      setAttempt(prev =>
        prev && prev.sessionId === updated.id
          ? {
              ...prev,
              status: mapBackendSessionStatus(updated.status, false),
              stateVersion: updated.stateVersion,
            }
          : prev,
      );
    } catch (err) {
      setActionError(toFriendlyError(err));
    }
  }, [api, submitting, syncServerClock]);

  const resumeAttempt = useCallback(async () => {
    const current = attemptRef.current;
    if (!current) return;
    setActionError(null);
    try {
      const fresh = await api.getSession(current.sessionId);
      const forcedStatus: AttemptStatus | undefined = fresh.status === 'active' ? 'running' : undefined;
      applySessionPayload(fresh, fresh.serverTime, fresh.attempts, fresh.challenge, true, forcedStatus);
    } catch (err) {
      setActionError(toFriendlyError(err));
    }
  }, [api, applySessionPayload]);

  const loadLeaderboard = useCallback(
    async (period: LeaderboardPeriod['id'], limit = 100): Promise<LeaderboardPeriod> => {
      const res = await api.getLeaderboard(period, limit);
      return {
        id: period,
        label: PERIOD_LABELS[period],
        learners: res.entries.map(entry => ({
          rank: entry.rank,
          userId: entry.userId,
          name: entry.displayName || entry.userId,
          level: levelInfo(entry.xp).level,
          xp: entry.xp,
          badges: typeof entry.badges === 'number' ? entry.badges : entry.score,
        })),
        you: res.you ? { rank: res.you.rank, xp: res.you.xp, score: res.you.score } : null,
        totalEligible: res.totalEligible,
        stale: res.stale,
        asOf: res.asOf,
        lastUpdatedAt: res.lastUpdatedAt === undefined ? res.asOf : res.lastUpdatedAt,
        nextUpdateAt: res.nextUpdateAt ?? null,
        cutoffAt: res.cutoffAt ?? null,
        scheduleTimezone: res.scheduleTimezone ?? 'Asia/Colombo',
        updateIntervalHours: res.updateIntervalHours ?? 24,
      };
    },
    [api],
  );

  const accountProfile = authSubject && user.subject === authSubject ? user : null;
  const profile: Profile = {
    firstName: accountProfile?.firstName ?? 'Learner',
    fullName: accountProfile?.fullName ?? 'Arena Learner',
    initials: accountProfile?.initials ?? 'AL',
    subject: authSubject,
    totalXp: progressState.totalXp,
    arenaXp: progressState.arenaXp,
    dailyXp: progressState.dailyXp,
    weeklyXp: progressState.weeklyXp,
    monthlyXp: progressState.monthlyXp,
    solved: progressState.solved,
    rank: progressState.rank,
    activeBadgeCount: progressState.activeBadgeCount,
    streakMilestones: progressState.streakMilestones,
  };

  const value: ArenaContextValue = {
    hydrating,
    challenges,
    challengesLoading,
    challengesLoadingMore,
    challengesHasMore: Boolean(challengesNextCursor),
    challengesError,
    challengeFilters,
    availableTechnologies,
    authRequired: !authSubject || Boolean(authError),
    authError,
    attempt,
    lastRun,
    lastAttempt,
    completedIds,
    profile,
    xpHistory,
    badges,
    submitting,
    actionError,
    serverClockOffsetMs,
    clearActionError: () => setActionError(null),
    refreshCatalog,
    loadMoreChallenges,
    loadChallengeDetail,
    refreshProgress,
    loadLeaderboard,
    startAttempt,
    updateCode,
    setActiveFilePath,
    resetCode,
    submitFix,
    surrenderAttempt,
    resumeAttempt,
  };

  return <ArenaContext.Provider value={value}>{children}</ArenaContext.Provider>;
}
