import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDownIcon, CircleCheckIcon, CircleXIcon } from 'lucide-react';
import { RichText } from '../../../../components/ui/RichText';
import type { PuzzleQuestion } from '../../types/learning';

interface AnswerReviewItemProps {
  question?: PuzzleQuestion;
  topic?: string;
  number: number;
  userAnswer: string | undefined;
  correctAnswer?: string;
  explanation?: string;
  correct: boolean;
}

export function AnswerReviewItem({
  question,
  topic,
  number,
  userAnswer,
  correctAnswer,
  explanation,
  correct,
}: AnswerReviewItemProps) {
  const [open, setOpen] = useState(!correct);
  const itemKey = question?.id ?? number;
  const panelId = `review-${itemKey}`;
  const displayTopic = topic ?? question?.topic ?? 'Concept';
  const expected = correctAnswer ?? question?.answers?.[0] ?? '';
  const explanationText = explanation ?? question?.explanation ?? '';

  return (
    <li className="rounded-xl border border-line bg-white transition-[border-color] duration-150 hover:border-primary/30">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-center gap-4 rounded-xl p-4 text-left"
      >
        {correct ? (
          <CircleCheckIcon className="h-7 w-7 shrink-0 fill-success text-white" aria-label="Correct" />
        ) : (
          <CircleXIcon className="h-7 w-7 shrink-0 fill-danger text-white" aria-label="Incorrect" />
        )}
        <span className="flex-1 font-semibold">
          Question {number} <span className="text-muted">·</span> {displayTopic}
        </span>
        <ChevronDownIcon
          className={`h-5 w-5 text-muted transition-transform duration-200 ease-snappy ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-5 md:pl-[60px]">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <p className="text-sm font-medium text-muted">Your answer</p>
                  <p
                    className={`mt-1.5 rounded-lg px-4 py-3 font-mono text-sm ${
                      correct ? 'bg-success-50 text-success-700' : 'bg-danger-50 text-danger-700'
                    }`}
                  >
                    {userAnswer?.trim() || 'No answer'}
                  </p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted">Correct answer</p>
                  <p className="mt-1.5 rounded-lg bg-subtle px-4 py-3 font-mono text-sm text-ink">
                    {expected}
                  </p>
                </div>
              </div>
              {explanationText && (
                <>
                  <p className="mt-3 text-sm font-medium text-muted">Explanation</p>
                  <div className="mt-1 text-[15px] leading-relaxed text-ink/80">
                    <RichText text={explanationText} />
                  </div>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
