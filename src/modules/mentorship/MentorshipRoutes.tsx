import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { getStoredUser, userHasRole } from '../../utils/auth';
import { MentorshipTabs } from './components/MentorshipTabs';
import { MyRewards } from './pages/MyRewards';
import { CoinWallet } from './pages/CoinWallet';
import { MySessions } from './pages/MySessions';
import { BookSession } from './pages/BookSession';
import { FindMentors } from './pages/FindMentors';
import { AIMentor } from './pages/AIMentor';
import { Overview } from './pages/Overview';
import { MentorOverview } from './pages/mentor/MentorOverview';
import { MentorSessions } from './pages/mentor/MentorSessions';
import { MentorAvailability } from './pages/mentor/MentorAvailability';
import { MentorPricing } from './pages/mentor/MentorPricing';

function isMentorOnlyUser(): boolean {
  const user = getStoredUser();
  // Keep Student+Mentor accounts in learner workflows and do not auto-grant Mentor Hub
  // until the Mentorship backend verifies Central Auth bearer tokens and subject ownership.
  return userHasRole(user, 'mentor') && !userHasRole(user, 'student');
}

export function MentorshipRoutes() {
  const [isMentor, setIsMentor] = useState(isMentorOnlyUser);

  useEffect(() => {
    const syncRole = () => setIsMentor(isMentorOnlyUser());
    window.addEventListener('devcraft_user_changed', syncRole);
    window.addEventListener('storage', syncRole);
    return () => {
      window.removeEventListener('devcraft_user_changed', syncRole);
      window.removeEventListener('storage', syncRole);
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <MentorshipTabs />

      {isMentor ? (
        <Routes>
          <Route index element={<MentorOverview />} />
          <Route path="sessions" element={<MentorSessions />} />
          <Route path="availability" element={<MentorAvailability />} />
          <Route path="pricing" element={<MentorPricing />} />
          <Route path="*" element={<Navigate to="/mentorship" replace />} />
        </Routes>
      ) : (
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
      )}
    </div>
  );
}
