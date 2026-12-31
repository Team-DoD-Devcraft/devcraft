import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { EyeIcon, EyeOffIcon } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { getAccessToken } from '../../../utils/accessToken';
import {
  getStoredUser,
  primaryUserRole,
  resolveUserRoles,
  subscribeStoredUser,
  userHasRole,
  type UserRole,
} from '../../../utils/auth';
import { authenticated, logout, restore, roleHome } from '../../../utils/centralSession';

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
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const onAbort = () => reject(new Error('Request timed out. Please try again.'));
    signal?.addEventListener('abort', onAbort, { once: true });
    response.json().then(
      (data) => {
        signal?.removeEventListener('abort', onAbort);
        resolve((data && typeof data === 'object' ? data : {}) as Record<string, unknown>);
      },
      () => {
        signal?.removeEventListener('abort', onAbort);
        if (signal?.aborted) {
          reject(new Error('Request timed out. Please try again.'));
          return;
        }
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
export function RoleRoute({ role }: { role: UserRole | readonly UserRole[] }) {
  const user = useSyncExternalStore(subscribeStoredUser, getStoredUser);
  const roles = resolveUserRoles(user);
  const allowed = Array.isArray(role) ? role : [role];
  return user.subject && allowed.some((r) => userHasRole(user, r))
    ? <Outlet key={user.subject} />
    : <Navigate replace to={roleHome(primaryUserRole(roles))} />;
}
function Field({ name, label, type = 'text', maxLength = 120 }: { name: string; label: string; type?: string; maxLength?: number }) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  return (
    <label className="block text-sm font-medium text-ink">
      {label}
      <div className="relative mt-1">
        <input
          className={isPassword ? 'w-full rounded-xl border border-line bg-white py-3 pl-4 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-brand' : input}
          name={name}
          type={isPassword && visible ? 'text' : type}
          required
          maxLength={maxLength}
          {...(isPassword ? { minLength: 12, autoComplete: 'new-password' } : {})}
          {...(type === 'number' ? { min: 0, max: 80, step: 1 } : {})}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((prev) => !prev)}
            aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
          >
            {visible ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
          </button>
        )}
      </div>
    </label>
  );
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
  const location = useLocation();
  const state = (location.state as { applicationRef?: string } | null) ?? null;
  return (
    <AuthLayout
      mode="signup"
      title="Application received"
      subtitle="Your mentor application is pending review."
    >
      <div className="space-y-4 text-sm text-ink">
        {state?.applicationRef && (
          <div className="rounded-xl border border-brand/20 bg-brand/5 px-4 py-3">
            <span className="block text-xs font-semibold uppercase tracking-wide text-muted">
              Application reference
            </span>
            <span className="mt-1 block font-mono text-base font-bold text-brand">
              {state.applicationRef}
            </span>
          </div>
        )}
        <p>
          Our administrators will review your professional details and CV. Once
          approved, you will receive an email with a private registration
          invitation link valid for 72 hours.
        </p>
        <p className="text-muted">
          No mentor account or session is created until your application is
          approved and you complete invitation registration.
        </p>
      </div>
      <Link className="mt-6 block text-sm font-semibold text-brand hover:underline" to="/login">
        Return to login
      </Link>
    </AuthLayout>
  );
}

function extractInvitationToken(search: string, hash: string): string {
  const fromQuery = new URLSearchParams(search).get('token')?.trim();
  if (fromQuery) return fromQuery;
  const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;
  return new URLSearchParams(cleanHash).get('token')?.trim() ?? '';
}

const INVITATION_CONTINUATION_TTL_MS = 10 * 60 * 1000;
let pendingInvitationContinuation: { token: string; expiresAtMs: number } | null = null;

function setPendingInvitationToken(token: string) {
  if (!token) return;
  pendingInvitationContinuation = {
    token,
    expiresAtMs: Date.now() + INVITATION_CONTINUATION_TTL_MS,
  };
}

function getPendingInvitationToken(): string {
  if (!pendingInvitationContinuation) return '';
  if (pendingInvitationContinuation.expiresAtMs <= Date.now()) {
    pendingInvitationContinuation = null;
    return '';
  }
  return pendingInvitationContinuation.token;
}

function clearPendingInvitationToken() {
  pendingInvitationContinuation = null;
}

