import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  BellIcon,
  CheckCircle2Icon,
  CloudOffIcon,
  Code2Icon,
  DownloadIcon,
  ExternalLinkIcon,
  KeyRoundIcon,
  Loader2Icon,
  LogOutIcon,
  PaletteIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TargetIcon,
  Trash2Icon,
  UserIcon,
} from 'lucide-react';
import { Panel } from '../components/ui/Panel';
import { Button } from '../components/ui/Button';
import {
  fetchGuidedPreferences,
  saveGuidedPreferences,
} from '../modules/guided/services/guidedApi';
import {
  getStoredUser,
  primaryUserRole,
  resolveUserRoles,
  saveStoredUser,
  subscribeStoredUser,
  type DevCraftUser,
  type UserRole,
} from '../utils/auth';
import { logout, roleHome } from '../utils/centralSession';
import {
  clearLocalWorkspaceDrafts,
  countLocalWorkspaceDrafts,
  getUserSettings,
  resetUserSettings,
  saveUserSettings,
  subscribeUserSettings,
  type DailyGoalMinutes,
  type EditorTabSize,
  type SidebarPreference,
  type UserSettings,
} from '../utils/userSettings';

type SettingsTab = 'profile' | 'editor' | 'appearance' | 'notifications' | 'security';

const NAV_TABS: Array<{
  id: SettingsTab;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'profile',
    label: 'Profile',
    description: 'Name, headline & skills',
    icon: UserIcon,
  },
  {
    id: 'editor',
    label: 'Editor & Workspace',
    description: 'Monaco & guided coding',
    icon: Code2Icon,
  },
  {
    id: 'appearance',
    label: 'Appearance & Goals',
    description: 'Sidebar & daily targets',
    icon: PaletteIcon,
  },
  {
    id: 'notifications',
    label: 'Notifications',
    description: 'Toasts & reminders',
    icon: BellIcon,
  },
  {
    id: 'security',
    label: 'Security & Data',
    description: 'Session, export & reset',
    icon: ShieldCheckIcon,
  },
];

const DAILY_GOALS: DailyGoalMinutes[] = [15, 30, 45, 60, 90];

const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  admin: 'bg-violet text-violet-600 border-violet-600/20',
  mentor: 'bg-success-soft text-success border-success/20',
  student: 'bg-brand-tint text-brand border-brand/20',
};

function formatRoleLabel(role: UserRole): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

function isValidTab(value: string | null): value is SettingsTab {
  return (
    value === 'profile' ||
    value === 'editor' ||
    value === 'appearance' ||
    value === 'notifications' ||
    value === 'security'
  );
}

function initialsFromName(name: string, email: string): string {
  const source = name.trim() || email.split('@')[0] || 'L';
  return (
    source
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'L'
  );
}

