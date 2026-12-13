import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRightIcon, HexagonIcon } from 'lucide-react';
import { useArena } from '../hooks/useArena';
import { leaderboardPeriods } from '../data/leaderboard';
import { Avatar } from '../components/ui/Avatar';
import { SampleBadge } from '../components/ui/Badge';
import { Reveal } from '../../../components/ui/Reveal';
import { formatNumber, levelInfo } from '../utils/arena';
import type { LeaderboardPeriod } from '../types/arena';

const medalColor = ['text-medal-gold fill-medal-gold', 'text-medal-silver fill-medal-silver', 'text-medal-bronze fill-medal-bronze'];

function RankCell({ rank }: {rank: number;}) {
  if (rank <= 3) {
    return (
      <span className="relative inline-grid h-9 w-9 place-items-center">
        <HexagonIcon className={`absolute h-9 w-9 ${medalColor[rank - 1]}`} aria-hidden="true" />
        <span className="relative font-mono text-sm font-bold text-ink">{rank}</span>
      </span>);

  }
  return <span className="inline-block w-9 text-center font-mono font-semibold text-muted">{rank}</span>;
}

export function Leaderboard() {
  const { profile } = useArena();
  const [periodId, setPeriodId] = useState<LeaderboardPeriod['id']>('global');
  const period = leaderboardPeriods.find((p) => p.id === periodId) ?? leaderboardPeriods[0];
  const you = period.you ?? { rank: profile.rank, xp: profile.totalXp };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-4xl font-extrabold tracking-tight text-ink">Global Leaderboard</h2>
          <p className="mt-2 text-lg text-muted">See how your learning progress compares.</p>
        </div>
        <SampleBadge label="Sample rankings" />
      </div>

      <Reveal className="mt-8">
        <section className="rounded-3xl border border-line bg-white/95 p-4 shadow-card backdrop-blur-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div role="tablist" aria-label="Ranking period" className="flex rounded-xl bg-canvas p-1">
              {leaderboardPeriods.map((p) => {
                const active = p.id === periodId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPeriodId(p.id)}
                    className={`relative h-10 rounded-lg px-6 text-sm font-semibold transition-colors duration-150 sm:px-9 ${active ? 'text-white' : 'text-ink-soft hover:text-ink'}`}>

                    {active &&
                    <motion.span
                      layoutId="period-pill"
                      className="absolute inset-0 rounded-lg bg-brand-600"
                      transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }} />

                    }
                    <span className="relative">{p.label}</span>
                  </button>);

              })}
            </div>
            <Link to="/leaderboard/me" className="group inline-flex items-center gap-1.5 font-semibold text-brand-700">
              My XP and Rank
              <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-6 overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[560px] text-left">
              <thead className="border-b border-line bg-canvas/60 text-sm font-semibold text-muted">
                <tr>
                  <th scope="col" className="px-6 py-4">Rank</th>
                  <th scope="col" className="px-6 py-4">Learner</th>
                  <th scope="col" className="px-6 py-4 text-center">Level</th>
                  <th scope="col" className="px-6 py-4 text-right">{period.id === 'global' ? 'Total XP' : `${period.label} XP`}</th>
                </tr>
              </thead>
              <tbody key={period.id} className="divide-y divide-line">
                {period.learners.map((l, i) =>
                <motion.tr
                  key={l.name}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1], delay: i * 0.04 }}
                  className="transition-colors duration-150 hover:bg-brand-50/50">

                    <td className="px-6 py-3.5">
                      <RankCell rank={l.rank} />
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="flex items-center gap-3">
                        <Avatar name={l.name} />
                        <span className="font-semibold text-ink">{l.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-3.5 text-center">
                      <span className="rounded-lg bg-brand-50 px-3 py-1.5 font-mono text-sm font-semibold text-brand-700">Lv {l.level}</span>
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono font-semibold tabular-nums text-ink">{formatNumber(l.xp)}</td>
                  </motion.tr>
                )}
              </tbody>
            </table>

            <div className="border-t border-line p-3">
              <p className="px-3 pb-2 pt-1 text-sm font-semibold text-muted">Your position</p>
              <div className="flex min-w-[536px] items-center rounded-xl bg-brand-50 py-3.5 ring-1 ring-inset ring-brand-100">
                <span className="w-[108px] px-6 font-mono text-xl font-bold text-ink">{you.rank}</span>
                <div className="flex flex-1 items-center gap-3 px-3">
                  <Avatar name={profile.fullName} highlight />
                  <span className="font-semibold text-ink">{profile.fullName} (You)</span>
                </div>
                <span className="mr-10 rounded-lg bg-white px-3 py-1.5 font-mono text-sm font-semibold text-brand-700">
                  Lv {levelInfo(profile.totalXp).level}
                </span>
                <span className="w-28 px-6 text-right font-mono font-bold tabular-nums text-ink">{formatNumber(you.xp)}</span>
              </div>
            </div>
          </div>
        </section>
      </Reveal>
    </div>);

}