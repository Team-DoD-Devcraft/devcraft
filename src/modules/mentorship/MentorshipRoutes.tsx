import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { getStoredUser } from '../../utils/auth';
import { MentorshipTabs } from './components/MentorshipTabs';
import { MyRewards } from './pages/MyRewards';
import { CoinWallet } from './pages/CoinWallet';
import { MySessions } from './pages/MySessions';
import { BookSession } from './pages/BookSession';
import { FindMentors } from './pages/FindMentors';
import { AIMentor } from './pages/AIMentor';
import { Overview } from './pages/Overview';
import { MentorDashboard } from './pages/MentorDashboard';

export function MentorshipRoutes() {
  const [role, setRole] = useState(() => getStoredUser().role);

  useEffect(() => {
    const syncRole = () => setRole(getStoredUser().role);
    window.addEventListener('devcraft_user_changed', syncRole);
    return () => window.removeEventListener('devcraft_user_changed', syncRole);
  }, []);

  if (role === 'mentor') {
    return (
      <div className="mx-auto max-w-7xl px-6 py-8">
        <Routes>
          <Route index element={<MentorDashboard />} />
          <Route path="mentor" element={<MentorDashboard />} />
          <Route path="*" element={<Navigate to="/mentorship" replace />} />
        </Routes>
      </div>
    );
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
        <Route path="mentor" element={<Navigate to="/mentorship" replace />} />
        <Route path="*" element={<Navigate to="/mentorship" replace />} />
      </Routes>
    </div>
  );
}
