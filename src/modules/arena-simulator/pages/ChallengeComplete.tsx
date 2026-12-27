import React from 'react';
import { Navigate } from 'react-router-dom';
import { AwardIcon, CheckIcon, CircleCheckIcon, ClockIcon, HeartIcon, LightbulbIcon, StarIcon } from 'lucide-react';
import { useArena } from '../hooks/useArena';
import { useChallenge } from '../hooks/useChallenge';
import { ResultCard } from '../components/ResultCard';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { CountUp } from '../components/ui/CountUp';
import { Reveal } from '../../../components/ui/Reveal';
import { MAX_LIVES, formatClock } from '../utils/arena';

export function ChallengeComplete() {
  const challenge = useChallenge();
  const { lastRun, profile } = useArena();
  if (!challenge || !lastRun || lastRun.challengeId !== challenge.id) return <Navigate to="/arena" replace />;

  const isPractice = Boolean(lastRun.practiceMode || lastRun.xpEarned === 0);
  const practiceReason =
    'Challenge completed successfully! No additional XP was awarded because this challenge is no longer eligible for rewards.';

  const stats = [
    {
      icon: StarIcon,
      value: <CountUp value={lastRun.xpEarned} prefix={isPractice ? '' : '+'} suffix=" XP" />,
      label: isPractice
        ? 'Practice Mode (0 XP)'
        : lastRun.baseXP !== undefined
          ? `${lastRun.baseXP} base + ${lastRun.timeBonus ?? 0} time + ${lastRun.livesBonus ?? 0} lives`
          : 'earned',
      tone: 'bg-brand-50 text-brand-600',
    },
    { icon: ClockIcon, value: formatClock(lastRun.timeTakenMs), label: 'Time taken', tone: 'bg-brand-50 text-brand-600' },
    { icon: HeartIcon, value: `${lastRun.livesLeft}/${MAX_LIVES}`, label: 'Lives remaining', tone: 'bg-ok-50 text-ok-600' },
  ];

  return (
    <div>
      <ResultCard
        tone="ok"
        icon={CheckIcon}
        solidIcon
        maxWidth="max-w-4xl"
        title="Challenge Completed"
        subtitle={`Nice work, ${profile.firstName}. You fixed ${challenge.title}.`}
      >
        <div className="grid gap-4 sm:grid-cols-3">
          {stats.map((s, i) => (
            <Reveal key={s.label} delay={i * 0.05}>
              <div className="flex items-center gap-4 rounded-2xl border border-line p-5">
                <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full ${s.tone}`}>
                  <s.icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-mono text-2xl font-bold text-ink">{s.value}</p>
                  <p className="text-xs text-muted">{s.label}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>

        {isPractice && (
          <Reveal delay={0.07}>
            <div className="rounded-2xl border border-warn-200 bg-warn-50 px-5 py-4 text-sm text-ink">
              {practiceReason}
            </div>
          </Reveal>
        )}

        {lastRun.newlyGrantedBadges && lastRun.newlyGrantedBadges.length > 0 && (
          <Reveal delay={0.08}>
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-warn-200 bg-warn-50 px-5 py-4">
              <AwardIcon className="h-5 w-5 text-warn-600" aria-hidden="true" />
              <span className="font-semibold text-ink">New badge unlocked:</span>
              {lastRun.newlyGrantedBadges.map(key => (
                <Badge key={key} tone="warn">
                  {key}
                </Badge>
              ))}
            </div>
          </Reveal>
        )}

        <Reveal delay={0.1}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-ok-100 bg-ok-50 px-5 py-4">
            <CircleCheckIcon className="h-6 w-6 fill-ok-600 text-white" aria-hidden="true" />
            <span className="font-semibold text-ok-700">All checks passed</span>
            <span className="text-ok-700/80" aria-hidden="true">
              •
            </span>
            <span className="text-ok-700">{challenge.checkMessage}</span>
          </div>
        </Reveal>

        <Reveal delay={0.15}>
          <div className="flex items-center gap-4 rounded-2xl border border-brand-100 bg-brand-50/70 p-5">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-100 text-brand-600">
              <LightbulbIcon className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">Learning insight</p>
              <p className="mt-1 text-[15px] text-ink">{challenge.insight}</p>
            </div>
          </div>
        </Reveal>

        <div className="grid gap-3 pt-2 sm:grid-cols-2">
          <Button to="/arena/next" size="lg" arrow>
            Next Challenge
          </Button>
          <Button to="/leaderboard" variant="neutral" size="lg">
            View Leaderboard
          </Button>
        </div>
      </ResultCard>
    </div>
  );
}
