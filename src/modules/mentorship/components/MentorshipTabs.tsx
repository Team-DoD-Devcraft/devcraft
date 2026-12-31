import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  getActiveViewRole,
  isDualStudentMentor,
  setActiveViewRole,
  subscribeActiveViewRole,
} from '../../../utils/activeRole';
import { getStoredUser } from '../../../utils/auth';

const studentTabs = [
  { label: 'Overview', to: '/mentorship', end: true },
  { label: 'AI Mentor', to: '/mentorship/ai-mentor', end: false },
  { label: 'Find Mentors', to: '/mentorship/mentors', end: false },
  { label: 'My Sessions', to: '/mentorship/sessions', end: false },
  { label: 'Coin Wallet', to: '/mentorship/wallet', end: false },
  { label: 'My Rewards', to: '/mentorship/rewards', end: false },
];

const mentorTabs = [
  { label: 'Overview', to: '/mentorship', end: true },
  { label: 'My Sessions', to: '/mentorship/sessions', end: false },
  { label: 'Availability', to: '/mentorship/availability', end: false },
  { label: 'Pricing', to: '/mentorship/pricing', end: false },
];

function readRoleState() {
  const user = getStoredUser();
  return {
    isMentor: getActiveViewRole(user) === 'mentor',
    isDualRole: isDualStudentMentor(user),
  };
}

export function MentorshipTabs() {
  const [{ isMentor, isDualRole }, setRoleState] = useState(readRoleState);

  useEffect(() => {
    const syncRole = () => setRoleState(readRoleState());
    return subscribeActiveViewRole(syncRole);
  }, []);

  const tabs = isMentor ? mentorTabs : studentTabs;

  return (
    <nav
      aria-label="Mentorship navigation"
      className="mb-6 flex flex-wrap items-center justify-between gap-2 overflow-x-auto rounded-2xl border border-line bg-white p-2 shadow-card"
    >
      <div className="flex min-w-max gap-1">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              [
                'rounded-xl px-4 py-3 text-sm font-medium transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                isActive
                  ? 'bg-primary-soft text-primary'
                  : 'text-muted hover:bg-canvas hover:text-ink',
              ].join(' ')
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </div>

      {isDualRole && (
        <div
          role="group"
          aria-label="Switch Mentorship role view"
          className="flex shrink-0 items-center gap-1 rounded-xl border border-line bg-canvas p-1"
        >
          <button
            type="button"
            onClick={() => setActiveViewRole('student')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              !isMentor
                ? 'bg-white text-primary shadow-xs'
                : 'text-muted hover:text-ink'
            }`}
          >
            Student View
          </button>
          <button
            type="button"
            onClick={() => setActiveViewRole('mentor')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              isMentor
                ? 'bg-white text-primary shadow-xs'
                : 'text-muted hover:text-ink'
            }`}
          >
            Mentor View
          </button>
        </div>
      )}
    </nav>
  );
}
