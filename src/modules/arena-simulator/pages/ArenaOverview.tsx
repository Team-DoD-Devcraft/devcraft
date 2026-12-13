import React from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronRightIcon, PlayIcon, StarIcon, TerminalIcon, TrophyIcon } from 'lucide-react';
import { useArena } from '../hooks/useArena';
import { challenges } from '../data/challenges';
import { heroWords, marqueeWords } from '../data/navigation';
import { Typewriter } from '../components/Typewriter';
import { ScrollMarquee } from '../components/ScrollMarquee';
import { ChallengeCard } from '../components/ChallengeCard';
import { Button } from '../components/ui/Button';
import { Reveal } from '../../../components/ui/Reveal';
import { StatTile } from '../components/ui/StatTile';
import { CountUp } from '../components/ui/CountUp';
import { TechMark } from '../components/ui/TechMark';
import { SampleBadge } from '../components/ui/Badge';

export function ArenaOverview() {
  const { profile, completedIds } = useArena();
  const reduce = useReducedMotion();
  const next = challenges.find((c) => !completedIds.includes(c.id)) ?? challenges[0];

  if (!next) return <p className="rounded-2xl border border-line bg-white p-6">No sample challenges are available.</p>;

  return (
    <div className="space-y-8">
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
            <Button to={`/arena/${next.id}`} size="lg" icon={<PlayIcon className="h-4 w-4 fill-current" aria-hidden="true" />}>
              Start New Challenge
            </Button>
            <Button to="/leaderboard" variant="outline" size="lg" icon={<TrophyIcon className="h-4 w-4" aria-hidden="true" />}>
              See the leaderboard
            </Button>
          </div>
        </div>

        <motion.div
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1], delay: 0.1 }}>

          <Link
            to={`/arena/${next.id}`}
            className="group block rounded-2xl border border-line bg-white/95 p-6 shadow-card backdrop-blur-sm transition-[transform,box-shadow,border-color] duration-200 ease-out hover:-translate-y-1 hover:border-brand-200 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400">

            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-muted">Your next challenge</p>
              <SampleBadge />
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
                aria-hidden="true" />

            </div>
            <div className="mt-5 overflow-hidden rounded-xl bg-navy-950 px-4 py-3 font-mono text-[13px] ring-1 ring-navy-700">
              <p className="text-syntax-com">{`// ${next.fileName} — bug detected`}</p>
              <p className="mt-1 text-syntax-base">
                <span className="text-white/30">7 </span>
                <span className="underline decoration-bad-500 decoration-wavy underline-offset-4">{next.bugLine}</span>
              </p>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-muted">{next.summary.split('. ')[0]}.</p>
          </Link>
        </motion.div>
      </section>

      <section aria-label="Your arena stats" className="grid gap-4 sm:grid-cols-2">
        <Reveal>
          <StatTile icon={TrophyIcon} label="Challenges solved" value={<CountUp value={profile.solved} />} />
        </Reveal>
        <Reveal delay={0.1}>
          <StatTile icon={StarIcon} tone="warn" label="Arena XP earned" value={<CountUp value={profile.arenaXp} />} />
        </Reveal>
      </section>

      <section aria-labelledby="available" className="rounded-3xl border border-line bg-white/70 p-5 backdrop-blur-sm sm:p-7">
        <div className="flex items-center justify-between">
          <h2 id="available" className="text-2xl font-bold tracking-tight text-ink">
            Available Challenges
          </h2>
          <SampleBadge />
        </div>
        <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {challenges.map((c, i) =>
          <Reveal key={c.id} delay={i * 0.05} className="row-span-4 grid [grid-template-rows:subgrid]">
              <ChallengeCard challenge={c} solved={completedIds.includes(c.id)} />
            </Reveal>
          )}
        </div>
      </section>

      <ScrollMarquee words={marqueeWords} />
    </div>);

}
