import React, { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

export function Typewriter({ words }: {words: string[];}) {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [text, setText] = useState(reduce ? words[0] : '');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (reduce) return;
    const word = words[index % words.length];
    let t: number | undefined;
    if (!deleting && text === word) {
      t = window.setTimeout(() => setDeleting(true), 1800);
    } else if (deleting && text === '') {
      setDeleting(false);
      setIndex((i) => i + 1);
    } else {
      t = window.setTimeout(
        () => setText(deleting ? word.slice(0, text.length - 1) : word.slice(0, text.length + 1)),
        deleting ? 35 : 70
      );
    }
    return () => window.clearTimeout(t);
  }, [text, deleting, index, words, reduce]);

  return (
    <span className="inline-flex min-h-[1.1em] items-baseline text-brand-600">
      <span className="sr-only">{words[0]}</span>
      <span aria-hidden="true">{text}</span>
      <span aria-hidden="true" className="caret-blink ml-1 inline-block h-[0.85em] w-[3px] translate-y-[0.08em] bg-brand-600" />
    </span>);

}