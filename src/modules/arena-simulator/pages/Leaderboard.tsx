import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircleIcon, ArrowRightIcon, HexagonIcon } from 'lucide-react';
import { useArena } from '../hooks/useArena';
import { connectLeaderboardSocket } from '../services/arenaSocket';
import { Avatar } from '../components/ui/Avatar';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Reveal } from '../../../components/ui/Reveal';
import { formatNumber, levelInfo } from '../utils/arena';
import type { LeaderboardPeriod } from '../types/arena';

const PERIODS: Array<{ id: LeaderboardPeriod['id']; label: string }> = [
  { id: 'global', label: 'Global' },
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'badges', label: 'Badges' },
];

const medalColor = ['text-medal-gold fill-medal-gold', 'text-medal-silver fill-medal-silver', 'text-medal-bronze fill-medal-bronze'];

function RankCell({ rank }: { rank: number }) {
  if (rank <= 3) {
    return (
      <span className="relative inline-grid h-9 w-9 place-items-center">
        <HexagonIcon className={`absolute h-9 w-9 ${medalColor[rank - 1]}`} aria-hidden="true" />
        <span className="relative font-mono text-sm font-bold text-ink">{rank}</span>
      </span>
    );
  }
  return <span className="inline-block w-9 text-center font-mono font-semibold text-muted">{rank}</span>;
}

