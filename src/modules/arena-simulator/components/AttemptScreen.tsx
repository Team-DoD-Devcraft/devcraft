import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useArena } from '../hooks/useArena';
import { useChallenge } from '../hooks/useChallenge';
import type { AttemptStatus } from '../types/arena';

const destinations: Record<AttemptStatus, string> = {
  running: 'session',
  pending: 'session',
  incorrect: 'incorrect',
  completed: 'complete',
  expired: 'time-expired',
  'no-lives': 'no-lives',
  surrendered: '',
};

export function AttemptScreen({ status, children }: { status: AttemptStatus; children: ReactNode }) {
  const challenge = useChallenge();
  const { attempt, challengesLoading, hydrating } = useArena();

  if (hydrating || (challengesLoading && !challenge)) {
    return <div className="p-8 text-sm text-muted">Loading session…</div>;
  }
  if (!challenge) return <Navigate to="/arena" replace />;

  const base = '/arena/' + challenge.id;
  if (attempt?.challengeId !== challenge.id) return <Navigate to={base} replace />;

  const effectiveStatus = attempt.status === 'pending' ? 'running' : attempt.status;
  if (effectiveStatus !== status) {
    const target = destinations[attempt.status];
    return <Navigate to={target ? `${base}/${target}` : base} replace />;
  }
  return <>{children}</>;
}
