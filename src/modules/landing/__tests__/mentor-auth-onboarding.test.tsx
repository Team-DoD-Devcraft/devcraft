// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthenticatedRoute } from '../../../components/layout/AuthenticatedRoute';
import { clearStoredUser, getStoredUser, saveStoredUser } from '../../../utils/auth';
import { setAccessToken } from '../../../utils/accessToken';
import { authenticated, establish, logout, resolvePostAuthRedirect, restore } from '../../../utils/centralSession';
import { AuthCallback } from '../pages/AuthCallback';
import { Login } from '../pages/Login';
import { MentorAdmin, MentorHome, MentorVerify, RoleRoute } from '../pages/MentorOnboarding';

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
        if (url.startsWith('/api/auth/admin/mentors?')) {
          listCalls += 1;
          if (listCalls === 2) {
            return Promise.resolve(Response.json({ error: 'Temporary list failure' }, { status: 503 }));
          }
          return Promise.resolve(Response.json({ applications: [appA], total: 1 }));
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

  it('preserves renewal after failed logout, login, and register, and stops renewal after successful logout', async () => {
    vi.useFakeTimers();
    const token = createJwt('student-renew');
    let refreshCalls = 0;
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

    // Failed logout retains session and restores renewal timer
    await expect(logout()).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(240000);
    expect(refreshCalls).toBe(1);

    // Failed login retains session and restores renewal timer
    await expect(establish('login', { email: 'bad@example.com', password: 'wrong' })).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(240000);
    expect(refreshCalls).toBe(2);

    // Failed register retains session and restores renewal timer
    await expect(establish('register', { email: 'dup@example.com', password: 'password1234', fullName: 'Dup' })).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(240000);
    expect(refreshCalls).toBe(3);

    // Successful logout clears session and does NOT restore renewal timer
    logoutShouldFail = false;
    await logout();
    await vi.advanceTimersByTimeAsync(240000);
    expect(refreshCalls).toBe(3);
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
});
