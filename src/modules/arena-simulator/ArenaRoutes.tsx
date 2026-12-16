import { AttemptScreen } from './components/AttemptScreen';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ModuleErrorBoundary } from '../../components/ui/ModuleErrorBoundary';
import { ArenaOverview } from './pages/ArenaOverview';
import { ArenaAfterCompletion } from './pages/ArenaAfterCompletion';
import { ChallengeReady } from './pages/ChallengeReady';
import { DebugSession } from './pages/DebugSession';
import { IncorrectFix } from './pages/IncorrectFix';
import { ChallengeComplete } from './pages/ChallengeComplete';
import { NoLivesLeft } from './pages/NoLivesLeft';
import { TimeExpired } from './pages/TimeExpired';
import { Leaderboard } from './pages/Leaderboard';
import { MyXpRank } from './pages/MyXpRank';

export default function ArenaRoutes({ leaderboard }: { leaderboard: boolean }) {
  const { pathname } = useLocation();
  return (
    <ModuleErrorBoundary moduleName={leaderboard ? 'Leaderboard' : 'Debug Arena'}>
      <div className={pathname.endsWith('/session') ? 'mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-6 lg:px-8 lg:py-10' : 'mx-auto w-full max-w-[1240px]'}>
        {leaderboard ? (
          <Routes>
            <Route index element={<Leaderboard />} />
            <Route path="me" element={<MyXpRank />} />
            <Route path="*" element={<Navigate to="/leaderboard" replace />} />
          </Routes>
        ) : (
          <Routes>
            <Route index element={<ArenaOverview />} />
            <Route path="next" element={<ArenaAfterCompletion />} />
            <Route path=":challengeId" element={<ChallengeReady />} />
            <Route path=":challengeId/session" element={<AttemptScreen status="running"><DebugSession /></AttemptScreen>} />
            <Route path=":challengeId/incorrect" element={<AttemptScreen status="incorrect"><IncorrectFix /></AttemptScreen>} />
            <Route path=":challengeId/complete" element={<AttemptScreen status="completed"><ChallengeComplete /></AttemptScreen>} />
            <Route path=":challengeId/no-lives" element={<AttemptScreen status="no-lives"><NoLivesLeft /></AttemptScreen>} />
            <Route path=":challengeId/time-expired" element={<AttemptScreen status="expired"><TimeExpired /></AttemptScreen>} />
            <Route path="*" element={<Navigate to="/arena" replace />} />
          </Routes>
        )}
      </div>
    </ModuleErrorBoundary>
  );
}
