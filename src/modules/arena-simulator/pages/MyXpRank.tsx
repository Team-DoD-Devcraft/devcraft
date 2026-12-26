import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircleIcon, ArrowRightIcon, AwardIcon, BookOpenIcon, CheckIcon, FlameIcon, StarIcon, TrophyIcon, type LucideIcon } from 'lucide-react';
import { useArena } from '../hooks/useArena';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { CountUp } from '../components/ui/CountUp';
import { LevelBar } from '../components/ui/LevelProgress';
import { Reveal } from '../../../components/ui/Reveal';
import { StatTile } from '../components/ui/StatTile';
import { levelInfo } from '../utils/arena';

interface Achievement {
  id: string;
  icon: LucideIcon;
  iconClass: string;
  title: string;
  detail: string;
  tag: React.ReactNode;
}

export function MyXpRank() {
  const { profile, badges, xpHistory, authRequired, authError } = useArena();
  const info = levelInfo(profile.totalXp);
  const displayLabel =
    profile.username ||
    (profile.fullName && profile.fullName !== 'Arena Learner' ? profile.fullName : 'Learner');

  const badgeAchievements: Achievement[] = badges
    .filter(b => b.earned)
    .map(b => ({
      id: `badge-${b.badgeKey}`,
      icon: AwardIcon,
      iconClass: 'bg-warn-50 text-warn-600',
      title: `${b.badgeName} badge`,
      detail: `Solved ${b.threshold} distinct Arena challenge${b.threshold === 1 ? '' : 's'}`,
      tag: <Badge tone="warn">Badge</Badge>,
    }));

  const streakAchievements: Achievement[] = profile.streakMilestones.map(days => ({
    id: `streak-${days}`,
    icon: FlameIcon,
    iconClass: 'bg-brand-50 text-brand-600',
    title: `${days}-day Dojo streak bonus`,
    detail: `Verified ${days}-day consistency milestone`,
    tag: <Badge tone="brand" mono>+50 XP</Badge>,
  }));

  const xpAchievements: Achievement[] = xpHistory.slice(0, 10).map(ev => ({
    id: ev.id,
    icon: CheckIcon,
    iconClass: ev.amount >= 0 ? 'bg-ok-50 text-ok-600' : 'bg-bad-50 text-bad-600',
    title: ev.challengeSlug ? `${ev.challengeSlug} (${ev.sourceType})` : ev.sourceType,
    detail: new Date(ev.awardedAt).toLocaleDateString(),
    tag: (
      <Badge tone={ev.amount >= 0 ? 'ok' : 'bad'} mono>
        {ev.amount >= 0 ? `+${ev.amount}` : ev.amount} XP
      </Badge>
    ),
  }));

  const achievements = [...badgeAchievements, ...streakAchievements, ...xpAchievements];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-4xl font-extrabold tracking-tight text-ink">My XP and Rank</h2>
          <p className="mt-2 text-lg text-muted">Track your progress, see your badges, and keep climbing.</p>
        </div>
        {profile.username && (
          <Badge tone="neutral" mono>
            @{profile.username}
          </Badge>
        )}
      </div>

      {authRequired && (
        <div role="alert" className="flex items-center gap-3 rounded-2xl border border-warn-200 bg-warn-50 px-5 py-4 text-sm text-ink">
          <AlertCircleIcon className="h-5 w-5 shrink-0 text-warn-600" aria-hidden="true" />
          <span>{authError ?? 'Sign in to DevCraft to view your XP history and rank.'}</span>
        </div>
      )}

      <Reveal>
        <section className="grid items-center gap-6 rounded-3xl border border-line bg-white/95 p-6 shadow-card backdrop-blur-sm sm:p-8 md:grid-cols-[auto_1fr]">
          <div className="flex items-center gap-5 md:border-r md:border-line md:pr-10">
            <Avatar name={displayLabel} size="xl" />
            <div>
              <p className="text-2xl font-bold text-ink">{displayLabel}</p>
              <p className="mt-1 font-mono text-muted">Level {info.level}</p>
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-xl font-bold text-ink">
                <span className="font-mono">
                  {info.into} / {info.needed} XP
                </span>{' '}
                toward Level {info.next}
              </p>
              <p className="text-sm text-muted">{info.remaining} XP to next level</p>
            </div>
            <div className="mt-4">
              <LevelBar xp={profile.totalXp} />
            </div>
            <p className="mt-2 text-sm text-muted">{info.percent}% complete</p>
          </div>
        </section>
      </Reveal>

      <div className="grid gap-4 sm:grid-cols-3">
        <Reveal>
          <StatTile icon={StarIcon} label="Total XP" value={<CountUp value={profile.totalXp} />} />
        </Reveal>
        <Reveal delay={0.05}>
          <StatTile icon={BookOpenIcon} label="Challenges solved" value={<CountUp value={profile.solved} />} />
        </Reveal>
        <Reveal delay={0.1}>
          <StatTile icon={TrophyIcon} label="Global rank (24h snapshot)" value={profile.rank ? `#${profile.rank}` : 'Unranked'} />
        </Reveal>
      </div>

      <Reveal>
        <section className="rounded-3xl border border-line bg-white/95 p-6 shadow-card backdrop-blur-sm sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-2xl font-bold tracking-tight text-ink">Recent achievements & XP ledger</h3>
              <p className="mt-1 text-muted">Your verified badges, streak milestones, and recent XP awards.</p>
            </div>
            <Link to="/leaderboard" className="group inline-flex items-center gap-1.5 font-semibold text-brand-700">
              View Leaderboard
              <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>
          {achievements.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-line bg-canvas/50 p-6 text-sm text-muted">
              No XP awards or badges recorded yet. Solve your first Arena challenge to earn XP and unlock First Fix.
            </p>
          ) : (
            <ul className="mt-6 divide-y divide-line rounded-2xl border border-line">
              {achievements.map((a, i) => (
                <motion.li
                  key={a.id}
                  initial={{ opacity: 0, x: -8 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1], delay: Math.min(i, 10) * 0.04 }}
                  className="flex items-center gap-4 p-4"
                >
                  <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full ${a.iconClass}`}>
                    <a.icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-ink">{a.title}</p>
                    <p className="text-sm text-muted">{a.detail}</p>
                  </div>
                  {a.tag}
                </motion.li>
              ))}
            </ul>
          )}
        </section>
      </Reveal>
    </div>
  );
}
