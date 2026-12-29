import { io, type Socket } from 'socket.io-client';
import { getAccessToken, rejectAccessToken, subscribeAccessToken } from '../../../utils/accessToken';
import type { CommunityMessage } from '../data/communities';

interface SocketAck {
  ok: boolean;
  data?: {
    message?: unknown;
  };
  error?: {
    code?: string;
    message?: string;
  };
}

export type CommunitySocketStatus =
  | 'idle'
  | 'connecting'
  | 'joining'
  | 'connected'
  | 'reconnecting'
  | 'connection-failed'
  | 'join-failed';

interface CommunitySocketHandlers {
  onMessage: (message: CommunityMessage) => void;
  onConnectionError?: (message: string) => void;
  onStatusChange?: (status: CommunitySocketStatus) => void;
  onConnected?: () => void;
}

interface CommunitySocketConnection {
  sendMessage: (body: string, clientMessageId: string) => Promise<CommunityMessage>;
  disconnect: () => void;
}

const ACK_TIMEOUT_MS = 10_000;

function mapMessage(value: unknown): CommunityMessage | null {
  if (!value || typeof value !== 'object') return null;

  const raw = value as Record<string, unknown>;
  const id = raw.id ?? raw._id;

  if (
    typeof id !== 'string' ||
    typeof raw.communityId !== 'string' ||
    typeof raw.authorId !== 'string' ||
    typeof raw.authorName !== 'string' ||
    typeof raw.body !== 'string' ||
    typeof raw.createdAt !== 'string'
  ) {
    return null;
  }

  return {
    id,
    communityId: raw.communityId,
    authorId: raw.authorId,
    authorName: raw.authorName,
    body: raw.body,
    createdAt: raw.createdAt,
  };
}

export function connectCommunitySocket(
  communityId: string,
  handlers: CommunitySocketHandlers,
): CommunitySocketConnection | null {
  const setStatus = (status: CommunitySocketStatus, error?: string) => {
    handlers.onStatusChange?.(status);
    if (error) handlers.onConnectionError?.(error);
  };
  setStatus('connecting');

  const token = getAccessToken();
  if (!token) {
    setStatus('connection-failed', 'Please sign in to use Community Chat.');
    return null;
  }

  const apiUrl = import.meta.env.VITE_COMMUNITY_API_URL?.trim();
  if (!apiUrl) {
    setStatus('connection-failed', 'Community API URL is not configured.');
    return null;
  }

  let socketUrl: string;
  try {
    socketUrl = new URL(apiUrl).origin;
  } catch {
    setStatus('connection-failed', 'Community API URL is invalid.');
    return null;
  }

  let disposed = false;
  let joined = false;
  let hasConnected = false;
  let activeToken: string | null = token;
  let connectionGeneration = 0;

  const socket: Socket = io(socketUrl, {
    autoConnect: false,
    auth: (callback) => {
      const currentToken = getAccessToken();
      callback({
        token: !disposed ? currentToken : null,
      });
    },
    transports: ['websocket', 'polling'],
  });

  const joinCommunity = () => {
    if (disposed || !socket.connected) return;
    joined = false;
    const attemptGeneration = connectionGeneration;
    setStatus('joining');

    socket.timeout(ACK_TIMEOUT_MS).emit(
      'community:join',
      { communityId },
      (timeoutError: Error | null, ack: SocketAck) => {
        if (disposed || attemptGeneration !== connectionGeneration) return;
        if (timeoutError) {
          setStatus('join-failed', 'Joining this community timed out. Please retry.');
          return;
        }
        if (!ack?.ok) {
          setStatus('join-failed', ack?.error?.message || 'Could not join this community chat.');
          return;
        }

        joined = true;
        setStatus('connected');
        handlers.onConnected?.();
      },
    );
  };

  const onReconnectAttempt = () => {
    if (!disposed) {
      joined = false;
      setStatus('reconnecting');
    }
  };
  const onReconnectFailed = () => {
    if (!disposed) {
      joined = false;
      setStatus('connection-failed', 'Chat reconnection failed. Please retry.');
    }
  };

  socket.io.on('reconnect_attempt', onReconnectAttempt);
  socket.io.on('reconnect_failed', onReconnectFailed);

  socket.on('connect', () => {
    hasConnected = true;
    joinCommunity();
  });

  socket.on('disconnect', (reason: string) => {
    joined = false;
    connectionGeneration += 1;
    if (!disposed) {
      if (!activeToken) {
        setStatus('connection-failed', 'Your session expired. Sign in again to reconnect.');
        return;
      }
      setStatus(hasConnected ? 'reconnecting' : 'connection-failed');
      if (reason === 'io server disconnect') socket.connect();
    }
  });

  socket.on('community:message:new', (payload: unknown) => {
    if (disposed || !payload || typeof payload !== 'object') return;

    const event = payload as Record<string, unknown>;
    const message = mapMessage(event.message ?? payload);
    if (message?.communityId === communityId) handlers.onMessage(message);
  });

  socket.on('connect_error', (error: Error) => {
    joined = false;
    setStatus(hasConnected ? 'reconnecting' : 'connection-failed', error.message);

    if (error.message === 'Unauthorized' && activeToken) {
      rejectAccessToken(activeToken);
    }
  });

  const unsubscribe = subscribeAccessToken(() => {
    if (disposed) return;
    const nextToken = getAccessToken();
    if (nextToken === activeToken) return;

    activeToken = nextToken;
    joined = false;
    connectionGeneration += 1;
    if (!nextToken) {
      setStatus('connection-failed', 'Your session expired. Sign in again to reconnect.');
      if (socket.connected || socket.active) socket.disconnect();
      return;
    }

    setStatus('connecting');
    if (socket.connected || socket.active) socket.disconnect();
    socket.connect();
  });

  function disconnect() {
    if (disposed) return;

    disposed = true;
    joined = false;
    unsubscribe();
    socket.io.off('reconnect_attempt', onReconnectAttempt);
    socket.io.off('reconnect_failed', onReconnectFailed);

    if (socket.connected) {
      socket.emit('community:leave', { communityId });
    }

    socket.removeAllListeners();
    socket.disconnect();
  }

  socket.connect();

  return {
    sendMessage: (body, clientMessageId) =>
      new Promise((resolve, reject) => {
        if (disposed || !socket.connected || !joined) {
          reject(new Error('Chat connection is not available.'));
          return;
        }

        socket.timeout(ACK_TIMEOUT_MS).emit(
          'community:message:send',
          { communityId, clientMessageId, body },
          (timeoutError: Error | null, ack: SocketAck) => {
            if (timeoutError) {
              reject(new Error('Message sending timed out. Please try again.'));
              return;
            }
            if (!ack?.ok || !ack.data?.message) {
              reject(new Error(ack?.error?.message || 'Message could not be sent.'));
              return;
            }

            const message = mapMessage(ack.data.message);
            if (!message) {
              reject(new Error('Invalid message response from server.'));
              return;
            }
            if (message.communityId !== communityId) {
              reject(new Error('The saved message belongs to another community.'));
              return;
            }

            resolve(message);
          },
        );
      }),
    disconnect,
  };
}
