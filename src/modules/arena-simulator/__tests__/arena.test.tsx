// @vitest-environment jsdom
import type {} from 'vitest/jsdom';
import { useState } from 'react';
import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StatsStrip } from '../../landing-dashboard/components/dashboard/StatsStrip';
import { TopBar } from '../../../components/layout/TopBar';
import { clearStoredUser, saveStoredUser } from '../../../utils/auth';
import { getAccessToken, setAccessToken, TOKEN_STORAGE_KEY } from '../../../utils/accessToken';
import { ArenaProvider } from '../contexts/ArenaProvider';
import { useArena } from '../hooks/useArena';
import { useCountdown } from '../hooks/useCountdown';
import { ArenaOverview } from '../pages/ArenaOverview';
import { Leaderboard } from '../pages/Leaderboard';
import { arenaApi } from '../services/arenaApi';
import type { BackendChallengeDetail } from '../services/arenaApi';
import type { LeaderboardResponseDTO, ProgressDTO, SessionAttemptDTO, SessionDTO } from '../types/arena';

interface TestSocket {
  readAuth: () => unknown;
  receive: (name: string, ...args: unknown[]) => void;
  disconnect: ReturnType<typeof vi.fn>;
  emit: ReturnType<typeof vi.fn>;
}

const { sockets } = vi.hoisted(() => ({ sockets: [] as TestSocket[] }));

vi.mock('socket.io-client', () => ({
  io: (_url: string, options: { auth: (callback: (auth: unknown) => void) => void }) => {
    const listeners = new Map<string, (args?: unknown) => void>();
    const socket = {
      on: (name: string, callback: (args?: unknown) => void) => listeners.set(name, callback),
      removeAllListeners: () => listeners.clear(),
      disconnect: vi.fn(),
      emit: vi.fn(),
      readAuth: () => {
        let credentials: unknown;
        options.auth(auth => { credentials = auth; });
        return credentials;
      },
      receive: (name: string, arg?: unknown) => listeners.get(name)?.(arg),
    };
    sockets.push(socket);
    return socket;
  },
}));

// Structurally valid test JWTs. The mocked backend decides acceptance.
function token(subject: string, ttl = 3600) {
  const claims = btoa(JSON.stringify({ sub: subject, exp: Math.floor(Date.now() / 1000) + ttl })).replace(/=+$/, '');
  return ['eyJhbGciOiJFUzI1NiJ9', claims, 'fixture-signature'].join('.');
}

const challenge: BackendChallengeDetail = {
  slug: 'counter', title: 'Counter challenge', displayOrder: 1,
  revisionId: 'rev-1', revisionNumber: 1, technology: 'Node.js', difficulty: 'Beginner',
  description: 'Fix the counter.', baseXP: 100, timeLimitSeconds: 60,
  prompt: 'Return the next count.', expectedBehavior: ['Increment once'],
  starterFiles: [{ path: 'index.js', content: 'return n' }], editablePaths: ['index.js'],
  terminalLogs: [], browserLogs: [],
};

function session(fields: Partial<SessionDTO> & { serverTime?: string } = {}) {
  const now = Date.now();
  return {
    id: 'session-a', userId: 'alice', challengeId: 'counter-id', challengeSlug: 'counter',
    revisionId: 'rev-1', revisionNumber: 1, status: 'active', livesRemaining: 3,
    baseXP: 100, timeLimitSeconds: 60, startedAt: new Date(now).toISOString(),
    deadlineAt: new Date(now + 60_000).toISOString(), settledAt: null, stateVersion: 1,
    currentFiles: challenge.starterFiles, winningAttemptId: null, xpAwarded: 0,
    serverTime: new Date(now).toISOString(), challenge, attempts: [],
    ...fields,
  } satisfies SessionDTO & { serverTime: string; challenge: BackendChallengeDetail; attempts: SessionAttemptDTO[] };
}

function progress(userId: string, totalXp: number): ProgressDTO {
  return {
    userId, displayName: null, totalXp, arenaXp: totalXp, dailyXp: totalXp,
    weeklyXp: totalXp, monthlyXp: totalXp, solved: Number(totalXp > 0),
    solvedSlugs: totalXp ? ['counter'] : [], activeBadgeCount: Number(totalXp > 0),
    badges: [], streakMilestones: [],
  };
}

function board(xp = 100, rank = 2): LeaderboardResponseDTO {
  return {
    period: 'global', periodKey: 'all',
    entries: [{ rank, userId: 'alice', displayName: 'Snapshot Alice', score: xp, xp }],
    you: { rank, score: xp, xp }, totalEligible: 1, stale: false,
    asOf: '2026-12-13T18:30:02.000Z', lastUpdatedAt: '2026-12-13T18:30:02.000Z',
    nextUpdateAt: '2026-12-14T18:30:00.000Z', scheduleTimezone: 'Asia/Colombo',
  };
}

function pendingResponse() {
  let resolve: (value: Response) => void;
  const promise = new Promise<Response>(done => { resolve = done; });
  return { promise, resolve };
}

type RequestHandler = (request: {
  path: string; url: URL; user: string; auth: string | null; init?: RequestInit;
}) => Response | Promise<Response> | undefined;

function mockBackend(tokens: Record<string, string>, custom?: RequestHandler) {
  const network = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    const auth = new Headers(init?.headers).get('authorization');
    const user = auth ? tokens[auth.slice(7)] : undefined;
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const path = url.pathname;
    const response = custom?.({ path, url, user, auth, init });
    if (response) return response;
    switch (path) {
      case '/api/v1/arena/auth/me': return Response.json({ subject: user, access: ['learner'] });
      case '/api/v1/arena/challenges': return Response.json({ items: [challenge], nextCursor: null });
      case '/api/v1/arena/challenges/counter': return Response.json(challenge);
      case '/api/v1/arena/me/progress': return Response.json(progress(user, 0));
      case '/api/v1/arena/me/xp': return Response.json({ items: [] });
      case '/api/v1/arena/me/badges': return Response.json({ policyVersion: 1, badges: [] });
      case '/api/v1/arena/sessions': return Response.json(session());
      case '/api/v1/arena/sessions/active': return Response.json({ error: 'No session' }, { status: 404 });
      case '/api/v1/leaderboards/global': return Response.json(board());
      default: throw Error('Unexpected request for ' + path);
    }
  });
  vi.stubGlobal('fetch', network);
  return network;
}

function renderArena() {
  return renderHook(useArena, { wrapper: ArenaProvider });
}

