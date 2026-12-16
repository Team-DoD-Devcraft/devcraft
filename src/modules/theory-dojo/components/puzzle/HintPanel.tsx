import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDownIcon, LightbulbIcon } from 'lucide-react';

export function HintPanel({ hint, id }: { hint: string; id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl border border-line bg-white">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={id}
        className="group flex w-full items-center gap-4 rounded-xl p-4 text-left transition-colors duration-150 hover:bg-subtle/60"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-tip-100">
          <LightbulbIcon className="h-5 w-5 text-tip-700" />
        </span>
        <span className="flex-1">
          <span className="block font-semibold">Hint</span>
          <span className="block text-sm text-muted">
            {open ? 'Here is a nudge in the right direction.' : 'Need a hint? Click to reveal a helpful tip.'}
          </span>
        </span>
        <ChevronDownIcon
          className={`h-5 w-5 text-muted transition-transform duration-200 ease-snappy ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            className="overflow-hidden"
          >
            <p className="border-t border-line px-4 py-4 pl-[72px] text-[15px] text-ink/80">{hint}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
