import React from 'react';
import type { Difficulty } from '../../types/arena';

type Tone = 'brand' | 'ok' | 'warn' | 'bad' | 'neutral' | 'react';

const tones: Record<Tone, string> = {
  brand: 'bg-brand-50 text-brand-700 ring-brand-100',
  ok: 'bg-ok-50 text-ok-700 ring-ok-100',
  warn: 'bg-warn-50 text-warn-700 ring-warn-100',
  bad: 'bg-bad-50 text-bad-700 ring-bad-100',
  neutral: 'bg-white/70 text-muted ring-line',
  react: 'bg-react-50 text-react-500 ring-react-50'
};

interface BadgeProps {
  children: React.ReactNode;
  tone?: Tone;
  mono?: boolean;
  className?: string;
}

export function Badge({ children, tone = 'neutral', mono = false, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${mono ? 'font-mono' : ''} ${tones[tone]} ${className}`}>

      {children}
    </span>);

}

const difficultyTone: Record<Difficulty, Tone> = {
  Beginner: 'ok',
  Intermediate: 'warn',
  Advanced: 'bad'
};

export function DifficultyBadge({ difficulty }: {difficulty: Difficulty;}) {
  return <Badge tone={difficultyTone[difficulty]}>{difficulty}</Badge>;
}

export function SampleBadge({ label = 'Sample data' }: {label?: string;}) {
  return (
    <Badge tone="neutral" mono className="font-medium">
      {label}
    </Badge>);

}