beforeEach(() => {
  sockets.length = 0;
  // Newer Node versions also expose storage globals. Use jsdom's per-test-origin stores.
  vi.stubGlobal('localStorage', jsdom.window.localStorage);
  vi.stubGlobal('sessionStorage', jsdom.window.sessionStorage);
  vi.stubGlobal('IntersectionObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Arena authentication', () => {
  it('hydrates on startup and sends the shared bearer token in REST requests', async () => {
    const alice = token('alice');
    const network = mockBackend({ [alice]: 'alice' });
    // The demo and a previously established central session use the same startup contract.
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, alice);
    const { result } = renderArena();
    await waitFor(() => expect(result.current.hydrating).toBe(false));
    expect(result.current.authRequired).toBe(false);
    expect(result.current.profile.subject).toBe('alice');
    expect(result.current.challenges[0].title).toBe('Counter challenge');
    expect(network.mock.calls.every(([, init]) =>
      new Headers(init.headers).get('authorization') === 'Bearer ' + alice)).toBe(true);
  });

  it('restores an active session without waiting for optional reward-state hydration', async () => {
    const alice = token('alice');
    const reward = pendingResponse();
    const network = mockBackend({ [alice]: 'alice' }, ({ path }) => {
      if (path.endsWith('/sessions/reward-states')) return reward.promise;
      if (path.endsWith('/sessions/active')) return Response.json(session());
    });
    setAccessToken(alice);
    const { result } = renderArena();

    await waitFor(() => expect(result.current.hydrating).toBe(false));
    expect(result.current.attempt?.sessionId).toBe('session-a');
    expect(network.mock.calls.some(([url]) => String(url).endsWith('/sessions/reward-states'))).toBe(true);

    await act(async () => {
      reward.resolve(Response.json({ items: [] }));
    });
  });

  it('keeps an earlier successful reward response when a newer optional refresh fails', async () => {
    const alice = token('alice');
    const firstReward = pendingResponse();
    let rewardCalls = 0;
    mockBackend({ [alice]: 'alice' }, ({ path }) => {
      if (path.endsWith('/sessions/reward-states')) {
        rewardCalls += 1;
        return rewardCalls === 1
          ? firstReward.promise
          : Response.json({ error: 'temporary failure' }, { status: 503 });
      }
    });
    setAccessToken(alice);
    const { result } = renderArena();
    await waitFor(() => expect(result.current.hydrating).toBe(false));

    await act(async () => { await result.current.refreshProgress(); });
    await act(async () => {
      firstReward.resolve(Response.json({ items: [{ challengeSlug: 'counter', challengeId: 'counter-id', rewardStatus: 'available', remainingLives: 2, claimedAt: null, exhaustedAt: null }] }));
    });
    await waitFor(() => expect(result.current.rewardStates.counter?.remainingLives).toBe(2));
  });

  it('stays signed out without a token and reacts to a central sign-in', async () => {
    const alice = token('alice');
    const network = mockBackend({ [alice]: 'alice' });
    const { result } = renderArena();
    expect(result.current.authRequired).toBe(true);
    expect(result.current.challenges).toEqual([]);
    await expect(arenaApi.getMyProgress()).rejects.toMatchObject({ status: 401 });
    expect(network).not.toHaveBeenCalled();
    expect(sockets).toHaveLength(0);

    act(() => setAccessToken(alice));
    await waitFor(() => expect(result.current.profile.subject).toBe('alice'));
    expect(result.current.authRequired).toBe(false);
  });

  it('clears both storage locations and disconnects live sockets on repeated logout', async () => {
    const alice = token('alice');
    mockBackend({ [alice]: 'alice' }, ({ path }) => {
      if (path.endsWith('/active')) return Response.json(session());
    });
    setAccessToken(alice);
    window.localStorage.setItem(TOKEN_STORAGE_KEY, alice);
    const { result } = renderArena();
    await waitFor(() => expect(result.current.attempt?.sessionId).toBe('session-a'));
    const oldSocket = sockets[0];
    expect(oldSocket.readAuth()).toEqual({ token: alice });
    oldSocket.receive('connect');
    expect(oldSocket.emit).toHaveBeenCalledWith('session:join', { sessionId: 'session-a' }, expect.any(Function));

    act(() => { clearStoredUser(); clearStoredUser(); });
    expect(window.sessionStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull();
    expect(getAccessToken()).toBeNull();
    expect(result.current.authRequired).toBe(true);
    expect(result.current.attempt).toBeNull();
    expect(result.current.challenges).toEqual([]);
    expect(oldSocket.disconnect).toHaveBeenCalledTimes(1);
    expect(oldSocket.readAuth()).toEqual({ token: null });
    await expect(arenaApi.getMyProgress()).rejects.toMatchObject({ status: 401 });
  });

  it('drops in-flight private data and recovers only the new account session after a switch', async () => {
    const alice = token('alice');
    const bob = token('bob');
    const previous = pendingResponse();
    let holdAliceProgress = false;
    const network = mockBackend({ [alice]: 'alice', [bob]: 'bob' }, ({ path, user }) => {
      if (path.endsWith('/active') || path.endsWith('/session-bob')) return Response.json(session({ id: 'session-' + user, userId: user }));
      if (path.endsWith('/me/progress')) {
        if (holdAliceProgress && user === 'alice') return previous.promise;
        return Response.json(progress(user, user === 'alice' ? 150 : 25));
      }
      if (path.endsWith('/me/xp')) return Response.json({ items: [{ id: 'xp-' + user, userId: user }] });
      if (path.endsWith('/me/badges')) return Response.json({ badges: [{ badgeKey: user, earned: true }] });
    });
    saveStoredUser({ subject: 'alice', fullName: 'Alice private profile' });
    setAccessToken(alice);
    const { result } = renderArena();
    await waitFor(() => expect(result.current.attempt?.sessionId).toBe('session-alice'));
    expect(result.current.profile.totalXp).toBe(150);
    const oldSocket = sockets[0];
    holdAliceProgress = true;
    const inFlight = result.current.refreshProgress();

    act(() => setAccessToken(bob));
    expect(result.current.attempt).toBeNull();
    expect(result.current.xpHistory).toEqual([]);
    expect(result.current.badges).toEqual([]);
    await waitFor(() => expect(result.current.attempt?.sessionId).toBe('session-bob'));
    await act(async () => {
      previous.resolve(Response.json(progress('alice', 999)));
      await inFlight;
    });

    expect(result.current.profile).toMatchObject({ subject: 'bob', totalXp: 25 });
    expect(result.current.profile.fullName).not.toBe('Alice private profile');
    expect(result.current.xpHistory[0].id).toBe('xp-bob');
    expect(result.current.badges[0].badgeKey).toBe('bob');
    expect(oldSocket.disconnect).toHaveBeenCalledTimes(1);
    expect(oldSocket.readAuth()).toEqual({ token: null });
    const newSocket = sockets[sockets.length - 1];
    expect(newSocket.readAuth()).toEqual({ token: bob });
    act(() => {
      newSocket.receive('connect');
      newSocket.receive('connect');
    });
    await waitFor(() => expect(network.mock.calls.some(([url, init]) =>
      url.endsWith('/session-bob') && new Headers(init.headers).get('authorization') === 'Bearer ' + bob)).toBe(true));
  });

  it('uses a refreshed token and ignores a late rejection for the previous credential', async () => {
    const first = token('alice');
    const refreshed = token('alice', 7200);
    const rejected = pendingResponse();
    let holdFirst = false;
    mockBackend({ [first]: 'alice', [refreshed]: 'alice' }, ({ path, auth }) => {
      if (path.endsWith('/active')) return Response.json(session());
      if (path.endsWith('/me/progress') && holdFirst && auth === 'Bearer ' + first) return rejected.promise;
    });
    setAccessToken(first);
    const { result } = renderArena();
    await waitFor(() => expect(result.current.attempt?.sessionId).toBe('session-a'));
    const oldConnection = sockets[0];
    holdFirst = true;
    const inFlight = result.current.refreshProgress();

    act(() => setAccessToken(refreshed));
    await waitFor(() => expect(sockets[sockets.length - 1].readAuth()).toEqual({ token: refreshed }));
    await act(async () => {
      rejected.resolve(Response.json({ error: 'Unauthorized' }, { status: 401 }));
      await inFlight;
    });

    expect(getAccessToken()).toBe(refreshed);
    expect(result.current.authRequired).toBe(false);
    expect(oldConnection.disconnect).toHaveBeenCalledTimes(1);
    expect(oldConnection.readAuth()).toEqual({ token: null });

    const currentConnection = sockets[sockets.length - 1];
    act(() => currentConnection.receive('auth.expired'));
    expect(getAccessToken()).toBeNull();
    expect(result.current.attempt).toBeNull();
    expect(currentConnection.disconnect).toHaveBeenCalledTimes(1);
  });

  it('responds to the shared demo token event and clears credentials via Sign Out', async () => {
    const alice = token('alice');
    const bob = token('bob');
    mockBackend({ [alice]: 'alice', [bob]: 'bob' });
    saveStoredUser({ subject: 'alice', fullName: 'Alice Private Name' });
    function AccountStatus() {
      const { profile } = useArena();
      return <output>{profile.subject ?? 'Signed out'}</output>;
    }
    render(
      <MemoryRouter>
        <TopBar onOpenMenu={() => undefined} />
        <ArenaProvider><AccountStatus /></ArenaProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText('Signed out')).toBeTruthy();

    act(() => {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, alice);
      window.dispatchEvent(new window.Event('devcraft_auth_token_changed'));
    });
    await screen.findByText('alice');
    expect(screen.getByText('Alice Private Name')).toBeTruthy();
    act(() => setAccessToken(bob));
    await screen.findByText('bob');
    expect(screen.queryByText('Alice Private Name')).toBeNull();
    act(() => screen.getByRole('button', { name: 'Account menu' }).click());
    act(() => screen.getByRole('link', { name: 'Sign Out' }).click());
    expect(getAccessToken()).toBeNull();
    expect(screen.getByText('Signed out')).toBeTruthy();
  });

  it('expires a live credential and disconnects its socket', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(new Date('2026-12-13T00:00:00Z'));
    const alice = token('alice', 1);
    mockBackend({ [alice]: 'alice' }, ({ path }) =>
      path.endsWith('/active') ? Response.json(session()) : undefined);
    setAccessToken(alice);
    const { result } = renderArena();
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(result.current.profile.subject).toBe('alice');
    expect(sockets).toHaveLength(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(getAccessToken()).toBeNull();
    expect(result.current.authRequired).toBe(true);
    expect(result.current.attempt).toBeNull();
    expect(sockets[0].disconnect).toHaveBeenCalledTimes(1);
  });

  it('discards a backend-rejected bearer without attempting private hydration', async () => {
    const alice = token('alice');
    const network = mockBackend({});
    setAccessToken(alice);
    const { result } = renderArena();
    await waitFor(() => expect(window.sessionStorage.getItem(TOKEN_STORAGE_KEY)).toBeNull());
    expect(result.current.authRequired).toBe(true);
    expect(network).toHaveBeenCalledTimes(1);
    expect(sockets).toHaveLength(0);
  });
});

describe('Arena sessions and progression', () => {
  it('starts a challenge and applies backend verdicts, hearts, XP, and badges', async () => {
    const alice = token('alice');
    let verdict: 'failed_assertion' | 'passed' = 'failed_assertion';
    let earned = false;
    let submitted = 0;
    mockBackend({ [alice]: 'alice' }, ({ path, init }) => {
      if (path.endsWith('/attempts')) {
        submitted += 1;
        expect(init.method).toBe('POST');
        expect(new Headers(init.headers).get('idempotency-key')).toBeTruthy();
        expect(JSON.parse(String(init.body))).toEqual({
          files: [{ path: 'index.js', content: verdict === 'passed' ? 'return n + 1' : 'return n - 1' }],
        });
        earned = verdict === 'passed';
        const attempt: SessionAttemptDTO = {
          id: 'attempt-' + submitted, sessionId: 'session-a', attemptNo: submitted,
          submittedAt: new Date().toISOString(), receiptLivesRemaining: 3, receiptRemainingSeconds: 40,
          evaluationStatus: verdict, feedback: {
            summary: earned ? 'Passed' : 'Wrong answer', passedTests: Number(earned), totalTests: 1,
            failedTests: [], diagnostics: { terminalLogs: [], browserLogs: [], compilerErrors: [] },
          },
          queueTimeMs: null, executionTimeMs: null, memoryBytes: null,
        };
        return Response.json({ attempt, serverTime: new Date().toISOString(), duplicate: false,
          session: session({ status: earned ? 'completed' : 'active', livesRemaining: 2, stateVersion: submitted + 1 }),
          xpAward: earned ? { amount: 250, newlyGrantedBadges: ['first-fix'] } : undefined,
        });
      }
      if (path.endsWith('/session-a')) return Response.json(session({ livesRemaining: 2, stateVersion: 2 }));
      if (path.endsWith('/me/progress')) return Response.json(progress('alice', earned ? 250 : 0));
      if (path.endsWith('/me/badges')) {
        return Response.json({ badges: [{ badgeKey: 'first-fix', badgeName: 'First Fix', earned }] });
      }
    });
    setAccessToken(alice);
    const { result } = renderHook(useArena, {
      wrapper: ({ children }) => <ArenaProvider>{children}<StatsStrip /></ArenaProvider>,
    });
    await waitFor(() => expect(result.current.hydrating).toBe(false));
    await act(async () => { await result.current.startAttempt('counter'); });
    expect(result.current.attempt).toMatchObject({ challengeId: 'counter', status: 'running', livesLeft: 3 });
    act(() => result.current.updateCode('return n - 1'));
    await act(async () => { await result.current.submitFix(); });
    expect(result.current.attempt).toMatchObject({ status: 'incorrect', livesLeft: 2 });
    expect(result.current.lastAttempt.evaluationStatus).toBe('failed_assertion');
    expect(result.current.profile.totalXp).toBe(0);
    expect(result.current.badges[0].earned).toBe(false);

    await act(async () => { await result.current.resumeAttempt(); });
    verdict = 'passed';
    act(() => result.current.updateCode('return n + 1'));
    await act(async () => { await result.current.submitFix(); });
    expect(result.current.attempt).toMatchObject({ status: 'completed', livesLeft: 2 });
    expect(result.current.lastAttempt.evaluationStatus).toBe('passed');
    expect(result.current.lastRun).toMatchObject({ xpEarned: 250, newlyGrantedBadges: ['first-fix'] });
    expect(result.current.profile.totalXp).toBe(250);
    expect(result.current.badges[0].earned).toBe(true);
    expect(screen.getByText(/250 XP, Level 2/)).toBeTruthy();
    expect(screen.getByText('250 XP to level 3')).toBeTruthy();
    expect(screen.getByText('First Fix')).toBeTruthy();
    expect(screen.getByText('#2')).toBeTruthy();
    expect(submitted).toBe(2);
  });

  it('uses the server clock and checks the authoritative expiration after recovery', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date('2026-12-13T00:00:00Z'));
    const alice = token('alice');
    const serverTime = '2026-12-13T00:00:10.000Z';
    const deadlineAt = '2026-12-13T00:00:10.500Z';
    const network = mockBackend({ [alice]: 'alice' }, ({ path }) => {
      if (path.endsWith('/active')) {
        return Response.json(session({ startedAt: serverTime, serverTime, deadlineAt }));
      }
      if (path.endsWith('/session-a')) {
        return Response.json(session({ status: 'expired', serverTime: deadlineAt, deadlineAt }));
      }
    });
    setAccessToken(alice);
    const { result } = renderHook(() => {
      const arena = useArena();
      return { arena, countdown: useCountdown(arena.attempt?.deadline ?? null) };
    }, { wrapper: ArenaProvider });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(result.current.arena.attempt?.status).toBe('running');
    expect(result.current.arena.serverClockOffsetMs).toBe(10_000);
    expect(result.current.countdown).toBe(500);

    await act(async () => { await vi.advanceTimersByTimeAsync(500); });
    expect(result.current.countdown).toBe(0);
    expect(result.current.arena.attempt?.status).toBe('running');
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    expect(network.mock.calls.some(([url]) => url.endsWith('/session-a'))).toBe(true);
    expect(result.current.arena.attempt?.status).toBe('expired');
  });

  it('keeps newer progress when an older request finishes later', async () => {
    const alice = token('alice');
    const previous = pendingResponse();
    let sequence = 0;
    mockBackend({ [alice]: 'alice' }, ({ path }) => {
      if (path.endsWith('/me/progress')) {
        sequence += 1;
        if (sequence === 2) return previous.promise;
        return Response.json(progress('alice', sequence === 3 ? 250 : 0));
      }
    });
    setAccessToken(alice);
    const { result } = renderArena();
    await waitFor(() => expect(result.current.hydrating).toBe(false));
    const oldRequest = result.current.refreshProgress();
    await act(async () => { await result.current.refreshProgress(); });
    await act(async () => {
      previous.resolve(Response.json(progress('alice', 10)));
      await oldRequest;
    });
    expect(result.current.profile.totalXp).toBe(250);
  });
});

