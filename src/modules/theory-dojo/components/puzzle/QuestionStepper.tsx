import React from 'react';
import { CircleCheckIcon } from 'lucide-react';
import type { PuzzleQuestion } from '../../types/learning';

interface QuestionStepperProps {
  questions: PuzzleQuestion[];
  currentIndex: number;
  isAnswered: (id: number) => boolean;
  onSelect: (index: number) => void;
}

export function QuestionStepper({ questions, currentIndex, isAnswered, onSelect }: QuestionStepperProps) {
  return (
    <nav aria-label="Questions">
      <ol className="flex flex-wrap gap-2.5">
        {questions.map((q, i) => {
          const current = i === currentIndex;
          const answered = isAnswered(q.id);
          return (
            <li key={q.id}>
              <button
                type="button"
                onClick={() => onSelect(i)}
                aria-current={current ? 'step' : undefined}
                aria-label={`Question ${i + 1}${answered ? ', answered' : ''}`}
                className={`flex h-12 min-w-[64px] items-center justify-center gap-2 rounded-xl px-4 font-mono text-base font-semibold transition-[background-color,border-color,color,transform] duration-150 ease-snappy hover:-translate-y-0.5 ${
                  current
                    ? 'bg-primary text-white shadow-[0_8px_20px_-10px_rgba(37,99,235,0.8)]'
                    : answered
                    ? 'border border-success-100 bg-success-50 text-success-700 hover:border-success'
                    : 'border border-line bg-white text-muted hover:border-primary/40 hover:text-primary'
                }`}
              >
                {i + 1}
                {answered && !current && <CircleCheckIcon className="h-5 w-5 fill-success text-white" />}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
