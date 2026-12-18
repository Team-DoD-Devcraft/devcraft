import React, { useRef, useState } from "react";
import { motion, useMotionValueEvent, useScroll, useSpring } from "framer-motion";
import { steps } from "../data/landing";
import { Reveal } from "./Reveal";
import { SplitHeading } from "./SplitHeading";

export function HowItWorks() {
  const listRef = useRef<HTMLOListElement>(null);
  const [reached, setReached] = useState(-1);
  const { scrollYProgress } = useScroll({
    target: listRef,
    offset: ["start 85%", "end 55%"]
  });
  const lineScale = useSpring(scrollYProgress, { stiffness: 120, damping: 24 });

  // Light up each step as the progress line reaches it
  useMotionValueEvent(lineScale, "change", (v) => {
    let idx = -1;
    steps.forEach((_, i) => {
      if (v >= i / steps.length + 0.02) idx = i;
    });
    setReached(idx);
  });

  return (
    <section id="how-it-works" className="scroll-mt-16 border-t border-line bg-white/40">
      <div className="mx-auto max-w-6xl px-6 py-24">
        <div className="max-w-xl">
          <SplitHeading
            text="How it works"
            className="text-3xl font-semibold tracking-tight text-ink md:text-5xl" />
          
          <Reveal delay={0.15}>
            <p className="mt-4 text-muted">
              A simple loop that moves you from understanding to confident building.
            </p>
          </Reveal>
        </div>

        <ol ref={listRef} className="relative mt-16 grid gap-12 md:grid-cols-3 md:gap-10">
          <div aria-hidden className="absolute left-6 right-6 top-6 hidden h-px bg-line md:block">
            <motion.div style={{ scaleX: lineScale }} className="h-px w-full origin-left bg-brand" />
          </div>

          {steps.map((step, i) => {
            const Icon = step.icon;
            const active = i <= reached;
            return (
              <Reveal
                as="li"
                key={step.title}
                delay={i * 0.1}
                y={56}
                scale={0.94}
                className="group relative">
                
                <span
                  className={`relative flex h-12 w-12 items-center justify-center rounded-xl ring-1 transition-[background-color,color,transform,box-shadow] duration-300 group-hover:-translate-y-1 ${
                  active ?
                  "bg-brand text-white ring-brand shadow-[0_12px_24px_-10px_rgba(31,94,255,0.6)]" :
                  "bg-white text-brand ring-line"}`
                  }>
                  
                  <Icon
                    className={`h-5 w-5 transition-transform duration-300 ${active ? "scale-110" : ""}`} />
                  
                </span>
                <p className="mt-8 text-sm font-medium text-brand">Step {i + 1}</p>
                <h3 className="mt-2 text-xl font-semibold text-ink">{step.title}</h3>
                <p className="mt-2 max-w-xs leading-relaxed text-muted">{step.description}</p>
              </Reveal>);

          })}
        </ol>
      </div>
    </section>);

}