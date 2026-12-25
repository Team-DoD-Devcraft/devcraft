// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Navigate, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthenticatedRoute } from '../../../components/layout/AuthenticatedRoute';
import { clearStoredUser, getStoredUser, saveStoredUser } from '../../../utils/auth';
import { getAccessToken, setAccessToken } from '../../../utils/accessToken';
import { authenticated, establish, logout, resolvePostAuthRedirect, restore } from '../../../utils/centralSession';
import { AuthCallback } from '../pages/AuthCallback';
import { Login } from '../pages/Login';
import { MentorAdmin, MentorHome, MentorVerify, RoleRoute } from '../pages/MentorOnboarding';
import { Signup } from '../pages/Signup';

function createJwt(subject: string, expOffsetSeconds = 3600): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).replace(/=/g, '');
  const payload = btoa(
    JSON.stringify({ sub: subject, exp: Math.floor(Date.now() / 1000) + expOffsetSeconds }),
  ).replace(/=/g, '');
  return `${header}.${payload}.sig`;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeApplicant(id: string, fullName: string, email: string, status = 'pending') {
  return {
    _id: id,
    fullName,
    email,
    application: {
      status,
      firstName: fullName.split(' ')[0],
      lastName: fullName.split(' ').slice(1).join(' ') || 'User',
      professionalTitle: 'Senior Engineer',
      organization: 'DevCraft',
      qualifications: 'BSc CS',
      experience: 6,
      expertise: ['TypeScript', 'React'],
      biography: 'Experienced mentor.',
      portfolio: 'https://example.com',
      submittedAt: '2026-12-20T00:00:00.000Z',
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  clearStoredUser();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Central Auth mentor onboarding & security regressions', () => {
  it('redirects mentors to /mentor on login and blocks unsafe Mentor Hub redirects', async () => {
    const mentorToken = createJwt('mentor-1');
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/auth/oauth/providers') {
        return Promise.resolve(Response.json({ google: false, github: false }));
      }
      if (url === '/api/auth/login') {
        return Promise.resolve(
          Response.json({
            accessToken: mentorToken,
            user: {
              subject: 'mentor-1',
              fullName: 'Ada Lovelace',
              email: 'ada@example.com',
              role: 'mentor',
            },
          }),
        );
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/login?redirect=%2Fmentorship%2Fsessions']}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/mentor" element={<div>Mentor Account Page</div>} />
          <Route path="/mentorship/*" element={<div>Unsafe Mentor Hub</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'CorrectHorse123!' } });
    fireEvent.click(screen.getByRole('button', { name: /log in/i }));

    await screen.findByText('Mentor Account Page');
    expect(screen.queryByText('Unsafe Mentor Hub')).toBeNull();
  });

  it('prevents AuthCallback from handing mentors into /mentorship', async () => {
    const mentorToken = createJwt('mentor-2');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          accessToken: mentorToken,
          user: {
            subject: 'mentor-2',
            fullName: 'Grace Hopper',
            email: 'grace@example.com',
            role: 'mentor',
          },
        }),
      ),
    );

    render(
      <MemoryRouter initialEntries={['/auth/callback?redirect=%2Fmentorship']}>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/mentor" element={<div>Protected Mentor Account</div>} />
          <Route path="/mentorship" element={<div>Unsafe Mentor Hub</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByText('Protected Mentor Account');
    expect(screen.queryByText('Unsafe Mentor Hub')).toBeNull();
  });

  it('shows approved and verified status on MentorHome without any Mentor Hub link', () => {
    const token = createJwt('mentor-3');
    setAccessToken(token);
    saveStoredUser({
      subject: 'mentor-3',
      fullName: 'Linus Torvalds',
      firstName: 'Linus',
      email: 'linus@example.com',
      role: 'mentor',
      username: 'linus',
      initials: 'LT',
    });

    render(
      <MemoryRouter initialEntries={['/mentor']}>
        <Routes>
          <Route path="/mentor" element={<MentorHome />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText(/Welcome, Linus/i)).toBeTruthy();
    expect(screen.getByText(/Approved & Verified/i)).toBeTruthy();
    expect(screen.getByText(/approved and email-verified/i)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /mentorship/i })).toBeNull();
    expect(document.querySelector('a[href*="/mentorship"]')).toBeNull();
  });

  it('isolates state and discards stale async responses when the authenticated subject changes', async () => {
    const adminAToken = createJwt('admin-a');
    const adminBToken = createJwt('admin-b');
    const adminADeferred = deferred<Response>();
    let currentLogin = 'admin-a';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
        if (url === '/api/auth/login') {
          if (currentLogin === 'admin-a') {
            return Promise.resolve(
              Response.json({
                accessToken: adminAToken,
                user: { subject: 'admin-a', fullName: 'Admin A', email: 'admina@example.com', role: 'admin' },
              }),
            );
          }
          return Promise.resolve(
            Response.json({
              accessToken: adminBToken,
              user: { subject: 'admin-b', fullName: 'Admin B', email: 'adminb@example.com', role: 'admin' },
            }),
          );
        }
        if (url.startsWith('/api/auth/admin/mentors')) {
          if (auth === `Bearer ${adminAToken}`) return adminADeferred.promise;
          if (auth === `Bearer ${adminBToken}`) {
            return Promise.resolve(
              Response.json({
                applications: [makeApplicant('app-b', 'Admin B Applicant', 'b@example.com')],
                total: 1,
              }),
            );
          }
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    await establish('login', { email: 'admina@example.com', password: 'password1234' });

    render(
      <MemoryRouter initialEntries={['/admin/central-auth/mentors']}>
        <Routes>
          <Route element={<AuthenticatedRoute />}>
            <Route element={<RoleRoute role="admin" />}>
              <Route path="/admin/central-auth/mentors" element={<MentorAdmin />} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    // Switch subject to admin-b while admin-a's request is still pending
    currentLogin = 'admin-b';
    await act(async () => {
      await establish('login', { email: 'adminb@example.com', password: 'password1234' });
    });

    await screen.findByText('Admin B Applicant');

    // Now resolve admin-a's stale request — it must NOT overwrite admin-b's view
    await act(async () => {
      adminADeferred.resolve(
        Response.json({
          applications: [makeApplicant('app-a', 'Stale Admin A Applicant', 'stale@example.com')],
          total: 1,
        }),
      );
    });

    expect(screen.getByText('Admin B Applicant')).toBeTruthy();
    expect(screen.queryByText('Stale Admin A Applicant')).toBeNull();
  });

  it('keeps decisions bound to the original applicant and preserves another applicant selection and draft', async () => {
    const adminToken = createJwt('admin-1');
    setAccessToken(adminToken);
    saveStoredUser({
      subject: 'admin-1',
      fullName: 'Admin One',
      firstName: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      username: 'admin',
      initials: 'AO',
    });

    const appA = makeApplicant('app-a', 'Alice Applicant', 'alice@example.com');
    const appB = makeApplicant('app-b', 'Bob Applicant', 'bob@example.com');
    const approveADeferred = deferred<Response>();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.startsWith('/api/auth/admin/mentors?')) {
          return Promise.resolve(Response.json({ applications: [appA, appB], total: 2 }));
        }
        if (url === '/api/auth/admin/mentors/app-a/decision') {
          return approveADeferred.promise;
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );

    await screen.findByText('Alice Applicant');
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));

    // While Alice's approval is in flight, select Bob and type a rejection draft
    fireEvent.click(screen.getByRole('button', { name: /Bob Applicant/i }));
    const reasonBox = screen.getByLabelText(/Rejection reason/i) as HTMLTextAreaElement;
    fireEvent.change(reasonBox, { target: { value: 'Incomplete portfolio' } });

    await act(async () => {
      approveADeferred.resolve(Response.json({ status: 'approved', delivery: 'sent' }));
    });

    const notice = await screen.findByRole('status');
    expect(notice.textContent).toContain('Alice Applicant (alice@example.com)');
    // Bob remains selected with his rejection draft intact
    expect(screen.getByRole('heading', { name: 'Bob Applicant' })).toBeTruthy();
    expect((screen.getByLabelText(/Rejection reason/i) as HTMLTextAreaElement).value).toBe(
      'Incomplete portfolio',
    );
  });

  it('distinguishes approval from email delivery failure with applicant-specific recovery instructions', async () => {
    const adminToken = createJwt('admin-1');
    setAccessToken(adminToken);
    saveStoredUser({
      subject: 'admin-1',
      fullName: 'Admin One',
      firstName: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      username: 'admin',
      initials: 'AO',
    });

    const appA = makeApplicant('app-a', 'Alice Applicant', 'alice@example.com');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.startsWith('/api/auth/admin/mentors?')) {
          return Promise.resolve(Response.json({ applications: [appA], total: 1 }));
        }
        if (url === '/api/auth/admin/mentors/app-a/decision') {
          return Promise.resolve(Response.json({ status: 'approved', delivery: 'failed' }));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );

    await screen.findByText('Alice Applicant');
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));

    const notice = await screen.findByRole('status');
    expect(notice.textContent).toContain('Approved Alice Applicant (alice@example.com)');
    expect(notice.textContent).toContain('email delivery failed');
    expect(notice.textContent).toContain('Resend verification email');
  });

  it('clears outdated success notices when resend fails', async () => {
    const adminToken = createJwt('admin-1');
    setAccessToken(adminToken);
    saveStoredUser({
      subject: 'admin-1',
      fullName: 'Admin One',
      firstName: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      username: 'admin',
      initials: 'AO',
    });

    const appA = makeApplicant('app-a', 'Alice Applicant', 'alice@example.com', 'approved');
    let resendCount = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.startsWith('/api/auth/admin/mentors?')) {
          return Promise.resolve(Response.json({ applications: [appA], total: 1 }));
        }
        if (url === '/api/auth/admin/mentors/app-a/resend') {
          resendCount += 1;
          if (resendCount === 1) {
            return Promise.resolve(Response.json({ delivery: 'sent' }));
          }
          return Promise.resolve(Response.json({ error: 'SMTP down' }, { status: 503 }));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );

    await screen.findByText('Alice Applicant');
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Resend verification email/i }));
    await screen.findByText(/Verification email resent to Alice Applicant/i);

    fireEvent.click(screen.getByRole('button', { name: /Resend verification email/i }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Alice Applicant (alice@example.com)');
    expect(screen.queryByText(/Verification email resent to Alice Applicant/i)).toBeNull();
  });

  it('prevents duplicate requests in MentorAdmin and MentorVerify', async () => {
    const adminToken = createJwt('admin-1');
    setAccessToken(adminToken);
    saveStoredUser({
      subject: 'admin-1',
      fullName: 'Admin One',
      firstName: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      username: 'admin',
      initials: 'AO',
    });

    const appA = makeApplicant('app-a', 'Alice Applicant', 'alice@example.com');
    const approveDeferred = deferred<Response>();
    let approveCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.startsWith('/api/auth/admin/mentors?')) {
          return Promise.resolve(Response.json({ applications: [appA], total: 1 }));
        }
        if (url === '/api/auth/admin/mentors/app-a/decision') {
          approveCalls += 1;
          return approveDeferred.promise;
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    const adminView = render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );

    await screen.findByText('Alice Applicant');
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    const approveBtn = screen.getByRole('button', { name: /Approve application/i });
    fireEvent.click(approveBtn);
    fireEvent.click(approveBtn);
    expect(approveCalls).toBe(1);

    await act(async () => {
      approveDeferred.resolve(Response.json({ status: 'approved', delivery: 'sent' }));
    });
    adminView.unmount();

    // MentorVerify duplicate submission guard
    const verifyDeferred = deferred<Response>();
    let verifyCalls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/mentor/verify') {
          verifyCalls += 1;
          return verifyDeferred.promise;
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter>
        <MentorVerify />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'mentor@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/Verification code/i), {
      target: { value: '123456' },
    });
    const form = screen.getByRole('button', { name: /Verify email/i }).closest('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(verifyCalls).toBe(1);

    await act(async () => {
      verifyDeferred.resolve(Response.json({ status: 'active' }));
    });
    await screen.findByText(/Email verified/i);
  });

  it('downloads applicant-specific sanitized CV filenames with bearer authorization', async () => {
    const adminToken = createJwt('admin-1');
    setAccessToken(adminToken);
    saveStoredUser({
      subject: 'admin-1',
      fullName: 'Admin One',
      firstName: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      username: 'admin',
      initials: 'AO',
    });

    const appA = makeApplicant('507f1f77bcf86cd799439011', 'Alice O\'Connor / Dev', 'alice@example.com');
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.startsWith('/api/auth/admin/mentors?')) {
        return Promise.resolve(Response.json({ applications: [appA], total: 1 }));
      }
      if (url === '/api/auth/admin/mentors/507f1f77bcf86cd799439011/cv') {
        return Promise.resolve(new Response(new Blob(['%PDF-1.4'], { type: 'application/pdf' }), { status: 200 }));
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal('fetch', fetchMock);
    const createObjectURLSpy = vi.fn(() => 'blob:mock-cv');
    const revokeObjectURLSpy = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL: createObjectURLSpy, revokeObjectURL: revokeObjectURLSpy });

    const clickedDownloads: string[] = [];
    const origClick = HTMLAnchorElement.prototype.click;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clickedDownloads.push(this.download);
      return origClick.call(this);
    });

    render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );

    await screen.findByText("Alice O'Connor / Dev");
    fireEvent.click(screen.getByRole('button', { name: /Alice O'Connor/i }));
    fireEvent.click(screen.getByRole('button', { name: /Download CV securely/i }));

    await waitFor(() => expect(clickedDownloads.length).toBe(1));
    expect(clickedDownloads[0]).toBe('alice-o-connor-dev-99439011-cv.pdf');
    expect(clickedDownloads[0]).not.toBe('mentor-cv.pdf');
    const cvCall = fetchMock.mock.calls.find(([u]) => String(u).includes('/cv'));
    expect(cvCall?.[1]?.headers?.Authorization).toBe(`Bearer ${adminToken}`);
  });

  it('always redirects mentors to /mentor while preserving student and admin redirects', async () => {
    expect(resolvePostAuthRedirect('/arena', 'mentor')).toBe('/mentor');
    expect(resolvePostAuthRedirect('/mentorship/sessions', 'mentor')).toBe('/mentor');
    expect(resolvePostAuthRedirect('/arena', 'student')).toBe('/arena');
    expect(resolvePostAuthRedirect('/dashboard', 'student')).toBe('/dashboard');
    expect(resolvePostAuthRedirect('/dashboard', 'admin')).toBe('/admin/central-auth/mentors');
    expect(resolvePostAuthRedirect('/admin/central-auth/mentors', 'admin')).toBe('/admin/central-auth/mentors');

    const mentorToken = createJwt('mentor-redirect');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/oauth/providers') {
          return Promise.resolve(Response.json({ google: false, github: false }));
        }
        if (url === '/api/auth/login') {
          return Promise.resolve(
            Response.json({
              accessToken: mentorToken,
              user: {
                subject: 'mentor-redirect',
                fullName: 'Mentor Redirect',
                email: 'mentor-r@example.com',
                role: 'mentor',
              },
            }),
          );
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter initialEntries={['/login?redirect=%2Farena']}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/mentor" element={<div>Mentor Home Route</div>} />
          <Route path="/arena" element={<div>Arena Route</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'mentor-r@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'CorrectHorse123!' } });
    fireEvent.click(screen.getByRole('button', { name: /log in/i }));

    await screen.findByText('Mentor Home Route');
    expect(screen.queryByText('Arena Route')).toBeNull();
  });

  it('rejects superseded login responses and prevents stale refresh failures from clearing a newer session', async () => {
    const refreshDeferred = deferred<Response>();
    const studentToken = createJwt('student-1');
    const adminToken = createJwt('admin-2');
    const firstLoginDeferred = deferred<Response>();
    const firstLoginStarted = deferred<void>();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === '/api/auth/refresh') return refreshDeferred.promise;
        if (url === '/api/auth/login') {
          const body = JSON.parse(String(init?.body || '{}'));
          if (body.email === 'first@example.com') {
            firstLoginStarted.resolve();
            return firstLoginDeferred.promise;
          }
          return Promise.resolve(
            Response.json({
              accessToken: adminToken,
              user: { subject: 'admin-2', fullName: 'Second Admin', email: 'second@example.com', role: 'admin' },
            }),
          );
        }
        if (url === '/api/auth/logout') return Promise.resolve(Response.json({ ok: true }));
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    // Start background refresh, then start explicit login (refresh must not supersede login)
    const refreshPromise = restore();
    await Promise.resolve();
    const loginPromise = establish('login', { email: 'second@example.com', password: 'password1234' });

    refreshDeferred.reject(new Error('Refresh 401'));
    await refreshPromise;
    await loginPromise;

    expect(authenticated()).toBe(true);
    expect(getStoredUser().subject).toBe('admin-2');

    // Start login A, wait deterministically until its fetch is in-flight, then supersede with login B
    const supersededLogin = establish('login', { email: 'first@example.com', password: 'password1234' });
    await firstLoginStarted.promise;
    const newerLogin = establish('login', { email: 'second@example.com', password: 'password1234' });

    firstLoginDeferred.resolve(
      Response.json({
        accessToken: studentToken,
        user: { subject: 'student-1', fullName: 'First Student', email: 'first@example.com', role: 'student' },
      }),
    );

    await expect(supersededLogin).rejects.toThrow(/superseded/i);
    await newerLogin;
    expect(getStoredUser().subject).toBe('admin-2');

    await logout();
  });

  it('cancels in-flight CV downloads on subject change and verifies resend delivery contract', async () => {
    const adminAToken = createJwt('admin-a');
    const adminBToken = createJwt('admin-b');
    const cvDeferred = deferred<Response>();
    const appA = makeApplicant('app-a', 'Alice Applicant', 'alice@example.com', 'approved');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.startsWith('/api/auth/admin/mentors?')) {
          return Promise.resolve(Response.json({ applications: [appA], total: 1 }));
        }
        if (url === '/api/auth/admin/mentors/app-a/cv') {
          return cvDeferred.promise;
        }
        if (url === '/api/auth/admin/mentors/app-a/resend') {
          return Promise.resolve(Response.json({ delivery: 'failed' }));
        }
        if (url === '/api/auth/login') {
          expect((init?.body as string) || '').toContain('adminb');
          return Promise.resolve(
            Response.json({
              accessToken: adminBToken,
              user: { subject: 'admin-b', fullName: 'Admin B', email: 'adminb@example.com', role: 'admin' },
            }),
          );
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    const clickedDownloads: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clickedDownloads.push(this.download);
    });

    setAccessToken(adminAToken);
    saveStoredUser({
      subject: 'admin-a',
      fullName: 'Admin A',
      firstName: 'Admin',
      email: 'admina@example.com',
      role: 'admin',
      username: 'admina',
      initials: 'AA',
    });

    render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );

    await screen.findByText('Alice Applicant');
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));

    // Verify resend checks delivery === 'sent'
    fireEvent.click(screen.getByRole('button', { name: /Resend verification email/i }));
    const resendAlert = await screen.findByRole('alert');
    expect(resendAlert.textContent).toContain('email delivery failed');

    // Start CV download, then switch authenticated subject before it resolves
    fireEvent.click(screen.getByRole('button', { name: /Download CV securely/i }));
    act(() => {
      setAccessToken(adminBToken);
      saveStoredUser({
        subject: 'admin-b',
        fullName: 'Admin B',
        firstName: 'Admin',
        email: 'adminb@example.com',
        role: 'admin',
        username: 'adminb',
        initials: 'AB',
      });
    });

    await act(async () => {
      cvDeferred.resolve(new Response(new Blob(['%PDF-1.4'], { type: 'application/pdf' }), { status: 200 }));
    });

    expect(clickedDownloads).toHaveLength(0);
  });

  it('aborts stalled authentication requests on timeout and releases the serialization queue', async () => {
    vi.useFakeTimers();
    const studentToken = createJwt('student-timeout');
    let loginCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === '/api/auth/login') {
          loginCalls += 1;
          if (loginCalls === 1) {
            // Simulate a stalled request that rejects when its AbortSignal fires
            return new Promise((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => {
                const err = new Error('The operation was aborted.');
                err.name = 'AbortError';
                reject(err);
              });
            });
          }
          return Promise.resolve(
            Response.json({
              accessToken: studentToken,
              user: { subject: 'student-timeout', fullName: 'Student User', email: 'student@example.com', role: 'student' },
            }),
          );
        }
        if (url === '/api/auth/logout') return Promise.resolve(Response.json({ ok: true }));
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    const stalledLogin = establish('login', { email: 'stalled@example.com', password: 'password1234' });
    const stalledRejection = expect(stalledLogin).rejects.toThrow(/timed out/i);

    await vi.advanceTimersByTimeAsync(15000);
    await stalledRejection;

    // Queue is released; a subsequent login proceeds without retrying the first
    await establish('login', { email: 'student@example.com', password: 'password1234' });
    expect(loginCalls).toBe(2);
    expect(authenticated()).toBe(true);
    expect(getStoredUser().subject).toBe('student-timeout');

    await logout();
  });

  it('keeps administrator list errors separate from applicant-action errors', async () => {
    const adminToken = createJwt('admin-1');
    setAccessToken(adminToken);
    saveStoredUser({
      subject: 'admin-1',
      fullName: 'Admin One',
      firstName: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      username: 'admin',
      initials: 'AO',
    });

    const appA = makeApplicant('app-a', 'Alice Applicant', 'alice@example.com', 'pending');
    let listCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.startsWith('/api/auth/admin/mentors?status=pending')) {
          listCalls += 1;
          if (listCalls === 2) {
            return Promise.resolve(Response.json({ error: 'Temporary list failure' }, { status: 503 }));
          }
          return Promise.resolve(Response.json({ applications: [appA], total: 1 }));
        }
        if (url.startsWith('/api/auth/admin/mentors?status=&')) {
          return Promise.resolve(Response.json({ applications: [], total: 0 }));
        }
        if (url === '/api/auth/admin/mentors/app-a/decision') {
          return Promise.resolve(Response.json({ error: 'Decision conflict' }, { status: 409 }));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );

    await screen.findByText('Alice Applicant');
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));

    await screen.findByText(/Could not update Alice Applicant/i);

    // Trigger list reload that fails -> both listError and actionError are visible
    fireEvent.change(screen.getByLabelText(/Search applicants/i), { target: { value: 'alice' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await screen.findByText(/Temporary list failure/i);
    expect(screen.getByText(/Could not update Alice Applicant/i)).toBeTruthy();

    // Trigger list reload that succeeds -> clears listError, preserves actionError
    fireEvent.change(screen.getByLabelText(/Search applicants/i), { target: { value: 'bob' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(screen.queryByText(/Temporary list failure/i)).toBeNull());
    expect(screen.getByText(/Could not update Alice Applicant/i)).toBeTruthy();
  });

  it('recovers scheduled renewal after failed logout, login, and register when an in-flight refresh was superseded', async () => {
    vi.useFakeTimers();
    const token = createJwt('student-renew');
    let refreshCalls = 0;
    let pendingRefresh: ReturnType<typeof deferred<Response>> | null = null;
    let logoutShouldFail = true;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === '/api/auth/login') {
          const body = JSON.parse(String(init?.body || '{}'));
          if (body.email === 'bad@example.com') {
            return Promise.resolve(Response.json({}, { status: 401 }));
          }
          return Promise.resolve(
            Response.json({
              accessToken: token,
              user: { subject: 'student-renew', fullName: 'Renew User', email: 'renew@example.com', role: 'student' },
            }),
          );
        }
        if (url === '/api/auth/register') {
          return Promise.resolve(Response.json({}, { status: 409 }));
        }
        if (url === '/api/auth/logout') {
          if (logoutShouldFail) return Promise.resolve(Response.json({}, { status: 503 }));
          return Promise.resolve(Response.json({ ok: true }));
        }
        if (url === '/api/auth/refresh') {
          refreshCalls += 1;
          if (pendingRefresh) {
            const d = pendingRefresh;
            pendingRefresh = null;
            return d.promise;
          }
          return Promise.resolve(
            Response.json({
              accessToken: token,
              user: { subject: 'student-renew', fullName: 'Renew User', email: 'renew@example.com', role: 'student' },
            }),
          );
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    await establish('login', { email: 'renew@example.com', password: 'password1234' });

    // 1. Failed logout while scheduled refresh is pending
    pendingRefresh = deferred<Response>();
    const refresh1 = pendingRefresh;
    await vi.advanceTimersByTimeAsync(240000);
    expect(refreshCalls).toBe(1);
    const failedLogout = logout();
    refresh1.resolve(
      Response.json({
        accessToken: token,
        user: { subject: 'student-renew', fullName: 'Renew User', email: 'renew@example.com', role: 'student' },
      }),
    );
    await expect(failedLogout).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(240000);
    expect(refreshCalls).toBe(2);

    // 2. Failed login while scheduled refresh is pending
    pendingRefresh = deferred<Response>();
    const refresh2 = pendingRefresh;
    await vi.advanceTimersByTimeAsync(240000);
    expect(refreshCalls).toBe(3);
    const failedLogin = establish('login', { email: 'bad@example.com', password: 'wrong' });
    refresh2.resolve(
      Response.json({
        accessToken: token,
        user: { subject: 'student-renew', fullName: 'Renew User', email: 'renew@example.com', role: 'student' },
      }),
    );
    await expect(failedLogin).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(240000);
    expect(refreshCalls).toBe(4);

    // 3. Failed register while scheduled refresh is pending
    pendingRefresh = deferred<Response>();
    const refresh3 = pendingRefresh;
    await vi.advanceTimersByTimeAsync(240000);
    expect(refreshCalls).toBe(5);
    const failedRegister = establish('register', { email: 'dup@example.com', password: 'password1234', fullName: 'Dup' });
    refresh3.resolve(
      Response.json({
        accessToken: token,
        user: { subject: 'student-renew', fullName: 'Renew User', email: 'renew@example.com', role: 'student' },
      }),
    );
    await expect(failedRegister).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(240000);
    expect(refreshCalls).toBe(6);

    // Successful logout clears session and does NOT restore renewal timer
    logoutShouldFail = false;
    await logout();
    await vi.advanceTimersByTimeAsync(240000);
    expect(refreshCalls).toBe(6);
  });

  it('schedules renewal according to the retained nearly-expired token lifetime', async () => {
    vi.useFakeTimers();
    const nearlyExpiredToken = createJwt('student-expiring', 10);
    const freshToken = createJwt('student-expiring', 3600);
    let refreshCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/login') {
          return Promise.resolve(
            Response.json({
              accessToken: nearlyExpiredToken,
              user: { subject: 'student-expiring', fullName: 'Expiring User', email: 'expiring@example.com', role: 'student' },
            }),
          );
        }
        if (url === '/api/auth/logout') {
          return Promise.resolve(Response.json({}, { status: 503 }));
        }
        if (url === '/api/auth/refresh') {
          refreshCalls += 1;
          return Promise.resolve(
            Response.json({
              accessToken: freshToken,
              user: { subject: 'student-expiring', fullName: 'Expiring User', email: 'expiring@example.com', role: 'student' },
            }),
          );
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    await establish('login', { email: 'expiring@example.com', password: 'password1234' });
    await expect(logout()).rejects.toThrow();

    // Token expires in 10s; renewal must fire well before 10s (and not wait 4 minutes)
    await vi.advanceTimersByTimeAsync(500);
    expect(refreshCalls).toBe(0);

    await vi.advanceTimersByTimeAsync(1000);
    expect(refreshCalls).toBe(1);
  });

  it('preserves valid credentials on refresh timeout, schedules bounded retry, and clears on 401 or expiry', async () => {
    vi.useFakeTimers();
    const shortToken = createJwt('student-timeout-refresh', 30);
    const freshToken = createJwt('student-timeout-refresh', 3600);
    let refreshMode: 'timeout' | 'succeed' | '401' = 'timeout';
    let refreshCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === '/api/auth/login') {
          return Promise.resolve(
            Response.json({
              accessToken: shortToken,
              user: { subject: 'student-timeout-refresh', fullName: 'Timeout User', email: 'to@example.com', role: 'student' },
            }),
          );
        }
        if (url === '/api/auth/refresh') {
          refreshCalls += 1;
          if (refreshMode === 'timeout') {
            return new Promise((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => {
                const err = new Error('Aborted');
                err.name = 'AbortError';
                reject(err);
              });
            });
          }
          if (refreshMode === '401') {
            return Promise.resolve(Response.json({}, { status: 401 }));
          }
          return Promise.resolve(
            Response.json({
              accessToken: freshToken,
              user: { subject: 'student-timeout-refresh', fullName: 'Timeout User', email: 'to@example.com', role: 'student' },
            }),
          );
        }
        if (url === '/api/auth/logout') return Promise.resolve(Response.json({ ok: true }));
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    await establish('login', { email: 'to@example.com', password: 'password1234' });
    // Scheduled refresh fires at 1s; timeout occurs at +15s (16s elapsed, 14s remaining on 30s token)
    await vi.advanceTimersByTimeAsync(1000);
    expect(refreshCalls).toBe(1);
    await vi.advanceTimersByTimeAsync(15000);

    // Valid credentials preserved because token is still unexpired and subject matches
    expect(authenticated()).toBe(true);
    expect(getStoredUser().subject).toBe('student-timeout-refresh');

    // Avoids tight 1s retry loop; retries at >= 5s
    await vi.advanceTimersByTimeAsync(2000);
    expect(refreshCalls).toBe(1);

    refreshMode = 'succeed';
    await vi.advanceTimersByTimeAsync(3000);
    expect(refreshCalls).toBe(2);
    expect(authenticated()).toBe(true);
    expect(getAccessToken()).toBe(freshToken);

    // Definitive 401 clears credentials
    refreshMode = '401';
    await restore();
    expect(authenticated()).toBe(false);
    expect(getStoredUser().subject).toBeUndefined();
  });

  it('preserves timeout error when reading a 403 login response and keeps fallback for malformed JSON', async () => {
    vi.useFakeTimers();
    let mode: 'stall-403' | 'malformed-403' = 'stall-403';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/login') {
          if (mode === 'stall-403') {
            return Promise.resolve({
              status: 403,
              ok: false,
              json: () => new Promise(() => {}),
            } as unknown as Response);
          }
          return Promise.resolve({
            status: 403,
            ok: false,
            json: () => Promise.reject(new SyntaxError('Unexpected token')),
          } as unknown as Response);
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    const stalled = establish('login', { email: 'mentor@example.com', password: 'password1234' });
    const stalledAssert = expect(stalled).rejects.toThrow(/timed out/i);
    await vi.advanceTimersByTimeAsync(15000);
    await stalledAssert;

    mode = 'malformed-403';
    await expect(establish('login', { email: 'mentor@example.com', password: 'password1234' })).rejects.toThrow(
      /Access denied/i,
    );
  });

  it('clears the old session after successful logout even when another login is queued', async () => {
    const tokenA = createJwt('user-a');
    const tokenB = createJwt('user-b');
    const logoutDeferred = deferred<Response>();
    const logoutStarted = deferred<void>();
    let nextLoginFails = true;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === '/api/auth/login') {
          const body = JSON.parse(String(init?.body || '{}'));
          if (body.email === 'a@example.com') {
            return Promise.resolve(
              Response.json({
                accessToken: tokenA,
                user: { subject: 'user-a', fullName: 'User A', email: 'a@example.com', role: 'student' },
              }),
            );
          }
          if (nextLoginFails) {
            return Promise.resolve(Response.json({}, { status: 401 }));
          }
          return Promise.resolve(
            Response.json({
              accessToken: tokenB,
              user: { subject: 'user-b', fullName: 'User B', email: 'b@example.com', role: 'student' },
            }),
          );
        }
        if (url === '/api/auth/logout') {
          logoutStarted.resolve();
          return logoutDeferred.promise;
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    // Scenario 1: Queued login fails after logout succeeds -> user A must NOT remain authenticated
    await establish('login', { email: 'a@example.com', password: 'password1234' });
    expect(authenticated()).toBe(true);

    const logoutPromise = logout();
    await logoutStarted.promise;
    const failedQueuedLogin = establish('login', { email: 'b@example.com', password: 'wrong' });
    logoutDeferred.resolve(Response.json({ ok: true }));

    await logoutPromise;
    await expect(failedQueuedLogin).rejects.toThrow(/Invalid credentials/i);
    expect(authenticated()).toBe(false);
    expect(getAccessToken()).toBeNull();
    expect(getStoredUser().subject).toBeUndefined();

    // Scenario 2: Queued login succeeds after logout succeeds -> user B establishes session
    nextLoginFails = false;
    await establish('login', { email: 'a@example.com', password: 'password1234' });
    const logoutDeferred2 = deferred<Response>();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/logout') return logoutDeferred2.promise;
        if (url === '/api/auth/login') {
          return Promise.resolve(
            Response.json({
              accessToken: tokenB,
              user: { subject: 'user-b', fullName: 'User B', email: 'b@example.com', role: 'student' },
            }),
          );
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    const logoutPromise2 = logout();
    const succeededQueuedLogin = establish('login', { email: 'b@example.com', password: 'password1234' });
    logoutDeferred2.resolve(Response.json({ ok: true }));
    await logoutPromise2;
    await succeededQueuedLogin;
    expect(authenticated()).toBe(true);
    expect(getStoredUser().subject).toBe('user-b');
    expect(getAccessToken()).toBe(tokenB);
  });

  it('reloads the application list when Search is submitted again with the same query', async () => {
    const adminToken = createJwt('admin-1');
    setAccessToken(adminToken);
    saveStoredUser({
      subject: 'admin-1',
      fullName: 'Admin One',
      firstName: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      username: 'admin',
      initials: 'AO',
    });

    const appA = makeApplicant('app-a', 'Alice Applicant', 'alice@example.com');
    let listCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.startsWith('/api/auth/admin/mentors?')) {
          listCalls += 1;
          if (listCalls === 1) {
            return Promise.resolve(Response.json({ error: 'Temporary outage' }, { status: 503 }));
          }
          return Promise.resolve(Response.json({ applications: [appA], total: 1 }));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );

    await screen.findByText(/Temporary outage/i);
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    await screen.findByText('Alice Applicant');
    expect(listCalls).toBe(2);
    expect(screen.queryByText(/Temporary outage/i)).toBeNull();
  });

  it('bounds administrator decision requests, reconciles on timeout, and surfaces uncertain-outcome refresh', async () => {
    vi.useFakeTimers();
    const adminToken = createJwt('admin-1');
    setAccessToken(adminToken);
    saveStoredUser({
      subject: 'admin-1',
      fullName: 'Admin One',
      firstName: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      username: 'admin',
      initials: 'AO',
    });

    const appA = makeApplicant('app-a', 'Alice Applicant', 'alice@example.com', 'pending');
    let reconcileMode: 'applied' | 'fail' = 'applied';
    let decisionCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.startsWith('/api/auth/admin/mentors?status=pending')) {
          return Promise.resolve(Response.json({ applications: [appA], total: 1 }));
        }
        if (url.startsWith('/api/auth/admin/mentors?status=&search=')) {
          if (reconcileMode === 'applied') {
            return Promise.resolve(
              Response.json({
                applications: [{ ...appA, application: { ...appA.application, status: 'approved', delivery: 'sent' } }],
                total: 1,
              }),
            );
          }
          return Promise.resolve(Response.json({ error: 'Unavailable' }, { status: 503 }));
        }
        if (url === '/api/auth/admin/mentors/app-a/decision') {
          decisionCalls += 1;
          return new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              const err = new Error('Aborted');
              err.name = 'AbortError';
              reject(err);
            });
          });
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText('Alice Applicant')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));
    await vi.advanceTimersByTimeAsync(15000);

    // Reconciled as already approved on server without retrying mutation
    expect(decisionCalls).toBe(1);
    expect(screen.getByRole('status').textContent).toContain('Approved Alice Applicant (alice@example.com)');

    // Now test failed reconciliation -> uncertain-outcome UI + disabled decision buttons
    reconcileMode = 'fail';
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));
    await vi.advanceTimersByTimeAsync(15000);

    expect(decisionCalls).toBe(2);
    expect(screen.getByText(/could not be confirmed/i)).toBeTruthy();
    expect((screen.getByRole('button', { name: /Approve application/i }) as HTMLButtonElement).disabled).toBe(true);

    reconcileMode = 'applied';
    fireEvent.click(screen.getByRole('button', { name: /Refresh application status/i }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText(/could not be confirmed/i)).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Approved Alice Applicant (alice@example.com)');
  });

  it('keeps uncertain applicant A protected across unrelated search, pagination, B operations, and tracks multiple uncertain applicants independently', async () => {
    vi.useFakeTimers();
    const adminToken = createJwt('admin-1');
    setAccessToken(adminToken);
    saveStoredUser({
      subject: 'admin-1',
      fullName: 'Admin One',
      firstName: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      username: 'admin',
      initials: 'AO',
    });

    const appA = makeApplicant('app-a', 'Alice Applicant', 'alice@example.com', 'pending');
    const appB = makeApplicant('app-b', 'Bob Applicant', 'bob@example.com', 'pending');
    const appC = makeApplicant('app-c', 'Carol Applicant', 'carol@example.com', 'pending');
    let reconcileBobSuccess = false;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.startsWith('/api/auth/admin/mentors?status=pending')) {
          return Promise.resolve(Response.json({ applications: [appA, appB, appC], total: 30 }));
        }
        if (url.startsWith('/api/auth/admin/mentors?status=&search=bob')) {
          if (reconcileBobSuccess) {
            return Promise.resolve(
              Response.json({
                applications: [{ ...appB, application: { ...appB.application, status: 'approved', delivery: 'sent' } }],
                total: 1,
              }),
            );
          }
          return Promise.resolve(Response.json({ error: 'Unavailable' }, { status: 503 }));
        }
        if (url.startsWith('/api/auth/admin/mentors?status=&search=')) {
          return Promise.resolve(Response.json({ error: 'Unavailable' }, { status: 503 }));
        }
        if (url === '/api/auth/admin/mentors/app-a/decision' || url === '/api/auth/admin/mentors/app-b/decision') {
          return new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              const err = new Error('Aborted');
              err.name = 'AbortError';
              reject(err);
            });
          });
        }
        if (url === '/api/auth/admin/mentors/app-c/decision') {
          return Promise.resolve(Response.json({ status: 'approved', delivery: 'sent' }));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );
    await act(async () => {
      await Promise.resolve();
    });

    // Timeout Alice -> uncertain
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));
    await vi.advanceTimersByTimeAsync(15000);
    expect(screen.getByText(/Alice Applicant \(alice@example\.com\) timed out/i)).toBeTruthy();

    // Unrelated Search and Pagination do NOT clear Alice's uncertainty
    fireEvent.change(screen.getByLabelText(/Search applicants/i), { target: { value: 'carol' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await act(async () => {
      await Promise.resolve();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText(/Alice Applicant \(alice@example\.com\) timed out/i)).toBeTruthy();

    // Successful operation on Carol does NOT unlock Alice
    fireEvent.click(screen.getByRole('button', { name: /Carol Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText(/Alice Applicant \(alice@example\.com\) timed out/i)).toBeTruthy();

    // Timeout Bob -> both Alice and Bob are tracked independently
    fireEvent.click(screen.getByRole('button', { name: /Bob Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));
    await vi.advanceTimersByTimeAsync(15000);
    expect(screen.getByText(/Alice Applicant \(alice@example\.com\) timed out/i)).toBeTruthy();
    expect(screen.getByText(/Bob Applicant \(bob@example\.com\) timed out/i)).toBeTruthy();

    // Refreshing Bob resolves only Bob, leaving Alice uncertain and locked
    reconcileBobSuccess = true;
    const refreshButtons = screen.getAllByRole('button', { name: /Refresh application status/i });
    expect(refreshButtons).toHaveLength(2);
    fireEvent.click(refreshButtons[1]);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText(/Bob Applicant \(bob@example\.com\) timed out/i)).toBeNull();
    expect(screen.getByText(/Alice Applicant \(alice@example\.com\) timed out/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    expect((screen.getByRole('button', { name: /Approve application/i }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('preserves uncertainty when post-timeout snapshot is still pending and reconciles HTTP 409 without retrying mutation', async () => {
    vi.useFakeTimers();
    const adminToken = createJwt('admin-1');
    setAccessToken(adminToken);
    saveStoredUser({
      subject: 'admin-1',
      fullName: 'Admin One',
      firstName: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      username: 'admin',
      initials: 'AO',
    });

    const appA = makeApplicant('app-a', 'Alice Applicant', 'alice@example.com', 'pending');
    const appB = makeApplicant('app-b', 'Bob Applicant', 'bob@example.com', 'pending');
    let decisionACalls = 0;
    let decisionBCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.startsWith('/api/auth/admin/mentors?status=pending')) {
          return Promise.resolve(Response.json({ applications: [appA, appB], total: 2 }));
        }
        if (url.startsWith('/api/auth/admin/mentors?status=&search=alice')) {
          return Promise.resolve(Response.json({ applications: [appA], total: 1 }));
        }
        if (url.startsWith('/api/auth/admin/mentors?status=&search=bob')) {
          return Promise.resolve(
            Response.json({
              applications: [{ ...appB, application: { ...appB.application, status: 'rejected' } }],
              total: 1,
            }),
          );
        }
        if (url === '/api/auth/admin/mentors/app-a/decision') {
          decisionACalls += 1;
          return new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              const err = new Error('Aborted');
              err.name = 'AbortError';
              reject(err);
            });
          });
        }
        if (url === '/api/auth/admin/mentors/app-b/decision') {
          decisionBCalls += 1;
          return Promise.resolve(Response.json({ error: 'Application has already been reviewed or does not exist.' }, { status: 409 }));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );
    await act(async () => {
      await Promise.resolve();
    });

    // Timeout followed by 'pending' snapshot preserves uncertainty
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));
    await vi.advanceTimersByTimeAsync(15000);
    expect(decisionACalls).toBe(1);
    expect(screen.getByText(/backend still reports pending/i)).toBeTruthy();
    expect((screen.getByRole('button', { name: /Approve application/i }) as HTMLButtonElement).disabled).toBe(true);

    // HTTP 409 reconciles Bob's backend status without retrying the mutation
    fireEvent.click(screen.getByRole('button', { name: /Bob Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(decisionBCalls).toBe(1);
    expect(screen.getByText(/Could not update Bob Applicant \(bob@example\.com\): Application is already rejected\./i)).toBeTruthy();
  });

  it('preserves persistent email delivery recovery notices across CV download and failed resend, and resolves on successful resend', async () => {
    const adminToken = createJwt('admin-1');
    setAccessToken(adminToken);
    saveStoredUser({
      subject: 'admin-1',
      fullName: 'Admin One',
      firstName: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      username: 'admin',
      initials: 'AO',
    });

    const appA = makeApplicant('app-a', 'Alice Applicant', 'alice@example.com', 'pending');
    let currentStatus = 'pending';
    let resendShouldSucceed = false;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.startsWith('/api/auth/admin/mentors?')) {
          return Promise.resolve(
            Response.json({
              applications: [{ ...appA, application: { ...appA.application, status: currentStatus } }],
              total: 1,
            }),
          );
        }
        if (url === '/api/auth/admin/mentors/app-a/decision') {
          currentStatus = 'approved';
          return Promise.resolve(Response.json({ status: 'approved', delivery: 'failed' }));
        }
        if (url === '/api/auth/admin/mentors/app-a/cv') {
          return Promise.resolve(new Response(new Blob(['%PDF-1.4'], { type: 'application/pdf' }), { status: 200 }));
        }
        if (url === '/api/auth/admin/mentors/app-a/resend') {
          if (resendShouldSucceed) {
            return Promise.resolve(Response.json({ delivery: 'sent' }));
          }
          return Promise.resolve(Response.json({ delivery: 'failed' }, { status: 503 }));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn(() => 'blob:cv'), revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );

    await screen.findByText('Alice Applicant');
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));

    await screen.findByText(/Approved Alice Applicant \(alice@example\.com\), but verification email delivery failed/i);

    // Download CV -> recovery notice MUST remain
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Download CV securely/i }));
    await waitFor(() => expect((screen.getByRole('button', { name: /Download CV securely/i }) as HTMLButtonElement).disabled).toBe(false));
    expect(screen.getByText(/Approved Alice Applicant \(alice@example\.com\), but verification email delivery failed/i)).toBeTruthy();

    // Failed resend -> recovery notice MUST remain alongside the resend error
    fireEvent.click(screen.getByRole('button', { name: /Resend verification email/i }));
    await screen.findByText(/Could not resend verification email to Alice Applicant/i);
    expect(screen.getByText(/Approved Alice Applicant \(alice@example\.com\), but verification email delivery failed/i)).toBeTruthy();

    // Successful resend -> resolves recovery notice
    resendShouldSucceed = true;
    fireEvent.click(screen.getByRole('button', { name: /Resend verification email/i }));
    await screen.findByText(/Verification email resent to Alice Applicant/i);
    expect(screen.queryByText(/verification email delivery failed/i)).toBeNull();
  });

  it('preserves concurrent applicant recovery notices regardless of completion order and clears on admin switch', async () => {
    const adminAToken = createJwt('admin-a');
    const adminBToken = createJwt('admin-b');
    setAccessToken(adminAToken);
    saveStoredUser({
      subject: 'admin-a',
      fullName: 'Admin A',
      firstName: 'Admin',
      email: 'admina@example.com',
      role: 'admin',
      username: 'admina',
      initials: 'AA',
    });

    const appA = makeApplicant('app-a', 'Alice Applicant', 'alice@example.com');
    const appB = makeApplicant('app-b', 'Bob Applicant', 'bob@example.com');
    const approveA = deferred<Response>();
    const approveB = deferred<Response>();

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.startsWith('/api/auth/admin/mentors?')) {
          return Promise.resolve(Response.json({ applications: [appA, appB], total: 2 }));
        }
        if (url === '/api/auth/admin/mentors/app-a/decision') return approveA.promise;
        if (url === '/api/auth/admin/mentors/app-b/decision') return approveB.promise;
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );

    await screen.findByText('Alice Applicant');
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));

    fireEvent.click(screen.getByRole('button', { name: /Bob Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));

    // Alice completes first with failed delivery, then Bob completes with sent delivery
    await act(async () => {
      approveA.resolve(Response.json({ status: 'approved', delivery: 'failed' }));
    });
    await act(async () => {
      approveB.resolve(Response.json({ status: 'approved', delivery: 'sent' }));
    });

    expect(screen.getByText(/Approved Alice Applicant \(alice@example\.com\), but verification email delivery failed/i)).toBeTruthy();
    expect(screen.getByText(/Approved Bob Applicant \(bob@example\.com\)\. Verification email sent/i)).toBeTruthy();

    // Switching admin account clears all notices
    act(() => {
      setAccessToken(adminBToken);
      saveStoredUser({
        subject: 'admin-b',
        fullName: 'Admin B',
        firstName: 'Admin',
        email: 'adminb@example.com',
        role: 'admin',
        username: 'adminb',
        initials: 'AB',
      });
    });

    expect(screen.queryByText(/Approved Alice Applicant/i)).toBeNull();
    expect(screen.queryByText(/Approved Bob Applicant/i)).toBeNull();
  });

  it('preserves valid credentials on HTTP 429 refresh with Retry-After, succeeds on subsequent renewal, and does not extend expired credentials', async () => {
    vi.useFakeTimers();
    const token40s = createJwt('student-429', 40);
    const freshToken = createJwt('student-429', 3600);
    let refreshMode: '429-retry-after' | 'succeed' = '429-retry-after';
    let refreshCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/login') {
          return Promise.resolve(
            Response.json({
              accessToken: token40s,
              user: { subject: 'student-429', fullName: 'Rate User', email: 'rate@example.com', role: 'student' },
            }),
          );
        }
        if (url === '/api/auth/refresh') {
          refreshCalls += 1;
          if (refreshMode === '429-retry-after') {
            return Promise.resolve(
              new Response(JSON.stringify({ error: 'Too many requests' }), {
                status: 429,
                headers: { 'Retry-After': '15' },
              }),
            );
          }
          return Promise.resolve(
            Response.json({
              accessToken: freshToken,
              user: { subject: 'student-429', fullName: 'Rate User', email: 'rate@example.com', role: 'student' },
            }),
          );
        }
        if (url === '/api/auth/logout') return Promise.resolve(Response.json({ ok: true }));
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    await establish('login', { email: 'rate@example.com', password: 'password1234' });
    await restore();
    expect(refreshCalls).toBe(1);
    expect(authenticated()).toBe(true);
    expect(getAccessToken()).toBe(token40s);

    // Respects Retry-After (15s) and avoids aggressive retry loops
    await vi.advanceTimersByTimeAsync(10000);
    expect(refreshCalls).toBe(1);

    refreshMode = 'succeed';
    await vi.advanceTimersByTimeAsync(5000);
    expect(refreshCalls).toBe(2);
    expect(authenticated()).toBe(true);
    expect(getAccessToken()).toBe(freshToken);

    // Expired credentials are NOT preserved on HTTP 429
    refreshMode = '429-retry-after';
    await vi.advanceTimersByTimeAsync(3601000);
    await restore();
    expect(authenticated()).toBe(false);
    expect(getStoredUser().subject).toBeUndefined();
  });

  it('distinguishes interrupted refresh body reads from malformed JSON, invalid payloads, 401/403 rejections, and superseded responses', async () => {
    vi.useFakeTimers();
    const tokenA = createJwt('student-body', 3600);
    const tokenB = createJwt('student-body-new', 3600);
    const freshToken = createJwt('student-body', 3600);
    let refreshMode: 'interrupted' | 'succeed' | 'syntax-error' | 'invalid-payload' | '403' | '401' = 'interrupted';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === '/api/auth/login') {
          const body = JSON.parse(String(init?.body || '{}'));
          if (body.email === 'new@example.com') {
            return Promise.resolve(
              Response.json({
                accessToken: tokenB,
                user: { subject: 'student-body-new', fullName: 'New User', email: 'new@example.com', role: 'student' },
              }),
            );
          }
          return Promise.resolve(
            Response.json({
              accessToken: tokenA,
              user: { subject: 'student-body', fullName: 'Body User', email: 'body@example.com', role: 'student' },
            }),
          );
        }
        if (url === '/api/auth/refresh') {
          if (refreshMode === 'interrupted') {
            return Promise.resolve({
              ok: true,
              status: 200,
              json: () => Promise.reject(new TypeError('network error during body stream')),
            } as unknown as Response);
          }
          if (refreshMode === 'syntax-error') {
            return Promise.resolve({
              ok: true,
              status: 200,
              json: () => Promise.reject(new SyntaxError('Unexpected end of JSON input')),
            } as unknown as Response);
          }
          if (refreshMode === 'invalid-payload') {
            return Promise.resolve(Response.json({ accessToken: 'not-a-valid-session', user: null }));
          }
          if (refreshMode === '403') {
            return Promise.resolve(Response.json({}, { status: 403 }));
          }
          if (refreshMode === '401') {
            return Promise.resolve(Response.json({}, { status: 401 }));
          }
          return Promise.resolve(
            Response.json({
              accessToken: freshToken,
              user: { subject: 'student-body', fullName: 'Body User', email: 'body@example.com', role: 'student' },
            }),
          );
        }
        if (url === '/api/auth/logout') return Promise.resolve(Response.json({ ok: true }));
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    // 1. Interrupted response body preserves valid credentials and succeeds on subsequent renewal
    await establish('login', { email: 'body@example.com', password: 'password1234' });
    await restore();
    expect(authenticated()).toBe(true);
    expect(getAccessToken()).toBe(tokenA);

    refreshMode = 'succeed';
    await vi.advanceTimersByTimeAsync(240000);
    expect(authenticated()).toBe(true);
    expect(getAccessToken()).toBe(freshToken);

    // 2. Malformed JSON (SyntaxError) invalidates session
    refreshMode = 'syntax-error';
    await restore();
    expect(authenticated()).toBe(false);
    expect(getStoredUser().subject).toBeUndefined();

    // 3. Invalid authentication payload invalidates session
    await establish('login', { email: 'body@example.com', password: 'password1234' });
    refreshMode = 'invalid-payload';
    await restore();
    expect(authenticated()).toBe(false);

    // 4. HTTP 403 and 401 still invalidate rejected sessions
    await establish('login', { email: 'body@example.com', password: 'password1234' });
    refreshMode = '403';
    await restore();
    expect(authenticated()).toBe(false);

    await establish('login', { email: 'body@example.com', password: 'password1234' });
    refreshMode = '401';
    await restore();
    expect(authenticated()).toBe(false);

    // 5. Superseded refresh response cannot replace a newer session
    await establish('login', { email: 'body@example.com', password: 'password1234' });
    const slowRefresh = deferred<Response>();
    const refreshStarted = deferred<void>();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/refresh') {
          refreshStarted.resolve();
          return slowRefresh.promise;
        }
        if (url === '/api/auth/login') {
          return Promise.resolve(
            Response.json({
              accessToken: tokenB,
              user: { subject: 'student-body-new', fullName: 'New User', email: 'new@example.com', role: 'student' },
            }),
          );
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    const oldRefresh = restore();
    await refreshStarted.promise;
    const newerLogin = establish('login', { email: 'new@example.com', password: 'password1234' });
    slowRefresh.resolve(
      Response.json({
        accessToken: tokenA,
        user: { subject: 'student-body', fullName: 'Body User', email: 'body@example.com', role: 'student' },
      }),
    );
    await oldRefresh;
    await newerLogin;
    expect(authenticated()).toBe(true);
    expect(getStoredUser().subject).toBe('student-body-new');
    expect(getAccessToken()).toBe(tokenB);
  });

  it('respects Retry-After exceeding normal refresh interval, remaining token lifetime, and handles large/invalid values safely', async () => {
    vi.useFakeTimers();
    const freshToken = createJwt('student-ra-long', 3600);
    let retryAfterHeader: string = '300';
    let refreshMode: '429' | 'succeed' = '429';
    let refreshCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === '/api/auth/login') {
          const body = JSON.parse(String(init?.body || '{}'));
          const isShort = body.email === 'short@example.com';
          return Promise.resolve(
            Response.json({
              accessToken: isShort ? createJwt('student-ra-short', 30) : createJwt('student-ra-long', 3600),
              user: {
                subject: isShort ? 'student-ra-short' : 'student-ra-long',
                fullName: 'Retry User',
                email: body.email,
                role: 'student',
              },
            }),
          );
        }
        if (url === '/api/auth/refresh') {
          refreshCalls += 1;
          if (refreshMode === '429') {
            return Promise.resolve(
              new Response(JSON.stringify({ error: 'Too many requests' }), {
                status: 429,
                headers: { 'Retry-After': retryAfterHeader },
              }),
            );
          }
          return Promise.resolve(
            Response.json({
              accessToken: freshToken,
              user: { subject: 'student-ra-long', fullName: 'Retry User', email: 'long@example.com', role: 'student' },
            }),
          );
        }
        if (url === '/api/auth/logout') return Promise.resolve(Response.json({ ok: true }));
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    // 1. Retry-After (300s) exceeds normal REFRESH_INTERVAL_MS (240s)
    await establish('login', { email: 'long@example.com', password: 'password1234' });
    await restore();
    expect(refreshCalls).toBe(1);

    await vi.advanceTimersByTimeAsync(240000);
    expect(refreshCalls).toBe(1);

    refreshMode = 'succeed';
    await vi.advanceTimersByTimeAsync(60000);
    expect(refreshCalls).toBe(2);
    expect(authenticated()).toBe(true);
    await logout();

    // 2. Retry-After (60s) exceeds remaining token lifetime (30s): does not accelerate retry or extend validity
    refreshCalls = 0;
    refreshMode = '429';
    retryAfterHeader = '60';
    await establish('login', { email: 'short@example.com', password: 'password1234' });
    await restore();
    expect(refreshCalls).toBe(1);
    expect(authenticated()).toBe(true);

    await vi.advanceTimersByTimeAsync(15000);
    expect(refreshCalls).toBe(1);

    // After 30s token lifetime elapses, token is expired (not extended) and refresh still waits for 60s
    await vi.advanceTimersByTimeAsync(16000);
    expect(authenticated()).toBe(false);
    expect(refreshCalls).toBe(1);

    // 3. Excessively large Retry-After does not overflow setTimeout to 1ms
    refreshCalls = 0;
    retryAfterHeader = '99999999999';
    await establish('login', { email: 'long@example.com', password: 'password1234' });
    await restore();
    expect(refreshCalls).toBe(1);
    await vi.advanceTimersByTimeAsync(10000);
    expect(refreshCalls).toBe(1);
    await logout();

    // 4. Valid future HTTP-date, past HTTP-date, and non-numeric invalid header with deterministic fake time
    vi.setSystemTime(new Date('2026-12-25T12:00:00.000Z'));
    refreshCalls = 0;
    refreshMode = '429';
    retryAfterHeader = new Date('2026-12-25T12:05:00.000Z').toUTCString(); // +300s (> 240s normal interval)
    await establish('login', { email: 'long@example.com', password: 'password1234' });
    await restore();
    expect(refreshCalls).toBe(1);

    await vi.advanceTimersByTimeAsync(240000);
    expect(refreshCalls).toBe(1);
    refreshMode = 'succeed';
    await vi.advanceTimersByTimeAsync(60000);
    expect(refreshCalls).toBe(2);
    await logout();

    // Past HTTP-date falls back to normal transient delay (5s+, no immediate retry)
    refreshCalls = 0;
    refreshMode = '429';
    retryAfterHeader = new Date('2026-12-25T11:59:00.000Z').toUTCString();
    await establish('login', { email: 'long@example.com', password: 'password1234' });
    await restore();
    expect(refreshCalls).toBe(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(refreshCalls).toBe(1);
    await logout();

    // Non-numeric invalid header falls back safely without immediate retry
    refreshCalls = 0;
    retryAfterHeader = 'not-a-valid-retry-after';
    await establish('login', { email: 'long@example.com', password: 'password1234' });
    await restore();
    expect(refreshCalls).toBe(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(refreshCalls).toBe(1);
  });

  it('preserves the absolute Retry-After deadline across failed logout, login, register, and early restore calls', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-25T12:00:00.000Z'));
    let refreshCalls = 0;
    let refreshMode: '429' | 'succeed' = '429';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === '/api/auth/login') {
          const body = JSON.parse(String(init?.body || '{}'));
          if (body.email === 'bad@example.com') {
            return Promise.resolve(Response.json({}, { status: 401 }));
          }
          return Promise.resolve(
            Response.json({
              accessToken: createJwt('student-deadline', 3600),
              user: { subject: 'student-deadline', fullName: 'Deadline User', email: 'deadline@example.com', role: 'student' },
            }),
          );
        }
        if (url === '/api/auth/register') {
          return Promise.resolve(Response.json({}, { status: 409 }));
        }
        if (url === '/api/auth/logout') {
          return Promise.resolve(Response.json({}, { status: 503 }));
        }
        if (url === '/api/auth/refresh') {
          refreshCalls += 1;
          if (refreshMode === '429') {
            return Promise.resolve(
              new Response(JSON.stringify({ error: 'Rate limited' }), {
                status: 429,
                headers: { 'Retry-After': '300' },
              }),
            );
          }
          return Promise.resolve(
            Response.json({
              accessToken: createJwt('student-deadline', 3600),
              user: { subject: 'student-deadline', fullName: 'Deadline User', email: 'deadline@example.com', role: 'student' },
            }),
          );
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    await establish('login', { email: 'deadline@example.com', password: 'password1234' });
    await restore();
    expect(refreshCalls).toBe(1);

    // Failed logout, failed login, failed register, and early restore must NOT bypass the 300s deadline
    await vi.advanceTimersByTimeAsync(60000);
    await expect(logout()).rejects.toThrow();
    await expect(establish('login', { email: 'bad@example.com', password: 'wrong' })).rejects.toThrow();
    await expect(establish('register', { email: 'dup@example.com', password: 'password1234', fullName: 'Dup' })).rejects.toThrow();
    await restore();
    expect(refreshCalls).toBe(1);

    // Advance to 290s total (< 300s deadline): still no refresh
    await vi.advanceTimersByTimeAsync(230000);
    expect(refreshCalls).toBe(1);

    // Advance past 300s deadline: renewal fires
    refreshMode = 'succeed';
    await vi.advanceTimersByTimeAsync(10000);
    expect(refreshCalls).toBe(2);
    expect(authenticated()).toBe(true);
  });

  it('reconciles unacknowledged administrator decision network failures across applied, pending, and unavailable outcomes', async () => {
    const adminToken = createJwt('admin-1');
    setAccessToken(adminToken);
    saveStoredUser({
      subject: 'admin-1',
      fullName: 'Admin One',
      firstName: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      username: 'admin',
      initials: 'AO',
    });

    const appA = makeApplicant('app-a', 'Alice Applicant', 'alice@example.com', 'pending');
    const appB = makeApplicant('app-b', 'Bob Applicant', 'bob@example.com', 'pending');
    const appC = makeApplicant('app-c', 'Carol Applicant', 'carol@example.com', 'pending');
    let decisionACalls = 0;
    let decisionBCalls = 0;
    let decisionCCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.startsWith('/api/auth/admin/mentors?status=pending')) {
          return Promise.resolve(Response.json({ applications: [appA, appB, appC], total: 3 }));
        }
        if (url.startsWith('/api/auth/admin/mentors?status=&search=alice')) {
          return Promise.resolve(
            Response.json({
              applications: [{ ...appA, application: { ...appA.application, status: 'approved', delivery: 'sent' } }],
              total: 1,
            }),
          );
        }
        if (url.startsWith('/api/auth/admin/mentors?status=&search=bob')) {
          return Promise.resolve(Response.json({ applications: [appB], total: 1 }));
        }
        if (url.startsWith('/api/auth/admin/mentors?status=&search=carol')) {
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        if (url === '/api/auth/admin/mentors/app-a/decision') {
          decisionACalls += 1;
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        if (url === '/api/auth/admin/mentors/app-b/decision') {
          decisionBCalls += 1;
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        if (url === '/api/auth/admin/mentors/app-c/decision') {
          decisionCCalls += 1;
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );

    await screen.findByText('Alice Applicant');

    // 1. Network drop where backend actually applied decision -> reconciled as approved without retrying mutation
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));
    await screen.findByText(/Approved Alice Applicant \(alice@example\.com\)\. Verification email sent/i);
    expect(decisionACalls).toBe(1);

    // 2. Network drop where backend still reports pending -> preserves uncertainty
    fireEvent.click(screen.getByRole('button', { name: /Bob Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));
    await screen.findByText(/Decision request for Bob Applicant \(bob@example\.com\) failed to confirm a response/i);
    expect(decisionBCalls).toBe(1);
    expect((screen.getByRole('button', { name: /Approve application/i }) as HTMLButtonElement).disabled).toBe(true);

    // 3. Network drop where reconciliation is unavailable -> shows lost connection uncertainty
    fireEvent.click(screen.getByRole('button', { name: /Carol Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));
    await screen.findByText(/Decision request for Carol Applicant \(carol@example\.com\) lost connection/i);
    expect(decisionCCalls).toBe(1);
  });

  it('distinguishes unreadable or missing delivery bodies from confirmed delivery failure or rate-limiting', async () => {
    const adminToken = createJwt('admin-1');
    setAccessToken(adminToken);
    saveStoredUser({
      subject: 'admin-1',
      fullName: 'Admin One',
      firstName: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
      username: 'admin',
      initials: 'AO',
    });

    const appA = makeApplicant('app-a', 'Alice Applicant', 'alice@example.com', 'pending');
    const appB = makeApplicant('app-b', 'Bob Applicant', 'bob@example.com', 'approved');
    let resendCount = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.startsWith('/api/auth/admin/mentors?status=pending')) {
          return Promise.resolve(Response.json({ applications: [appA, appB], total: 2 }));
        }
        if (url.startsWith('/api/auth/admin/mentors?status=&search=alice')) {
          return Promise.resolve(
            Response.json({
              applications: [{ ...appA, application: { ...appA.application, status: 'approved' } }],
              total: 1,
            }),
          );
        }
        if (url.startsWith('/api/auth/admin/mentors?status=&search=bob')) {
          return Promise.resolve(Response.json({ applications: [appB], total: 1 }));
        }
        if (url === '/api/auth/admin/mentors/app-a/decision') {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () => Promise.reject(new SyntaxError('Unexpected EOF')),
          } as unknown as Response);
        }
        if (url === '/api/auth/admin/mentors/app-b/resend') {
          resendCount += 1;
          if (resendCount === 1) {
            return Promise.resolve({
              ok: true,
              status: 200,
              json: () => Promise.reject(new SyntaxError('Unexpected EOF')),
            } as unknown as Response);
          }
          if (resendCount === 2) {
            return Promise.resolve(Response.json({ delivery: 'limited' }));
          }
          return Promise.resolve(Response.json({ delivery: 'sent' }));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter>
        <MentorAdmin />
      </MemoryRouter>,
    );

    await screen.findByText('Alice Applicant');

    // Unreadable approval response body -> delivery-unknown notice, NOT false delivery failure
    fireEvent.click(screen.getByRole('button', { name: /Alice Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Approve application/i }));
    await screen.findByText(/verification email delivery status could not be confirmed/i);
    expect(screen.queryByText(/email delivery failed/i)).toBeNull();

    // Unreadable resend response body -> status-unknown notice, NOT false failure or auto-resend
    fireEvent.click(screen.getByRole('button', { name: /Bob Applicant/i }));
    fireEvent.click(screen.getByRole('button', { name: /Resend verification email/i }));
    await screen.findByText(/Verification email status for Bob Applicant \(bob@example\.com\) could not be confirmed/i);
    expect(resendCount).toBe(1);

    // Rate-limited resend -> reports rate-limited while keeping persistent notice
    fireEvent.click(screen.getByRole('button', { name: /Resend verification email/i }));
    await screen.findByText(/email delivery was rate-limited/i);
    expect(screen.getByText(/Verification email status for Bob Applicant \(bob@example\.com\) could not be confirmed/i)).toBeTruthy();

    // Confirmed sent resend -> resolves Bob's persistent notice while preserving Alice's independent notice
    fireEvent.click(screen.getByRole('button', { name: /Resend verification email/i }));
    await screen.findByText(/Verification email resent to Bob Applicant/i);
    expect(screen.queryByText(/Verification email status for Bob Applicant/i)).toBeNull();
    expect(screen.getByText(/Approved Alice Applicant.*could not be confirmed/i)).toBeTruthy();
  });

  it('enforces Retry-After cooldown across access-token expiry without authorizing expired access and allows restoration after deadline', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-25T12:00:00.000Z'));
    let refreshCalls = 0;
    let refreshMode: '429' | 'succeed' = '429';

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/login') {
          return Promise.resolve(
            Response.json({
              accessToken: createJwt('student-expired-cooldown', 30),
              user: { subject: 'student-expired-cooldown', fullName: 'Cooldown User', email: 'cool@example.com', role: 'student' },
            }),
          );
        }
        if (url === '/api/auth/refresh') {
          refreshCalls += 1;
          if (refreshMode === '429') {
            return Promise.resolve(
              new Response(JSON.stringify({ error: 'Rate limited' }), {
                status: 429,
                headers: { 'Retry-After': '120' },
              }),
            );
          }
          return Promise.resolve(
            Response.json({
              accessToken: createJwt('student-expired-cooldown', 3600),
              user: { subject: 'student-expired-cooldown', fullName: 'Cooldown User', email: 'cool@example.com', role: 'student' },
            }),
          );
        }
        if (url === '/api/auth/logout') return Promise.resolve(Response.json({ ok: true }));
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    await establish('login', { email: 'cool@example.com', password: 'password1234' });
    await restore();
    expect(refreshCalls).toBe(1);

    // Token expires after 30s; at 40s another restore() is called -> must NOT bypass 120s cooldown
    await vi.advanceTimersByTimeAsync(40000);
    expect(authenticated()).toBe(false);
    expect(getAccessToken()).toBeNull();
    await restore();
    expect(refreshCalls).toBe(1);
    expect(authenticated()).toBe(false);
    expect(getAccessToken()).toBeNull();

    // Before 120s elapses (at 110s): still no premature refresh
    await vi.advanceTimersByTimeAsync(70000);
    expect(refreshCalls).toBe(1);

    // At 120s deadline: scheduled restoration fires and restores session
    refreshMode = 'succeed';
    await vi.advanceTimersByTimeAsync(10000);
    expect(refreshCalls).toBe(2);
    expect(authenticated()).toBe(true);
    expect(getAccessToken()).not.toBeNull();
  });

  it('retains student signup on /signup and redirects Mentor selection and legacy mentor/admin routes to Central Auth', async () => {
    const studentToken = createJwt('student-signup-1');
    const adminToken = createJwt('admin-redirect-1');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/oauth/providers') {
          return Promise.resolve(Response.json({ google: false, github: false }));
        }
        if (url === '/api/auth/register') {
          return Promise.resolve(
            Response.json({
              accessToken: studentToken,
              user: {
                subject: 'student-signup-1',
                fullName: 'Ada Student',
                email: 'ada.student@example.com',
                role: 'student',
              },
            }),
          );
        }
        if (url === '/api/auth/login') {
          return Promise.resolve(
            Response.json({
              accessToken: adminToken,
              user: {
                subject: 'admin-redirect-1',
                fullName: 'Admin Redirect',
                email: 'admin-redirect@example.com',
                role: 'admin',
              },
            }),
          );
        }
        if (url === '/api/auth/logout') {
          return Promise.resolve(Response.json({ ok: true }));
        }
        if (url === '/api/auth/refresh') {
          return Promise.resolve(Response.json({}, { status: 401 }));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    // 1. /signup retains Student and Mentor buttons and student registration works unchanged
    const view1 = render(
      <MemoryRouter initialEntries={['/signup']}>
        <Routes>
          <Route path="/signup" element={<Signup />} />
          <Route path="/mentor/signup" element={<div>Central Auth Mentor Signup</div>} />
          <Route path="/dashboard" element={<div>Student Dashboard</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: 'Student account' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mentor account' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText('Last name'), { target: { value: 'Student' } });
    fireEvent.change(screen.getByLabelText('Contact number'), { target: { value: '+94771234567' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'ada.student@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'CorrectHorse123!' } });
    fireEvent.change(screen.getByLabelText('Re-enter password'), { target: { value: 'CorrectHorse123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Create student account/i }));
    await screen.findByText('Student Dashboard');
    view1.unmount();

    // 2. Clicking Mentor on /signup redirects to /mentor/signup
    const view2 = render(
      <MemoryRouter initialEntries={['/signup']}>
        <Routes>
          <Route path="/signup" element={<Signup />} />
          <Route path="/mentor/signup" element={<div>Central Auth Mentor Signup</div>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mentor account' }));
    await screen.findByText('Central Auth Mentor Signup');
    view2.unmount();

    // 3. /signup?type=mentor redirects to /mentor/signup
    const view3 = render(
      <MemoryRouter initialEntries={['/signup?type=mentor']}>
        <Routes>
          <Route path="/signup" element={<Signup />} />
          <Route path="/mentor/signup" element={<div>Central Auth Mentor Signup</div>} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByText('Central Auth Mentor Signup');
    view3.unmount();

    // 4. Legacy /mentor/register redirects to /mentor/signup
    const view4 = render(
      <MemoryRouter initialEntries={['/mentor/register?token=legacy-invite']}>
        <Routes>
          <Route path="/mentor/register" element={<Navigate to="/mentor/signup" replace />} />
          <Route path="/mentor/signup" element={<div>Central Auth Mentor Signup</div>} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByText('Central Auth Mentor Signup');
    view4.unmount();

    // 5. Legacy /admin/mentors redirects to protected /admin/central-auth/mentors
    // Authenticated student is redirected to /dashboard (not granted admin access)
    const view5 = render(
      <MemoryRouter initialEntries={['/admin/mentors']}>
        <Routes>
          <Route path="/login" element={<div>Login Page</div>} />
          <Route path="/dashboard" element={<div>Student Dashboard</div>} />
          <Route path="/admin/mentors" element={<Navigate to="/admin/central-auth/mentors" replace />} />
          <Route element={<AuthenticatedRoute />}>
            <Route element={<RoleRoute role="admin" />}>
              <Route path="/admin/central-auth/mentors" element={<div>Central Auth Admin</div>} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByText('Student Dashboard');
    view5.unmount();

    // Unauthenticated user is redirected from /admin/mentors -> /admin/central-auth/mentors -> /login
    await logout();
    const view6 = render(
      <MemoryRouter initialEntries={['/admin/mentors']}>
        <Routes>
          <Route path="/login" element={<div>Login Page</div>} />
          <Route path="/admin/mentors" element={<Navigate to="/admin/central-auth/mentors" replace />} />
          <Route element={<AuthenticatedRoute />}>
            <Route element={<RoleRoute role="admin" />}>
              <Route path="/admin/central-auth/mentors" element={<div>Central Auth Admin</div>} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByText('Login Page');
    view6.unmount();

    // Authenticated admin reaches Central Auth Admin page via /admin/mentors redirect
    await establish('login', { email: 'admin-redirect@example.com', password: 'CorrectHorse123!' });
    render(
      <MemoryRouter initialEntries={['/admin/mentors']}>
        <Routes>
          <Route path="/login" element={<div>Login Page</div>} />
          <Route path="/admin/mentors" element={<Navigate to="/admin/central-auth/mentors" replace />} />
          <Route element={<AuthenticatedRoute />}>
            <Route element={<RoleRoute role="admin" />}>
              <Route path="/admin/central-auth/mentors" element={<div>Central Auth Admin</div>} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByText('Central Auth Admin');
  });
});
