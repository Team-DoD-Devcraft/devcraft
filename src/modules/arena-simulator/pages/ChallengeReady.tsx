import React from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ClockIcon, HeartIcon, StarIcon } from 'lucide-react';
import { useArena } from '../hooks/useArena';
import { useChallenge } from '../hooks/useChallenge';
import { Button } from '../components/ui/Button';
import { Badge, DifficultyBadge, SampleBadge } from '../components/ui/Badge';
import { TechMark } from '../components/ui/TechMark';
import { Reveal } from '../../../components/ui/Reveal';
import { MAX_LIVES } from '../utils/arena';

const steps = [
'Inspect the provided code to understand the issue.',
'Make the necessary changes to fix the bug.',
'Submit your fix. Each incorrect submission costs 1 life.'];


export function ChallengeReady() {
  const challenge = useChallenge();
  const { startAttempt } = useArena();
  const navigate = useNavigate();
  if (!challenge) return <Navigate to="/arena" replace />;

  const begin = () => {
    startAttempt(challenge.id);
    navigate(`/arena/${challenge.id}/session`);
  };

  const rules = [
  { icon: HeartIcon, tone: 'bg-bad-50 text-bad-500', title: `${MAX_LIVES} lives`, text: 'Each incorrect submission costs 1 life.' },
  { icon: ClockIcon, tone: 'bg-brand-50 text-brand-600', title: `${challenge.minutes}:00 time limit`, text: `Complete the challenge within ${challenge.minutes} minutes.` },
  { icon: StarIcon, tone: 'bg-warn-50 text-warn-500', title: `${challenge.xp} XP reward`, text: `Earn ${challenge.xp} XP for solving this challenge.` }];


  return (
    <div>
      <div className="flex items-center justify-between">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm">
          <Link to="/arena" className="text-muted hover:text-brand-700">
            Arena
          </Link>
          <span className="text-muted">/</span>
          <span className="font-semibold text-ink">{challenge.title}</span>
        </nav>
        <SampleBadge />
      </div>

      <Reveal className="mt-8">
        <section className="mx-auto max-w-3xl rounded-3xl border border-line bg-white/95 p-6 shadow-card backdrop-blur-sm sm:p-9">
          <div className="flex items-center gap-5 border-b border-line pb-6">
            <TechMark tech={challenge.tech} size="lg" />
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">Ready to debug?</p>
              <h2 className="mt-1 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{challenge.title}</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge tone={challenge.tech === 'React' ? 'react' : 'ok'}>{challenge.tech}</Badge>
                <DifficultyBadge difficulty={challenge.difficulty} />
                <Badge tone="warn" mono>
                  {challenge.xp} XP
                </Badge>
              </div>
            </div>
          </div>

          <p className="mt-6 max-w-xl text-xl font-medium leading-snug text-ink">{challenge.problem}</p>

          <div className="mt-6 grid divide-y divide-line rounded-2xl border border-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {rules.map(({ icon: Icon, tone, title, text }) =>
            <div key={title} className="flex gap-3 p-4">
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${tone}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-bold text-ink">{title}</p>
                  <p className="mt-0.5 text-sm leading-snug text-muted">{text}</p>
                </div>
              </div>
            )}
          </div>

          <div className="mt-7 border-t border-line pt-6">
            <h3 className="text-lg font-bold text-ink">How it works</h3>
            <ol className="relative mt-4 space-y-4">
              <span aria-hidden="true" className="absolute bottom-4 left-[17px] top-4 w-px bg-brand-100" />
              {steps.map((s, i) =>
              <li key={s} className="relative flex items-center gap-4">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 font-mono text-sm font-bold text-brand-700 ring-4 ring-white">
                    {i + 1}
                  </span>
                  <span className="text-[15px] text-ink-soft">{s}</span>
                </li>
              )}
            </ol>
          </div>

          <div className="mt-8 space-y-3">
            <Button onClick={begin} size="lg" fullWidth>
              Start Challenge
            </Button>
            <Button to="/arena" variant="neutral" size="lg" fullWidth>
              Back to Arena
            </Button>
          </div>
          <p className="mt-4 text-center text-sm text-muted">Your timer starts when you select Start Challenge.</p>
        </section>
      </Reveal>
    </div>);

}