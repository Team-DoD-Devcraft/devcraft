import React from 'react';
import { scoreTone } from '../../utils/puzzle';

const toneClass = {
  success: 'bg-success-50 text-success-700',
  warn: 'bg-warn-100 text-warn-700',
  danger: 'bg-danger-100 text-danger-700',
};

export function ScorePill({ score, total }: { score: number; total: number }) {
  return (
    <span
      className={`inline-flex h-8 min-w-[56px] items-center justify-center rounded-full px-3 font-mono text-sm font-semibold ${
        toneClass[scoreTone(score, total)]
      }`}
    >
      {score}/{total}
    </span>
  );
}
