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
  attempt: number;
}

export interface CourseLesson {
  id: number;
  title: string;
  minutes: number;
  level?: string;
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
  markers?: VideoMarker[];
  captions?: string[];
  checkpoints?: CheckpointQuestion[];
}

export interface LessonResource {
  id: string;
  label: string;
  kind: 'code' | 'transcript';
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
  attempt: number;
  date: string;
  score: number;
  total: number;
}

export type GlyphTone = 'primary' | 'tip' | 'violet' | 'success';

export interface ProgressLesson {
  id: string;
  title: string;
  course: string;
  glyph: string;
  tone: GlyphTone;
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
