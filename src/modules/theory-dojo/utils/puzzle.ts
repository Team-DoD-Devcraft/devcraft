import type { PuzzleQuestion } from '../types/learning';

export function normalizeAnswer(value: string) {
  return value.trim().replace(/'/g, '"').replace(/\s+/g, ' ');
}

export function isAnswerCorrect(question: PuzzleQuestion, value: string | undefined) {
  if (!value || !Array.isArray(question?.answers)) return false;
  const normalized = normalizeAnswer(value);
  return question.answers.some((answer) => normalizeAnswer(answer) === normalized);
}

export function scoreTone(score: number, total: number): 'success' | 'warn' | 'danger' {
  if (score === total) return 'success';
  if (score / total >= 0.6) return 'warn';
  return 'danger';
}
