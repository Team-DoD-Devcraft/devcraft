import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ClockIcon, HeartIcon, LightbulbIcon, StarIcon } from 'lucide-react';
import { useArena } from '../hooks/useArena';
import { useChallenge } from '../hooks/useChallenge';
import { ResultCard } from '../components/ResultCard';
import { ChallengeSummaryRow } from '../components/ChallengeSummaryRow';
import { Button } from '../components/ui/Button';
import { Reveal } from '../../../components/ui/Reveal';
import { MAX_LIVES } from '../utils/arena';

export function TimeExpired() {
  const challenge = useChallenge();
  const { attempt, startAttempt, actionError } = useArena();
  const navigate = useNavigate();
  const [retrying, setRetrying] = useState(false);

  if (!challenge) return <Navigate to="/arena" replace />;

  const livesUnused = attempt && attempt.challengeId === challenge.id ? attempt.livesLeft : MAX_LIVES;

  const retry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      const started = await startAttempt(challenge.id);
      if (started) {
        navigate(`/arena/${challenge.id}/session`);
      }
    } finally {
      setRetrying(false);
    }
  };

  const stats = [
    { icon: ClockIcon, iconClass: 'text-warn-500', value: '00:00', label: 'Time remaining' },
    { icon: HeartIcon, iconClass: 'text-muted', value: `${livesUnused} / ${MAX_LIVES}`, label: 'Lives unused' },
    { icon: StarIcon, iconClass: 'text-muted', value: '0 XP', label: 'Earned this attempt' },
  ];

  return (
    <ResultCard
      tone="warn"
      icon={ClockIcon}
      title="Time Expired"
      subtitle="The timer reached 00:00 before the bug was fixed."
    >
      {actionError && (
        <p role="alert" className="rounded-xl border border-bad-200 bg-bad-50 px-4 py-3 text-sm text-bad-700">
          {actionError}
        </p>
      )}

      <Reveal>
        <div className="rounded-2xl border border-line p-5">
          <ChallengeSummaryRow challenge={challenge} />
          <div className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-3 sm:divide-x sm:divide-line">
            {stats.map(({ icon: Icon, iconClass, value, label }) => (
              <div key={label} className="flex items-center gap-3 sm:justify-center">
                <Icon className={`h-7 w-7 ${iconClass}`} aria-hidden="true" />
                <div>
                  <p className="font-mono text-lg font-bold text-ink">{value}</p>
                  <p className="text-sm text-muted">{label}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Reveal>

      <p className="text-center text-muted">This attempt has ended. Start a new attempt when you are ready.</p>

      <div className="grid gap-3 sm:grid-cols-2">
        <Button onClick={() => void retry()} size="lg" disabled={retrying}>
          {retrying ? 'Starting…' : 'Try Again'}
        </Button>
        <Button to="/arena" variant="neutral" size="lg">
          Back to Launchpad
        </Button>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50/70 p-4">
        <LightbulbIcon className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
        <div>
          <p className="font-semibold text-brand-700">Debugging tip</p>
          <p className="mt-0.5 text-sm text-ink-soft">{challenge.tip}</p>
        </div>
      </div>
    </ResultCard>
  );
}
