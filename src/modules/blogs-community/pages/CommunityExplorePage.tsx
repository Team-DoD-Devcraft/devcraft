import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRightIcon, CheckIcon, SearchIcon, UsersIcon } from 'lucide-react';
import { toast } from 'sonner';
import { communityTopics, type Community, type CommunityTopic } from '../data/communities';
import { CommunityApiError, listCommunities, listMyCommunities, setMembership } from '../services/communityApi';
import { CommunitySectionNav } from '../components/CommunitySectionNav';

type FilterTopic = 'All topics' | CommunityTopic;

export function CommunityExplorePage() {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [memberships, setMemberships] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<FilterTopic>('All topics');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [membershipLoading, setMembershipLoading] = useState(true);
  const [membershipError, setMembershipError] = useState<Error | null>(null);
  const [listRetry, setListRetry] = useState(0);
  const [membershipRetry, setMembershipRetry] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setError(null);
    void listCommunities({ q: query, topic: topic === 'All topics' ? undefined : topic, page }, controller.signal)
      .then((result) => {
        if (!active) return;
        setCommunities(result.communities);
        setPages(result.pagination.pages);
      })
      .catch((reason: unknown) => {
        if (!active || (reason instanceof Error && reason.name === 'AbortError')) return;
        setError(reason instanceof Error ? reason : new Error('Could not load communities.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [listRetry, page, query, topic]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setMembershipLoading(true);
    setMembershipError(null);
    void listMyCommunities(controller.signal)
      .then((joined) => {
        if (active) setMemberships(joined.map((community) => community.id));
      })
      .catch((reason: unknown) => {
        if (!active || (reason instanceof Error && reason.name === 'AbortError')) return;
        setMembershipError(reason instanceof Error ? reason : new Error('Membership could not be loaded.'));
      })
      .finally(() => {
        if (active) setMembershipLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [membershipRetry]);

  const toggleJoin = async (community: Community) => {
    const joined = memberships.includes(community.id);
    setBusyId(community.id);
    try {
      const result = await setMembership(community.id, !joined);
      setCommunities((items) => items.map((item) => item.id === result.id ? result : item));
      setMemberships((ids) => joined ? ids.filter((id) => id !== result.id) : [...ids, result.id]);
      toast.success(joined ? 'You left the community' : 'You joined the community');
    } catch (reason) {
      toast.error(reason instanceof CommunityApiError ? reason.message : 'Membership could not be updated.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-7 pb-12">
      <CommunitySectionNav active="Explore Communities" />
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-brand"><UsersIcon className="h-4 w-4" /> Build together</p><h1 className="text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">Find your people</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted sm:text-base">Join developer communities to share what you’re learning, get feedback, and make progress together.</p></div>
        <Link to="/community/create" className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white shadow-lg shadow-brand/20 transition hover:bg-brand-hover">Create a community <ArrowUpRightIcon className="h-4 w-4" /></Link>
      </header>
      <section aria-label="Search communities" className="space-y-4">
        <label className="relative block max-w-2xl"><SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Search communities or topics..." className="h-12 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-sm text-ink-900 shadow-sm outline-none placeholder:text-ink-400 focus:border-brand focus:ring-2 focus:ring-brand/15" /></label>
        <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Filter communities by topic">{(['All topics', ...communityTopics] as FilterTopic[]).map((item) => <button key={item} type="button" onClick={() => { setTopic(item); setPage(1); }} aria-pressed={topic === item} className={`whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${topic === item ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink-600 hover:border-brand/40 hover:text-brand'}`}>{item}</button>)}</div>
      </section>
      <section aria-labelledby="community-list-title">
        <div className="mb-4"><h2 id="community-list-title" className="text-xl font-bold tracking-tight text-ink-900">Explore communities</h2><p className="mt-1 text-sm text-muted">Find a space to learn and build together.</p></div>
        {membershipError && !membershipLoading && <div role="alert" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Your membership status could not be loaded: {membershipError.message}<button type="button" onClick={() => setMembershipRetry((value) => value + 1)} className="ml-3 font-semibold underline">Retry membership</button></div>}
        {loading ? <div role="status" className="rounded-2xl border border-line bg-white px-6 py-14 text-center text-sm text-muted">Loading communities…</div> : error ? <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center"><h3 className="font-bold text-ink-900">Communities could not be loaded</h3><p role="alert" className="mt-2 text-sm text-muted">{error.message}</p><button type="button" onClick={() => setListRetry((value) => value + 1)} className="mt-4 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white">Try again</button></div> : communities.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{communities.map((community) => {
          const joined = memberships.includes(community.id);
          return <article key={community.id} className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg hover:shadow-ink-900/5"><div className={`relative h-28 overflow-hidden bg-gradient-to-br ${community.accent}`}><div className="absolute inset-0 bg-grid opacity-25" /><span className="absolute bottom-4 left-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/40 bg-white/20 text-lg font-extrabold text-white shadow-lg backdrop-blur">{community.initials}</span><span className="absolute right-4 top-4 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-ink-700">{community.topic}</span></div><div className="p-5"><h3 className="text-lg font-bold text-ink-900">{community.name}</h3><p className="mt-2 min-h-[3rem] text-sm leading-6 text-muted">{community.description}</p><div className="mt-4 flex items-center gap-1.5 text-xs text-muted"><UsersIcon className="h-3.5 w-3.5" />{community.members.toLocaleString()} members</div><div className="mt-5 flex gap-2 border-t border-line pt-4"><button type="button" disabled={busyId === community.id} onClick={() => void toggleJoin(community)} aria-pressed={joined} className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition disabled:opacity-60 ${joined ? 'border border-line bg-white text-ink-700 hover:border-danger hover:text-danger' : 'bg-brand text-white hover:bg-brand-hover'}`}>{joined ? <><CheckIcon className="h-4 w-4" /> Joined</> : 'Join community'}</button><Link to={`/community/chat?community=${encodeURIComponent(community.id)}`} aria-label={`Open ${community.name} discussions`} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold text-ink-700 transition hover:border-brand hover:text-brand">Discuss <ArrowUpRightIcon className="h-4 w-4" /></Link></div></div></article>;
        })}</div> : <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center"><SearchIcon className="mx-auto h-8 w-8 text-ink-300" /><h3 className="mt-3 font-bold text-ink-900">No communities found</h3><p className="mt-1 text-sm text-muted">Try another search or topic.</p></div>}
        {!loading && !error && pages > 1 && <div className="mt-5 flex justify-center gap-3"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded-lg border border-line bg-white px-4 py-2 text-sm disabled:opacity-50">Previous</button><span className="self-center text-sm text-muted">Page {page} of {pages}</span><button type="button" disabled={page >= pages} onClick={() => setPage((value) => value + 1)} className="rounded-lg border border-line bg-white px-4 py-2 text-sm disabled:opacity-50">Next</button></div>}
      </section>
    </div>
  );
}

export default CommunityExplorePage;
