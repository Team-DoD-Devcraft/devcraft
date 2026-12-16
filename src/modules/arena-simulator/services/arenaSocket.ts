import { io, type Socket } from 'socket.io-client';
import { resolveArenaBaseUrl } from './arenaApi';
import { getArenaAccessToken, rejectAccessToken, subscribeAccessToken } from './authToken';

export interface SocketEnvelope {
  eventId: string;
  sessionId: string;
  version: number;
  serverTime: string;
  [key: string]: unknown;
}

export interface ArenaSocketHandlers {
  onSessionUpdated?: (payload: SocketEnvelope) => void;
  onAttemptEvaluated?: (payload: SocketEnvelope) => void;
  onDiagnosticsAvailable?: (payload: SocketEnvelope) => void;
  onXpAwarded?: (payload: SocketEnvelope) => void;
  onReconnect?: (sessionId: string) => void;
  onAuthExpired?: () => void;
  onConnectionError?: (message: string) => void;
}

export interface ArenaSocketConnection {
  disconnect: () => void;
}

interface SocketOptions {
  baseUrl?: string;
  tokenProvider?: () => string | null;
  ioFactory?: typeof io;
}

function openAuthenticatedSocket(options?: SocketOptions, onAuthExpired?: () => void) {
  const tokenProvider = options?.tokenProvider ?? getArenaAccessToken;
  const token = tokenProvider();
  if (!token) return null;

  const baseUrl = (options?.baseUrl ?? resolveArenaBaseUrl()).replace(/\/+$/, '');
  const createSocket = options?.ioFactory ?? io;
  let disconnected = false;
  const socket: Socket = createSocket(baseUrl, {
    auth: callback => callback({ token: !disconnected && tokenProvider() === token ? token : null }),
    transports: ['websocket', 'polling'],
  });
  const disconnect = () => {
    if (disconnected) return;
    disconnected = true;
    unsubscribe?.();
    socket.removeAllListeners();
    socket.disconnect();
  };
  const unsubscribe = options?.tokenProvider ? undefined : subscribeAccessToken(() => {
    if (tokenProvider() !== token) disconnect();
  });
  const reject = () => {
    onAuthExpired?.();
    disconnect();
    if (!options?.tokenProvider) rejectAccessToken(token);
  };
  socket.on('auth.expired', reject);
  socket.on('connect_error', (error: Error) => {
    if (error.message === 'Unauthorized') reject();
  });
  return { socket, disconnect };
}

export function connectArenaSessionSocket(
  sessionId: string,
  handlers: ArenaSocketHandlers,
  options?: SocketOptions,
): ArenaSocketConnection {
  const connection = openAuthenticatedSocket(options, handlers.onAuthExpired);
  if (!connection) return { disconnect: () => undefined };
  const { socket } = connection;
  const seenEventIds = new Set<string>();
  let hasConnectedOnce = false;
  let disposed = false;

  const acceptEvent = (payload: unknown): payload is SocketEnvelope => {
    if (disposed || !payload || typeof payload !== 'object') return false;
    const envelope = payload as SocketEnvelope;
    if (envelope.sessionId !== sessionId) return false;
    if (typeof envelope.eventId === 'string') {
      if (seenEventIds.has(envelope.eventId)) return false;
      seenEventIds.add(envelope.eventId);
      if (seenEventIds.size > 500) {
        const oldest = seenEventIds.values().next().value;
        if (oldest) seenEventIds.delete(oldest);
      }
    }
    return true;
  };

  const joinRoom = () => {
    if (disposed) return;
    socket.emit('session:join', { sessionId }, (ack?: { ok?: boolean; error?: string }) => {
      if (!disposed && !ack?.ok && ack?.error) {
        handlers.onConnectionError?.(ack.error);
      }
    });
  };

  socket.on('connect', () => {
    joinRoom();
    if (hasConnectedOnce) {
      handlers.onReconnect?.(sessionId);
    }
    hasConnectedOnce = true;
  });

  socket.on('session.updated', (payload: unknown) => {
    if (acceptEvent(payload)) handlers.onSessionUpdated?.(payload);
  });

  socket.on('attempt.evaluated', (payload: unknown) => {
    if (acceptEvent(payload)) handlers.onAttemptEvaluated?.(payload);
  });

  socket.on('diagnostics.available', (payload: unknown) => {
    if (acceptEvent(payload)) handlers.onDiagnosticsAvailable?.(payload);
  });

  socket.on('xp.awarded', (payload: unknown) => {
    if (acceptEvent(payload)) handlers.onXpAwarded?.(payload);
  });

  socket.on('connect_error', (err: Error) => {
    handlers.onConnectionError?.(err.message);
  });

  return {
    disconnect: () => {
      disposed = true;
      connection.disconnect();
    },
  };
}

export function connectLeaderboardSocket(
  onLeaderboardUpdated: () => void,
  options?: SocketOptions,
): ArenaSocketConnection {
  const connection = openAuthenticatedSocket(options);
  if (!connection) return { disconnect: () => undefined };
  const { socket } = connection;
  let connected = false;
  socket.on('connect', () => {
    if (connected) onLeaderboardUpdated();
    connected = true;
  });
  socket.on('leaderboard.updated', () => {
    onLeaderboardUpdated();
  });
  return { disconnect: connection.disconnect };
}
