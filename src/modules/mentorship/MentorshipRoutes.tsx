import { Navigate, Route, Routes } from 'react-router-dom';
import { MentorshipTabs } from './components/MentorshipTabs';
import { MyRewards } from './pages/MyRewards';
import { CoinWallet } from './pages/CoinWallet';
import { MySessions } from './pages/MySessions';
import { BookSession } from './pages/BookSession';
import { FindMentors } from './pages/FindMentors';
import { AIMentor } from './pages/AIMentor';
import { Overview } from './pages/Overview';

export function MentorshipRoutes() {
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
