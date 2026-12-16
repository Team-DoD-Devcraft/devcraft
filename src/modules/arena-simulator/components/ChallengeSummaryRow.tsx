import React from 'react';
import { TechMark } from './ui/TechMark';
import { Badge, DifficultyBadge } from './ui/Badge';
import type { Challenge } from '../types/arena';

export function ChallengeSummaryRow({ challenge }: {challenge: Challenge;}) {
  return (
    <div className="flex items-center gap-4">
      <TechMark tech={challenge.tech} size="md" />
      <div className="min-w-0 flex-1 text-left">
        <p className="truncate text-lg font-bold text-ink">{challenge.title}</p>
        <div className="mt-1.5 flex flex-wrap gap-2">
          <Badge tone={challenge.tech === 'React' ? 'react' : 'ok'}>{challenge.tech}</Badge>
          <DifficultyBadge difficulty={challenge.difficulty} />
          <Badge tone="brand" mono>
            {challenge.xp} XP
          </Badge>
        </div>
      </div>
    </div>);

}