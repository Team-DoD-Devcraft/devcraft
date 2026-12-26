import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAccessToken, rejectAccessToken, subscribeAccessToken } from '../../../utils/accessToken';
import { io, type Socket } from 'socket.io-client';
import { connectCommunitySocket, type CommunitySocketStatus } from '../services/communitySocket';
import type { CommunityMessage } from '../data/communities';

vi.mock('../../../utils/accessToken', () => ({
  getAccessToken: vi.fn(),
  rejectAccessToken: vi.fn(),
  subscribeAccessToken: vi.fn(() => vi.fn()),
}));

vi.mock('socket.io-client', () => ({ io: vi.fn() }));

type Listener = (...args: unknown[]) => void;

interface MockSocket {
  connected: boolean;
  active: boolean;
  on: ReturnType<typeof vi.fn>;
  emit: ReturnType<typeof vi.fn>;
  timeout: ReturnType<typeof vi.fn>;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  removeAllListeners: ReturnType<typeof vi.fn>;
  io: { on: ReturnType<typeof vi.fn>; off: ReturnType<typeof vi.fn> };
  trigger: (event: string, ...args: unknown[]) => void;
  triggerManager: (event: string, ...args: unknown[]) => void;
  acknowledge: (event: string, ...args: unknown[]) => void;
  emitted: Array<{ event: string; payload: unknown }>;
}

const communityId = '665000000000000000000001';
const otherCommunityId = '665000000000000000000002';
const tokenMock = vi.mocked(getAccessToken);
const rejectTokenMock = vi.mocked(rejectAccessToken);
const subscribeTokenMock = vi.mocked(subscribeAccessToken);
let socket: MockSocket;
let statuses: CommunitySocketStatus[];
let received: CommunityMessage[];
let connection: ReturnType<typeof connectCommunitySocket>;
let connectedCalls: number;
let tokenChange: (() => void) | null;

function createSocket(): MockSocket {
  const socketListeners = new Map<string, Listener>();
  const managerListeners = new Map<string, Listener>();
  const ackCallbacks = new Map<string, Listener>();
  const emitted: Array<{ event: string; payload: unknown }> = [];
  const timeoutEmit = vi.fn((event: string, payload: unknown, callback?: Listener) => {
    emitted.push({ event, payload });
    if (callback) ackCallbacks.set(event, callback);
  });

  const current: MockSocket = {
    connected: false,
    active: false,
    on: vi.fn((event: string, listener: Listener) => {
      socketListeners.set(event, listener);
    }),
    emit: vi.fn((event: string, payload: unknown) => {
      emitted.push({ event, payload });
    }),
    timeout: vi.fn(() => ({ emit: timeoutEmit })),
    connect: vi.fn(() => { current.active = true; }),
    disconnect: vi.fn(() => {
      current.active = false;
      current.connected = false;
    }),
    removeAllListeners: vi.fn(() => socketListeners.clear()),
    io: {
      on: vi.fn((event: string, listener: Listener) => {
        managerListeners.set(event, listener);
      }),
      off: vi.fn((event: string) => managerListeners.delete(event)),
    },
    trigger: (event: string, ...args: unknown[]) => socketListeners.get(event)?.(...args),
    triggerManager: (event: string, ...args: unknown[]) => managerListeners.get(event)?.(...args),
    acknowledge: (event: string, ...args: unknown[]) => ackCallbacks.get(event)?.(...args),
    emitted,
  };

  return current;
}

function connect(): ReturnType<typeof connectCommunitySocket> {
  statuses = [];
  received = [];
  connectedCalls = 0;
  const result = connectCommunitySocket(communityId, {
    onMessage: (message) => received.push(message),
    onConnectionError: vi.fn(),
    onStatusChange: (status) => statuses.push(status),
    onConnected: () => { connectedCalls += 1; },
  });
  connection = result;
  return result;
}

function finishJoin(ack: unknown = { ok: true, data: {} }): void {
  socket.connected = true;
  socket.trigger('connect');
  socket.acknowledge('community:join', null, ack);
}

beforeEach(() => {
  vi.stubEnv('VITE_COMMUNITY_API_URL', 'http://localhost:5004/api');
  tokenMock.mockReset();
  tokenMock.mockReturnValue('central-auth-token');
  rejectTokenMock.mockReset();
  subscribeTokenMock.mockReset();
  tokenChange = null;
  subscribeTokenMock.mockImplementation((listener) => {
    tokenChange = listener;
    return vi.fn();
  });
  socket = createSocket();
  vi.mocked(io).mockReset();
  vi.mocked(io).mockReturnValue(socket as unknown as Socket);
});

