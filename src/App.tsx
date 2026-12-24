import { AuthenticatedRoute } from './components/layout/AuthenticatedRoute';
import { Landing, Login, Signup, ForgotPassword } from './modules/landing';
import React, { Suspense, lazy } from 'react';
import { MentorshipRoutes } from './modules/mentorship/MentorshipRoutes';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Toaster } from 'sonner';

// Master Shared Layout
import { AppShell } from './components/layout/AppShell';
import { ArenaProvider } from './modules/arena-simulator/contexts/ArenaProvider';
import { ScrollToTop } from './components/layout/ScrollToTop';

// Placeholder view for modules being developed by team members
import { ComingSoon } from './pages/ComingSoon';
import { LaunchpadDashboard } from './pages/LaunchpadDashboard';
import { BlogExplorePage } from './modules/blogs-community/pages/BlogExplorePage';
import { BlogArticlePage } from './modules/blogs-community/pages/BlogArticlePage';
import { BlogWritePage } from './modules/blogs-community/pages/BlogWritePage';
import { BlogMyPage } from './modules/blogs-community/pages/BlogMyPage';
import { BlogSavedPage } from './modules/blogs-community/pages/BlogSavedPage';
import { CommunityExplorePage } from './modules/blogs-community/pages/CommunityExplorePage';
import { CommunityMyPage } from './modules/blogs-community/pages/CommunityMyPage';
import { CommunityChatPage } from './modules/blogs-community/pages/CommunityChatPage';
import { CommunityCreatePage } from './modules/blogs-community/pages/CommunityCreatePage';

// Feature 01: Guided Coding Workspace
import { GuidedCatalogPage, WorkspacePage } from './modules/guided';
import { GuidedErrorBoundary } from './modules/guided/components/GuidedErrorBoundary';

// Module 01: Theory Dojo (lazy-loaded + ErrorBoundary isolated inside TheoryDojoRoutes)
const TheoryDojoRoutes = lazy(() => import('./modules/theory-dojo/TheoryDojoRoutes'));

const ArenaRoutes = lazy(() => import('./modules/arena-simulator/ArenaRoutes'));

function ArenaFeature({ leaderboard = false }: { leaderboard?: boolean }) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted">Loading challenges and rankings...</div>}>
      <ArenaRoutes leaderboard={leaderboard} />
    </Suspense>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ScrollToTop />
        <Toaster
          position="bottom-right"
          richColors
          closeButton
          toastOptions={{ style: { fontFamily: 'Inter, sans-serif' } }}
        />
        <Routes>
          {/* Main App Layout Shell */}
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route element={<AuthenticatedRoute />}>
          <Route element={<ArenaProvider><Outlet /></ArenaProvider>}>
          <Route element={<AppShell />}>
            {/* Dashboard / Launchpad */}

            <Route path="/dashboard" element={<LaunchpadDashboard />} />
            <Route path="/launchpad" element={<Navigate to="/dashboard" replace />} />


            {/* Blog Module */}
            <Route path="/blogs" element={<BlogExplorePage />} />
            <Route path="/blogs/write" element={<BlogWritePage />} />
            <Route path="/blogs/mine" element={<BlogMyPage />} />
            <Route path="/blogs/saved" element={<BlogSavedPage />} />
            <Route path="/blogs/:slug" element={<BlogArticlePage />} />

            {/* Feature 01: Guided Coding Workspace */}
            <Route
              path="/guided"
              element={
                <GuidedErrorBoundary>
                  <GuidedCatalogPage />
                </GuidedErrorBoundary>
              }
            />
            <Route
              path="/guided/:projectId/workspace"
              element={
                <GuidedErrorBoundary>
                  <WorkspacePage />
                </GuidedErrorBoundary>
              }
            />
            <Route path="/guided/*" element={<Navigate to="/guided" replace />} />
            <Route path="/workspace" element={<Navigate to="/guided/mern-task-manager/workspace" replace />} />
            <Route path="/guided-workspace" element={<Navigate to="/guided" replace />} />

            {/* Module 01: Theory Dojo */}
            <Route
              path="/theory-dojo/*"
              element={
                <Suspense fallback={<div className="p-8 text-sm text-muted">Loading Theory Dojo...</div>}>
                  <TheoryDojoRoutes />
                </Suspense>
              }
            />

            {/* Other Feature Modules - Handled by ComingSoon until each member connects their module */}
            <Route path="/arena/*" element={<ArenaFeature />} />
            <Route path="/leaderboard/*" element={<ArenaFeature leaderboard />} />
            <Route path="/debug-arena" element={<Navigate to="/arena" replace />} />

            <Route path="/blogs/*" element={<ComingSoon />} />
            <Route path="/community" element={<CommunityExplorePage />} />
            <Route path="/community/mine" element={<CommunityMyPage />} />
            <Route path="/community/chat" element={<CommunityChatPage />} />
            <Route path="/community/create" element={<CommunityCreatePage />} />
            <Route path="/community/*" element={<ComingSoon />} />
            <Route path="/mentorship/*" element={<MentorshipRoutes />} />

            {/* Utility Pages */}
            <Route path="/settings" element={<ComingSoon />} />
            <Route path="/help" element={<ComingSoon />} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
          </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
}
export default App;
