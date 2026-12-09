import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/layout/AppShell';
import { SkeletonCard, ToastBanner } from './components/ui/Primitives';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { TeacherDashboardPage } from './pages/TeacherDashboardPage';
import { AdminStudentsPage } from './pages/AdminStudentsPage';
import { AdminAcademicSetupPage } from './pages/AdminAcademicSetupPage';
import { AcademicsRecordsPage } from './pages/AcademicsRecordsPage';
import { LecturesPage } from './pages/LecturesPage';
import { LmsMaterialsPage } from './pages/LmsMaterialsPage';
import { PyqRepositoryPage } from './pages/PyqRepositoryPage';
import { SystemSettingsPage } from './pages/SystemSettingsPage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { TestGeneratorPage } from './pages/TestGeneratorPage';
import { ExamPaperGeneratorPage } from './pages/ExamPaperGeneratorPage';

function PlatformRouter() {
  const { status, statusLoading, user, activeRoute } = useAuth();
  const [publicView, setPublicView] = useState<'home' | 'login'>('home');

  if (statusLoading && !status) {
    return (
      <div className="min-h-screen bg-[#F7F1E7] p-8 flex items-center justify-center">
        <div className="w-full max-w-xl space-y-4">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={2} />
        </div>
      </div>
    );
  }

  // PUBLIC AREA: Landing/Homepage and Institutional Login Page (never replaced by SetupScreen)
  if (!user) {
    return (
      <>
        {publicView === 'home' ? (
          <HomePage onOpenLogin={() => setPublicView('login')} />
        ) : (
          <LoginPage onBackHome={() => setPublicView('home')} />
        )}
        <ToastBanner />
      </>
    );
  }

  // AUTHENTICATED AREA: Role-Scoped Dashboards & Modules
  const renderPage = () => {
    if (activeRoute === 'dashboard') {
      if (user.role === 'admin') return <AdminDashboardPage />;
      if (user.role === 'teacher') return <TeacherDashboardPage />;
      return <StudentDashboardPage />;
    }

    switch (activeRoute) {
      case 'students':
        return user.role === 'admin' ? <AdminStudentsPage /> : <StudentDashboardPage />;
      case 'academic-setup':
        return user.role === 'admin' ? <AdminAcademicSetupPage /> : <StudentDashboardPage />;
      case 'academic-records':
        return <AcademicsRecordsPage />;
      case 'lectures':
        return <LecturesPage />;
      case 'lms':
        return <LmsMaterialsPage />;
      case 'pyqs':
        return <PyqRepositoryPage />;
      case 'system-settings':
        return user.role === 'admin' ? (
          <SystemSettingsPage />
        ) : user.role === 'teacher' ? (
          <TeacherDashboardPage />
        ) : (
          <StudentDashboardPage />
        );
      case 'ai-assistant':
        return <AiAssistantPage />;
      case 'test-generator':
        return user.role === 'admin' || user.role === 'student' ? (
          <TestGeneratorPage />
        ) : (
          <TeacherDashboardPage />
        );
      case 'exam-paper-generator':
        return <ExamPaperGeneratorPage />;
      default:
        return user.role === 'admin' ? (
          <AdminDashboardPage />
        ) : user.role === 'teacher' ? (
          <TeacherDashboardPage />
        ) : (
          <StudentDashboardPage />
        );
    }
  };

  return <AppShell>{renderPage()}</AppShell>;
}

export default function App() {
  return (
    <AuthProvider>
      <PlatformRouter />
    </AuthProvider>
  );
}
