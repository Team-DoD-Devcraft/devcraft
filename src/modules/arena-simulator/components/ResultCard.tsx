import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
type Tone = 'ok' | 'bad' | 'warn';
const ring: Record<Tone, string> = {
  ok: 'bg-ok-50 text-ok-600',
  bad: 'bg-bad-50 text-bad-500',
  warn: 'bg-warn-50 text-warn-500'
};
const pulse: Record<Tone, string> = {
  ok: 'border-ok-500/40',
  bad: 'border-bad-500/40',
  warn: 'border-warn-500/40'
};
interface ResultCardProps {
  tone: Tone;
  icon: LucideIcon;
  title: string;
  subtitle?: React.ReactNode;
  corner?: React.ReactNode;
  children: React.ReactNode;
  solidIcon?: boolean;
  maxWidth?: string;
}
export function ResultCard({
  tone,
  icon: Icon,
  title,
  subtitle,
  corner,
  children,
  solidIcon = false,
  maxWidth = 'max-w-3xl'
}: ResultCardProps) {
  const reduce = useReducedMotion();
  return <section className={`relative mx-auto w-full ${maxWidth} rounded-3xl border border-line bg-white/95 p-6 shadow-card backdrop-blur-sm sm:p-10`}>
      {corner && <div className="absolute right-5 top-5">{corner}</div>}
      <div className="flex flex-col items-center text-center">
        <div className="relative">
          {!reduce && <motion.span aria-hidden="true" className={`absolute inset-0 rounded-full border-2 ${pulse[tone]}`} initial={{
          scale: 1,
          opacity: 0.8
        }} animate={{
          scale: 1.45,
          opacity: 0
        }} transition={{
          duration: 0.3,
          ease: 'easeOut',
          delay: 0.2
        }} />}
          <motion.div className={`grid h-24 w-24 place-items-center rounded-full ${ring[tone]}`} initial={reduce ? false : {
          scale: 0.96,
          opacity: 0
        }} animate={{
          scale: 1,
          opacity: 1
        }} transition={{
          duration: 0.25,
          ease: [0.23, 1, 0.32, 1]
        }}>
            {solidIcon ? <span className={`grid h-12 w-12 place-items-center rounded-full text-white ${tone === 'ok' ? 'bg-ok-600' : tone === 'bad' ? 'bg-bad-500' : 'bg-warn-500'}`}>
                <Icon className="h-7 w-7" strokeWidth={2.5} aria-hidden="true" />
              </span> : <Icon className="h-11 w-11" strokeWidth={2} aria-hidden="true" />}
          </motion.div>
        </div>
        <h2 className="mt-6 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{title}</h2>
        {subtitle && <p className="mt-2 max-w-lg text-base text-muted sm:text-lg">{subtitle}</p>}
      </div>
      <div className="mt-8 space-y-4">{children}</div>
    </section>;
}