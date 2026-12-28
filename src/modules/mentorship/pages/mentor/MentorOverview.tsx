import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarIcon,
  CheckCircle2Icon,
  CoinsIcon,
  GraduationCapIcon,
  StarIcon,
} from 'lucide-react';
import {
  getSessions,
  type Session,
} from '../../services/mentorshipApi';
import { useMentorProfile } from './useMentorProfile';

export function MentorOverview() {
  const { currentUser, mentor, loading } = useMentorProfile();
  const [sessions, setSessions] = useState<Session[]>([]);

  useEffect(() => {
    getSessions('All')
      .then((res) => setSessions(res.sessions))
      .catch(() => setSessions([]));
  }, []);

  const mentorSessions = mentor
    ? sessions.filter((s) => s.mentorId === mentor.id)
    : [];
  const upcomingCount = mentorSessions.filter((s) => s.status === 'Upcoming').length;
  const completedCount = mentorSessions.filter((s) => s.status === 'Completed').length;
  const monthlyEarnings = mentorSessions
    .filter((s) => s.status === 'Completed')
    .reduce((sum, s) => sum + s.fee, 0);

  const initials =
    currentUser.initials ||
    (mentor?.name
      ? mentor.name
          .split(/\s+/)
          .map((p) => p[0])
          .slice(0, 2)
          .join('')
          .toUpperCase()
      : 'ME');

  if (loading) {
    return (
      <div className="rounded-2xl border border-line bg-white p-8 text-sm text-muted shadow-card">
        Loading Mentor Hub...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Mentor Hub Stats */}
      <section className="space-y-5">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold text-ink">Mentor Hub</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
              <GraduationCapIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Mentor Mode
            </span>
          </div>
          <p className="mt-1.5 text-sm text-muted">
            Overview of your mentoring sessions, availability, and profile summary.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-card">
            <div className="rounded-xl bg-primary-soft p-3 text-primary">
              <CalendarIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Upcoming Sessions</p>
              <p className="mt-1 text-2xl font-bold text-ink">{upcomingCount}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-card">
            <div className="rounded-xl bg-green-50 p-3 text-green-600">
              <CheckCircle2Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Completed Sessions</p>
              <p className="mt-1 text-2xl font-bold text-ink">{completedCount}</p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-card">
            <div className="rounded-xl bg-amber-50 p-3 text-amber-600">
              <CoinsIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Earnings (This Month)</p>
              <p className="mt-1 text-2xl font-bold text-ink">
                LKR {monthlyEarnings.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-card">
            <div className="rounded-xl bg-amber-50 p-3 text-amber-500">
              <StarIcon className="h-5 w-5 fill-amber-400" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Average Rating</p>
              <p className="mt-1 text-2xl font-bold text-ink">
                4.9 <span className="text-xs font-normal text-muted">★</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Read-only Mentor Details Summary */}
      {mentor && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-ink">Mentor Details</h2>
              <p className="mt-0.5 text-sm text-muted">
                Summary of your public mentor profile visible to students.
              </p>
            </div>
            <Link
              to="/profile"
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-4 py-2 text-xs font-semibold text-primary shadow-card hover:bg-primary-soft"
            >
              Manage Profile →
            </Link>
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
            <div className="rounded-2xl border border-line bg-white p-6 shadow-card">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold text-white">
                  {initials}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-lg font-bold text-ink">{mentor.name}</h3>
                    <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-0.5 text-[11px] font-semibold text-green-700">
                      <CheckCircle2Icon className="h-3 w-3" aria-hidden="true" />
                      Verified Mentor
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm text-muted">{mentor.role}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(mentor.skills || []).map((skill) => (
                      <span
                        key={skill}
                        className="rounded-lg bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-white p-6 shadow-card">
              <h4 className="text-sm font-bold text-ink">Bio</h4>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {mentor.description}
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
