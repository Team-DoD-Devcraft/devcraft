import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon, ChartNoAxesColumnIcon, CircleCheckIcon, HouseIcon, StarIcon, TrophyIcon } from 'lucide-react';
import { useArena } from '../hooks/useArena';
import { challenges } from '../data/challenges';
import { Button } from '../components/ui/Button';
import { Badge, DifficultyBadge, SampleBadge } from '../components/ui/Badge';
import { CountUp } from '../components/ui/CountUp';
import { LevelBar } from '../components/ui/LevelProgress';
import { Reveal } from '../../../components/ui/Reveal';
import { StatTile } from '../components/ui/StatTile';
import { TechMark } from '../components/ui/TechMark';
import { levelInfo } from '../utils/arena';

export function ArenaAfterCompletion() {
  const { profile, lastRun, completedIds } = useArena();
  const info = levelInfo(profile.totalXp);
  const solved = lastRun ? challenges.find((c) => c.id === lastRun.challengeId) : undefined;
  const next = challenges.find((c) => !completedIds.includes(c.id));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-4xl font-extrabold tracking-tight text-ink">Your next step starts here</h2>
          {solved && lastRun &&
          <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-ok-100 bg-ok-50 px-3 py-1.5 text-sm font-semibold text-ok-700">
              <CircleCheckIcon className="h-4 w-4 fill-ok-600 text-white" aria-hidden="true" />
              {solved.title} completed
              {lastRun.xpEarned > 0 && <span className="font-mono">• +{lastRun.xpEarned} XP added</span>}
            </p>
          }
          <p className="mt-3 text-muted">
            {solved ?
            `Great job, ${profile.firstName}! You fixed the bug${lastRun?.xpEarned ? ` and earned ${lastRun.xpEarned} XP` : ''}. Keep going to strengthen your skills.` :
            'Keep solving challenges to strengthen your debugging skills.'}
          </p>
        </div>
        <SampleBadge />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Reveal>
          <StatTile icon={StarIcon} label="Total XP" value={<CountUp value={profile.totalXp} />} />
        </Reveal>
        <Reveal delay={0.05}>
          <StatTile icon={ChartNoAxesColumnIcon} label="Global rank" value={`#${profile.rank}`} />
        </Reveal>
        <Reveal delay={0.1}>
          <StatTile icon={TrophyIcon} label="Challenges solved" value={<CountUp value={profile.solved} />} />
        </Reveal>
      </div>

      <Reveal>
        <section className="grid items-center gap-6 rounded-3xl border border-line bg-white/95 p-6 shadow-card backdrop-blur-sm sm:p-7 md:grid-cols-[1fr_auto]">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="flex items-center gap-2 text-xl font-bold text-ink">
                Level {info.level}
                <ArrowRightIcon className="h-5 w-5" aria-hidden="true" />
                Level {info.next}
              </p>
              <p className="font-mono font-semibold text-ink">
                {info.into} / {info.needed} XP
              </p>
            </div>
            <div className="mt-1 flex flex-wrap justify-between gap-2 text-sm text-muted">
              <span>Keep solving challenges to reach the next level.</span>
              <span>{info.percent}% complete</span>
            </div>
            <div className="mt-4">
              <LevelBar xp={profile.totalXp} />
            </div>
          </div>
          <div className="rounded-2xl bg-brand-50 px-8 py-5 text-center md:border-l md:border-line">
            <p className="font-mono text-2xl font-bold text-brand-700">{info.remaining} XP</p>
            <p className="text-sm text-muted">to next level</p>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="rounded-3xl border border-line bg-white/95 p-6 shadow-card backdrop-blur-sm sm:p-7">
          <h3 className="text-2xl font-bold tracking-tight text-ink">Keep building your debugging skills</h3>
          <p className="mt-1 text-muted">
            {next ? 'Choose another challenge to practise a new concept.' : 'You have cleared every challenge in the arena. New ones land soon.'}
          </p>
          {next &&
          <Link
            to={`/arena/${next.id}`}
            className="group mt-6 flex flex-col gap-4 rounded-2xl border border-line p-5 transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift sm:flex-row sm:items-center">

              <TechMark tech={next.tech} />
              <div className="flex-1">
                <p className="text-lg font-bold text-ink">{next.title}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Badge tone={next.tech === 'React' ? 'react' : 'ok'}>{next.tech}</Badge>
                  <DifficultyBadge difficulty={next.difficulty} />
                  <Badge tone="brand" mono>
                    {next.xp} XP
                  </Badge>
                  <Badge>{next.minutes} min</Badge>
                </div>
                <p className="mt-2 max-w-xl text-sm text-muted">{next.summary}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold text-brand-700">
                Choose Challenge
                <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1" aria-hidden="true" />
              </span>
            </Link>
          }
        </section>
      </Reveal>

      <div className="flex flex-wrap gap-3">
        <Button to="/leaderboard" size="lg" icon={<TrophyIcon className="h-5 w-5" aria-hidden="true" />}>
          View Leaderboard
        </Button>
        <Button to="/arena" variant="neutral" size="lg" icon={<HouseIcon className="h-5 w-5" aria-hidden="true" />}>
          Back to Arena
        </Button>
      </div>
    </div>);

}