export function Leaderboard() {
  const { profile, authRequired, authError, loadLeaderboard } = useArena();
  const [periodId, setPeriodId] = useState<LeaderboardPeriod['id']>('global');
  const [limit, setLimit] = useState(25);
  const [board, setBoard] = useState<LeaderboardPeriod | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authRequired) return;
    const conn = connectLeaderboardSocket(() => setRefreshTick(t => t + 1));
    return () => conn.disconnect();
  }, [authRequired]);

  useEffect(() => {
    if (authRequired) {
      setBoard(null);
      return;
    }
    let cancelled = false;
    async function fetchBoard() {
      setLoading(true);
      setError(null);
      try {
        const res = await loadLeaderboard(periodId, limit);
        if (!cancelled && res.id === periodId) setBoard(res);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load leaderboard.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void fetchBoard();
    return () => {
      cancelled = true;
    };
  }, [periodId, limit, authRequired, loadLeaderboard, refreshTick]);

  const activeBoard = board && board.id === periodId ? board : null;
  const nextUpdateAt = activeBoard?.nextUpdateAt;
  const needsSnapshot = activeBoard?.stale;
  useEffect(() => {
    if (authRequired || !nextUpdateAt) return;
    const delay = needsSnapshot ? 60_000 : Math.max(1_000, Date.parse(nextUpdateAt) - Date.now());
    const timer = window.setTimeout(() => setRefreshTick(t => t + 1), delay);
    return () => window.clearTimeout(timer);
  }, [authRequired, nextUpdateAt, needsSnapshot, refreshTick]);

  const activeLabel = PERIODS.find(p => p.id === periodId)?.label ?? 'Global';
  const learners = activeBoard?.learners ?? [];
  const you = activeBoard?.you ?? null;
  const scheduleTimezone = activeBoard?.scheduleTimezone ?? 'Asia/Colombo';
  const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: scheduleTimezone });
  const lastUpdatedText = activeBoard?.lastUpdatedAt ? timestamp.format(new Date(activeBoard.lastUpdatedAt)) : 'Pending first snapshot';
  const nextUpdateText = nextUpdateAt ? timestamp.format(new Date(nextUpdateAt)) : null;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-4xl font-extrabold tracking-tight text-ink">Global Leaderboard</h2>
          <p className="mt-2 text-lg text-muted">
            Rankings refresh daily. Times shown in {scheduleTimezone}.
          </p>
          <p className="mt-1 text-xs font-mono text-muted">
            Last updated: {lastUpdatedText}
            {nextUpdateText ? ` • Next update: ${nextUpdateText}` : ''}
          </p>
        </div>
        {activeBoard?.stale && (
          <Badge tone="warn" mono>
            Cached snapshot (stale)
          </Badge>
        )}
      </div>

      {(authRequired || error) && (
        <div role="alert" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warn-200 bg-warn-50 px-5 py-4 text-sm text-ink">
          <div className="flex items-center gap-3">
            <AlertCircleIcon className="h-5 w-5 shrink-0 text-warn-600" aria-hidden="true" />
            <span>{authError ?? error ?? 'Sign in to DevCraft to view rankings.'}</span>
          </div>
          {!authRequired && (
            <Button onClick={() => setRefreshTick(t => t + 1)} variant="outline" size="sm">
              Retry
            </Button>
          )}
        </div>
      )}

      <Reveal className="mt-8">
        <section className="rounded-3xl border border-line bg-white/95 p-4 shadow-card backdrop-blur-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div role="tablist" aria-label="Ranking period" className="flex flex-wrap rounded-xl bg-canvas p-1">
              {PERIODS.map(p => {
                const active = p.id === periodId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPeriodId(p.id)}
                    className={`relative h-10 rounded-lg px-5 text-sm font-semibold transition-colors duration-150 sm:px-7 ${active ? 'text-white' : 'text-ink-soft hover:text-ink'}`}
                  >
                    {active && (
                      <motion.span
                        layoutId="period-pill"
                        className="absolute inset-0 rounded-lg bg-brand-600"
                        transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
                      />
                    )}
                    <span className="relative">{p.label}</span>
                  </button>
                );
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
                  <th scope="col" className="px-6 py-4 text-right">
                    {periodId === 'badges' ? 'Badges' : periodId === 'global' ? 'Total XP' : `${activeLabel} XP`}
                  </th>
                </tr>
              </thead>
              <tbody key={periodId} className="divide-y divide-line">
                {(loading || (!activeBoard && !error && !authRequired)) && learners.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-sm text-muted">
                      Loading {activeLabel.toLowerCase()} rankings…
                    </td>
                  </tr>
                ) : error && learners.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-sm text-muted">
                      Unable to load {activeLabel.toLowerCase()} rankings.
                    </td>
                  </tr>
                ) : learners.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-sm text-muted">
                      No ranked learners for this period yet.
                    </td>
                  </tr>
                ) : (
                  learners.map((l, i) => (
                    <motion.tr
                      key={`${l.userId}-${l.rank}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1], delay: Math.min(i, 10) * 0.03 }}
                      className="transition-colors duration-150 hover:bg-brand-50/50"
                    >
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
                      <td className="px-6 py-3.5 text-right font-mono font-semibold tabular-nums text-ink">
                        {periodId === 'badges'
                          ? `${formatNumber(l.badges ?? 0)} ${(l.badges ?? 0) === 1 ? 'badge' : 'badges'}`
                          : formatNumber(l.xp)}
                      </td>
                    </motion.tr>
                  ))
                )}
              </tbody>
            </table>

            {activeBoard && activeBoard.totalEligible > learners.length && learners.length < 100 && (
              <div className="border-t border-line p-3 text-center">
                <Button onClick={() => setLimit(prev => Math.min(100, prev + 25))} variant="neutral" size="sm">
                  Show More ({learners.length} of {Math.min(100, activeBoard.totalEligible)})
                </Button>
              </div>
            )}

            <div className="border-t border-line p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2 pt-1 text-sm text-muted">
                <span className="font-semibold">
                  Your snapshot position {activeBoard ? `(${activeBoard.totalEligible} eligible learners)` : ''}
                </span>
                <span className="font-mono text-xs">
                  {periodId === 'badges'
                    ? `Personal Badges (live): ${formatNumber(profile.activeBadgeCount)}`
                    : `Personal XP (live): ${formatNumber(profile.totalXp)} XP`}
                </span>
              </div>
              <div className="flex min-w-[536px] items-center rounded-xl bg-brand-50 py-3.5 ring-1 ring-inset ring-brand-100">
                <span className="w-[108px] px-6 font-mono text-xl font-bold text-ink">
                  {you ? `#${you.rank}` : '—'}
                </span>
                <div className="flex flex-1 items-center gap-3 px-3">
                  <Avatar
                    name={
                      profile.username ||
                      (profile.fullName && profile.fullName !== 'Arena Learner' ? profile.fullName : 'Learner')
                    }
                    highlight
                  />
                  <span className="font-semibold text-ink">
                    {(profile.username ||
                      (profile.fullName && profile.fullName !== 'Arena Learner' ? profile.fullName : 'Learner'))}{' '}
                    (You)
                  </span>
                </div>
                <span className="mr-10 rounded-lg bg-white px-3 py-1.5 font-mono text-sm font-semibold text-brand-700">
                  Lv {levelInfo(profile.totalXp).level}
                </span>
                <span className="w-28 px-6 text-right font-mono font-bold tabular-nums text-ink">
                  {periodId === 'badges'
                    ? formatNumber(you?.score ?? 0)
                    : (you ? formatNumber(you.xp) : '0')}
                </span>
              </div>
            </div>
          </div>
        </section>
      </Reveal>
    </div>
  );
}
