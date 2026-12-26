import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getStoredUser } from '../../../utils/auth';
import {
  ArenaApiError,
  createArenaApiClient,
  mapChallengeDetail,
  mapChallengeListItem,
} from '../services/arenaApi';
import { connectArenaSessionSocket } from '../services/arenaSocket';
import { getArenaAccessToken, getArenaAccessTokenSubject, rejectAccessToken, subscribeAccessToken } from '../services/authToken';
import type {
  Attempt,
  AttemptStatus,
  Challenge,
  ChallengeFilters,
  ChallengeRewardStateDTO,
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

function serializeFilters(filters: ChallengeFilters): string {
  return `${filters.difficulty ?? ''}\0${filters.tech ?? ''}`;
}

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
  const [session, setSession] = useState(() => ({
    token: getArenaAccessToken(),
    subject: getArenaAccessTokenSubject(),
    version: 0,
  }));
  useLayoutEffect(() => {
    const sync = () => {
      const token = getArenaAccessToken();
      const subject = getArenaAccessTokenSubject();
      setSession(previous => {
        if (previous.token === token) return previous;
        const sameAuthenticatedUser = Boolean(previous.subject && subject && previous.subject === subject);
        return {
          token,
          subject,
          version: sameAuthenticatedUser ? previous.version : previous.version + 1,
        };
      });
    };
    const unsubscribe = subscribeAccessToken(sync);
    sync();
    return unsubscribe;
  }, []);

  return <ArenaSession key={session.version} authToken={session.token}>{children}</ArenaSession>;
}

