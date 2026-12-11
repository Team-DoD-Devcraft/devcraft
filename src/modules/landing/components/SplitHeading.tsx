import React from "react";
import { motion } from "framer-motion";
import { easeOut } from "../utils/motion";

type SplitHeadingProps = {text: string;className?: string;};

/** Heading whose words rise out of a mask one after another on scroll. */
export function SplitHeading({ text, className }: SplitHeadingProps) {
  const words = text.split(" ");
  return (
    <h2 className={className} aria-label={text}>
      <motion.span
        aria-hidden
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-60px" }}
        variants={{ show: { transition: { staggerChildren: 0.06 } } }}>
        
        {words.map((word, i) =>
        <span
          key={`${word}-${i}`}
          className={`inline-block overflow-hidden pb-1 align-bottom ${
          i < words.length - 1 ? "mr-[0.25em]" : ""}`
          }>
          
            <motion.span
            className="inline-block"
            variants={{
              hidden: { y: "110%", rotate: 4 },
              show: { y: 0, rotate: 0, transition: { duration: 0.3, ease: easeOut } }
            }}>
            
              {word}
            </motion.span>
          </span>
        )}
      </motion.span>
    </h2>);

}