function renderLeaderboard() {
  function RefreshProgressButton() {
    const { refreshProgress } = useArena();
    return <button onClick={() => void refreshProgress()}>Reload personal XP</button>;
  }
  class IntersectionObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  }
  vi.stubGlobal('IntersectionObserver', IntersectionObserver);
  return render(
    <ArenaProvider>
      <MemoryRouter>
        <RefreshProgressButton />
        <Leaderboard />
      </MemoryRouter>
    </ArenaProvider>,
  );
}

describe('Arena leaderboard snapshots', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-13T18:31:00Z'));
  });

  it('renders backend rank, XP and publication times, then refreshes on publication', async () => {
    const alice = token('alice');
    let liveXp = 120;
    let snapshot = board();
    const network = mockBackend({ [alice]: 'alice' }, ({ path }) => {
      if (path.endsWith('/me/progress')) return Response.json(progress('alice', liveXp));
      if (path.endsWith('/global')) return Response.json(snapshot);
    });
    setAccessToken(alice);
    renderLeaderboard();
    const rankRow = await screen.findByRole('row', { name: /Snapshot Alice/ });
    expect(within(rankRow).getByText('100')).toBeTruthy();
    expect(screen.getByText('#2')).toBeTruthy();
    expect(screen.getByText('Personal XP (live): 120 XP')).toBeTruthy();
    const formatter = new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Colombo',
    });
    const format = (value: string) => formatter.format(new Date(value));
    expect(screen.getByText(/Last updated:/).textContent).toContain(format(snapshot.lastUpdatedAt));
    expect(screen.getByText(/Next update:/).textContent).toContain(format(snapshot.nextUpdateAt));

    liveXp = 250;
    act(() => screen.getByRole('button', { name: 'Reload personal XP' }).click());
    await screen.findByText('Personal XP (live): 250 XP');
    expect(screen.getByText('#2')).toBeTruthy();
    expect(within(rankRow).getByText('100')).toBeTruthy();

    const boardSocket = sockets[0];
    expect(boardSocket.readAuth()).toEqual({ token: alice });
    snapshot = { ...board(250, 1), lastUpdatedAt: '2026-12-14T18:30:01.000Z' };
    act(() => boardSocket.receive('leaderboard.updated'));
    await screen.findByText('#1');
    expect(screen.getByText(/Last updated:/).textContent).toContain(format(snapshot.lastUpdatedAt));
    expect(within(screen.getByRole('row', { name: /Snapshot Alice/ })).getByText('250')).toBeTruthy();
    const pageFetches = network.mock.calls.filter(([url]) => url.includes('/global?limit=25')).length;
    act(() => { boardSocket.receive('connect'); boardSocket.receive('connect'); });
    await waitFor(() =>
      expect(network.mock.calls.filter(([url]) => url.includes('/global?limit=25')).length).toBe(pageFetches + 1));
    act(() => clearStoredUser());
    expect(screen.queryByText('Snapshot Alice')).toBeNull();
    expect(boardSocket.disconnect).toHaveBeenCalledTimes(1);
    expect(boardSocket.readAuth()).toEqual({ token: null });
  });

  it('renders loading, an empty board, and an unavailable response', async () => {
    const alice = token('alice');
    const firstBoard = pendingResponse();
    mockBackend({ [alice]: 'alice' }, ({ path, url }) => {
      if (path.endsWith('/global') && url.searchParams.get('limit') === '25') return firstBoard.promise;
      if (path.endsWith('/daily')) return Response.json({ error: 'Leaderboard storage unavailable' }, { status: 503 });
    });
    setAccessToken(alice);
    renderLeaderboard();
    await screen.findByText(/Loading global rankings/);
    await act(async () => {
      firstBoard.resolve(Response.json({ ...board(), entries: [], you: null, totalEligible: 0, lastUpdatedAt: null }));
    });
    await screen.findByText('No ranked learners for this period yet.');
    expect(screen.getByText(/Pending first snapshot/)).toBeTruthy();
    act(() => screen.getByRole('tab', { name: 'Daily' }).click());
    await screen.findByRole('alert');
    expect(screen.getByRole('alert').textContent).toContain('Leaderboard storage unavailable');
  });

  it('supports the Badges tab with badge standings, personal row, and tab navigation', async () => {
    const alice = token('alice');
    const network = mockBackend({ [alice]: 'alice' }, ({ path }) => {
      if (path.endsWith('/me/progress')) {
        return Response.json({ ...progress('alice', 250), activeBadgeCount: 2 });
      }
      if (path.endsWith('/global')) return Response.json(board(250, 1));
      if (path.endsWith('/weekly')) return Response.json({ ...board(180, 2), period: 'weekly' });
      if (path.endsWith('/badges')) {
        return Response.json({
          period: 'badges',
          periodKey: 'all',
          entries: [
            { rank: 1, userId: 'bob', displayName: 'Badge Bob', score: 3, badges: 3, xp: 400 },
            { rank: 2, userId: 'alice', displayName: 'Snapshot Alice', score: 2, badges: 2, xp: 250 },
          ],
          you: { rank: 2, score: 2, xp: 250 },
          totalEligible: 2,
          stale: false,
          asOf: '2026-12-13T18:30:02.000Z',
          lastUpdatedAt: '2026-12-13T18:30:02.000Z',
          nextUpdateAt: '2026-12-14T18:30:00.000Z',
          scheduleTimezone: 'Asia/Colombo',
        });
      }
    });
    setAccessToken(alice);
    renderLeaderboard();
    await screen.findByRole('row', { name: /Snapshot Alice/ });

    act(() => screen.getByRole('tab', { name: 'Weekly' }).click());
    await screen.findByText('Weekly XP');

    act(() => screen.getByRole('tab', { name: 'Badges' }).click());
    const bobRow = await screen.findByRole('row', { name: /Badge Bob/ });
    expect(within(bobRow).getByText('3 badges')).toBeTruthy();
    const aliceRow = screen.getByRole('row', { name: /Snapshot Alice/ });
    expect(within(aliceRow).getByText('2 badges')).toBeTruthy();
    expect(screen.getByText('Personal Badges (live): 2')).toBeTruthy();
    expect(screen.getByText('#2')).toBeTruthy();
    expect(network.mock.calls.some(([url]) => url.includes('/api/v1/leaderboards/badges'))).toBe(true);
  });
});

