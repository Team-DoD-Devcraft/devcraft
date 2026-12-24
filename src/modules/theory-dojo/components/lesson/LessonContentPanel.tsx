import React, { KeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CirclePlayIcon, NotebookTextIcon } from 'lucide-react';
import { Panel } from '../../../../components/ui/Panel';
import { NotesPanel } from './NotesPanel';
import { VideoPanel } from './VideoPanel';
import type { NoteSection, VideoLessonData } from '../../types/learning';

export type LessonTab = 'notes' | 'video';

const tabs: { id: LessonTab; label: string; icon: typeof NotebookTextIcon }[] = [
  { id: 'notes', label: 'Notes', icon: NotebookTextIcon },
  { id: 'video', label: 'Video lesson', icon: CirclePlayIcon },
];

interface LessonContentPanelProps {
  tab: LessonTab;
  onTabChange: (tab: LessonTab) => void;
  courseTitle?: string;
  lessonId?: number;
  sections?: NoteSection[];
  keyTakeaway?: string;
  video?: VideoLessonData | null;
  hasTranscript?: boolean;
  onOpenTranscript?: () => void;
  learningOutcomes?: string[];
  nextLesson?: { title: string; meta: string; to?: string } | null;
  onVerifyCheckpoint?: (sec: number, answer: string) => Promise<{ isCorrect: boolean; explanation?: string }>;
}

export function LessonContentPanel({
  tab,
  onTabChange,
  courseTitle,
  lessonId,
  sections,
  keyTakeaway,
  video,
  hasTranscript,
  onOpenTranscript,
  learningOutcomes,
  nextLesson,
  onVerifyCheckpoint,
}: LessonContentPanelProps) {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      onTabChange(tab === 'notes' ? 'video' : 'notes');
    }
  };

  return (
    <Panel className="overflow-hidden">
      <div
        role="tablist"
        aria-label="Lesson format"
        className="flex gap-2 border-b border-line px-4 md:px-6"
        onKeyDown={onKeyDown}
      >
        {tabs.map((t) => {
          const active = t.id === tab;
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={active}
              aria-controls={`panel-${t.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => onTabChange(t.id)}
              className={`relative flex items-center gap-2 px-3 py-4 text-sm font-semibold transition-colors duration-150 ${
                active ? 'text-primary' : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className="h-[18px] w-[18px]" />
              {t.label}
              {active && (
                <motion.span
                  layoutId="lesson-tab-underline"
                  className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-primary"
                  transition={{ type: 'spring', stiffness: 520, damping: 42 }}
                />
              )}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="p-5 md:p-7">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          >
            {tab === 'notes' ? (
              <NotesPanel sections={sections} keyTakeaway={keyTakeaway} />
            ) : (
              <VideoPanel
                courseTitle={courseTitle}
                lessonId={lessonId}
                video={video}
                hasTranscript={hasTranscript}
                onOpenTranscript={onOpenTranscript}
                learningOutcomes={learningOutcomes}
                nextLesson={nextLesson}
                onVerifyCheckpoint={onVerifyCheckpoint}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </Panel>
  );
}
