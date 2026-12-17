import React, { FormEvent, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircleIcon, SendIcon, UsersIcon } from 'lucide-react';
import { toast } from 'sonner';
import { getStoredUser } from '../../../utils/auth';
import { CommunitySectionNav } from '../components/CommunitySectionNav';
import { listCommunities, listMemberships } from '../services/communityService';

interface Message { id: string; communityId: string; author: string; initials: string; body: string; time: string; }
const MESSAGE_KEY = 'devcraft-community-messages';
const starterMessages: Message[] = [
  { id: 'welcome-react', communityId: 'react-builders', author: 'Tharindu Silva', initials: 'TS', body: 'Welcome to the group! What are you building with React this week?', time: 'Today' },
  { id: 'welcome-ai', communityId: 'ai-lab', author: 'Ravindu Senarath', initials: 'RS', body: 'Share a small AI experiment you have tried recently. No project is too small!', time: 'Today' },
  { id: 'welcome-open', communityId: 'open-source', author: 'Amaya Wijesinghe', initials: 'AW', body: 'Looking for a first contribution? Tell us which stack you enjoy and we can point you to a project.', time: 'Yesterday' },
];

function readMessages(): Message[] {
  try { const value = localStorage.getItem(MESSAGE_KEY); return value ? JSON.parse(value) as Message[] : starterMessages; } catch { return starterMessages; }
}

export function CommunityChatPage() {
  const user = getStoredUser();
  const all = useMemo(() => listCommunities(), []);
  const joinedIds = listMemberships(user.username);
  const communities = all.filter((item) => joinedIds.includes(item.id));
  const [selectedId, setSelectedId] = useState(communities[0]?.id ?? '');
  const [messages, setMessages] = useState<Message[]>(readMessages);
  const [draft, setDraft] = useState('');
  const selected = communities.find((item) => item.id === selectedId);
  const visible = messages.filter((message) => message.communityId === selectedId);

  const send = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim() || !selected) return;
    const next = [...messages, { id: `${Date.now()}`, communityId: selectedId, author: user.fullName, initials: user.initials, body: draft.trim(), time: 'Just now' }];
    setMessages(next);
    setDraft('');
    try { localStorage.setItem(MESSAGE_KEY, JSON.stringify(next)); } catch { toast.error('Message could not be saved in this browser'); }
  };

  return <div className="mx-auto w-full max-w-7xl space-y-7 pb-12"><CommunitySectionNav active="Community Chat" />
    <header><p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-brand">Keep the conversation going</p><h1 className="text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">Community Chat</h1><p className="mt-2 text-sm leading-6 text-muted">Share a question or update with a community you’ve joined.</p></header>
    {communities.length ? <section className="grid min-h-[480px] overflow-hidden rounded-2xl border border-line bg-white shadow-sm md:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="border-b border-line bg-ink-50 p-4 md:border-b-0 md:border-r"><p className="mb-3 px-2 text-xs font-bold uppercase tracking-wider text-muted">Your communities</p><div className="flex gap-2 overflow-x-auto md:flex-col">{communities.map((community) => <button key={community.id} type="button" onClick={() => setSelectedId(community.id)} aria-pressed={selectedId === community.id} className={`flex min-w-max items-center gap-3 rounded-xl px-3 py-3 text-left transition md:w-full ${selectedId === community.id ? 'bg-white text-brand shadow-sm' : 'text-ink-700 hover:bg-white/70'}`}><span className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${community.accent} text-xs font-bold text-white`}>{community.initials}</span><span className="text-sm font-semibold">{community.name}</span></button>)}</div></aside>
      <div className="flex min-h-[460px] min-w-0 flex-col"><div className="flex items-center gap-3 border-b border-line px-5 py-4"><span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${selected?.accent ?? 'from-brand to-indigo-600'} text-xs font-bold text-white`}>{selected?.initials}</span><div><h2 className="font-bold text-ink-900">{selected?.name}</h2><p className="flex items-center gap-1 text-xs text-muted"><UsersIcon className="h-3 w-3" /> {selected?.members.toLocaleString()} members</p></div></div>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">{visible.length ? visible.map((message) => <article key={message.id} className="flex gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">{message.initials}</span><div className="min-w-0"><div className="flex flex-wrap items-baseline gap-2"><span className="text-sm font-semibold text-ink-800">{message.author}</span><span className="text-xs text-muted">{message.time}</span></div><p className="mt-1 text-sm leading-6 text-ink-600">{message.body}</p></div></article>) : <div className="flex h-full min-h-52 flex-col items-center justify-center text-center"><MessageCircleIcon className="h-9 w-9 text-ink-300" /><h3 className="mt-3 font-bold text-ink-900">Start the conversation</h3><p className="mt-1 text-sm text-muted">Ask a question or share what you’re working on.</p></div>}</div>
        <form onSubmit={send} className="flex gap-2 border-t border-line p-4"><input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={500} placeholder={`Message ${selected?.name ?? 'community'}...`} aria-label="Write a message" className="h-11 min-w-0 flex-1 rounded-xl border border-line px-4 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" /><button disabled={!draft.trim()} aria-label="Send message" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-white hover:bg-brand-hover disabled:opacity-50"><SendIcon className="h-4 w-4" /></button></form>
      </div>
    </section> : <div className="rounded-2xl border border-dashed border-line bg-white px-6 py-14 text-center"><UsersIcon className="mx-auto h-9 w-9 text-ink-300" /><h2 className="mt-3 font-bold text-ink-900">Join a community to take part</h2><p className="mt-1 text-sm text-muted">Your group conversations will show up here.</p><Link to="/community" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand">Explore communities</Link></div>}
  </div>;
}

export default CommunityChatPage;
