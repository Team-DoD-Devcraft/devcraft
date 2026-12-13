import { challenges } from '../data/challenges';
import type { Attempt, CompletedRun } from '../types/arena';
import { MAX_LIVES, validateFix } from './arena';

export interface ArenaState {
  attempt: Attempt | null;
  lastRun: CompletedRun | null;
  completedIds: string[];
}

export const initialState: ArenaState = { attempt: null, lastRun: null, completedIds: [] };

export type ArenaAction =
  | { type: 'start'; challengeId: string; now: number }
  | { type: 'edit'; code: string }
  | { type: 'submit' | 'expire' | 'resume'; now: number };

export function arenaReducer(state: ArenaState, action: ArenaAction): ArenaState {
  if (action.type === 'start') {
    const challenge = challenges.find(item => item.id === action.challengeId);
    if (!challenge) return state;
    return { ...state, attempt: {
      challengeId: challenge.id, code: challenge.code, livesLeft: MAX_LIVES,
      startedAt: action.now, deadline: action.now + challenge.minutes * 60_000, status: 'running'
    }};
  }
  const { attempt } = state;
  if (!attempt || (attempt.status !== 'running' && attempt.status !== 'incorrect')) return state;
  if (action.type === 'edit') {
    return attempt.status === 'running' ? { ...state, attempt: { ...attempt, code: action.code } } : state;
  }
  if (action.now >= attempt.deadline) return { ...state, attempt: { ...attempt, status: 'expired' } };
  if (action.type === 'resume') return { ...state, attempt: { ...attempt, status: 'running' } };
  if (action.type !== 'submit' || attempt.status !== 'running') return state;

  const challenge = challenges.find(item => item.id === attempt.challengeId);
  if (!challenge) return state;
  if (!validateFix(challenge, attempt.code)) {
    const livesLeft = attempt.livesLeft - 1;
    return { ...state, attempt: { ...attempt, livesLeft, status: livesLeft ? 'incorrect' : 'no-lives' } };
  }
  const firstSolve = !state.completedIds.includes(challenge.id);
  return {
    attempt: { ...attempt, status: 'completed' },
    completedIds: firstSolve ? [...state.completedIds, challenge.id] : state.completedIds,
    lastRun: {
      challengeId: challenge.id, xpEarned: firstSolve ? challenge.xp : 0,
      timeTakenMs: action.now - attempt.startedAt, livesLeft: attempt.livesLeft
    }
  };
}