afterEach(() => {
  connection?.disconnect();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('Community Socket.IO service', () => {
  it('connects with the Central Auth token and waits for successful room joining', () => {
    connect();

    expect(tokenMock).toHaveBeenCalled();
    expect(io).toHaveBeenCalledWith('http://localhost:5004', expect.objectContaining({ autoConnect: false }));
    const options = vi.mocked(io).mock.calls[0]?.[1];
    if (!options || typeof options.auth !== 'function') throw new Error('Expected an auth callback.');
    let handshake: Record<string, unknown> | undefined;
    options.auth((value) => { handshake = value as Record<string, unknown>; });
    expect(handshake).toEqual({ token: 'central-auth-token' });
    expect(statuses).toContain('connecting');

    socket.connected = true;
    socket.trigger('connect');
    expect(statuses[statuses.length - 1]).toBe('joining');
    expect(connectedCalls).toBe(0);
    socket.acknowledge('community:join', null, { ok: true, data: {} });

    expect(statuses[statuses.length - 1]).toBe('connected');
    expect(connectedCalls).toBe(1);
  });

  it('reports a failed join acknowledgement and blocks sending', async () => {
    const result = connect();
    finishJoin({ ok: false, error: { code: 'FORBIDDEN', message: 'Membership required.' } });

    expect(statuses[statuses.length - 1]).toBe('join-failed');
    await expect(result?.sendMessage('hello', 'message-id')).rejects.toThrow('Chat connection is not available.');
    expect(connectedCalls).toBe(0);
  });

  it('reports a join acknowledgement timeout and blocks sending', async () => {
    const result = connect();
    socket.connected = true;
    socket.trigger('connect');
    socket.acknowledge('community:join', new Error('ack timeout'), undefined);

    expect(statuses[statuses.length - 1]).toBe('join-failed');
    await expect(result?.sendMessage('hello', 'message-id')).rejects.toThrow('Chat connection is not available.');
  });

  it('reauthenticates the existing socket when Central Auth publishes a refreshed token', () => {
    connect();
    const options = vi.mocked(io).mock.calls[0]?.[1];
    if (!options || typeof options.auth !== 'function') throw new Error('Expected an auth callback.');

    tokenMock.mockReturnValue('refreshed-central-auth-token');
    tokenChange?.();

    expect(io).toHaveBeenCalledOnce();
    expect(socket.disconnect).toHaveBeenCalledOnce();
    expect(socket.connect).toHaveBeenCalledTimes(2);
    let handshake: Record<string, unknown> | undefined;
    options.auth((value) => { handshake = value as Record<string, unknown>; });
    expect(handshake).toEqual({ token: 'refreshed-central-auth-token' });
  });

  it('ignores a late join acknowledgement from the connection that used the old token', () => {
    connect();
    socket.connected = true;
    socket.trigger('connect');
    const staleJoinCallback = socket.acknowledge;

    tokenMock.mockReturnValue('refreshed-central-auth-token');
    tokenChange?.();
    staleJoinCallback('community:join', null, { ok: true, data: {} });
    expect(statuses[statuses.length - 1]).not.toBe('connected');

    socket.connected = true;
    socket.trigger('connect');
    expect(statuses[statuses.length - 1]).toBe('joining');
    socket.acknowledge('community:join', null, { ok: true, data: {} });
    expect(statuses[statuses.length - 1]).toBe('connected');
  });

  it('rejoins after transport reconnect and waits for the new join acknowledgement', async () => {
    const result = connect();
    finishJoin();
    socket.trigger('disconnect', 'transport close');
    expect(statuses[statuses.length - 1]).toBe('reconnecting');

    socket.connected = true;
    socket.trigger('connect');
    expect(statuses[statuses.length - 1]).toBe('joining');
    await expect(result?.sendMessage('too early', 'early-after-reconnect')).rejects.toThrow(
      'Chat connection is not available.',
    );
    expect(socket.emitted.filter(({ event }) => event === 'community:join')).toHaveLength(2);
    expect(socket.on).toHaveBeenCalledTimes(4);
    socket.acknowledge('community:join', null, { ok: true, data: {} });
    expect(statuses[statuses.length - 1]).toBe('connected');
    const readyMessage = result?.sendMessage('ready', 'ready-after-reconnect');
    socket.acknowledge('community:message:send', null, {
      ok: true,
      data: {
        message: {
          _id: '665000000000000000000012',
          communityId,
          authorId: 'verified-subject',
          authorName: 'Verified Member',
          body: 'ready',
          createdAt: '2025-01-01T00:00:00.000Z',
        },
      },
    });
    await expect(readyMessage).resolves.toMatchObject({ body: 'ready' });
  });

  it('stops sending when the access token expires and reconnects if Central Auth restores it', async () => {
    const result = connect();
    finishJoin();

    tokenMock.mockReturnValue(null);
    tokenChange?.();
    expect(statuses[statuses.length - 1]).toBe('connection-failed');
    await expect(result?.sendMessage('blocked', 'expired-token-send')).rejects.toThrow(
      'Chat connection is not available.',
    );

    tokenMock.mockReturnValue('restored-central-auth-token');
    tokenChange?.();
    expect(socket.connect).toHaveBeenCalledTimes(2);
    socket.connected = true;
    socket.trigger('connect');
    expect(statuses[statuses.length - 1]).toBe('joining');
    socket.acknowledge('community:join', null, { ok: true, data: {} });
    expect(statuses[statuses.length - 1]).toBe('connected');
  });

  it('keeps a still-valid token and connection when Central Auth has not published a replacement', () => {
    connect();
    tokenChange?.();

    expect(socket.disconnect).not.toHaveBeenCalled();
    expect(socket.connect).toHaveBeenCalledOnce();
    expect(io).toHaveBeenCalledOnce();
  });

  it('reports exhausted transport reconnection and removes manager listeners on cleanup', () => {
    const result = connect();
    socket.triggerManager('reconnect_failed');

    expect(statuses[statuses.length - 1]).toBe('connection-failed');
    result?.disconnect();
    expect(socket.io.off).toHaveBeenCalledWith('reconnect_attempt', expect.any(Function));
    expect(socket.io.off).toHaveBeenCalledWith('reconnect_failed', expect.any(Function));
  });

  it('maps raw backend broadcasts and ignores messages from another Community', () => {
    connect();
    const rawMessage = {
      _id: '665000000000000000000010',
      communityId,
      authorId: 'verified-subject',
      authorName: 'Verified Member',
      body: 'Live message',
      createdAt: '2025-01-01T00:00:00.000Z',
    };
    socket.trigger('community:message:new', rawMessage);
    socket.trigger('community:message:new', { ...rawMessage, communityId: otherCommunityId });

    expect(received).toEqual([{
      id: rawMessage._id,
      communityId,
      authorId: 'verified-subject',
      authorName: 'Verified Member',
      body: 'Live message',
      createdAt: rawMessage.createdAt,
    }]);
  });

  it('sends only after room join and resolves with the persisted backend message', async () => {
    const result = connect();
    await expect(result?.sendMessage('early', 'early-id')).rejects.toThrow('Chat connection is not available.');
    finishJoin();

    const sending = result?.sendMessage('saved text', 'stable-client-id');
    expect(socket.timeout).toHaveBeenCalledWith(10_000);
    expect(socket.emitted[socket.emitted.length - 1]).toEqual({
      event: 'community:message:send',
      payload: { communityId, clientMessageId: 'stable-client-id', body: 'saved text' },
    });

    const rawMessage = {
      _id: '665000000000000000000011',
      communityId,
      authorId: 'verified-subject',
      authorName: 'Verified Member',
      body: 'saved text',
      createdAt: '2025-01-01T00:00:00.000Z',
    };
    socket.acknowledge('community:message:send', null, { ok: true, data: { message: rawMessage } });
    await expect(sending).resolves.toEqual({
      id: rawMessage._id,
      communityId,
      authorId: rawMessage.authorId,
      authorName: rawMessage.authorName,
      body: rawMessage.body,
      createdAt: rawMessage.createdAt,
    });
  });

  it('rejects failed and timed out message acknowledgements', async () => {
    const result = connect();
    finishJoin();

    const failed = result?.sendMessage('no', 'failed-id');
    socket.acknowledge('community:message:send', null, {
      ok: false,
      error: { code: 'FORBIDDEN', message: 'Membership required.' },
    });
    await expect(failed).rejects.toThrow('Membership required.');

    const timedOut = result?.sendMessage('maybe', 'timeout-id');
    socket.acknowledge('community:message:send', new Error('ack timeout'), undefined);
    await expect(timedOut).rejects.toThrow('Message sending timed out. Please try again.');
  });

  it('clears event listeners and leaves the selected room when disconnected', () => {
    const result = connect();
    socket.connected = true;
    result?.disconnect();

    expect(socket.emitted).toContainEqual({ event: 'community:leave', payload: { communityId } });
    expect(socket.removeAllListeners).toHaveBeenCalledOnce();
    expect(socket.disconnect).toHaveBeenCalledOnce();
    expect(socket.io.off).toHaveBeenCalledWith('reconnect_attempt', expect.any(Function));
  });
});