function catalogItem(
  slug: string,
  title: string,
  technology: string,
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced',
  displayOrder: number,
) {
  return {
    slug,
    displayOrder,
    revisionId: `rev-${slug}`,
    revisionNumber: 1,
    title,
    technology,
    difficulty,
    description: `${title} description`,
    baseXP: 100,
    timeLimitSeconds: difficulty === 'Beginner' ? 300 : difficulty === 'Intermediate' ? 180 : 120,
  };
}

function renderOverview() {
  return render(
    <ArenaProvider>
      <MemoryRouter>
        <ArenaOverview />
      </MemoryRouter>
    </ArenaProvider>,
  );
}

describe('ArenaOverview filtering and pagination', () => {
  it('supports difficulty, technology, combined filtering, clearing filters, and preserves active session', async () => {
    const alice = token('alice');
    const items = [
      catalogItem('react-beg', 'React Counter', 'React', 'Beginner', 0),
      catalogItem('node-int', 'Node Stream', 'Node.js', 'Intermediate', 1),
      catalogItem('js-adv', 'JS Closure', 'JavaScript', 'Advanced', 2),
      catalogItem('react-adv', 'React Concurrent', 'React', 'Advanced', 3),
    ];
    const network = mockBackend({ [alice]: 'alice' }, ({ path, url }) => {
      if (path === '/api/v1/arena/sessions/active') return Response.json(session());
      if (path === '/api/v1/arena/challenges') {
        const diff = url.searchParams.get('difficulty');
        const tech = url.searchParams.get('tech');
        const filtered = items.filter(
          item => (!diff || item.difficulty === diff) && (!tech || item.technology === tech),
        );
        return Response.json({ items: filtered, nextCursor: null });
      }
    });
    setAccessToken(alice);
    renderOverview();

    await screen.findByRole('heading', { name: 'React Counter' });
    expect(screen.getByText(/Active debug session in progress/)).toBeTruthy();

    const diffGroup = screen.getByRole('group', { name: 'Filter by difficulty' });
    const techGroup = screen.getByRole('group', { name: 'Filter by technology' });

    // Difficulty filter
    act(() => within(diffGroup).getByRole('button', { name: 'Advanced' }).click());
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'React Counter' })).toBeNull();
      expect(screen.getByRole('heading', { name: 'JS Closure' })).toBeTruthy();
      expect(screen.getByRole('heading', { name: 'React Concurrent' })).toBeTruthy();
    });

    // Combined difficulty + technology filter
    act(() => within(techGroup).getByRole('button', { name: 'React' }).click());
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'JS Closure' })).toBeNull();
      expect(screen.getByRole('heading', { name: 'React Concurrent' })).toBeTruthy();
    });
    expect(
      network.mock.calls.some(([url]) =>
        url.includes('difficulty=Advanced') && url.includes('tech=React'),
      ),
    ).toBe(true);

    // Active debugging session remains intact across filtering
    expect(screen.getByText(/Active debug session in progress/)).toBeTruthy();

    // Clear filters
    act(() => screen.getByRole('button', { name: 'Clear Filters' }).click());
    await screen.findByRole('heading', { name: 'React Counter' });
    expect(screen.getByRole('heading', { name: 'Node Stream' })).toBeTruthy();
  });

  it('supports cursor pagination, deduplicates appended items, discards stale responses, and handles empty/error states', async () => {
    const alice = token('alice');
    const page1 = [catalogItem('c-1', 'Challenge One', 'React', 'Beginner', 0)];
    const page2 = [
      catalogItem('c-1', 'Challenge One', 'React', 'Beginner', 0),
      catalogItem('c-2', 'Challenge Two', 'Node.js', 'Intermediate', 1),
    ];
    const delayedStaleFilter = pendingResponse();
    let failNext = false;

    const network = mockBackend({ [alice]: 'alice' }, ({ path, url }) => {
      if (path !== '/api/v1/arena/challenges') return;
      if (failNext) {
        failNext = false;
        return Response.json({ error: 'Catalog temporarily unavailable' }, { status: 503 });
      }
      const diff = url.searchParams.get('difficulty');
      const cursor = url.searchParams.get('cursor');
      if (diff === 'Intermediate') return delayedStaleFilter.promise;
      if (diff === 'Advanced') return Response.json({ items: [], nextCursor: null });
      if (cursor === 'cursor-2') return Response.json({ items: page2, nextCursor: null });
      return Response.json({ items: page1, nextCursor: 'cursor-2' });
    });

    setAccessToken(alice);
    renderOverview();
    await screen.findByRole('heading', { name: 'Challenge One' });

    // Cursor pagination + deduplication
    const loadMoreBtn = screen.getByRole('button', { name: 'Load More' });
    act(() => loadMoreBtn.click());
    await screen.findByRole('heading', { name: 'Challenge Two' });
    expect(screen.getAllByRole('heading', { name: 'Challenge One' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Load More' })).toBeNull();
    expect(network.mock.calls.some(([url]) => url.includes('cursor=cursor-2'))).toBe(true);

    // Stale response protection: start Intermediate (slow), then immediately switch to Advanced (empty)
    const diffGroup = screen.getByRole('group', { name: 'Filter by difficulty' });
    act(() => within(diffGroup).getByRole('button', { name: 'Intermediate' }).click());
    act(() => within(diffGroup).getByRole('button', { name: 'Advanced' }).click());
    await screen.findByText('No challenges match the selected filters.');

    // Resolve the stale Intermediate response after Advanced already settled — must be ignored
    await act(async () => {
      delayedStaleFilter.resolve(Response.json({
        items: [catalogItem('stale-item', 'Stale Intermediate', 'Node.js', 'Intermediate', 9)],
        nextCursor: 'stale-cursor',
      }));
    });
    expect(screen.queryByRole('heading', { name: 'Stale Intermediate' })).toBeNull();
    expect(screen.getByText('No challenges match the selected filters.')).toBeTruthy();

    // API error state + retry
    failNext = true;
    act(() => within(diffGroup).getByRole('button', { name: 'All' }).click());
    await screen.findByRole('alert');
    expect(screen.getByRole('alert').textContent).toContain('Catalog temporarily unavailable');
  });

  it('ISSUE 1: preserves unsaved editor code, session, deadline, and lives across same-user token refresh without remounting', async () => {
    const first = token('alice');
    const refreshed = token('alice', 7200);
    const bob = token('bob');
    let mountCount = 0;

    mockBackend({ [first]: 'alice', [refreshed]: 'alice', [bob]: 'bob' }, ({ path, user }) => {
      if (path === '/api/v1/arena/sessions/active') {
        return user === 'alice'
          ? Response.json(session({ id: 'session-alice', livesRemaining: 2 }))
          : Response.json({ error: 'No session' }, { status: 404 });
      }
    });

    function EditorProbe() {
      const { attempt, updateCode } = useArena();
      const [mounted] = useState(() => ++mountCount);
      return (
        <div>
          <output data-testid="mount-id">{mounted}</output>
          <output data-testid="session-id">{attempt?.sessionId ?? 'none'}</output>
          <output data-testid="lives">{attempt?.livesLeft ?? -1}</output>
          <output data-testid="deadline">{attempt?.deadline ?? 0}</output>
          <output data-testid="code">{attempt?.code ?? ''}</output>
          <button type="button" onClick={() => updateCode('return n + 42;')}>
            Edit Code
          </button>
        </div>
      );
    }

    setAccessToken(first);
    render(
      <MemoryRouter>
        <ArenaProvider>
          <EditorProbe />
        </ArenaProvider>
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByTestId('session-id').textContent).toBe('session-alice'));
    const initialDeadline = screen.getByTestId('deadline').textContent;
    expect(screen.getByTestId('lives').textContent).toBe('2');
    expect(mountCount).toBe(1);

    act(() => screen.getByRole('button', { name: 'Edit Code' }).click());
    expect(screen.getByTestId('code').textContent).toBe('return n + 42;');

    // Same-user token refresh must not remount ArenaSession or lose unsaved code.
    act(() => setAccessToken(refreshed));
    await waitFor(() => expect(sockets[sockets.length - 1].readAuth()).toEqual({ token: refreshed }));
    expect(mountCount).toBe(1);
    expect(screen.getByTestId('session-id').textContent).toBe('session-alice');
    expect(screen.getByTestId('deadline').textContent).toBe(initialDeadline);
    expect(screen.getByTestId('lives').textContent).toBe('2');
    expect(screen.getByTestId('code').textContent).toBe('return n + 42;');

    // Account switch must remount and clear previous user's state.
    act(() => setAccessToken(bob));
    await waitFor(() => expect(screen.getByTestId('session-id').textContent).toBe('none'));
    expect(mountCount).toBe(2);
    expect(screen.getByTestId('code').textContent).toBe('');
  });

  it('ISSUE 2: clears stale challenge cards on filter failure, supports Retry, and preserves results on Load More failure', async () => {
    const alice = token('alice');
    const beginnerPage1 = [catalogItem('beg-1', 'Beginner Alpha', 'React', 'Beginner', 0)];
    const beginnerPage2 = [catalogItem('beg-2', 'Beginner Beta', 'React', 'Beginner', 1)];
    const advancedItems = [catalogItem('adv-1', 'Advanced Gamma', 'Node.js', 'Advanced', 2)];

    let failAdvanced = true;
    let failLoadMore = true;

    mockBackend({ [alice]: 'alice' }, ({ path, url }) => {
      if (path !== '/api/v1/arena/challenges') return;
      const diff = url.searchParams.get('difficulty');
      const cursor = url.searchParams.get('cursor');
      if (diff === 'Advanced') {
        if (failAdvanced) {
          return Response.json({ error: 'Filter query failed' }, { status: 503 });
        }
        return Response.json({ items: advancedItems, nextCursor: null });
      }
      if (cursor === 'page-2') {
        if (failLoadMore) {
          return Response.json({ error: 'Pagination failed' }, { status: 503 });
        }
        return Response.json({ items: beginnerPage2, nextCursor: null });
      }
      return Response.json({ items: beginnerPage1, nextCursor: 'page-2' });
    });

    setAccessToken(alice);
    renderOverview();
    await screen.findByRole('heading', { name: 'Beginner Alpha' });

    // Load More failure preserves existing page 1 results and retries cleanly.
    act(() => screen.getByRole('button', { name: 'Load More' }).click());
    await screen.findByRole('alert');
    expect(screen.getByRole('alert').textContent).toContain('Pagination failed');
    expect(screen.getByRole('heading', { name: 'Beginner Alpha' })).toBeTruthy();

    failLoadMore = false;
    act(() => screen.getByRole('button', { name: 'Retry' }).click());
    await screen.findByRole('heading', { name: 'Beginner Beta' });

    // Filter failure must clear Beginner cards (never show them under Advanced) and allow Retry.
    const diffGroup = screen.getByRole('group', { name: 'Filter by difficulty' });
    act(() => within(diffGroup).getByRole('button', { name: 'Advanced' }).click());
    await screen.findByRole('alert');
    expect(screen.getByRole('alert').textContent).toContain('Filter query failed');
    expect(screen.queryByRole('heading', { name: 'Beginner Alpha' })).toBeNull();
    expect(screen.queryByText('No challenges match the selected filters.')).toBeNull();

    failAdvanced = false;
    act(() => screen.getAllByRole('button', { name: 'Retry' })[0].click());
    await screen.findByRole('heading', { name: 'Advanced Gamma' });
  });

  it('ISSUE 3: prevents stale or failed leaderboard tabs from showing previous period data and supports Retry', async () => {
    const alice = token('alice');
    const slowDaily = pendingResponse();
    let failWeekly = true;

    mockBackend({ [alice]: 'alice' }, ({ path }) => {
      if (path.endsWith('/global')) {
        return Response.json({
          ...board(300, 1),
          entries: [{ rank: 1, userId: 'global-user', displayName: 'Global Leader', score: 300, xp: 300 }],
        });
      }
      if (path.endsWith('/daily')) return slowDaily.promise;
      if (path.endsWith('/weekly')) {
        if (failWeekly) {
          return Response.json({ error: 'Weekly board unavailable' }, { status: 503 });
        }
        return Response.json({
          ...board(180, 1),
          period: 'weekly',
          entries: [{ rank: 1, userId: 'weekly-user', displayName: 'Weekly Leader', score: 180, xp: 180 }],
        });
      }
    });

    setAccessToken(alice);
    renderLeaderboard();
    await screen.findByRole('row', { name: /Global Leader/ });

    // Rapid switch: Global -> Daily (slow) -> Weekly (fails).
    act(() => screen.getByRole('tab', { name: 'Daily' }).click());
    act(() => screen.getByRole('tab', { name: 'Weekly' }).click());

    await screen.findByRole('alert');
    expect(screen.getByRole('alert').textContent).toContain('Weekly board unavailable');
    expect(screen.queryByText('Global Leader')).toBeNull();
    expect(screen.getByText('Unable to load weekly rankings.')).toBeTruthy();

    // Resolve slow Daily out-of-order — must NOT overwrite Weekly tab.
    await act(async () => {
      slowDaily.resolve(Response.json({
        ...board(90, 1),
        period: 'daily',
        entries: [{ rank: 1, userId: 'daily-user', displayName: 'Daily Leader', score: 90, xp: 90 }],
      }));
    });
    expect(screen.queryByText('Daily Leader')).toBeNull();

    // Retry Weekly succeeds and renders Weekly Leader.
    failWeekly = false;
    act(() => screen.getByRole('button', { name: 'Retry' }).click());
    await screen.findByRole('row', { name: /Weekly Leader/ });
  });
});

