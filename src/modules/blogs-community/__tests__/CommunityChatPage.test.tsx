// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Community, CommunityMessage } from '../data/communities';
import {
  listCommunityMessages,
  listMyCommunities,
} from '../services/communityApi';
import {
  connectCommunitySocket,
  type CommunitySocketStatus,
} from '../services/communitySocket';
import CommunityChatPage from '../pages/CommunityChatPage';

vi.mock('../services/communityApi', () => ({
  listCommunityMessages: vi.fn(),
  listMyCommunities: vi.fn(),
}));

vi.mock('../services/communitySocket', () => ({
  connectCommunitySocket: vi.fn(),
}));

type SocketHandlers = Parameters<typeof connectCommunitySocket>[1];
type SocketConnection = NonNullable<ReturnType<typeof connectCommunitySocket>>;
type MessagePage = Awaited<ReturnType<typeof listCommunityMessages>>;

const alpha: Community = {
  id: '665000000000000000000001',
  slug: 'alpha-group',
  name: 'Alpha Group',
  description: 'First community.',
  topic: 'Web Development',
  members: 10,
  ownerName: 'Owner A',
  initials: 'AG',
  accent: 'from-cyan-500 to-blue-600',
};

const beta: Community = {
  ...alpha,
  id: '665000000000000000000002',
  slug: 'beta-group',
  name: 'Beta Group',
  ownerName: 'Owner B',
};

function makeMessage(id: string, communityId: string, body: string): CommunityMessage {
  return {
    id,
    communityId,
    authorId: 'verified-central-auth-subject',
    authorName: 'Community Member',
    body,
    createdAt: '2025-01-01T00:00:00.000Z',
  };
}

