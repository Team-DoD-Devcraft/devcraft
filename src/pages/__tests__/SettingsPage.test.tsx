// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsPage } from '../SettingsPage';
import { clearStoredUser, getStoredUser, saveStoredUser } from '../../utils/auth';
import { setAccessToken } from '../../utils/accessToken';
import {
  DEFAULT_USER_SETTINGS,
  SIDEBAR_CHANGED_EVENT,
  SIDEBAR_COLLAPSE_KEY,
  getUserSettings,
} from '../../utils/userSettings';

const logoutMock = vi.fn().mockResolvedValue(undefined);
const fetchPrefsMock = vi.fn();
const savePrefsMock = vi.fn();

vi.mock('../../utils/centralSession', () => ({
  logout: () => logoutMock(),
  roleHome: (role?: string) => {
    if (role === 'admin') return '/admin/central-auth/mentors';
    if (role === 'mentor') return '/mentor';
    return '/dashboard';
  },
}));

vi.mock('../../modules/guided/services/guidedApi', () => ({
  fetchGuidedPreferences: () => fetchPrefsMock(),
  saveGuidedPreferences: (payload: unknown) => savePrefsMock(payload),
}));

function createJwt(subject: string): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).replace(/=/g, '');
  const payload = btoa(
    JSON.stringify({ sub: subject, exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).replace(/=/g, '');
  return `${header}.${payload}.sig`;
}

function renderSettings(initialEntry = '/settings') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <SettingsPage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  clearStoredUser();
  logoutMock.mockClear();
  fetchPrefsMock.mockReset().mockResolvedValue(null);
  savePrefsMock.mockReset().mockResolvedValue({ ...DEFAULT_USER_SETTINGS, updatedAt: '2026-12-26T00:00:00.000Z' });

  setAccessToken(createJwt('user-123'));
  saveStoredUser({
    subject: 'user-123',
    firstName: 'Inusha',
    fullName: 'Inusha Gunasekara',
    initials: 'IG',
    email: 'inusha@devcraft.test',
    username: 'inusha',
    role: 'student',
    title: 'MERN Developer',
    skills: ['React', 'Node.js'],
  });
});

afterEach(() => {
  cleanup();
});

