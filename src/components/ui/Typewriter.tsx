import React, { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

const EMPTY_WORDS: readonly string[] = [''];

function prefersReducedMotionSync(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export interface TypewriterProps {
  words: readonly string[];
  className?: string;
  textClassName?: string;
  cursorClassName?: string;
  typeSpeedMs?: number;
  deleteSpeedMs?: number;
  pauseMs?: number;
  hideCursorOnReducedMotion?: boolean;
}

/**
 * Character-by-character rotating typewriter extracted from Debug Arena so DevCraft
 * modules share identical typing cadence, blinking caret, and reduced-motion behavior.
 */
export function Typewriter({
  words,
  className = 'inline-flex min-h-[1.1em] items-baseline text-brand-600',
  textClassName,
  cursorClassName = 'caret-blink ml-1 inline-block h-[0.85em] w-[3px] translate-y-[0.08em] bg-brand-600',
  typeSpeedMs = 70,
  deleteSpeedMs = 35,
  pauseMs = 1800,
  hideCursorOnReducedMotion = false,
}: TypewriterProps) {
  const motionReduce = useReducedMotion();
  const reduce = Boolean(motionReduce) || prefersReducedMotionSync();
  const safeWords = words.length > 0 ? words : EMPTY_WORDS;
  const [index, setIndex] = useState(0);
  const [text, setText] = useState(reduce ? safeWords[0] : '');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (reduce || words.length === 0) return;
    const word = safeWords[index % safeWords.length];
    let t: number | undefined;
    if (!deleting && text === word) {
      t = window.setTimeout(() => setDeleting(true), pauseMs);
    } else if (deleting && text === '') {
      setDeleting(false);
      setIndex((i) => (i + 1) % safeWords.length);
    } else {
      t = window.setTimeout(
        () => setText(deleting ? word.slice(0, text.length - 1) : word.slice(0, text.length + 1)),
        deleting ? deleteSpeedMs : typeSpeedMs
      );
    }
    return () => window.clearTimeout(t);
  }, [text, deleting, index, words.length, safeWords, reduce, typeSpeedMs, deleteSpeedMs, pauseMs]);

  const displayedText = reduce ? safeWords[0] : text;
  const showCursor = !(reduce && hideCursorOnReducedMotion);

  return (
    <span className={className}>
      <span className="sr-only">{safeWords[0]}</span>
      <span aria-hidden="true" className={textClassName}>
        {displayedText}
      </span>
      {showCursor && <span aria-hidden="true" className={cursorClassName} />}
    </span>
  );
}
