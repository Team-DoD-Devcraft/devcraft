import { createContext } from 'react';
import type { ArenaState } from '../utils/session';
import type { Profile } from '../types/arena';

export interface ArenaContextValue extends ArenaState {
  profile: Profile;
  startAttempt: (challengeId: string) => void;
  updateCode: (code: string) => void;
  resetCode: () => void;
  submitFix: () => void;
  resumeAttempt: () => void;
}

export const ArenaContext = createContext<ArenaContextValue | null>(null);
