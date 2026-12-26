import { useNavigate } from 'react-router-dom';
import { BriefcaseIcon, GraduationCapIcon, ShieldCheckIcon } from 'lucide-react';
import { setAccessToken } from '../utils/accessToken';
import { saveStoredUser, type UserRole } from '../utils/auth';

function createQuickToken(subject: string): string {
  const encode = (obj: object) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const header = encode({ alg: 'none', typ: 'JWT' });
  const payload = encode({
    sub: subject,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24,
  });
  return `${header}.${payload}.quick`;
}

export function QuickRoleLogin() {
  const navigate = useNavigate();

  function loginAs(role: UserRole) {
    const subject = `quick-${role}`;
    setAccessToken(createQuickToken(subject));
    localStorage.setItem('devcraft_preview_role', role);

    if (role === 'student') {
      saveStoredUser({
        subject,
        role: 'student',
        firstName: 'DevCraft',
        fullName: 'DevCraft Student',
        initials: 'DS',
        email: 'student@devcraft.io',
        username: 'student',
      });
      navigate('/mentorship');
      return;
    }

    if (role === 'mentor') {
      saveStoredUser({
        subject,
        role: 'mentor',
        firstName: 'DevCraft',
        fullName: 'DevCraft Mentor',
        initials: 'DM',
        email: 'mentor@devcraft.io',
        username: 'mentor',
        title: 'Senior Software Engineer',
        skills: ['React', 'Node.js', 'MongoDB', 'System Design'],
      });
      navigate('/mentorship');
      return;
    }

    saveStoredUser({
      subject,
      role: 'admin',
      firstName: 'DevCraft',
      fullName: 'DevCraft Admin',
      initials: 'DA',
      email: 'admin@devcraft.io',
      username: 'admin',
    });
    navigate('/admin');
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 shadow-card">
        <div className="text-center">
          <span className="inline-flex items-center rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
            DevCraft Quick Access
          </span>
          <h1 className="mt-3 text-2xl font-bold text-ink">Select Account Role</h1>
          <p className="mt-1.5 text-sm text-muted">
            Choose a role to preview and test the application.
          </p>
        </div>

        <div className="mt-6 space-y-3">
          <button
            type="button"
            onClick={() => loginAs('student')}
            className="flex w-full items-center gap-3.5 rounded-xl border border-line bg-white p-4 text-left transition hover:border-primary hover:bg-primary-soft/30"
          >
            <div className="rounded-xl bg-primary-soft p-2.5 text-primary">
              <GraduationCapIcon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-ink">Log in as Student</p>
              <p className="text-xs text-muted">
                Open Student Mentorship Hub (AI Mentor, Find Mentors, Sessions, Wallet, Rewards)
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => loginAs('mentor')}
            className="flex w-full items-center gap-3.5 rounded-xl border border-line bg-white p-4 text-left transition hover:border-emerald-500 hover:bg-emerald-50/50"
          >
            <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
              <BriefcaseIcon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-ink">Log in as Mentor</p>
              <p className="text-xs text-muted">
                Open Mentor Hub (Overview, My Sessions, Availability, Pricing)
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => loginAs('admin')}
            className="flex w-full items-center gap-3.5 rounded-xl border border-line bg-white p-4 text-left transition hover:border-slate-400 hover:bg-slate-50"
          >
            <div className="rounded-xl bg-slate-100 p-2.5 text-slate-700">
              <ShieldCheckIcon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-ink">Log in as Admin</p>
              <p className="text-xs text-muted">Open Admin workspace</p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
