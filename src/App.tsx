import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/layout/AppShell';
import { SkeletonCard, ToastBanner } from './components/ui/Primitives';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { StudentStudyLibraryPage } from './pages/StudentStudyLibraryPage';
import { StudentStudyDashboardPage } from './pages/StudentStudyDashboardPage';
import { TestGeneratorPage } from './pages/TestGeneratorPage';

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

  // Public landing page and student sign-in.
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

  const renderPage = () => {
    switch (activeRoute) {
      case 'my-study':
        return <StudentStudyLibraryPage />;
      case 'ai-assistant':
        return <AiAssistantPage />;
      case 'test-generator':
        return <TestGeneratorPage />;
      default:
        return <StudentStudyDashboardPage />;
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