it('shows published personal rank outside the top row, level progress and earned badges', async () => {
  const alice = token('alice');
  mockBackend({ [alice]: 'alice' }, ({path}) => {
    if (path.endsWith('/me/progress')) return Response.json(progress('alice', 725));
    if (path.endsWith('/global')) return Response.json({ ...board(), you: { rank: 53, xp: 600, score: 600 } });
    if (path.endsWith('/badges')) return Response.json({ badges: [
      {badgeKey: 'first', badgeName: 'First Fix', earned: true},
      {badgeKey: 'five', badgeName: 'Five Fixes', earned: false},
    ] });
  });
  setAccessToken(alice);
  render(<ArenaProvider><StatsStrip /></ArenaProvider>);
  expect(screen.getAllByText(/Loading/).length).toBeGreaterThan(0);
  expect(await screen.findByText(/725 XP/)).toBeTruthy();
  expect(screen.getByText(/275 XP to level 4/)).toBeTruthy();
  expect(screen.getByText('#53')).toBeTruthy();
  expect(screen.getByText('First Fix')).toBeTruthy();
  expect(screen.queryByText('Five Fixes')).toBeNull();
});

it('distinguishes failed progress from zero and permits retry', async () => {
  const alice = token('alice');
  let failed = true;
  mockBackend({ [alice]: 'alice' }, ({path}) => {
    if (path.endsWith('/me/progress') && failed) return new Response(null, {status: 503});
    if (path.endsWith('/global')) return Response.json({ ...board(), you: null });
  });
  setAccessToken(alice);
  render(<ArenaProvider><StatsStrip /></ArenaProvider>);
  const retry = await screen.findByRole('button', {name: 'Retry progression'});
  expect(screen.queryByText(/0 XP, Level/)).toBeNull();
  expect(screen.getByText('Unranked')).toBeTruthy();
  failed = false;
  act(() => retry.click());
  expect(await screen.findByText(/0 XP, Level 2/)).toBeTruthy();
});

