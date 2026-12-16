import React from "react";
import { motion } from "framer-motion";
import { easeOut } from "../utils/motion";

type RevealProps = {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  x?: number;
  scale?: number;
  className?: string;
  as?: "div" | "li";
};

export function Reveal({
  children,
  delay = 0,
  y = 32,
  x = 0,
  scale = 1,
  className,
  as = "div"
}: RevealProps) {
  const Component = as === "li" ? motion.li : motion.div;
  return (
    <Component
      className={className}
      initial={{ opacity: 0, y, x, scale }}
      whileInView={{ opacity: 1, y: 0, x: 0, scale: 1 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.3, ease: easeOut, delay }}>
      
      {children}
    </Component>);

}