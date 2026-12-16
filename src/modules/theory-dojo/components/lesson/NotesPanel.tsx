import React from 'react';
import { LightbulbIcon } from 'lucide-react';
import { CodeBlock } from '../code/CodeBlock';
import { Reveal } from '../../../../components/ui/Reveal';
import type { NoteSection } from '../../types/learning';

interface NotesPanelProps {
  sections?: NoteSection[];
  keyTakeaway?: string;
}

export function NotesPanel({ sections = [], keyTakeaway }: NotesPanelProps) {
  if (sections.length === 0 && !keyTakeaway) {
    return <p className="text-sm text-muted">No lesson notes available.</p>;
  }

  return (
    <div className="space-y-10">
      {sections.map((section, i) => (
        <Reveal key={section.id}>
          <article aria-labelledby={section.id}>
            <h2
              id={section.id}
              className={`font-bold tracking-tight text-ink ${i === 0 ? 'text-2xl md:text-3xl' : 'text-xl'}`}
            >
              {section.title}
            </h2>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">{section.body}</p>
            {section.code && <CodeBlock className="mt-5" code={section.code} label={section.label} copyable />}
          </article>
        </Reveal>
      ))}
      {keyTakeaway && (
        <Reveal>
          <div className="flex items-start gap-4 rounded-2xl border border-tip-100 bg-tip-50 p-5">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-tip-100">
              <LightbulbIcon className="h-5 w-5 text-tip-700" />
            </span>
            <div>
              <h3 className="font-semibold text-ink">Key takeaway</h3>
              <p className="mt-1 text-ink/80">{keyTakeaway}</p>
            </div>
          </div>
        </Reveal>
      )}
    </div>
  );
}
