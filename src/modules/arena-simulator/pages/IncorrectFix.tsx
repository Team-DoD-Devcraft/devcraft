import { Navigate, useNavigate } from 'react-router-dom';
import { ClockIcon, InfoIcon, XIcon } from 'lucide-react';
import { useArena } from '../hooks/useArena';
import { useChallenge } from '../hooks/useChallenge';
import { useCountdown } from '../hooks/useCountdown';
import { ResultCard } from '../components/ResultCard';
import { Button } from '../components/ui/Button';
import { Badge, DifficultyBadge, SampleBadge } from '../components/ui/Badge';
import { Hearts } from '../components/ui/Hearts';
import { Reveal } from '../../../components/ui/Reveal';
import { MAX_LIVES, formatClock } from '../utils/arena';

export function IncorrectFix() {
  const challenge = useChallenge();
  const { attempt, resumeAttempt } = useArena();
  const navigate = useNavigate();
  const running = attempt && challenge && attempt.challengeId === challenge.id && attempt.status === 'incorrect';
  const remaining = useCountdown(running ? attempt.deadline : null);
  if (!challenge) return <Navigate to="/arena" replace />;
  if (!running) return <Navigate to={`/arena/${challenge.id}`} replace />;

  const { failure } = challenge;

  return (
    <div>
      <div className="mb-6 flex flex-col items-center text-center">
        <SampleBadge />
        <p className="mt-3 text-2xl font-bold text-ink">{challenge.title}</p>
        <div className="mt-2 flex gap-2">
          <Badge tone={challenge.tech === 'React' ? 'react' : 'ok'}>{challenge.tech}</Badge>
          <DifficultyBadge difficulty={challenge.difficulty} />
          <Badge tone="brand" mono>
            {challenge.xp} XP
          </Badge>
        </div>
      </div>

      <ResultCard tone="bad" icon={XIcon} solidIcon title="Incorrect Fix">
        <Reveal>
          <p role="alert" className="rounded-xl border border-bad-100 bg-bad-50 px-4 py-3 text-center font-medium text-bad-700">
            {failure.message}
          </p>
        </Reveal>

        <Reveal delay={0.05}>
          <div className="rounded-2xl border border-line bg-canvas/60 p-5">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">Test output</p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2 sm:divide-x sm:divide-line">
              <div>
                <p className="text-sm text-muted">{failure.expectedLabel}</p>
                <p className="mt-1 font-mono text-2xl font-bold text-ok-700">{failure.expectedValue}</p>
              </div>
              <div className="sm:pl-6">
                <p className="text-sm text-muted">Actual result</p>
                <p className="mt-1 font-mono text-2xl font-bold text-bad-600">{failure.actualValue}</p>
              </div>
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.1}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-line p-5">
              <p className="text-sm text-muted">Lives remaining</p>
              <div className="mt-2 flex items-center gap-4">
                <Hearts left={attempt.livesLeft} />
                <span className="font-semibold text-ink">
                  {attempt.livesLeft} of {MAX_LIVES}
                </span>
              </div>
            </div>
            <div className="rounded-2xl border border-line p-5">
              <p className="text-sm text-muted">Time remaining</p>
              <p className="mt-2 flex items-center gap-3 text-lg font-semibold text-ink">
                <ClockIcon className="h-6 w-6 text-brand-600" aria-hidden="true" />
                <span className="font-mono tabular-nums">{formatClock(remaining)}</span> remaining
              </p>
            </div>
          </div>
        </Reveal>

        <div className="flex items-center gap-3 rounded-xl bg-brand-50 px-4 py-3.5 text-sm text-ink-soft">
          <InfoIcon className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
          One life used. You can revise your code and submit again.
        </div>

        <div className="grid gap-3 pt-2 sm:grid-cols-2">
          <Button onClick={resumeAttempt} size="lg">
            Try Again
          </Button>
          <Button
            onClick={() => { resumeAttempt(); navigate(`/arena/${challenge.id}/session`, { state: { hint: true }, replace: true }); }}
            variant="outline"
            size="lg">

            View Hint
          </Button>
        </div>
      </ResultCard>
    </div>);

}