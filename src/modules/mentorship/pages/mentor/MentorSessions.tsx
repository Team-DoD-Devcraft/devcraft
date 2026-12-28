import { useEffect, useState } from 'react';
import {
  CheckCircle2Icon,
  ClockIcon,
  ExternalLinkIcon,
  LinkIcon,
  MailIcon,
  UserIcon,
  UsersIcon,
  VideoIcon,
  XCircleIcon,
  XIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  cancelSession,
  completeSession,
  getSessions,
  updateSessionMeetingLink,
  type Session,
  type SessionStatus,
} from '../../services/mentorshipApi';
import { useMentorProfile } from './useMentorProfile';

const START_TIME_OPTIONS: string[] = Array.from({ length: 72 }, (_, idx) => {
  const totalMinutes = 6 * 60 + idx * 15;
  const hour24 = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
});

function parseTimeToMinutes(raw: string): number | null {
  const trimmed = raw.trim();
  const amPmMatch = trimmed.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (amPmMatch) {
    let hour = Number(amPmMatch[1]);
    const minute = Number(amPmMatch[2]);
    const period = amPmMatch[3].toUpperCase();
    if (period === 'PM' && hour !== 12) hour += 12;
    if (period === 'AM' && hour === 12) hour = 0;
    return hour * 60 + minute;
  }
  const h24Match = trimmed.match(/^(\d{1,2}):(\d{2})$/);
  if (h24Match) {
    return Number(h24Match[1]) * 60 + Number(h24Match[2]);
  }
  return null;
}

