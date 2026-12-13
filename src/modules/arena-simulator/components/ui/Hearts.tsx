import React from 'react';
import { motion } from 'framer-motion';
import { HeartIcon } from 'lucide-react';
import { MAX_LIVES } from '../../utils/arena';

interface HeartsProps {
  left: number;
  total?: number;
  size?: 'sm' | 'md';
}

export function Hearts({ left, total = MAX_LIVES, size = 'md' }: HeartsProps) {
  const dim = size === 'sm' ? 'h-5 w-5' : 'h-7 w-7';
  return (
    <div className="flex items-center gap-1.5" role="img" aria-label={`${left} of ${total} lives left`}>
      {Array.from({ length: total }).map((_, i) => {
        const filled = i < left;
        return (
          <motion.span
            key={i}
            initial={false}
            animate={{ scale: filled ? 1 : 0.88, opacity: filled ? 1 : 0.6 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}>

            <HeartIcon
              className={`${dim} ${filled ? 'fill-bad-500 text-bad-500' : 'text-muted/60'}`}
              strokeWidth={filled ? 1.5 : 1.75}
              aria-hidden="true" />

          </motion.span>);

      })}
    </div>);

}