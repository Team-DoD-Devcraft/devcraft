import React, { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { ArrowRightIcon, PlayCircleIcon, SparklesIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { DashboardPreview } from "./DashboardPreview";
import { RotatingWord } from "./RotatingWord";
import { useTilt } from "../hooks/usePointerMotion";
import { easeOut, fadeUp, stagger } from "../utils/motion";

const heroWords = ["build.", "ship.", "debug."];

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const previewY = useTransform(scrollYProgress, [0, 1], [0, 140]);
  const previewScale = useTransform(scrollYProgress, [0, 1], [1, 0.88]);
  const previewRotate = useTransform(scrollYProgress, [0, 1], [0, 14]);
  const copyY = useTransform(scrollYProgress, [0, 1], [0, 40]);
  const copyOpacity = useTransform(scrollYProgress, [0, 0.8], [1, 0.2]);
  const tilt = useTilt(5);

  return (
    <section ref={ref} className="overflow-hidden">
      <div className="mx-auto grid max-w-6xl items-center gap-16 px-6 py-20 lg:grid-cols-[1fr_1.05fr] lg:py-28">
        <motion.div
          style={{ y: copyY, opacity: copyOpacity }}
          variants={stagger(0.1, 0.07)}
          initial="hidden"
          animate="show">
          
          <motion.p variants={fadeUp} className="text-sm font-medium text-brand">
            Guided MERN stack learning
          </motion.p>
          <motion.h1
            variants={fadeUp}
            className="mt-5 text-5xl font-semibold leading-[1.08] tracking-tightest text-ink md:text-6xl">
            
            Turn what you learn into what you <RotatingWord words={heroWords} />
          </motion.h1>
          <motion.p variants={fadeUp} className="mt-6 max-w-md text-lg leading-relaxed text-muted">
            Interactive lessons, guided projects and debugging practice — with a developer
            community and mentors beside you.
          </motion.p>
          <motion.div variants={fadeUp} className="mt-10 flex flex-wrap items-center gap-6">
            <Link
              to="/signup"
              className="group inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-brand px-6 py-3 text-sm font-medium text-white shadow-[0_10px_24px_-10px_rgba(31,94,255,0.7)] transition-[background-color,transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:bg-brand-hover hover:shadow-[0_14px_28px_-10px_rgba(31,94,255,0.8)] active:translate-y-0 active:scale-[0.98]">
              
              Start learning
              <ArrowRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
            </Link>
            <a
              href="#how-it-works"
              className="group inline-flex items-center gap-2 whitespace-nowrap text-sm font-medium text-ink transition-colors duration-150 hover:text-brand">
              
              <PlayCircleIcon className="h-5 w-5 text-brand transition-transform duration-200 group-hover:scale-110" />
              See how it works
            </a>
          </motion.div>
        </motion.div>

        <motion.div
          style={{
            y: previewY,
            scale: previewScale,
            rotateX: previewRotate,
            transformPerspective: 1200
          }}
          className="relative">
          
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.3, ease: easeOut, delay: 0.25 }}
            style={{ rotateX: tilt.rotateX, rotateY: tilt.rotateY, transformPerspective: 1200 }}
            onMouseMove={tilt.onMouseMove}
            onMouseLeave={tilt.onMouseLeave}>
            
            <DashboardPreview />
          </motion.div>

          {/* Floating achievement chip */}
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.3, ease: easeOut, delay: 1.1 }}
            className="absolute -bottom-5 -left-4 hidden sm:block"
            aria-hidden>
            
            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ duration: 4, ease: "easeInOut", repeat: Infinity }}
              className="flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 shadow-[0_16px_40px_-16px_rgba(11,20,48,0.3)]">
              
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
                <SparklesIcon className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-semibold text-ink">Lesson completed</p>
                <p className="text-[11px] text-muted">+50 XP · Components and Props</p>
              </div>
            </motion.div>
          </motion.div>
        </motion.div>
      </div>
    </section>);

}