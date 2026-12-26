import { createContext } from 'react';
import type {
  Attempt,
  Challenge,
  ChallengeFilters,
  ChallengeRewardStateDTO,
  CompletedRun,
  LeaderboardPeriod,
  Profile,
  SessionAttemptDTO,
  XpHistoryItem,
} from '../types/arena';

export interface ArenaContextValue {
  hydrating: boolean;
  progressStatus: 'loading' | 'ready' | 'error';
  badgeStatus: 'loading' | 'ready' | 'error';
  rankStatus: 'loading' | 'ready' | 'error' | 'pending';
  nextPublication: string | null;
  challenges: Challenge[];
  challengesLoading: boolean;
  challengesLoadingMore: boolean;
  challengesHasMore: boolean;
  challengesError: string | null;
  challengeFilters: ChallengeFilters;
  availableTechnologies: string[];
  authRequired: boolean;
  authError: string | null;
  attempt: Attempt | null;
  lastRun: CompletedRun | null;
  lastAttempt: SessionAttemptDTO | null;
  completedIds: string[];
  rewardStates: Record<string, ChallengeRewardStateDTO>;
  profile: Profile;
  xpHistory: XpHistoryItem[];
  badges: Array<{ badgeKey: string; badgeName: string; threshold: number; earned: boolean; grantedAt: string | null }>;
  submitting: boolean;
  actionError: string | null;
  serverClockOffsetMs: number;
  clearActionError: () => void;
  refreshCatalog: (filters?: ChallengeFilters) => Promise<void>;
  loadMoreChallenges: () => Promise<void>;
  loadChallengeDetail: (slug: string) => Promise<Challenge | undefined>;
  refreshProgress: () => Promise<void>;
  loadLeaderboard: (period: LeaderboardPeriod['id'], limit?: number) => Promise<LeaderboardPeriod>;
  startAttempt: (challengeId: string) => Promise<Attempt | null>;
  updateCode: (code: string, filePath?: string) => void;
  setActiveFilePath: (filePath: string) => void;
  resetCode: () => void;
  submitFix: () => Promise<void>;
  surrenderAttempt: () => Promise<void>;
  resumeAttempt: () => Promise<void>;
}

export const ArenaContext = createContext<ArenaContextValue | null>(null);
