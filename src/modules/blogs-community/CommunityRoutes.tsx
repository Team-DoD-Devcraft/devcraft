import { Navigate, Route, Routes } from 'react-router-dom';
import CommunityChatPage from './pages/CommunityChatPage';
import CommunityCreatePage from './pages/CommunityCreatePage';
import CommunityExplorePage from './pages/CommunityExplorePage';
import CommunityMyPage from './pages/CommunityMyPage';

export function CommunityRoutes() {
  return (
    <Routes>
      <Route index element={<CommunityExplorePage />} />
      <Route path="mine" element={<CommunityMyPage />} />
      <Route path="create" element={<CommunityCreatePage />} />
      <Route path="chat" element={<CommunityChatPage />} />
      <Route path="*" element={<Navigate to="/community" replace />} />
    </Routes>
  );
}

export default CommunityRoutes;
