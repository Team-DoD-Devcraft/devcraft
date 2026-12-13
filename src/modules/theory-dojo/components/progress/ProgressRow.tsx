import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRightIcon } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { ButtonLink } from '../../../../components/ui/ButtonLink';
import { ScorePill } from './ScorePill';
import { StatusLabel } from './StatusLabel';
import type { GlyphTone, ProgressLesson } from '../../types/learning';

const glyphTone: Record<GlyphTone, string> = {
  primary: 'bg-primary-50 text-primary',
  tip: 'bg-tip-100 text-tip-700',
  violet: 'bg-violet-50 text-violet-600',
  success: 'bg-success-50 text-success-700',
};

interface ProgressRowProps {
  lesson: ProgressLesson;
  open: boolean;
  onToggle: () => void;
}

export function ProgressRow({ lesson, open, onToggle }: ProgressRowProps) {
  const latest = lesson.attempts[0];
  const passed = latest.score === latest.total;
  const panelId = `attempts-${lesson.id}`;

  return (
    <li className="border-b border-line last:border-0">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-4 transition-colors duration-150 hover:bg-subtle/50 md:grid-cols-[auto_minmax(0,1fr)_170px_230px_150px] md:px-6">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`${open ? 'Hide' : 'Show'} attempts for ${lesson.title}`}
          className="grid h-8 w-8 place-items-center rounded-lg text-muted transition-colors duration-150 hover:bg-white hover:text-ink"
        >
          <ChevronRightIcon
            className={`h-4 w-4 transition-transform duration-200 ease-snappy ${open ? 'rotate-90' : ''}`}
          />
        </button>
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl font-mono text-sm font-bold ${glyphTone[lesson.tone]}`}
          >
            {lesson.glyph}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold">{lesson.title}</p>
            <p className="truncate text-sm text-muted">{lesson.course}</p>
          </div>
        </div>
        <p className="hidden text-sm md:block">
          Attempt {latest.attempt} · {latest.date.split(',')[0]}
        </p>
        <div className="hidden items-center gap-3 md:flex">
          <ScorePill score={latest.score} total={latest.total} />
          <StatusLabel passed={passed} />
        </div>
        <div className="hidden justify-end md:flex">
          <Button variant="secondary" size="sm" onClick={onToggle} className="w-32">
            {open ? 'Hide attempts' : 'View attempts'}
          </Button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            className="overflow-hidden bg-subtle/30"
          >
            <div className="space-y-2 px-4 py-4 md:px-14">
              {lesson.attempts.map((a) => (
                <div
                  key={a.attempt}
                  className="flex items-center justify-between rounded-xl bg-white px-4 py-3 text-sm shadow-sm ring-1 ring-line"
                >
                  <div>
                    <span className="font-semibold">Attempt {a.attempt}</span>
                    <span className="text-muted"> · {a.date}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <ScorePill score={a.score} total={a.total} />
                    <ButtonLink to={`/theory-dojo/puzzle?lesson=${lesson.id}`} variant="ghost" size="sm">
                      Retry
                    </ButtonLink>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
