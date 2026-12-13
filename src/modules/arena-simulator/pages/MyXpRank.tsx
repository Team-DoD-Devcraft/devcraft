import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRightIcon, BookOpenIcon, CheckIcon, FlagIcon, StarIcon, TrendingUpIcon, TrophyIcon, type LucideIcon } from "lucide-react";
import { useArena } from "../hooks/useArena";
import { challenges } from "../data/challenges";
import { Avatar } from "../components/ui/Avatar";
import { Badge, SampleBadge } from "../components/ui/Badge";
import { CountUp } from "../components/ui/CountUp";
import { LevelBar } from "../components/ui/LevelProgress";
import { Reveal } from "../../../components/ui/Reveal";
import { StatTile } from "../components/ui/StatTile";
import { levelInfo } from "../utils/arena";
interface Achievement {
  id: string;
  icon: LucideIcon;
  iconClass: string;
  title: string;
  detail: string;
  tag: React.ReactNode;
}
export function MyXpRank() {
  const {
    profile,
    completedIds
  } = useArena();
  const info = levelInfo(profile.totalXp);
  const solvedAchievements: Achievement[] = completedIds.map((id) => challenges.find((c) => c.id === id)).filter((c): c is NonNullable<typeof c> => Boolean(c)).reverse().map((c) => ({
    id: c.id,
    icon: CheckIcon,
    iconClass: 'bg-ok-50 text-ok-600',
    title: `${c.title.replace(/ Bug$/, '')} fixed`,
    detail: `${c.title} completed • +${c.xp} XP`,
    tag: <Badge tone="ok" mono>+{c.xp} XP</Badge>
  }));
  const achievements: Achievement[] = [...solvedAchievements, {
    id: 'practise',
    icon: FlagIcon,
    iconClass: 'bg-brand-50 text-brand-600',
    title: 'Keep practising',
    detail: `${profile.solved} challenges solved • Milestone`,
    tag: <Badge tone="brand">Milestone</Badge>
  }, {
    id: 'rank',
    icon: TrendingUpIcon,
    iconClass: 'bg-brand-100 text-brand-700',
    title: 'Moving up',
    detail: `Reached global rank ${profile.rank} • Milestone`,
    tag: <Badge tone="brand">Milestone</Badge>
  }];
  return <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-4xl font-extrabold tracking-tight text-ink">My XP and Rank</h2>
          <p className="mt-2 text-lg text-muted">Track your progress, see your achievements, and keep climbing.</p>
        </div>
        <SampleBadge />
      </div>

      <Reveal>
        <section className="grid items-center gap-6 rounded-3xl border border-line bg-white/95 p-6 shadow-card backdrop-blur-sm sm:p-8 md:grid-cols-[auto_1fr]">
          <div className="flex items-center gap-5 md:border-r md:border-line md:pr-10">
            <Avatar name={profile.fullName} size="xl" />
            <div>
              <p className="text-2xl font-bold text-ink">{profile.fullName}</p>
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
          <StatTile icon={TrophyIcon} label="Global rank" value={`#${profile.rank}`} />
        </Reveal>
      </div>

      <Reveal>
        <section className="rounded-3xl border border-line bg-white/95 p-6 shadow-card backdrop-blur-sm sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-2xl font-bold tracking-tight text-ink">Recent achievements</h3>
              <p className="mt-1 text-muted">Your latest milestones and accomplishments.</p>
            </div>
            <Link to="/leaderboard" className="group inline-flex items-center gap-1.5 font-semibold text-brand-700">
              View Leaderboard
              <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>
          <ul className="mt-6 divide-y divide-line rounded-2xl border border-line">
            {achievements.map((a, i) => <motion.li key={a.id} initial={{
            opacity: 0,
            x: -8
          }} whileInView={{
            opacity: 1,
            x: 0
          }} viewport={{
            once: true
          }} transition={{
            duration: 0.22,
            ease: [0.23, 1, 0.32, 1],
            delay: i * 0.05
          }} className="flex items-center gap-4 p-4">
                <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-full ${a.iconClass}`}>
                  <a.icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink">{a.title}</p>
                  <p className="text-sm text-muted">{a.detail}</p>
                </div>
                {a.tag}
              </motion.li>)}
          </ul>
        </section>
      </Reveal>
    </div>;
}