import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightIcon, CircleCheckIcon, ClockIcon } from 'lucide-react';
import { TechMark } from './ui/TechMark';
import { Badge, DifficultyBadge } from './ui/Badge';
import type { Challenge } from '../types/arena';

export function ChallengeCard({ challenge, solved, draft }: {
  challenge: Challenge;
  solved: boolean;
  draft?: { technology: string; prompt: string; expected: string[] };
}) {
  return (
    <article className="group relative row-span-4 grid gap-y-5 rounded-2xl border border-line bg-white p-6 transition-[transform,box-shadow,border-color] duration-200 ease-out [grid-template-rows:subgrid] hover:-translate-y-1 hover:border-brand-200 hover:shadow-lift">
      <div>
        <div className="flex items-start justify-between gap-3">
          <TechMark tech={challenge.tech} />
          <div className="flex flex-wrap justify-end gap-1.5">
            {draft && <Badge tone="neutral">Draft</Badge>}
            {solved &&
            <Badge tone="ok">
                <CircleCheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
                Solved
              </Badge>
            }
            <DifficultyBadge difficulty={challenge.difficulty} />
          </div>
        </div>
        <h3 className="mt-5 text-xl font-bold tracking-tight text-ink">{challenge.title}</h3>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">
          <span>{draft?.technology ?? challenge.technology ?? challenge.tech}</span>
          <span aria-hidden="true">•</span>
          <span className="font-mono">{challenge.xp} XP</span>
          <span aria-hidden="true">•</span>
          <span className="inline-flex items-center gap-1">
            <ClockIcon className="h-3.5 w-3.5" aria-hidden="true" />
            {challenge.minutes} min
          </span>
        </p>
      </div>

      <p className="text-[15px] leading-relaxed text-ink-soft/80">{challenge.summary}</p>

      {draft ? (
        <details className="row-span-2 border-t border-line pt-4">
          <summary className="cursor-pointer font-semibold text-brand-700">View draft details</summary>
          <p className="mt-3 text-sm">{draft.prompt}</p>
          <ul className="mt-2 list-disc pl-5 text-sm">{draft.expected.map(line => <li key={line}>{line}</li>)}</ul>
        </details>
      ) : <>
      <div className="border-t border-line pt-4">
        <p className="text-sm font-semibold text-muted">What you'll practise</p>
        <ul className="mt-2.5 space-y-1.5">
          {challenge.practise.map((p) =>
          <li key={p} className="flex items-center gap-2.5 text-sm text-ink-soft">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
              {p}
            </li>
          )}
        </ul>
      </div>

      <Link
        to={`/arena/${challenge.id}`}
        className="inline-flex h-11 items-center justify-center gap-2 self-end rounded-xl border border-brand-200 font-semibold text-brand-700 transition-[background-color,border-color,color] duration-150 ease-out after:absolute after:inset-0 after:rounded-2xl group-hover:border-brand-600 group-hover:bg-brand-600 group-hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400">

        {solved ? 'Replay Challenge' : 'Start Challenge'}
        <ArrowRightIcon className="h-4 w-4 transition-transform duration-150 ease-out group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
      </>}
    </article>);

}