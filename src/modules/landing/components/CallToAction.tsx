import React, { useRef } from "react";
import { motion, useScroll, useSpring, useTransform } from "framer-motion";
import { ArrowRightIcon, CodeXmlIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { useMagnetic } from "../hooks/usePointerMotion";

const MotionLink = motion.create(Link);

export function CallToAction() {
  const ref = useRef<HTMLDivElement>(null);
  const magnet = useMagnetic(0.25);

  // Panel grows into place as it scrolls into view
  const { scrollYProgress: enter } = useScroll({ target: ref, offset: ["start end", "center center"] });
  const enterSmooth = useSpring(enter, { stiffness: 120, damping: 26 });
  const scale = useTransform(enterSmooth, [0, 1], [0.84, 1]);
  const radius = useTransform(enterSmooth, [0, 1], [56, 16]);
  const opacity = useTransform(enterSmooth, [0, 0.5], [0.3, 1]);
  const contentY = useTransform(enterSmooth, [0, 1], [60, 0]);

  // Brand mark drifts across the whole pass
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const iconRotate = useTransform(scrollYProgress, [0, 1], [-30, 30]);
  const iconY = useTransform(scrollYProgress, [0, 1], [60, -60]);

  return (
    <section className="px-6 pb-24">
      <motion.div
        ref={ref}
        style={{ scale, borderRadius: radius, opacity }}
        className="relative mx-auto max-w-6xl overflow-hidden bg-brand px-8 py-16 text-center md:py-24">
        
        <motion.div
          aria-hidden
          style={{ rotate: iconRotate, y: iconY }}
          className="pointer-events-none absolute -right-10 top-1/2 -mt-24 hidden text-white/10 md:block">
          
          <CodeXmlIcon className="h-48 w-48" strokeWidth={1.5} />
        </motion.div>
        <motion.div
          aria-hidden
          style={{ rotate: iconRotate, y: contentY }}
          className="pointer-events-none absolute -left-8 bottom-6 hidden text-white/10 md:block">
          
          <CodeXmlIcon className="h-28 w-28" strokeWidth={1.5} />
        </motion.div>

        <motion.div style={{ y: contentY }} className="relative">
          <h2 className="text-3xl font-semibold tracking-tight text-white md:text-5xl">
            Your next step starts here.
          </h2>
          <p className="mx-auto mt-4 max-w-md text-white/80">
            Join developers learning the MERN stack by building real projects.
          </p>
          <MotionLink
            to="/signup"
            style={{ x: magnet.x, y: magnet.y }}
            onMouseMove={magnet.onMouseMove}
            onMouseLeave={magnet.onMouseLeave}
            whileTap={{ scale: 0.97 }}
            className="group relative mt-8 inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-white px-7 py-3.5 text-sm font-medium text-brand shadow-[0_12px_30px_-12px_rgba(11,20,48,0.5)] transition-colors duration-150 hover:bg-brand-tint">
            
            Create account
            <ArrowRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
          </MotionLink>
          <p className="mt-5 text-sm text-white/80">
            Already learning with us?{" "}
            <Link
              to="/login"
              className="font-medium text-white underline decoration-white/40 underline-offset-4 transition-[text-decoration-color] duration-150 hover:decoration-white">
              
              Log in
            </Link>
          </p>
        </motion.div>
      </motion.div>
    </section>);

}