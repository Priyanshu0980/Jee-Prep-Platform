import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '../hooks/useAuth';
import { AppShell } from '../components/layout/AppShell';
import { OrbitLoader } from '../components/ui/OrbitLoader';
import { CanonLoadingScreen } from '../components/ui/CanonLoadingScreen';
import { LandingPage } from '../features/landing/LandingPage';
import { AuthPage } from '../features/auth/AuthPage';
import { AuthCallbackPage } from '../features/auth/AuthCallbackPage';
import { OnboardingPage } from '../features/auth/OnboardingPage';
import { InviteGatePage } from '../features/auth/InviteGatePage';
import { CalendarCallbackPage } from '../features/settings/CalendarCallbackPage';
import { PrivacyPolicyPage } from '../features/legal/PrivacyPolicyPage';
import { TermsPage } from '../features/legal/TermsPage';

const OverviewPage = lazy(() => import('../features/dashboard/OverviewPage').then((m) => ({ default: m.OverviewPage })));
const TodayPage = lazy(() => import('../features/dashboard/TodayPage').then((m) => ({ default: m.TodayPage })));
const FocusPage = lazy(() => import('../features/focus/FocusPage').then((m) => ({ default: m.FocusPage })));
const SyllabusPage = lazy(() => import('../features/syllabus/SyllabusPage').then((m) => ({ default: m.SyllabusPage })));
const TestsPage = lazy(() => import('../features/tests/TestsPage').then((m) => ({ default: m.TestsPage })));
const PracticePage = lazy(() => import('../features/practice/PracticePage').then((m) => ({ default: m.PracticePage })));
const MistakesPage = lazy(() => import('../features/mistakes/MistakesPage').then((m) => ({ default: m.MistakesPage })));
const BacklogPage = lazy(() => import('../features/backlog/BacklogPage').then((m) => ({ default: m.BacklogPage })));
const PlannerPage = lazy(() => import('../features/planner/PlannerPage').then((m) => ({ default: m.PlannerPage })));
const CalendarPage = lazy(() => import('../features/calendar/CalendarPage').then((m) => ({ default: m.CalendarPage })));
const AnalyticsPage = lazy(() => import('../features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const ReportsPage = lazy(() => import('../features/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const MynoWorkspacePage = lazy(() => import('../features/ai/MynoWorkspacePage').then((m) => ({ default: m.MynoWorkspacePage })));
const WorkspacePage = lazy(() => import('../features/workspace/WorkspacePage').then((m) => ({ default: m.WorkspacePage })));
const ProfilePage = lazy(() => import('../features/settings/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const SettingsPage = lazy(() => import('../features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    },
  },
});

function RouteFallback() {
  return (
    <div className="flex min-h-[45vh] items-center justify-center">
      <OrbitLoader label="Connecting to module..." />
    </div>
  );
}

function ProtectedRoute({ children, allowOnboarding = false }: { children: ReactNode; allowOnboarding?: boolean }) {
  const { user, profile, loading, loadingStage, authError, accessStatus, retryBootstrap } = useAuth();

  if (loading || authError) {
    return (
      <CanonLoadingScreen
        statusMessage={loadingStage}
        error={authError}
        onRetry={() => void retryBootstrap()}
      />
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (accessStatus === 'invite_required' || accessStatus === 'owner_bootstrap') {
    return <InviteGatePage />;
  }

  if (!allowOnboarding && profile && !profile.onboarding_completed) {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
}

function AppShellLayout({ children }: { children: ReactNode }) {
  return (
    <ProtectedRoute>
      <AppShell>
        <Suspense fallback={<RouteFallback />}>{children}</Suspense>
      </AppShell>
    </ProtectedRoute>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route path="/privacy" element={<PrivacyPolicyPage />} />
            <Route path="/terms" element={<TermsPage />} />

            {/* Protected Onboarding & Calendar Callback */}
            <Route
              path="/onboarding"
              element={
                <ProtectedRoute allowOnboarding>
                  <OnboardingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/calendar/callback"
              element={
                <ProtectedRoute>
                  <CalendarCallbackPage />
                </ProtectedRoute>
              }
            />

            {/* Protected Hybrid Grouped Navigation Routes */}
            <Route path="/app" element={<AppShellLayout><OverviewPage /></AppShellLayout>} />
            <Route path="/app/today" element={<AppShellLayout><TodayPage /></AppShellLayout>} />
            <Route path="/app/syllabus" element={<AppShellLayout><SyllabusPage /></AppShellLayout>} />
            <Route path="/app/focus" element={<AppShellLayout><FocusPage /></AppShellLayout>} />
            <Route path="/app/practice" element={<AppShellLayout><PracticePage /></AppShellLayout>} />
            <Route path="/app/backlogs" element={<AppShellLayout><BacklogPage /></AppShellLayout>} />
            <Route path="/app/backlog" element={<Navigate to="/app/backlogs" replace />} />
            <Route path="/app/mistakes" element={<AppShellLayout><MistakesPage /></AppShellLayout>} />
            <Route path="/app/tests" element={<AppShellLayout><TestsPage /></AppShellLayout>} />
            <Route path="/app/analytics" element={<AppShellLayout><AnalyticsPage /></AppShellLayout>} />
            <Route path="/app/reports" element={<AppShellLayout><ReportsPage /></AppShellLayout>} />
            <Route path="/app/planner" element={<AppShellLayout><PlannerPage /></AppShellLayout>} />
            <Route path="/app/calendar" element={<AppShellLayout><CalendarPage /></AppShellLayout>} />
            <Route path="/app/myno" element={<AppShellLayout><MynoWorkspacePage /></AppShellLayout>} />
            <Route path="/app/workspace" element={<AppShellLayout><WorkspacePage /></AppShellLayout>} />
            <Route path="/app/profile" element={<AppShellLayout><ProfilePage /></AppShellLayout>} />
            <Route path="/app/settings" element={<AppShellLayout><SettingsPage /></AppShellLayout>} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
