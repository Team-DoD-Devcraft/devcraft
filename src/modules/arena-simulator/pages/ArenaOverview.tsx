import React from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertCircleIcon, ChevronRightIcon, FilterXIcon, PlayIcon, StarIcon, TerminalIcon, TrophyIcon } from 'lucide-react';
import { useArena } from '../hooks/useArena';
import { heroWords, marqueeWords } from '../data/navigation';
import { Typewriter } from '../components/Typewriter';
import { ScrollMarquee } from '../components/ScrollMarquee';
import { LocalDraftPreview } from '../components/LocalDraftPreview';
import { ChallengeCard } from '../components/ChallengeCard';
import { Button } from '../components/ui/Button';
import { Reveal } from '../../../components/ui/Reveal';
import { StatTile } from '../components/ui/StatTile';
import { CountUp } from '../components/ui/CountUp';
import { TechMark } from '../components/ui/TechMark';
import { Badge } from '../components/ui/Badge';
import type { Difficulty } from '../types/arena';

const DIFFICULTIES: Array<{ label: string; value?: Difficulty }> = [
  { label: 'All' },
  { label: 'Beginner', value: 'Beginner' },
  { label: 'Intermediate', value: 'Intermediate' },
  { label: 'Advanced', value: 'Advanced' },
];

