import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRightIcon, CompassIcon, UsersIcon } from 'lucide-react';
import type { Community } from '../data/communities';
import { CommunityApiError, listMyCommunities, setMembership } from '../services/communityApi';
import { CommunitySectionNav } from '../components/CommunitySectionNav';

export function CommunityMyPage() {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [retry, setRetry] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void listMyCommunities(controller.signal).then(setCommunities).catch((reason: unknown) => {
      if (reason instanceof Error && reason.name === 'AbortError') return;
      setError(reason instanceof Error ? reason : new Error('Could not load your communities.'));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [retry]);

  const leave = async (community: Community) => {
    setBusyId(community.id);
    try {
      await setMembership(community.id, false);
      setCommunities((items) => items.filter((item) => item.id !== community.id));
    } catch (reason) {
      setError(reason instanceof CommunityApiError ? reason : new Error('Could not leave this community.'));
    } finally { setBusyId(null); }
  };

  return <div className="mx-auto w-full max-w-7xl space-y-7 pb-12"><CommunitySectionNav active="My Communities" />
    <header><p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-brand">Your spaces</p><h1 className="text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">My Communities</h1><p className="mt-2 text-sm leading-6 text-muted">Keep up with the groups you’ve joined.</p></header>
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-white p-5 shadow-sm"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand"><UsersIcon className="h-5 w-5" /></span><div><p className="text-sm text-muted">Communities joined</p><p className="text-2xl font-extrabold text-ink-900">{communities.length}</p></div></div>
    {loading ? <div role="status" className="rounded-2xl border border-line bg-white px-6 py-14 text-center text-sm text-muted">Loading your communities…</div> : error ? <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center"><h2 className="font-bold text-ink-900">Your communities could not be loaded</h2><p role="alert" className="mt-2 text-sm text-muted">{error.message}</p><button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white">Try again</button></div> : communities.length ? <div className="grid gap-4 md:grid-cols-2">{communities.map((community) => <article key={community.id} className="flex items-center gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm"><span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${community.accent} text-sm font-extrabold text-white`}>{community.initials}</span><div className="min-w-0 flex-1"><p className="text-xs font-semibold text-brand">{community.topic}</p><h2 className="mt-1 truncate font-bold text-ink-900">{community.name}</h2><p className="mt-1 text-xs text-muted">{community.members.toLocaleString()} members</p></div><button type="button" disabled={busyId === community.id} onClick={() => void leave(community)} className="rounded-xl border border-line px-3 py-2 text-xs font-semibold text-ink-600 hover:border-danger hover:text-danger disabled:opacity-50">Leave</button><Link to={`/community/chat?community=${encodeURIComponent(community.id)}`} aria-label={`Open ${community.name}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line text-ink-600 hover:border-brand hover:text-brand"><ArrowUpRightIcon className="h-4 w-4" /></Link></article>)}</div> : <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center"><UsersIcon className="mx-auto h-9 w-9 text-ink-300" /><h2 className="mt-3 font-bold text-ink-900">You haven’t joined a community yet</h2><p className="mt-1 text-sm text-muted">Find a group that matches what you’re learning.</p><Link to="/community" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand"><CompassIcon className="h-4 w-4" /> Explore communities</Link></div>}
  </div>;
}

export default CommunityMyPage;
