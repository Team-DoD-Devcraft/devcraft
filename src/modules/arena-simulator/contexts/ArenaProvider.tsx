import { useEffect, useReducer, useState, type ReactNode } from 'react';
import { getStoredUser } from '../../../utils/auth';
import { challenges } from '../data/challenges';
import { arenaReducer, initialState } from '../utils/session';
import { ArenaContext, type ArenaContextValue } from './ArenaContext';

export function ArenaProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(arenaReducer, initialState);
  const [user, setUser] = useState(getStoredUser);
  useEffect(() => {
    const syncUser = () => setUser(getStoredUser());
    window.addEventListener('storage', syncUser);
    window.addEventListener('devcraft_user_changed', syncUser);
    return () => {
      window.removeEventListener('storage', syncUser);
      window.removeEventListener('devcraft_user_changed', syncUser);
    };
  }, []);

  const { attempt, completedIds } = state;
  const deadline = attempt?.status === 'running' || attempt?.status === 'incorrect' ? attempt.deadline : null;
  useEffect(() => {
    if (deadline === null) return;
    const expire = () => dispatch({ type: 'expire', now: Date.now() });
    const timer = window.setTimeout(expire, Math.max(0, deadline - Date.now()));
    window.addEventListener('focus', expire);
    document.addEventListener('visibilitychange', expire);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', expire);
      document.removeEventListener('visibilitychange', expire);
    };
  }, [deadline]);

  const earned = challenges.reduce((sum, challenge) => sum + (completedIds.includes(challenge.id) ? challenge.xp : 0), 0);
  const profile = { ...user, totalXp: 1250 + earned, arenaXp: 850 + earned,
    solved: 12 + completedIds.length, rank: Math.max(1, 17 - completedIds.length) };
  const value: ArenaContextValue = {
    ...state, profile,
    startAttempt: challengeId => dispatch({ type: 'start', challengeId, now: Date.now() }),
    updateCode: code => dispatch({ type: 'edit', code }),
    resetCode: () => {
      const challenge = challenges.find(item => item.id === attempt?.challengeId);
      if (challenge) dispatch({ type: 'edit', code: challenge.code });
    },
    submitFix: () => dispatch({ type: 'submit', now: Date.now() }),
    resumeAttempt: () => dispatch({ type: 'resume', now: Date.now() })
  };
  return <ArenaContext.Provider value={value}>{children}</ArenaContext.Provider>;
}
