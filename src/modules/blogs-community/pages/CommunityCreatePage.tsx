import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2Icon, UsersIcon } from 'lucide-react';
import { CommunitySectionNav } from '../components/CommunitySectionNav';
import { communityTopics, type CommunityTopic } from '../data/communities';
import { CommunityApiError, createCommunity } from '../services/communityApi';

export function CommunityCreatePage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [topic, setTopic] = useState<CommunityTopic>(communityTopics[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await createCommunity({ name: name.trim(), description: description.trim(), topic });
      navigate('/community/mine');
    } catch (reason) {
      setError(reason instanceof CommunityApiError ? reason.message : 'Community could not be created.');
    } finally { setSaving(false); }
  };

  return <div className="mx-auto w-full max-w-5xl space-y-7 pb-12"><CommunitySectionNav active="Create Community" />
    <header><p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-brand"><UsersIcon className="h-4 w-4" /> Bring people together</p><h1 className="text-3xl font-extrabold tracking-tight text-ink-900 sm:text-4xl">Create a community</h1><p className="mt-2 text-sm leading-6 text-muted">Start a focused space for developers to learn and build together.</p></header>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]"><form onSubmit={(event) => void submit(event)} className="space-y-5 rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-7"><label className="block"><span className="text-sm font-semibold text-ink-800">Community name</span><input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-line px-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" placeholder="For example, React Builders" /></label><label className="block"><span className="text-sm font-semibold text-ink-800">Topic</span><select value={topic} onChange={(event) => setTopic(event.target.value as CommunityTopic)} className="mt-2 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand">{communityTopics.map((item) => <option key={item}>{item}</option>)}</select></label><label className="block"><span className="text-sm font-semibold text-ink-800">Description</span><textarea required maxLength={1000} rows={5} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-2 w-full rounded-xl border border-line px-3 py-3 text-sm leading-6 outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" placeholder="Who is this group for, and what will members do together?" /><span className="mt-1 block text-right text-xs text-muted">{description.length}/1000</span></label>{error && <p role="alert" className="text-sm text-danger">{error}</p>}<button disabled={saving || !name.trim() || !description.trim()} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">{saving ? 'Creating…' : 'Create community'}</button></form>
      <aside className="h-fit rounded-2xl border border-brand/15 bg-brand-50 p-5"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-brand"><CheckCircle2Icon className="h-5 w-5" /></span><h2 className="mt-4 font-bold text-ink-900">A good community starts with a clear purpose</h2><ul className="mt-3 space-y-3 text-sm leading-5 text-ink-600"><li>Say who the group is for.</li><li>Set a welcoming tone for new members.</li><li>Share questions, ideas, and useful resources.</li></ul></aside>
    </div>
  </div>;
}

export default CommunityCreatePage;
