import { getStoredUser } from './auth';

export type SidebarPreference = 'expanded' | 'collapsed';
export type EditorTabSize = 2 | 4;
export type DailyGoalMinutes = 15 | 30 | 45 | 60 | 90;

export interface EditorSettings {
  fontSize: number;
  tabSize: EditorTabSize;
  wordWrap: boolean;
  lineNumbers: boolean;
  minimap: boolean;
  autoSave: boolean;
  antiBoredomBreaks: boolean;
}

export interface NotificationSettings {
  validationToasts: boolean;
  conceptCheckReminders: boolean;
  mentorReplyAlerts: boolean;
  streakReminders: boolean;
  weeklyDigest: boolean;
}

export interface LearningGoalSettings {
  dailyGoalMinutes: DailyGoalMinutes;
  weeklyXpTarget: number;
}

export interface AppearanceSettings {
  sidebarDefault: SidebarPreference;
}

export interface UserSettings {
  editor: EditorSettings;
  notifications: NotificationSettings;
  learning: LearningGoalSettings;
  appearance: AppearanceSettings;
}

export const SIDEBAR_COLLAPSE_KEY = 'devcraft-sidebar-collapsed';
export const SETTINGS_CHANGED_EVENT = 'devcraft_settings_changed';
export const SIDEBAR_CHANGED_EVENT = 'devcraft_sidebar_changed';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  editor: {
    fontSize: 13,
    tabSize: 2,
    wordWrap: true,
    lineNumbers: true,
    minimap: false,
    autoSave: true,
    antiBoredomBreaks: true,
  },
  notifications: {
    validationToasts: true,
    conceptCheckReminders: true,
    mentorReplyAlerts: true,
    streakReminders: true,
    weeklyDigest: false,
  },
  learning: {
    dailyGoalMinutes: 30,
    weeklyXpTarget: 500,
  },
  appearance: {
    sidebarDefault: 'expanded',
  },
};

function getSettingsKey(overrideScope?: string): string {
  if (overrideScope) {
    return `devcraft_settings_${overrideScope.toLowerCase()}`;
  }
  const user = getStoredUser();
  const scope = (user.subject || user.email || 'guest').trim().toLowerCase() || 'guest';
  return `devcraft_settings_${scope}`;
}

function readSidebarPreference(): SidebarPreference {
  if (typeof window === 'undefined') return 'expanded';
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === '1'
      ? 'collapsed'
      : 'expanded';
  } catch {
    return 'expanded';
  }
}

function sanitizeFontSize(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return DEFAULT_USER_SETTINGS.editor.fontSize;
  return Math.min(20, Math.max(12, Math.round(num)));
}

function sanitizeTabSize(value: unknown): EditorTabSize {
  return value === 4 ? 4 : 2;
}

function sanitizeDailyGoal(value: unknown): DailyGoalMinutes {
  const allowed: DailyGoalMinutes[] = [15, 30, 45, 60, 90];
  return typeof value === 'number' && allowed.includes(value as DailyGoalMinutes)
    ? (value as DailyGoalMinutes)
    : DEFAULT_USER_SETTINGS.learning.dailyGoalMinutes;
}

function sanitizeWeeklyXp(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return DEFAULT_USER_SETTINGS.learning.weeklyXpTarget;
  return Math.min(5000, Math.max(100, Math.round(num / 50) * 50));
}

function mergeSettings(raw: Partial<UserSettings> | null | undefined): UserSettings {
  const editor = raw?.editor;
  const notifications = raw?.notifications;
  const learning = raw?.learning;
  const appearance = raw?.appearance;

  return {
    editor: {
      fontSize: sanitizeFontSize(editor?.fontSize),
      tabSize: sanitizeTabSize(editor?.tabSize),
      wordWrap:
        typeof editor?.wordWrap === 'boolean'
          ? editor.wordWrap
          : DEFAULT_USER_SETTINGS.editor.wordWrap,
      lineNumbers:
        typeof editor?.lineNumbers === 'boolean'
          ? editor.lineNumbers
          : DEFAULT_USER_SETTINGS.editor.lineNumbers,
      minimap:
        typeof editor?.minimap === 'boolean'
          ? editor.minimap
          : DEFAULT_USER_SETTINGS.editor.minimap,
      autoSave:
        typeof editor?.autoSave === 'boolean'
          ? editor.autoSave
          : DEFAULT_USER_SETTINGS.editor.autoSave,
      antiBoredomBreaks:
        typeof editor?.antiBoredomBreaks === 'boolean'
          ? editor.antiBoredomBreaks
          : DEFAULT_USER_SETTINGS.editor.antiBoredomBreaks,
    },
    notifications: {
      validationToasts:
        typeof notifications?.validationToasts === 'boolean'
          ? notifications.validationToasts
          : DEFAULT_USER_SETTINGS.notifications.validationToasts,
      conceptCheckReminders:
        typeof notifications?.conceptCheckReminders === 'boolean'
          ? notifications.conceptCheckReminders
          : DEFAULT_USER_SETTINGS.notifications.conceptCheckReminders,
      mentorReplyAlerts:
        typeof notifications?.mentorReplyAlerts === 'boolean'
          ? notifications.mentorReplyAlerts
          : DEFAULT_USER_SETTINGS.notifications.mentorReplyAlerts,
      streakReminders:
        typeof notifications?.streakReminders === 'boolean'
          ? notifications.streakReminders
          : DEFAULT_USER_SETTINGS.notifications.streakReminders,
      weeklyDigest:
        typeof notifications?.weeklyDigest === 'boolean'
          ? notifications.weeklyDigest
          : DEFAULT_USER_SETTINGS.notifications.weeklyDigest,
    },
    learning: {
      dailyGoalMinutes: sanitizeDailyGoal(learning?.dailyGoalMinutes),
      weeklyXpTarget: sanitizeWeeklyXp(learning?.weeklyXpTarget),
    },
    appearance: {
      sidebarDefault:
        appearance?.sidebarDefault === 'collapsed' || appearance?.sidebarDefault === 'expanded'
          ? appearance.sidebarDefault
          : readSidebarPreference(),
    },
  };
}

