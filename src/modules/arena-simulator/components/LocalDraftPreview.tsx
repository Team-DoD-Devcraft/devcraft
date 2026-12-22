import { useEffect, useState } from 'react';
import { ChallengeCard } from './ChallengeCard';
import { Button } from './ui/Button';
import { mapChallengeListItem, resolveArenaBaseUrl, type BackendChallengeListItem } from '../services/arenaApi';

interface Draft extends BackendChallengeListItem {
  status: 'draft';
  prompt: string;
  expectedBehavior: string[];
}

const loopback = ['127.0.0.1', 'localhost', '[::1]'];
const credentialKey = 'arena.localDraftPreview';

export function LocalDraftPreview() {
  const [items, setItems] = useState<Draft[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    async function load() {
      setLoading(true);
      setError('');
      try {
        const base = new URL(resolveArenaBaseUrl());
        if (!loopback.includes(location.hostname) || !loopback.includes(base.hostname)
            || !['http:', 'https:'].includes(base.protocol)) throw Error('Preview requires a loopback connection.');
        const token = new URLSearchParams(location.hash.slice(1)).get('arena-preview');
        if (token !== null) {
          history.replaceState(history.state, '', location.pathname + location.search);
          sessionStorage.removeItem(credentialKey);
          if (/^[0-9a-f]{64}$/.test(token)) sessionStorage.setItem(credentialKey, token);
        }
        const credential = sessionStorage.getItem(credentialKey);
        if (!credential) throw Error('Open the local preview link from the backend terminal to authorize this tab.');
        const response = await fetch(new URL('/api/v1/local/arena/drafts', base), {
          headers: { Authorization: 'Bearer ' + credential }, credentials: 'omit', redirect: 'error',
          referrerPolicy: 'no-referrer', cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) throw Error('Draft preview request failed (HTTP ' + response.status + ').');
        const result: { items: Draft[] } = await response.json();
        if (!Array.isArray(result.items) || !result.items.every(item => item.status === 'draft')) {
          throw Error('Unexpected draft preview response.');
        }
        if (!controller.signal.aborted) setItems(result.items);
      } catch (cause) {
        if (active) setError(controller.signal.aborted ? 'Draft preview timed out.' :
          cause instanceof Error ? cause.message : 'Draft preview unavailable.');
      } finally {
        window.clearTimeout(timeout);
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; window.clearTimeout(timeout); controller.abort(); };
  }, [attempt]);

  return (
    <section aria-labelledby="draft-preview" className="rounded-3xl border border-line bg-white/70 p-5 sm:p-7">
      <h2 id="draft-preview" className="text-2xl font-bold tracking-tight text-ink">Draft preview</h2>
      <p className="mt-2 text-sm text-muted">Evaluation and XP unlock after certification and publication.</p>
      {loading ? <p role="status" className="mt-5">Loading drafts?</p> : error ? (
        <div role="alert" className="mt-5 flex items-center gap-3">
          {error}<Button variant="outline" size="sm" onClick={() => setAttempt(n => n + 1)}>Retry</Button>
        </div>
      ) : items.length === 0 ? <p className="mt-5">No local drafts found.</p> : (
        <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {items.map(item => <ChallengeCard key={item.slug} challenge={mapChallengeListItem(item)} solved={false}
            draft={{ technology: item.technology, prompt: item.prompt, expected: item.expectedBehavior }} />)}
        </div>
      )}
    </section>
  );
}
