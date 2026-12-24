import { useEffect, type ReactNode } from 'react';
import { AwardIcon, BugIcon, StarIcon, TrophyIcon, type LucideIcon } from 'lucide-react';
import { useArena } from '../../../arena-simulator/hooks/useArena';
import { levelInfo } from '../../../arena-simulator/utils/arena';
import { stats } from '../../data/dashboard';

function Stat({ label, icon: Icon, children }: { label: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="group flex items-center gap-3 px-6 py-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-tint text-brand">
        <Icon aria-hidden className="h-[18px] w-[18px]" />
      </span>
      <div className="text-sm text-muted">{label}<div className="font-semibold tabular-nums text-ink">{children}</div></div>
    </div>
  );
}

export function StatsStrip() {
  const { profile, badges, progressStatus, rankStatus, badgeStatus, nextPublication,
    refreshProgress, authError } = useArena();
  useEffect(() => {
    if (nextPublication && Date.parse(nextPublication) <= Date.now()) void refreshProgress();
  }, [nextPublication, refreshProgress]);
  const level = levelInfo(profile.totalXp);
  const earned = badges.filter(badge => badge.earned);
  const fallback = (status: string) => authError || status === 'error' ? 'Unavailable' : 'Loading...';
  return (
    <section aria-label="Your stats" className="grid rounded-2xl border border-line bg-white/85 backdrop-blur-sm sm:grid-cols-3">
      <Stat label="Total XP" icon={StarIcon}>
        {progressStatus === 'ready' ? <>
          {profile.totalXp.toLocaleString()} XP, Level {level.level}
          <progress className="block w-full accent-brand" aria-label="Level progress" value={level.into} max={level.needed} />
          <small>{level.remaining} XP to level {level.next}</small>
        </> : fallback(progressStatus)}
      </Stat>
      {stats.map(({ label, value, icon }) => <Stat key={label} label={label} icon={icon}>{value}</Stat>)}
      <Stat label="Arena challenges solved" icon={BugIcon}>{progressStatus === 'ready' ? profile.solved : fallback(progressStatus)}</Stat>
      <Stat label="Published global rank (daily)" icon={TrophyIcon}>
        {rankStatus === 'pending' ? 'Awaiting first publication' : rankStatus === 'ready'
          ? (profile.rank === null ? 'Unranked' : '#' + profile.rank) : fallback(rankStatus)}
      </Stat>
      <Stat label="Earned badges" icon={AwardIcon}>
        {badgeStatus === 'ready' ? <>{earned.length}<ul>{earned.map(badge => <li key={badge.badgeKey}>{badge.badgeName}</li>)}</ul></> : fallback(badgeStatus)}
      </Stat>
      {(authError || [rankStatus, progressStatus, badgeStatus].includes('error')) &&
        <button type="button" className="m-3 justify-self-start text-sm text-brand" onClick={() => authError ? window.location.reload() : void refreshProgress()}>Retry progression</button>}
    </section>
  );
}