export function getUserSettings(overrideScope?: string): UserSettings {
  if (typeof window === 'undefined') {
    return DEFAULT_USER_SETTINGS;
  }

  try {
    const raw = window.localStorage.getItem(getSettingsKey(overrideScope));
    if (!raw) {
      return {
        ...DEFAULT_USER_SETTINGS,
        appearance: {
          sidebarDefault: readSidebarPreference(),
        },
      };
    }
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return mergeSettings(parsed);
  } catch {
    return {
      ...DEFAULT_USER_SETTINGS,
      appearance: {
        sidebarDefault: readSidebarPreference(),
      },
    };
  }
}

export function saveUserSettings(
  next: UserSettings,
  overrideScope?: string,
): UserSettings {
  const sanitized = mergeSettings(next);
  if (typeof window === 'undefined') return sanitized;

  try {
    window.localStorage.setItem(getSettingsKey(overrideScope), JSON.stringify(sanitized));
    window.localStorage.setItem(
      SIDEBAR_COLLAPSE_KEY,
      sanitized.appearance.sidebarDefault === 'collapsed' ? '1' : '0',
    );
  } catch {
    // Ignore storage quota or privacy-mode errors gracefully
  }

  window.dispatchEvent(
    new CustomEvent<UserSettings>(SETTINGS_CHANGED_EVENT, { detail: sanitized }),
  );
  window.dispatchEvent(
    new CustomEvent<boolean>(SIDEBAR_CHANGED_EVENT, {
      detail: sanitized.appearance.sidebarDefault === 'collapsed',
    }),
  );

  return sanitized;
}

export function resetUserSettings(overrideScope?: string): UserSettings {
  return saveUserSettings(DEFAULT_USER_SETTINGS, overrideScope);
}

export function subscribeUserSettings(
  listener: (settings: UserSettings) => void,
): () => void {
  if (typeof window === 'undefined') {
    return () => undefined;
  }

  const handleChange = () => listener(getUserSettings());
  window.addEventListener(SETTINGS_CHANGED_EVENT, handleChange);
  window.addEventListener('devcraft_user_changed', handleChange);
  window.addEventListener('storage', handleChange);

  return () => {
    window.removeEventListener(SETTINGS_CHANGED_EVENT, handleChange);
    window.removeEventListener('devcraft_user_changed', handleChange);
    window.removeEventListener('storage', handleChange);
  };
}

function getWorkspaceDraftPrefixes(email?: string, subject?: string): string[] {
  const stored = getStoredUser();
  const resolvedSubject = (subject ?? stored.subject ?? '').trim().toLowerCase();
  const resolvedEmail = (email ?? stored.email ?? '').trim().toLowerCase();
  const prefixes = new Set<string>();

  if (resolvedSubject) {
    prefixes.add(`devcraft_workspace_${resolvedSubject}_`);
  }
  if (resolvedEmail) {
    prefixes.add(`devcraft_workspace_${resolvedEmail}_`);
  }
  if (prefixes.size === 0) {
    prefixes.add('devcraft_workspace_guest_');
  }

  return Array.from(prefixes);
}

export function countLocalWorkspaceDrafts(email?: string, subject?: string): number {
  if (typeof window === 'undefined') return 0;
  const prefixes = getWorkspaceDraftPrefixes(email, subject);

  let count = 0;
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && prefixes.some((prefix) => key.startsWith(prefix))) {
        count += 1;
      }
    }
  } catch {
    return 0;
  }
  return count;
}

export function clearLocalWorkspaceDrafts(email?: string, subject?: string): number {
  if (typeof window === 'undefined') return 0;
  const prefixes = getWorkspaceDraftPrefixes(email, subject);
  const toRemove: string[] = [];

  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && prefixes.some((prefix) => key.startsWith(prefix))) {
        toRemove.push(key);
      }
    }
    toRemove.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    return 0;
  }

  return toRemove.length;
}
