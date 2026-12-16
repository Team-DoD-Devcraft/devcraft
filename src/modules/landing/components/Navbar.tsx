import React, { useState } from "react";
import { motion, useMotionValueEvent, useScroll } from "framer-motion";
import { ArrowRightIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { Logo } from "./Logo";
import { navLinks } from "../data/landing";
import { easeOut } from "../utils/motion";

export function Navbar() {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, "change", (v) => setScrolled(v > 12));

  return (
    <motion.header
      initial={{ y: -16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.3, ease: easeOut }}
      className={`sticky top-0 z-30 border-b bg-navy transition-[box-shadow,border-color] duration-200 ${
      scrolled ? "border-white/10 shadow-[0_8px_30px_-12px_rgba(11,20,48,0.6)]" : "border-transparent"}`
      }>
      
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Logo inverted />
        <ul className="hidden items-center gap-8 md:flex">
          {navLinks.map((link) =>
          <li key={link.label}>
              <a
              href={link.href}
              className="group relative py-1 text-sm text-white/70 transition-colors duration-150 hover:text-white">
              
                {link.label}
                <span className="absolute inset-x-0 -bottom-0.5 h-px origin-left scale-x-0 bg-brand transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-x-100" />
              </a>
            </li>
          )}
        </ul>
        <div className="flex items-center gap-5">
          <Link
            to="/login"
            className="hidden text-sm text-white/70 transition-colors duration-150 hover:text-white sm:block">
            
            Log in
          </Link>
          <Link
            to="/signup"
            className="group inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white transition-[background-color,transform] duration-150 hover:bg-brand-hover active:scale-[0.97]">
            
            Get started
            <ArrowRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </nav>
    </motion.header>);

}