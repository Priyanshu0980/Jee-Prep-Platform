import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '../hooks/useAuth';
import { AppShell } from '../components/layout/AppShell';
import { LandingPage } from '../features/landing/LandingPage';
import { AuthPage } from '../features/auth/AuthPage';
import { AuthCallbackPage } from '../features/auth/AuthCallbackPage';
import { OnboardingPage } from '../features/auth/OnboardingPage';
import { CalendarCallbackPage } from '../features/settings/CalendarCallbackPage';

// Route-level code splitting for fast initial landing-page load
const DashboardPage = lazy(() => import('../features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const FocusPage = lazy(() => import('../features/focus/FocusPage').then((m) => ({ default: m.FocusPage })));
const SyllabusPage = lazy(() => import('../features/syllabus/SyllabusPage').then((m) => ({ default: m.SyllabusPage })));
const TestsPage = lazy(() => import('../features/tests/TestsPage').then((m) => ({ default: m.TestsPage })));
const PracticePage = lazy(() => import('../features/practice/PracticePage').then((m) => ({ default: m.PracticePage })));
const MistakesPage = lazy(() => import('../features/mistakes/MistakesPage').then((m) => ({ default: m.MistakesPage })));
const BacklogPage = lazy(() => import('../features/backlog/BacklogPage').then((m) => ({ default: m.BacklogPage })));
const PlannerPage = lazy(() => import('../features/planner/PlannerPage').then((m) => ({ default: m.PlannerPage })));
const AnalyticsPage = lazy(() => import('../features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const AiMentorPage = lazy(() => import('../features/ai/AiMentorPage').then((m) => ({ default: m.AiMentorPage })));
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
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-[var(--text-secondary)]">
      Loading workspace...
    </div>
  );
}

function ProtectedRoute({ children, allowOnboarding = false }: { children: ReactNode; allowOnboarding?: boolean }) {
  const { user, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-base)] text-sm text-[var(--text-secondary)]">
        Checking session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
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

            {/* Protected Workspace Routes */}
            <Route path="/app" element={<AppShellLayout><DashboardPage /></AppShellLayout>} />
            <Route path="/app/focus" element={<AppShellLayout><FocusPage /></AppShellLayout>} />
            <Route path="/app/syllabus" element={<AppShellLayout><SyllabusPage /></AppShellLayout>} />
            <Route path="/app/tests" element={<AppShellLayout><TestsPage /></AppShellLayout>} />
            <Route path="/app/practice" element={<AppShellLayout><PracticePage /></AppShellLayout>} />
            <Route path="/app/mistakes" element={<AppShellLayout><MistakesPage /></AppShellLayout>} />
            <Route path="/app/backlog" element={<AppShellLayout><BacklogPage /></AppShellLayout>} />
            <Route path="/app/planner" element={<AppShellLayout><PlannerPage /></AppShellLayout>} />
            <Route path="/app/analytics" element={<AppShellLayout><AnalyticsPage /></AppShellLayout>} />
            <Route path="/app/ai" element={<AppShellLayout><AiMentorPage /></AppShellLayout>} />
            <Route path="/app/settings" element={<AppShellLayout><SettingsPage /></AppShellLayout>} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
