import { saveStoredUser } from '../utils/auth';

export type MentorApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface MentorCvMeta {
  fileName: string;
  fileSize: number;
  mimeType: string;
  url?: string;
}

export interface MentorApplication {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  contactNumber: string;
  expertise: string;
  bio: string;
  portfolioUrl?: string;
  cv: MentorCvMeta;
  status: MentorApplicationStatus;
  submittedAt: string;
  reviewedAt?: string;
  rejectionReason?: string;
  inviteToken?: string;
  inviteUsed?: boolean;
}

export interface MentorApplicationInput {
  firstName: string;
  lastName: string;
  email: string;
  contactNumber: string;
  expertise: string;
  bio: string;
  portfolioUrl?: string;
  cv: MentorCvMeta;
}

export interface MentorProfilePayload {
  email: string;
  fullName: string;
  role: string;
  bio: string;
  skills: string[];
  fee: number;
  durationMin: number;
  availableSlots: string[];
}

const API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_MENTOR_ONBOARDING_API_URL ||
  'http://localhost:5002/api';

export function buildInviteUrl(token: string): string {
  return `${window.location.origin}/mentor/register?token=${encodeURIComponent(token)}`;
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      'X-DevCraft-Request': '1',
      ...(options.headers as Record<string, string> | undefined),
    },
    ...options,
  });

  const json = (await res.json().catch(() => ({}))) as { data?: T; error?: string };
  if (!res.ok) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return (json.data !== undefined ? json.data : json) as T;
}

export function submitMentorApplication(
  input: MentorApplicationInput
): Promise<MentorApplication> {
  return apiFetch<MentorApplication>('/mentors/applications', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function listMentorApplications(): Promise<MentorApplication[]> {
  return apiFetch<MentorApplication[]>('/admin/mentor-applications', {
    method: 'GET',
  });
}

export function reviewMentorApplication(
  id: string,
  decision: 'approve' | 'reject',
  rejectionReason?: string
): Promise<{ application: MentorApplication; inviteUrl?: string }> {
  return apiFetch<{ application: MentorApplication; inviteUrl?: string }>(
    `/admin/mentor-applications/${encodeURIComponent(id)}/decision`,
    {
      method: 'POST',
      body: JSON.stringify({ decision, rejectionReason }),
    }
  );
}

export function validateMentorInvite(token: string): Promise<{
  valid: boolean;
  reason?: string;
  application?: MentorApplication;
}> {
  if (!token) {
    return Promise.resolve({ valid: false, reason: 'Missing registration token.' });
  }
  return apiFetch(`/mentors/invites/${encodeURIComponent(token)}`, {
    method: 'GET',
  });
}

export async function registerApprovedMentor(
  token: string,
  password: string
): Promise<{ application: MentorApplication }> {
  const res = await apiFetch<{ application: MentorApplication }>('/mentors/register', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });

  const app = res.application;
  const initials = `${app.firstName[0] || ''}${app.lastName[0] || ''}`.toUpperCase() || 'MT';
  saveStoredUser({
    firstName: app.firstName,
    fullName: app.fullName,
    email: app.email,
    username: app.email.split('@')[0],
    initials,
  });

  return res;
}

export function saveMentorProfile(profile: MentorProfilePayload): Promise<{ saved: boolean }> {
  return apiFetch<{ saved: boolean }>('/mentors/profile', {
    method: 'PUT',
    body: JSON.stringify(profile),
  });
}

export function getSavedMentorProfile(email: string): Promise<MentorProfilePayload | null> {
  return apiFetch<MentorProfilePayload | null>(
    `/mentors/profiles/${encodeURIComponent(email.trim().toLowerCase())}`,
    { method: 'GET' }
  );
}