interface ToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function ToggleRow({ id, label, description, checked, onChange }: ToggleRowProps) {
  return (
    <div className="flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-semibold text-ink cursor-pointer">
          {label}
        </label>
        <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 ${
          checked ? 'bg-brand' : 'bg-slate-200'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-150 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<SettingsTab>(
    isValidTab(initialTab) ? initialTab : 'profile',
  );

  const [user, setUser] = useState<DevCraftUser>(() => getStoredUser());
  const [settings, setSettings] = useState<UserSettings>(() => getUserSettings());

  // Editable profile draft state
  const [fullName, setFullName] = useState(() => getStoredUser().fullName);
  const [title, setTitle] = useState(() => getStoredUser().title ?? '');
  const [skillsInput, setSkillsInput] = useState(() => (getStoredUser().skills ?? []).join(', '));
  const [profileSavedAt, setProfileSavedAt] = useState<number | null>(null);
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'synced' | 'offline'>('idle');
  const syncTimerRef = useRef<number | null>(null);

  // Action states (inline confirmations, no browser confirm())
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClearDrafts, setConfirmClearDrafts] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [draftCount, setDraftCount] = useState(() => countLocalWorkspaceDrafts());

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (isValidTab(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam);
    }
  }, [searchParams, activeTab]);

  useEffect(() => {
    const unsubUser = subscribeStoredUser(() => {
      const next = getStoredUser();
      setUser(next);
      setDraftCount(countLocalWorkspaceDrafts(next.email, next.subject));
    });
    const unsubSettings = subscribeUserSettings((next) => {
      setSettings(next);
    });
    return () => {
      unsubUser();
      unsubSettings();
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, []);

  // Re-sync draft fields when authenticated user identity changes
  useEffect(() => {
    setFullName(user.fullName);
    setTitle(user.title ?? '');
    setSkillsInput((user.skills ?? []).join(', '));
    setDraftCount(countLocalWorkspaceDrafts(user.email, user.subject));
  }, [user.subject, user.email]);

  // Hydrate saved preferences from MongoDB (Guided Workspace backend :5002)
  useEffect(() => {
    if (!user.email.trim()) return;
    let active = true;
    setSyncState('syncing');

    fetchGuidedPreferences().then((remote) => {
      if (!active) return;
      if (!remote) {
        setSyncState('offline');
        return;
      }

      if (remote.updatedAt) {
        const merged = saveUserSettings({
          editor: remote.editor,
          notifications: remote.notifications,
          learning: remote.learning,
          appearance: remote.appearance,
        });
        setSettings(merged);
      }

      if (remote.profile) {
        const current = getStoredUser();
        const remoteName = remote.profile.displayName?.trim();
        const remoteTitle = remote.profile.title?.trim();
        const remoteSkills = Array.isArray(remote.profile.skills) ? remote.profile.skills : undefined;
        const nextName = remoteName || current.fullName;
        const nextParts = nextName.split(/\s+/).filter(Boolean);

        if (remoteName || remoteTitle !== undefined || (remoteSkills && remoteSkills.length > 0)) {
          const updated = saveStoredUser({
            ...current,
            fullName: nextName,
            firstName: nextParts[0] || current.firstName,
            initials: initialsFromName(nextName, current.email),
            title: remoteTitle ?? current.title,
            skills: remoteSkills && remoteSkills.length > 0 ? remoteSkills : current.skills,
          });
          setUser(updated);
          setFullName(updated.fullName);
          setTitle(updated.title ?? '');
          setSkillsInput((updated.skills ?? []).join(', '));
        }
      }

      setSyncState('synced');
    });

    return () => {
      active = false;
    };
  }, [user.subject, user.email]);

  const scheduleRemoteSync = (nextSettings: UserSettings) => {
    if (!user.email.trim()) {
      setSyncState('offline');
      return;
    }
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    setSyncState('syncing');
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void saveGuidedPreferences({
        editor: nextSettings.editor,
        notifications: nextSettings.notifications,
        learning: nextSettings.learning,
        appearance: nextSettings.appearance,
      }).then((saved) => {
        setSyncState(saved ? 'synced' : 'offline');
      });
    }, 400);
  };

  const handleSelectTab = (tab: SettingsTab) => {
    setActiveTab(tab);
    setConfirmReset(false);
    setConfirmClearDrafts(false);
    setSearchParams(tab === 'profile' ? {} : { tab }, { replace: true });
  };

  const updateSettings = (updater: (prev: UserSettings) => UserSettings) => {
    setSettings((prev) => {
      const next = updater(prev);
      const saved = saveUserSettings(next);
      scheduleRemoteSync(saved);
      return saved;
    });
  };

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanedName = fullName.trim();
    if (!cleanedName) {
      toast.error('Display name cannot be empty.');
      return;
    }

    const parts = cleanedName.split(/\s+/).filter(Boolean);
    const parsedSkills = skillsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
    const cleanedTitle = title.trim();

    const updated = saveStoredUser({
      ...user,
      fullName: cleanedName,
      firstName: parts[0] || cleanedName,
      initials: initialsFromName(cleanedName, user.email),
      title: cleanedTitle || undefined,
      skills: parsedSkills,
    });
    setUser(updated);
    setSkillsInput(parsedSkills.join(', '));
    setProfileSavedAt(Date.now());

    if (!user.email.trim()) {
      setSyncState('offline');
      toast.success('Profile preferences updated locally.');
      return;
    }

    setSyncState('syncing');
    const saved = await saveGuidedPreferences({
      profile: {
        displayName: cleanedName,
        title: cleanedTitle || undefined,
        skills: parsedSkills,
      },
    });
    if (saved) {
      setSyncState('synced');
      toast.success('Profile preferences saved to MongoDB.');
    } else {
      setSyncState('offline');
      toast.success('Profile saved locally (backend offline).');
    }
  };

  const handleResetSettings = async () => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    const defaults = resetUserSettings();
    setSettings(defaults);
    setConfirmReset(false);

    if (!user.email.trim()) {
      setSyncState('offline');
      toast.success('Preferences reset to defaults locally.');
      return;
    }

    setSyncState('syncing');
    const saved = await saveGuidedPreferences({
      editor: defaults.editor,
      notifications: defaults.notifications,
      learning: defaults.learning,
      appearance: defaults.appearance,
    });
    setSyncState(saved ? 'synced' : 'offline');
    toast.success(
      saved
        ? 'Preferences reset to defaults and synced.'
        : 'Preferences reset locally (backend offline).',
    );
  };

  const handleClearDrafts = () => {
    const removed = clearLocalWorkspaceDrafts(user.email, user.subject);
    setDraftCount(0);
    setConfirmClearDrafts(false);
    toast.success(
      removed === 0
        ? 'No local workspace drafts found.'
        : `Cleared ${removed} local workspace draft ${removed === 1 ? 'entry' : 'entries'}.`,
    );
  };

  const resolvedRoles = useMemo(() => resolveUserRoles(user), [user]);
  const displayRoles: UserRole[] = resolvedRoles.length > 0 ? resolvedRoles : ['student'];
  const primaryRole: UserRole = primaryUserRole(displayRoles) ?? 'student';
  const homePath = roleHome(primaryRole);

  const handleExportSettings = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: {
        email: user.email || undefined,
        role: primaryRole,
        roles: displayRoles,
        fullName: user.fullName || undefined,
      },
      settings,
    };
    try {
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'devcraft-settings.json';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success('Exported preferences to devcraft-settings.json.');
    } catch {
      toast.error('Could not export preferences in this browser.');
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
      window.location.assign('/login');
    } catch {
      toast.error('Sign out failed. Please try again.');
      setSigningOut(false);
    }
  };

  const avatarInitials = useMemo(
    () => user.initials.trim() || initialsFromName(user.fullName, user.email),
    [user.initials, user.fullName, user.email],
  );

  const previewLines = useMemo(() => {
    const indent = ' '.repeat(settings.editor.tabSize);
    return [
      "import express from 'express';",
      '',
      'const app = express();',
      'app.use(express.json());',
      '',
      "app.get('/api/health', (req, res) => {",
      `${indent}res.json({ status: 'ok', learner: '${user.firstName || 'DevCraft'}', tip: 'Edit font size, tabs, and wrapping above to preview live' });`,
      '});',
      '',
      'export default app;',
    ];
  }, [settings.editor.tabSize, user.firstName]);

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">Settings</h1>
          <p className="mt-1 text-sm text-muted">
            Manage your profile display, code editor, learning goals, and active session.
          </p>
        </div>

        {syncState === 'syncing' && (
          <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-brand/20 bg-brand-tint px-3 py-1 text-xs font-medium text-brand sm:self-auto">
            <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Syncing…
          </span>
        )}
        {syncState === 'synced' && (
          <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-success/20 bg-success-soft px-3 py-1 text-xs font-medium text-success sm:self-auto">
            <CheckCircle2Icon className="h-3.5 w-3.5" aria-hidden="true" />
            Synced with MongoDB
          </span>
        )}
        {syncState === 'offline' && (
          <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-warning/25 bg-warning-soft px-3 py-1 text-xs font-medium text-warning sm:self-auto">
            <CloudOffIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Saved locally (backend offline)
          </span>
        )}
      </div>

      {/* Layout Grid */}
      <div className="grid gap-6 lg:grid-cols-[248px_minmax(0,1fr)]">
        {/* Sidebar Navigation */}
        <nav aria-label="Settings sections" className="lg:sticky lg:top-24 lg:self-start">
          <div className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group flex shrink-0 items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand lg:w-full ${
                    isActive
                      ? 'border-brand/25 bg-brand-tint text-brand shadow-sm'
                      : 'border-transparent bg-white/70 text-ink-soft hover:border-line hover:bg-white hover:text-ink lg:bg-transparent'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-brand' : 'text-muted group-hover:text-ink'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold leading-tight">{tab.label}</span>
                    <span className="hidden text-[11px] font-normal text-muted lg:block mt-0.5 truncate">
                      {tab.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Active Section */}
        <div className="min-w-0 space-y-5">
          {activeTab === 'profile' && (
            <Panel className="p-6 sm:p-7">
              <div className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand text-lg font-bold text-white shadow-button">
                    {avatarInitials}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-ink truncate">
                        {user.fullName || user.email || 'DevCraft Learner'}
                      </h2>
                      {displayRoles.map((role) => (
                        <span
                          key={role}
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ROLE_BADGE_STYLES[role]}`}
                        >
                          {formatRoleLabel(role)}
                        </span>
                      ))}
                    </div>
                    <p className="mt-0.5 text-sm text-muted truncate">
                      {user.email || 'Signed in via Central Auth'}
                    </p>
                  </div>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="mt-6 space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="settings-full-name" className="block text-xs font-semibold uppercase tracking-wide text-muted">
                      Display name
                    </label>
                    <input
                      id="settings-full-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your full name"
                      className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                    />
                  </div>

                  <div>
                    <label htmlFor="settings-email" className="block text-xs font-semibold uppercase tracking-wide text-muted">
                      Email address
                    </label>
                    <input
                      id="settings-email"
                      type="email"
                      value={user.email}
                      readOnly
                      disabled
                      className="mt-1.5 w-full cursor-not-allowed rounded-xl border border-line bg-subtle px-3.5 py-2.5 text-sm text-muted"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="settings-title" className="block text-xs font-semibold uppercase tracking-wide text-muted">
                    Headline / Role title
                  </label>
                  <input
                    id="settings-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Full-Stack MERN Learner or Senior Engineer"
                    className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>

                <div>
                  <label htmlFor="settings-skills" className="block text-xs font-semibold uppercase tracking-wide text-muted">
                    Focus skills
                  </label>
                  <input
                    id="settings-skills"
                    type="text"
                    value={skillsInput}
                    onChange={(e) => setSkillsInput(e.target.value)}
                    placeholder="React, Express, MongoDB, TypeScript"
                    className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                  <p className="mt-1.5 text-xs text-muted">
                    Separate skills with commas (up to 12).
                  </p>
                </div>

                {user.subject && (
                  <div className="rounded-xl border border-line bg-canvas px-4 py-3 text-xs text-muted">
                    <span className="font-semibold text-ink-soft">Account ID:</span>{' '}
                    <code className="font-mono text-ink">{user.subject}</code>
                  </div>
                )}

                <div className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-muted">
                    Display preferences sync to MongoDB (Guided Workspace backend). Email, role, and password remain managed by Central Auth.
                  </p>
                  <div className="flex items-center gap-3 shrink-0">
                    {profileSavedAt && (
                      <span className="text-xs font-medium text-success">Saved</span>
                    )}
                    <Button type="submit">Save profile</Button>
                  </div>
                </div>
              </form>
            </Panel>
          )}

          {activeTab === 'editor' && (
            <div className="space-y-5">
              <Panel className="p-6 sm:p-7">
                <h2 className="text-lg font-bold text-ink">Editor &amp; Guided Workspace</h2>
                <p className="mt-1 text-sm text-muted">
                  Changes apply immediately to the Monaco editor in Guided Workspace and persist per account in this browser.
                </p>

                <div className="mt-6 grid gap-6 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="settings-font-size" className="text-sm font-semibold text-ink">
                        Font size
                      </label>
                      <span className="rounded-md bg-brand-tint px-2 py-0.5 font-mono text-xs font-semibold text-brand">
                        {settings.editor.fontSize}px
                      </span>
                    </div>
                    <input
                      id="settings-font-size"
                      type="range"
                      min={12}
                      max={20}
                      step={1}
                      value={settings.editor.fontSize}
                      onChange={(e) =>
                        updateSettings((prev) => ({
                          ...prev,
                          editor: { ...prev.editor, fontSize: Number(e.target.value) },
                        }))
                      }
                      className="mt-3 w-full accent-brand cursor-pointer"
                    />
                    <div className="mt-1 flex justify-between text-[11px] text-muted">
                      <span>12px</span>
                      <span>16px</span>
                      <span>20px</span>
                    </div>
                  </div>

                  <div>
                    <span className="block text-sm font-semibold text-ink">Tab size</span>
                    <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Tab size">
                      {([2, 4] as EditorTabSize[]).map((size) => {
                        const selected = settings.editor.tabSize === size;
                        return (
                          <button
                            key={size}
                            type="button"
                            onClick={() =>
                              updateSettings((prev) => ({
                                ...prev,
                                editor: { ...prev.editor, tabSize: size },
                              }))
                            }
                            aria-pressed={selected}
                            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                              selected
                                ? 'border-brand bg-brand-tint text-brand'
                                : 'border-line bg-white text-ink-soft hover:bg-subtle'
                            }`}
                          >
                            {size} spaces
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Live Preview */}
                <div className="mt-6 overflow-hidden rounded-xl border border-navy-700 bg-[#090C10]">
                  <div className="flex items-center justify-between border-b border-white/10 bg-[#0D1117] px-4 py-2 text-[11px] font-mono text-white/60">
                    <span>server.js — Live preview</span>
                    <span>
                      {settings.editor.fontSize}px · {settings.editor.tabSize} spaces · wrap{' '}
                      {settings.editor.wordWrap ? 'on' : 'off'}
                    </span>
                  </div>
                  <pre
                    className={`code-scroll p-4 font-mono text-syntax-base leading-relaxed ${
                      settings.editor.wordWrap ? 'whitespace-pre-wrap break-words' : 'overflow-x-auto whitespace-pre'
                    }`}
                    style={{ fontSize: `${settings.editor.fontSize}px` }}
                  >
                    {previewLines.map((line, index) => (
                      <div key={index} className="flex gap-4">
                        {settings.editor.lineNumbers && (
                          <span className="w-5 shrink-0 select-none text-right text-white/30">
                            {index + 1}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">{line || ' '}</span>
                      </div>
                    ))}
                  </pre>
                </div>

                <div className="mt-6 divide-y divide-line border-t border-line pt-4">
                  <ToggleRow
                    id="toggle-word-wrap"
                    label="Word wrap"
                    description="Wrap long lines inside the code editor viewport instead of scrolling horizontally."
                    checked={settings.editor.wordWrap}
                    onChange={(wordWrap) =>
                      updateSettings((prev) => ({
                        ...prev,
                        editor: { ...prev.editor, wordWrap },
                      }))
                    }
                  />
                  <ToggleRow
                    id="toggle-line-numbers"
                    label="Line numbers"
                    description="Display line numbers along the left gutter of the editor."
                    checked={settings.editor.lineNumbers}
                    onChange={(lineNumbers) =>
                      updateSettings((prev) => ({
                        ...prev,
                        editor: { ...prev.editor, lineNumbers },
                      }))
                    }
                  />
                  <ToggleRow
                    id="toggle-minimap"
                    label="Minimap"
                    description="Show the miniature code overview bar on the right edge of Monaco."
                    checked={settings.editor.minimap}
                    onChange={(minimap) =>
                      updateSettings((prev) => ({
                        ...prev,
                        editor: { ...prev.editor, minimap },
                      }))
                    }
                  />
                  <ToggleRow
                    id="toggle-auto-save"
                    label="Auto-save workspace drafts"
                    description="Automatically persist file buffers to browser storage and sync progress to the Guided Workspace backend."
                    checked={settings.editor.autoSave}
                    onChange={(autoSave) =>
                      updateSettings((prev) => ({
                        ...prev,
                        editor: { ...prev.editor, autoSave },
                      }))
                    }
                  />
                  <ToggleRow
                    id="toggle-meme-breaks"
                    label="Anti-boredom break suggestions"
                    description="Show contextual coding meme breaks after 3 consecutive failed attempts or 15 minutes of continuous coding."
                    checked={settings.editor.antiBoredomBreaks}
                    onChange={(antiBoredomBreaks) =>
                      updateSettings((prev) => ({
                        ...prev,
                        editor: { ...prev.editor, antiBoredomBreaks },
                      }))
                    }
                  />
                </div>
              </Panel>
            </div>
          )}

          {activeTab === 'appearance' && (
            <div className="space-y-5">
              <Panel className="p-6 sm:p-7">
                <h2 className="text-lg font-bold text-ink">Appearance &amp; Navigation</h2>
                <p className="mt-1 text-sm text-muted">
                  Choose how the DevCraft shell behaves while you learn.
                </p>

                <div className="mt-5 grid gap-3 sm:grid-cols-2" role="group" aria-label="Sidebar layout">
                  {(
                    [
                      {
                        value: 'expanded',
                        label: 'Expanded sidebar',
                        description: 'Always display module labels next to navigation icons.',
                        icon: PanelLeftOpenIcon,
                      },
                      {
                        value: 'collapsed',
                        label: 'Collapsed sidebar',
                        description: 'Keep a compact icon rail for extra coding space.',
                        icon: PanelLeftCloseIcon,
                      },
                    ] as Array<{
                      value: SidebarPreference;
                      label: string;
                      description: string;
                      icon: React.ComponentType<{ className?: string }>;
                    }>
                  ).map((option) => {
                    const Icon = option.icon;
                    const selected = settings.appearance.sidebarDefault === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          updateSettings((prev) => ({
                            ...prev,
                            appearance: { sidebarDefault: option.value },
                          }))
                        }
                        className={`flex items-start gap-3.5 rounded-xl border p-4 text-left transition-colors ${
                          selected
                            ? 'border-brand bg-brand-tint text-brand shadow-sm'
                            : 'border-line bg-white text-ink hover:bg-subtle'
                        }`}
                      >
                        <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                        <span>
                          <span className="block text-sm font-semibold">{option.label}</span>
                          <span className="mt-0.5 block text-xs text-muted">{option.description}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-5 flex items-start gap-3 rounded-xl border border-line bg-canvas px-4 py-3 text-xs text-muted">
                  <SparklesIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                  <p>
                    Animations automatically respect your operating system&apos;s{' '}
                    <span className="font-semibold text-ink-soft">Reduced Motion</span> accessibility setting.
                  </p>
                </div>
              </Panel>

              <Panel className="p-6 sm:p-7">
                <div className="flex items-center gap-2.5">
                  <TargetIcon className="h-5 w-5 text-brand" aria-hidden="true" />
                  <h2 className="text-lg font-bold text-ink">Learning Goals</h2>
                </div>
                <p className="mt-1 text-sm text-muted">
                  Set your personal daily practice target and weekly XP milestone.
                </p>

                <div className="mt-6 space-y-6">
                  <div>
                    <span className="block text-sm font-semibold text-ink">Daily coding goal</span>
                    <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Daily coding goal">
                      {DAILY_GOALS.map((mins) => {
                        const selected = settings.learning.dailyGoalMinutes === mins;
                        return (
                          <button
                            key={mins}
                            type="button"
                            aria-pressed={selected}
                            onClick={() =>
                              updateSettings((prev) => ({
                                ...prev,
                                learning: { ...prev.learning, dailyGoalMinutes: mins },
                              }))
                            }
                            className={`rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
                              selected
                                ? 'border-brand bg-brand text-white shadow-button'
                                : 'border-line bg-white text-ink-soft hover:bg-subtle'
                            }`}
                          >
                            {mins} min / day
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="settings-weekly-xp" className="text-sm font-semibold text-ink">
                        Weekly XP target
                      </label>
                      <span className="rounded-md bg-brand-tint px-2 py-0.5 font-mono text-xs font-semibold text-brand">
                        {settings.learning.weeklyXpTarget} XP
                      </span>
                    </div>
                    <input
                      id="settings-weekly-xp"
                      type="range"
                      min={100}
                      max={5000}
                      step={50}
                      value={settings.learning.weeklyXpTarget}
                      onChange={(e) =>
                        updateSettings((prev) => ({
                          ...prev,
                          learning: { ...prev.learning, weeklyXpTarget: Number(e.target.value) },
                        }))
                      }
                      className="mt-3 w-full accent-brand cursor-pointer"
                    />
                    <div className="mt-1 flex justify-between text-[11px] text-muted">
                      <span>100 XP</span>
                      <span>2,500 XP</span>
                      <span>5,000 XP</span>
                    </div>
                  </div>
                </div>
              </Panel>
            </div>
          )}

          {activeTab === 'notifications' && (
            <Panel className="p-6 sm:p-7">
              <h2 className="text-lg font-bold text-ink">Notifications &amp; Reminders</h2>
              <p className="mt-1 text-sm text-muted">
                Choose which alerts you want to see while working through modules. Saved locally in this browser until account-level notifications sync with Central Auth.
              </p>

              <div className="mt-6 divide-y divide-line">
                <ToggleRow
                  id="notif-validation"
                  label="Validation result toasts"
                  description="Display success and failure notifications after running code checks in Guided Workspace."
                  checked={settings.notifications.validationToasts}
                  onChange={(validationToasts) =>
                    updateSettings((prev) => ({
                      ...prev,
                      notifications: { ...prev.notifications, validationToasts },
                    }))
                  }
                />
                <ToggleRow
                  id="notif-concept"
                  label="Concept checkpoint reminders"
                  description="Highlight prerequisite concept checks when starting a new guided step."
                  checked={settings.notifications.conceptCheckReminders}
                  onChange={(conceptCheckReminders) =>
                    updateSettings((prev) => ({
                      ...prev,
                      notifications: { ...prev.notifications, conceptCheckReminders },
                    }))
                  }
                />
                <ToggleRow
                  id="notif-mentor"
                  label="Mentor reply alerts"
                  description="Alert me when a mentor responds or updates a scheduled session."
                  checked={settings.notifications.mentorReplyAlerts}
                  onChange={(mentorReplyAlerts) =>
                    updateSettings((prev) => ({
                      ...prev,
                      notifications: { ...prev.notifications, mentorReplyAlerts },
                    }))
                  }
                />
                <ToggleRow
                  id="notif-streak"
                  label="Streak reminders"
                  description="Keep daily streak check-in prompts enabled on your dashboard."
                  checked={settings.notifications.streakReminders}
                  onChange={(streakReminders) =>
                    updateSettings((prev) => ({
                      ...prev,
                      notifications: { ...prev.notifications, streakReminders },
                    }))
                  }
                />
                <ToggleRow
                  id="notif-digest"
                  label="Weekly progress digest"
                  description="Opt in to a weekly summary of completed steps, XP earned, and active streaks."
                  checked={settings.notifications.weeklyDigest}
                  onChange={(weeklyDigest) =>
                    updateSettings((prev) => ({
                      ...prev,
                      notifications: { ...prev.notifications, weeklyDigest },
                    }))
                  }
                />
              </div>
            </Panel>
          )}

          {activeTab === 'security' && (
            <div className="space-y-5">
              <Panel className="p-6 sm:p-7">
                <h2 className="text-lg font-bold text-ink">Account &amp; Session</h2>
                <p className="mt-1 text-sm text-muted">
                  Authentication, role access, and password security are managed by Central Auth.
                </p>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-line bg-canvas p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">Signed in as</p>
                    <p className="mt-1 text-sm font-semibold text-ink truncate">
                      {user.email || 'Active session'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {displayRoles.map((role) => (
                        <span
                          key={role}
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${ROLE_BADGE_STYLES[role]}`}
                        >
                          {formatRoleLabel(role)} access
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-line bg-canvas p-4 flex flex-col justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Password &amp; Recovery</p>
                      <p className="mt-1 text-xs text-muted">
                        Need to reset your password or check your role workspace?
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        to="/forgot-password"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle transition-colors"
                      >
                        <KeyRoundIcon className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                        Reset password
                      </Link>
                      <Link
                        to={homePath}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-subtle transition-colors"
                      >
                        <ExternalLinkIcon className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                        Role home
                      </Link>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-ink">Sign out of DevCraft</p>
                    <p className="text-xs text-muted">Ends your current Central Auth session in this browser.</p>
                  </div>
                  <Button
                    variant="secondary"
                    onClick={() => void handleSignOut()}
                    disabled={signingOut}
                    className="gap-2 border-danger/25 text-danger hover:bg-danger-soft"
                  >
                    <LogOutIcon className="h-4 w-4" aria-hidden="true" />
                    {signingOut ? 'Signing out...' : 'Sign out'}
                  </Button>
                </div>
              </Panel>

              <Panel className="p-6 sm:p-7">
                <h2 className="text-lg font-bold text-ink">Preferences Data &amp; Maintenance</h2>
                <p className="mt-1 text-sm text-muted">
                  Export your local settings or clear cached browser state without affecting your MongoDB server progress.
                </p>

                <div className="mt-5 divide-y divide-line">
                  <div className="flex flex-col gap-3 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-ink">Export preferences</p>
                      <p className="text-xs text-muted">Download a JSON backup of your editor, goal, and notification settings.</p>
                    </div>
                    <Button variant="secondary" size="sm" onClick={handleExportSettings} className="gap-1.5 shrink-0">
                      <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      Export JSON
                    </Button>
                  </div>

                  <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-ink">Reset preferences to defaults</p>
                      <p className="text-xs text-muted">Restores default editor size, sidebar layout, goals, and toggles.</p>
                    </div>
                    {confirmReset ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>
                          Cancel
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={handleResetSettings}
                          className="bg-danger hover:bg-danger-700"
                        >
                          Confirm reset
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setConfirmReset(true)}
                        className="gap-1.5 shrink-0"
                      >
                        <RotateCcwIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        Reset defaults
                      </Button>
                    )}
                  </div>

                  <div className="flex flex-col gap-3 py-4 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-ink">Clear local Guided Workspace drafts</p>
                      <p className="text-xs text-muted">
                        Removes {draftCount} cached draft {draftCount === 1 ? 'key' : 'keys'} from this browser. Saved server progress in MongoDB is not affected.
                      </p>
                    </div>
                    {confirmClearDrafts ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <Button variant="ghost" size="sm" onClick={() => setConfirmClearDrafts(false)}>
                          Cancel
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={handleClearDrafts}
                          className="bg-danger hover:bg-danger-700"
                        >
                          Confirm clear
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setConfirmClearDrafts(true)}
                        disabled={draftCount === 0}
                        className="gap-1.5 shrink-0 text-danger border-danger/25 hover:bg-danger-soft disabled:text-muted disabled:border-line"
                      >
                        <Trash2Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        Clear drafts
                      </Button>
                    )}
                  </div>
                </div>
              </Panel>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default SettingsPage;