it('displays ChallengeReady exhausted and claimed reward notices and Practice Mode completion message', async () => {
  const { ChallengeReady } = await import('../pages/ChallengeReady');
  const { ChallengeComplete } = await import('../pages/ChallengeComplete');
  const { Route, Routes } = await import('react-router-dom');
  const alice = token('alice');
  mockBackend({ [alice]: 'alice' }, ({ path }) => {
    if (path.endsWith('/me/progress')) return Response.json(progress('alice', 320));
    if (path.endsWith('/sessions/reward-states')) {
      return Response.json({
        items: [
          {
            challengeId: 'counter-id',
            challengeSlug: 'counter',
            rewardStatus: 'exhausted',
            remainingLives: 0,
            claimedAt: null,
            exhaustedAt: '2026-12-20T00:00:00.000Z',
          },
        ],
      });
    }
    if (path.endsWith('/sessions') || path.endsWith('/sessions/session-a/attempts')) {
      if (path.endsWith('/sessions')) {
        return Response.json(session({ practiceMode: true, rewardEligible: false }), { status: 201 });
      }
      return Response.json({
        duplicate: false,
        session: session({ status: 'completed', practiceMode: true, rewardEligible: false, xpAwarded: 0 }),
        attempt: {
          id: 'att-1',
          sessionId: 'session-a',
          attemptNo: 1,
          submittedAt: new Date().toISOString(),
          receiptRemainingSeconds: 45,
          receiptLivesRemaining: 3,
          evaluationStatus: 'passed',
          feedback: { summary: 'All passed', passedTests: 1, totalTests: 1, failedTests: [], diagnostics: { terminalLogs: [], browserLogs: [], compilerErrors: [] } },
          executionTimeMs: 10,
          queueTimeMs: 1,
          memoryBytes: 1024,
        },
        xpAward: {
          xpEventId: null,
          amount: 0,
          baseXP: 0,
          timeBonus: 0,
          livesBonus: 0,
          newlyGrantedBadges: [],
          practiceMode: true,
          rewardStatus: 'exhausted',
        },
        serverTime: new Date().toISOString(),
      }, { status: 201 });
    }
  });
  setAccessToken(alice);
  render(
    <MemoryRouter initialEntries={['/arena/counter']}>
      <ArenaProvider>
        <Routes>
          <Route path="/arena/:challengeId" element={<><ChallengeReady /><PracticeFlowBridge /></>} />
          <Route path="/arena/:challengeId/session" element={<PracticeFlowBridge />} />
          <Route path="/arena/:challengeId/complete" element={<ChallengeComplete />} />
        </Routes>
      </ArenaProvider>
    </MemoryRouter>,
  );
  await screen.findByText(
    'You have used all three attempts for this challenge. You can continue practising, but this challenge is no longer eligible for XP rewards.',
  );

  // Start mocked practice session, submit fix, and verify Practice Mode completion
  function PracticeFlowBridge() {
    const { attempt, lastRun, submitFix } = useArena();
    return (
      <>
        {attempt?.status === 'running' && !lastRun && (
          <button type="button" onClick={() => void submitFix()}>
            Submit practice fix
          </button>
        )}
        {lastRun && <ChallengeComplete />}
      </>
    );
  }
  const startBtn = screen.getByRole('button', { name: /Start/i });
  await act(async () => {
    startBtn.click();
  });
  const submitPracticeBtn = await screen.findByRole('button', { name: 'Submit practice fix' });
  await act(async () => {
    submitPracticeBtn.click();
  });
  // ChallengeComplete is rendered by PracticeFlowBridge once lastRun settles
  expect(await screen.findByRole('heading', { name: /Challenge Completed/i })).toBeTruthy();
  expect(screen.getByText('Practice Mode (0 XP)')).toBeTruthy();
  expect(
    screen.getByText('Challenge completed successfully! No additional XP was awarded because this challenge is no longer eligible for rewards.'),
  ).toBeTruthy();
  expect(screen.queryByText(/^\+\d+ XP$/)).toBeNull();
});

