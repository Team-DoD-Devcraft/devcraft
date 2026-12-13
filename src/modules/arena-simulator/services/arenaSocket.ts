import { io, type Socket } from 'socket.io-client';
import { resolveArenaBaseUrl } from './arenaApi';
import { getArenaAccessToken } from './authToken';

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

export function connectArenaSessionSocket(
  sessionId: string,
  handlers: ArenaSocketHandlers,
  options?: {
    baseUrl?: string;
    tokenProvider?: () => string | null;
    ioFactory?: typeof io;
  },
): ArenaSocketConnection {
  const token = (options?.tokenProvider ?? getArenaAccessToken)();
  if (!token) {
    return {
      disconnect: () => undefined,
    };
  }

  const baseUrl = (options?.baseUrl ?? resolveArenaBaseUrl()).replace(/\/+$/, '');
  const createSocket = options?.ioFactory ?? io;
  const seenEventIds = new Set<string>();
  let hasConnectedOnce = false;
  let disposed = false;

  const socket: Socket = createSocket(baseUrl, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });

  const acceptEvent = (payload: unknown): payload is SocketEnvelope => {
    if (!payload || typeof payload !== 'object') return false;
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
      if (!ack?.ok && ack?.error) {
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

  socket.on('auth.expired', () => {
    handlers.onAuthExpired?.();
  });

  socket.on('connect_error', (err: Error) => {
    handlers.onConnectionError?.(err.message);
  });

  return {
    disconnect: () => {
      disposed = true;
      try {
        socket.emit('session:leave', { sessionId });
      } catch {
        // ignore if already disconnected
      }
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
}
