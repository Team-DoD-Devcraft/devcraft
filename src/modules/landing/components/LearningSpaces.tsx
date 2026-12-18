import React, { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRightIcon } from "lucide-react";
import { spaces } from "../data/landing";
import { Reveal } from "./Reveal";
import { SplitHeading } from "./SplitHeading";
import { easeOut } from "../utils/motion";

export function LearningSpaces() {
  const [hovered, setHovered] = useState<number | null>(null);
  const featured = spaces[hovered ?? 0];
  const FeaturedIcon = featured.icon;

  return (
    <section id="learning-spaces" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-14 px-6 py-24 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SplitHeading
            text="Everything you need to keep moving."
            className="text-3xl font-semibold tracking-tight text-ink md:text-5xl md:leading-[1.1]" />
          
          <Reveal delay={0.2}>
            <p className="mt-4 max-w-sm text-muted">
              Five focused spaces, each designed for a different part of becoming a developer.
            </p>
          </Reveal>

          {/* Live preview that follows the hovered space */}
          <Reveal delay={0.3} y={40} scale={0.95}>
          <div className="mt-10 hidden max-w-sm overflow-hidden rounded-2xl bg-navy p-6 shadow-[0_24px_50px_-24px_rgba(11,20,48,0.5)] lg:block">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                  key={featured.title}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2, ease: easeOut }}>
                  
                <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-brand text-white">
                  <FeaturedIcon className="h-5 w-5" />
                </span>
                <p className="mt-6 text-lg font-semibold text-white">{featured.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-white/60">{featured.description}</p>
              </motion.div>
            </AnimatePresence>
            <div className="mt-6 flex gap-1.5" aria-hidden>
              {spaces.map((s, i) =>
                <span
                  key={s.title}
                  className={`h-1 rounded-full transition-[width,background-color] duration-200 ${
                  i === (hovered ?? 0) ? "w-6 bg-brand" : "w-1.5 bg-white/20"}`
                  } />

                )}
            </div>
          </div>
          </Reveal>
        </div>

        <ul className="border-y border-line" onMouseLeave={() => setHovered(null)}>
          {spaces.map((space, i) => {
            const Icon = space.icon;
            const isActive = hovered === i;
            return (
              <Reveal
                as="li"
                key={space.title}
                delay={i * 0.07}
                y={0}
                x={64}
                className={i > 0 ? "border-t border-line" : ""}>
                
                  <Link
                  to={`/login?redirect=${encodeURIComponent(space.to)}`}
                  onMouseEnter={() => setHovered(i)}
                  onFocus={() => setHovered(i)}
                  className="group relative flex items-center gap-5 px-4 py-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                  
                    {isActive &&
                  <motion.span
                    layoutId="spaces-hover"
                    className="absolute inset-0 rounded-xl bg-white shadow-[0_10px_30px_-14px_rgba(11,20,48,0.25)] ring-1 ring-line"
                    transition={{ type: "spring", stiffness: 420, damping: 36 }} />

                  }
                    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-brand transition-[background-color,color,border-color,transform] duration-200 group-hover:-rotate-6 group-hover:border-brand group-hover:bg-brand group-hover:text-white">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="relative flex-1 transition-transform duration-200 group-hover:translate-x-1">
                      <h3 className="font-semibold text-ink">{space.title}</h3>
                      <p className="mt-1 text-sm text-muted">{space.description}</p>
                    </div>
                    <ArrowUpRightIcon className="relative h-5 w-5 text-muted transition-[color,transform] duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand" />
                  </Link>
              </Reveal>);

          })}
        </ul>
      </div>
    </section>);

}