export function ArenaOverview() {
  const {
    challenges,
    challengesLoading,
    challengesLoadingMore,
    challengesHasMore,
    challengesError,
    challengeFilters,
    availableTechnologies,
    authRequired,
    authError,
    attempt,
    profile,
    completedIds,
    refreshCatalog,
    loadMoreChallenges,
  } = useArena();
  const reduce = useReducedMotion();
  const next = challenges.find(c => !completedIds.includes(c.id)) ?? challenges[0];
  const hasActiveFilters = Boolean(challengeFilters.difficulty || challengeFilters.tech);

  const selectDifficulty = (difficulty?: Difficulty) => {
    void refreshCatalog({ ...challengeFilters, difficulty });
  };

  const selectTech = (tech?: string) => {
    void refreshCatalog({ ...challengeFilters, tech });
  };

  const clearFilters = () => {
    void refreshCatalog({});
  };

  return (
    <div className="space-y-8">
      {(authRequired || challengesError) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warn-200 bg-warn-50 px-5 py-4 text-sm text-ink"
        >
          <div className="flex items-center gap-3">
            <AlertCircleIcon className="h-5 w-5 shrink-0 text-warn-600" aria-hidden="true" />
            <span>
              {authError ??
                challengesError ??
                'Sign in to DevCraft to load Arena challenges and save XP.'}
            </span>
          </div>
          {!authRequired && (
            <Button
              onClick={() => void (challenges.length > 0 && challengesHasMore ? loadMoreChallenges() : refreshCatalog())}
              variant="outline"
              size="sm"
            >
              Retry
            </Button>
          )}
        </div>
      )}

      {attempt && (attempt.status === 'running' || attempt.status === 'incorrect' || attempt.status === 'pending') && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-5 py-4 text-sm text-ink">
          <span>
            Active debug session in progress for <strong>{attempt.challengeId}</strong> ({attempt.livesLeft} lives left).
          </span>
          <Button
            to={`/arena/${attempt.challengeId}/${attempt.status === 'incorrect' ? 'incorrect' : 'session'}`}
            size="sm"
          >
            Resume Session
          </Button>
        </div>
      )}

      <section className="grid items-center gap-8 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <p className="inline-flex items-center gap-2 font-mono text-sm text-brand-600">
            <TerminalIcon className="h-4 w-4" aria-hidden="true" />
            ~/debug-arena
          </p>
          <h2 className="mt-4 text-4xl font-extrabold leading-[1.05] tracking-tight text-ink sm:text-5xl xl:text-[56px]">
            Turn bugs into
            <br />
            <Typewriter words={heroWords} />
          </h2>
          <p className="mt-4 max-w-md text-lg text-muted">Solve coding bugs, sharpen your skills and earn XP.</p>
          <div className="mt-7 grid max-w-md grid-cols-[repeat(auto-fit,minmax(min(100%,13.5rem),1fr))] gap-3">
            <Button
              to={next ? `/arena/${next.id}` : '/arena'}
              size="lg"
              disabled={!next}
              icon={<PlayIcon className="h-4 w-4 fill-current" aria-hidden="true" />}
            >
              Start New Challenge
            </Button>
            <Button to="/leaderboard" variant="outline" size="lg" icon={<TrophyIcon className="h-4 w-4" aria-hidden="true" />}>
              See the leaderboard
            </Button>
          </div>
        </div>

        {next ? (
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1], delay: 0.1 }}
          >
            <Link
              to={`/arena/${next.id}`}
              className="group block rounded-2xl border border-line bg-white/95 p-6 shadow-card backdrop-blur-sm transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-1 hover:border-brand-200 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-muted">Your next challenge</p>
                <Badge tone="brand" mono>
                  {next.xp} XP
                </Badge>
              </div>
              <div className="mt-4 flex items-start gap-4">
                <TechMark tech={next.tech} />
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-bold text-ink">{next.title}</p>
                  <p className="mt-0.5 text-sm text-muted">
                    {next.tech} • {next.difficulty}
                  </p>
                </div>
                <ChevronRightIcon
                  className="mt-3 h-5 w-5 text-muted transition-transform duration-150 ease-out group-hover:translate-x-1 group-hover:text-brand-600"
                  aria-hidden="true"
                />
              </div>
              {next.bugLine && (
                <div className="mt-5 overflow-hidden rounded-xl bg-navy-950 px-4 py-3 font-mono text-[13px] ring-1 ring-navy-700">
                  <p className="text-syntax-com">{`// ${next.fileName || next.id} — bug detected`}</p>
                  <p className="mt-1 text-syntax-base">
                    <span className="underline decoration-bad-500 decoration-wavy underline-offset-4">{next.bugLine}</span>
                  </p>
                </div>
              )}
              <p className="mt-4 text-sm leading-relaxed text-muted">{next.summary}</p>
            </Link>
          </motion.div>
        ) : (
          <div className="rounded-2xl border border-line bg-white/95 p-6 text-sm text-muted shadow-card">
            {challengesLoading
              ? 'Loading published challenges from Debug Arena API...'
              : 'No published challenges are currently available.'}
          </div>
        )}
      </section>

      <section aria-label="Your arena stats" className="grid gap-4 sm:grid-cols-2">
        <Reveal>
          <StatTile icon={TrophyIcon} label="Challenges solved" value={<CountUp value={profile.solved} />} />
        </Reveal>
        <Reveal delay={0.1}>
          <StatTile icon={StarIcon} tone="warn" label="Arena XP earned" value={<CountUp value={profile.arenaXp} />} />
        </Reveal>
      </section>

      {import.meta.env.DEV && import.meta.env.MODE === 'development' && import.meta.env.VITE_ARENA_DRAFT_PREVIEW === 'true' && <LocalDraftPreview />}

      <section aria-labelledby="available" className="rounded-3xl border border-line bg-white/70 p-5 backdrop-blur-sm sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="available" className="text-2xl font-bold tracking-tight text-ink">
            Available Challenges
          </h2>
          <div className="flex items-center gap-2">
            {hasActiveFilters && (
              <Button onClick={clearFilters} variant="outline" size="sm" icon={<FilterXIcon className="h-3.5 w-3.5" aria-hidden="true" />}>
                Clear Filters
              </Button>
            )}
            <Badge tone="neutral" mono>
              {challengesLoading ? 'Syncing…' : `${challenges.length} shown`}
            </Badge>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by difficulty">
            <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-muted">Difficulty</span>
            {DIFFICULTIES.map(option => {
              const active = challengeFilters.difficulty === option.value;
              return (
                <button
                  key={option.label}
                  type="button"
                  aria-pressed={active}
                  disabled={authRequired}
                  onClick={() => selectDifficulty(option.value)}
                  className={`h-8 rounded-lg px-3 text-xs font-semibold transition-colors duration-150 ${
                    active
                      ? 'bg-brand-600 text-white'
                      : 'bg-canvas text-ink-soft hover:bg-brand-50 hover:text-ink disabled:opacity-50'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by technology">
            <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-muted">Technology</span>
            <button
              type="button"
              aria-pressed={!challengeFilters.tech}
              disabled={authRequired}
              onClick={() => selectTech(undefined)}
              className={`h-8 rounded-lg px-3 text-xs font-semibold transition-colors duration-150 ${
                !challengeFilters.tech
                  ? 'bg-brand-600 text-white'
                  : 'bg-canvas text-ink-soft hover:bg-brand-50 hover:text-ink disabled:opacity-50'
              }`}
            >
              All
            </button>
            {availableTechnologies.map(tech => {
              const active = challengeFilters.tech === tech;
              return (
                <button
                  key={tech}
                  type="button"
                  aria-pressed={active}
                  disabled={authRequired}
                  onClick={() => selectTech(tech)}
                  className={`h-8 rounded-lg px-3 text-xs font-semibold transition-colors duration-150 ${
                    active
                      ? 'bg-brand-600 text-white'
                      : 'bg-canvas text-ink-soft hover:bg-brand-50 hover:text-ink disabled:opacity-50'
                  }`}
                >
                  {tech}
                </button>
              );
            })}
          </div>
        </div>

        {challengesLoading && challenges.length === 0 ? (
          <p className="mt-6 text-sm text-muted">Fetching challenges from backend…</p>
        ) : challengesError && challenges.length === 0 ? (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warn-200 bg-warn-50/60 p-6 text-sm text-ink">
            <span>Unable to load challenges. {challengesError}</span>
            <Button onClick={() => void refreshCatalog()} variant="outline" size="sm">
              Retry
            </Button>
          </div>
        ) : challenges.length === 0 ? (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-6 text-sm text-muted">
            <span>
              {hasActiveFilters
                ? 'No challenges match the selected filters.'
                : 'No published challenges found. Curators must certify and publish challenges before learners can start them.'}
            </span>
            {hasActiveFilters && (
              <Button onClick={clearFilters} variant="outline" size="sm">
                Clear Filters
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {challenges.map((c, i) => (
                <Reveal key={c.id} delay={i * 0.05} className="row-span-4 grid [grid-template-rows:subgrid]">
                  <ChallengeCard challenge={c} solved={completedIds.includes(c.id)} />
                </Reveal>
              ))}
            </div>
            {challengesHasMore && (
              <div className="mt-6 flex justify-center">
                <Button
                  onClick={() => void loadMoreChallenges()}
                  variant="outline"
                  disabled={challengesLoadingMore || challengesLoading}
                >
                  {challengesLoadingMore ? 'Loading more…' : 'Load More'}
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      <ScrollMarquee words={marqueeWords} />
    </div>
  );
}
