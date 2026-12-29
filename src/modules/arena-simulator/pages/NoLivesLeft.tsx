import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowRightIcon, ClockIcon, HeartCrackIcon, HeartIcon, HexagonIcon, LightbulbIcon } from 'lucide-react';
import { useArena } from '../hooks/useArena';
import { useChallenge } from '../hooks/useChallenge';
import { ResultCard } from '../components/ResultCard';
import { Button } from '../components/ui/Button';
import { TechMark } from '../components/ui/TechMark';
import { Reveal } from '../../../components/ui/Reveal';
import { MAX_LIVES } from '../utils/arena';

export function NoLivesLeft() {
  const challenge = useChallenge();
  const { startAttempt, actionError } = useArena();
  const navigate = useNavigate();
  const [retrying, setRetrying] = useState(false);

  if (!challenge) return <Navigate to="/arena" replace />;

  const retry = async (hint = false) => {
    if (retrying) return;
    setRetrying(true);
    try {
      const started = await startAttempt(challenge.id);
      if (started) {
        navigate(`/arena/${challenge.id}/session`, { state: { hint } });
      }
    } finally {
      setRetrying(false);
    }
  };

  return (
    <ResultCard
      tone="bad"
      icon={HeartCrackIcon}
      title="No Lives Left"
      subtitle="You have used all three attempts for this challenge. You can continue practising, but this challenge is no longer eligible for XP rewards."
    >
      {actionError && (
        <p role="alert" className="rounded-xl border border-bad-200 bg-bad-50 px-4 py-3 text-sm text-bad-700">
          {actionError}
        </p>
      )}

      <Reveal>
        <div className="flex items-center gap-4 rounded-2xl border border-line p-4">
          <TechMark tech={challenge.tech} />
          <div className="flex-1">
            <p className="font-bold text-ink">{challenge.title}</p>
            <p className="text-sm text-muted">
              {challenge.tech} • {challenge.difficulty}
            </p>
          </div>
          <span className="font-mono font-semibold text-brand-700">{challenge.xp} XP</span>
        </div>
      </Reveal>

      <Reveal delay={0.05}>
        <div className="grid grid-cols-3 divide-x divide-line rounded-2xl border border-line py-4 text-center">
          <div>
            <p className="text-sm text-muted">Lives left</p>
            <div className="mt-2 flex justify-center gap-1" aria-label="0 lives left">
              {Array.from({ length: MAX_LIVES }).map((_, i) => (
                <HeartIcon key={i} className="h-5 w-5 text-bad-500/40" aria-hidden="true" />
              ))}
            </div>
            <p className="mt-1 font-mono text-sm text-muted">0 / {MAX_LIVES}</p>
          </div>
          <div>
            <p className="text-sm text-muted">Time limit</p>
            <p className="mt-2 flex items-center justify-center gap-2 font-mono text-lg font-semibold text-ink">
              <ClockIcon className="h-5 w-5 text-muted" aria-hidden="true" />
              {challenge.minutes}:00
            </p>
          </div>
          <div>
            <p className="text-sm text-muted">XP earned</p>
            <p className="mt-2 flex items-center justify-center gap-2 font-mono text-lg font-semibold text-ink">
              <HexagonIcon className="h-5 w-5 text-brand-600" aria-hidden="true" />0 XP
            </p>
          </div>
        </div>
      </Reveal>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-canvas/60 p-4">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-50 text-brand-600">
          <LightbulbIcon className="h-5 w-5" aria-hidden="true" />
        </span>
        <p className="flex-1 text-sm text-ink-soft">Review the hint, then come back with a fresh approach.</p>
        <button
          type="button"
          onClick={() => void retry(true)}
          disabled={retrying}
          className="group inline-flex items-center gap-1 text-sm font-semibold text-brand-700"
        >
          View Hint
          <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-3 pt-2">
        <Button onClick={() => void retry(false)} size="lg" fullWidth disabled={retrying}>
          {retrying ? 'Starting new session…' : 'Try Again'}
        </Button>
        <Button to="/arena" variant="neutral" size="lg" fullWidth>
          Back to Launchpad
        </Button>
      </div>
      <p className="text-center text-sm text-muted">
        A new attempt starts with {MAX_LIVES} lives and a {challenge.minutes}-minute server timer.
      </p>
    </ResultCard>
  );
}