export function MentorInvitationRegister() {
  const navigate = useNavigate();
  const location = useLocation();
  const [token] = useState(
    () => extractInvitationToken(location.search, location.hash) || getPendingInvitationToken(),
  );
  const user = useSyncExternalStore(subscribeStoredUser, getStoredUser);
  const isSignedIn = authenticated() && Boolean(user.subject);

  const [sessionRestoring, setSessionRestoring] = useState(() => !authenticated());
  const [validating, setValidating] = useState(true);
  const [invitation, setInvitation] = useState<{
    applicationRef: string;
    applicantName: string;
    maskedEmail: string;
    expiresAt: string;
  } | null>(null);
  const [validationError, setValidationError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState('');
  const [accountExistsLinkRequired, setAccountExistsLinkRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [completedMode, setCompletedMode] = useState<'register' | 'link' | null>(null);
  const [linkedSubject, setLinkedSubject] = useState<string | null>(null);
  const [linkAdoptionError, setLinkAdoptionError] = useState('');
  const mountedRef = useRef(true);
  const submittingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && (window.location.search || window.location.hash)) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, []);

  useEffect(() => {
    if (authenticated()) {
      setSessionRestoring(false);
      return;
    }
    let active = true;
    setSessionRestoring(true);
    void restore().finally(() => {
      if (active && mountedRef.current) {
        setSessionRestoring(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setValidating(false);
      setValidationError(
        'This mentor invitation link is invalid, expired, or has already been used. If you just signed in, reopen the original invitation link from your email.',
      );
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, ADMIN_DECISION_TIMEOUT_MS);
    setValidating(true);
    setValidationError('');
    void fetch('/api/auth/mentor/invitations/validate', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', 'X-DevCraft-Request': '1' },
      body: JSON.stringify({ token }),
    })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          throw new Error('Request timed out. Please try again.');
        }
        throw err;
      })
      .then(async (res) => {
        const data = await readJsonSafely(res, controller.signal);
        if (cancelled) return;
        if (!res.ok || data.valid !== true) {
          throw new Error(
            typeof data.error === 'string'
              ? data.error
              : 'This mentor invitation link is invalid, expired, or has already been used.',
          );
        }
        if (mountedRef.current && !controller.signal.aborted && !cancelled) {
          setInvitation({
            applicationRef: String(data.applicationRef ?? ''),
            applicantName: String(data.applicantName ?? ''),
            maskedEmail: String(data.maskedEmail ?? ''),
            expiresAt: String(data.expiresAt ?? ''),
          });
        }
      })
      .catch((e) => {
        if (!cancelled && mountedRef.current) {
          setValidationError(messageOf(e));
        }
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (!cancelled && mountedRef.current) setValidating(false);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [token]);

  async function completeNewAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submittingRef.current || busy) return;
    if (password.length < 12 || password.length > 256) {
      setError('Password must be between 12 and 256 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!terms) {
      setError('Accept the mentor registration terms and privacy notice.');
      return;
    }
    submittingRef.current = true;
    setBusy(true);
    setError('');
    setAccountExistsLinkRequired(false);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, ADMIN_DECISION_TIMEOUT_MS);
    try {
      const res = await fetch('/api/auth/mentor/invitations/complete', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'X-DevCraft-Request': '1' },
        body: JSON.stringify({
          token,
          mode: 'register',
          password,
          confirmPassword,
          terms: true,
        }),
      }).catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
          throw new Error('Request timed out. Please try again.');
        }
        throw err;
      });
      const data = (await readJsonSafely(res, controller.signal)) as { error?: string; code?: string };
      if (!mountedRef.current) return;
      if (!res.ok) {
        if (data.code === 'ACCOUNT_EXISTS_LINK_REQUIRED') {
          setAccountExistsLinkRequired(true);
        }
        throw new Error(data.error || 'Could not complete mentor registration.');
      }
      setCompletedMode('register');
    } catch (err) {
      if (mountedRef.current) setError(messageOf(err));
    } finally {
      window.clearTimeout(timeoutId);
      submittingRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }

  async function adoptLinkedSession(expectedSubject: string): Promise<boolean> {
    setLinkAdoptionError('');
    await restore();
    if (!mountedRef.current) return false;
    const adoptedUser = getStoredUser();
    if (!authenticated() || !adoptedUser.subject) {
      setLinkAdoptionError(
        'Your Mentor role was linked to your account, but this session could not be refreshed automatically. Refresh your session or sign in again to access your Mentor workspace.',
      );
      return false;
    }
    if (adoptedUser.subject !== expectedSubject) {
      setLinkAdoptionError(
        'Your Mentor role was linked, but the active browser session belongs to a different account. Sign in with the linked account to continue.',
      );
      return false;
    }
    if (!userHasRole(adoptedUser, 'mentor')) {
      setLinkAdoptionError(
        'Your Mentor role was linked, but your current browser session has not yet adopted the Mentor role. Refresh your session or sign in again.',
      );
      return false;
    }
    setCompletedMode('link');
    return true;
  }

  async function linkExistingAccount() {
    if (submittingRef.current || busy) return;
    if (linkedSubject) {
      submittingRef.current = true;
      setBusy(true);
      try {
        await adoptLinkedSession(linkedSubject);
      } finally {
        submittingRef.current = false;
        if (mountedRef.current) setBusy(false);
      }
      return;
    }
    const targetSubject = user.subject;
    if (!targetSubject) {
      setError('Sign in to your existing DevCraft Student account to link your Mentor role.');
      return;
    }
    submittingRef.current = true;
    setBusy(true);
    setError('');
    setLinkAdoptionError('');
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      controller.abort();
    }, ADMIN_DECISION_TIMEOUT_MS);
    try {
      await api('mentor/invitations/complete', { token, mode: 'link' }, controller.signal);
      if (!mountedRef.current) return;
      setLinkedSubject(targetSubject);
      await adoptLinkedSession(targetSubject);
    } catch (err) {
      if (!mountedRef.current) return;
      if (err instanceof ApiError) {
        setError(messageOf(err));
      } else {
        setError(
          `${messageOf(err)} Refresh the page or check your account before retrying to avoid repeating a completed link.`,
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      submittingRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }

  const loginRedirectUrl = `/login?redirect=${encodeURIComponent('/mentor/register')}`;

  return (
    <AuthLayout
      mode="signup"
      title={completedMode ? 'Mentor registration complete' : 'Complete mentor registration'}
      subtitle={
        completedMode === 'link'
          ? 'Your Mentor role has been added while preserving your existing Student account.'
          : completedMode === 'register'
            ? 'Your Mentor account is active and ready to sign in.'
            : 'Use your approved invitation to activate your DevCraft Mentor access.'
      }
    >
      {validating || sessionRestoring ? (
        <p role="status" className="text-sm text-muted">Validating mentor invitation…</p>
      ) : validationError || !invitation ? (
        <div className="space-y-4">
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {validationError || 'This mentor invitation link is invalid or expired.'}
          </p>
          <Link to="/login" className="block text-sm font-semibold text-brand hover:underline">
            Return to login
          </Link>
        </div>
      ) : completedMode ? (
        <div className="space-y-4">
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            {completedMode === 'link'
              ? 'Your existing Student account now includes the Mentor role.'
              : 'Your Mentor account has been created. Sign in to access your Mentor workspace.'}
          </p>
          {completedMode === 'link' ? (
            <button
              type="button"
              onClick={() => navigate('/mentor', { replace: true })}
              className={button + ' w-full'}
            >
              Continue to mentor workspace
            </button>
          ) : (
            <Link to="/login" className={button + ' block w-full text-center'}>
              Continue to login
            </Link>
          )}
        </div>
      ) : linkedSubject ? (
        <div className="space-y-4">
          <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            {linkAdoptionError || 'Your Mentor role was linked, but your browser session needs to be refreshed.'}
          </p>
          <div className="flex flex-col gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void linkExistingAccount()}
              className={button + ' w-full'}
            >
              {busy ? 'Refreshing session…' : 'Refresh session'}
            </button>
            <Link
              to={`/login?redirect=${encodeURIComponent('/mentor')}`}
              className="rounded-xl border border-line bg-white px-4 py-3 text-center text-sm font-semibold text-ink hover:bg-subtle"
            >
              Sign in again
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-xl border border-line bg-canvas/50 p-4 text-sm space-y-1">
            <p className="font-semibold text-ink">{invitation.applicantName}</p>
            <p className="text-muted">Approved email: {invitation.maskedEmail}</p>
            <p className="font-mono text-xs text-muted">Reference: {invitation.applicationRef}</p>
          </div>

          {isSignedIn ? (
            <div className="space-y-3 rounded-xl border border-brand/20 bg-brand/5 p-4 text-sm">
              <p className="font-semibold text-ink">Signed in as {user.email}</p>
              <p className="text-muted">
                Link the Mentor role to your existing Student account without creating a duplicate account or losing your learning progress.
              </p>
              {error && <p role="alert" className="text-red-700">{error}</p>}
              <button
                type="button"
                disabled={busy}
                onClick={() => void linkExistingAccount()}
                className={button + ' w-full'}
              >
                {busy ? 'Linking Mentor role…' : 'Link Mentor role to my existing account'}
              </button>
            </div>
          ) : (
            <>
              <form onSubmit={completeNewAccount} className="space-y-4">
                <label className="block text-sm font-medium text-ink">
                  Password
                  <div className="relative mt-1">
                    <input
                      className="w-full rounded-xl border border-line bg-white py-3 pl-4 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={12}
                      maxLength={256}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a password (min 12 chars)"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                    >
                      {showPassword ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                    </button>
                  </div>
                </label>
                <label className="block text-sm font-medium text-ink">
                  Confirm password
                  <div className="relative mt-1">
                    <input
                      className="w-full rounded-xl border border-line bg-white py-3 pl-4 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={12}
                      maxLength={256}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm your password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                    >
                      {showConfirmPassword ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                    </button>
                  </div>
                </label>
                <label className="flex items-start gap-2 text-xs text-ink">
                  <input
                    type="checkbox"
                    required
                    checked={terms}
                    onChange={(e) => setTerms(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>I accept the DevCraft mentor terms of service and privacy notice.</span>
                </label>
                {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                {accountExistsLinkRequired && (
                  <Link
                    to={loginRedirectUrl}
                    onClick={(event) => {
                      event.preventDefault();
                      setPendingInvitationToken(token);
                      navigate(loginRedirectUrl);
                    }}
                    className="block rounded-xl border border-brand px-4 py-2.5 text-center text-sm font-semibold text-brand hover:bg-brand/5"
                  >
                    Sign in to existing Student account to link Mentor role
                  </Link>
                )}
                <button className={button + ' w-full'} disabled={busy}>
                  {busy ? 'Completing registration…' : 'Complete mentor registration'}
                </button>
              </form>

              <div className="border-t border-line pt-4 text-center text-xs text-muted">
                Already have a DevCraft Student account?{' '}
                <Link
                  to={loginRedirectUrl}
                  onClick={(event) => {
                    event.preventDefault();
                    setPendingInvitationToken(token);
                    navigate(loginRedirectUrl);
                  }}
                  className="font-semibold text-brand hover:underline"
                >
                  Sign in to link your account
                </Link>
              </div>
            </>
          )}
        </div>
      )}
    </AuthLayout>
  );
}

export function MentorVerify() {
  return (
    <AuthLayout
      mode="login"
      title="Mentor activation link replaced"
      subtitle="Mentor activation now uses a private invitation link."
    >
      <div className="space-y-4 text-sm text-ink">
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          This older Mentor activation link is no longer valid. If your application was approved, ask an administrator to resend your invitation email.
        </p>
        <p className="text-muted">The replacement email contains a single-use link to complete registration or link your existing Student account.</p>
        <Link to="/login" className={button + ' block w-full text-center'}>Return to login</Link>
      </div>
    </AuthLayout>
  );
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
  const navigate = useNavigate();
  const user = useSyncExternalStore(subscribeStoredUser, getStoredUser);
  const hasStudentRole = userHasRole(user, 'student');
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
      {hasStudentRole && (
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className={button + ' mt-2'}
        >
          Go to Student Dashboard
        </button>
      )}
    </section>
  </Workspace>;
}
type Application = {
  _id: string;
  applicationRef?: string;
  fullName: string;
  email: string;
  contactNumber?: string;
  reviewNotes?: string;
  invitation?: {
    status: string;
    expiresAt?: string;
    sentAt?: string | null;
    usedAt?: string | null;
    revokedAt?: string | null;
    deliveryAttempts?: number;
    lastDeliveryError?: string | null;
  };
  application: {
    status: string;
    firstName: string;
    lastName: string;
    professionalTitle: string;
    organization: string;
    qualifications: string;
    experience: number;
    expertise: string[];
    biography: string;
    motivation?: string;
    portfolio?: string;
    portfolioLinks?: string[];
    cvFileName?: string;
    cvSize?: number;
    submittedAt: string;
    reviewedAt?: string;
    reviewer?: string;
    rejectionReason?: string;
    delivery?: string;
  };
};
type ManagedAccount = {
  subject: string;
  email: string;
  fullName: string;
  username: string | null;
  roles: UserRole[];
  roleVersion?: number;
  suspended: boolean;
  suspendedReason: string | null;
  emailVerified: boolean;
};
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
  const [adminTab, setAdminTab] = useState<'applications' | 'accounts'>('applications');
  const [status, setStatus] = useState('pending'), [invitationStatus, setInvitationStatus] = useState(''), [search, setSearch] = useState(''), [query, setQuery] = useState(''), [page, setPage] = useState(0);
  const [items, setItems] = useState<Application[]>([]), [total, setTotal] = useState(0), [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftReasons, setDraftReasons] = useState<Record<string, string>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [accounts, setAccounts] = useState<ManagedAccount[]>([]);
  const [accountSearch, setAccountSearch] = useState('');
  const [accountBusyId, setAccountBusyId] = useState<string | null>(null);
  const [accountNotice, setAccountNotice] = useState('');
  const [accountError, setAccountError] = useState('');
  const [listError, setListError] = useState(''), [actionError, setActionError] = useState(''), [notices, setNotices] = useState<Record<string, ApplicantNotice>>({}), [listLoading, setListLoading] = useState(false), [version, setVersion] = useState(0);
  const [decidingIds, setDecidingIds] = useState<Set<string>>(() => new Set());
  const [resendingIds, setResendingIds] = useState<Set<string>>(() => new Set());
  const [downloadingIds, setDownloadingIds] = useState<Set<string>>(() => new Set());
  const [reviewingIds, setReviewingIds] = useState<Set<string>>(() => new Set());
  const [revokingIds, setRevokingIds] = useState<Set<string>>(() => new Set());
  const [uncertainDecisions, setUncertainDecisions] = useState<Record<string, UncertainDecision>>({});
  const subjectEpochRef = useRef(0);
  const listRequestIdRef = useRef(0);
  const decidingRef = useRef<Set<string>>(new Set());
  const resendingRef = useRef<Set<string>>(new Set());
  const downloadingRef = useRef<Set<string>>(new Set());
  const reviewMutationRef = useRef<Set<string>>(new Set());
  const revokeMutationRef = useRef<Set<string>>(new Set());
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
    const reviewing = reviewMutationRef.current;
    const revoking = revokeMutationRef.current;
    return () => {
      subjectEpochRef.current += 1;
      listRequestIdRef.current += 1;
      controllers.forEach(c => c.abort());
      controllers.clear();
      deciding.clear();
      resending.clear();
      downloading.clear();
      reviewing.clear();
      revoking.clear();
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
    reviewMutationRef.current.clear();
    revokeMutationRef.current.clear();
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
    setReviewingIds(new Set());
    setRevokingIds(new Set());
    setUncertainDecisions({});
  }, [user.subject]);

  useEffect(() => {
    if (!user.subject) return;
    const epoch = subjectEpochRef.current;
    const requestId = ++listRequestIdRef.current;
    const controller = new AbortController();
    setListLoading(true);
    setListError('');
    void api(`admin/mentors?status=${status}&invitationStatus=${encodeURIComponent(invitationStatus)}&search=${encodeURIComponent(query)}&page=${page}`, undefined, controller.signal)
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
  }, [user.subject, status, invitationStatus, query, page, version]);

  useEffect(() => {
    if (!user.subject || adminTab !== 'accounts') return;
    let cancelled = false;
    setAccountError('');
    void api(`admin/accounts?search=${encodeURIComponent(accountSearch)}&page=0`)
      .then(data => {
        if (!cancelled) setAccounts(Array.isArray(data.accounts) ? (data.accounts as ManagedAccount[]) : []);
      })
      .catch(e => {
        if (!cancelled) setAccountError(messageOf(e));
      });
    return () => {
      cancelled = true;
    };
  }, [user.subject, adminTab, accountSearch, version]);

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

  async function markUnderReview() {
    const target = selected;
    if (!target) return;
    const targetId = target._id;
    if (reviewMutationRef.current.has(targetId) || isSelectedMutating) return;
    const note = (draftNotes[targetId] ?? target.reviewNotes ?? '').trim();
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), ADMIN_DECISION_TIMEOUT_MS);
    reviewMutationRef.current.add(targetId);
    activeControllersRef.current.add(controller);
    setReviewingIds(prev => withSetItem(prev, targetId, true));
    setActionError('');
    try {
      await api(`admin/mentors/${encodeURIComponent(targetId)}/start-review`, { note }, controller.signal);
      setApplicantNotice(targetId, `Marked ${applicantLabel(target)} as under review.`, false);
      setVersion(v => v + 1);
    } catch (e) {
      if (!controller.signal.aborted) {
        setActionError(`Could not update review status for ${applicantLabel(target)}: ${messageOf(e)}`);
      }
    } finally {
      window.clearTimeout(timeoutId);
      activeControllersRef.current.delete(controller);
      reviewMutationRef.current.delete(targetId);
      setReviewingIds(prev => withSetItem(prev, targetId, false));
    }
  }

  async function revokeInvitation() {
    const target = selected;
    if (!target) return;
    const targetId = target._id;
    if (revokeMutationRef.current.has(targetId) || isSelectedMutating) return;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), ADMIN_DECISION_TIMEOUT_MS);
    revokeMutationRef.current.add(targetId);
    activeControllersRef.current.add(controller);
    setRevokingIds(prev => withSetItem(prev, targetId, true));
    setActionError('');
    try {
      await api(`admin/mentors/${encodeURIComponent(targetId)}/revoke-invitation`, {}, controller.signal);
      setApplicantNotice(targetId, `Revoked active invitation for ${applicantLabel(target)}.`, false);
      setVersion(v => v + 1);
    } catch (e) {
      if (!controller.signal.aborted) {
        setActionError(`Could not revoke invitation for ${applicantLabel(target)}: ${messageOf(e)}`);
      }
    } finally {
      window.clearTimeout(timeoutId);
      activeControllersRef.current.delete(controller);
      revokeMutationRef.current.delete(targetId);
      setRevokingIds(prev => withSetItem(prev, targetId, false));
    }
  }

  async function toggleAccountSuspension(acc: ManagedAccount) {
    setAccountBusyId(acc.subject);
    setAccountError('');
    setAccountNotice('');
    try {
      await api(`admin/accounts/${encodeURIComponent(acc.subject)}/suspend`, {
        suspended: !acc.suspended,
        ...(acc.suspended ? {} : { reason: 'Suspended by administrator' }),
      });
      setAccountNotice(`${acc.suspended ? 'Unsuspended' : 'Suspended'} ${acc.email}.`);
      setVersion(v => v + 1);
    } catch (e) {
      setAccountError(messageOf(e));
    } finally {
      setAccountBusyId(null);
    }
  }

  async function toggleAccountRole(acc: ManagedAccount, role: UserRole) {
    const action = acc.roles.includes(role) ? 'revoke' : 'grant';
    setAccountBusyId(acc.subject);
    setAccountError('');
    setAccountNotice('');
    try {
      await api(`admin/accounts/${encodeURIComponent(acc.subject)}/roles`, {
        role,
        action,
        ...(acc.roleVersion !== undefined ? { expectedRoleVersion: acc.roleVersion } : {}),
      });
      setAccountNotice(`Updated roles for ${acc.email}.`);
      setVersion(v => v + 1);
    } catch (e) {
      setAccountError(messageOf(e));
      if (e instanceof ApiError && e.status === 409) {
        setVersion(v => v + 1);
      }
    } finally {
      setAccountBusyId(null);
    }
  }

  const isSelectedDeciding = selected ? decidingIds.has(selected._id) : false;
  const isSelectedResending = selected ? resendingIds.has(selected._id) : false;
  const isSelectedDownloading = selected ? downloadingIds.has(selected._id) : false;
  const isSelectedUncertain = selected ? selected._id in uncertainDecisions : false;
  const isSelectedReviewing = selected ? reviewingIds.has(selected._id) : false;
  const isSelectedRevoking = selected ? revokingIds.has(selected._id) : false;
  const isSelectedMutating = isSelectedDeciding || isSelectedResending || isSelectedReviewing || isSelectedRevoking;

  return <Workspace title="Mentor application review">
    <div className="mb-6 flex gap-2 border-b border-line pb-3">
      <button type="button" onClick={() => setAdminTab('applications')} className={`rounded-xl px-4 py-2 text-sm font-semibold ${adminTab === 'applications' ? 'bg-brand text-white' : 'border border-line bg-white text-ink'}`}>Mentor Applications</button>
      <button type="button" onClick={() => setAdminTab('accounts')} className={`rounded-xl px-4 py-2 text-sm font-semibold ${adminTab === 'accounts' ? 'bg-brand text-white' : 'border border-line bg-white text-ink'}`}>Account Lifecycle</button>
    </div>

    {adminTab === 'accounts' ? (
      <section aria-label="Account lifecycle" className="space-y-4">
        <div className="flex flex-wrap gap-3">
          <label className="flex-1 text-sm font-medium">Search accounts<input className={input} value={accountSearch} onChange={e => setAccountSearch(e.target.value)} placeholder="Search by name, email, or username" /></label>
        </div>
        {accountError && <p role="alert" className="text-sm text-red-700">{accountError}</p>}
        {accountNotice && <p role="status" className="text-sm text-emerald-700">{accountNotice}</p>}
        <div className="space-y-3">
          {accounts.map(acc => (
            <div key={acc.subject} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-white p-4">
              <div>
                <p className="font-semibold text-ink">{acc.fullName} {acc.username ? <span className="font-mono text-xs text-muted">@{acc.username}</span> : null}</p>
                <p className="text-sm text-muted">{acc.email}</p>
                <p className="mt-1 text-xs">Roles: <span className="font-mono">{acc.roles.join(', ') || 'none'}</span> • Status: <span className={acc.suspended ? 'text-red-700 font-semibold' : 'text-emerald-700 font-semibold'}>{acc.suspended ? 'suspended' : 'active'}</span></p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={accountBusyId === acc.subject} onClick={() => void toggleAccountSuspension(acc)} className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink hover:bg-canvas disabled:opacity-50">{acc.suspended ? 'Unsuspend' : 'Suspend'}</button>
                <button type="button" disabled={accountBusyId === acc.subject} onClick={() => void toggleAccountRole(acc, 'student')} className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink hover:bg-canvas disabled:opacity-50">{acc.roles.includes('student') ? 'Remove student' : 'Add student'}</button>
                <button type="button" disabled={accountBusyId === acc.subject} onClick={() => void toggleAccountRole(acc, 'admin')} className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold text-ink hover:bg-canvas disabled:opacity-50">{acc.roles.includes('admin') ? 'Remove admin' : 'Add admin'}</button>
                {acc.roles.includes('mentor') && (
                  <button type="button" disabled={accountBusyId === acc.subject} onClick={() => void toggleAccountRole(acc, 'mentor')} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">Revoke mentor</button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    ) : (
    <>
    <form className="mb-6 flex flex-wrap gap-3" onSubmit={e => { e.preventDefault(); clearTransientNotices(); setPage(0); setQuery(search); setSelectedId(null); setVersion(v => v + 1); }}>
      <label className="flex-1">Search applicants<input className={input} value={search} onChange={e => setSearch(e.target.value)} maxLength={120} /></label>
      <label>Status<select className={input} value={status} onChange={e => { setListError(''); clearTransientNotices(); setStatus(e.target.value); setPage(0); setSelectedId(null); }}><option value="">All</option>{['pending', 'under_review', 'approved', 'rejected'].map(s => <option key={s}>{s}</option>)}</select></label>
      <label>Invitation<select className={input} value={invitationStatus} onChange={e => { setListError(''); clearTransientNotices(); setInvitationStatus(e.target.value); setPage(0); setSelectedId(null); }}><option value="">All</option>{['not_created', 'pending_delivery', 'sent', 'delivery_failed', 'used', 'expired', 'revoked'].map(s => <option key={s}>{s}</option>)}</select></label>
      <button className={button}>Search</button>
    </form>
    {listError && <p role="alert" className="mb-4 text-red-700">{listError}</p>}
    {actionError && <p role="alert" className="mb-4 text-red-700">{actionError}</p>}
    {Object.entries(uncertainDecisions).map(([id, entry]) => <div key={id} role="alert" className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-amber-900"><span>{entry.message}</span><button type="button" disabled={entry.refreshing} className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 disabled:opacity-50" onClick={() => void refreshUncertainApplicant(id)}>{entry.refreshing ? 'Refreshing status…' : 'Refresh application status'}</button></div>)}
    {Object.entries(notices).map(([id, item]) => <p key={id} role="status" className="mb-2">{item.text}</p>)}
    {listLoading && <p role="status">Loading…</p>}
    <div className="grid gap-5 md:grid-cols-2"><section aria-label="Applications" className="space-y-3"><p className="text-sm text-muted">{total} applications</p>
      {!listLoading && !items.length && <p>No matching applications.</p>}
      {items.map(item => <button key={item._id} className="block w-full rounded-xl border border-line bg-white p-4 text-left hover:border-brand" onClick={() => setSelectedId(item._id)}><strong>{item.fullName}</strong><span className="block break-all text-sm">{item.email}</span><span className="text-sm text-brand">{item.application.status}{item.invitation?.status && item.invitation.status !== 'not_created' ? ` • inv: ${item.invitation.status}` : ''}</span></button>)}
      <div className="flex gap-3"><button disabled={!page || listLoading} onClick={() => { setListError(''); clearTransientNotices(); setPage(page - 1); }}>Previous</button><span>Page {page + 1}</span><button disabled={(page + 1) * 25 >= total || listLoading} onClick={() => { setListError(''); clearTransientNotices(); setPage(page + 1); }}>Next</button></div>
    </section>{selected && <section aria-label="Applicant details" className="space-y-4 rounded-xl border border-line bg-white p-5"><h2 className="text-xl font-semibold">{selected.fullName}</h2>
      {selected.applicationRef && <p className="font-mono text-xs text-muted">Reference: {selected.applicationRef}</p>}
      <dl className="space-y-3 break-words">{Object.entries(selected.application).filter(([k]) => ['professionalTitle', 'organization', 'qualifications', 'experience', 'expertise', 'biography', 'motivation', 'portfolio', 'portfolioLinks', 'cvFileName', 'status', 'submittedAt', 'reviewedAt', 'reviewer', 'rejectionReason', 'delivery'].includes(k)).map(([k,v]) => <div key={k}><dt className="text-xs font-semibold text-muted">{k.replace(/([A-Z])/g, ' $1')}</dt><dd className="whitespace-pre-wrap">{Array.isArray(v) ? v.join(', ') : String(v)}</dd></div>)}</dl>
      {selected.invitation && (
        <div className="rounded-xl border border-line bg-canvas/50 p-3 text-xs space-y-1">
          <p className="font-semibold text-ink">Invitation status: <span className="font-mono">{selected.invitation.status}</span></p>
          {selected.invitation.expiresAt && <p className="text-muted">Expires: {new Date(selected.invitation.expiresAt).toLocaleString()}</p>}
          {selected.invitation.lastDeliveryError && <p className="text-red-700">Last delivery error: {selected.invitation.lastDeliveryError}</p>}
        </div>
      )}
      <button className="text-brand disabled:opacity-50" disabled={isSelectedDownloading} onClick={() => void download()}>{isSelectedDownloading ? 'Downloading CV…' : 'Download CV securely'}</button>
      {(selected.application.status === 'pending' || selected.application.status === 'under_review') && <div className="space-y-3">
        <label className="block text-sm">Internal review / interview notes<textarea className={input} value={draftNotes[selected._id] ?? selected.reviewNotes ?? ''} onChange={e => { const value = e.target.value; setDraftNotes(prev => ({ ...prev, [selected._id]: value })); }} maxLength={2000} /></label>
        <button type="button" className="rounded-xl border border-line px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas disabled:opacity-50" disabled={isSelectedMutating} onClick={() => void markUnderReview()}>{selected.application.status === 'under_review' ? 'Save review note' : 'Mark under review'}</button>
        <label className="block">Rejection reason<textarea className={input} value={currentReason} onChange={e => { const value = e.target.value; setDraftReasons(prev => ({ ...prev, [selected._id]: value })); }} maxLength={2000} /></label>
        <div className="flex gap-3"><button className={button} disabled={isSelectedMutating || isSelectedUncertain} onClick={() => void decision('approved')}>{isSelectedDeciding ? 'Saving decision…' : 'Approve application'}</button><button className="rounded-xl border border-red-300 p-3 text-red-700 disabled:opacity-50" disabled={isSelectedMutating || isSelectedUncertain || !currentReason.trim()} onClick={() => void decision('rejected')}>{isSelectedDeciding ? 'Saving decision…' : 'Reject application'}</button></div>
      </div>}
      {selected.application.status === 'approved' && selected.invitation?.status !== 'used' && (
        <div className="flex flex-wrap gap-3">
          <button className={button} disabled={isSelectedMutating} onClick={() => void resend()}>{isSelectedResending ? 'Resending verification email…' : 'Resend verification email'}</button>
          {selected.invitation && ['pending_delivery', 'sent', 'delivery_failed'].includes(selected.invitation.status) && (
            <button type="button" className="rounded-xl border border-red-300 px-4 py-3 text-sm font-semibold text-red-700 disabled:opacity-50" disabled={isSelectedMutating} onClick={() => void revokeInvitation()}>Revoke invitation</button>
          )}
        </div>
      )}
    </section>}</div>
    </>
    )}
  </Workspace>;
}
