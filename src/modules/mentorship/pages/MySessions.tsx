import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLinkIcon, VideoIcon } from 'lucide-react';
import {
  cancelSession,
  getSessions,
  type Session,
  type SessionStatus,
} from '../services/mentorshipApi';

const filters: Array<'All' | SessionStatus> = [
  'All',
  'Upcoming',
  'Completed',
  'Cancelled',
];

const statusStyles: Record<SessionStatus, string> = {
  Upcoming: 'bg-primary-soft text-primary',
  Completed: 'bg-green-50 text-green-700',
  Cancelled: 'bg-gray-100 text-gray-600',
};

export function MySessions() {
  const [filter, setFilter] = useState<'All' | SessionStatus>('All');
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  async function handleCancelSession(sessionId: string) {
    setCancellingId(sessionId);
    setError('');
    try {
      const data = await cancelSession(sessionId, 'student');
      setSessions((prev) =>
        prev
          .map((item) => (item.id === sessionId ? data.session : item))
          .filter((item) => filter === 'All' || item.status === filter),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel session.');
    } finally {
      setCancellingId(null);
    }
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    getSessions(filter)
      .then((sessionData) => {
        if (!active) return;
        setSessions(sessionData.sessions);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ink">
            My Sessions
          </h1>

          <p className="mt-2 text-muted">
            View your upcoming sessions and past mentorship activity.
          </p>
        </div>

        <Link
          to="/mentorship/mentors"
          className="rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white hover:bg-primary-hover"
        >
          Find a Mentor
        </Link>
      </div>

      <div
        role="group"
        aria-label="Filter sessions by status"
        className="flex flex-wrap gap-2"
      >
        {filters.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
              filter === item
                ? 'bg-primary text-white'
                : 'border border-line bg-white text-muted hover:bg-primary-soft'
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          Could not load sessions: {error}
        </div>
      )}

      <p role="status" className="text-sm text-muted">
        {loading
          ? 'Loading sessions...'
          : `${sessions.length} session${sessions.length === 1 ? '' : 's'} shown`}
      </p>

      {!loading && sessions.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {sessions.map((session) => {
            return (
              <article
                key={session.id}
                className="rounded-2xl border border-line bg-white p-6 shadow-card"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-ink">
                      {session.topic}
                    </h2>

                    <p className="mt-2 text-sm text-muted">
                      With {session.mentorName ?? 'Unavailable mentor'}
                    </p>

                    {session.mentorRole && (
                      <p className="mt-1 text-xs text-muted">
                        {session.mentorRole}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        statusStyles[session.status]
                      }`}
                    >
                      {session.status}
                    </span>
                    {session.status === 'Cancelled' && (
                      <span className="text-[11px] font-medium text-red-600">
                        {session.cancellationReason || 'Cancelled'}
                      </span>
                    )}
                  </div>
                </div>

                <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 text-sm">
                  <div>
                    <dt className="font-medium text-ink">Date</dt>
                    <dd className="mt-1 text-muted">{session.date}</dd>
                  </div>

                  <div>
                    <dt className="font-medium text-ink">Time</dt>
                    <dd className="mt-1 text-muted">
                      {session.exactStartTime ? (
                        <>
                          <span className="font-semibold text-emerald-700">
                            Starts at {session.exactStartTime}
                          </span>{' '}
                          <span className="text-xs">({session.time})</span>
                        </>
                      ) : (
                        `${session.time} (Sri Lanka)`
                      )}
                    </dd>
                  </div>

                  <div>
                    <dt className="font-medium text-ink">Duration</dt>
                    <dd className="mt-1 text-muted">
                      {session.duration} minutes
                    </dd>
                  </div>

                  <div>
                    <dt className="font-medium text-ink">Fee</dt>
                    <dd className="mt-1 text-muted">
                      LKR {session.fee.toLocaleString('en-LK')}
                      {session.discountApplied > 0 && (
                        <span className="ml-1 text-xs text-green-700">
                          (saved LKR {session.discountApplied.toLocaleString('en-LK')})
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>

                {session.status === 'Upcoming' && (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                    {session.meetingLink ? (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <a
                          href={session.meetingLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <VideoIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          Join Online Session
                          <ExternalLinkIcon className="h-3 w-3" aria-hidden="true" />
                        </a>
                        {session.exactStartTime && (
                          <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                            Starts at {session.exactStartTime}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-muted">
                        Meeting link and exact start time will appear here once your mentor adds them.
                      </span>
                    )}

                    <button
                      type="button"
                      disabled={cancellingId === session.id}
                      onClick={() => handleCancelSession(session.id)}
                      className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      {cancellingId === session.id ? 'Cancelling...' : 'Cancel session'}
                    </button>
                  </div>
                )}

                {session.status === 'Completed' && (
                  <Link
                    to={`/mentorship/mentors/${session.mentorId}/book`}
                    className="mt-5 inline-block text-sm font-semibold text-primary hover:underline"
                  >
                    Book another session
                  </Link>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        !loading && (
          <div className="rounded-2xl border border-dashed border-line bg-white p-10 text-center">
            <h2 className="text-lg font-semibold text-ink">
              No {filter === 'All' ? '' : `${filter.toLowerCase()} `}
              sessions
            </h2>

            <p className="mt-2 text-sm text-muted">
              There are no sessions matching this filter.
            </p>

            <button
              type="button"
              onClick={() => setFilter('All')}
              className="mt-4 text-sm font-semibold text-primary hover:underline"
            >
              Show all sessions
            </button>
          </div>
        )
      )}
    </div>
  );
}
