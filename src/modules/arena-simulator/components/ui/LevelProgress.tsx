import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { levelInfo } from '../../utils/arena';

export function LevelBar({ xp }: {xp: number;}) {
  const reduce = useReducedMotion();
  const info = levelInfo(xp);
  return (
    <div
      className="relative h-3 w-full overflow-hidden rounded-full bg-line"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={info.needed}
      aria-valuenow={info.into}
      aria-label={`${info.percent}% toward level ${info.next}`}>

      <motion.div
        className="h-full rounded-full bg-brand-600"
        initial={reduce ? false : { width: 0 }}
        whileInView={{ width: `${info.percent}%` }}
        viewport={{ once: true }}
        transition={{ duration: 0.3, ease: [0.23, 1, 0.32, 1], delay: 0.1 }} />

    </div>);

}