function formatMinutes12h(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const hour24 = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${String(minute).padStart(2, '0')} ${period}`;
}

function getStartTimeOptionsForSession(sessionTime: string, durationMin: number): string[] {
  const sepMatch = sessionTime.match(/[,·|]/);
  const timePart =
    sepMatch && sepMatch.index !== undefined
      ? sessionTime.slice(sepMatch.index + 1).trim()
      : sessionTime.trim();

  const rangeParts = timePart.split('-').map((p) => p.trim());
  if (rangeParts.length === 2) {
    const startMin = parseTimeToMinutes(rangeParts[0]);
    const endMin = parseTimeToMinutes(rangeParts[1]);
    if (startMin !== null && endMin !== null && endMin > startMin) {
      const safeDuration = durationMin > 0 ? durationMin : 30;
      const latestStartMin = Math.max(startMin, endMin - safeDuration);
      const options: string[] = [];
      for (let m = startMin; m <= latestStartMin; m += 15) {
        options.push(formatMinutes12h(m));
      }
      return options;
    }
  }

  const singleMin = parseTimeToMinutes(timePart);
  if (singleMin !== null) {
    return [formatMinutes12h(singleMin)];
  }

  return START_TIME_OPTIONS;
}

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

function getInitials(name?: string) {
  if (!name) return 'ST';
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function MentorSessions() {
  const { mentor, loading: loadingMentor } = useMentorProfile();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [filter, setFilter] = useState<SessionStatus>('Upcoming');
  const [loading, setLoading] = useState(true);

  const [studentSession, setStudentSession] = useState<Session | null>(null);
  const [linkSession, setLinkSession] = useState<Session | null>(null);
  const [meetingLinkInput, setMeetingLinkInput] = useState('');
  const [exactStartTimeInput, setExactStartTimeInput] = useState('');
  const [savingLink, setSavingLink] = useState(false);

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

  async function handleSaveMeetingLink(e: React.FormEvent) {
    e.preventDefault();
    if (!linkSession || !meetingLinkInput.trim() || !exactStartTimeInput.trim()) return;
    setSavingLink(true);
    try {
      const res = await updateSessionMeetingLink(
        linkSession.id,
        meetingLinkInput.trim(),
        exactStartTimeInput.trim(),
      );
      setSessions((prev) =>
        prev.map((s) =>
          s.id === linkSession.id
            ? {
                ...s,
                meetingLink: res.session.meetingLink,
                exactStartTime: res.session.exactStartTime,
              }
            : s,
        ),
      );
      toast.success('Meeting link and start time saved.');
      setLinkSession(null);
      setMeetingLinkInput('');
      setExactStartTimeInput('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save meeting link.');
    } finally {
      setSavingLink(false);
    }
  }

  async function handleComplete(sessionId: string) {
    try {
      await completeSession(sessionId);
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, status: 'Completed' } : s)),
      );
      toast.success('Session marked as completed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to complete session.');
    }
  }

  async function handleCancel(sessionId: string) {
    try {
      const res = await cancelSession(sessionId, 'mentor');
      setSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                status: 'Cancelled',
                cancellationReason:
                  res.session.cancellationReason ?? 'Cancelled by mentor',
              }
            : s,
        ),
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
      <div>
        <h1 className="text-3xl font-bold text-ink">My Sessions</h1>
        <p className="mt-1 text-sm text-muted">
          View student bookings, inspect student profiles, add online meeting links, or cancel sessions.
        </p>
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
                      <button
                        type="button"
                        onClick={() => setStudentSession(session)}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-200"
                      >
                        <UserIcon className="h-3 w-3" aria-hidden="true" />
                        {session.studentName || 'DevCraft Student'}
                      </button>
                    </div>
                    {session.status === 'Upcoming' &&
                      (session.meetingLink || session.exactStartTime) && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {session.exactStartTime && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                            <ClockIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            Starts at {session.exactStartTime}
                          </span>
                        )}
                        {session.meetingLink && (
                          <a
                            href={session.meetingLink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            <VideoIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            Join Online Session
                            <ExternalLinkIcon className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    )}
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

                  {session.status === 'Cancelled' && (
                    <span className="text-xs font-medium text-red-600">
                      {session.cancellationReason || 'Cancelled'}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => setStudentSession(session)}
                    className="inline-flex items-center gap-1 rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-canvas"
                  >
                    <UserIcon className="h-3 w-3" aria-hidden="true" />
                    Student Profile
                  </button>

                  {session.status === 'Upcoming' && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setLinkSession(session);
                          setMeetingLinkInput(session.meetingLink || '');
                          setExactStartTimeInput(session.exactStartTime || '');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        <LinkIcon className="h-3 w-3" aria-hidden="true" />
                        {session.meetingLink ? 'Edit Link' : 'Add Zoom / Meet Link'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleComplete(session.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                      >
                        <CheckCircle2Icon className="h-3 w-3" aria-hidden="true" />
                        Complete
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

      {/* Student Profile Modal */}
      {studentSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-lg font-bold text-ink">Student Profile</h2>
              <button
                type="button"
                onClick={() => setStudentSession(null)}
                className="rounded-lg p-1 text-muted hover:bg-canvas hover:text-ink"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary">
                  {getInitials(studentSession.studentName || 'DevCraft Student')}
                </div>
                <div>
                  <p className="text-base font-bold text-ink">
                    {studentSession.studentName || 'DevCraft Student'}
                  </p>
                  <p className="inline-flex items-center gap-1 text-xs text-muted">
                    <MailIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    {studentSession.studentEmail || 'student@devcraft.io'}
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-line bg-canvas p-4 text-xs">
                <div>
                  <span className="font-semibold text-muted">Booked Topic / Request:</span>
                  <p className="mt-0.5 text-sm font-medium text-ink">{studentSession.topic}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <div>
                    <span className="font-semibold text-muted">Date:</span>
                    <p className="text-ink">{studentSession.date}</p>
                  </div>
                  <div>
                    <span className="font-semibold text-muted">Time:</span>
                    <p className="text-ink">
                      {studentSession.time} ({studentSession.duration} min)
                    </p>
                  </div>
                  <div>
                    <span className="font-semibold text-muted">Session Fee:</span>
                    <p className="font-semibold text-ink">
                      LKR {studentSession.fee.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <span className="font-semibold text-muted">Status:</span>
                    <p className="font-semibold text-ink">{studentSession.status}</p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setStudentSession(null)}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Meeting Link Modal */}
      {linkSession && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-lg font-bold text-ink">
                {linkSession.meetingLink ? 'Edit Meeting Link' : 'Add Zoom / Meet Link'}
              </h2>
              <button
                type="button"
                onClick={() => setLinkSession(null)}
                className="rounded-lg p-1 text-muted hover:bg-canvas hover:text-ink"
              >
                <XIcon className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMeetingLink} className="mt-4 space-y-4">
              <div>
                <p className="text-xs text-muted">
                  Session: <span className="font-semibold text-ink">{linkSession.topic}</span>
                </p>
                <p className="mt-1 text-xs text-muted">
                  Student:{' '}
                  <span className="font-semibold text-ink">
                    {linkSession.studentName || 'DevCraft Student'}
                    {linkSession.studentEmail ? ` (${linkSession.studentEmail})` : ''}
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted">
                  Booked slot:{' '}
                  <span className="font-semibold text-ink">
                    {linkSession.date} · {linkSession.time} ({linkSession.duration} min)
                  </span>
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink">
                  Exact Session Start Time *
                </label>
                <select
                  required
                  value={exactStartTimeInput}
                  onChange={(e) => setExactStartTimeInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                >
                  <option value="">Select exact start time</option>
                  {getStartTimeOptionsForSession(
                    linkSession.time,
                    linkSession.duration,
                  ).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-muted">
                  Specify when the {linkSession.duration}-minute session starts within the booked slot.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink">
                  Meeting URL (Zoom / Google Meet / Teams) *
                </label>
                <input
                  type="url"
                  required
                  value={meetingLinkInput}
                  onChange={(e) => setMeetingLinkInput(e.target.value)}
                  placeholder="https://zoom.us/j/... or https://meet.google.com/..."
                  className="mt-1.5 w-full rounded-xl border border-line px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLinkSession(null)}
                  className="rounded-xl border border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-canvas"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingLink}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
                >
                  {savingLink ? 'Saving...' : 'Save Meeting Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
