import React, { useRef } from "react";
import { motion, useScroll, useSpring, useTransform } from "framer-motion";

const words = ["Learn", "Build", "Debug", "Improve", "Ship"];

function Row({ outlined }: {outlined?: boolean;}) {
  const items = [...words, ...words, ...words];
  return (
    <div className="flex shrink-0 items-center gap-10 pr-10">
      {items.map((w, i) =>
      <React.Fragment key={`${w}-${i}`}>
          <span
          className={`text-6xl font-semibold tracking-tightest md:text-8xl ${
          outlined ? "text-transparent" : "text-ink"}`
          }
          style={outlined ? { WebkitTextStroke: "1.5px rgba(31,94,255,0.55)" } : undefined}>
          
            {w}
          </span>
          <span className="font-mono text-3xl text-brand md:text-5xl">&lt;/&gt;</span>
        </React.Fragment>
      )}
    </div>);

}

/** Two oversized rows of text sliding in opposite directions as you scroll. */
export function ScrollMarquee() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const smooth = useSpring(scrollYProgress, { stiffness: 90, damping: 24 });
  const x1 = useTransform(smooth, [0, 1], ["0%", "-30%"]);
  const x2 = useTransform(smooth, [0, 1], ["-30%", "0%"]);

  return (
    <div
      ref={ref}
      aria-hidden
      className="select-none overflow-hidden border-t border-line py-14 md:py-20">
      
      <motion.div style={{ x: x1 }} className="flex whitespace-nowrap">
        <Row />
      </motion.div>
      <motion.div style={{ x: x2 }} className="mt-4 flex whitespace-nowrap">
        <Row outlined />
      </motion.div>
    </div>);

}