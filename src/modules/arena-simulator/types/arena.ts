export type Difficulty = 'Beginner' | 'Intermediate' | 'Advanced';
export type Tech = 'React' | 'Node.js';

export interface ChallengeFile {
  path: string;
  content: string;
}

export interface ChallengeFilters {
  difficulty?: Difficulty;
  tech?: string;
}

export interface Challenge {
  id: string;
  title: string;
  tech: Tech;
  technology?: string;
  difficulty: Difficulty;
  xp: number;
  minutes: number;
  timeLimitSeconds: number;
  summary: string;
  problem: string;
  shortProblem: string;
  expected: string[];
  practise: string[];
  fileName: string;
  language: string;
  code: string;
  starterFiles: ChallengeFile[];
  editablePaths: string[];
  terminalLogs: string[];
  browserLogs: string[];
  bugLine: string;
  hint: string;
  checkMessage: string;
  insight: string;
  tip: string;
  revisionId?: string;
  revisionNumber?: number;
}

export type AttemptStatus =
  | 'running'
  | 'pending'
  | 'incorrect'
  | 'completed'
  | 'no-lives'
  | 'expired'
  | 'surrendered';

export interface FailedTestSummary {
  testId: string;
  description: string;
  message: string;
}

export interface EvaluationDiagnostics {
  terminalLogs: string[];
  browserLogs: string[];
  compilerErrors: string[];
}

export interface AttemptFeedback {
  summary: string;
  passedTests: number;
  totalTests: number;
  failedTests: FailedTestSummary[];
  diagnostics: EvaluationDiagnostics;
}

export type RewardStatus = 'available' | 'claimed' | 'exhausted';

export interface ChallengeRewardStateDTO {
  challengeId: string;
  challengeSlug: string;
  rewardStatus: RewardStatus;
  remainingLives: number;
  claimedAt: string | null;
  exhaustedAt: string | null;
}

export interface RewardStateListDTO {
  items: ChallengeRewardStateDTO[];
}

export interface Attempt {
  sessionId: string;
  challengeId: string;
  livesLeft: number;
  practiceMode?: boolean;
  rewardEligible?: boolean;
  startedAt: number;
  deadline: number;
  code: string;
  filesByPath: Record<string, string>;
  activeFilePath: string;
  status: AttemptStatus;
  stateVersion: number;
  feedback?: AttemptFeedback | null;
}

export interface CompletedRun {
  challengeId: string;
  xpEarned: number;
  baseXP?: number;
  timeBonus?: number;
  livesBonus?: number;
  practiceMode?: boolean;
  rewardStatus?: RewardStatus;
  timeTakenMs: number;
  livesLeft: number;
  newlyGrantedBadges?: string[];
}

export interface Profile {
  firstName: string;
  fullName: string;
  username: string;
  initials: string;
  subject: string | null;
  totalXp: number;
  arenaXp: number;
  dailyXp: number;
  weeklyXp: number;
  monthlyXp: number;
  solved: number;
  rank: number | null;
  activeBadgeCount: number;
  streakMilestones: number[];
}

export interface Learner {
  rank: number;
  userId: string;
  name: string;
  level: number;
  xp: number;
  badges?: number;
}

export interface LeaderboardPeriod {
  id: 'global' | 'daily' | 'weekly' | 'monthly' | 'badges';
  label: string;
  learners: Learner[];
  you: { rank: number; xp: number; score?: number } | null;
  totalEligible: number;
  stale: boolean;
  asOf?: string;
  lastUpdatedAt?: string | null;
  nextUpdateAt?: string | null;
  cutoffAt?: string | null;
  scheduleTimezone?: string;
  updateIntervalHours?: number;
}

export interface SessionDTO {
  id: string;
  userId: string;
  challengeId: string;
  challengeSlug: string;
  revisionId: string;
  revisionNumber: number;
  status: 'active' | 'pending_evaluation' | 'completed' | 'no_lives' | 'expired' | 'surrendered';
  livesRemaining: number;
  practiceMode?: boolean;
  rewardEligible?: boolean;
  timeLimitSeconds: number;
  baseXP: number;
  startedAt: string;
  deadlineAt: string;
  settledAt: string | null;
  stateVersion: number;
  currentFiles: ChallengeFile[];
  winningAttemptId: string | null;
  xpAwarded: number;
}

export interface SessionAttemptDTO {
  id: string;
  sessionId: string;
  attemptNo: number;
  submittedAt: string;
  receiptRemainingSeconds: number;
  receiptLivesRemaining: number;
  evaluationStatus: 'pending' | 'passed' | 'failed_assertion' | 'failed_compile' | 'failed_resource_limit' | 'infra_error';
  feedback: AttemptFeedback | null;
  executionTimeMs: number | null;
  queueTimeMs: number | null;
  memoryBytes: number | null;
}

export interface SessionStartResponseDTO extends SessionDTO {
  serverTime: string;
  challenge?: import('../services/arenaApi').BackendChallengeDetail;
}

export interface XpAwardBreakdownDTO {
  xpEventId: string | null;
  amount: number;
  baseXP: number;
  timeBonus: number;
  livesBonus: number;
  newlyGrantedBadges: string[];
  practiceMode?: boolean;
  rewardStatus?: RewardStatus;
}

export interface SubmitAttemptResponseDTO {
  duplicate: boolean;
  session: SessionDTO;
  attempt: SessionAttemptDTO;
  xpAward?: XpAwardBreakdownDTO;
  serverTime: string;
}

export interface EarnedBadgeItem {
  badgeKey: string;
  badgeName: string;
  threshold: number;
  policyVersion: number;
  grantedAt: string;
  evidenceCount: number;
}

export interface ProgressDTO {
  userId: string;
  displayName: string | null;
  totalXp: number;
  arenaXp: number;
  dailyXp: number;
  weeklyXp: number;
  monthlyXp: number;
  solved: number;
  solvedSlugs: string[];
  activeBadgeCount: number;
  badges: EarnedBadgeItem[];
  streakMilestones: number[];
}

export interface XpHistoryItem {
  id: string;
  userId: string;
  amount: number;
  sourceType: string;
  producer: string;
  sourceEventId: string;
  debugResultId: string | null;
  challengeSlug: string | null;
  streakDays: number | null;
  awardedAt: string;
}

export interface XpHistoryResponseDTO {
  items: XpHistoryItem[];
}

export interface XpBadgeCatalogResponseDTO {
  policyVersion: number;
  badges: Array<{
    badgeKey: string;
    badgeName: string;
    threshold: number;
    earned: boolean;
    grantedAt: string | null;
  }>;
}

export interface LeaderboardResponseDTO {
  period: 'global' | 'daily' | 'weekly' | 'monthly' | 'badges';
  periodKey: string;
  entries: Array<{
    rank: number;
    userId: string;
    displayName: string;
    score: number;
    xp: number;
    badges?: number;
  }>;
  you: { rank: number; score: number; xp: number } | null;
  totalEligible: number;
  stale: boolean;
  asOf: string;
  lastUpdatedAt?: string | null;
  nextUpdateAt?: string;
  cutoffAt?: string | null;
  scheduleTimezone?: string;
  updateIntervalHours?: number;
}