describe('SettingsPage', () => {
  it('renders current user profile and saves updated display fields', () => {
    renderSettings();

    expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
    expect((screen.getByLabelText('Display name') as HTMLInputElement).value).toBe('Inusha Gunasekara');
    expect((screen.getByLabelText('Email address') as HTMLInputElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Display name'), {
      target: { value: 'Inusha Thathsara' },
    });
    fireEvent.change(screen.getByLabelText('Headline / Role title'), {
      target: { value: 'Full-Stack Engineer' },
    });
    fireEvent.change(screen.getByLabelText('Focus skills'), {
      target: { value: 'MongoDB, Express, React, Node.js' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    const updated = getStoredUser();
    expect(updated.fullName).toBe('Inusha Thathsara');
    expect(updated.firstName).toBe('Inusha');
    expect(updated.initials).toBe('IT');
    expect(updated.title).toBe('Full-Stack Engineer');
    expect(updated.skills).toEqual(['MongoDB', 'Express', 'React', 'Node.js']);
  });

  it('persists editor preferences and anti-boredom toggle per user', () => {
    renderSettings('/settings?tab=editor');

    fireEvent.change(screen.getByLabelText('Font size'), { target: { value: '16' } });
    fireEvent.click(screen.getByRole('button', { name: '4 spaces' }));
    fireEvent.click(screen.getByRole('switch', { name: /minimap/i }));
    fireEvent.click(screen.getByRole('switch', { name: /word wrap/i }));
    fireEvent.click(screen.getByRole('switch', { name: /anti-boredom break suggestions/i }));

    const saved = getUserSettings();
    expect(saved.editor.fontSize).toBe(16);
    expect(saved.editor.tabSize).toBe(4);
    expect(saved.editor.minimap).toBe(true);
    expect(saved.editor.wordWrap).toBe(false);
    expect(saved.editor.antiBoredomBreaks).toBe(false);
  });

  it('syncs sidebar default preference and learning goals', () => {
    const sidebarListener = vi.fn();
    window.addEventListener(SIDEBAR_CHANGED_EVENT, sidebarListener);

    renderSettings('/settings?tab=appearance');

    fireEvent.click(screen.getByRole('button', { name: /collapsed sidebar/i }));
    fireEvent.click(screen.getByRole('button', { name: '60 min / day' }));
    fireEvent.change(screen.getByLabelText('Weekly XP target'), { target: { value: '1200' } });

    expect(localStorage.getItem(SIDEBAR_COLLAPSE_KEY)).toBe('1');
    expect(sidebarListener).toHaveBeenCalled();

    const saved = getUserSettings();
    expect(saved.appearance.sidebarDefault).toBe('collapsed');
    expect(saved.learning.dailyGoalMinutes).toBe(60);
    expect(saved.learning.weeklyXpTarget).toBe(1200);

    window.removeEventListener(SIDEBAR_CHANGED_EVENT, sidebarListener);
  });

  it('updates notification toggles', () => {
    renderSettings('/settings?tab=notifications');

    fireEvent.click(screen.getByRole('switch', { name: /validation result toasts/i }));
    fireEvent.click(screen.getByRole('switch', { name: /weekly progress digest/i }));

    const saved = getUserSettings();
    expect(saved.notifications.validationToasts).toBe(false);
    expect(saved.notifications.weeklyDigest).toBe(true);
  });

  it('supports resetting preferences and clearing only the current user workspace drafts', async () => {
    localStorage.setItem('devcraft_workspace_inusha@devcraft.test_proj_buffers', '{}');
    localStorage.setItem('devcraft_workspace_inusha@devcraft.test_proj_completed', '{}');
    localStorage.setItem('devcraft_workspace_other@devcraft.test_proj_buffers', '{}');
    localStorage.setItem('devcraft_unrelated_key', 'keep-me');

    renderSettings('/settings?tab=editor');
    fireEvent.change(screen.getByLabelText('Font size'), { target: { value: '18' } });
    expect(getUserSettings().editor.fontSize).toBe(18);

    fireEvent.click(screen.getByRole('button', { name: /security & data/i }));

    // Reset preferences via inline confirmation
    fireEvent.click(screen.getByRole('button', { name: /reset defaults/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm reset/i }));
    expect(getUserSettings()).toEqual(DEFAULT_USER_SETTINGS);

    // Clear only current user's local workspace drafts
    expect(screen.getByText(/Removes 2 cached draft keys/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /clear drafts/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm clear/i }));

    expect(localStorage.getItem('devcraft_workspace_inusha@devcraft.test_proj_buffers')).toBeNull();
    expect(localStorage.getItem('devcraft_workspace_inusha@devcraft.test_proj_completed')).toBeNull();
    expect(localStorage.getItem('devcraft_workspace_other@devcraft.test_proj_buffers')).toBe('{}');
    expect(localStorage.getItem('devcraft_unrelated_key')).toBe('keep-me');

    // Sign out triggers Central Auth logout
    const assignSpy = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign: assignSpy },
    });
    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
    await waitFor(() => expect(logoutMock).toHaveBeenCalledTimes(1));
  });

  it('hydrates preferences from MongoDB and displays offline state gracefully', async () => {
    fetchPrefsMock.mockResolvedValueOnce({
      ...DEFAULT_USER_SETTINGS,
      editor: {
        ...DEFAULT_USER_SETTINGS.editor,
        fontSize: 17,
        tabSize: 4,
      },
      profile: {
        displayName: 'Remote Inusha',
        title: 'Backend Engineer',
        skills: ['Node.js', 'MongoDB'],
      },
      updatedAt: '2026-12-26T06:00:00.000Z',
    });

    renderSettings();

    await waitFor(() => expect(screen.getByText('Synced with MongoDB')).toBeTruthy());
    expect(getUserSettings().editor.fontSize).toBe(17);
    expect(getUserSettings().editor.tabSize).toBe(4);
    expect(getStoredUser().fullName).toBe('Remote Inusha');
    expect(getStoredUser().title).toBe('Backend Engineer');

    // Verify offline fallback badge
    cleanup();
    fetchPrefsMock.mockResolvedValueOnce(null);
    renderSettings();
    await waitFor(() => expect(screen.getByText('Saved locally (backend offline)')).toBeTruthy());
  });

  it('renders all role badges and admin role home for multi-role accounts', () => {
    saveStoredUser({
      subject: 'user-123',
      firstName: 'Inusha',
      fullName: 'Inusha Gunasekara',
      initials: 'IG',
      email: 'inusha@devcraft.test',
      username: 'inusha',
      roles: ['student', 'mentor', 'admin'],
    });

    renderSettings();

    expect(screen.getByText('Student')).toBeTruthy();
    expect(screen.getByText('Mentor')).toBeTruthy();
    expect(screen.getByText('Admin')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /security & data/i }));

    expect(screen.getByText('Student access')).toBeTruthy();
    expect(screen.getByText('Mentor access')).toBeTruthy();
    expect(screen.getByText('Admin access')).toBeTruthy();
    expect(screen.getByRole('link', { name: /role home/i }).getAttribute('href')).toBe(
      '/admin/central-auth/mentors',
    );
  });
});
