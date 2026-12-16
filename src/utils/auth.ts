import { clearAccessToken, getAccessTokenSubject } from './accessToken';

export type UserRole = 'student' | 'mentor' | 'admin';
export type MentorApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface MentorApplication {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  contactNumber: string;
  title: string;
  skills: string[];
  cvFileName: string;
  cvFileSize: number;
  status: MentorApplicationStatus;
  inviteToken?: string;
  rejectionReason?: string;
  submittedAt: string;
  reviewedAt?: string;
}

export interface DevCraftUser {
  subject?: string;
  firstName: string;
  lastName?: string;
  fullName: string;
  initials: string;
  email: string;
  contactNumber?: string;
  username: string;
  role: UserRole;
  title?: string;
  skills?: string[];
}

export const DEFAULT_USER: DevCraftUser = {
  firstName: 'Kaushalya',
  fullName: 'Kaushalya Wijesiri',
  initials: 'KW',
  email: 'kaushalya@devcraft.io',
  username: 'kaushalya',
  role: 'student',
};

const STORAGE_KEY = 'devcraft_user';
const ACCOUNTS_KEY = 'devcraft_accounts';

export function getStoredUser(): DevCraftUser {
  if (typeof window === 'undefined') return DEFAULT_USER;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.subject && parsed.subject !== getAccessTokenSubject()) return DEFAULT_USER;
      if (parsed && parsed.firstName) {
        return {
          ...DEFAULT_USER,
          ...parsed,
        };
      }
    }
  } catch {
    // fallback
  }
  return DEFAULT_USER;
}

export function saveStoredUser(user: Partial<DevCraftUser>): DevCraftUser {
  const current = getStoredUser();
  const base = user.subject && user.subject !== current.subject ? DEFAULT_USER : current;
  const updated = { ...base, ...user };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('devcraft_user_changed', { detail: updated }));
  } catch {
    // fallback
  }
  return updated;
}

export function clearStoredUser(): void {
  clearAccessToken();
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent('devcraft_user_changed', { detail: DEFAULT_USER }));
  } catch {
    // fallback
  }
}

export function registerAccount(user: DevCraftUser): DevCraftUser {
  const saved = saveStoredUser(user);
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const accounts: Record<string, DevCraftUser> = raw ? JSON.parse(raw) : {};
    accounts[user.email.trim().toLowerCase()] = saved;
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // fallback
  }
  return saved;
}

export function findRegisteredAccount(email: string): DevCraftUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return null;
    const accounts: Record<string, DevCraftUser> = JSON.parse(raw);
    return accounts[email.trim().toLowerCase()] || null;
  } catch {
    return null;
  }
}

const KNOWN_MENTOR_EMAILS = new Set([
  'nethmi@devcraft.lk',
  'kavindu@devcraft.lk',
  'amaya@devcraft.lk',
]);

export function resolveAccountForLogin(email: string): DevCraftUser {
  const existing = findRegisteredAccount(email);
  if (existing) {
    return existing;
  }

  const normalized = email.trim().toLowerCase();
  if (
    normalized === 'admin@devcraft.io' ||
    normalized === 'admin@devcraft.lk' ||
    normalized.startsWith('admin@')
  ) {
    return {
      ...parseUserFromInput(email, 'DevCraft Admin', 'admin'),
      role: 'admin',
    };
  }

  if (KNOWN_MENTOR_EMAILS.has(normalized)) {
    return {
      ...parseUserFromInput(email, undefined, 'mentor'),
      role: 'mentor',
    };
  }

  return parseUserFromInput(email, undefined, 'student');
}