it('displays claimed notice, completes Practice Mode with 0 XP explanation, and reconciles reward state safely', async () => {
  const { ChallengeReady } = await import('../pages/ChallengeReady');
  const { ChallengeComplete } = await import('../pages/ChallengeComplete');
  const { Route, Routes } = await import('react-router-dom');
  const alice = token('alice');
  let rewardStatus: 'available' | 'claimed' = 'claimed';
  const remainingLives = 0;

  const network = mockBackend({ [alice]: 'alice' }, ({ path }) => {
    if (path.endsWith('/me/progress')) return Response.json(progress('alice', 320));
    if (path.endsWith('/sessions/reward-states')) {
      return Response.json({
        items: [
          {
            challengeId: 'counter-id',
            challengeSlug: 'counter',
            rewardStatus,
            remainingLives,
            claimedAt: '2026-12-20T00:00:00.000Z',
            exhaustedAt: null,
          },
        ],
      });
    }
    if (path.endsWith('/sessions')) {
      return Response.json(session({ practiceMode: true, rewardEligible: false }), { status: 201 });
    }
    if (path.endsWith('/sessions/session-a/attempts')) {
      return Response.json({
        duplicate: false,
        session: session({ status: 'completed', practiceMode: true, rewardEligible: false, xpAwarded: 0 }),
        attempt: {
          id: 'att-practice-1',
          sessionId: 'session-a',
          attemptNo: 1,
          submittedAt: new Date().toISOString(),
          receiptRemainingSeconds: 45,
          receiptLivesRemaining: 3,
          evaluationStatus: 'passed',
          feedback: { summary: 'All passed', passedTests: 1, totalTests: 1, failedTests: [], diagnostics: { terminalLogs: [], browserLogs: [], compilerErrors: [] } },
          executionTimeMs: 10,
          queueTimeMs: 1,
          memoryBytes: 1024,
        },
        xpAward: {
          xpEventId: null,
          amount: 0,
          baseXP: 0,
          timeBonus: 0,
          livesBonus: 0,
          newlyGrantedBadges: [],
          practiceMode: true,
          rewardStatus: 'claimed',
        },
        serverTime: new Date().toISOString(),
      }, { status: 201 });
    }
  });
  setAccessToken(alice);

  const readyView = render(
    <MemoryRouter initialEntries={['/arena/counter']}>
      <ArenaProvider>
        <Routes>
          <Route path="/arena/:challengeId" element={<ChallengeReady />} />
          <Route path="/arena/:challengeId/complete" element={<ChallengeComplete />} />
        </Routes>
      </ArenaProvider>
    </MemoryRouter>,
  );
  await screen.findByText(
    'You have already earned the XP reward for this challenge. You can replay it for practice, but no additional XP will be awarded.',
  );
  readyView.unmount();

  // Exercise practice session -> submitFix -> ChallengeComplete via useArena
  rewardStatus = 'claimed';
  const { result } = renderHook(() => useArena(), {
    wrapper: ({ children }) => <ArenaProvider>{children}</ArenaProvider>,
  });
  await waitFor(() => expect(result.current.hydrating).toBe(false));
  await act(async () => {
    await result.current.startAttempt('counter');
  });
  await act(async () => {
    await result.current.submitFix();
  });
  expect(result.current.lastRun?.practiceMode).toBe(true);
  expect(result.current.lastRun?.xpEarned).toBe(0);
  expect(network.mock.calls.some(([url]) => url.endsWith('/sessions/session-a/attempts'))).toBe(true);

  function PracticeCompleteHarness() {
    const arena = useArena();
    if (arena.hydrating || arena.challenges.length === 0) return <p>Loading…</p>;
    return (
      <div>
        <button
          onClick={async () => {
            await arena.startAttempt('counter');
            await arena.submitFix();
          }}
        >
          Run practice win
        </button>
        {arena.lastRun && <ChallengeComplete />}
      </div>
    );
  }
  render(
    <MemoryRouter initialEntries={['/arena/counter/complete']}>
      <ArenaProvider>
        <Routes>
          <Route path="/arena/:challengeId/complete" element={<PracticeCompleteHarness />} />
        </Routes>
      </ArenaProvider>
    </MemoryRouter>,
  );
  const runBtn = await screen.findByRole('button', { name: 'Run practice win' });
  await act(async () => {
    runBtn.click();
  });
  await screen.findByText('Practice Mode (0 XP)');
  expect(
    screen.getByText('Challenge completed successfully! No additional XP was awarded because this challenge is no longer eligible for rewards.'),
  ).toBeTruthy();
  expect(screen.queryByText(/^\+\d+ XP$/)).toBeNull();
});

