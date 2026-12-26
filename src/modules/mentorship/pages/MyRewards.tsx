import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CircleCheckIcon,
  GiftIcon,
  HourglassIcon,
  InfoIcon,
  StarIcon,
  TrophyIcon,
} from 'lucide-react';
import { getStoredUser } from '../../../utils/auth';
import { arenaApi } from '../../arena-simulator/services/arenaApi';
import type { LeaderboardResponseDTO } from '../../arena-simulator/types/arena';
import {
  getRewards,
  type Reward,
  type UsedReward,
} from '../services/mentorshipApi';

type RewardFilter = 'available' | 'used' | 'expired';

function formatLKR(amount: number) {
  return `LKR ${amount.toLocaleString('en-LK')}`;
}

export function MyRewards() {
  const [filter, setFilter] = useState<RewardFilter>('available');
  const [xp, setXp] = useState(0);
  const [rank, setRank] = useState(0);
  const [tierDiscountPct, setTierDiscountPct] = useState(0);
  const [availableRewards, setAvailableRewards] = useState<Reward[]>([]);
  const [usedRewards, setUsedRewards] = useState<UsedReward[]>([]);
  const [leaderboardEntries, setLeaderboardEntries] = useState<
    LeaderboardResponseDTO['entries']
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);

    async function loadLiveRewards() {
      const currentUser = getStoredUser();
      const userId = (currentUser.email || 'default-user').trim().toLowerCase();

      let liveXp: number | undefined;
      let liveRank: number | undefined;
      let topEntries: LeaderboardResponseDTO['entries'] = [];

      const [lbResult, progressResult] = await Promise.allSettled([
        arenaApi.getLeaderboard('global', 100),
        arenaApi.getMyProgress(),
      ]);

      if (lbResult.status === 'fulfilled') {
        const lb = lbResult.value;
        topEntries = lb.entries.slice(0, 5);
        if (lb.you) {
          liveXp = lb.you.xp;
          liveRank = lb.you.rank;
        } else {
          const matched = lb.entries.find(
            (e) =>
              e.userId.toLowerCase() === userId ||
              e.displayName.toLowerCase() ===
                (currentUser.fullName || '').trim().toLowerCase(),
          );
          if (matched) {
            liveXp = matched.xp;
            liveRank = matched.rank;
          }
        }
      }

      if (progressResult.status === 'fulfilled' && liveXp === undefined) {
        liveXp = progressResult.value.totalXp;
      }

      const rewardsData = await getRewards({
        userId,
        xp: liveXp,
        rank: liveRank,
      });

      if (!active) return;
      setXp(rewardsData.xp);
      setRank(rewardsData.rank);
      setTierDiscountPct(rewardsData.tierDiscountPct ?? 0);
      setAvailableRewards(rewardsData.availableRewards);
      setUsedRewards(rewardsData.usedRewards);
      setLeaderboardEntries(topEntries);
    }

    loadLiveRewards()
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Failed to load rewards.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl border border-line bg-white p-6 text-sm text-muted">
        Loading rewards...
      </div>
    );
  }

  const activeReward = availableRewards[0];
  const maxUses = activeReward?.maxUses ?? 3;
  const remainingUses = activeReward?.remainingUses ?? maxUses;
  const discountAmount = activeReward
    ? Math.round((activeReward.originalPrice * activeReward.discountPct) / 100)
    : 0;
  const finalPrice = activeReward
    ? activeReward.originalPrice - discountAmount
    : 0;

  const filterTabs: Array<{ value: RewardFilter; label: string }> = [
    { value: 'available', label: `Available (${availableRewards.length})` },
    { value: 'used', label: `Used (${usedRewards.length})` },
    { value: 'expired', label: 'Expired (0)' },
  ];

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div>
        <h1 className="text-3xl font-bold text-ink">My Rewards</h1>

        <p className="mt-2 text-muted">
          Turn your live leaderboard score and rank into mentor session discounts. One discount reward applies to up to 3 booked sessions.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* XP & Leaderboard rank summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <section className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-primary-soft p-3 text-primary">
              <StarIcon className="h-6 w-6" aria-hidden="true" />
            </span>

            <div>
              <p className="text-sm text-muted">Live Leaderboard XP</p>
              <p className="font-mono text-2xl font-bold text-ink">
                {xp.toLocaleString('en-US')}
              </p>
            </div>
          </div>

          <p className="mt-3 text-xs text-muted">
            Synced from Debug Arena, projects, and quizzes
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 shadow-card">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-amber-50 p-3 text-amber-600">
              <TrophyIcon className="h-6 w-6" aria-hidden="true" />
            </span>

            <div>
              <p className="text-sm text-muted">Leaderboard rank</p>
              <p className="font-mono text-2xl font-bold text-ink">
                {rank > 0 ? `#${rank}` : 'Unranked'}
              </p>
            </div>
          </div>

          <Link
            to="/leaderboard"
            className="mt-3 inline-block text-xs font-semibold text-primary hover:underline"
          >
            View global leaderboard →
          </Link>
        </section>

        <section
          className={`rounded-2xl border p-5 sm:col-span-2 lg:col-span-1 ${
            tierDiscountPct > 0 || activeReward
              ? 'border-green-200 bg-green-50'
              : 'border-line bg-white'
          }`}
        >
          <div className="flex items-start gap-3">
            <span
              className={`rounded-full p-2 ${
                tierDiscountPct > 0 || activeReward
                  ? 'bg-green-600 text-white'
                  : 'bg-canvas text-muted'
              }`}
            >
              <CircleCheckIcon className="h-5 w-5" aria-hidden="true" />
            </span>

            <div>
              <h2 className="font-semibold text-ink">
                {activeReward
                  ? `${activeReward.discountPct}% Mentor Discount Active`
                  : tierDiscountPct > 0
                    ? `Eligible for ${tierDiscountPct}% Discount`
                    : 'Unlock Mentor Discounts'}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {activeReward
                  ? `${remainingUses} of ${maxUses} discounted bookings remaining on your current reward.`
                  : 'Reach the Top 50 on the global leaderboard (Top 50: 10%, Top 20: 20%, Top 10: 25%, Top 3: 30%).'}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Filter tabs */}
      <div
        role="group"
        aria-label="Filter rewards by status"
        className="flex flex-wrap gap-2"
      >
        {filterTabs.map((tab) => (
          <button
            key={tab.value}
            type="button"
            aria-pressed={filter === tab.value}
            onClick={() => setFilter(tab.value)}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
              filter === tab.value
                ? 'bg-primary text-white'
                : 'border border-line bg-white text-muted hover:bg-primary-soft'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Available rewards */}
      {filter === 'available' &&
        (activeReward ? (
          <section className="grid gap-6 rounded-2xl border border-line bg-white p-6 shadow-card lg:grid-cols-3">
            <div className="flex items-start gap-4 lg:col-span-2">
              <span className="rounded-xl bg-primary-soft p-3 text-primary">
                <GiftIcon className="h-6 w-6" aria-hidden="true" />
              </span>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-semibold text-ink">
                    {activeReward.title}
                  </h2>
                  <span className="rounded-full bg-emerald-50 px-3 py-0.5 text-xs font-semibold text-emerald-700">
                    {remainingUses} of {maxUses} sessions left
                  </span>
                </div>

                <p className="mt-1 text-sm text-muted">
                  {activeReward.meta.join(' · ')}
                </p>

                <p className="mt-4 text-sm text-muted">
                  {activeReward.description}
                </p>

                <Link
                  to="/mentorship/mentors"
                  className="mt-6 inline-block rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white hover:bg-primary-hover"
                >
                  Find a Mentor →
                </Link>
              </div>
            </div>

            <div className="border-t border-line pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <p className="text-sm font-medium text-ink">
                Example price breakdown
              </p>

              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted">Original session price</dt>
                  <dd className="text-ink">
                    {formatLKR(activeReward.originalPrice)}
                  </dd>
                </div>

                <div className="flex justify-between">
                  <dt className="text-muted">
                    Discount ({activeReward.discountPct}%)
                  </dt>
                  <dd className="font-medium text-green-700">
                    − {formatLKR(discountAmount)}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 flex items-baseline justify-between rounded-xl bg-primary-soft px-4 py-3">
                <span className="font-semibold text-primary">Final price</span>
                <span className="text-xl font-bold text-ink">
                  {formatLKR(finalPrice)}
                </span>
              </div>

              <p className="mt-3 flex items-start gap-2 text-xs text-muted">
                <InfoIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                One discount reward can be applied to up to 3 booked mentor sessions (not AI coin packages).
              </p>
            </div>
          </section>
        ) : (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white p-10 text-center">
            <TrophyIcon className="h-8 w-8 text-muted" aria-hidden="true" />
            <h2 className="mt-3 font-semibold text-ink">
              No active discount rewards yet
            </h2>
            <p className="mt-1 max-w-md text-sm text-muted">
              Earn XP in Debug Arena and climb into the Top 50 on the leaderboard to unlock a mentor discount reward (valid for 3 bookings).
            </p>
            <Link
              to="/leaderboard"
              className="mt-4 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover"
            >
              View Live Leaderboard →
            </Link>
          </div>
        ))}

      {/* Used rewards */}
      {filter === 'used' &&
        (usedRewards.length > 0 ? (
          <div className="space-y-4">
            {usedRewards.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border border-line bg-white p-6 shadow-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="rounded-xl bg-canvas p-3 text-muted">
                      <GiftIcon className="h-5 w-5" aria-hidden="true" />
                    </span>

                    <div>
                      <h2 className="font-semibold text-ink">{item.title}</h2>
                      <p className="mt-1 text-sm text-muted">
                        Used on {item.usedOn} · Session with {item.mentor}
                      </p>
                    </div>
                  </div>

                  <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600">
                    Used
                  </span>
                </div>

                <dl className="mt-4 grid gap-4 border-t border-line pt-4 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-muted">Session topic</dt>
                    <dd className="mt-1 font-medium text-ink">{item.topic}</dd>
                  </div>

                  <div>
                    <dt className="text-muted">Mentor</dt>
                    <dd className="mt-1 font-medium text-ink">{item.mentor}</dd>
                  </div>

                  <div>
                    <dt className="text-muted">You saved</dt>
                    <dd className="mt-1 font-semibold text-green-700">
                      {formatLKR(item.saved)}
                    </dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white p-10 text-center">
            <GiftIcon className="h-8 w-8 text-muted" aria-hidden="true" />
            <h2 className="mt-3 font-semibold text-ink">No used rewards yet</h2>
            <p className="mt-1 text-sm text-muted">
              Discounts you apply when booking mentor sessions will appear here.
            </p>
          </div>
        ))}

      {/* Expired rewards */}
      {filter === 'expired' && (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-line bg-white p-12 text-center">
          <HourglassIcon className="h-8 w-8 text-muted" aria-hidden="true" />
          <h2 className="mt-3 font-semibold text-ink">No expired rewards</h2>
          <p className="mt-1 text-sm text-muted">
            Use your earned discounts before their expiry date to keep it that way.
          </p>
        </div>
      )}

      {/* Live Leaderboard Standings */}
      {leaderboardEntries.length > 0 && (
        <section className="rounded-2xl border border-line bg-white p-6 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
            <div>
              <h2 className="text-base font-semibold text-ink">
                Live Leaderboard Standings
              </h2>
              <p className="text-xs text-muted">
                Top 3: 30% off · Top 10: 25% off · Top 20: 20% off · Top 50: 10% off (3 sessions per reward)
              </p>
            </div>
            <Link
              to="/leaderboard"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Full Leaderboard →
            </Link>
          </div>

          <div className="mt-3 divide-y divide-line">
            {leaderboardEntries.map((entry) => (
              <div
                key={entry.userId}
                className="flex items-center justify-between py-2.5 text-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="w-8 font-mono text-xs font-bold text-primary">
                    #{entry.rank}
                  </span>
                  <span className="font-medium text-ink">
                    {entry.displayName}
                  </span>
                </div>
                <span className="font-mono text-xs font-semibold text-muted">
                  {entry.xp.toLocaleString('en-US')} XP
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
