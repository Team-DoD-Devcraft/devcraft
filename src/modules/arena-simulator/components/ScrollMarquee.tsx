import React, { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';

export function ScrollMarquee({ words }: {words: string[];}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const xForward = useTransform(scrollYProgress, [0, 1], reduce ? ['0%', '0%'] : ['0%', '-28%']);
  const xBackward = useTransform(scrollYProgress, [0, 1], reduce ? ['-20%', '-20%'] : ['-28%', '0%']);
  const repeated = [...words, ...words, ...words];

  const Row = ({ outline }: {outline: boolean;}) =>
  <>
      {repeated.map((w, i) =>
    <React.Fragment key={`${w}-${i}`}>
          <span className={outline ? 'text-outline' : 'text-ink'}>{w}</span>
          <span className="font-mono text-[0.5em] text-brand-500">{'</>'}</span>
        </React.Fragment>
    )}
    </>;


  return (
    <div ref={ref} aria-hidden="true" className="relative -mx-4 overflow-hidden py-6 sm:-mx-6 lg:-mx-8">
      <motion.div
        style={{ x: xForward }}
        className="flex items-center gap-10 whitespace-nowrap text-6xl font-extrabold tracking-tight md:text-8xl">

        <Row outline={false} />
      </motion.div>
      <motion.div
        style={{ x: xBackward }}
        className="mt-2 flex items-center gap-10 whitespace-nowrap text-6xl font-extrabold tracking-tight md:text-8xl">

        <Row outline />
      </motion.div>
    </div>);

}