import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  BotIcon,
  Code2Icon,
  CoinsIcon,
  HistoryIcon,
  MessageSquarePlusIcon,
  SendIcon,
  SparklesIcon,
  Trash2Icon,
} from 'lucide-react';
import {
  deleteAiChat,
  getAiChatById,
  getAiChats,
  getBackendHealth,
  getWalletBalance,
  sendAiQuery,
  type AiChatMessageItem,
  type AiChatSessionSummary,
  type AIMentorMode,
} from '../services/mentorshipApi';

type ChatMessage = AiChatMessageItem;

const MODES: Array<{ value: AIMentorMode; label: string; hint: string }> = [
  { value: 'debug', label: '$ debug', hint: 'Find & fix bugs or error logs' },
  { value: 'explain', label: '$ explain', hint: 'Simple concept breakdown' },
  { value: 'review', label: '$ review', hint: 'Best practices & security check' },
];

const STARTER_PROMPTS = [
  'Why is my React useEffect running twice in dev mode?',
  'How do I fix a CORS error between Vite and Express?',
  'Explain how Mongoose schemas and models work in MongoDB.',
];

function formatRelativeDay(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Recent';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round(
    (startOfToday.getTime() - startOfDate.getTime()) / (1000 * 60 * 60 * 24),
  );
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function AIMentor() {
  const [mode, setMode] = useState<AIMentorMode>('explain');
  const [message, setMessage] = useState('');
  const [codeSnippet, setCodeSnippet] = useState('');
  const [showCodeBox, setShowCodeBox] = useState(false);

  const [activeChatId, setActiveChatId] = useState<string | undefined>(undefined);
  const [chatList, setChatList] = useState<AiChatSessionSummary[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingChat, setLoadingChat] = useState(false);

  const [availableCoins, setAvailableCoins] = useState<number | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  async function refreshChatList() {
    try {
      const res = await getAiChats();
      setChatList(res.chats);
    } catch {
      // ignore list errors
    }
  }

  useEffect(() => {
    getWalletBalance()
      .then((data) => setAvailableCoins(data.wallet.available))
      .catch(() => setAvailableCoins(null));

    getBackendHealth()
      .then((health) => setAiConfigured(Boolean(health.aiConfigured)))
      .catch(() => setAiConfigured(false));

    void refreshChatList();
  }, []);

  async function handleSelectChat(chatId: string) {
    if (sending || loadingChat) return;
    setLoadingChat(true);
    setError('');
    try {
      const res = await getAiChatById(chatId);
      setActiveChatId(res.chat.chatId);
      setMode(res.chat.mode || 'explain');
      setMessages(res.chat.messages || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load chat.');
    } finally {
      setLoadingChat(false);
    }
  }

  function handleNewChat() {
    if (sending) return;
    setActiveChatId(undefined);
    setMessages([]);
    setError('');
  }

  async function handleDeleteChat(chatId: string) {
    try {
      await deleteAiChat(chatId);
      setChatList((prev) => prev.filter((c) => c.chatId !== chatId));
      if (activeChatId === chatId) {
        setActiveChatId(undefined);
        setMessages([]);
      }
    } catch {
      // ignore
    }
  }

  async function submitQuery(promptText: string) {
    const trimmedMessage = promptText.trim();
    if (!trimmedMessage || sending) return;

    const userDisplay = codeSnippet.trim()
      ? `${trimmedMessage}\n\n[Attached code snippet]`
      : trimmedMessage;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: userDisplay,
    };

    const historySnapshot = messages.map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((previous) => [...previous, userMsg]);
    setMessage('');
    setSending(true);
    setError('');

    try {
      const data = await sendAiQuery(trimmedMessage, {
        chatId: activeChatId,
        mode,
        codeSnippet: codeSnippet.trim() || undefined,
        history: historySnapshot,
      });
      setAvailableCoins(data.wallet.available);
      setCodeSnippet('');
      setShowCodeBox(false);
      if (data.chatId) {
        setActiveChatId(data.chatId);
      }

      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'ai',
        text: data.reply,
        provider: data.provider,
        tokensUsed: data.tokensUsed,
      };
      setMessages((previous) => [...previous, aiMsg]);
      void refreshChatList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reach AI Mentor.');
    } finally {
      setSending(false);
    }
  }

  function handleSend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitQuery(message);
  }

  return (
    <div className="space-y-5">
      {/* Page heading */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-bold text-ink">AI Mentor</h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                aiConfigured
                  ? 'bg-green-50 text-green-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              <SparklesIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {aiConfigured ? 'Gemini AI Live' : 'Demo Mode (Add GEMINI_API_KEY)'}
            </span>
          </div>

          <p className="mt-2 text-muted">
            Ask questions about concepts, debugging, and code reviews (5 coins per query).
          </p>
        </div>

        <Link
          to="/mentorship/mentors"
          className="rounded-xl border border-line bg-white px-4 py-2.5 text-sm font-semibold text-ink hover:bg-primary-soft hover:text-primary"
        >
          Book Human Mentor →
        </Link>
      </div>

      {/* Mode selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1 rounded-xl border border-line bg-white p-1 shadow-card">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              title={m.hint}
              onClick={() => setMode(m.value)}
              className={`rounded-lg px-3.5 py-2 font-mono text-xs font-semibold transition-colors ${
                mode === m.value
                  ? 'bg-ink text-white'
                  : 'text-muted hover:bg-canvas hover:text-ink'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleNewChat}
          className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:bg-primary-soft hover:text-primary"
        >
          <MessageSquarePlusIcon className="h-3.5 w-3.5" aria-hidden="true" />
          New Chat
        </button>
      </div>

      {/* History sidebar + Chat panel */}
      <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
        {/* Chat History Sidebar */}
        <aside className="flex flex-col rounded-2xl border border-line bg-white p-4 shadow-card">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink">
              <HistoryIcon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Chat History
            </span>
            <span className="text-[11px] text-muted">{chatList.length}</span>
          </div>

          <div className="mt-3 max-h-[420px] flex-1 space-y-1.5 overflow-y-auto">
            {chatList.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted">
                Your past chats will appear here so you can reopen them anytime.
              </p>
            ) : (
              chatList.map((chat) => {
                const isActive = activeChatId === chat.chatId;
                return (
                  <div
                    key={chat.chatId}
                    className={`group flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                      isActive
                        ? 'border-primary bg-primary-soft/60'
                        : 'border-transparent hover:bg-canvas'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void handleSelectChat(chat.chatId)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-semibold text-ink">
                        {chat.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {formatRelativeDay(chat.updatedAt)} · {chat.messageCount} msgs
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteChat(chat.chatId)}
                      aria-label={`Delete ${chat.title}`}
                      className="shrink-0 rounded p-1 text-muted opacity-0 transition-opacity hover:text-red-600 group-hover:opacity-100"
                    >
                      <Trash2Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Chat panel */}
        <section className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-5">
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-primary-soft p-3">
                <BotIcon className="h-6 w-6 text-primary" aria-hidden="true" />
              </span>

              <div>
                <h2 className="font-semibold text-ink">DevCraft AI Mentor</h2>
                <p className="text-sm text-muted">
                  Powered by Google Gemini · Multi-turn memory enabled
                </p>
              </div>
            </div>

            <Link
              to="/mentorship/wallet"
              className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3.5 py-1.5 text-sm font-semibold text-amber-700 hover:bg-amber-100"
            >
              <CoinsIcon className="h-4 w-4" aria-hidden="true" />
              {availableCoins !== null ? `${availableCoins} coins` : 'Coin Wallet'}
            </Link>
          </div>

          {/* Messages */}
          <div
            role="log"
            aria-label="Chat messages"
            aria-live="polite"
            className="h-96 space-y-4 overflow-y-auto p-5"
          >
            {loadingChat ? (
              <div className="flex h-full items-center justify-center text-sm text-muted">
                Loading conversation...
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <BotIcon
                  className="mb-3 h-10 w-10 text-primary"
                  aria-hidden="true"
                />

                <h3 className="font-semibold text-ink">
                  What are you working on?
                </h3>

                <p className="mt-1 max-w-md text-sm text-muted">
                  Pick a mode above (<code className="font-mono">$debug</code>,{' '}
                  <code className="font-mono">$explain</code>,{' '}
                  <code className="font-mono">$review</code>) or try a starter question:
                </p>

                <div className="mt-4 flex max-w-xl flex-wrap justify-center gap-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={sending}
                      onClick={() => submitQuery(prompt)}
                      className="rounded-xl border border-line bg-canvas px-3 py-2 text-xs font-medium text-ink transition-colors hover:border-primary hover:bg-primary-soft/50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((item) => (
                <div
                  key={item.id}
                  className={`flex ${
                    item.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm ${
                      item.role === 'user'
                        ? 'bg-primary text-white'
                        : 'border border-line bg-canvas text-ink'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-3">
                      <p className="font-semibold">
                        {item.role === 'user' ? 'You' : 'AI Mentor'}
                      </p>
                      {item.role === 'ai' && item.tokensUsed && (
                        <span className="font-mono text-[11px] text-muted">
                          {item.tokensUsed} tokens
                        </span>
                      )}
                    </div>
                    <p>{item.text}</p>
                  </div>
                </div>
              ))
            )}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-line bg-canvas px-4 py-3 text-sm text-muted">
                  Thinking with Gemini AI...
                </div>
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="border-t border-red-200 bg-red-50 px-5 py-3 text-sm text-red-700"
            >
              {error}
              {error.toLowerCase().includes('coin') && (
                <>
                  {' '}
                  <Link to="/mentorship/wallet" className="font-semibold underline">
                    Top up coins
                  </Link>
                </>
              )}
            </div>
          )}

          {/* Message input + optional code snippet */}
          <form onSubmit={handleSend} className="space-y-3 border-t border-line p-4">
            {showCodeBox && (
              <div>
                <label htmlFor="mentor-code" className="text-xs font-medium text-muted">
                  Paste Code or Error Log (optional)
                </label>
                <textarea
                  id="mentor-code"
                  rows={4}
                  value={codeSnippet}
                  onChange={(e) => setCodeSnippet(e.target.value)}
                  placeholder="Paste your React component, Express route, or terminal error here..."
                  className="mt-1 w-full rounded-xl border border-line bg-canvas px-3.5 py-2.5 font-mono text-xs text-ink focus:border-primary focus:outline-none"
                />
              </div>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowCodeBox((prev) => !prev)}
                title="Attach code or error log"
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-3 text-xs font-semibold transition-colors ${
                  showCodeBox || codeSnippet.trim()
                    ? 'border-primary bg-primary-soft text-primary'
                    : 'border-line bg-canvas text-muted hover:text-ink'
                }`}
              >
                <Code2Icon className="h-4 w-4" aria-hidden="true" />
                Code
              </button>

              <label htmlFor="mentor-message" className="sr-only">
                Your message
              </label>
              <input
                id="mentor-message"
                type="text"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder={`Ask AI Mentor (${mode} mode)...`}
                maxLength={4000}
                disabled={sending}
                className="min-w-0 flex-1 rounded-xl border border-line px-4 py-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
              />

              <button
                type="submit"
                disabled={!message.trim() || sending}
                aria-label="Send message"
                className="rounded-xl bg-primary px-4 py-3 text-white transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <SendIcon className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