export function parseUserFromInput(
  input: string,
  explicitFullName?: string,
  role: UserRole = 'student'
): DevCraftUser {
  const clean = input.trim();
  const lower = clean.toLowerCase();

  // If user entered "inusha" or email with inusha
  if (lower.includes('inusha')) {
    return {
      firstName: 'Kaushalya',
      fullName: 'Kaushalya Wijesiri',
      initials: 'KW',
      email: clean.includes('@') ? clean : 'inusha@devcraft.io',
      username: 'kaushalya',
      role,
    };
  }

  // If explicitFullName was provided (e.g. from signup form)
  if (explicitFullName && explicitFullName.trim().length > 1) {
    const trimmed = explicitFullName.trim();
    const parts = trimmed.split(/\s+/);
    const firstName = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
    const initials = parts.length > 1 ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase() : parts[0].slice(0, 2).toUpperCase();
    return {
      firstName,
      fullName: trimmed,
      initials,
      email: clean.includes('@') ? clean : `${firstName.toLowerCase()}@devcraft.io`,
      username: firstName.toLowerCase(),
      role,
    };
  }

  // If input is an email address: e.g. sarah.connor@example.com
  if (clean.includes('@')) {
    const local = clean.split('@')[0];
    const parts = local.split(/[._-]/).filter(Boolean);
    const firstName = parts[0] ? parts[0].charAt(0).toUpperCase() + parts[0].slice(1) : 'Builder';
    const lastName = parts.length > 1 ? parts[parts.length - 1].charAt(0).toUpperCase() + parts[parts.length - 1].slice(1) : '';
    const fullName = lastName ? `${firstName} ${lastName}` : firstName;
    const initials = lastName ? (firstName[0] + lastName[0]).toUpperCase() : firstName.slice(0, 2).toUpperCase();
    return {
      firstName,
      fullName,
      initials,
      email: clean,
      username: local.toLowerCase(),
      role,
    };
  }

  // If input is a bare username, e.g. "john"
  const firstName = clean.charAt(0).toUpperCase() + clean.slice(1);
  return {
    firstName,
    fullName: firstName,
    initials: firstName.slice(0, 2).toUpperCase(),
    email: `${clean.toLowerCase()}@devcraft.io`,
    username: clean.toLowerCase(),
    role,
  };
}

const MENTOR_APPS_KEY = 'devcraft_mentor_applications';

export function getMentorApplications(): MentorApplication[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MENTOR_APPS_KEY);
    return raw ? (JSON.parse(raw) as MentorApplication[]) : [];
  } catch {
    return [];
  }
}

function saveMentorApplications(apps: MentorApplication[]): void {
  try {
    localStorage.setItem(MENTOR_APPS_KEY, JSON.stringify(apps));
  } catch {
    // fallback
  }
}

export function submitMentorApplication(
  input: Omit<MentorApplication, 'id' | 'status' | 'submittedAt'>
): MentorApplication {
  const apps = getMentorApplications();
  const normalizedEmail = input.email.trim().toLowerCase();
  const nextApp: MentorApplication = {
    ...input,
    email: normalizedEmail,
    id: `app_${Date.now()}`,
    status: 'pending',
    submittedAt: new Date().toISOString(),
  };
  const filtered = apps.filter((a) => a.email.toLowerCase() !== normalizedEmail);
  saveMentorApplications([nextApp, ...filtered]);
  return nextApp;
}

export function findMentorApplicationByEmail(email: string): MentorApplication | null {
  const normalized = email.trim().toLowerCase();
  return getMentorApplications().find((a) => a.email.toLowerCase() === normalized) || null;
}

export function approveMentorApplication(id: string): MentorApplication | null {
  const apps = getMentorApplications();
  const inviteToken = `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  let updatedApp: MentorApplication | null = null;
  const nextApps = apps.map((app) => {
    if (app.id !== id) return app;
    updatedApp = {
      ...app,
      status: 'approved',
      inviteToken,
      rejectionReason: undefined,
      reviewedAt: new Date().toISOString(),
    };
    return updatedApp;
  });
  saveMentorApplications(nextApps);
  return updatedApp;
}

export function rejectMentorApplication(id: string, reason?: string): MentorApplication | null {
  const apps = getMentorApplications();
  let updatedApp: MentorApplication | null = null;
  const nextApps = apps.map((app) => {
    if (app.id !== id) return app;
    updatedApp = {
      ...app,
      status: 'rejected',
      inviteToken: undefined,
      rejectionReason: reason?.trim() || 'Qualifications did not meet mentor requirements.',
      reviewedAt: new Date().toISOString(),
    };
    return updatedApp;
  });
  saveMentorApplications(nextApps);
  return updatedApp;
}

export function findMentorApplicationByToken(token: string): MentorApplication | null {
  const trimmed = token.trim();
  if (!trimmed) return null;
  return (
    getMentorApplications().find(
      (a) => a.status === 'approved' && a.inviteToken === trimmed
    ) || null
  );
}
