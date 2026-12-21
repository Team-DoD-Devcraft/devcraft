import { useEffect, useMemo, useState } from 'react';
import {
  CalendarIcon,
  CheckCircle2Icon,
  ClockIcon,
  Link2Icon,
  PlusIcon,
  SaveIcon,
  UserCheckIcon,
  XCircleIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { getStoredUser } from '../../../utils/auth';
import {
  cancelSession,
  completeSession,
  getOrCreateMyMentorProfile,
  getSessions,
  updateMentorSlots,
  updateSessionMeetingLink,
  type Mentor,
  type Session,
  type SessionStatus,
} from '../services/mentorshipApi';

const PRESET_SLOTS = ['09:00', '10:30', '11:00', '14:00', '16:00', '18:00', '19:00', '20:30'];

const statusStyles: Record<SessionStatus, string> = {
  Upcoming: 'bg-primary-soft text-primary',
  Completed: 'bg-green-50 text-green-700',
  Cancelled: 'bg-red-50 text-red-700',
};

export function MentorDashboard() {
  const currentUser = getStoredUser();

  const [mentor, setMentor] = useState<Mentor | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [statusFilter, setStatusFilter] = useState<'All' | SessionStatus>('All');

  const [slots, setSlots] = useState<string[]>([]);
  const [customSlot, setCustomSlot] = useState('');
  const [savingSlots, setSavingSlots] = useState(false);

  const [linkDrafts, setLinkDrafts] = useState<Record<string, string>>({});
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const [profileRes, sessionRes] = await Promise.all([
        getOrCreateMyMentorProfile({
          email: currentUser.email,
          name: currentUser.fullName,
          role: currentUser.title,
          skills: currentUser.skills,
        }),
        getSessions('All'),
      ]);

      setMentor(profileRes.mentor);
      setSlots(
        Array.isArray(profileRes.mentor.availabilitySlots) &&
          profileRes.mentor.availabilitySlots.length > 0
          ? profileRes.mentor.availabilitySlots
          : ['09:00', '11:00', '14:00', '16:00', '19:00'],
      );
      setSessions(sessionRes.sessions);

      const drafts: Record<string, string> = {};
      for (const s of sessionRes.sessions) {
        if (s.meetingLink) drafts[s.id] = s.meetingLink;
      }
      setLinkDrafts(drafts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load mentor workspace.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mentorSessions = useMemo(
    () => (mentor ? sessions.filter((s) => s.mentorId === mentor.id) : []),
    [sessions, mentor],
  );

  const filteredSessions = useMemo(
    () =>
      statusFilter === 'All'
        ? mentorSessions
        : mentorSessions.filter((s) => s.status === statusFilter),
    [mentorSessions, statusFilter],
  );

  const upcomingCount = mentorSessions.filter((s) => s.status === 'Upcoming').length;
  const completedCount = mentorSessions.filter((s) => s.status === 'Completed').length;
  const totalEarnings = mentorSessions
    .filter((s) => s.status !== 'Cancelled')
    .reduce((sum, s) => sum + s.fee, 0);

  function toggleSlot(slot: string) {
    setSlots((prev) =>
      prev.includes(slot) ? prev.filter((item) => item !== slot) : [...prev, slot].sort(),
    );
  }

  function handleAddCustomSlot() {
    const trimmed = customSlot.trim();
    if (!/^\d{2}:\d{2}$/.test(trimmed)) {
      toast.error('Enter time in HH:MM format (e.g. 17:30).');
      return;
    }
    if (!slots.includes(trimmed)) {
      setSlots((prev) => [...prev, trimmed].sort());
    }
    setCustomSlot('');
  }

  async function handleSaveSlots() {
    if (!mentor) return;
    if (slots.length === 0) {
      toast.error('Select at least one available time slot.');
      return;
    }
    setSavingSlots(true);
    try {
      const res = await updateMentorSlots(mentor.id, slots);
      setMentor(res.mentor);
      toast.success(`Saved ${slots.length} availability slots for your profile.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update slots.');
    } finally {
      setSavingSlots(false);
    }
  }

  async function handleSaveMeetingLink(sessionId: string) {
    const link = (linkDrafts[sessionId] || '').trim();
    if (!link) {
      toast.error('Please enter a meeting link first.');
      return;
    }
    setBusySessionId(sessionId);
    try {
      const res = await updateSessionMeetingLink(sessionId, link);
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, ...res.session } : s)),
      );
      toast.success('Meeting link saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save meeting link.');
    } finally {
      setBusySessionId(null);
    }
  }

  async function handleComplete(sessionId: string) {
    setBusySessionId(sessionId);
    try {
      const res = await completeSession(sessionId);
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, ...res.session } : s)),
      );
      toast.success('Session marked as completed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to complete session.');
    } finally {
      setBusySessionId(null);
    }
  }

  async function handleCancel(sessionId: string) {
    setBusySessionId(sessionId);
    try {
      const res = await cancelSession(sessionId);
      setSessions((prev) =>
        prev.map((s) => (s.id === sessionId ? { ...s, ...res.session } : s)),
      );
      toast.success('Session cancelled.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel session.');
    } finally {
      setBusySessionId(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-line bg-white p-8 text-sm text-muted shadow-card">
        Loading your mentor workspace...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header showing only the logged-in mentor's profile */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
            <UserCheckIcon className="h-3.5 w-3.5" />
            Mentor Workspace
          </div>
          <h1 className="mt-2 text-3xl font-bold text-ink">
            {mentor ? `${mentor.name}'s Mentor Dashboard` : 'Mentor Dashboard'}
          </h1>
          <p className="mt-1 text-sm text-muted">
            Manage your own availability time slots, add meeting links, and track student bookings.
          </p>
        </div>

        {mentor && (
          <div className="rounded-xl border border-line bg-white px-4 py-2.5 text-right shadow-card">
            <p className="text-sm font-bold text-ink">{mentor.name}</p>
            <p className="text-xs text-muted">
              {mentor.role} · {currentUser.email}
            </p>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Summary metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <p className="text-xs font-medium text-muted">Upcoming Sessions</p>
          <p className="mt-2 text-2xl font-bold text-ink">{upcomingCount}</p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <p className="text-xs font-medium text-muted">Completed Sessions</p>
          <p className="mt-2 text-2xl font-bold text-ink">{completedCount}</p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <p className="text-xs font-medium text-muted">Active Time Slots</p>
          <p className="mt-2 text-2xl font-bold text-ink">{slots.length}</p>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <p className="text-xs font-medium text-muted">Session Earnings</p>
          <p className="mt-2 text-2xl font-bold text-ink">
            LKR {totalEarnings.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Manage Availability Slots */}
      <section className="rounded-2xl border border-line bg-white p-6 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-ink">Manage Availability Time Slots</h2>
            <p className="mt-1 text-xs text-muted">
              Changes here immediately update your available booking slots for students.
            </p>
          </div>
          <button
            type="button"
            disabled={savingSlots}
            onClick={handleSaveSlots}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
          >
            <SaveIcon className="h-3.5 w-3.5" />
            {savingSlots ? 'Saving...' : 'Save Availability'}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {Array.from(new Set([...PRESET_SLOTS, ...slots]))
            .sort()
            .map((slot) => {
              const selected = slots.includes(slot);
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => toggleSlot(slot)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-primary bg-primary-soft text-primary'
                      : 'border-line bg-canvas text-muted hover:text-ink'
                  }`}
                >
                  <ClockIcon className="h-3.5 w-3.5" />
                  {slot}
                </button>
              );
            })}
        </div>

        <div className="mt-4 flex max-w-xs items-center gap-2">
          <input
            type="text"
            value={customSlot}
            onChange={(e) => setCustomSlot(e.target.value)}
            placeholder="Custom HH:MM (e.g. 17:30)"
            className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs text-ink placeholder:text-muted focus:border-primary focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddCustomSlot}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-line bg-canvas px-3 py-2 text-xs font-semibold text-ink hover:bg-primary-soft hover:text-primary"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            Add
          </button>
        </div>
      </section>

      {/* Booked Sessions */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-ink">Student Bookings</h2>
          <div className="flex flex-wrap gap-1.5">
            {(['All', 'Upcoming', 'Completed', 'Cancelled'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                  statusFilter === tab
                    ? 'bg-primary text-white'
                    : 'border border-line bg-white text-muted hover:text-ink'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {filteredSessions.length === 0 ? (
          <div className="rounded-2xl border border-line bg-white p-8 text-center text-sm text-muted shadow-card">
            No {statusFilter === 'All' ? '' : statusFilter.toLowerCase()} sessions booked with you
            yet.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSessions.map((session) => (
              <div
                key={session.id}
                className="rounded-2xl border border-line bg-white p-5 shadow-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-base font-bold text-ink">{session.topic}</h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusStyles[session.status]}`}
                      >
                        {session.status}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <CalendarIcon className="h-3.5 w-3.5" />
                        {session.date}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ClockIcon className="h-3.5 w-3.5" />
                        {session.time} ({session.duration} min)
                      </span>
                      <span className="font-semibold text-ink">
                        LKR {session.fee.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {session.status === 'Upcoming' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={busySessionId === session.id}
                        onClick={() => handleComplete(session.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-green-600 px-3 py-2 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-60"
                      >
                        <CheckCircle2Icon className="h-3.5 w-3.5" />
                        Mark Completed
                      </button>
                      <button
                        type="button"
                        disabled={busySessionId === session.id}
                        onClick={() => handleCancel(session.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                      >
                        <XCircleIcon className="h-3.5 w-3.5" />
                        Cancel
                      </button>
                    </div>
                  )}
                </div>

                {/* Meeting Link bar */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                  <Link2Icon className="h-4 w-4 shrink-0 text-muted" />
                  <input
                    type="url"
                    value={linkDrafts[session.id] ?? session.meetingLink ?? ''}
                    onChange={(e) =>
                      setLinkDrafts((prev) => ({ ...prev, [session.id]: e.target.value }))
                    }
                    placeholder="Add Google Meet / Zoom link (e.g. https://meet.google.com/...)"
                    className="min-w-[240px] flex-1 rounded-xl border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-muted focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busySessionId === session.id}
                    onClick={() => handleSaveMeetingLink(session.id)}
                    className="rounded-xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-ink hover:bg-primary-soft hover:text-primary disabled:opacity-60"
                  >
                    Save Link
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
