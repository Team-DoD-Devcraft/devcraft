import React, { Suspense, lazy } from 'react';
import { MentorshipRoutes } from './modules/mentorship/MentorshipRoutes';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { Toaster } from 'sonner';

// Master Shared Layout
import { AppShell } from './components/layout/AppShell';
import { ArenaProvider } from './modules/arena-simulator/contexts/ArenaProvider';
import { ScrollToTop } from './components/layout/ScrollToTop';

import { ComingSoon } from './pages/ComingSoon';
import { LaunchpadDashboard } from './pages/LaunchpadDashboard';
import { QuickRoleLogin } from './pages/QuickRoleLogin';

// Feature 01: Guided Coding Workspace
import { GuidedCatalogPage, WorkspacePage } from './modules/guided';
import { GuidedErrorBoundary } from './modules/guided/components/GuidedErrorBoundary';

// Module 01: Theory Dojo
import TheoryDojoRoutes from './modules/theory-dojo/TheoryDojoRoutes';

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
          {/* Quick 3-Role Login */}
          <Route path="/" element={<QuickRoleLogin />} />
          <Route path="/login" element={<QuickRoleLogin />} />
          <Route path="/admin" element={<div className="min-h-screen bg-canvas" />} />

          {/* Main App Layout Shell */}
          <Route element={<ArenaProvider><Outlet /></ArenaProvider>}>
            <Route element={<AppShell />}>
              <Route path="/mentorship/*" element={<MentorshipRoutes />} />
              <Route path="/dashboard" element={<LaunchpadDashboard />} />
              <Route path="/launchpad" element={<Navigate to="/dashboard" replace />} />
              <Route path="/arena/*" element={<ArenaFeature />} />
              <Route path="/leaderboard/*" element={<ArenaFeature leaderboard />} />
              <Route path="/debug-arena" element={<Navigate to="/arena" replace />} />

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
              <Route path="/theory-dojo/*" element={<TheoryDojoRoutes />} />

              {/* Other Feature Modules */}
              <Route path="/blogs/*" element={<ComingSoon />} />
              <Route path="/community/*" element={<ComingSoon />} />

              {/* Utility Pages */}
              <Route path="/settings" element={<ComingSoon />} />
              <Route path="/help" element={<ComingSoon />} />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
