import { MentorConfirmation, MentorInvitationRegister, MentorVerify, MentorHome, MentorAdmin, RoleRoute } from './modules/landing/pages/MentorOnboarding';
import { AuthenticatedRoute } from './components/layout/AuthenticatedRoute';
import {
  Landing,
  Login,
  Signup,
  VerifyEmail,
  ForgotPassword,
  ResetPassword,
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
import { SettingsPage } from './pages/SettingsPage';

// Feature 01: Guided Coding Workspace
import { GuidedCatalogPage, WorkspacePage } from './modules/guided';
import { GuidedErrorBoundary } from './modules/guided/components/GuidedErrorBoundary';

// Module 01: Theory Dojo (eagerly loaded for instant navigation like Mentorship & Guided)
import TheoryDojoRoutes from './modules/theory-dojo/TheoryDojoRoutes';
import { CommunityRoutes } from './modules/blogs-community/CommunityRoutes';

const ArenaRoutes = lazy(() => import('./modules/arena-simulator/ArenaRoutes'));

function ArenaFeature({ leaderboard = false }: { leaderboard?: boolean }) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted">Loading challenges and rankings...</div>}>
      <ArenaRoutes leaderboard={leaderboard} />
    </Suspense>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      {/* Main App Layout Shell */}
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/admin/mentors" element={<Navigate to="/admin/central-auth/mentors" replace />} />
          <Route path="/mentor/register" element={<MentorInvitationRegister />} />
          <Route path="/mentor/signup" element={<Navigate to="/signup?type=mentor" replace />} />
          <Route path="/mentor/confirmation" element={<MentorConfirmation />} />
          <Route path="/mentor/verify" element={<MentorVerify />} />
          <Route element={<AuthenticatedRoute />}>
          <Route element={<RoleRoute role="mentor" />}>
            <Route path="/mentor" element={<MentorHome />} />
            <Route path="/mentor/profile/setup" element={<MentorProfileSetup />} />
          </Route>
          <Route element={<RoleRoute role="admin" />}><Route path="/admin/central-auth/mentors" element={<MentorAdmin />} /></Route>
          <Route element={<ArenaProvider><Outlet /></ArenaProvider>}>
          <Route element={<AppShell />}>
            <Route element={<RoleRoute role="student" />}>
              <Route path="/dashboard" element={<LaunchpadDashboard />} />
              <Route path="/launchpad" element={<Navigate to="/dashboard" replace />} />
              <Route path="/arena/*" element={<ArenaFeature />} />
              <Route path="/leaderboard/*" element={<ArenaFeature leaderboard />} />
              <Route path="/debug-arena" element={<Navigate to="/arena" replace />} />
              <Route path="/mentorship/*" element={<MentorshipRoutes />} />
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
            <Route path="/theory-dojo/*" element={<TheoryDojoRoutes />} />

            {/* Other Feature Modules - Handled by ComingSoon until each member connects their module */}
            <Route path="/blogs/*" element={<ComingSoon />} />
            <Route path="/community/*" element={<CommunityRoutes />} />

            {/* Utility Pages */}
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/app/settings" element={<Navigate to="/settings" replace />} />
            <Route path="/help" element={<ComingSoon />} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
          </Route>
          </Route>
        </Routes>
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
        <AppRoutes />
      </BrowserRouter>
    </MotionConfig>
  );
}
export default App;
