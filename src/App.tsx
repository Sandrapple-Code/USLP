import React from 'react';
import { AcademicProvider, useAcademic } from './context/AcademicContext';
import { AppShell } from './components/layout/AppShell';
import { StudentDashboard } from './pages/dashboards/StudentDashboard';
import { TeacherDashboard } from './pages/dashboards/TeacherDashboard';
import { AdminDashboard } from './pages/dashboards/AdminDashboard';
import { SlcmPage } from './pages/SlcmPage';
import { LmsPage } from './pages/LmsPage';
import { ImpartusPage } from './pages/ImpartusPage';
import { PyqPage } from './pages/PyqPage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { TestGeneratorPage } from './pages/TestGeneratorPage';
import { SettingsPage } from './pages/SettingsPage';

function ActiveWorkspaceView() {
  const { role, activeRoute, allowedRoutes } = useAcademic();

  const effectiveRoute = allowedRoutes.includes(activeRoute) ? activeRoute : 'dashboard';

  if (effectiveRoute === 'dashboard') {
    if (role === 'teacher') return <TeacherDashboard />;
    if (role === 'admin') return <AdminDashboard />;
    return <StudentDashboard />;
  }

  switch (effectiveRoute) {
    case 'slcm':
      return <SlcmPage />;
    case 'lms':
      return <LmsPage />;
    case 'impartus':
      return <ImpartusPage />;
    case 'pyq':
      return <PyqPage />;
    case 'ai-assistant':
      return <AiAssistantPage />;
    case 'test-generator':
      return <TestGeneratorPage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <StudentDashboard />;
  }
}

export default function App() {
  return (
    <AcademicProvider>
      <AppShell>
        <ActiveWorkspaceView />
      </AppShell>
    </AcademicProvider>
  );
}
