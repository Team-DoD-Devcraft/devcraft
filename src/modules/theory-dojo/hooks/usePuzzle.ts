import { useEffect, useState } from 'react';
import type { PuzzleQuestion } from '../types/learning';

export function usePuzzle(questions: PuzzleQuestion[], initialIndex = 0) {
  const maxIndex = Math.max(questions.length - 1, 0);
  const [index, setIndex] = useState(Math.min(Math.max(initialIndex, 0), maxIndex));
  const [direction, setDirection] = useState(1);
  const [answers, setAnswers] = useState<Record<number, string>>({});

  const firstQuestionId = questions[0]?.id ?? 0;
  useEffect(() => {
    setIndex(Math.min(Math.max(initialIndex, 0), Math.max(questions.length - 1, 0)));
    setDirection(1);
    setAnswers({});
  }, [questions.length, firstQuestionId, initialIndex]);

  const current: PuzzleQuestion | undefined = questions[index];
  const isLast = questions.length === 0 || index === questions.length - 1;

  const goTo = (next: number) => {
    if (next < 0 || next >= questions.length) return;
    setDirection(next > index ? 1 : -1);
    setIndex(next);
  };

  const setAnswer = (value: string) => {
    if (!current) return;
    setAnswers((prev) => ({ ...prev, [current.id]: value }));
  };
  const isAnswered = (id: number) => Boolean(answers[id]?.trim());

  return {
    index,
    direction,
    current,
    isLast,
    answers,
    goTo,
    next: () => goTo(index + 1),
    previous: () => goTo(index - 1),
    setAnswer,
    isAnswered,
  };
}
