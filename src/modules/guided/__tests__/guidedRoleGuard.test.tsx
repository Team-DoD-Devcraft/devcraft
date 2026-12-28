// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../../../App';
import { clearStoredUser, saveStoredUser } from '../../../utils/auth';
import { setAccessToken } from '../../../utils/accessToken';

vi.mock('../../../components/layout/AuthenticatedRoute', () => ({
  AuthenticatedRoute: () => <Outlet />,
}));

vi.mock('../../../components/layout/AppShell', () => ({
  AppShell: () => <Outlet />,
}));

vi.mock('../../../modules/arena-simulator/contexts/ArenaProvider', () => ({
  ArenaProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../pages/GuidedCatalogPage', () => ({
  GuidedCatalogPage: () => <div>Guided Catalog View</div>,
}));

vi.mock('../pages/WorkspacePage', () => ({
  WorkspacePage: () => <div>Guided Workspace View</div>,
}));

vi.mock('../../../modules/landing/pages/MentorOnboarding', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../modules/landing/pages/MentorOnboarding')>();
  return {
    ...actual,
    MentorHome: () => <div>Mentor Home Redirect</div>,
    MentorAdmin: () => <div>Admin Home Redirect</div>,
  };
});

function createJwt(subject: string): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).replace(/=/g, '');
  const payload = btoa(
    JSON.stringify({ sub: subject, exp: Math.floor(Date.now() / 1000) + 3600 })
  ).replace(/=/g, '');
  return `${header}.${payload}.sig`;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  clearStoredUser();
});

afterEach(() => {
  cleanup();
});

describe('/guided student role guard', () => {
  it('redirects mentor-only users away from /guided to /mentor', async () => {
    setAccessToken(createJwt('mentor-1'));
    saveStoredUser({
      subject: 'mentor-1',
      firstName: 'Maya',
      fullName: 'Maya Mentor',
      initials: 'MM',
      email: 'maya@devcraft.test',
      username: 'maya',
      roles: ['mentor'],
    });

    render(
      <MemoryRouter initialEntries={['/guided']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText('Mentor Home Redirect')).toBeTruthy();
    expect(screen.queryByText('Guided Catalog View')).toBeNull();
  });

  it('allows students to access /guided catalog', async () => {
    setAccessToken(createJwt('student-1'));
    saveStoredUser({
      subject: 'student-1',
      firstName: 'Sam',
      fullName: 'Sam Student',
      initials: 'SS',
      email: 'sam@devcraft.test',
      username: 'sam',
      roles: ['student'],
    });

    render(
      <MemoryRouter initialEntries={['/guided']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText('Guided Catalog View')).toBeTruthy();
    expect(screen.queryByText('Mentor Home Redirect')).toBeNull();
  });

  it('allows multi-role users with student role to access /guided/mern-task-manager/workspace', async () => {
    setAccessToken(createJwt('dual-1'));
    saveStoredUser({
      subject: 'dual-1',
      firstName: 'Dana',
      fullName: 'Dana Dual',
      initials: 'DD',
      email: 'dana@devcraft.test',
      username: 'dana',
      roles: ['student', 'mentor'],
    });

    render(
      <MemoryRouter initialEntries={['/guided/mern-task-manager/workspace']}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(await screen.findByText('Guided Workspace View')).toBeTruthy();
  });
});
