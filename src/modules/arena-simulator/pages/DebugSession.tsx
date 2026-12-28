import React, { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeftIcon, ArrowRightIcon, ClockIcon, FlagIcon, LightbulbIcon, LoaderCircleIcon, TerminalIcon } from 'lucide-react';
import { useArena } from '../hooks/useArena';
import { useChallenge } from '../hooks/useChallenge';
import { useCountdown } from '../hooks/useCountdown';
import { CodeEditor } from '../components/CodeEditor';
import { Button } from '../components/ui/Button';
import { Badge, DifficultyBadge } from '../components/ui/Badge';
import { Hearts } from '../components/ui/Hearts';
import { MAX_LIVES, formatClock } from '../utils/arena';

export function DebugSession() {
  const challenge = useChallenge();
  const {
    attempt,
    submitting,
    actionError,
    updateCode,
    setActiveFilePath,
    resetCode,
    submitFix,
    surrenderAttempt,
  } = useArena();

  const active =
    attempt &&
    challenge &&
    attempt.challengeId === challenge.id &&
    (attempt.status === 'running' || attempt.status === 'pending');

  const remaining = useCountdown(active ? attempt.deadline : null);
  const location = useLocation();
  const [hintOpen, setHintOpen] = useState(() => {
    const stateHint = Boolean((location.state as { hint?: boolean } | null)?.hint);
    if (stateHint) return true;
    try {
      const pending = challenge && window.sessionStorage.getItem('arena_open_hint') === challenge.id;
      if (pending) {
        window.sessionStorage.removeItem('arena_open_hint');
        return true;
      }
    } catch {
      // ignore storage errors
    }
    return false;
  });
  const [surrendering, setSurrendering] = useState(false);

  if (!challenge) return <Navigate to="/arena" replace />;
  if (!active) return <Navigate to={`/arena/${challenge.id}`} replace />;

  const isPending = submitting || attempt.status === 'pending';
  const activePath = attempt.activeFilePath || challenge.fileName;
  const starterMatch = challenge.starterFiles.find(file => file.path === activePath);
  const dirty = (attempt.filesByPath[activePath] ?? attempt.code) !== (starterMatch?.content ?? challenge.code);
  const urgent = remaining < 60_000;
  const editablePaths = challenge.editablePaths.length ? challenge.editablePaths : Object.keys(attempt.filesByPath);

  const onSubmit = () => {
    if (isPending) return;
    void submitFix();
  };

  const onSurrender = async () => {
    if (isPending || surrendering) return;
    setSurrendering(true);
    try {
      await surrenderAttempt();
    } finally {
      setSurrendering(false);
    }
  };

  const terminalLogs = attempt.feedback?.diagnostics.terminalLogs.length
    ? attempt.feedback.diagnostics.terminalLogs
    : challenge.terminalLogs;
  const browserLogs = attempt.feedback?.diagnostics.browserLogs.length
    ? attempt.feedback.diagnostics.browserLogs
    : challenge.browserLogs;
  const compilerErrors = attempt.feedback?.diagnostics.compilerErrors ?? [];

  return (
    <div className="space-y-5">
      {actionError && (
        <div role="alert" className="rounded-xl border border-warn-200 bg-warn-50 px-4 py-3 text-sm text-ink">
          {actionError}
        </div>
      )}

      <section className="grid gap-5 rounded-2xl border border-line bg-white/95 p-5 shadow-card backdrop-blur-sm sm:p-6 lg:grid-cols-[1fr_auto_auto] lg:items-center">
        <div>
          <Link to="/arena" className="inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-brand-700">
            <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
            Back to challenges
          </Link>
          <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">{challenge.title}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge tone={challenge.tech === 'React' ? 'react' : 'ok'}>{challenge.tech}</Badge>
            <DifficultyBadge difficulty={challenge.difficulty} />
            {attempt.practiceMode && (
              <Badge tone="warn" mono>
                Practice Mode (0 XP)
              </Badge>
            )}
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
        <div className="space-y-4">
          {editablePaths.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {editablePaths.map(filePath => (
                <button
                  key={filePath}
                  type="button"
                  onClick={() => setActiveFilePath(filePath)}
                  className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition-colors ${
                    filePath === activePath
                      ? 'bg-brand-600 text-white'
                      : 'border border-line bg-white text-ink-soft hover:text-ink'
                  }`}
                >
                  {filePath}
                </button>
              ))}
            </div>
          )}

          <section aria-label="Code editor" className="rounded-2xl border border-line bg-white/95 p-4 shadow-card backdrop-blur-sm">
            <CodeEditor
              value={attempt.code}
              onChange={value => updateCode(value, activePath)}
              onReset={resetCode}
              fileName={activePath}
              language={challenge.language}
              dirty={dirty}
              readOnly={isPending}
            />
          </section>

          {(terminalLogs.length > 0 || browserLogs.length > 0 || compilerErrors.length > 0) && (
            <section className="rounded-2xl border border-line bg-navy-950 p-4 text-xs font-mono text-syntax-base shadow-card">
              <div className="flex items-center gap-2 text-syntax-com pb-2 border-b border-navy-700">
                <TerminalIcon className="h-4 w-4" aria-hidden="true" />
                <span>Simulated Terminal & Console Output</span>
              </div>
              <div className="mt-2 space-y-1 max-h-40 overflow-y-auto">
                {compilerErrors.map((line, i) => (
                  <p key={`ce-${i}`} className="text-bad-400">[compile] {line}</p>
                ))}
                {terminalLogs.map((line, i) => (
                  <p key={`term-${i}`} className="text-syntax-base">[terminal] {line}</p>
                ))}
                {browserLogs.map((line, i) => (
                  <p key={`br-${i}`} className="text-warn-300">[browser] {line}</p>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-5">
          <section className="rounded-2xl border border-line bg-white/95 p-6 shadow-card backdrop-blur-sm">
            <h3 className="text-xl font-bold text-ink">Problem</h3>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">{challenge.shortProblem}</p>
            {challenge.expected.length > 0 && (
              <div className="mt-5 border-t border-line pt-5">
                <p className="text-sm font-semibold text-ink">Expected behavior</p>
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-canvas px-4 py-3 font-mono text-sm text-ink">
                  {challenge.expected.map((e, i) =>
                    e === '→' || e === '·' ? (
                      <ArrowRightIcon key={i} className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                    ) : (
                      <span key={i}>{e}</span>
                    ),
                  )}
                </div>
              </div>
            )}
          </section>

          <section className="flex flex-1 flex-col rounded-2xl border border-line bg-white/95 p-5 shadow-card backdrop-blur-sm">
            <AnimatePresence initial={false}>
              {hintOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                  className="overflow-hidden"
                >
                  <div className="mb-4 flex gap-3 rounded-xl bg-brand-50 p-4">
                    <LightbulbIcon className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                    <div>
                      <p className="font-semibold text-ink">Hint</p>
                      <p className="mt-1 text-sm leading-relaxed text-ink-soft">{challenge.hint}</p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="mt-auto space-y-3">
              <Button
                onClick={onSubmit}
                size="lg"
                fullWidth
                disabled={isPending}
                icon={isPending ? <LoaderCircleIcon className="h-4 w-4 animate-spin" aria-hidden="true" /> : undefined}
              >
                {isPending ? 'Evaluating fix…' : 'Submit Fix'}
              </Button>
              <Button onClick={() => setHintOpen(o => !o)} variant="neutral" size="lg" fullWidth>
                {hintOpen ? 'Hide Hint' : 'View Hint'}
              </Button>
              <Button
                onClick={() => void onSurrender()}
                variant="outline"
                size="sm"
                fullWidth
                disabled={isPending || surrendering}
                icon={<FlagIcon className="h-4 w-4" aria-hidden="true" />}
              >
                {surrendering ? 'Surrendering…' : 'Surrender Session (0 XP)'}
              </Button>
            </div>
            <p className="mt-4 flex items-center gap-2 text-sm text-muted">
              <span className={`h-2 w-2 rounded-full ${dirty ? 'bg-warn-500' : 'bg-muted/50'}`} aria-hidden="true" />
              {dirty ? 'Changes not submitted' : 'No changes yet'}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
