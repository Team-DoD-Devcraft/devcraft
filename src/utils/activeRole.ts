import { userHasRole, type DevCraftUser } from './auth';

const STORAGE_KEY = 'devcraft_active_view_role';
const EVENT_NAME = 'devcraft_active_role_changed';

export type ActiveViewRole = 'student' | 'mentor';

export function isDualStudentMentor(user: DevCraftUser): boolean {
  return userHasRole(user, 'student') && userHasRole(user, 'mentor');
}

export function getActiveViewRole(user: DevCraftUser): ActiveViewRole {
  const hasMentor = userHasRole(user, 'mentor');
  const hasStudent = userHasRole(user, 'student');

  if (hasMentor && !hasStudent) return 'mentor';
  if (hasStudent && !hasMentor) return 'student';
  if (hasMentor && hasStudent) {
    try {
      const saved = window.sessionStorage.getItem(STORAGE_KEY);
      if (saved === 'mentor' || saved === 'student') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'student';
  }
  return 'student';
}

export function setActiveViewRole(role: ActiveViewRole): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, role);
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: role }));
}

export function subscribeActiveViewRole(listener: () => void): () => void {
  window.addEventListener(EVENT_NAME, listener);
  window.addEventListener('devcraft_user_changed', listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(EVENT_NAME, listener);
    window.removeEventListener('devcraft_user_changed', listener);
    window.removeEventListener('storage', listener);
  };
}
