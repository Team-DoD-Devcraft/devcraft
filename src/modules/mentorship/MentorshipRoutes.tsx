import { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { getStoredUser, primaryUserRole, resolveUserRoles, userHasRole } from '../../utils/auth';
import { roleHome } from '../../utils/centralSession';
import { MentorshipTabs } from './components/MentorshipTabs';
import { MyRewards } from './pages/MyRewards';
import { CoinWallet } from './pages/CoinWallet';
import { MySessions } from './pages/MySessions';
import { BookSession } from './pages/BookSession';
import { FindMentors } from './pages/FindMentors';
import { AIMentor } from './pages/AIMentor';
import { Overview } from './pages/Overview';

function roleFlags() {
  const user = getStoredUser();
  return {
    isStudent: userHasRole(user, 'student'),
    isMentor: userHasRole(user, 'mentor'),
    roles: resolveUserRoles(user),
  };
}

export function MentorshipRoutes() {
  const [{ isStudent, isMentor, roles }, setState] = useState(roleFlags);

  useEffect(() => {
    const syncRole = () => setState(roleFlags());
    window.addEventListener('devcraft_user_changed', syncRole);
    window.addEventListener('storage', syncRole);
    return () => {
      window.removeEventListener('devcraft_user_changed', syncRole);
      window.removeEventListener('storage', syncRole);
    };
  }, []);

  if (!isStudent) {
    if (isMentor) {
      return (
        <div className="mx-auto max-w-3xl px-6 py-10">
          <section className="rounded-2xl border border-line bg-white p-6 shadow-card space-y-3">
            <h1 className="text-xl font-bold text-ink">Mentor Hub integration pending</h1>
            <p className="text-sm text-muted">
              Mentor Hub workflows are temporarily unavailable until the Mentorship backend verifies Central Auth bearer credentials and binds mentor profiles to the authenticated account subject.
            </p>
            <Link
              to="/mentor"
              className="inline-flex items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover"
            >
              Go to Mentor account
            </Link>
          </section>
        </div>
      );
    }
    return <Navigate to={roleHome(primaryUserRole(roles))} replace />;
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <MentorshipTabs />

      <Routes>
        <Route index element={<Overview />} />
        <Route path="ai-mentor" element={<AIMentor />} />
        <Route path="mentors" element={<FindMentors />} />
        <Route path="mentors/:mentorId/book" element={<BookSession />} />
        <Route path="sessions" element={<MySessions />} />
        <Route path="wallet" element={<CoinWallet />} />
        <Route path="rewards" element={<MyRewards />} />
        <Route path="*" element={<Navigate to="/mentorship" replace />} />
      </Routes>
    </div>
  );
}
