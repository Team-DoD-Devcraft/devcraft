import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import { getAccessToken } from '../../../utils/accessToken';
import { getStoredUser, subscribeStoredUser, type UserRole } from '../../../utils/auth';
import { logout, roleHome } from '../../../utils/centralSession';

const input = 'mt-1 w-full rounded-xl border border-line bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand';
const button = 'rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white disabled:opacity-50';
async function api(path: string, body?: object) {
  const response = await fetch('/api/auth/' + path, { method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-DevCraft-Request': '1', Authorization: 'Bearer ' + getAccessToken() },
    ...(body ? { body: JSON.stringify(body) } : {}) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || (response.status === 409 ? 'An account already exists or this application was already reviewed.' : response.status === 429 ? 'Please wait before trying again. Email limits: one per minute, five per hour.' : 'Request failed. Please try again.'));
  return data;
}
const messageOf = (e: unknown) => e instanceof Error ? e.message : 'Request failed.';
export function RoleRoute({ role }: { role: UserRole }) {
  const user = useSyncExternalStore(subscribeStoredUser, getStoredUser);
  return user.subject && user.role === role
    ? <Outlet key={user.subject} />
    : <Navigate replace to={roleHome(user.role)} />;
}
function Field({ name, label, type = 'text', maxLength = 120 }: { name: string; label: string; type?: string; maxLength?: number }) {
  return <label className="block text-sm font-medium text-ink">{label}<input className={input} name={name} type={type} required maxLength={maxLength}
    {...(type === 'password' ? { minLength: 12, autoComplete: 'new-password' } : {})}
    {...(type === 'number' ? { min: 0, max: 80, step: 1 } : {})} /></label>;
}
export function MentorSignup() {
  const navigate = useNavigate();
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const data = new FormData(event.currentTarget), file = data.get('cv') as File;
      if (!file || file.size > 5 * 1024 * 1024 || !file.name.toLowerCase().endsWith('.pdf')) throw new Error('Choose a PDF CV, 5 MB or smaller.');
      if (data.get('password') !== data.get('confirmPassword')) throw new Error('Passwords do not match.');
      const cv = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = reject; reader.readAsDataURL(file); });
      await api('mentor/apply', { ...Object.fromEntries(data), cv, terms: data.get('terms') === 'on',
        experience: Number(data.get('experience')), expertise: String(data.get('expertise')).split(',').map(v => v.trim()).filter(Boolean) });
      navigate('/mentor/confirmation', { replace: true });
    } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  }
  return <AuthLayout mode="signup" title="Become a DevCraft mentor" subtitle="Share your experience. Every application is reviewed before activation.">
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2"><Field name="firstName" label="First name" maxLength={60} /><Field name="lastName" label="Last name" maxLength={60} /></div>
      <Field name="email" label="Email address" type="email" maxLength={254} />
      <Field name="password" label="Password" type="password" maxLength={256} /><Field name="confirmPassword" label="Confirm password" type="password" maxLength={256} />
      <Field name="professionalTitle" label="Professional title" /><Field name="organization" label="Company or organization" maxLength={160} />
      <label className="block text-sm font-medium">Educational qualifications<textarea name="qualifications" required maxLength={2000} className={input} rows={3} /></label>
      <Field name="experience" label="Years of experience" type="number" />
      <Field name="expertise" label="Areas of expertise (comma-separated, up to 20)" maxLength={1600} />
      <label className="block text-sm font-medium">Professional biography<textarea name="biography" required maxLength={4000} className={input} rows={4} /></label>
      <Field name="portfolio" label="LinkedIn or portfolio URL" type="url" maxLength={500} />
      <label className="block text-sm font-medium">CV (PDF, up to 5 MB and 100 pages)<input name="cv" type="file" accept=".pdf,application/pdf" required className={input} /></label>
      <details className="rounded-xl border border-line p-3 text-sm"><summary>Mentor application terms</summary><p className="mt-2">Submit accurate professional information and a CV you have permission to share. DevCraft administrators will privately review these details to assess your application. Approval and email verification are required before mentor access. Do not include unnecessary sensitive personal information in your CV.</p></details>
      <label className="flex items-start gap-2 text-sm"><input name="terms" type="checkbox" required className="mt-1" />I accept the mentor application terms and conditions.</label>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button className={button + ' w-full'} disabled={busy}>{busy ? 'Submitting application…' : 'Submit mentor application'}</button>
    </form><p className="mt-5 text-sm"><Link className="text-brand" to="/login">Already applied? Log in to check your status</Link></p>
  </AuthLayout>;
}
export function MentorConfirmation() {
  return <AuthLayout mode="signup" title="Application received" subtitle="Your mentor application is pending review."><p>Our administrators will review your information and CV. Once approved, you will receive an email with a verification code. Mentor access remains unavailable until verification is complete.</p><Link className="mt-6 block text-brand" to="/login">Return to login</Link></AuthLayout>;
}
export function MentorVerify() {
  const [email, setEmail] = useState(''), [code, setCode] = useState(''), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false), [done, setDone] = useState(false), [cooldown, setCooldown] = useState(0);
  useEffect(() => { if (!cooldown) return; const timer = window.setTimeout(() => setCooldown(cooldown - 1), 1000); return () => window.clearTimeout(timer); }, [cooldown]);
  async function act(verify: boolean) {
    setBusy(true); setError(''); setNotice('');
    try { const result = await api(verify ? 'mentor/verify' : 'mentor/resend', verify ? { email, code } : { email });
      if (verify) setDone(true); else { setCooldown(60); setNotice(result.message); }
    } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  }
  return <AuthLayout mode="login" title={done ? 'Email verified' : 'Verify your mentor account'} subtitle={done ? 'Your mentor account is active.' : 'After approval, enter the six-digit code from your email. Codes expire after 10 minutes.'}>
    {done ? <Link to="/login" className={button}>Continue to login</Link> : <form className="space-y-4" onSubmit={e => { e.preventDefault(); void act(true); }}>
      <label className="block text-sm font-medium">Email address<input className={input} type="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="block text-sm font-medium">Verification code<input className={input} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e => setCode(e.target.value)} /></label>
      {error && <p role="alert" className="text-red-700">{error}</p>}{notice && <p role="status">{notice}</p>}
      <button className={button} disabled={busy}>{busy ? 'Please wait…' : 'Verify email'}</button>
      <button type="button" className="ml-3 text-sm text-brand disabled:opacity-50" disabled={busy || cooldown > 0 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)} onClick={() => void act(false)}>{cooldown ? `Resend in ${cooldown}s` : 'Resend code'}</button>
    </form>}
  </AuthLayout>;
}
function Workspace({ children, title }: { children: ReactNode; title: string }) {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  return <main className="min-h-screen bg-canvas p-4 text-ink sm:p-8"><div className="mx-auto max-w-5xl"><header className="mb-8 flex items-center justify-between gap-4"><h1 className="text-2xl font-bold">{title}</h1><button className={button} onClick={() => void logout().then(() => navigate('/login')).catch(e => setError(messageOf(e)))}>Sign out</button></header>{error && <p role="alert">{error}</p>}{children}</div></main>;
}
export function MentorHome() {
  return <Workspace title="Mentor workspace">
    <section className="rounded-2xl border border-line bg-white p-6">
      <h2 className="text-xl font-semibold">Welcome, {getStoredUser().firstName}</h2>
      <p className="mt-3">Your mentor account is approved and verified.</p>
      <Link className="mt-4 inline-block text-brand underline" to="/mentorship">Open mentorship</Link>
    </section>
  </Workspace>;
}
type Application = { _id: string; fullName: string; email: string; application: { status: string; firstName: string; lastName: string; professionalTitle: string; organization: string; qualifications: string; experience: number; expertise: string[]; biography: string; portfolio: string; submittedAt: string; reviewedAt?: string; reviewer?: string; rejectionReason?: string; delivery?: string } };
export function MentorAdmin() {
  const [status, setStatus] = useState('pending'), [search, setSearch] = useState(''), [query, setQuery] = useState(''), [page, setPage] = useState(0);
  const [items, setItems] = useState<Application[]>([]), [total, setTotal] = useState(0), [selected, setSelected] = useState<Application | null>(null);
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [reason, setReason] = useState(''), [busy, setBusy] = useState(false), [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true; setBusy(true); setError('');
    void api(`admin/mentors?status=${status}&search=${encodeURIComponent(query)}&page=${page}`).then(data => { if (alive) { setItems(data.applications); setTotal(data.total); } }).catch(e => { if (alive) setError(messageOf(e)); }).finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [status, query, page, version]);
  async function decision(value: string) {
    if (!selected) return; setBusy(true); setError(''); setNotice('');
    try { const data = await api(`admin/mentors/${selected._id}/decision`, { decision: value, reason });
      setNotice(data.delivery === 'failed' ? 'Approved, but email delivery failed. Use resend after checking mail configuration.' : value === 'approved' ? 'Application approved. Verification email sent.' : 'Application rejected.');
      setSelected(null); setReason(''); setVersion(v => v + 1);
    } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  }
  async function download() {
    if (!selected) return; setError('');
    try { const response = await fetch(`/api/auth/admin/mentors/${selected._id}/cv`, { headers: { Authorization: 'Bearer ' + getAccessToken() } });
      if (!response.ok) throw new Error('CV download failed.');
      const url = URL.createObjectURL(await response.blob()), a = document.createElement('a'); a.href = url; a.download = 'mentor-cv.pdf'; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setError(messageOf(e)); }
  }
  async function resend() {
    if (!selected) return; setBusy(true); setError('');
    try { await api(`admin/mentors/${selected._id}/resend`, {}); setNotice('Verification email sent.'); setVersion(v => v + 1); } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  }
  return <Workspace title="Mentor application review">
    <form className="mb-6 flex flex-wrap gap-3" onSubmit={e => { e.preventDefault(); setPage(0); setQuery(search); setSelected(null); }}>
      <label className="flex-1">Search applicants<input className={input} value={search} onChange={e => setSearch(e.target.value)} maxLength={120} /></label>
      <label>Status<select className={input} value={status} onChange={e => { setStatus(e.target.value); setPage(0); setSelected(null); }}><option value="">All</option>{['pending', 'approved', 'rejected', 'active'].map(s => <option key={s}>{s}</option>)}</select></label><button className={button}>Search</button>
    </form>
    {error && <p role="alert" className="mb-4 text-red-700">{error}</p>}{notice && <p role="status" className="mb-4">{notice}</p>}
    {busy && <p role="status">Loading…</p>}
    <div className="grid gap-5 md:grid-cols-2"><section aria-label="Applications" className="space-y-3"><p className="text-sm text-muted">{total} applications</p>
      {!busy && !items.length && <p>No matching applications.</p>}
      {items.map(item => <button key={item._id} className="block w-full rounded-xl border border-line bg-white p-4 text-left hover:border-brand" onClick={() => { setSelected(item); setReason(''); }}><strong>{item.fullName}</strong><span className="block break-all text-sm">{item.email}</span><span className="text-sm text-brand">{item.application.status}</span></button>)}
      <div className="flex gap-3"><button disabled={!page || busy} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page + 1}</span><button disabled={(page + 1) * 25 >= total || busy} onClick={() => setPage(page + 1)}>Next</button></div>
    </section>{selected && <section aria-label="Applicant details" className="space-y-4 rounded-xl border border-line bg-white p-5"><h2 className="text-xl font-semibold">{selected.fullName}</h2>
      <dl className="space-y-3 break-words">{Object.entries(selected.application).filter(([k]) => ['professionalTitle', 'organization', 'qualifications', 'experience', 'expertise', 'biography', 'portfolio', 'status', 'submittedAt', 'reviewedAt', 'reviewer', 'rejectionReason', 'delivery'].includes(k)).map(([k,v]) => <div key={k}><dt className="text-xs font-semibold text-muted">{k.replace(/([A-Z])/g, ' $1')}</dt><dd className="whitespace-pre-wrap">{Array.isArray(v) ? v.join(', ') : String(v)}</dd></div>)}</dl>
      <button className="text-brand" onClick={() => void download()}>Download CV securely</button>
      {selected.application.status === 'pending' && <div className="space-y-3"><label className="block">Rejection reason<textarea className={input} value={reason} onChange={e => setReason(e.target.value)} maxLength={2000} /></label><div className="flex gap-3"><button className={button} disabled={busy} onClick={() => void decision('approved')}>Approve application</button><button className="rounded-xl border border-red-300 p-3 text-red-700 disabled:opacity-50" disabled={busy || !reason.trim()} onClick={() => void decision('rejected')}>Reject application</button></div></div>}
      {selected.application.status === 'approved' && <button className={button} disabled={busy} onClick={() => void resend()}>Resend verification email</button>}
    </section>}</div>
  </Workspace>;
}
