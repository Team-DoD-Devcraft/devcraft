import React, { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeftIcon, CheckCircle2Icon, UsersIcon } from 'lucide-react';
import { toast } from 'sonner';
import { getStoredUser } from '../../../utils/auth';
import { Community, communityTopics } from '../data/communities';
import { CommunitySectionNav } from '../components/CommunitySectionNav';
import { createCommunity, toggleMembership } from '../services/communityService';

export function CommunityCreatePage() {
  const user = getStoredUser();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [topic, setTopic] = useState<Community['topic']>('Web Development');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanDescription = description.trim();
    if (cleanName.length < 3 || cleanDescription.length < 20) return;
    const slug = `${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Math.random().toString(36).slice(2, 6)}`;
    const community: Community = {
      id: slug, slug, name: cleanName, description: cleanDescription, topic, members: 1,
      initials: cleanName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase(),
      accent: 'from-brand to-indigo-600', ownerUsername: user.username,
    };
    try {
      createCommunity(community);
      toggleMembership(user.username, community.id);
      toast.success('Your community is ready');
      navigate('/community/mine');
    } catch {
      toast.error('Could not save your community. Please try again.');
    }
  };

  return <div className="mx-auto w-full max-w-7xl space-y-7 pb-12"><CommunitySectionNav active="Create Community" />
    <header><p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-brand">Bring people together</p><h1 className="text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">Create a community</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Start a space for people who want to learn, build, and help each other.</p></header>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <form onSubmit={submit} className="space-y-5 rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-7">
        <label className="block"><span className="text-sm font-semibold text-ink-800">Community name</span><input required minLength={3} maxLength={48} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Frontend Study Group" className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" /><span className="mt-1 block text-xs text-muted">Choose a clear name people can find.</span></label>
        <label className="block"><span className="text-sm font-semibold text-ink-800">Topic</span><select value={topic} onChange={(event) => setTopic(event.target.value as Community['topic'])} className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15">{communityTopics.filter((item): item is Community['topic'] => item !== 'All topics').map((item) => <option key={item}>{item}</option>)}</select></label>
        <label className="block"><span className="text-sm font-semibold text-ink-800">Description</span><textarea required minLength={20} maxLength={240} rows={5} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What will members learn or do here?" className="mt-2 w-full resize-y rounded-xl border border-line px-3 py-3 text-sm leading-6 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" /><span className="mt-1 flex justify-between text-xs text-muted"><span>At least 20 characters</span><span>{description.length}/240</span></span></label>
        <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:justify-between"><button type="button" onClick={() => navigate(-1)} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line px-4 text-sm font-semibold text-ink-700 hover:bg-ink-50"><ArrowLeftIcon className="h-4 w-4" /> Back</button><button type="submit" disabled={name.trim().length < 3 || description.trim().length < 20} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-50"><UsersIcon className="h-4 w-4" /> Create community</button></div>
      </form>
      <aside className="h-fit rounded-2xl border border-brand/15 bg-brand-50 p-5"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-brand"><CheckCircle2Icon className="h-5 w-5" /></div><h2 className="mt-4 font-bold text-ink-900">A good community starts with a clear purpose</h2><ul className="mt-3 space-y-3 text-sm leading-5 text-ink-600"><li>Say who the group is for.</li><li>Set a welcoming tone for new members.</li><li>Share questions, ideas, and useful resources.</li></ul></aside>
    </div>
  </div>;
}

export default CommunityCreatePage;