function ArenaSession({ children, authToken }: { children: ReactNode; authToken: string | null }) {
  const authTokenRef = useRef(authToken);
  authTokenRef.current = authToken;
  const api = useMemo(() => createArenaApiClient({
    tokenProvider: () => {
      const current = authTokenRef.current;
      return current && getArenaAccessToken() === current ? current : null;
    },
    onUnauthorized: rejectAccessToken,
  }), []);
  const [user, setUser] = useState(getStoredUser);
  const [hydrating, setHydrating] = useState(() => Boolean(authToken));
  const [authSubject, setAuthSubject] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [catalogState, setCatalogState] = useState<{
    filterKey: string;
    items: Challenge[];
    nextCursor: string | null;
  }>({ filterKey: '', items: [], nextCursor: null });
  const [challengeCache, setChallengeCache] = useState<Record<string, Challenge>>({});
  const [challengesLoading, setChallengesLoading] = useState(false);
  const [challengesLoadingMore, setChallengesLoadingMore] = useState(false);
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
  const [rewardStates, setRewardStates] = useState<Record<string, ChallengeRewardStateDTO>>({});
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

  const [progressStatus, setProgressStatus] = useState<ArenaContextValue['progressStatus']>('loading');
  const [badgeStatus, setBadgeStatus] = useState<ArenaContextValue['badgeStatus']>('loading');
  const [rankStatus, setRankStatus] = useState<ArenaContextValue['rankStatus']>('loading');
  const [nextPublication, setNextPublication] = useState<string | null>(null);
  const progressRequest = useRef(0);
  const rewardRequestRef = useRef(0);
  const catalogRequestRef = useRef(0);
  const catalogLoadingMoreRef = useRef(false);
  const catalogFiltersRef = useRef<ChallengeFilters>({});
  const catalogStateRef = useRef(catalogState);
  catalogStateRef.current = catalogState;
  const hydratedRef = useRef(false);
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
        setCatalogState(prev => ({
          ...prev,
          items: prev.items.map(item => (item.id === nextChallenge.id ? nextChallenge : item)),
        }));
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
        practiceMode: Boolean(session.practiceMode),
        rewardEligible: session.rewardEligible !== false,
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
    const filterKey = serializeFilters(activeFilters);
    if (filters !== undefined) {
      catalogFiltersRef.current = activeFilters;
      setChallengeFilters(activeFilters);
    }
    const requestId = ++catalogRequestRef.current;
    catalogLoadingMoreRef.current = false;
    setChallengesLoadingMore(false);

    if (catalogStateRef.current.filterKey !== filterKey) {
      const emptyState = { filterKey, items: [] as Challenge[], nextCursor: null };
      catalogStateRef.current = emptyState;
      setCatalogState(emptyState);
    }

    const currentToken = authTokenRef.current;
    if (!currentToken) {
      const emptyState = { filterKey, items: [] as Challenge[], nextCursor: null };
      catalogStateRef.current = emptyState;
      setCatalogState(emptyState);
      setChallengesError(null);
      setChallengesLoading(false);
      return;
    }
    setChallengesLoading(true);
    setChallengesError(null);
    try {
      const response = await api.listChallenges({ ...activeFilters, limit: CATALOG_PAGE_SIZE });
      if (requestId !== catalogRequestRef.current || getArenaAccessToken() !== authTokenRef.current) return;
      const mapped = response.items.map(item => {
        const cached = challengeCacheRef.current[item.slug];
        return cached && cached.revisionId === item.revisionId ? cached : mapChallengeListItem(item);
      });
      const nextState = { filterKey, items: mapped, nextCursor: response.nextCursor };
      catalogStateRef.current = nextState;
      setCatalogState(nextState);
      setAvailableTechnologies(prev => {
        const next = new Set(prev);
        for (const item of response.items) {
          if (item.technology) next.add(item.technology);
        }
        return next.size === prev.length ? prev : Array.from(next);
      });
    } catch (err) {
      if (requestId !== catalogRequestRef.current || getArenaAccessToken() !== authTokenRef.current) return;
      setChallengesError(toFriendlyError(err));
    } finally {
      if (requestId === catalogRequestRef.current) {
        setChallengesLoading(false);
      }
    }
  }, [api]);

  const loadMoreChallenges = useCallback(async () => {
    const currentState = catalogStateRef.current;
    const cursor = currentState.nextCursor;
    const activeFilters = catalogFiltersRef.current;
    const filterKey = serializeFilters(activeFilters);
    if (!authTokenRef.current || !cursor || currentState.filterKey !== filterKey || catalogLoadingMoreRef.current) return;
    const requestId = catalogRequestRef.current;
    catalogLoadingMoreRef.current = true;
    setChallengesLoadingMore(true);
    setChallengesError(null);
    try {
      const response = await api.listChallenges({ ...activeFilters, cursor, limit: CATALOG_PAGE_SIZE });
      if (requestId !== catalogRequestRef.current || getArenaAccessToken() !== authTokenRef.current) return;
      const mapped = response.items.map(item => {
        const cached = challengeCacheRef.current[item.slug];
        return cached && cached.revisionId === item.revisionId ? cached : mapChallengeListItem(item);
      });
      setCatalogState(prev => {
        if (prev.filterKey !== filterKey) return prev;
        const seen = new Set(prev.items.map(c => c.id));
        const merged = {
          filterKey,
          items: [...prev.items, ...mapped.filter(c => !seen.has(c.id))],
          nextCursor: response.nextCursor,
        };
        catalogStateRef.current = merged;
        return merged;
      });
      setAvailableTechnologies(prev => {
        const next = new Set(prev);
        for (const item of response.items) {
          if (item.technology) next.add(item.technology);
        }
        return next.size === prev.length ? prev : Array.from(next);
      });
    } catch (err) {
      if (requestId !== catalogRequestRef.current || getArenaAccessToken() !== authTokenRef.current) return;
      setChallengesError(toFriendlyError(err));
    } finally {
      if (requestId === catalogRequestRef.current) {
        catalogLoadingMoreRef.current = false;
        setChallengesLoadingMore(false);
      }
    }
  }, [api]);

  const loadChallengeDetail = useCallback(
    async (slug: string): Promise<Challenge | undefined> => {
      if (!authSubject) return undefined;
      const cached = challengeCacheRef.current[slug];
      if (cached && cached.starterFiles.length > 0) return cached;
      try {
        const detail = await api.getChallenge(slug);
        const mapped = mapChallengeDetail(detail);
        setChallengeCache(prev => ({ ...prev, [slug]: mapped }));
        setCatalogState(prev => {
          const exists = prev.items.some(c => c.id === slug);
          if (exists) {
            return { ...prev, items: prev.items.map(c => (c.id === slug ? mapped : c)) };
          }
          const hasFilters = Boolean(catalogFiltersRef.current.difficulty || catalogFiltersRef.current.tech);
          return hasFilters ? prev : { ...prev, items: [...prev.items, mapped] };
        });
        return mapped;
      } catch (err) {
        setActionError(toFriendlyError(err));
        return undefined;
      }
    },
    [api, authSubject],
  );

  const reconcileRewardStates = useCallback(async () => {
    const requestToken = authTokenRef.current;
    if (!requestToken || typeof api.getMyRewardStates !== 'function') return;
    const rewardReqId = ++rewardRequestRef.current;
    try {
      const res = await api.getMyRewardStates();
      if (rewardReqId !== rewardRequestRef.current || getArenaAccessToken() !== requestToken) return;
      const map: Record<string, ChallengeRewardStateDTO> = {};
      for (const item of res.items) {
        map[item.challengeSlug] = item;
      }
      setRewardStates(map);
    } catch {
      // Optional reward-state lookup failures must not clear shared authentication or overwrite existing state.
    }
  }, [api]);

  const refreshProgress = useCallback(async () => {
    const requestToken = authTokenRef.current;
    if (!requestToken) return;
    const request = ++progressRequest.current;
    const rewardReqId = ++rewardRequestRef.current;
    const [progress, history, catalog, board, rewards] = await Promise.allSettled([
      api.getMyProgress(),
      api.getMyXpHistory(25),
      api.getMyBadges(),
      api.getLeaderboard('global', 1),
      typeof api.getMyRewardStates === 'function' ? api.getMyRewardStates() : Promise.resolve({ items: [] }),
    ]);
    if (request !== progressRequest.current || getArenaAccessToken() !== requestToken) return;
    setProgressStatus(progress.status === 'fulfilled' ? 'ready' : 'error');
    setBadgeStatus(catalog.status === 'fulfilled' ? 'ready' : 'error');
    if (progress.status === 'fulfilled') {
      const { totalXp, arenaXp, dailyXp, weeklyXp, monthlyXp, solved, activeBadgeCount, streakMilestones, solvedSlugs } = progress.value;
      setCompletedIds(solvedSlugs);
      setProgressState(previous => ({ ...previous, totalXp, arenaXp, dailyXp, weeklyXp, monthlyXp, solved, activeBadgeCount, streakMilestones }));
    }
    if (history.status === 'fulfilled') setXpHistory(history.value.items);
    if (catalog.status === 'fulfilled') setBadges(catalog.value.badges);
    if (board.status === 'fulfilled') {
      const snapshot = board.value;
      setProgressState(previous => ({ ...previous, rank: snapshot.you?.rank ?? null }));
      setRankStatus(snapshot.lastUpdatedAt ? 'ready' : 'pending');
      setNextPublication(snapshot.nextUpdateAt ?? null);
    } else {
      setRankStatus('error');
      setNextPublication(null);
    }
    if (rewards.status === 'fulfilled' && rewardReqId === rewardRequestRef.current) {
      const map: Record<string, ChallengeRewardStateDTO> = {};
      for (const item of rewards.value.items) {
        map[item.challengeSlug] = item;
      }
      setRewardStates(map);
    }
  }, [api]);

  // Initial authenticated hydration + active session recovery on mount/account change.
  // Same-user token refreshes keep ArenaSession mounted and must not re-hydrate or overwrite unsaved edits.
  useEffect(() => {
    if (!authToken) return;
    if (hydratedRef.current) {
      void refreshProgress();
      return;
    }
    hydratedRef.current = true;

    let cancelled = false;
    let finished = false;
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
          hydratedRef.current = false;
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
        finished = true;
        if (!cancelled) setHydrating(false);
      }
    }
    void hydrate();
    return () => {
      cancelled = true;
      if (!finished) hydratedRef.current = false;
    };
  }, [api, authToken, refreshCatalog, refreshProgress, applySessionPayload]);

  // Socket.IO connection for the active/pending session room (reconnects seamlessly on token refresh).
  const activeSessionId = attempt?.sessionId ?? null;
  const sessionIsLive =
    attempt?.status === 'running' || attempt?.status === 'pending' || attempt?.status === 'incorrect';

  useEffect(() => {
    if (!authSubject || !authToken || !activeSessionId || !sessionIsLive) return;

    const conn = connectArenaSessionSocket(activeSessionId, {
      onSessionUpdated: envelope => {
        syncServerClock(envelope.serverTime);
        const nextStatus = envelope.status as SessionDTO['status'] | undefined;
        const nextLives = typeof envelope.livesRemaining === 'number' ? envelope.livesRemaining : undefined;
        const currentAttempt = attemptRef.current;
        const shouldReconcileReward = Boolean(
          currentAttempt &&
            currentAttempt.sessionId === envelope.sessionId &&
            envelope.version > currentAttempt.stateVersion &&
            ((nextLives !== undefined && nextLives < currentAttempt.livesLeft) ||
              nextStatus === 'no_lives'),
        );
        setAttempt(prev => {
          if (!prev || prev.sessionId !== envelope.sessionId) return prev;
          if (envelope.version <= prev.stateVersion) return prev;
          const mappedStatus = nextStatus
            ? mapBackendSessionStatus(nextStatus, prev.status === 'incorrect')
            : prev.status;
          const updated = {
            ...prev,
            livesLeft: nextLives ?? prev.livesLeft,
            status: mappedStatus,
            stateVersion: envelope.version,
          };
          attemptRef.current = updated;
          return updated;
        });
        if (shouldReconcileReward) {
          void reconcileRewardStates();
        }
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
  }, [api, authToken, authSubject, activeSessionId, sessionIsLive, syncServerClock, applySessionPayload, refreshProgress, reconcileRewardStates]);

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
          practiceMode: award?.practiceMode ?? Boolean(result.session.practiceMode),
          rewardStatus: award?.rewardStatus,
          timeTakenMs: Math.max(0, Date.parse(result.attempt.submittedAt) - Date.parse(result.session.startedAt)),
          livesLeft: result.session.livesRemaining,
          newlyGrantedBadges: award?.newlyGrantedBadges,
        });
        await refreshProgress();
      } else if (isFailedSubmission) {
        await reconcileRewardStates();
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
  }, [api, submitting, syncServerClock, refreshProgress, reconcileRewardStates, applySessionPayload]);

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
          name: entry.displayName || 'Learner',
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
  const resolvedUsername = accountProfile?.username?.trim() || '';
  const displayFallback = resolvedUsername || accountProfile?.fullName?.trim() || 'Learner';
  const usernameParts = displayFallback.split(/[-_\s]+/).filter(Boolean);
  const usernameInitials =
    usernameParts.length >= 2
      ? `${usernameParts[0]![0]}${usernameParts[1]![0]}`.toUpperCase()
      : displayFallback.slice(0, 2).toUpperCase();
  const profile: Profile = {
    firstName: accountProfile?.firstName || 'Learner',
    fullName: accountProfile?.fullName || 'Arena Learner',
    username: resolvedUsername,
    initials: accountProfile?.initials || usernameInitials || 'AL',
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

  const activeFilterKey = serializeFilters(challengeFilters);
  const challenges = catalogState.filterKey === activeFilterKey ? catalogState.items : [];
  const challengesHasMore = catalogState.filterKey === activeFilterKey && Boolean(catalogState.nextCursor);

  const value: ArenaContextValue = {
    hydrating,
    progressStatus, badgeStatus, rankStatus, nextPublication,
    challenges,
    challengesLoading,
    challengesLoadingMore,
    challengesHasMore,
    challengesError,
    challengeFilters,
    availableTechnologies,
    authRequired: !authSubject || Boolean(authError),
    authError,
    attempt,
    lastRun,
    lastAttempt,
    completedIds,
    rewardStates,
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
