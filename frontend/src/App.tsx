import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { DashboardLayout } from "./layouts/DashboardLayout";
import { LoadingBlock, ToastProvider } from "./components/ui/Primitives";
import { ForgotPasswordPage, LandingPage, LoginPage, RegisterPage } from "./pages/PublicPages";
import { DashboardPage } from "./pages/DashboardPage";
import { ProjectDetailsPage, ProjectsPage, RepositoriesPage } from "./pages/ProjectsPages";
import {
  AiRecommendationsPage,
  CodeAnalysisPage,
  TestExecutionPage,
  TestReportsPage,
} from "./pages/AiTestingPages";
import {
  EnvironmentDetailsPage,
  EnvironmentsPage,
  MicroservicesPage,
} from "./pages/EnvironmentsPages";
import { AnalyticsPage, DataGeneratorPage, FlakyTestsPage } from "./pages/QualityDataPages";
import {
  DeploymentHistoryPage,
  PipelinesPage,
  ReleasesPage,
  RollbackManagementPage,
} from "./pages/DevOpsReleasePages";
import {
  DatabaseConnectionsPage,
  NotificationsPage,
  SettingsPage,
  SystemHealthPage,
  UserManagementPage,
} from "./pages/AdminOpsPages";

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F1EEE7] p-10">
        <LoadingBlock label="VERIFYING OPERATOR SESSION..." />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

export const AppRoutes: React.FC = () => (
  <Routes>
    <Route path="/" element={<LandingPage />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route path="/forgot-password" element={<ForgotPasswordPage />} />

    <Route element={<DashboardLayout />}>
      <Route path="/database" element={<DatabaseConnectionsPage />} />

      <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
      <Route path="/projects" element={<ProtectedRoute><ProjectsPage /></ProtectedRoute>} />
      <Route path="/projects/:id" element={<ProtectedRoute><ProjectDetailsPage /></ProtectedRoute>} />
      <Route path="/repositories" element={<ProtectedRoute><RepositoriesPage /></ProtectedRoute>} />
      <Route path="/code-analysis" element={<ProtectedRoute><CodeAnalysisPage /></ProtectedRoute>} />
      <Route path="/ai-recommendations" element={<ProtectedRoute><AiRecommendationsPage /></ProtectedRoute>} />
      <Route path="/environments" element={<ProtectedRoute><EnvironmentsPage /></ProtectedRoute>} />
      <Route path="/environments/:id" element={<ProtectedRoute><EnvironmentDetailsPage /></ProtectedRoute>} />
      <Route path="/test-execution" element={<ProtectedRoute><TestExecutionPage /></ProtectedRoute>} />
      <Route path="/test-reports" element={<ProtectedRoute><TestReportsPage /></ProtectedRoute>} />
      <Route path="/microservices" element={<ProtectedRoute><MicroservicesPage /></ProtectedRoute>} />
      <Route path="/data-generator" element={<ProtectedRoute><DataGeneratorPage /></ProtectedRoute>} />
      <Route path="/flaky-tests" element={<ProtectedRoute><FlakyTestsPage /></ProtectedRoute>} />
      <Route path="/pipelines" element={<ProtectedRoute><PipelinesPage /></ProtectedRoute>} />
      <Route path="/releases" element={<ProtectedRoute><ReleasesPage /></ProtectedRoute>} />
      <Route path="/deployments" element={<ProtectedRoute><DeploymentHistoryPage /></ProtectedRoute>} />
      <Route path="/rollbacks" element={<ProtectedRoute><RollbackManagementPage /></ProtectedRoute>} />
      <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
      <Route path="/analytics" element={<ProtectedRoute><AnalyticsPage /></ProtectedRoute>} />
      <Route path="/users" element={<ProtectedRoute><UserManagementPage /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
      <Route path="/system-health" element={<ProtectedRoute><SystemHealthPage /></ProtectedRoute>} />
    </Route>

    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