function page(messages: CommunityMessage[] = [], hasMore = false, nextCursor: string | null = null): MessagePage {
  return {
    messages: messages.map((message) => ({ ...message, _id: message.id })),
    pagination: { hasMore, nextCursor, limit: 50 },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

const listMessagesMock = vi.mocked(listCommunityMessages);
const listMyMock = vi.mocked(listMyCommunities);
const connectSocketMock = vi.mocked(connectCommunitySocket);
let subscriptions: Array<{
  communityId: string;
  handlers: SocketHandlers;
  connection: SocketConnection;
}>;

function renderChat() {
  return render(
    <MemoryRouter initialEntries={[`/community/chat?community=${alpha.id}`]}>
      <CommunityChatPage />
    </MemoryRouter>,
  );
}

function setSocketStatus(subscription: number, status: CommunitySocketStatus) {
  act(() => subscriptions[subscription]?.handlers.onStatusChange?.(status));
}

function deliver(subscription: number, message: CommunityMessage) {
  act(() => subscriptions[subscription]?.handlers.onMessage(message));
}

async function waitForSubscription(index = 0) {
  await waitFor(() => expect(subscriptions[index]).toBeDefined());
  return subscriptions[index]!;
}

beforeEach(() => {
  subscriptions = [];
  listMyMock.mockReset();
  listMessagesMock.mockReset();
  connectSocketMock.mockReset();
  listMyMock.mockResolvedValue([alpha, beta]);
  listMessagesMock.mockResolvedValue(page());
  connectSocketMock.mockImplementation((communityId, handlers) => {
    const connection: SocketConnection = {
      sendMessage: vi.fn<(body: string, clientMessageId: string) => Promise<CommunityMessage>>(),
      disconnect: vi.fn(),
    };
    subscriptions.push({ communityId, handlers, connection });
    handlers.onStatusChange?.('joining');
    return connection;
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('CommunityChatPage Socket.IO integration', () => {
  it('connects to the selected Community and displays join and connected states', async () => {
    renderChat();
    const subscription = await waitForSubscription();

    expect(connectSocketMock).toHaveBeenCalledWith(alpha.id, expect.any(Object));
    expect(await screen.findByText('Joining this Community…')).toBeTruthy();
    setSocketStatus(0, 'connected');
    expect(await screen.findByText('Connected to Community chat')).toBeTruthy();
    expect(subscription.communityId).toBe(alpha.id);
  });

  it('keeps live messages received during history loading and deduplicates by persistent ID', async () => {
    const historyRequest = deferred<MessagePage>();
    listMessagesMock.mockReturnValueOnce(historyRequest.promise);
    renderChat();
    await waitForSubscription();
    const live = makeMessage('persistent-live-id', alpha.id, 'live during history');
    deliver(0, live);
    deliver(0, live);
    deliver(0, makeMessage('other-community-id', beta.id, 'belongs to beta'));

    await act(async () => {
      historyRequest.resolve(page([
        makeMessage('history-id', alpha.id, 'history message'),
        live,
      ]));
      await historyRequest.promise;
    });

    expect(await screen.findByText('history message')).toBeTruthy();
    expect(screen.getAllByText('live during history')).toHaveLength(1);
    expect(screen.queryByText('belongs to beta')).toBeNull();
  });

  it('adds a message only after the Socket.IO send acknowledgement succeeds', async () => {
    const sendResult = deferred<CommunityMessage>();
    renderChat();
    const subscription = await waitForSubscription();
    subscription.connection.sendMessage = vi.fn(() => sendResult.promise);
    setSocketStatus(0, 'connected');

    const input = await screen.findByRole('textbox', { name: 'Write a message' });
    fireEvent.change(input, { target: { value: 'acknowledged message' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => expect(subscription.connection.sendMessage).toHaveBeenCalledOnce());
    const [body, clientMessageId] = vi.mocked(subscription.connection.sendMessage).mock.calls[0]!;
    expect(body).toBe('acknowledged message');
    expect(clientMessageId).toMatch(/^[A-Za-z0-9_-]{1,128}$/);
    expect(screen.queryByText('acknowledged message')).toBeNull();

    await act(async () => {
      sendResult.resolve(makeMessage('saved-message-id', alpha.id, body));
      await sendResult.promise;
    });
    expect(await screen.findByText('acknowledged message')).toBeTruthy();
    expect(input).toHaveProperty('value', '');
  });

  it('keeps the same clientMessageId when retrying the same failed send', async () => {
    renderChat();
    const subscription = await waitForSubscription();
    vi.mocked(subscription.connection.sendMessage)
      .mockRejectedValueOnce(new Error('Temporary send failure'))
      .mockResolvedValueOnce(makeMessage('retry-saved-id', alpha.id, 'retry me'));
    setSocketStatus(0, 'connected');

    const input = await screen.findByRole('textbox', { name: 'Write a message' });
    fireEvent.change(input, { target: { value: 'retry me' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    const sendFailure = await screen.findByRole('alert');
    expect(sendFailure.textContent).toContain('Temporary send failure');
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    await screen.findByText('retry me');
    const calls = vi.mocked(subscription.connection.sendMessage).mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0]?.[1]).toBe(calls[1]?.[1]);
  });

  it('disconnects the previous Community and ignores its stale messages after switching', async () => {
    renderChat();
    const previous = await waitForSubscription();
    setSocketStatus(0, 'reconnecting');
    fireEvent.click(await screen.findByRole('button', { name: /Beta Group/ }));

    const next = await waitForSubscription(1);
    await waitFor(() => expect(previous.connection.disconnect).toHaveBeenCalledOnce());
    expect(next.communityId).toBe(beta.id);
    setSocketStatus(0, 'connected');
    expect(screen.getByText('Joining this Community…')).toBeTruthy();
    setSocketStatus(1, 'connected');
    deliver(0, makeMessage('stale-id', alpha.id, 'stale alpha message'));
    deliver(1, makeMessage('beta-live-id', beta.id, 'beta live message'));

    expect(await screen.findByText('beta live message')).toBeTruthy();
    expect(screen.queryByText('stale alpha message')).toBeNull();
  });

  it('preserves older-message pagination and live messages while an older page is loading', async () => {
    const olderPage = deferred<MessagePage>();
    listMessagesMock
      .mockResolvedValueOnce(page([makeMessage('newer-id', alpha.id, 'newer history')], true, 'cursor-next'))
      .mockReturnValueOnce(olderPage.promise);
    renderChat();
    await waitForSubscription();
    setSocketStatus(0, 'connected');
    fireEvent.click(await screen.findByRole('button', { name: 'Load older messages' }));
    await waitFor(() => expect(listMessagesMock).toHaveBeenCalledTimes(2));
    deliver(0, makeMessage('during-older-id', alpha.id, 'live during older page'));

    await act(async () => {
      olderPage.resolve(page([makeMessage('older-id', alpha.id, 'older history')]));
      await olderPage.promise;
    });

    expect(listMessagesMock).toHaveBeenNthCalledWith(2, alpha.id, { before: 'cursor-next' });
    expect(await screen.findByText('older history')).toBeTruthy();
    expect(screen.getByText('newer history')).toBeTruthy();
    expect(screen.getByText('live during older page')).toBeTruthy();
  });

  it('does not duplicate a persisted message broadcast again after reconnection', async () => {
    renderChat();
    await waitForSubscription();
    setSocketStatus(0, 'connected');
    const message = makeMessage('same-persisted-id', alpha.id, 'delivered once');
    deliver(0, message);
    setSocketStatus(0, 'reconnecting');
    setSocketStatus(0, 'joining');
    setSocketStatus(0, 'connected');
    deliver(0, message);

    expect(await screen.findAllByText('delivered once')).toHaveLength(1);
  });

  it('shows join failures and permits an explicit connection retry', async () => {
    renderChat();
    await waitForSubscription();
    act(() => {
      subscriptions[0]?.handlers.onStatusChange?.('join-failed');
      subscriptions[0]?.handlers.onConnectionError?.('Membership was revoked.');
    });

    expect(await screen.findByText('Could not join this Community chat')).toBeTruthy();
    expect(screen.getByText('Membership was revoked.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry connection' }));
    await waitForSubscription(1);
    expect(subscriptions[0]?.connection.disconnect).toHaveBeenCalledOnce();
  });

  it('shows connection failure and reconnecting states without exposing credentials', async () => {
    renderChat();
    const subscription = await waitForSubscription();
    act(() => {
      subscription.handlers.onStatusChange?.('connection-failed');
      subscription.handlers.onConnectionError?.('Central Auth token was rejected.');
    });

    expect(await screen.findByText('Chat connection failed')).toBeTruthy();
    expect(screen.getByText('Central Auth token was rejected.')).toBeTruthy();
    expect(screen.queryByText('central-auth-access-token')).toBeNull();

    setSocketStatus(0, 'reconnecting');
    expect(screen.getByText('Reconnecting to chat…')).toBeTruthy();
  });

  it('disconnects the active socket when the chat page unmounts', async () => {
    const pageView = renderChat();
    const subscription = await waitForSubscription();

    pageView.unmount();

    expect(subscription.connection.disconnect).toHaveBeenCalledOnce();
  });
});
