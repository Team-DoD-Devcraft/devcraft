import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useArena } from '../hooks/useArena';
import { useChallenge } from '../hooks/useChallenge';
import type { AttemptStatus } from '../types/arena';

const destinations: Record<AttemptStatus, string> = {
  running: 'session', incorrect: 'incorrect', completed: 'complete',
  expired: 'time-expired', 'no-lives': 'no-lives'
};

export function AttemptScreen({ status, children }: { status: AttemptStatus; children: ReactNode }) {
  const challenge = useChallenge();
  const { attempt } = useArena();
  if (!challenge) return <Navigate to="/arena" replace />;
  const base = '/arena/' + challenge.id;
  if (attempt?.challengeId !== challenge.id) return <Navigate to={base} replace />;
  if (attempt.status !== status) return <Navigate to={base + '/' + destinations[attempt.status]} replace />;
  return <>{children}</>;
}
