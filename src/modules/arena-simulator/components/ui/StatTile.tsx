import React from "react";
import type { LucideIcon } from "lucide-react";
type Tone = 'brand' | 'bad' | 'warn' | 'ok';
const toneClasses: Record<Tone, string> = {
  brand: 'bg-brand-50 text-brand-600',
  bad: 'bg-bad-50 text-bad-500',
  warn: 'bg-warn-50 text-warn-500',
  ok: 'bg-ok-50 text-ok-600'
};
interface StatTileProps {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  tone?: Tone;
}
export function StatTile({
  icon: Icon,
  label,
  value,
  tone = 'brand'
}: StatTileProps) {
  return <div className="flex items-center gap-4 rounded-2xl border border-line bg-white/90 p-5 shadow-card backdrop-blur-sm">
      <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-xl ${toneClasses[tone]}`}>
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-muted">{label}</p>
        <div className="mt-0.5 text-3xl font-bold tracking-tight text-ink">{value}</div>
      </div>
    </div>;
}