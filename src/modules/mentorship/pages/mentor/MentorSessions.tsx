import { useEffect, useState } from 'react';
import {
  CalendarIcon,
  ClockIcon,
  PencilIcon,
  PlusIcon,
  UsersIcon,
  XCircleIcon,
  XIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  bookMentor,
  cancelSession,
  getSessions,
  type Session,
  type SessionStatus,
} from '../../services/mentorshipApi';
import { useMentorProfile } from './useMentorProfile';

function formatMonthDay(dateStr: string) {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) {
    return { month: 'SES', day: '--', weekday: '' };
  }
  return {
    month: parsed.toLocaleDateString(undefined, { month: 'short' }).toUpperCase(),
    day: String(parsed.getDate()).padStart(2, '0'),
    weekday: parsed.toLocaleDateString(undefined, { weekday: 'short' }),
  };
}

export function MentorSessions() {
  const { mentor, loading: loadingMentor } = useMentorProfile();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [filter, setFilter] = useState<SessionStatus>('Upcoming');
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState('60');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('18:00');
  const [price, setPrice] = useState('2500');
  const [maxStudents, setMaxStudents] = useState('10');
  const [submitting, setSubmitting] = useState(false);

  async function loadSessions() {
    setLoading(true);
    try {
      const res = await getSessions('All');
      setSessions(res.sessions);
    } catch {
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSessions();
  }, []);

  const mentorSessions = mentor
    ? sessions.filter((s) => s.mentorId === mentor.id)
    : [];

  const upcomingCount = mentorSessions.filter((s) => s.status === 'Upcoming').length;
  const completedCount = mentorSessions.filter((s) => s.status === 'Completed').length;
  const cancelledCount = mentorSessions.filter((s) => s.status === 'Cancelled').length;

  const visible = mentorSessions.filter((s) => s.status === filter);

  async function handleCreateSession(e: React.FormEvent) {
    e.preventDefault();
    if (!mentor) return;
    setSubmitting(true);
    try {
      await bookMentor({
        mentorId: mentor.id,
        date,
        time,
        topic: title.trim(),
      });
      toast.success('Session created.');
      setModalOpen(false);
      setTitle('');
      setDescription('');
      await loadSessions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create session.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel(sessionId: string) {
    try {
      await cancelSession(sessionId);
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, status: 'Cancelled' } : s)),
      );
      toast.success('Session cancelled.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel session.');
    }
  }

  if (loadingMentor || loading) {
    return (
      <div className="rounded-2xl border border-line bg-white p-8 text-sm text-muted shadow-card">
        Loading sessions...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ink">My Sessions</h1>
          <p className="mt-1 text-sm text-muted">
            View, edit, or cancel your mentoring sessions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-hover"
        >
          <PlusIcon className="h-4 w-4" aria-hidden="true" />
          Create Session
        </button>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { status: 'Upcoming' as const, count: upcomingCount },
            { status: 'Completed' as const, count: completedCount },
            { status: 'Cancelled' as const, count: cancelledCount },
          ]
        ).map((tab) => (
          <button
            key={tab.status}
            type="button"
            onClick={() => setFilter(tab.status)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              filter === tab.status
                ? 'bg-primary text-white'
                : 'border border-line bg-white text-muted hover:text-ink'
            }`}
          >
            {tab.status} ({tab.count})
          </button>
        ))}
      </div>

      {/* Session rows */}
      {visible.length === 0 ? (
        <div className="rounded-2xl border border-line bg-white p-10 text-center text-sm text-muted shadow-card">
          No {filter.toLowerCase()} sessions yet.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((session) => {
            const { month, day, weekday } = formatMonthDay(session.date);
            return (
              <div
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-white p-4 shadow-card"
              >
                <div className="flex items-center gap-4">
                  <div className="flex w-14 flex-col items-center rounded-xl border border-line bg-canvas px-2 py-2 text-center">
                    <span className="text-[10px] font-bold text-primary">{month}</span>
                    <span className="text-lg font-bold leading-tight text-ink">{day}</span>
                    <span className="text-[10px] text-muted">{weekday}</span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-ink">{session.topic}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <ClockIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        {session.time} ({session.duration} min)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <UsersIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        LKR {session.fee.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      session.status === 'Upcoming'
                        ? 'bg-green-50 text-green-700'
                        : session.status === 'Completed'
                          ? 'bg-primary-soft text-primary'
                          : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {session.status === 'Upcoming' ? 'Confirmed' : session.status}
                  </span>

                  {session.status === 'Upcoming' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setTitle(session.topic);
                          setDate(session.date);
                          setTime(session.time);
                          setModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-canvas"
                      >
                        <PencilIcon className="h-3 w-3" aria-hidden="true" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCancel(session.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        <XCircleIcon className="h-3 w-3" aria-hidden="true" />
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Session Modal (Screen 3) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-line bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-xl font-bold text-ink">Create Session</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-muted hover:bg-canvas hover:text-ink"
              >
                <XIcon className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateSession} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="session-title" className="block text-xs font-semibold text-ink">
                    Session Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="session-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="React: State & useEffect Deep Dive"
                    className="mt-1.5 w-full rounded-xl border border-line px-3 py-2.5 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="session-duration" className="block text-xs font-semibold text-ink">
                    Duration <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="session-duration"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-ink focus:border-primary focus:outline-none"
                  >
                    <option value="30">30 min</option>
                    <option value="45">45 min</option>
                    <option value="60">1 hour</option>
                    <option value="90">1.5 hours</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="session-desc" className="block text-xs font-semibold text-ink">
                    Description
                  </label>
                  <textarea
                    id="session-desc"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="A focused session to understand state management..."
                    className="mt-1.5 w-full rounded-xl border border-line px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="session-date" className="block text-xs font-semibold text-ink">
                        Date <span className="text-red-500">*</span>
                      </label>
                      <div className="relative mt-1.5">
                        <CalendarIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                        <input
                          id="session-date"
                          type="date"
                          required
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                          className="w-full rounded-xl border border-line py-2 pl-8 pr-2 text-xs text-ink focus:border-primary focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="session-time" className="block text-xs font-semibold text-ink">
                        Time <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="session-time"
                        type="time"
                        required
                        value={time}
                        onChange={(e) => setTime(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-line px-2.5 py-2 text-xs text-ink focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="session-price" className="block text-xs font-semibold text-ink">
                        Price (LKR) <span className="text-red-500">*</span>
                      </label>
                      <input
                        id="session-price"
                        type="number"
                        min={0}
                        required
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-line px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="session-max" className="block text-xs font-semibold text-ink">
                        Max Students
                      </label>
                      <input
                        id="session-max"
                        type="number"
                        min={1}
                        value={maxStudents}
                        onChange={(e) => setMaxStudents(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-line px-3 py-2 text-xs text-ink focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-canvas"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
                >
                  {submitting ? 'Creating...' : 'Create Session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
