import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../components/AuthLayout';
import { getAccessToken } from '../../../utils/accessToken';
import { getStoredUser, subscribeStoredUser, type UserRole } from '../../../utils/auth';
import { logout, roleHome } from '../../../utils/centralSession';

const input = 'mt-1 w-full rounded-xl border border-line bg-white px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand';
const button = 'rounded-xl bg-brand px-4 py-3 text-sm font-semibold text-white disabled:opacity-50';
const ADMIN_DECISION_TIMEOUT_MS = 15000;
class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
async function readJsonSafely(response: Response, signal?: AbortSignal) {
  if (signal?.aborted) throw new Error('Request timed out. Please try again.');
  return new Promise<Record<string, unknown>>((resolve) => {
    const onAbort = () => resolve({});
    signal?.addEventListener('abort', onAbort, { once: true });
    response.json().then(
      (data) => {
        signal?.removeEventListener('abort', onAbort);
        resolve((data && typeof data === 'object' ? data : {}) as Record<string, unknown>);
      },
      () => {
        signal?.removeEventListener('abort', onAbort);
        resolve({});
      },
    );
  });
}
async function api(path: string, body?: object, signal?: AbortSignal) {
  const response = await fetch('/api/auth/' + path, { method: body ? 'POST' : 'GET', signal,
    headers: { 'Content-Type': 'application/json', 'X-DevCraft-Request': '1', Authorization: 'Bearer ' + getAccessToken() },
    ...(body ? { body: JSON.stringify(body) } : {}) }).catch((err: unknown) => {
    if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
      throw new Error('Request timed out. Please try again.');
    }
    throw err;
  });
  const data = await readJsonSafely(response, signal);
  if (signal?.aborted) throw new Error('Request timed out. Please try again.');
  if (!response.ok) throw new ApiError((typeof data.error === 'string' && data.error) || (response.status === 409 ? 'An account already exists or this application was already reviewed.' : response.status === 429 ? 'Please wait before trying again. Email limits: one per minute, five per hour.' : 'Request failed. Please try again.'), response.status);
  return data;
}
const messageOf = (e: unknown) => e instanceof Error ? e.message : 'Request failed.';
function buildCvFilename(applicant: { _id: string; fullName?: string; email?: string }): string {
  const base = (applicant.fullName || applicant.email || applicant._id)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const idSuffix = applicant._id.replace(/[^a-zA-Z0-9_-]/g, '').slice(-8);
  if (!base && !idSuffix) return 'mentor-cv.pdf';
  if (!base) return `mentor-${idSuffix}-cv.pdf`;
  return idSuffix ? `${base}-${idSuffix}-cv.pdf` : `${base}-cv.pdf`;
}
function applicantLabel(applicant: { fullName: string; email: string }): string {
  return `${applicant.fullName} (${applicant.email})`;
}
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
  const submittingRef = useRef(false);
  useEffect(() => { if (!cooldown) return; const timer = window.setTimeout(() => setCooldown(cooldown - 1), 1000); return () => window.clearTimeout(timer); }, [cooldown]);
  async function act(verify: boolean) {
    if (submittingRef.current || done) return;
    if (!verify && cooldown > 0) return;
    submittingRef.current = true;
    setBusy(true); setError(''); setNotice('');
    try { const result = await api(verify ? 'mentor/verify' : 'mentor/resend', verify ? { email, code } : { email });
      if (verify) setDone(true); else { setCooldown(60); setNotice(typeof result.message === 'string' ? result.message : ''); }
    } catch (e) { setError(messageOf(e)); } finally { submittingRef.current = false; setBusy(false); }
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
  const user = useSyncExternalStore(subscribeStoredUser, getStoredUser);
  const [error, setError] = useState('');
  useEffect(() => {
    setError('');
  }, [user.subject]);
  return <main className="min-h-screen bg-canvas p-4 text-ink sm:p-8"><div className="mx-auto max-w-5xl"><header className="mb-8 flex items-center justify-between gap-4"><h1 className="text-2xl font-bold">{title}</h1><button className={button} onClick={() => void logout().then(() => navigate('/login')).catch(e => setError(messageOf(e)))}>Sign out</button></header>{error && <p role="alert">{error}</p>}{children}</div></main>;
}
export function MentorHome() {
  const user = useSyncExternalStore(subscribeStoredUser, getStoredUser);
  return <Workspace title="Mentor account">
    <section className="rounded-2xl border border-line bg-white p-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Welcome, {user.firstName || user.fullName || 'Mentor'}</h2>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200">
          Approved &amp; Verified
        </span>
      </div>
      {user.email && <p className="text-sm text-muted">Signed in as {user.email}</p>}
      <p className="text-sm text-ink">
        Your Central Auth mentor account is approved and email-verified.
      </p>
      <p className="text-sm text-muted">
        Direct handoff to Mentor Hub is temporarily unavailable while mentorship service identity and profile ownership verification are being completed.
      </p>
    </section>
  </Workspace>;
}
type Application = { _id: string; fullName: string; email: string; application: { status: string; firstName: string; lastName: string; professionalTitle: string; organization: string; qualifications: string; experience: number; expertise: string[]; biography: string; portfolio: string; submittedAt: string; reviewedAt?: string; reviewer?: string; rejectionReason?: string; delivery?: string } };
type ApplicantNotice = { text: string; persistent: boolean };
type UncertainDecision = { label: string; email: string; attemptedDecision: 'approved' | 'rejected'; message: string; refreshing?: boolean };
function withSetItem(prev: Set<string>, id: string, add: boolean): Set<string> {
  const next = new Set(prev);
  if (add) next.add(id);
  else next.delete(id);
  return next;
}
export function MentorAdmin() {
  const user = useSyncExternalStore(subscribeStoredUser, getStoredUser);
  const [status, setStatus] = useState('pending'), [search, setSearch] = useState(''), [query, setQuery] = useState(''), [page, setPage] = useState(0);
  const [items, setItems] = useState<Application[]>([]), [total, setTotal] = useState(0), [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftReasons, setDraftReasons] = useState<Record<string, string>>({});
  const [listError, setListError] = useState(''), [actionError, setActionError] = useState(''), [notices, setNotices] = useState<Record<string, ApplicantNotice>>({}), [listLoading, setListLoading] = useState(false), [version, setVersion] = useState(0);
  const [decidingIds, setDecidingIds] = useState<Set<string>>(() => new Set());
  const [resendingIds, setResendingIds] = useState<Set<string>>(() => new Set());
  const [downloadingIds, setDownloadingIds] = useState<Set<string>>(() => new Set());
  const [uncertainDecisions, setUncertainDecisions] = useState<Record<string, UncertainDecision>>({});
  const subjectEpochRef = useRef(0);
  const listRequestIdRef = useRef(0);
  const decidingRef = useRef<Set<string>>(new Set());
  const resendingRef = useRef<Set<string>>(new Set());
  const downloadingRef = useRef<Set<string>>(new Set());
  const activeControllersRef = useRef<Set<AbortController>>(new Set());

  const selected = items.find(item => item._id === selectedId) ?? null;
  const currentReason = selected ? (draftReasons[selected._id] ?? '') : '';

  function setApplicantNotice(id: string, text: string, persistent: boolean) {
    setNotices(prev => ({ ...prev, [id]: { text, persistent } }));
  }
  function clearApplicantNotice(id: string) {
    setNotices(prev => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }
  function clearTransientApplicantNotice(id: string) {
    setNotices(prev => {
      if (!(id in prev) || prev[id].persistent) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }
  function clearTransientNotices() {
    setNotices(prev => {
      const entries = Object.entries(prev).filter(([, item]) => item.persistent);
      if (entries.length === Object.keys(prev).length) return prev;
      return Object.fromEntries(entries);
    });
  }
  function setUncertainDecision(id: string, entry: UncertainDecision) {
    setUncertainDecisions(prev => ({ ...prev, [id]: entry }));
  }
  function clearUncertainDecision(id: string) {
    setUncertainDecisions(prev => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  useEffect(() => {
    const controllers = activeControllersRef.current;
    const deciding = decidingRef.current;
    const resending = resendingRef.current;
    const downloading = downloadingRef.current;
    return () => {
      subjectEpochRef.current += 1;
      listRequestIdRef.current += 1;
      controllers.forEach(c => c.abort());
      controllers.clear();
      deciding.clear();
      resending.clear();
      downloading.clear();
    };
  }, []);

  useEffect(() => {
    subjectEpochRef.current += 1;
    listRequestIdRef.current += 1;
    activeControllersRef.current.forEach(c => c.abort());
    activeControllersRef.current.clear();
    decidingRef.current.clear();
    resendingRef.current.clear();
    downloadingRef.current.clear();
    setItems([]);
    setTotal(0);
    setSelectedId(null);
    setDraftReasons({});
    setListError('');
    setActionError('');
    setNotices({});
    setListLoading(false);
    setDecidingIds(new Set());
    setResendingIds(new Set());
    setDownloadingIds(new Set());
    setUncertainDecisions({});
  }, [user.subject]);

  useEffect(() => {
    if (!user.subject) return;
    const epoch = subjectEpochRef.current;
    const requestId = ++listRequestIdRef.current;
    const controller = new AbortController();
    setListLoading(true);
    setListError('');
    void api(`admin/mentors?status=${status}&search=${encodeURIComponent(query)}&page=${page}`, undefined, controller.signal)
      .then(data => {
        if (epoch !== subjectEpochRef.current || requestId !== listRequestIdRef.current) return;
        setItems(data.applications as Application[]);
        setTotal(Number(data.total));
        setListError('');
      })
      .catch(e => {
        if (controller.signal.aborted || epoch !== subjectEpochRef.current || requestId !== listRequestIdRef.current) return;
        setListError(messageOf(e));
      })
      .finally(() => {
        if (epoch !== subjectEpochRef.current || requestId !== listRequestIdRef.current) return;
        setListLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [user.subject, status, query, page, version]);

  function applyDecisionOutcome(targetId: string, label: string, value: 'approved' | 'rejected', delivery?: unknown) {
    if (value === 'approved') {
      if (delivery === 'sent') {
        setApplicantNotice(targetId, `Approved ${label}. Verification email sent.`, false);
      } else if (delivery === 'failed' || delivery === 'limited') {
        const deliveryIssue = delivery === 'limited' ? 'was rate-limited' : 'failed';
        setApplicantNotice(targetId, `Approved ${label}, but verification email delivery ${deliveryIssue}. Check mail configuration, then filter by "approved", select ${label}, and use "Resend verification email".`, true);
      } else {
        setApplicantNotice(targetId, `Approved ${label}, but verification email delivery status could not be confirmed. Refresh or filter by "approved", select ${label}, and use "Resend verification email" if needed.`, true);
      }
    } else {
      setApplicantNotice(targetId, `Rejected ${label}.`, false);
    }
    setDraftReasons(prev => {
      if (!(targetId in prev)) return prev;
      const next = { ...prev };
      delete next[targetId];
      return next;
    });
    setSelectedId(current => (current === targetId ? null : current));
    setVersion(v => v + 1);
  }

  function isKnownDelivery(delivery: unknown): delivery is 'sent' | 'failed' | 'limited' {
    return delivery === 'sent' || delivery === 'failed' || delivery === 'limited';
  }

  async function reconcileApplicantStatus(targetId: string, email: string, epoch: number): Promise<Application | null> {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, ADMIN_DECISION_TIMEOUT_MS);
    activeControllersRef.current.add(controller);
    try {
      const data = await api(
        `admin/mentors?status=&search=${encodeURIComponent(email)}&page=0`,
        undefined,
        controller.signal,
      );
      if (epoch !== subjectEpochRef.current) return null;
      const applications = Array.isArray(data.applications) ? (data.applications as Application[]) : [];
      return applications.find(item => item._id === targetId) ?? null;
    } catch {
      return null;
    } finally {
      window.clearTimeout(timeoutId);
      activeControllersRef.current.delete(controller);
    }
  }

  async function refreshUncertainApplicant(targetId: string) {
    const entry = uncertainDecisions[targetId];
    if (!entry || entry.refreshing) return;
    const epoch = subjectEpochRef.current;
    setUncertainDecision(targetId, { ...entry, refreshing: true });
    const reconciled = await reconcileApplicantStatus(targetId, entry.email, epoch);
    if (epoch !== subjectEpochRef.current) return;
    if (!reconciled) {
      setUncertainDecision(targetId, { ...entry, refreshing: false });
      return;
    }
    clearUncertainDecision(targetId);
    const actualStatus = reconciled.application.status;
    if (actualStatus === entry.attemptedDecision) {
      applyDecisionOutcome(targetId, entry.label, entry.attemptedDecision, reconciled.application.delivery);
      return;
    }
    if (actualStatus === 'pending') {
      setActionError(`Status for ${entry.label} is confirmed pending. You may retry the decision.`);
      setVersion(v => v + 1);
      return;
    }
    if (actualStatus === 'active') {
      clearApplicantNotice(targetId);
      setApplicantNotice(targetId, `${entry.label} is already approved and verified.`, false);
      setVersion(v => v + 1);
      return;
    }
    setActionError(`Could not update ${entry.label}: Application was already ${actualStatus}.`);
    setVersion(v => v + 1);
  }

  async function decision(value: 'approved' | 'rejected') {
    const target = selected;
    if (!target) return;
    const targetId = target._id;
    if (decidingRef.current.has(targetId) || resendingRef.current.has(targetId) || targetId in uncertainDecisions) return;
    const epoch = subjectEpochRef.current;
    const reasonText = draftReasons[targetId] ?? '';
    const label = applicantLabel(target);
    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, ADMIN_DECISION_TIMEOUT_MS);
    activeControllersRef.current.add(controller);
    decidingRef.current.add(targetId);
    setDecidingIds(prev => withSetItem(prev, targetId, true));
    setActionError('');
    clearTransientApplicantNotice(targetId);
    try {
      const data = await api(`admin/mentors/${encodeURIComponent(targetId)}/decision`, { decision: value, reason: reasonText }, controller.signal);
      if (epoch !== subjectEpochRef.current) return;
      clearUncertainDecision(targetId);
      let resolvedDelivery = data.delivery;
      if (value === 'approved' && !isKnownDelivery(resolvedDelivery)) {
        const reconciled = await reconcileApplicantStatus(targetId, target.email, epoch);
        if (epoch !== subjectEpochRef.current) return;
        if (reconciled?.application.status === 'active') {
          clearApplicantNotice(targetId);
          setApplicantNotice(targetId, `${label} is already approved and verified.`, false);
          setSelectedId(current => (current === targetId ? null : current));
          setVersion(v => v + 1);
          return;
        }
        if (reconciled && isKnownDelivery(reconciled.application.delivery)) {
          resolvedDelivery = reconciled.application.delivery;
        }
      }
      applyDecisionOutcome(targetId, label, value, resolvedDelivery);
    } catch (e) {
      if (epoch !== subjectEpochRef.current) return;
      if (controller.signal.aborted && !timedOut) return;
      if (e instanceof ApiError && e.status === 409) {
        const reconciled = await reconcileApplicantStatus(targetId, target.email, epoch);
        if (epoch !== subjectEpochRef.current) return;
        if (reconciled) {
          clearUncertainDecision(targetId);
          if (reconciled.application.status === 'active') {
            clearApplicantNotice(targetId);
          }
          setActionError(`Could not update ${label}: Application is already ${reconciled.application.status}.`);
          setVersion(v => v + 1);
          return;
        }
        setActionError(`Could not update ${label}: ${messageOf(e)}`);
        return;
      }
      const isAmbiguousOutcome = timedOut || !(e instanceof ApiError) || e.status >= 500;
      if (isAmbiguousOutcome) {
        const reconciled = await reconcileApplicantStatus(targetId, target.email, epoch);
        if (epoch !== subjectEpochRef.current) return;
        if (reconciled) {
          if (reconciled.application.status === value) {
            clearUncertainDecision(targetId);
            applyDecisionOutcome(targetId, label, value, reconciled.application.delivery);
            return;
          }
          if (reconciled.application.status === 'pending') {
            const reasonPrefix = timedOut
              ? `Decision request for ${label} timed out.`
              : `Decision request for ${label} failed to confirm a response.`;
            setUncertainDecision(targetId, {
              label,
              email: target.email,
              attemptedDecision: value,
              message: `${reasonPrefix} The backend still reports pending, but the original request may still be in progress. Refresh application status before retrying.`,
            });
            setVersion(v => v + 1);
            return;
          }
          clearUncertainDecision(targetId);
          setActionError(`Could not update ${label}: Application was already ${reconciled.application.status}.`);
          setVersion(v => v + 1);
          return;
        }
        const unknownPrefix = timedOut
          ? `Decision request for ${label} timed out`
          : `Decision request for ${label} lost connection`;
        setUncertainDecision(targetId, {
          label,
          email: target.email,
          attemptedDecision: value,
          message: `${unknownPrefix} and the current status could not be confirmed. Refresh application status before trying again.`,
        });
        return;
      }
      setActionError(`Could not update ${label}: ${messageOf(e)}`);
    } finally {
      window.clearTimeout(timeoutId);
      activeControllersRef.current.delete(controller);
      if (epoch === subjectEpochRef.current) {
        decidingRef.current.delete(targetId);
        setDecidingIds(prev => withSetItem(prev, targetId, false));
      }
    }
  }

  async function download() {
    const target = selected;
    if (!target) return;
    const targetId = target._id;
    if (downloadingRef.current.has(targetId)) return;
    const epoch = subjectEpochRef.current;
    const label = applicantLabel(target);
    const controller = new AbortController();
    activeControllersRef.current.add(controller);
    downloadingRef.current.add(targetId);
    setDownloadingIds(prev => withSetItem(prev, targetId, true));
    setActionError('');
    try {
      const token = getAccessToken();
      if (!token) throw new Error('Authentication session expired. Please log in again.');
      const response = await fetch(`/api/auth/admin/mentors/${encodeURIComponent(targetId)}/cv`, {
        signal: controller.signal,
        headers: { Authorization: 'Bearer ' + token },
      });
      if (!response.ok) throw new Error('CV download failed.');
      const blob = await response.blob();
      if (controller.signal.aborted || epoch !== subjectEpochRef.current) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = buildCvFilename(target);
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      if (controller.signal.aborted || epoch !== subjectEpochRef.current) return;
      setActionError(`Could not download CV for ${label}: ${messageOf(e)}`);
    } finally {
      activeControllersRef.current.delete(controller);
      if (epoch === subjectEpochRef.current) {
        downloadingRef.current.delete(targetId);
        setDownloadingIds(prev => withSetItem(prev, targetId, false));
      }
    }
  }

  async function resend() {
    const target = selected;
    if (!target) return;
    const targetId = target._id;
    if (resendingRef.current.has(targetId) || decidingRef.current.has(targetId)) return;
    const epoch = subjectEpochRef.current;
    const label = applicantLabel(target);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, ADMIN_DECISION_TIMEOUT_MS);
    activeControllersRef.current.add(controller);
    resendingRef.current.add(targetId);
    setResendingIds(prev => withSetItem(prev, targetId, true));
    setActionError('');
    clearTransientApplicantNotice(targetId);
    try {
      const data = await api(`admin/mentors/${encodeURIComponent(targetId)}/resend`, {}, controller.signal);
      if (epoch !== subjectEpochRef.current) return;
      let resolvedDelivery = data?.delivery;
      if (!isKnownDelivery(resolvedDelivery)) {
        const reconciled = await reconcileApplicantStatus(targetId, target.email, epoch);
        if (epoch !== subjectEpochRef.current) return;
        if (reconciled?.application.status === 'active') {
          setApplicantNotice(targetId, `Verification email resent to ${label}.`, false);
          setVersion(v => v + 1);
          return;
        }
        if (reconciled && isKnownDelivery(reconciled.application.delivery)) {
          resolvedDelivery = reconciled.application.delivery;
        }
      }
      if (resolvedDelivery === 'sent') {
        setApplicantNotice(targetId, `Verification email resent to ${label}.`, false);
        setVersion(v => v + 1);
        return;
      }
      if (resolvedDelivery === 'failed' || resolvedDelivery === 'limited') {
        const deliveryIssue = resolvedDelivery === 'limited' ? 'was rate-limited' : 'failed';
        setActionError(`Could not resend verification email to ${label}: email delivery ${deliveryIssue}.`);
        return;
      }
      setApplicantNotice(targetId, `Verification email status for ${label} could not be confirmed. Check status or use "Resend verification email" if needed.`, true);
    } catch (e) {
      if (controller.signal.aborted && epoch !== subjectEpochRef.current) return;
      if (epoch !== subjectEpochRef.current) return;
      setActionError(`Could not resend verification email to ${label}: ${messageOf(e)}`);
    } finally {
      window.clearTimeout(timeoutId);
      activeControllersRef.current.delete(controller);
      if (epoch === subjectEpochRef.current) {
        resendingRef.current.delete(targetId);
        setResendingIds(prev => withSetItem(prev, targetId, false));
      }
    }
  }

  const isSelectedDeciding = selected ? decidingIds.has(selected._id) : false;
  const isSelectedResending = selected ? resendingIds.has(selected._id) : false;
  const isSelectedDownloading = selected ? downloadingIds.has(selected._id) : false;
  const isSelectedUncertain = selected ? selected._id in uncertainDecisions : false;
  const isSelectedMutating = isSelectedDeciding || isSelectedResending;

  return <Workspace title="Mentor application review">
    <form className="mb-6 flex flex-wrap gap-3" onSubmit={e => { e.preventDefault(); clearTransientNotices(); setPage(0); setQuery(search); setSelectedId(null); setVersion(v => v + 1); }}>
      <label className="flex-1">Search applicants<input className={input} value={search} onChange={e => setSearch(e.target.value)} maxLength={120} /></label>
      <label>Status<select className={input} value={status} onChange={e => { setListError(''); clearTransientNotices(); setStatus(e.target.value); setPage(0); setSelectedId(null); }}><option value="">All</option>{['pending', 'approved', 'rejected', 'active'].map(s => <option key={s}>{s}</option>)}</select></label><button className={button}>Search</button>
    </form>
    {listError && <p role="alert" className="mb-4 text-red-700">{listError}</p>}
    {actionError && <p role="alert" className="mb-4 text-red-700">{actionError}</p>}
    {Object.entries(uncertainDecisions).map(([id, entry]) => <div key={id} role="alert" className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-900"><span>{entry.message}</span><button type="button" disabled={entry.refreshing} className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 disabled:opacity-50" onClick={() => void refreshUncertainApplicant(id)}>{entry.refreshing ? 'Refreshing status…' : 'Refresh application status'}</button></div>)}
    {Object.entries(notices).map(([id, item]) => <p key={id} role="status" className="mb-2">{item.text}</p>)}
    {listLoading && <p role="status">Loading…</p>}
    <div className="grid gap-5 md:grid-cols-2"><section aria-label="Applications" className="space-y-3"><p className="text-sm text-muted">{total} applications</p>
      {!listLoading && !items.length && <p>No matching applications.</p>}
      {items.map(item => <button key={item._id} className="block w-full rounded-xl border border-line bg-white p-4 text-left hover:border-brand" onClick={() => setSelectedId(item._id)}><strong>{item.fullName}</strong><span className="block break-all text-sm">{item.email}</span><span className="text-sm text-brand">{item.application.status}</span></button>)}
      <div className="flex gap-3"><button disabled={!page || listLoading} onClick={() => { setListError(''); clearTransientNotices(); setPage(page - 1); }}>Previous</button><span>Page {page + 1}</span><button disabled={(page + 1) * 25 >= total || listLoading} onClick={() => { setListError(''); clearTransientNotices(); setPage(page + 1); }}>Next</button></div>
    </section>{selected && <section aria-label="Applicant details" className="space-y-4 rounded-xl border border-line bg-white p-5"><h2 className="text-xl font-semibold">{selected.fullName}</h2>
      <dl className="space-y-3 break-words">{Object.entries(selected.application).filter(([k]) => ['professionalTitle', 'organization', 'qualifications', 'experience', 'expertise', 'biography', 'portfolio', 'status', 'submittedAt', 'reviewedAt', 'reviewer', 'rejectionReason', 'delivery'].includes(k)).map(([k,v]) => <div key={k}><dt className="text-xs font-semibold text-muted">{k.replace(/([A-Z])/g, ' $1')}</dt><dd className="whitespace-pre-wrap">{Array.isArray(v) ? v.join(', ') : String(v)}</dd></div>)}</dl>
      <button className="text-brand disabled:opacity-50" disabled={isSelectedDownloading} onClick={() => void download()}>{isSelectedDownloading ? 'Downloading CV…' : 'Download CV securely'}</button>
      {selected.application.status === 'pending' && <div className="space-y-3"><label className="block">Rejection reason<textarea className={input} value={currentReason} onChange={e => { const value = e.target.value; setDraftReasons(prev => ({ ...prev, [selected._id]: value })); }} maxLength={2000} /></label><div className="flex gap-3"><button className={button} disabled={isSelectedMutating || isSelectedUncertain} onClick={() => void decision('approved')}>{isSelectedDeciding ? 'Saving decision…' : 'Approve application'}</button><button className="rounded-xl border border-red-300 p-3 text-red-700 disabled:opacity-50" disabled={isSelectedMutating || isSelectedUncertain || !currentReason.trim()} onClick={() => void decision('rejected')}>{isSelectedDeciding ? 'Saving decision…' : 'Reject application'}</button></div></div>}
      {selected.application.status === 'approved' && <button className={button} disabled={isSelectedMutating} onClick={() => void resend()}>{isSelectedResending ? 'Resending verification email…' : 'Resend verification email'}</button>}
    </section>}</div>
  </Workspace>;
}
