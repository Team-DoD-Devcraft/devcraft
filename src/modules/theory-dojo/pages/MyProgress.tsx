import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpenIcon, SparklesIcon } from 'lucide-react';
import { BackLink } from '../../../components/ui/BackLink';
import { Panel } from '../../../components/ui/Panel';
import { Button } from '../../../components/ui/Button';
import { MentorHelpButton } from '../../../components/ui/MentorHelpButton';
import { StreakFlame } from '../../../components/ui/StreakFlame';
import { CountUp } from '../../../components/ui/CountUp';
import { Reveal } from '../../../components/ui/Reveal';
import { ProgressRow } from '../components/progress/ProgressRow';
import { fetchUserProgress } from '../services/theoryDojoApi';
import type { ProgressInsight, ProgressLesson, ProgressStats } from '../types/learning';

type Filter = 'all' | 'completed' | 'practice';

const filters: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'completed', label: 'Completed' },
  { id: 'practice', label: 'Needs practice' },
];

export function MyProgress() {
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [stats, setStats] = useState<ProgressStats>({ lessonsCompleted: 0, streakDays: 0, week: [] });
  const [insight, setInsight] = useState<ProgressInsight | null>(null);
  const [lessons, setLessons] = useState<ProgressLesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadProgress = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await fetchUserProgress('react-fundamentals');
      setStats(payload.stats);
      setInsight(payload.insight);
      setLessons(payload.lessons);
      setOpenId(payload.lessons[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load learner progress.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  const visible = lessons.filter((lesson) => {
    const latest = lesson.attempts[0];
    if (!latest) return filter === 'all';
    const passed = latest.score === latest.total;
    if (filter === 'completed') return passed;
    if (filter === 'practice') return !passed;
    return true;
  });

  if (loading) {
    return (
      <Panel className="p-8 text-center">
        <p className="text-sm font-medium text-muted">Loading your progress...</p>
      </Panel>
    );
  }

  if (error) {
    return (
      <Panel className="mx-auto max-w-xl p-8 text-center">
        <h2 className="text-xl font-bold text-ink">Unable to load progress</h2>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <Button className="mt-5" onClick={loadProgress}>
          Retry
        </Button>
      </Panel>
    );
  }

  return (
    <div>
      <BackLink to="/theory-dojo" label="Back to lessons" />
      <div className="mt-4 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight md:text-[40px] md:leading-tight">My Progress</h1>
          <p className="mt-2 text-muted">See how far you've come and what to practise next.</p>
        </div>
        <MentorHelpButton />
      </div>

      <div className="mt-8 grid gap-5 md:grid-cols-2">
        <Panel className="flex items-center gap-5 p-6">
          <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-success-50 text-success">
            <BookOpenIcon className="h-8 w-8" />
          </span>
          <div>
            <p className="text-4xl font-bold tracking-tight">
              <CountUp value={stats.lessonsCompleted} />
            </p>
            <p className="text-muted">lessons completed</p>
          </div>
        </Panel>
        <Panel className="flex items-center gap-5 p-6">
          <StreakFlame className="h-14 w-14 shrink-0" />
          <div className="flex-1">
            <p className="text-2xl font-bold tracking-tight">{stats.streakDays}-day streak</p>
            <p className="text-muted">Keep learning. You're on a roll!</p>
            {stats.week.length > 0 && (
              <ol className="mt-3 flex gap-1.5" aria-label="This week's activity">
                {stats.week.map((d, i) => (
                  <li key={i} className="flex flex-col items-center gap-1">
                    <motion.span
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.2, delay: 0.1 + i * 0.04 }}
                      className={`block h-2.5 w-7 rounded-full ${d.active ? 'bg-flame' : 'bg-subtle'}`}
                      aria-label={d.active ? 'Active' : 'Inactive'}
                    />
                    <span className="text-[10px] font-medium text-muted">{d.day}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </Panel>
      </div>

      {insight && (
        <div className="mt-5 flex items-center gap-4 rounded-2xl border border-primary-100 bg-primary-50 px-5 py-4">
          <SparklesIcon className="h-6 w-6 shrink-0 text-primary" />
          <p className="text-ink">
            <span className="font-semibold">{insight.lesson}:</span> {insight.message}
          </p>
        </div>
      )}

      <div role="tablist" aria-label="Filter lessons" className="mt-8 flex flex-wrap gap-2">
        {filters.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(f.id)}
              className={`relative h-10 rounded-xl px-5 text-sm font-semibold transition-colors duration-150 ${
                active ? 'text-white' : 'border border-line bg-white text-muted hover:border-primary/40 hover:text-ink'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="progress-filter"
                  className="absolute inset-0 rounded-xl bg-primary"
                  transition={{ type: 'spring', stiffness: 520, damping: 42 }}
                />
              )}
              <span className="relative">{f.label}</span>
            </button>
          );
        })}
      </div>

      <Reveal className="mt-5">
        <Panel className="overflow-hidden">
          <div className="hidden grid-cols-[auto_minmax(0,1fr)_170px_230px_150px] gap-3 border-b border-line px-6 py-4 text-sm font-medium text-muted md:grid">
            <span className="w-8" />
            <span>Lesson</span>
            <span>Latest attempt</span>
            <span>Result</span>
            <span className="text-right">Action</span>
          </div>
          {visible.length === 0 ? (
            <p className="px-6 py-12 text-center text-muted">No lessons here yet.</p>
          ) : (
            <ul>
              {visible.map((lesson) => (
                <ProgressRow
                  key={lesson.id}
                  lesson={lesson}
                  open={openId === lesson.id}
                  onToggle={() => setOpenId((id) => (id === lesson.id ? null : lesson.id))}
                />
              ))}
            </ul>
          )}
        </Panel>
      </Reveal>
    </div>
  );
}
