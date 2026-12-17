import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRightIcon, CheckIcon, SearchIcon, UsersIcon, XIcon } from 'lucide-react';
import { toast } from 'sonner';
import { getStoredUser } from '../../../utils/auth';
import { communityTopics } from '../data/communities';
import { listCommunities, listMemberships, toggleMembership } from '../services/communityService';
import { CommunitySectionNav } from '../components/CommunitySectionNav';

export function CommunityExplorePage() {
  const user = getStoredUser();
  const communities = useMemo(() => listCommunities(), []);
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<(typeof communityTopics)[number]>('All topics');
  const [memberships, setMemberships] = useState(() => listMemberships(user.username));
  const visible = communities.filter((community) => {
    const matchesTopic = topic === 'All topics' || community.topic === topic;
    const terms = `${community.name} ${community.description} ${community.topic}`.toLowerCase();
    return matchesTopic && terms.includes(query.trim().toLowerCase());
  });

  const toggleJoin = (id: string) => {
    const wasMember = memberships.includes(id);
    setMemberships(toggleMembership(user.username, id));
    toast.success(wasMember ? 'You left the community' : 'You joined the community');
  };

  return <div className="mx-auto w-full max-w-7xl space-y-7 pb-12">
    <CommunitySectionNav active="Explore Communities" />
    <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-brand"><UsersIcon className="h-4 w-4" /> Build together</p><h1 className="text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">Find your people</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted sm:text-base">Join developer communities to share what you’re learning, get feedback, and make progress together.</p></div>
      <Link to="/community/create" className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white shadow-lg shadow-brand/20 transition hover:bg-brand-hover">Create a community <ArrowUpRightIcon className="h-4 w-4" /></Link>
    </header>

    <section aria-label="Search communities" className="space-y-4">
      <label className="relative block max-w-2xl"><SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search communities or topics..." className="h-12 w-full rounded-xl border border-line bg-white pl-11 pr-4 text-sm text-ink-900 shadow-sm outline-none placeholder:text-ink-400 focus:border-brand focus:ring-2 focus:ring-brand/15" /></label>
      <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Filter communities by topic">{communityTopics.map((item) => <button key={item} type="button" onClick={() => setTopic(item)} aria-pressed={topic === item} className={`whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${topic === item ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink-600 hover:border-brand/40 hover:text-brand'}`}>{item}</button>)}</div>
    </section>

    <section aria-labelledby="community-list-title"><div className="mb-4 flex items-end justify-between"><div><h2 id="community-list-title" className="text-xl font-bold tracking-tight text-ink-900">Explore communities</h2><p className="mt-1 text-sm text-muted">{visible.length} spaces to learn and build together</p></div></div>
      {visible.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{visible.map((community) => {
        const joined = memberships.includes(community.id);
        return <article key={community.id} className="overflow-hidden rounded-2xl border border-line bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg hover:shadow-ink-900/5">
          <div className={`relative h-28 overflow-hidden bg-gradient-to-br ${community.accent}`}><div className="absolute inset-0 bg-grid opacity-25" /><div className="absolute -right-5 -top-12 h-40 w-40 rounded-full border border-white/20" /><span className="absolute bottom-4 left-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/40 bg-white/20 text-lg font-extrabold text-white shadow-lg backdrop-blur">{community.initials}</span><span className="absolute right-4 top-4 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-ink-700">{community.topic}</span></div>
          <div className="p-5"><h3 className="text-lg font-bold text-ink-900">{community.name}</h3><p className="mt-2 min-h-[3rem] text-sm leading-6 text-muted">{community.description}</p><div className="mt-4 flex items-center gap-1.5 text-xs text-muted"><UsersIcon className="h-3.5 w-3.5" />{community.members.toLocaleString()} members</div><div className="mt-5 flex gap-2 border-t border-line pt-4"><button type="button" onClick={() => toggleJoin(community.id)} aria-pressed={joined} className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition ${joined ? 'border border-line bg-white text-ink-700 hover:border-danger hover:text-danger' : 'bg-brand text-white hover:bg-brand-hover'}`}>{joined ? <><CheckIcon className="h-4 w-4" /> Joined</> : 'Join community'}</button><Link to="/community/chat" aria-label={`Open ${community.name} discussions`} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold text-ink-700 transition hover:border-brand hover:text-brand">Discuss <ArrowUpRightIcon className="h-4 w-4" /></Link></div></div>
        </article>;
      })}</div> : <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center"><SearchIcon className="mx-auto h-8 w-8 text-ink-300" /><h3 className="mt-3 font-bold text-ink-900">No communities found</h3><p className="mt-1 text-sm text-muted">Try another search or topic.</p><button onClick={() => { setQuery(''); setTopic('All topics'); }} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand"><XIcon className="h-4 w-4" /> Clear filters</button></div>}
    </section>
  </div>;
}

export default CommunityExplorePage;
