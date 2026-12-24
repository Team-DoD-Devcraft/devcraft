import { MentorSignup, MentorConfirmation, MentorVerify, MentorHome, MentorAdmin, RoleRoute } from './modules/landing/pages/MentorOnboarding';
import { AuthenticatedRoute } from './components/layout/AuthenticatedRoute';
import {
  Landing,
  Login,
  Signup,
  ForgotPassword,
  AdminMentorApprovals,
  MentorRegister,
  MentorProfileSetup,
  AuthCallback,
} from './modules/landing';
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
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/admin/mentors" element={<AdminMentorApprovals />} />
          <Route path="/mentor/register" element={<MentorRegister />} />
          <Route path="/mentor/profile/setup" element={<MentorProfileSetup />} />
          <Route path="/mentor/signup" element={<MentorSignup />} />
          <Route path="/mentor/confirmation" element={<MentorConfirmation />} />
          <Route path="/mentor/verify" element={<MentorVerify />} />
          <Route element={<AuthenticatedRoute />}>
          <Route element={<RoleRoute role="mentor" />}><Route path="/mentor" element={<MentorHome />} /></Route>
          <Route element={<RoleRoute role="admin" />}><Route path="/admin/central-auth/mentors" element={<MentorAdmin />} /></Route>
          <Route element={<ArenaProvider><Outlet /></ArenaProvider>}>
          <Route element={<AppShell />}>
            <Route element={<RoleRoute role="student" />}>
              <Route path="/dashboard" element={<LaunchpadDashboard />} />
              <Route path="/launchpad" element={<Navigate to="/dashboard" replace />} />
              <Route path="/arena/*" element={<ArenaFeature />} />
              <Route path="/leaderboard/*" element={<ArenaFeature leaderboard />} />
              <Route path="/debug-arena" element={<Navigate to="/arena" replace />} />
            </Route>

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
            <Route path="/blogs/*" element={<ComingSoon />} />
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
