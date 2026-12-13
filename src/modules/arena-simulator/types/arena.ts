export type Difficulty = 'Beginner' | 'Intermediate' | 'Advanced';
export type Tech = 'React' | 'Node.js';

export interface ChallengeFailure {
  message: string;
  expectedLabel: string;
  expectedValue: string;
  actualValue: string;
}

export interface Challenge {
  id: string;
  title: string;
  tech: Tech;
  difficulty: Difficulty;
  xp: number;
  minutes: number;
  summary: string;
  problem: string;
  shortProblem: string;
  expected: string[];
  practise: string[];
  fileName: string;
  language: string;
  code: string;
  bugLine: string;
  requiredPatterns: string[];
  forbiddenPatterns: string[];
  hint: string;
  failure: ChallengeFailure;
  checkMessage: string;
  insight: string;
  tip: string;
}

export type AttemptStatus = 'running' | 'incorrect' | 'completed' | 'no-lives' | 'expired';

export interface Attempt {
  challengeId: string;
  livesLeft: number;
  startedAt: number;
  deadline: number;
  code: string;
  status: AttemptStatus;
}

export interface CompletedRun {
  challengeId: string;
  xpEarned: number;
  timeTakenMs: number;
  livesLeft: number;
}

export interface Profile {
  firstName: string;
  fullName: string;
  initials: string;
  totalXp: number;
  arenaXp: number;
  solved: number;
  rank: number;
}

export interface Learner {
  rank: number;
  name: string;
  level: number;
  xp: number;
}

export interface LeaderboardPeriod {
  id: 'global' | 'weekly' | 'monthly';
  label: string;
  learners: Learner[];
  you: {rank: number;xp: number;} | null;
}