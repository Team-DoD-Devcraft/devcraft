import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export function ScoreSegments({ results }: { results: boolean[] }) {
  const reduce = useReducedMotion();
  return (
    <div className="flex gap-1.5" aria-hidden>
      {results.map((ok, i) => (
        <motion.span
          key={i}
          className={`h-2 flex-1 origin-left rounded-full ${ok ? 'bg-success' : 'bg-danger'}`}
          initial={reduce ? false : { scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1], delay: 0.15 + i * 0.05 }}
        />
      ))}
    </div>
  );
}
