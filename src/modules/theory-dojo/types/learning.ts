import type { LucideIcon } from 'lucide-react';

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
}

export type LessonStatus = 'completed' | 'current' | 'upcoming';

export interface CourseInfo {
  id?: string;
  title: string;
  lessonTitle: string;
  lessonIndex: number;
  totalLessons: number;
  level: string;
  streakDays: number;
  totalXp?: number;
  attempt: number;
}

export interface CourseLesson {
  id: number;
  title: string;
  minutes: number;
  level?: string;
  order?: number;
  moduleId?: string | null;
  moduleTitle?: string | null;
  moduleOrder?: number | null;
  status: LessonStatus;
}

export interface NoteSection {
  id: string;
  title: string;
  body: string;
  label: string;
  code: string;
}

export interface VideoMarker {
  sec: number;
  label: string;
  description?: string;
  checkpoint?: boolean;
}

export interface CheckpointQuestion {
  sec: number;
  prompt: string;
  label?: string;
  code: string;
  answers?: string[];
  explanation?: string;
}

export interface VideoLessonData {
  title: string;
  durationSec: number;
  startSec?: number;
  caption?: string;
  code?: string;
  videoUrl: string;
  thumbnailUrl?: string;
  markers?: VideoMarker[];
  captions?: string[];
  checkpoints?: CheckpointQuestion[];
}

export interface LessonTranscriptSegment {
  sec: number;
  text: string;
}

export interface LessonTranscript {
  text: string;
  segments: LessonTranscriptSegment[];
}

export interface LessonResource {
  id: string;
  label: string;
  kind: 'code' | 'transcript' | 'pdf' | 'link';
  url?: string;
}

export interface PuzzleQuestion {
  id: number;
  topic: string;
  prompt: string;
  instruction: string;
  fileName: string;
  code: string;
  answers?: string[];
  hint: string;
  explanation?: string;
  xpReward?: number;
}

export interface GradedQuestionResult {
  puzzleId: number;
  topic: string;
  userAnswer: string;
  correctAnswer: string;
  explanation: string;
  isCorrect: boolean;
}

export interface PuzzleSubmitResult {
  attemptId?: string;
  attempt: number;
  score: number;
  total: number;
  passed: boolean;
  xpAwarded: number;
  missedTopics: string[];
  results: GradedQuestionResult[];
  streakDays: number;
  totalXp: number;
  completedLessons: number[];
}

export interface AttemptRecord {
  attemptId?: string;
  attempt: number;
  date: string;
  score: number;
  total: number;
  passed?: boolean;
  xpAwarded?: number;
  missedTopics?: string[];
}

export interface AttemptReviewData {
  attemptId: string;
  courseId: string;
  courseTitle: string;
  lessonId: number;
  lessonTitle: string;
  attempt: number;
  score: number;
  total: number;
  passed: boolean;
  xpAwarded: number;
  missedTopics: string[];
  results: GradedQuestionResult[];
  archived: boolean;
  createdAt: string;
}

export type GlyphTone = 'primary' | 'tip' | 'violet' | 'success';

export interface ProgressLesson {
  id: string;
  title: string;
  course: string;
  glyph: string;
  tone: GlyphTone;
  completed?: boolean;
  completionSource?: 'lesson' | 'puzzle' | 'both' | 'none';
  archived?: boolean;
  attempts: AttemptRecord[];
}

export interface WeekActivity {
  day: string;
  active: boolean;
}

export interface ProgressStats {
  lessonsCompleted: number;
  streakDays: number;
  week: WeekActivity[];
}

export interface ProgressInsight {
  lesson: string;
  message: string;
}
