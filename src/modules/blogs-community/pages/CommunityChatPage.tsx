import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MessageCircleIcon, SendIcon, UsersIcon } from 'lucide-react';
import { CommunitySectionNav } from '../components/CommunitySectionNav';
import type { Community, CommunityMessage } from '../data/communities';
import { listCommunityMessages, listMyCommunities } from '../services/communityApi';
import { connectCommunitySocket, type CommunitySocketStatus } from '../services/communitySocket';

function mergeMessages(...groups: CommunityMessage[][]): CommunityMessage[] {
  const byId = new Map<string, CommunityMessage>();
  for (const message of groups.flat()) byId.set(message.id, message);
  return [...byId.values()].sort((left, right) => {
    const timeDifference = new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime();
    return timeDifference || left.id.localeCompare(right.id);
  });
}

export function CommunityChatPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [communities, setCommunities] = useState<Community[]>([]);
  const [messages, setMessages] = useState<CommunityMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [membershipLoading, setMembershipLoading] = useState(true);
  const [membershipError, setMembershipError] = useState<Error | null>(null);
  const [membershipRetry, setMembershipRetry] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<Error | null>(null);
  const [historyErrorCommunityId, setHistoryErrorCommunityId] = useState<string | null>(null);
  const [historyRetry, setHistoryRetry] = useState(0);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [olderLoading, setOlderLoading] = useState(false);
  const [olderError, setOlderError] = useState<Error | null>(null);
  const [loadedCommunityId, setLoadedCommunityId] = useState<string | null>(null);
  const [sendError, setSendError] = useState<Error | null>(null);
  const [sending, setSending] = useState(false);
  const [socketStatus, setSocketStatus] = useState<CommunitySocketStatus>('idle');
  const [socketError, setSocketError] = useState<string | null>(null);
  const [socketRetry, setSocketRetry] = useState(0);
  const selectedId = searchParams.get('community') || '';
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const socketRef = useRef<ReturnType<typeof connectCommunitySocket>>(null);
  const activeSocketRef = useRef<symbol | null>(null);
  const sendAttemptRef = useRef<{ body: string; clientMessageId: string } | null>(null);
  const sendAttemptCommunityRef = useRef(selectedId);
  const sendingRef = useRef(false);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollRestoreRef = useRef<{ communityId: string; top: number; height: number } | null>(null);
  const olderRequestRef = useRef<symbol | null>(null);
  const selected = communities.find((community) => community.id === selectedId);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setMembershipLoading(true);
    setMembershipError(null);
    void listMyCommunities(controller.signal)
      .then((joined) => {
        if (active) setCommunities(joined);
      })
      .catch((reason: unknown) => {
        if (!active || (reason instanceof Error && reason.name === 'AbortError')) return;
        setMembershipError(reason instanceof Error ? reason : new Error('Could not load your communities.'));
      })
      .finally(() => {
        if (active) setMembershipLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [membershipRetry]);

  useEffect(() => {
    if (membershipLoading || membershipError) return;
    if (communities.length > 0 && !communities.some((community) => community.id === selectedId)) {
      setSearchParams({ community: communities[0].id }, { replace: true });
      return;
    }
    if (communities.length === 0) {
      setMessages([]);
      setLoadedCommunityId(null);
      setHistoryLoading(false);
      setHistoryError(null);
      setHistoryErrorCommunityId(null);
    }
  }, [communities, membershipError, membershipLoading, selectedId, setSearchParams]);

  useEffect(() => {
    const community = communities.find((item) => item.id === selectedId);
    if (membershipLoading || membershipError || !community) {
      if (sendAttemptCommunityRef.current !== selectedId) {
        sendAttemptCommunityRef.current = selectedId;
        sendAttemptRef.current = null;
      }
      setSocketStatus('idle');
      setSocketError(null);
      return;
    }

    if (sendAttemptCommunityRef.current !== community.id) {
      sendAttemptCommunityRef.current = community.id;
      sendAttemptRef.current = null;
    }
    const subscription = Symbol('community-socket-subscription');
    activeSocketRef.current = subscription;
    setSocketStatus('connecting');
    setSocketError(null);

    const connection = connectCommunitySocket(community.id, {
      onMessage: (message) => {
        if (
          activeSocketRef.current !== subscription ||
          selectedIdRef.current !== community.id ||
          message.communityId !== community.id
        ) return;
        setMessages((current) => mergeMessages(current, [message]));
        setLoadedCommunityId(community.id);
      },
      onStatusChange: (status) => {
        if (activeSocketRef.current === subscription) {
          setSocketStatus(status);
          if (status === 'connected') setSocketError(null);
        }
      },
      onConnectionError: (message) => {
        if (activeSocketRef.current === subscription) setSocketError(message);
      },
    });
    socketRef.current = connection;

    return () => {
      if (activeSocketRef.current === subscription) activeSocketRef.current = null;
      if (socketRef.current === connection) socketRef.current = null;
      connection?.disconnect();
    };
  }, [communities, membershipError, membershipLoading, selectedId, socketRetry]);

  useEffect(() => {
    if (membershipLoading || membershipError) return;
    const community = communities.find((item) => item.id === selectedId);
    if (!community) {
      setMessages([]);
      setLoadedCommunityId(null);
      setHistoryLoading(false);
      setHistoryError(null);
      setHistoryErrorCommunityId(null);
      setSendError(null);
      return;
    }

    const controller = new AbortController();
    let active = true;
    setMessages([]);
    setLoadedCommunityId(null);
    setHistoryLoading(true);
    setHistoryError(null);
    setHistoryErrorCommunityId(null);
    setHistoryHasMore(false);
    setHistoryCursor(null);
    setOlderLoading(false);
    setOlderError(null);
    pendingScrollRestoreRef.current = null;
    olderRequestRef.current = null;
    setSendError(null);
    void listCommunityMessages(community.id, {}, controller.signal)
      .then((result) => {
        if (!active) return;
        setMessages((current) => mergeMessages(result.messages, current));
        setHistoryHasMore(result.pagination.hasMore);
        setHistoryCursor(result.pagination.nextCursor);
        setLoadedCommunityId(community.id);
      })
      .catch((reason: unknown) => {
        if (!active || (reason instanceof Error && reason.name === 'AbortError')) return;
        setHistoryError(reason instanceof Error ? reason : new Error('Could not load messages.'));
        setHistoryErrorCommunityId(community.id);
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [communities, historyRetry, membershipError, membershipLoading, selectedId]);

  useLayoutEffect(() => {
    const pending = pendingScrollRestoreRef.current;
    const container = messagesContainerRef.current;
    if (!pending || !container || pending.communityId !== selectedId || loadedCommunityId !== selectedId) return;
    container.scrollTop = pending.top + (container.scrollHeight - pending.height);
    pendingScrollRestoreRef.current = null;
  }, [loadedCommunityId, messages, selectedId]);

  const loadOlderMessages = async () => {
    const communityId = selected?.id;
    const cursor = historyCursor;
    if (!communityId || loadedCommunityId !== communityId || !cursor || !historyHasMore || olderLoading) return;
    const requestToken = Symbol('older-message-page');
    if (olderRequestRef.current) return;
    olderRequestRef.current = requestToken;
    const container = messagesContainerRef.current;
    const previousScroll = container ? { top: container.scrollTop, height: container.scrollHeight } : null;
    setOlderLoading(true);
    setOlderError(null);
    try {
      const result = await listCommunityMessages(communityId, { before: cursor });
      if (olderRequestRef.current !== requestToken || selectedIdRef.current !== communityId) return;
      if (previousScroll) {
        pendingScrollRestoreRef.current = {
          communityId,
          top: previousScroll.top,
          height: previousScroll.height,
        };
      }
      setMessages((current) => mergeMessages(result.messages, current));
      setHistoryHasMore(result.pagination.hasMore);
      setHistoryCursor(result.pagination.nextCursor);
    } catch (reason) {
      if (olderRequestRef.current !== requestToken || selectedIdRef.current !== communityId) return;
      setOlderError(reason instanceof Error ? reason : new Error('Could not load older messages.'));
    } finally {
      if (olderRequestRef.current === requestToken) {
        olderRequestRef.current = null;
        setOlderLoading(false);
      }
    }
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim() || !selected || sendingRef.current) return;
    const communityId = selected.id;
    const body = draft.trim();
    const connection = socketRef.current;
    if (!connection || socketStatus !== 'connected') {
      setSendError(new Error('Join the Community chat before sending a message.'));
      return;
    }

    const previousAttempt = sendAttemptRef.current;
    const attempt = previousAttempt?.body === body
      ? previousAttempt
      : { body, clientMessageId: crypto.randomUUID() };
    sendAttemptRef.current = attempt;
    sendingRef.current = true;
    setSending(true);
    setSendError(null);
    try {
      const created = await connection.sendMessage(body, attempt.clientMessageId);
      if (selectedIdRef.current === communityId) {
        setMessages((items) => mergeMessages(items, [created]));
        setLoadedCommunityId(communityId);
      }
      if (sendAttemptRef.current === attempt) sendAttemptRef.current = null;
      if (draftRef.current.trim() === body) {
        draftRef.current = '';
        setDraft('');
      }
    } catch (reason) {
      if (selectedIdRef.current === communityId) {
        setSendError(reason instanceof Error ? reason : new Error('Message could not be sent.'));
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const visibleMessages = loadedCommunityId === selectedId ? messages : [];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-7 pb-12">
      <CommunitySectionNav active="Community Chat" />
      <header>
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-brand">Keep the conversation going</p>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">Community Chat</h1>
        <p className="mt-2 text-sm leading-6 text-muted">Share a question or update with a community you’ve joined.</p>
      </header>
      {selected && (
        <div
          role={socketStatus === 'connection-failed' || socketStatus === 'join-failed' ? 'alert' : 'status'}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm"
        >
          <div>
            <span className="font-semibold text-ink-800">
              {socketStatus === 'connecting' && 'Connecting to chat…'}
              {socketStatus === 'joining' && 'Joining this Community…'}
              {socketStatus === 'connected' && 'Connected to Community chat'}
              {socketStatus === 'reconnecting' && 'Reconnecting to chat…'}
              {socketStatus === 'connection-failed' && 'Chat connection failed'}
              {socketStatus === 'join-failed' && 'Could not join this Community chat'}
              {socketStatus === 'idle' && 'Chat is not connected'}
            </span>
            {socketError && <p className="mt-1 text-xs text-danger">{socketError}</p>}
          </div>
          {(socketStatus === 'connection-failed' || socketStatus === 'join-failed') && (
            <button
              type="button"
              onClick={() => setSocketRetry((value) => value + 1)}
              className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink-700 hover:border-brand hover:text-brand"
            >
              Retry connection
            </button>
          )}
        </div>
      )}
      {membershipLoading ? (
        <div role="status" className="rounded-2xl border border-line bg-white px-6 py-14 text-center text-sm text-muted">Loading your communities…</div>
      ) : membershipError ? (
        <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center">
          <h2 className="font-bold text-ink-900">Your communities could not be loaded</h2>
          <p role="alert" className="mt-2 text-sm text-muted">{membershipError.message}</p>
          <button type="button" onClick={() => setMembershipRetry((value) => value + 1)} className="mt-4 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white">Try again</button>
        </div>
      ) : communities.length ? (
        <section className="grid min-h-[480px] overflow-hidden rounded-2xl border border-line bg-white shadow-sm md:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="border-b border-line bg-ink-50 p-4 md:border-b-0 md:border-r">
            <p className="mb-3 px-2 text-xs font-bold uppercase tracking-wider text-muted">Your communities</p>
            <div className="flex gap-2 overflow-x-auto md:flex-col">
              {communities.map((community) => (
                <button key={community.id} type="button" onClick={() => setSearchParams({ community: community.id })} aria-pressed={selected?.id === community.id} className={`flex min-w-max items-center gap-3 rounded-xl px-3 py-3 text-left transition md:w-full ${selected?.id === community.id ? 'bg-white text-brand shadow-sm' : 'text-ink-700 hover:bg-white/70'}`}>
                  <span className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${community.accent} text-xs font-bold text-white`}>{community.initials}</span>
                  <span className="text-sm font-semibold">{community.name}</span>
                </button>
              ))}
            </div>
          </aside>
          <div className="flex min-h-[460px] min-w-0 flex-col">
            <div className="flex items-center gap-3 border-b border-line px-5 py-4">
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${selected?.accent ?? 'from-brand to-indigo-600'} text-xs font-bold text-white`}>{selected?.initials}</span>
              <div><h2 className="font-bold text-ink-900">{selected?.name}</h2><p className="flex items-center gap-1 text-xs text-muted"><UsersIcon className="h-3 w-3" /> {selected?.members.toLocaleString()} members</p></div>
            </div>
            <div ref={messagesContainerRef} className="flex-1 space-y-4 overflow-y-auto p-5">
              {sendError && <p role="alert" className="text-sm text-danger">{sendError.message}</p>}
              {loadedCommunityId === selectedId && historyHasMore && !historyLoading && !historyError && (
                <div className="flex min-h-9 justify-center">
                  <button type="button" disabled={olderLoading} onClick={() => void loadOlderMessages()} className="rounded-lg border border-line bg-white px-4 py-2 text-xs font-semibold text-ink-700 hover:border-brand hover:text-brand disabled:opacity-60">
                    {olderLoading ? 'Loading older messages…' : 'Load older messages'}
                  </button>
                </div>
              )}
              {loadedCommunityId === selectedId && historyHasMore && olderError && (
                <div role="alert" className="flex min-h-9 items-center justify-center gap-3 text-center text-xs text-danger">
                  <span>{olderError.message}</span>
                  <button type="button" disabled={olderLoading} onClick={() => void loadOlderMessages()} className="font-semibold underline disabled:opacity-60">
                    {olderLoading ? 'Retrying…' : 'Retry'}
                  </button>
                </div>
              )}
              {historyLoading ? (
                <div role="status" className="flex min-h-52 items-center justify-center text-sm text-muted">Loading messages…</div>
              ) : historyError && historyErrorCommunityId === selectedId ? (
                <div className="flex min-h-52 flex-col items-center justify-center text-center">
                  <p role="alert" className="text-sm text-danger">{historyError.message}</p>
                  <button type="button" onClick={() => setHistoryRetry((value) => value + 1)} className="mt-4 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white">Retry messages</button>
                </div>
              ) : visibleMessages.length ? visibleMessages.map((message) => (
                <article key={message.id} className="flex gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">{message.authorName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span>
                  <div className="min-w-0"><div className="flex flex-wrap items-baseline gap-2"><span className="text-sm font-semibold text-ink-800">{message.authorName}</span><time className="text-xs text-muted" dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString()}</time></div><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-ink-600">{message.body}</p></div>
                </article>
              )) : (
                <div className="flex h-full min-h-52 flex-col items-center justify-center text-center"><MessageCircleIcon className="h-9 w-9 text-ink-300" /><h3 className="mt-3 font-bold text-ink-900">Start the conversation</h3><p className="mt-1 text-sm text-muted">Ask a question or share what you’re working on.</p></div>
              )}
            </div>
            <form onSubmit={(event) => void send(event)} className="flex gap-2 border-t border-line p-4">
              <input value={draft} onChange={(event) => {
                const value = event.target.value;
                if (sendAttemptRef.current && sendAttemptRef.current.body !== value.trim()) {
                  sendAttemptRef.current = null;
                }
                draftRef.current = value;
                setDraft(value);
              }} maxLength={500} placeholder={`Message ${selected?.name ?? 'community'}...`} aria-label="Write a message" className="h-11 min-w-0 flex-1 rounded-xl border border-line px-4 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" />
              <button disabled={!draft.trim() || sending || !selected || socketStatus !== 'connected'} aria-label="Send message" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-white hover:bg-brand-hover disabled:opacity-50">{sending ? <span className="text-xs">…</span> : <SendIcon className="h-4 w-4" />}</button>
            </form>
          </div>
        </section>
      ) : (
        <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center"><UsersIcon className="mx-auto h-9 w-9 text-ink-300" /><h2 className="mt-3 font-bold text-ink-900">Join a community to take part</h2><p className="mt-1 text-sm text-muted">Your group conversations will show up here.</p><Link to="/community" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand">Explore communities</Link></div>
      )}
    </div>
  );
}

export default CommunityChatPage;