it('reconciles reward state on life-consuming failures and socket updates, preserves on infra_error, releases controls while reward lookup is pending, and never clears auth on optional reward-states 401/404', async () => {
  const alice = token('alice');
  let rewardMode: '200' | '401' | '404' | 'slow' = '401';
  let slowRewardDeferred = pendingResponse();
  let remainingLives = 3;
  let nextAttemptVerdict: 'failed_assertion' | 'infra_error' = 'failed_assertion';

  mockBackend({ [alice]: 'alice' }, ({ path }) => {
    if (path.endsWith('/me/progress')) return Response.json(progress('alice', 0));
    if (path.endsWith('/sessions/reward-states')) {
      if (rewardMode === '401') return Response.json({ error: 'Unauthorized' }, { status: 401 });
      if (rewardMode === '404') return Response.json({ error: 'Not found' }, { status: 404 });
      if (rewardMode === 'slow') return slowRewardDeferred.promise;
      return Response.json({
        items: [
          {
            challengeId: 'counter-id',
            challengeSlug: 'counter',
            rewardStatus: remainingLives > 0 ? 'available' : 'exhausted',
            remainingLives,
            claimedAt: null,
            exhaustedAt: remainingLives > 0 ? null : new Date().toISOString(),
          },
        ],
      });
    }
    if (path.endsWith('/sessions')) {
      return Response.json(session({ livesRemaining: remainingLives, practiceMode: false, rewardEligible: true }), { status: 201 });
    }
    if (path.endsWith('/sessions/session-a')) {
      return Response.json(session({ status: 'active', livesRemaining: remainingLives, stateVersion: 2 }));
    }
    if (path.endsWith('/sessions/session-a/attempts')) {
      if (nextAttemptVerdict === 'infra_error') {
        return Response.json({
          duplicate: false,
          session: session({ status: 'active', livesRemaining: remainingLives, stateVersion: 3 }),
          attempt: {
            id: 'att-infra',
            sessionId: 'session-a',
            attemptNo: 2,
            submittedAt: new Date().toISOString(),
            receiptRemainingSeconds: 40,
            receiptLivesRemaining: remainingLives,
            evaluationStatus: 'infra_error',
            feedback: { summary: 'Evaluator unavailable', passedTests: 0, totalTests: 1, failedTests: [], diagnostics: { terminalLogs: [], browserLogs: [], compilerErrors: [] } },
            executionTimeMs: 0,
            queueTimeMs: 0,
            memoryBytes: 0,
          },
          serverTime: new Date().toISOString(),
        }, { status: 201 });
      }
      remainingLives = 2;
      return Response.json({
        duplicate: false,
        session: session({ status: 'active', livesRemaining: 2, stateVersion: 2 }),
        attempt: {
          id: 'att-fail',
          sessionId: 'session-a',
          attemptNo: 1,
          submittedAt: new Date().toISOString(),
          receiptRemainingSeconds: 50,
          receiptLivesRemaining: 3,
          evaluationStatus: 'failed_assertion',
          feedback: { summary: '0/1 passed', passedTests: 0, totalTests: 1, failedTests: [], diagnostics: { terminalLogs: [], browserLogs: [], compilerErrors: [] } },
          executionTimeMs: 10,
          queueTimeMs: 1,
          memoryBytes: 1024,
        },
        serverTime: new Date().toISOString(),
      }, { status: 201 });
    }
  });

  setAccessToken(alice);
  const { result } = renderHook(() => useArena(), {
    wrapper: ({ children }) => <ArenaProvider>{children}</ArenaProvider>,
  });
  await waitFor(() => expect(result.current.hydrating).toBe(false));

  // Optional reward-states 401 must NOT clear shared Central Auth token
  expect(getAccessToken()).toBe(alice);
  expect(result.current.authRequired).toBe(false);

  // 404 also preserves auth
  rewardMode = '404';
  await act(async () => { await result.current.refreshProgress(); });
  expect(getAccessToken()).toBe(alice);

  // Start session and fail once with a slow reward-states lookup -> submitting releases immediately
  rewardMode = 'slow';
  slowRewardDeferred = pendingResponse();
  await act(async () => { await result.current.startAttempt('counter'); });
  await act(async () => { await result.current.submitFix(); });
  expect(result.current.submitting).toBe(false);
  expect(result.current.lastAttempt?.evaluationStatus).toBe('failed_assertion');

  await act(async () => {
    slowRewardDeferred.resolve(
      Response.json({
        items: [
          {
            challengeId: 'counter-id',
            challengeSlug: 'counter',
            rewardStatus: 'available',
            remainingLives: 2,
            claimedAt: null,
            exhaustedAt: null,
          },
        ],
      }),
    );
  });
  await waitFor(() => expect(result.current.rewardStates.counter?.remainingLives).toBe(2));

  // Resume session to running and submit infra_error -> evaluator reached, lives unchanged
  rewardMode = '200';
  await act(async () => { await result.current.resumeAttempt(); });
  expect(result.current.attempt?.status).toBe('running');
  nextAttemptVerdict = 'infra_error';
  await act(async () => { await result.current.submitFix(); });
  expect(result.current.lastAttempt?.evaluationStatus).toBe('infra_error');
  expect(result.current.rewardStates.counter?.remainingLives).toBe(2);

  // Socket session.updated with reduced lives reconciles rewardState
  remainingLives = 1;
  const sessionSocket = sockets[sockets.length - 1];
  act(() => {
    sessionSocket.receive('session.updated', {
      sessionId: 'session-a',
      version: 4,
      status: 'active',
      livesRemaining: 1,
      serverTime: new Date().toISOString(),
    });
  });
  await waitFor(() => expect(result.current.rewardStates.counter?.remainingLives).toBe(1));
});

it('displays custom Central Auth username anuMax in Leaderboard snapshot position and MyXpRank without email-prefix fallback', async () => {
  const { MyXpRank } = await import('../pages/MyXpRank');
  const anu = token('anu-sub');
  mockBackend({ [anu]: 'anu-sub' }, ({ path }) => {
    if (path.endsWith('/me/progress')) return Response.json(progress('anu-sub', 0));
    if (path.endsWith('/global')) return Response.json({ ...board(), you: null });
  });
  setAccessToken(anu);
  saveStoredUser({
    subject: 'anu-sub',
    firstName: 'Anushka',
    fullName: 'Anushka Madhushan',
    email: 'anushka2official@gmail.com',
    username: 'anuMax',
    initials: 'AM',
    role: 'student',
    roles: ['student'],
  });

  const lbView = renderLeaderboard();
  await screen.findByText('anuMax (You)');
  expect(screen.queryByText(/anushka2official/)).toBeNull();
  lbView.unmount();

  render(
    <MemoryRouter>
      <ArenaProvider>
        <MyXpRank />
      </ArenaProvider>
    </MemoryRouter>,
  );
  await screen.findByText('@anuMax');
  expect(screen.queryByText(/anushka2official/)).toBeNull();

  // Legacy response without username falls back to fullName and does not render @Learner
  saveStoredUser({
    subject: 'anu-sub',
    firstName: 'Anushka',
    fullName: 'Anushka Madhushan',
    email: 'anushka2official@gmail.com',
    username: '',
    initials: 'AM',
    role: 'student',
    roles: ['student'],
  });
  await screen.findByText('Anushka Madhushan');
  expect(screen.queryByText(/@Learner/)).toBeNull();
  expect(screen.queryByText(/@Anushka/)).toBeNull();
});
