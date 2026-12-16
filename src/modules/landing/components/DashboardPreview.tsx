import React, { useRef, useState } from "react";
import { motion, useInView } from "framer-motion";
import { BellIcon, CheckIcon, ChevronRightIcon, CodeXmlIcon } from "lucide-react";
import { sidebarItems, streakDays } from "../data/landing";
import { useCountUp } from "../hooks/useCountUp";
import { easeOut } from "../utils/motion";

export function DashboardPreview() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });
  const [activeItem, setActiveItem] = useState(0);
  const xp = useCountUp(1250, inView, 1.4);
  const lessons = useCountUp(12, inView, 1.2);
  const projects = useCountUp(2, inView, 1);

  return (
    <div
      ref={ref}
      className="overflow-hidden rounded-2xl border border-line bg-white shadow-[0_30px_70px_-28px_rgba(11,20,48,0.35)]"
      aria-label="Preview of the DevCraft learner dashboard"
      role="img">
      
      <div className="flex">
        {/* Sidebar */}
        <aside className="hidden w-40 shrink-0 bg-navy p-3 sm:block" onMouseLeave={() => setActiveItem(0)}>
          <div className="mb-5 flex items-center gap-1.5 px-2 pt-1">
            <CodeXmlIcon className="h-3.5 w-3.5 text-brand" />
            <span className="text-[11px] font-semibold text-white">DevCraft</span>
          </div>
          <ul className="space-y-0.5">
            {sidebarItems.map((item, i) =>
            <li
              key={item}
              onMouseEnter={() => setActiveItem(i)}
              className={`relative cursor-default rounded-md px-2 py-1.5 text-[10px] transition-colors duration-150 ${
              activeItem === i ? "font-medium text-white" : "text-white/55"}`
              }>
              
                {activeItem === i &&
              <motion.span
                layoutId="dash-sidebar-active"
                className="absolute inset-0 rounded-md bg-brand"
                transition={{ type: "spring", stiffness: 500, damping: 38 }} />

              }
                <span className="relative">{item}</span>
              </li>
            )}
          </ul>
        </aside>

        {/* Main */}
        <div className="flex-1 bg-canvas p-4">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-[12px] font-semibold text-ink">Welcome back, Kaushalya</p>
              <p className="text-[10px] text-muted">Continue where you left off.</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="relative">
                <BellIcon className="h-3.5 w-3.5 text-muted" />
                <motion.span
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={inView ? { scale: 1, opacity: 1 } : {}}
                  transition={{ delay: 1.6, duration: 0.2, ease: easeOut }}
                  className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-brand" />
                
              </span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[9px] font-semibold text-white">
                K
              </span>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-3">
            <div className="col-span-3 rounded-xl border border-line bg-white p-3">
              <p className="text-[10px] text-muted">MERN Stack Fundamentals</p>
              <p className="mt-0.5 text-[12px] font-semibold text-ink">Components and Props</p>
              <div className="mt-3 flex items-center justify-between text-[9px] text-muted">
                <span>Lesson 4 of 8</span>
                <span>50%</span>
              </div>
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-line">
                <motion.div
                  className="h-1 w-full origin-left rounded-full bg-brand"
                  initial={{ scaleX: 0 }}
                  animate={inView ? { scaleX: 0.5 } : {}}
                  transition={{ delay: 0.6, duration: 1, ease: easeOut }} />
                
              </div>
              <div className="mt-3 rounded-md bg-brand py-1.5 text-center text-[10px] font-medium text-white">
                Continue learning
              </div>
            </div>

            <div className="col-span-2 rounded-xl border border-line bg-white p-3">
              <p className="text-[10px] text-muted">Streak</p>
              <p className="mt-0.5 text-[12px] font-semibold text-ink">5 days</p>
              <div className="mt-3 flex justify-between">
                {streakDays.map((d, i) =>
                <motion.span
                  key={d.day}
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={inView ? { opacity: 1, scale: 1 } : {}}
                  transition={{ delay: 0.7 + i * 0.05, duration: 0.2, ease: easeOut }}
                  className={`flex h-3.5 w-3.5 items-center justify-center rounded-full ${
                  d.done ? "bg-brand" : "bg-line"}`
                  }>
                  
                    {d.done && <CheckIcon className="h-2 w-2 text-white" strokeWidth={3} />}
                  </motion.span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center divide-x divide-line rounded-xl border border-line bg-white text-[9px] text-muted">
            <span className="flex-1 px-3 py-2">
              <b className="font-semibold tabular-nums text-ink">{xp.toLocaleString()}</b> XP
            </span>
            <span className="flex-1 px-3 py-2">
              <b className="font-semibold tabular-nums text-ink">{lessons}</b> lessons
            </span>
            <span className="flex-1 px-3 py-2">
              <b className="font-semibold tabular-nums text-ink">{projects}</b> projects
            </span>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl border border-line bg-white p-3">
            <div>
              <p className="text-[10px] text-muted">Recommended</p>
              <p className="text-[11px] font-semibold text-ink">JavaScript Fundamentals</p>
            </div>
            <ChevronRightIcon className="h-3.5 w-3.5 text-muted" />
          </div>
        </div>
      </div>
    </div>);

}