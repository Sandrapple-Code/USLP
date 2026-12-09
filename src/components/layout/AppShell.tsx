import React, { useState } from 'react';
import {
  BookOpen,
  Bot,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Settings2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { AppRoute } from '../../types/platform';
import { MitLogo, ToastBanner } from '../ui/Primitives';

interface NavItem {
  route: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ALL_NAV_ITEMS: NavItem[] = [
  { route: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { route: 'students', label: 'Student Management', icon: Users },
  { route: 'academic-setup', label: 'Academic & Faculty Setup', icon: Settings2 },
  { route: 'academic-records', label: 'Marks & Attendance', icon: GraduationCap },
  { route: 'lectures', label: 'Recorded Lectures', icon: Video },
  { route: 'lms', label: 'LMS Materials', icon: BookOpen },
  { route: 'pyqs', label: 'PYQ Repository', icon: FileText },
  { route: 'ai-assistant', label: 'AI Study Assistant', icon: Bot },
  { route: 'test-generator', label: 'Practice Test Generator', icon: ClipboardCheck },
  { route: 'exam-paper-generator', label: 'Exam Paper Generator', icon: FileSpreadsheet },
  { route: 'system-settings', label: 'System Settings', icon: Settings },
];

const ROLE_LABELS = {
  admin: 'Administrator',
  teacher: 'Faculty Member',
  student: 'Student',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, activeRoute, allowedRoutes, navigate, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const visibleNav = ALL_NAV_ITEMS.filter((item) => allowedRoutes.includes(item.route));
  const initials = user.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const handleSelect = (route: AppRoute) => {
    navigate(route);
    setMobileOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F7F1E7] text-[#303030] flex flex-col">
      {/* Permanent Official MIT Manipal Top Bar */}
      <header className="sticky top-0 z-40 h-16 bg-[#FFFCF7] border-b border-[#E8DFCF] px-3 sm:px-6 flex items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#303030] hover:bg-[#EFE6D8] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center gap-3 text-left cursor-pointer min-w-0"
          >
            <MitLogo />
            <div className="hidden md:block pl-3 border-l border-[#E8DFCF] min-w-0">
              <div className="text-sm font-bold text-[#303030] truncate leading-tight">
                MIT Manipal Academic Portal
              </div>
              <div className="text-[11px] text-[#6B6358] truncate">
                Unified Academic &amp; Learning Platform
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2.5 pr-3 border-r border-[#E8DFCF]">
            <div className="w-9 h-9 rounded-xl bg-[#F8DFCA] text-[#A85314] font-bold text-xs flex items-center justify-center shrink-0">
              {initials || 'MI'}
            </div>
            <div className="text-right leading-tight">
              <div className="text-xs font-bold text-[#303030]">{user.fullName}</div>
              <div className="text-[11px] text-[#6B6358]">
                {ROLE_LABELS[user.role]} · {user.email}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#F7F1E7] border border-[#DDD1BE] text-xs font-semibold text-[#303030] hover:bg-[#EFE6D8] flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-[#C96B25]" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0 relative">
        {/* Mobile Backdrop */}
        {mobileOpen && (
          <div
            className="fixed inset-0 top-16 z-30 bg-[#221D18]/40 lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        {/* Collapsible Sidebar */}
        <aside
          aria-label="Main navigation"
          className={`fixed lg:sticky top-16 left-0 z-30 h-[calc(100vh-4rem)] bg-[#FFFCF7] border-r border-[#E8DFCF] flex flex-col justify-between transition-all duration-200 print:hidden ${
            collapsed ? 'w-[76px]' : 'w-64'
          } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
        >
          <nav className="p-3 space-y-1 overflow-y-auto">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active = activeRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  title={collapsed ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => handleSelect(item.route)}
                  className={`w-full min-h-[44px] px-3 rounded-xl flex items-center gap-3 text-[13px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#B95A16] text-[#FFFCF7] shadow-xs'
                      : 'text-[#6B6358] hover:text-[#303030] hover:bg-[#F7F1E7]'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#FFFCF7]' : 'text-[#C96B25]'}`} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-[#E8DFCF] hidden lg:block">
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="w-full min-h-[40px] px-3 rounded-xl text-xs font-semibold text-[#6B6358] hover:text-[#303030] hover:bg-[#F7F1E7] flex items-center justify-center gap-2 cursor-pointer"
            >
              {collapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <>
                  <ChevronLeft className="w-4 h-4" />
                  <span>Collapse Sidebar</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto print:p-0 print:max-w-none">
          {children}
        </main>
      </div>

      <ToastBanner />
    </div>
  );
}
