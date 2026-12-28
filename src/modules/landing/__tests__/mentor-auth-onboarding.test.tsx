// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { AuthenticatedRoute } from '../../../components/layout/AuthenticatedRoute';
import { clearStoredUser, getStoredUser, resolveUserRoles, saveStoredUser, userHasRole } from '../../../utils/auth';
import { getAccessToken, setAccessToken } from '../../../utils/accessToken';
import { authenticated, establish, logout, resolvePostAuthRedirect, restore } from '../../../utils/centralSession';
import { AuthCallback } from '../pages/AuthCallback';
import { Login } from '../pages/Login';
import { MentorAdmin, MentorHome, MentorVerify, RoleRoute } from '../pages/MentorOnboarding';

function createJwt(
  subject: string,
  expOffsetSeconds = 3600,
  extraClaims: Record<string, unknown> = {},
): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).replace(/=/g, '');
  const payload = btoa(
    JSON.stringify({ sub: subject, exp: Math.floor(Date.now() / 1000) + expOffsetSeconds, ...extraClaims }),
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
      roles: ['mentor'],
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
    expect(screen.queryByRole('button', { name: /Go to Student Dashboard/i })).toBeNull();
  });

  it('shows a functional Student Dashboard button for Student+Mentor accounts', () => {
    const token = createJwt('dual-mentor');
    setAccessToken(token);
    saveStoredUser({
      subject: 'dual-mentor',
      fullName: 'Dual Mentor',
      firstName: 'Dual',
      email: 'dual@example.com',
      role: 'mentor',
      roles: ['student', 'mentor'],
    });

    render(
      <MemoryRouter initialEntries={['/mentor']}>
        <Routes>
          <Route path="/mentor" element={<MentorHome />} />
          <Route path="/dashboard" element={<div>Student Dashboard</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Go to Student Dashboard/i }));
    expect(screen.getByText('Student Dashboard')).toBeTruthy();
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

    // Obsolete MentorVerify links show the invitation recovery page.
    render(
      <MemoryRouter initialEntries={['/mentor/verify']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: /Mentor activation link replaced/i });
  });

  it('synchronously guards duplicate review and invitation revocation submissions', async () => {
    const adminToken = createJwt('admin-guard');
    setAccessToken(adminToken);
    saveStoredUser({ subject: 'admin-guard', fullName: 'Admin Guard', email: 'admin@example.com', role: 'admin', roles: ['admin'] });
    const reviewDeferred = deferred<Response>();
    let reviewCalls = 0;
    const pendingApplicant = makeApplicant('review-app', 'Review Applicant', 'review@example.com');
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (url.startsWith('/api/auth/admin/mentors?')) return Promise.resolve(Response.json({ applications: [pendingApplicant], total: 1 }));
      if (url === '/api/auth/admin/mentors/review-app/start-review') {
        reviewCalls += 1;
        return reviewDeferred.promise;
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    }));
    const reviewView = render(<MemoryRouter><MentorAdmin /></MemoryRouter>);
    await screen.findByText('Review Applicant');
    fireEvent.click(screen.getByRole('button', { name: /Review Applicant/i }));
    const reviewButton = screen.getByRole('button', { name: /Mark under review/i });
    fireEvent.click(reviewButton);
    fireEvent.click(reviewButton);
    expect(reviewCalls).toBe(1);
    expect((reviewButton as HTMLButtonElement).disabled).toBe(true);
    await act(async () => { reviewDeferred.resolve(Response.json({ status: 'under_review' })); });
    reviewView.unmount();

    const revokeDeferred = deferred<Response>();
    let revokeCalls = 0;
    const approvedApplicant = { ...makeApplicant('revoke-app', 'Revoke Applicant', 'revoke@example.com', 'approved'), invitation: { status: 'sent', expiresAt: '2027-01-01T00:00:00.000Z' } };
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (url.startsWith('/api/auth/admin/mentors?')) return Promise.resolve(Response.json({ applications: [approvedApplicant], total: 1 }));
      if (url === '/api/auth/admin/mentors/revoke-app/revoke-invitation') {
        revokeCalls += 1;
        return revokeDeferred.promise;
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    }));
    render(<MemoryRouter><MentorAdmin /></MemoryRouter>);
    await screen.findByText('Revoke Applicant');
    fireEvent.click(screen.getByRole('button', { name: /Revoke Applicant/i }));
    const revokeButton = screen.getByRole('button', { name: /Revoke invitation/i });
    fireEvent.click(revokeButton);
    fireEvent.click(revokeButton);
    expect(revokeCalls).toBe(1);
    expect((revokeButton as HTMLButtonElement).disabled).toBe(true);
    await act(async () => { revokeDeferred.resolve(Response.json({ status: 'revoked' })); });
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
    expect(resolvePostAuthRedirect('/dashboard', 'mentor', ['student', 'mentor'])).toBe('/dashboard');
    expect(resolvePostAuthRedirect('/mentor', 'mentor', ['student', 'mentor'])).toBe('/mentor');

    const mentorToken = createJwt('mentor-redirect');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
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

  it('redirects Student+Mentor normal login to the Student Dashboard by default', async () => {
    const dualToken = createJwt('dual-login');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/oauth/providers') {
          return Promise.resolve(Response.json({ google: false, github: false }));
        }
        if (url === '/api/auth/login') {
          return Promise.resolve(Response.json({
            accessToken: dualToken,
            user: {
              subject: 'dual-login',
              fullName: 'Dual Login',
              email: 'dual-login@example.com',
              role: 'mentor',
              roles: ['student', 'mentor'],
            },
          }));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<div>Student Dashboard Route</div>} />
          <Route path="/mentor" element={<div>Mentor Account Route</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'dual-login@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'CorrectHorse123!' } });
    fireEvent.click(screen.getByRole('button', { name: /log in/i }));

    await screen.findByText('Student Dashboard Route');
    expect(screen.queryByText('Mentor Account Route')).toBeNull();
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
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === '/api/auth/oauth/providers') {
          return Promise.resolve(Response.json({ google: false, github: false }));
        }
        if (url === '/api/auth/register') {
          return Promise.resolve(
            Response.json(
              {
                status: 'pending_verification',
                email: 'ada.student@example.com',
                delivery: 'sent',
              },
              { status: 201 },
            ),
          );
        }
        if (url === '/api/auth/login') {
          const body = JSON.parse(String(init?.body || '{}'));
          if (body.email === 'ada.student@example.com') {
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
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: 'Student account' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mentor account' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Google/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /GitHub/i })).toBeNull();
    expect(screen.queryByText(/or with email/i)).toBeNull();

    fireEvent.change(screen.getByLabelText(/First name/i), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText(/Last name/i), { target: { value: 'Student' } });
    fireEvent.change(screen.getByLabelText(/Contact number/i), { target: { value: '+94771234567' } });
    fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: 'ada.student@example.com' } });
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'CorrectHorse123!' } });
    fireEvent.change(screen.getByLabelText(/Re-enter password/i), { target: { value: 'CorrectHorse123!' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Create student account/i }));
    await screen.findByRole('heading', { name: /Verify your email/i });
    expect(authenticated()).toBe(false);
    expect(getAccessToken()).toBeNull();
    view1.unmount();

    // 2. Clicking Mentor on /signup switches in-place to Mentor application without leaving /signup
    const view2 = render(
      <MemoryRouter initialEntries={['/signup']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mentor account' }));
    await screen.findByRole('button', { name: /Submit mentor application/i });
    expect(screen.getByRole('heading', { name: /Create account/i })).toBeTruthy();
    view2.unmount();

    // 3. /signup?type=mentor initializes Mentor mode on /signup
    const view3 = render(
      <MemoryRouter initialEntries={['/signup?type=mentor']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await screen.findByRole('button', { name: /Submit mentor application/i });
    view3.unmount();

    // 4. /mentor/register renders the invitation registration page
    const view4 = render(
      <MemoryRouter initialEntries={['/mentor/register?token=legacy-invite']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: /Complete mentor registration/i });
    view4.unmount();

    // 5. Legacy /admin/mentors redirects to protected /admin/central-auth/mentors
    // Authenticated student is redirected away from admin to /dashboard
    await establish('login', { email: 'ada.student@example.com', password: 'CorrectHorse123!' });
    const view5 = render(
      <MemoryRouter initialEntries={['/admin/mentors']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(document.querySelector('a[aria-current="page"][href="/dashboard"]')).toBeTruthy();
    });
    view5.unmount();

    // Unauthenticated user is redirected from /admin/mentors -> /admin/central-auth/mentors -> /login
    await logout();
    const view6 = render(
      <MemoryRouter initialEntries={['/admin/mentors']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: /Log in/i });
    view6.unmount();

    // Authenticated admin reaches Central Auth Admin page via /admin/mentors redirect
    await establish('login', { email: 'admin-redirect@example.com', password: 'CorrectHorse123!' });
    render(
      <MemoryRouter initialEntries={['/admin/mentors']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: /Mentor application review/i });
  });

  it('completes student verification, resend cooldown, unverified/suspended login, forgot-password, and reset-password via production routes', async () => {
    let verifyAttempt = 0;
    let resetAttempt = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === '/api/auth/oauth/providers') {
          return Promise.resolve(Response.json({ google: false, github: false }));
        }
        if (url === '/api/auth/verify-email') {
          verifyAttempt += 1;
          const body = JSON.parse(String(init?.body || '{}'));
          if (body.code === '000000') {
            return Promise.resolve(
              Response.json({ error: 'Code is invalid, expired or exhausted.' }, { status: 400 }),
            );
          }
          return Promise.resolve(Response.json({ status: 'active' }));
        }
        if (url === '/api/auth/resend-verification') {
          return Promise.resolve(
            Response.json(
              { message: 'If your account is pending verification and eligible, a code will arrive shortly.' },
              { status: 202 },
            ),
          );
        }
        if (url === '/api/auth/login') {
          const body = JSON.parse(String(init?.body || '{}'));
          if (body.email === 'unverified@example.com') {
            return Promise.resolve(
              Response.json(
                { error: 'Verify your email address before logging in.', status: 'unverified' },
                { status: 403 },
              ),
            );
          }
          if (body.email === 'suspended@example.com') {
            return Promise.resolve(
              Response.json(
                { error: 'Account is suspended.', status: 'suspended' },
                { status: 403 },
              ),
            );
          }
          return Promise.resolve(
            Response.json({
              accessToken: createJwt('student-verified-1'),
              user: {
                subject: 'student-verified-1',
                fullName: 'Verified Student',
                email: body.email,
                role: 'student',
                roles: ['student'],
              },
            }),
          );
        }
        if (url === '/api/auth/forgot-password') {
          return Promise.resolve(
            Response.json(
              { message: 'If an eligible account exists for that email, password reset instructions will arrive shortly.' },
              { status: 202 },
            ),
          );
        }
        if (url === '/api/auth/reset-password') {
          resetAttempt += 1;
          if (resetAttempt === 1) {
            return Promise.resolve(Response.json({ error: 'Reset token is invalid or expired.' }, { status: 400 }));
          }
          return Promise.resolve(Response.json({ status: 'password_reset' }));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    // 1. /verify-email: invalid code, resend cooldown, then valid code -> /login (no auto-login)
    const verifyView = render(
      <MemoryRouter initialEntries={[{ pathname: '/verify-email', state: { email: 'ada@example.com', delivery: 'sent' } }]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify email/i }));
    await screen.findByText(/Code is invalid, expired or exhausted/i);

    fireEvent.click(screen.getByRole('button', { name: /Resend verification code/i }));
    await screen.findByText(/If your account is pending verification/i);
    expect((screen.getByRole('button', { name: /Resend verification code in 60s/i }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify email/i }));
    await screen.findByText(/Email verified\. You can now log in\./i);
    expect(verifyAttempt).toBe(2);
    expect(authenticated()).toBe(false);
    verifyView.unmount();

    // 1b. /verify-email?email=... works from email link without navigation state
    const linkView = render(
      <MemoryRouter initialEntries={['/verify-email?email=link.student%40example.com']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect((screen.getByLabelText('Email address') as HTMLInputElement).value).toBe('link.student@example.com');
    linkView.unmount();

    // 2. /login: no Google/GitHub OAuth buttons or /api/auth/oauth/providers calls; unverified & suspended handling
    const loginView = render(
      <MemoryRouter initialEntries={['/login']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button', { name: /Google/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /GitHub/i })).toBeNull();
    expect(screen.queryByText(/or with email/i)).toBeNull();
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'unverified@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'CorrectHorse123!' } });
    fireEvent.click(screen.getByRole('button', { name: /^Log in$/i }));
    await screen.findByText(/Verify your email address before logging in/i);
    expect(screen.getByRole('link', { name: /Verify your email/i })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'suspended@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /^Log in$/i }));
    await screen.findByText(/Your account is suspended/i);
    expect(screen.queryByRole('link', { name: /Verify your email/i })).toBeNull();
    loginView.unmount();

    // 3. /forgot-password: generic response
    const forgotView = render(
      <MemoryRouter initialEntries={['/forgot-password']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'nobody@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Send reset instructions/i }));
    await screen.findByText(/If an eligible account exists for that email/i);
    forgotView.unmount();

    // 4. /reset-password: password mismatch, expired token, then success -> /login (no auto-login)
    window.history.replaceState(null, '', '/reset-password?token=' + 'a'.repeat(64));
    const replaceStateSpy = vi.spyOn(window.history, 'replaceState');
    const resetView = render(
      <MemoryRouter initialEntries={['/reset-password?token=' + 'a'.repeat(64)]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(replaceStateSpy).toHaveBeenCalled();
    expect(window.location.search).toBe('');

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'NewStrongPass123!' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'DifferentPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Reset password/i }));
    await screen.findByText(/Passwords do not match/i);

    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'NewStrongPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Reset password/i }));
    await screen.findByText(/Reset token is invalid or expired/i);

    fireEvent.click(screen.getByRole('button', { name: /Reset password/i }));
    await screen.findByText(/Password updated\. You can now log in/i);
    expect(authenticated()).toBe(false);
    resetView.unmount();
  });

  it('enforces multi-role authorization, legacy fallback, and fail-closed empty/invalid roles', async () => {
    // 1. Multi-role resolution and fail-closed rules
    expect(resolveUserRoles({ roles: ['student', 'mentor', 'student'] })).toEqual(['student', 'mentor']);
    expect(resolveUserRoles({ role: 'admin', roles: [] })).toEqual([]);
    expect(resolveUserRoles({ role: 'admin', roles: ['superuser'] })).toEqual([]);
    expect(resolveUserRoles({ role: 'admin' })).toEqual(['admin']);
    expect(userHasRole({ role: 'admin', roles: [] }, 'admin')).toBe(false);
    expect(userHasRole({ roles: ['student', 'mentor'] }, 'mentor')).toBe(true);

    // 2. Session establishment rejects empty/invalid roles
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body || '{}'));
        if (body.email === 'empty@example.com') {
          return Promise.resolve(
            Response.json({
              accessToken: createJwt('user-empty'),
              user: { subject: 'user-empty', fullName: 'Empty Role', email: 'empty@example.com', roles: [] },
            }),
          );
        }
        return Promise.resolve(
          Response.json({
            accessToken: createJwt('user-multi'),
            user: {
              subject: 'user-multi',
              fullName: 'Multi Role',
              email: 'multi@example.com',
              role: 'mentor',
              roles: ['student', 'mentor'],
            },
          }),
        );
      }),
    );

    await expect(establish('login', { email: 'empty@example.com', password: 'password1234' })).rejects.toThrow(
      /Invalid authentication session response/i,
    );
    expect(authenticated()).toBe(false);

    await establish('login', { email: 'multi@example.com', password: 'password1234' });
    expect(authenticated()).toBe(true);
    expect(getStoredUser().roles).toEqual(['student', 'mentor']);

    // Multi-role user with ['student', 'mentor'] can access /mentor via RoleRoute
    render(
      <MemoryRouter initialEntries={['/mentor']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await screen.findByText(/Approved & Verified/i);
  });

  it('unifies Student and Mentor registration on /signup with exact required asterisks, optional fields, and validation', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/auth/mentor/apply') {
        return Promise.resolve(Response.json({ status: 'pending' }, { status: 201 }));
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal('fetch', fetchMock);

    // 1. /signup defaults to Student mode with 5 required asterisks and no Mentor OAuth leak
    const view = render(
      <MemoryRouter initialEntries={['/signup']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Student account' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /Create student account/i })).toBeTruthy();

    for (const labelText of ['First name', 'Last name', 'Contact number', 'Email address', 'Password', 'Re-enter password']) {
      const label = screen.getByText(labelText).closest('label');
      expect(label?.textContent).toContain('*');
    }

    // Whitespace-only or invalid Student contact prevents submission
    fireEvent.change(screen.getByLabelText(/First name/i), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText(/Last name/i), { target: { value: 'Student' } });
    fireEvent.change(screen.getByLabelText(/Contact number/i), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: /Create student account/i }));
    await screen.findByText(/First name and last name are required/i);
    expect(fetchMock).not.toHaveBeenCalled();

    // 2. Switching to Mentor updates the form in-place without navigation or API calls
    fireEvent.click(screen.getByRole('button', { name: 'Mentor account' }));
    expect(screen.getByRole('button', { name: 'Mentor account' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /Submit mentor application/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Google/i })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    // 8 required Mentor fields have asterisks (no Password/Confirm password on application-only form)
    for (const labelText of [
      'First name',
      'Last name',
      'Contact number',
      'Email address',
      'Professional title',
      'Years of experience',
      'Areas of expertise',
      'Upload CV',
    ]) {
      const label = screen.getByText(labelText).closest('label');
      expect(label?.textContent).toContain('*');
    }
    expect(screen.queryByLabelText(/^Password/i)).toBeNull();
    expect(screen.queryByLabelText(/Confirm password/i)).toBeNull();
    for (const optLabel of ['Organization', 'Qualifications', 'Professional biography', 'Motivation', 'Portfolio URL']) {
      const label = screen.getByText(optLabel).closest('label');
      expect(label?.textContent).not.toContain('*');
      expect(label?.textContent?.toLowerCase()).not.toContain('optional');
    }

    // Switching back to Student restores Student form
    fireEvent.click(screen.getByRole('button', { name: 'Student account' }));
    expect(screen.getByRole('button', { name: /Create student account/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mentor account' }));

    // Missing Mentor required fields prevent submission
    fireEvent.click(screen.getByRole('button', { name: /Submit mentor application/i }));
    await screen.findByText(/First name and last name are required/i);
    expect(fetchMock).not.toHaveBeenCalled();

    // Fill the compulsory Mentor fields (+ terms) and submit -> succeeds with applicationRef and no password
    fireEvent.change(screen.getByLabelText(/First name/i), { target: { value: 'Maya' } });
    fireEvent.change(screen.getByLabelText(/Last name/i), { target: { value: 'Mentor' } });
    fireEvent.change(screen.getByLabelText(/Contact number/i), { target: { value: '+94 77 123 4567' } });
    fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: 'maya@example.com' } });
    fireEvent.change(screen.getByLabelText(/Professional title/i), { target: { value: 'Staff Engineer' } });
    fireEvent.change(screen.getByLabelText(/Years of experience/i), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText(/Areas of expertise/i), { target: { value: 'TypeScript, React' } });
    const cvFile = new File(['%PDF-1.4\n%%EOF'], 'cv.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText(/Upload CV/i), { target: { files: [cvFile] } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Submit mentor application/i }));

    await screen.findByRole('heading', { name: /Application received/i });
    const applyCall = fetchMock.mock.calls.find(([u]) => u === '/api/auth/mentor/apply');
    expect(applyCall).toBeTruthy();
    const sentBody = JSON.parse(String(applyCall?.[1]?.body || '{}'));
    expect(sentBody.contactNumber).toBe('+94 77 123 4567');
    expect(sentBody.experience).toBe(0);
    expect(sentBody.organization).toBe('');
    expect(sentBody.password).toBeUndefined();
    view.unmount();

    // 3. /mentor/signup redirects to /signup?type=mentor and opens Mentor mode
    render(
      <MemoryRouter initialEntries={['/mentor/signup']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await screen.findByRole('button', { name: /Submit mentor application/i });
  });

  it('supports optional Student username on /signup without asterisk or (Optional) label', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({ status: 'pending_verification', email: 'student@example.com', delivery: 'sent' }, { status: 201 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/signup']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    const usernameInput = await screen.findByLabelText(/^Username$/i);
    expect(screen.queryByText(/\(Optional\)/i)).toBeNull();
    expect(screen.getByText(/Leave blank to automatically generate a username from your name/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/First name/i), { target: { value: 'Anushka' } });
    fireEvent.change(screen.getByLabelText(/Last name/i), { target: { value: 'Madhushan' } });
    fireEvent.change(usernameInput, { target: { value: 'anuMax' } });
    fireEvent.change(screen.getByLabelText(/Contact number/i), { target: { value: '+94 77 123 4567' } });
    fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: 'anushka2official@example.com' } });
    fireEvent.change(screen.getByLabelText(/^Password/i), { target: { value: 'CorrectHorse123!' } });
    fireEvent.change(screen.getByLabelText(/Re-enter password/i), { target: { value: 'CorrectHorse123!' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Create student account/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const regCall = fetchMock.mock.calls.find(([u]) => u === '/api/auth/register');
    expect(regCall).toBeTruthy();
    const body = JSON.parse(String(regCall?.[1]?.body || '{}'));
    expect(body.username).toBe('anuMax');
    expect(body.confirmPassword).toBe('CorrectHorse123!');
    expect(body.terms).toBe(true);
  });

  it('preserves Central Auth username in stored user on login without falling back to email prefix', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          accessToken: createJwt('user-anumax'),
          user: {
            subject: 'user-anumax',
            fullName: 'Anushka Madhushan',
            email: 'anushka2official@example.com',
            username: 'anuMax',
            role: 'student',
            roles: ['student'],
          },
        }),
      ),
    );
    await establish('login', { email: 'anushka2official@example.com', password: 'CorrectHorse123!' });
    expect(getStoredUser().username).toBe('anuMax');
  });

  it('completes invitation-based mentor registration and existing student account linking on /mentor/register', async () => {
    const inviteToken = 'b'.repeat(64);
    let allowStudentRefresh = false;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === '/api/auth/mentor/invitations/validate') {
          const body = JSON.parse(String(init?.body || '{}'));
          expect(init?.method).toBe('POST');
          expect(body.token).toBe(inviteToken);
          return Promise.resolve(
            Response.json({
              valid: true,
              applicationRef: 'MNT-INV12345',
              applicantName: 'Maya Mentor',
              maskedEmail: 'ma***@example.com',
              expiresAt: '2027-01-01T00:00:00.000Z',
            }),
          );
        }
        if (url === '/api/auth/mentor/invitations/complete') {
          const body = JSON.parse(String(init?.body || '{}'));
          if (body.mode === 'register') {
            return Promise.resolve(Response.json({ status: 'active', roles: ['mentor'] }, { status: 201 }));
          }
          if (body.mode === 'link') {
            return Promise.resolve(Response.json({ status: 'linked', roles: ['student', 'mentor'] }));
          }
        }
        if (url === '/api/auth/refresh') {
          if (!allowStudentRefresh) {
            return Promise.resolve(Response.json({ error: 'Not signed in' }, { status: 401 }));
          }
          return Promise.resolve(
            Response.json({
              accessToken: createJwt('student-1'),
              user: {
                subject: 'student-1',
                fullName: 'Maya Mentor',
                email: 'maya@example.com',
                role: 'mentor',
                roles: ['student', 'mentor'],
              },
            }),
          );
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    const newView = render(
      <MemoryRouter initialEntries={[`/mentor/register?token=${inviteToken}`]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await screen.findByText('MNT-INV12345', { exact: false });
    fireEvent.change(screen.getByLabelText(/^Password$/i, { selector: 'input' }), { target: { value: 'CorrectHorse123!' } });
    fireEvent.change(screen.getByLabelText(/^Confirm password$/i, { selector: 'input' }), { target: { value: 'CorrectHorse123!' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Complete mentor registration/i }));
    await screen.findByRole('heading', { name: /Mentor registration complete/i });
    newView.unmount();

    // Existing authenticated Student links Mentor role
    allowStudentRefresh = true;
    await restore();

    render(
      <MemoryRouter initialEntries={[`/mentor/register?token=${inviteToken}`]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    const linkBtn = await screen.findByRole('button', { name: /Link Mentor role to my existing account/i });
    fireEvent.click(linkBtn);
    await screen.findByText(/Your existing Student account now includes the Mentor role/i);
  });

  it('provides independent Show/Hide password toggles across Login, Signup, ResetPassword, and MentorInvitationRegister without submitting forms', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.startsWith('/api/auth/mentor/invitations/validate')) {
        return Promise.resolve(
          Response.json({
            valid: true,
            applicationRef: 'MNT-EYE12345',
            applicantName: 'Maya Mentor',
            maskedEmail: 'ma***@example.com',
            expiresAt: '2027-01-01T00:00:00.000Z',
          }),
        );
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal('fetch', fetchMock);

    // 1. Login
    const loginView = render(
      <MemoryRouter initialEntries={['/login']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    const loginPw = screen.getByLabelText(/^Password$/i) as HTMLInputElement;
    expect(loginPw.type).toBe('password');
    fireEvent.change(loginPw, { target: { value: 'SecretPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(loginPw.type).toBe('text');
    expect(loginPw.value).toBe('SecretPass123!');
    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(loginPw.type).toBe('password');
    expect(fetchMock).not.toHaveBeenCalled();
    loginView.unmount();

    // 2. Student Signup (independent toggles)
    const signupView = render(
      <MemoryRouter initialEntries={['/signup']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    const stuPw = screen.getByLabelText(/^Password/i) as HTMLInputElement;
    const stuConfirm = screen.getByLabelText(/Re-enter password/i) as HTMLInputElement;
    expect(stuPw.type).toBe('password');
    expect(stuConfirm.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(stuPw.type).toBe('text');
    expect(stuConfirm.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Show confirm password' }));
    expect(stuConfirm.type).toBe('text');
    expect(fetchMock).not.toHaveBeenCalled();
    signupView.unmount();

    // 3. ResetPassword (independent toggles)
    const resetView = render(
      <MemoryRouter initialEntries={['/reset-password?token=' + 'c'.repeat(64)]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    const resetPw = screen.getByLabelText(/^New password$/i) as HTMLInputElement;
    const resetConfirm = screen.getByLabelText(/Confirm new password/i) as HTMLInputElement;
    expect(resetPw.type).toBe('password');
    expect(resetConfirm.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(resetPw.type).toBe('text');
    expect(resetConfirm.type).toBe('password');
    resetView.unmount();

    // 4. MentorInvitationRegister (independent toggles)
    const inviteToken = 'd'.repeat(64);
    const invView = render(
      <MemoryRouter initialEntries={[`/mentor/register?token=${inviteToken}`]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    const invPw = (await screen.findByLabelText(/^Password$/i, { selector: 'input' })) as HTMLInputElement;
    const invConfirm = screen.getByLabelText(/^Confirm password$/i, { selector: 'input' }) as HTMLInputElement;
    expect(invPw.type).toBe('password');
    expect(invConfirm.type).toBe('password');
    fireEvent.change(invPw, { target: { value: 'MentorPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(invPw.type).toBe('text');
    expect(invConfirm.type).toBe('password');
    expect(invPw.value).toBe('MentorPass123!');
    fireEvent.click(screen.getByRole('button', { name: 'Show confirm password' }));
    expect(invConfirm.type).toBe('text');
    expect(
      fetchMock.mock.calls.some(([u]) => String(u).includes('/mentor/invitations/complete')),
    ).toBe(false);
    invView.unmount();
  });

  it('allows activated Mentor login to /mentor without OTP and omits obsolete Mentor email verification link on 403', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url === '/api/auth/login') {
          const body = JSON.parse(String(init?.body || '{}'));
          if (body.email === 'pending@example.com') {
            return Promise.resolve(
              Response.json({ error: 'Mentor application is pending.', status: 'pending' }, { status: 403 }),
            );
          }
          return Promise.resolve(
            Response.json({
              accessToken: createJwt('mentor-active'),
              user: {
                subject: 'mentor-active',
                fullName: 'Active Mentor',
                email: 'active.mentor@example.com',
                username: 'active-mentor',
                role: 'mentor',
                roles: ['mentor'],
              },
            }),
          );
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'pending@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'CorrectHorse123!' } });
    fireEvent.click(screen.getByRole('button', { name: /^Log in$/i }));
    await screen.findByText(/Your mentor application is pending administrator review/i);
    expect(screen.queryByText(/Mentor email verification/i)).toBeNull();

    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'active.mentor@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /^Log in$/i }));
    await screen.findByText(/Approved & Verified/i);
  });

  it('returns referentially stable getStoredUser snapshots and restores session on invitation reload while stripping token from URL', async () => {
    const studentToken = createJwt('student-reload', 3600, {
      email: 'student.reload@example.com',
      fullName: 'Reload Student',
      roles: ['student'],
      role: 'student',
    });
    setAccessToken(studentToken);
    expect(getStoredUser()).toBe(getStoredUser());

    window.history.replaceState({}, '', '/mentor/register?token=' + 'a'.repeat(64));
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/refresh') {
          return Promise.resolve(
            Response.json({
              accessToken: studentToken,
              user: {
                subject: 'student-reload',
                fullName: 'Reload Student',
                email: 'student.reload@example.com',
                role: 'student',
                roles: ['student'],
              },
            }),
          );
        }
        if (url.startsWith('/api/auth/mentor/invitations/validate')) {
          return Promise.resolve(
            Response.json({
              valid: true,
              applicationRef: 'APP-RELOAD',
              applicantName: 'Reload Student',
              maskedEmail: 'st***@example.com',
              expiresAt: new Date(Date.now() + 3600_000).toISOString(),
            }),
          );
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter initialEntries={[`/mentor/register?token=${'a'.repeat(64)}`]}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await screen.findByText(/Signed in as student\.reload@example\.com/i);
    expect(screen.getByRole('button', { name: /Link Mentor role to my existing account/i })).toBeTruthy();
    expect(window.location.search).toBe('');
  });

  it('separates invitation linking from session adoption across success, deferred/terminal refresh, missing role, and mismatched subject', async () => {
    const tokenHex = 'b'.repeat(64);
    const studentToken = createJwt('stu-1', 3600, {
      email: 'stu1@example.com',
      fullName: 'Student One',
      roles: ['student'],
      role: 'student',
    });
    const linkedMentorToken = createJwt('stu-1', 3600, {
      email: 'stu1@example.com',
      fullName: 'Student One',
      roles: ['student', 'mentor'],
      role: 'mentor',
    });
    const otherSubjectToken = createJwt('other-sub', 3600, {
      email: 'other@example.com',
      fullName: 'Other User',
      roles: ['mentor'],
      role: 'mentor',
    });

    type RefreshBehavior = '500' | '401' | 'missing-role' | 'wrong-subject' | 'ok';
    let refreshBehavior: RefreshBehavior = '500';
    let linkCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/login') {
          return Promise.resolve(
            Response.json({
              accessToken: studentToken,
              user: { subject: 'stu-1', fullName: 'Student One', email: 'stu1@example.com', role: 'student', roles: ['student'] },
            }),
          );
        }
        if (url.startsWith('/api/auth/mentor/invitations/validate')) {
          return Promise.resolve(
            Response.json({
              valid: true,
              applicationRef: 'APP-LINK',
              applicantName: 'Student One',
              maskedEmail: 'st***@example.com',
              expiresAt: new Date(Date.now() + 3600_000).toISOString(),
            }),
          );
        }
        if (url === '/api/auth/mentor/invitations/complete') {
          linkCalls += 1;
          return Promise.resolve(Response.json({ status: 'linked', roles: ['student', 'mentor'] }));
        }
        if (url === '/api/auth/refresh') {
          if (refreshBehavior === '500') {
            return Promise.resolve(Response.json({ error: 'transient error' }, { status: 500 }));
          }
          if (refreshBehavior === '401') {
            return Promise.resolve(Response.json({ error: 'expired' }, { status: 401 }));
          }
          if (refreshBehavior === 'missing-role') {
            return Promise.resolve(
              Response.json({
                accessToken: studentToken,
                user: { subject: 'stu-1', fullName: 'Student One', email: 'stu1@example.com', role: 'student', roles: ['student'] },
              }),
            );
          }
          if (refreshBehavior === 'wrong-subject') {
            return Promise.resolve(
              Response.json({
                accessToken: otherSubjectToken,
                user: { subject: 'other-sub', fullName: 'Other User', email: 'other@example.com', role: 'mentor', roles: ['mentor'] },
              }),
            );
          }
          return Promise.resolve(
            Response.json({
              accessToken: linkedMentorToken,
              user: { subject: 'stu-1', fullName: 'Student One', email: 'stu1@example.com', role: 'mentor', roles: ['student', 'mentor'] },
            }),
          );
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    await establish('login', { email: 'stu1@example.com', password: 'CorrectHorse123!' });
    const view = render(
      <MemoryRouter initialEntries={[`/mentor/register#token=${tokenHex}`]}>
        <AppRoutes />
      </MemoryRouter>,
    );

    const linkBtn = await screen.findByRole('button', { name: /Link Mentor role to my existing account/i });
    fireEvent.click(linkBtn);

    // 1. Deferred/transient refresh (500) shows Refresh session recovery without resubmitting complete
    await screen.findByRole('button', { name: /Refresh session/i });
    expect(linkCalls).toBe(1);
    expect(screen.queryByRole('button', { name: /Continue to mentor workspace/i })).toBeNull();

    // 2. Missing mentor role
    refreshBehavior = 'missing-role';
    fireEvent.click(screen.getByRole('button', { name: /Refresh session/i }));
    await screen.findByRole('button', { name: /Refresh session/i });
    expect(linkCalls).toBe(1);

    // 3. Mismatched subject
    refreshBehavior = 'wrong-subject';
    fireEvent.click(screen.getByRole('button', { name: /Refresh session/i }));
    await screen.findByText(/different account/i);
    expect(linkCalls).toBe(1);

    // 4. Terminal 401 failure
    refreshBehavior = '401';
    fireEvent.click(screen.getByRole('button', { name: /Refresh session/i }));
    await screen.findByText(/could not be refreshed automatically/i);
    expect(linkCalls).toBe(1);

    // 5. Successful adoption shows Continue to mentor workspace
    refreshBehavior = 'ok';
    fireEvent.click(screen.getByRole('button', { name: /Refresh session/i }));
    await screen.findByRole('button', { name: /Continue to mentor workspace/i });
    expect(linkCalls).toBe(1);
    view.unmount();
  });

  it('aborts stalled invitation validation and stalled response-body reads on deadline', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_url: string, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }),
    );

    const view1 = render(
      <MemoryRouter initialEntries={[`/mentor/register#token=${'c'.repeat(64)}`]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await vi.advanceTimersByTimeAsync(15000);
    await screen.findByText(/Request timed out\. Please try again\./i);
    view1.unmount();

    // Stalled response body during complete
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.startsWith('/api/auth/mentor/invitations/validate')) {
          return Promise.resolve(
            Response.json({
              valid: true,
              applicationRef: 'APP-DEADLINE',
              applicantName: 'Deadline Mentor',
              maskedEmail: 'de***@example.com',
              expiresAt: new Date(Date.now() + 3600_000).toISOString(),
            }),
          );
        }
        if (url === '/api/auth/mentor/invitations/complete') {
          return Promise.resolve({
            ok: true,
            status: 200,
            json: () => new Promise(() => {}),
          } as unknown as Response);
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter initialEntries={[`/mentor/register#token=${'c'.repeat(64)}`]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    const pw = (await screen.findByLabelText(/^Password$/i, { selector: 'input' })) as HTMLInputElement;
    const confirm = screen.getByLabelText(/^Confirm password$/i, { selector: 'input' }) as HTMLInputElement;
    fireEvent.change(pw, { target: { value: 'StrongPassword123!' } });
    fireEvent.change(confirm, { target: { value: 'StrongPassword123!' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Complete mentor registration/i }));
    await vi.advanceTimersByTimeAsync(15000);
    await screen.findByText(/Request timed out\. Please try again\./i);
    const submitBtn = screen.getByRole('button', { name: /Complete mentor registration/i }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(false);
  });

  it('disables account-type switching while submitting and preserves safe redirect through VerifyEmail to Login', async () => {
    let resolveRegister!: (value: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/register') {
          return new Promise<Response>((resolve) => {
            resolveRegister = resolve;
          });
        }
        if (url === '/api/auth/verify-email') {
          return Promise.resolve(Response.json({ status: 'active' }));
        }
        return Promise.reject(new Error(`Unexpected fetch: ${url}`));
      }),
    );

    render(
      <MemoryRouter initialEntries={['/signup?redirect=%2Farena%2Fcounter']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText(/First name/i), { target: { value: 'Ada' } });
    fireEvent.change(screen.getByLabelText(/Last name/i), { target: { value: 'Lovelace' } });
    fireEvent.change(screen.getByLabelText(/Contact number/i), { target: { value: '+94771234567' } });
    fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: 'ada@example.com' } });
    fireEvent.change(screen.getByLabelText(/^Password/i, { selector: 'input' }), { target: { value: 'StrongPassword123!' } });
    fireEvent.change(screen.getByLabelText(/Re-enter password/i, { selector: 'input' }), { target: { value: 'StrongPassword123!' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Create student account/i }));

    expect((screen.getByRole('button', { name: 'Student account' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Mentor account' }) as HTMLButtonElement).disabled).toBe(true);

    resolveRegister(Response.json({ status: 'pending_verification', email: 'ada@example.com', delivery: 'sent' }, { status: 201 }));
    await screen.findByRole('heading', { name: /Verify your email/i });

    fireEvent.change(screen.getByLabelText(/Verification code/i), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /^Verify email$/i }));

    await screen.findByRole('heading', { name: /Log in/i });
    expect(screen.getByText(/Email verified\. You can now log in\./i)).toBeTruthy();
    const signupLink = screen.getByRole('link', { name: /Create account/i }).getAttribute('href');
    expect(signupLink).toContain('redirect=%2Farena%2Fcounter');
  });

  it('retains Student mentorship workflows for Student+Mentor accounts while blocking Mentor-only from Mentor Hub', async () => {
    const dualToken = createJwt('dual-user', 3600, {
      email: 'dual@example.com',
      fullName: 'Dual Role',
      roles: ['student', 'mentor'],
      role: 'mentor',
    });
    const mentorOnlyToken = createJwt('mentor-only', 3600, {
      email: 'mo@example.com',
      fullName: 'Mentor Only',
      roles: ['mentor'],
      role: 'mentor',
    });
    let refreshToken = dualToken;
    let refreshUser = { subject: 'dual-user', fullName: 'Dual Role', email: 'dual@example.com', role: 'mentor', roles: ['student', 'mentor'] };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url === '/api/auth/refresh') {
          return Promise.resolve(
            Response.json({
              accessToken: refreshToken,
              user: refreshUser,
            }),
          );
        }
        return Promise.resolve(
          Response.json({
            chats: [],
            packages: [],
            mentors: [],
            sessions: [],
            transactions: [],
            rewards: [],
            items: [],
            balance: 0,
            total: 0,
          }),
        );
      }),
    );

    setAccessToken(dualToken);
    saveStoredUser({
      subject: 'dual-user',
      fullName: 'Dual Role',
      firstName: 'Dual',
      email: 'dual@example.com',
      username: 'dual-role',
      role: 'mentor',
      roles: ['student', 'mentor'],
    });
    await restore();

    const dualView = render(
      <MemoryRouter initialEntries={['/mentorship']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await screen.findByRole('link', { name: /Find Mentors/i });
    expect(screen.getByRole('link', { name: /Coin Wallet/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /My Rewards/i })).toBeTruthy();
    dualView.unmount();

    refreshToken = mentorOnlyToken;
    refreshUser = { subject: 'mentor-only', fullName: 'Mentor Only', email: 'mo@example.com', role: 'mentor', roles: ['mentor'] };
    setAccessToken(mentorOnlyToken);
    saveStoredUser({
      subject: 'mentor-only',
      fullName: 'Mentor Only',
      firstName: 'Mentor',
      email: 'mo@example.com',
      username: 'mentor-only',
      role: 'mentor',
      roles: ['mentor'],
    });
    await restore();
    render(
      <MemoryRouter initialEntries={['/mentorship']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await screen.findByText(/Approved & Verified/i);
  });

  it('keeps invitation tokens out of HTTP URLs, uses in-memory login continuation, ignores stale validation callbacks, and gates unverified Mentor Hub/profile setup', async () => {
    const tokenHex = 'd'.repeat(64);
    let resolveStale!: (value: Response) => void;
    const stalePromise = new Promise<Response>((resolve) => {
      resolveStale = resolve;
    });
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      expect(url).not.toContain('token=');
      if (url === '/api/auth/mentor/invitations/validate') {
        return stalePromise;
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal('fetch', fetchMock);

    // 1. Stale validation callback after unmount does not error or update state
    const unmountedView = render(
      <MemoryRouter initialEntries={[`/mentor/register#token=${tokenHex}`]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    unmountedView.unmount();
    resolveStale(
      Response.json({
        valid: true,
        applicationRef: 'APP-STALE',
        applicantName: 'Stale Mentor',
        maskedEmail: 'st***@example.com',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      }),
    );

    // 2. Sign-in link from /mentor/register does not put token in /login?redirect= or storage
    const validFetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      expect(url).not.toContain('token=');
      if (url === '/api/auth/mentor/invitations/validate') {
        const body = JSON.parse(String(init?.body || '{}'));
        expect(init?.method).toBe('POST');
        expect(body.token).toBe(tokenHex);
        return Promise.resolve(
          Response.json({
            valid: true,
            applicationRef: 'APP-SAFE',
            applicantName: 'Safe Mentor',
            maskedEmail: 'sa***@example.com',
            expiresAt: new Date(Date.now() + 3600_000).toISOString(),
          }),
        );
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`));
    });
    vi.stubGlobal('fetch', validFetch);

    const inviteView = render(
      <MemoryRouter initialEntries={[`/mentor/register#token=${tokenHex}`]}>
        <AppRoutes />
      </MemoryRouter>,
    );
    const signInLink = await screen.findByRole('link', { name: /Sign in to link your account/i });
    expect(signInLink.getAttribute('href')).toBe('/login?redirect=%2Fmentor%2Fregister');
    expect(window.sessionStorage.getItem('devcraft_invitation_token')).toBeNull();
    expect(window.localStorage.getItem('devcraft_invitation_token')).toBeNull();
    inviteView.unmount();

    // 3. Mentor-only /mentorship and /mentor/profile/setup show pending-integration state without legacy API calls
    const mentorOnlyToken = createJwt('mentor-safe', 3600, {
      email: 'mentor.safe@example.com',
      fullName: 'Mentor Safe',
      roles: ['mentor'],
      role: 'mentor',
    });
    setAccessToken(mentorOnlyToken);
    saveStoredUser({
      subject: 'mentor-safe',
      fullName: 'Mentor Safe',
      firstName: 'Mentor',
      email: 'mentor.safe@example.com',
      username: 'mentor-safe',
      role: 'mentor',
      roles: ['mentor'],
    });

    const mentorshipFetch = vi.fn().mockImplementation((url: string) => {
      if (url === '/api/auth/refresh') {
        return Promise.resolve(
          Response.json({
            accessToken: mentorOnlyToken,
            user: {
              subject: 'mentor-safe',
              fullName: 'Mentor Safe',
              email: 'mentor.safe@example.com',
              role: 'mentor',
              roles: ['mentor'],
            },
          }),
        );
      }
      return Promise.reject(new Error(`Unexpected legacy mentorship call: ${url}`));
    });
    vi.stubGlobal('fetch', mentorshipFetch);
    await restore();
    mentorshipFetch.mockClear();

    const setupView = render(
      <MemoryRouter initialEntries={['/mentor/profile/setup']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await screen.findByText(/Mentor profile setup temporarily unavailable/i);
    expect(mentorshipFetch).not.toHaveBeenCalled();
    setupView.unmount();

    render(
      <MemoryRouter initialEntries={['/mentorship']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    await screen.findByText(/Direct handoff to Mentor Hub is temporarily unavailable/i);
    expect(
      mentorshipFetch.mock.calls.some(([u]) => {
        const s = String(u);
        return s.includes(':5002') || s.includes(':5000') || s.includes('/mentors');
      }),
    ).toBe(false);
  });
});
