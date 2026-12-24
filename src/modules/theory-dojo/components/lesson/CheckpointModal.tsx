import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircleIcon, CircleCheckIcon, InfoIcon, RotateCcwIcon, XIcon } from 'lucide-react';
import { CodeBlock } from '../code/CodeBlock';
import { Button } from '../../../../components/ui/Button';
import type { CheckpointQuestion } from '../../types/learning';

interface CheckpointModalProps {
  open: boolean;
  timeLabel: string;
  checkpointNumber?: number;
  totalCheckpoints?: number;
  alreadyCompleted?: boolean;
  question?: CheckpointQuestion | null;
  onVerify?: (sec: number, answer: string) => Promise<{ isCorrect: boolean; explanation?: string }>;
  onVerified?: (sec: number) => void;
  onClose: () => void;
  onContinue: () => void;
}

type Status = 'idle' | 'wrong' | 'failed' | 'correct';

export function CheckpointModal({
  open,
  timeLabel,
  checkpointNumber,
  totalCheckpoints,
  alreadyCompleted = false,
  question,
  onVerify,
  onVerified,
  onClose,
  onContinue,
}: CheckpointModalProps) {
  const [value, setValue] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [feedback, setFeedback] = useState('');
  const [checking, setChecking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setValue('');
    setStatus('idle');
    setFeedback('');
    setChecking(false);

    const prevFocused =
      typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 50);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !checking) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKey);
      prevFocused?.focus?.();
    };
  }, [open, question?.sec, onClose]);

  if (!question) return null;

  const hasInlineBlank = Boolean(question.code && question.code.includes('__BLANK__'));

  const submitAnswer = async () => {
    const trimmed = value.trim();
    if (!trimmed || checking || status === 'correct') return;

    if (!onVerify) {
      setStatus('failed');
      setFeedback('Server verification is unavailable right now. Please sign in and retry.');
      return;
    }

    setChecking(true);
    try {
      const res = await onVerify(question.sec, trimmed);
      if (res.isCorrect) {
        setStatus('correct');
        setFeedback(res.explanation || '');
        onVerified?.(question.sec);
      } else {
        setStatus('wrong');
        setFeedback(res.explanation || '');
      }
    } catch (err) {
      setStatus('failed');
      setFeedback(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to verify answer with the server. Check your connection and try again.'
      );
    } finally {
      setChecking(false);
    }
  };

  const blankTone =
    status === 'correct'
      ? 'border-code-string text-code-string'
      : status === 'wrong' || status === 'failed'
        ? 'border-danger text-code-tag'
        : 'border-primary-400 text-code-text';

  const questionCounter =
    checkpointNumber && totalCheckpoints
      ? `Question ${checkpointNumber} of ${totalCheckpoints}`
      : 'Checkpoint Question';

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 grid place-items-center p-4"
          onClick={(e) => e.stopPropagation()}
        >
          <motion.div
            className="absolute inset-0 bg-navy/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              if (!checking) onClose();
            }}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkpoint-title"
            aria-describedby="checkpoint-subtitle"
            initial={{ opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-2xl sm:p-6"
          >
            <button
              type="button"
              onClick={() => {
                if (!checking) onClose();
              }}
              disabled={checking}
              aria-label="Close modal"
              className="absolute right-4 top-4 rounded-lg p-1.5 text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink disabled:opacity-50"
            >
              <XIcon className="h-4 w-4" />
            </button>

            <div
              id="checkpoint-subtitle"
              className="flex flex-wrap items-center gap-2 pr-8 text-xs font-semibold"
            >
              <span className="rounded-md bg-primary-soft px-2 py-0.5 text-primary">
                Checkpoint
              </span>
              <span className="text-ink-soft">{questionCounter}</span>
              <span className="font-mono text-muted">· {timeLabel}</span>
              {alreadyCompleted && status !== 'correct' && (
                <span className="rounded-full bg-success-50 px-2 py-0.5 text-[11px] font-semibold text-success">
                  Completed
                </span>
              )}
            </div>

            <h2
              id="checkpoint-title"
              className="mt-3 text-lg font-semibold leading-snug tracking-tight text-ink sm:text-xl"
            >
              {question.prompt}
            </h2>

            {question.code && (
              <div className="mt-4">
                <CodeBlock
                  code={question.code}
                  label={question.label}
                  renderBlank={
                    hasInlineBlank
                      ? () => (
                          <input
                            ref={inputRef}
                            value={value}
                            disabled={checking || status === 'correct'}
                            aria-label="Checkpoint answer"
                            onChange={(e) => {
                              setValue(e.target.value);
                              if (status !== 'idle') setStatus('idle');
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                if (status === 'correct') onContinue();
                                else void submitAnswer();
                              }
                            }}
                            placeholder="answer"
                            className={`mx-1 inline-block h-7 w-28 rounded border bg-white/5 px-1.5 font-mono text-sm outline-none transition-colors duration-150 focus:ring-2 focus:ring-primary/40 disabled:opacity-70 ${blankTone}`}
                          />
                        )
                      : undefined
                  }
                />
              </div>
            )}

            {!hasInlineBlank && (
              <div className="mt-4">
                <label
                  htmlFor="checkpoint-answer-input"
                  className="mb-1.5 block text-xs font-semibold text-ink-soft"
                >
                  Your answer
                </label>
                <input
                  id="checkpoint-answer-input"
                  ref={inputRef}
                  type="text"
                  value={value}
                  disabled={checking || status === 'correct'}
                  onChange={(e) => {
                    setValue(e.target.value);
                    if (status !== 'idle') setStatus('idle');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (status === 'correct') onContinue();
                      else void submitAnswer();
                    }
                  }}
                  placeholder="Type your answer..."
                  className="w-full rounded-xl border border-line bg-white px-3.5 py-2 font-mono text-sm text-ink outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:bg-subtle/60"
                />
              </div>
            )}

            {status === 'wrong' && (
              <div
                className="mt-4 flex items-start gap-2 rounded-xl border border-danger/20 bg-danger-50/70 px-3.5 py-2.5 text-sm text-danger"
                role="alert"
              >
                <InfoIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {feedback
                    ? `Incorrect — ${feedback} Update your answer and try again.`
                    : 'Not quite. Check your syntax and try again.'}
                </span>
              </div>
            )}

            {status === 'failed' && (
              <div
                className="mt-4 flex items-start gap-2 rounded-xl border border-warn-200 bg-warn-50 px-3.5 py-2.5 text-sm text-warn-700"
                role="alert"
              >
                <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{feedback}</span>
              </div>
            )}

            {status === 'correct' && (
              <div
                className="mt-4 flex items-start gap-2 rounded-xl border border-success/20 bg-success-50 px-3.5 py-2.5 text-sm font-medium text-success"
                role="alert"
              >
                <CircleCheckIcon className="mt-0.5 h-4 w-4 shrink-0 fill-success text-white" />
                <span>{feedback || 'Correct! Ready to continue the lesson.'}</span>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-4">
              {status === 'correct' ? (
                <Button autoFocus onClick={onContinue}>
                  Continue Video
                </Button>
              ) : (
                <>
                  <Button variant="secondary" onClick={onClose} disabled={checking}>
                    {alreadyCompleted ? 'Close' : 'Skip for now'}
                  </Button>
                  <Button onClick={() => void submitAnswer()} disabled={!value.trim() || checking}>
                    {status === 'failed' && <RotateCcwIcon className="h-4 w-4" />}
                    {checking
                      ? 'Checking...'
                      : status === 'failed'
                        ? 'Retry Check'
                        : status === 'wrong'
                          ? 'Try Again'
                          : 'Check Answer'}
                  </Button>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
