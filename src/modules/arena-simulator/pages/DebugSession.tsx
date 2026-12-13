import React, { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeftIcon, ArrowRightIcon, ClockIcon, LightbulbIcon, LoaderCircleIcon } from 'lucide-react';
import { useArena } from '../hooks/useArena';
import { useChallenge } from '../hooks/useChallenge';
import { useCountdown } from '../hooks/useCountdown';
import { CodeEditor } from '../components/CodeEditor';
import { Button } from '../components/ui/Button';
import { Badge, DifficultyBadge, SampleBadge } from '../components/ui/Badge';
import { Hearts } from '../components/ui/Hearts';
import { MAX_LIVES, formatClock } from '../utils/arena';

export function DebugSession() {
  const challenge = useChallenge();
  const { attempt, updateCode, resetCode, submitFix } = useArena();

  const active = attempt && challenge && attempt.challengeId === challenge.id && attempt.status === 'running';
  const remaining = useCountdown(active ? attempt.deadline : null);
  const location = useLocation();
  const [hintOpen, setHintOpen] = useState(() => Boolean((location.state as {hint?: boolean;} | null)?.hint));
  const [checking, setChecking] = useState(false);
  const pending = useRef<number | null>(null);
  useEffect(() => () => {
    if (pending.current !== null) window.clearTimeout(pending.current);
  }, []);

  if (!challenge) return <Navigate to="/arena" replace />;
  if (!active) return <Navigate to={`/arena/${challenge.id}`} replace />;

  const dirty = attempt.code !== challenge.code;
  const urgent = remaining < 60_000;

  const onSubmit = () => {
    if (pending.current !== null) return;
    setChecking(true);
    pending.current = window.setTimeout(submitFix, 650);
  };

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <SampleBadge />
      </div>

      <section className="grid gap-5 rounded-2xl border border-line bg-white/95 p-5 shadow-card backdrop-blur-sm sm:p-6 lg:grid-cols-[1fr_auto_auto] lg:items-center">
        <div>
          <Link to="/arena" className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-brand-700">
            <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
            Back to challenges
          </Link>
          <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{challenge.title}</h2>
          <div className="mt-3 flex gap-2">
            <Badge tone={challenge.tech === 'React' ? 'react' : 'ok'}>{challenge.tech}</Badge>
            <DifficultyBadge difficulty={challenge.difficulty} />
          </div>
        </div>
        <div className="flex items-center gap-3 border-line lg:border-l lg:px-8" aria-live="polite">
          <ClockIcon className={`h-9 w-9 ${urgent ? 'text-bad-500' : 'text-brand-600'}`} aria-hidden="true" />
          <div>
            <p className="text-sm text-muted">Time remaining</p>
            <p className={`font-mono text-3xl font-bold tabular-nums ${urgent ? 'text-bad-600' : 'text-ink'}`}>{formatClock(remaining)}</p>
          </div>
        </div>
        <div className="flex items-center gap-4 border-line lg:border-l lg:pl-8">
          <div>
            <p className="mb-1 text-sm text-muted">Lives</p>
            <Hearts left={attempt.livesLeft} />
          </div>
          <span className="font-mono text-xl font-semibold text-ink-soft">
            {attempt.livesLeft} / {MAX_LIVES}
          </span>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <section aria-label="Code editor" className="rounded-2xl border border-line bg-white/95 p-4 shadow-card backdrop-blur-sm">
          <CodeEditor
            value={attempt.code}
            onChange={updateCode}
            onReset={resetCode}
            fileName={challenge.fileName}
            language={challenge.language}
            dirty={dirty} readOnly={checking} />

        </section>

        <aside className="flex flex-col gap-5">
          <section className="rounded-2xl border border-line bg-white/95 p-6 shadow-card backdrop-blur-sm">
            <h3 className="text-xl font-bold text-ink">Problem</h3>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">{challenge.shortProblem}</p>
            <div className="mt-5 border-t border-line pt-5">
              <p className="text-sm font-semibold text-ink">Expected behavior</p>
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-canvas px-4 py-3 font-mono text-sm text-ink">
                {challenge.expected.map((e, i) =>
                e === '→' || e === '·' ?
                <ArrowRightIcon key={i} className="h-3.5 w-3.5 text-muted" aria-hidden="true" /> :

                <span key={i}>{e}</span>

                )}
              </div>
            </div>
          </section>

          <section className="flex flex-1 flex-col rounded-2xl border border-line bg-white/95 p-5 shadow-card backdrop-blur-sm">
            <AnimatePresence initial={false}>
              {hintOpen &&
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                className="overflow-hidden">

                  <div className="mb-4 flex gap-3 rounded-xl bg-brand-50 p-4">
                    <LightbulbIcon className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                    <div>
                      <p className="font-semibold text-ink">Hint</p>
                      <p className="mt-1 text-sm leading-relaxed text-ink-soft">{challenge.hint}</p>
                    </div>
                  </div>
                </motion.div>
              }
            </AnimatePresence>
            <div className="mt-auto space-y-3">
              <Button
                onClick={onSubmit}
                size="lg"
                fullWidth
                disabled={checking}
                icon={checking ? <LoaderCircleIcon className="h-4 w-4 animate-spin" aria-hidden="true" /> : undefined}>

                {checking ? 'Running checks…' : 'Submit Fix'}
              </Button>
              <Button onClick={() => setHintOpen((o) => !o)} variant="neutral" size="lg" fullWidth>
                {hintOpen ? 'Hide Hint' : 'View Hint'}
              </Button>
            </div>
            <p className="mt-4 flex items-center gap-2 text-sm text-muted">
              <span className={`h-2 w-2 rounded-full ${dirty ? 'bg-warn-500' : 'bg-muted/50'}`} aria-hidden="true" />
              {dirty ? 'Changes not submitted' : 'No changes yet'}
            </p>
          </section>
        </aside>
      </div>
    </div>);

}