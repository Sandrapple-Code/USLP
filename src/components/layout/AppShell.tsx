import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ClipboardCheck,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Shield,
  User,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import { ROLE_PROFILES, STUDENT_SEMESTER_RECORDS } from '../../data/mockAcademicData';
import type { ModuleRoute, UserRole } from '../../types/academic';
import { MitLogo, ToastBanner } from '../ui/Primitives';

interface NavDefinition {
  id: ModuleRoute;
  label: string;
  adminLabel?: string;
  group: 'Overview' | 'Academics' | 'Study Intelligence' | 'Preferences';
  icon: React.ComponentType<{ className?: string }>;
}

const ALL_NAV_ITEMS: NavDefinition[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'Overview', icon: LayoutDashboard },
  { id: 'slcm', label: 'SLCM', group: 'Academics', icon: GraduationCap },
  { id: 'lms', label: 'LMS', adminLabel: 'Moderation', group: 'Academics', icon: BookOpen },
  { id: 'impartus', label: 'Impartus', group: 'Academics', icon: Video },
  { id: 'pyq', label: 'PYQ Repository', group: 'Academics', icon: FileText },
  { id: 'ai-assistant', label: 'AI Study Assistant', group: 'Study Intelligence', icon: Bot },
  { id: 'test-generator', label: 'Test Generator', group: 'Study Intelligence', icon: ClipboardCheck },
  { id: 'settings', label: 'Settings', group: 'Preferences', icon: Settings },
];

const NAV_GROUPS: Array<NavDefinition['group']> = [
  'Overview',
  'Academics',
  'Study Intelligence',
  'Preferences',
];

const ROLE_OPTIONS: Array<{
  value: UserRole;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'student', label: 'Student', icon: User },
  { value: 'teacher', label: 'Teacher', icon: Users },
  { value: 'admin', label: 'Admin', icon: Shield },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    role,
    profile,
    activeRoute,
    allowedRoutes,
    setRole,
    navigate,
    courses,
    lectures,
    pyqs,
    assignments,
    studyMaterials,
    users,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    systemConfig,
  } = useAcademic();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const visibleNavItems = useMemo(
    () => ALL_NAV_ITEMS.filter((item) => allowedRoutes.includes(item.id)),
    [allowedRoutes]
  );

  const groupedNav = useMemo(() => {
    return NAV_GROUPS.map((groupName) => ({
      groupName,
      items: visibleNavItems.filter((item) => item.group === groupName),
    })).filter((g) => g.items.length > 0);
  }, [visibleNavItems]);

  const activeNavMeta = useMemo(() => {
    const found = ALL_NAV_ITEMS.find((i) => i.id === activeRoute);
    if (!found) return 'Dashboard';
    return role === 'admin' && found.adminLabel ? found.adminLabel : found.label;
  }, [activeRoute, role]);

  const roleNotifications = useMemo(
    () => notifications.filter((n) => n.roles.includes(role)),
    [notifications, role]
  );
  const unreadCount = roleNotifications.filter((n) => n.unread).length;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const items: Array<{ id: string; title: string; meta: string; route: ModuleRoute }> = [];

    if (allowedRoutes.includes('slcm')) {
      courses
        .filter((c) => `${c.code} ${c.name} ${c.faculty}`.toLowerCase().includes(q))
        .slice(0, 2)
        .forEach((c) =>
          items.push({
            id: `sr-c-${c.id}`,
            title: `${c.code} · ${c.name}`,
            meta: `SLCM · Sem ${c.semester} · ${c.faculty}`,
            route: 'slcm',
          })
        );
      if (role === 'student') {
        STUDENT_SEMESTER_RECORDS.filter((r) => r.semester < 5)
          .flatMap((r) => r.subjects)
          .filter((sub) => `${sub.code} ${sub.name} ${sub.faculty} sem ${sub.semester}`.toLowerCase().includes(q))
          .slice(0, 2)
          .forEach((sub) =>
            items.push({
              id: `sr-arch-${sub.id}`,
              title: `${sub.code} · ${sub.name}`,
              meta: `SLCM Transcript · Sem ${sub.semester} · Grade ${sub.grade} (${sub.totalMarks}/100)`,
              route: 'slcm',
            })
          );
      }
    }

    if (allowedRoutes.includes('lms') && role === 'student') {
      studyMaterials
        .filter((m) =>
          `${m.courseCode} ${m.courseName} ${m.title} sem ${m.semester} ${m.keyTopics.join(' ')}`
            .toLowerCase()
            .includes(q)
        )
        .slice(0, 3)
        .forEach((m) =>
          items.push({
            id: `sr-m-${m.id}`,
            title: m.title,
            meta: `LMS Notes · ${m.courseCode} · Sem ${m.semester}`,
            route: 'lms',
          })
        );
    }

    if (allowedRoutes.includes('impartus')) {
      lectures
        .filter(
          (l) =>
            l.status === 'Approved' &&
            (`${l.courseCode} ${l.title} ${l.faculty}`.toLowerCase().includes(q) ||
              l.concepts.some((cm) => cm.concept.toLowerCase().includes(q)))
        )
        .slice(0, 2)
        .forEach((l) =>
          items.push({
            id: `sr-l-${l.id}`,
            title: l.title,
            meta: `Impartus · ${l.courseCode}`,
            route: 'impartus',
          })
        );
    }

    if (allowedRoutes.includes('pyq')) {
      pyqs
        .filter(
          (p) =>
            p.status === 'Approved' &&
            `${p.courseCode} ${p.subjectName} ${p.year} ${p.branch} sem ${p.semester}`.toLowerCase().includes(q)
        )
        .slice(0, 2)
        .forEach((p) =>
          items.push({
            id: `sr-p-${p.id}`,
            title: `${p.courseCode} ${p.examType} (${p.year})`,
            meta: `PYQ Repository · ${p.branch} Sem ${p.semester}`,
            route: 'pyq',
          })
        );
    }

    if (allowedRoutes.includes('lms') && role !== 'admin') {
      assignments
        .filter((a) => `${a.courseCode} ${a.title}`.toLowerCase().includes(q))
        .slice(0, 2)
        .forEach((a) =>
          items.push({
            id: `sr-a-${a.id}`,
            title: a.title,
            meta: `LMS Assignment · ${a.courseCode} · Sem ${a.semester ?? 5}`,
            route: 'lms',
          })
        );
    }

    if (role === 'admin') {
      users
        .filter((u) => `${u.name} ${u.identifier} ${u.department}`.toLowerCase().includes(q))
        .slice(0, 3)
        .forEach((u) =>
          items.push({
            id: `sr-u-${u.id}`,
            title: u.name,
            meta: `Directory · ${u.identifier} · ${u.role}`,
            route: 'slcm',
          })
        );
    }

    return items.slice(0, 8);
  }, [searchQuery, allowedRoutes, courses, studyMaterials, lectures, pyqs, assignments, users, role]);

  const handleNavClick = (route: ModuleRoute) => {
    navigate(route);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F7F1E7] text-[#2B2B2B] flex flex-col">
      {/* Permanent Full-Width Top Institutional Brand & Utility Bar */}
      <header className="sticky top-0 z-40 h-[76px] w-full bg-[#FFFCF7]/98 backdrop-blur-md border-b border-[#E8DFCF] shadow-[0_2px_12px_-6px_rgba(43,43,43,0.08)] px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Left Zone: Sidebar Toggle + Permanent Official MIT Manipal Logo + Breadcrumb */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 shrink-0">
          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="lg:hidden min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center rounded-xl text-[#2B2B2B] hover:bg-[#F2E9DB] transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Desktop Sidebar Collapse / Expand Trigger */}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand navigation sidebar' : 'Collapse navigation sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:flex min-w-[44px] min-h-[44px] -ml-1.5 items-center justify-center rounded-xl text-[#6B6358] hover:text-[#2B2B2B] hover:bg-[#F2E9DB] transition-colors cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-5 h-5" />
            ) : (
              <PanelLeftClose className="w-5 h-5" />
            )}
          </button>

          {/* Permanent Official MAHE / MIT Manipal Logo (always visible across all pages) */}
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            aria-label="MIT Manipal Home Dashboard"
            className="flex items-center rounded-xl py-1 cursor-pointer shrink-0"
          >
            <MitLogo collapsed={false} />
          </button>

          {/* Contextual Module Indicator */}
          <div className="hidden xl:flex items-center gap-2.5 pl-3.5 ml-1 border-l border-[#E8DFCF] text-xs text-[#6B6358] whitespace-nowrap">
            <span className="font-medium">Academic Portal</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-[#2B2B2B]">{activeNavMeta}</span>
          </div>
        </div>

        {/* Center Zone: Global Search (Desktop & Tablet) */}
        <div ref={searchRef} className="hidden md:block relative flex-1 min-w-0 max-w-md mx-2">
          <label htmlFor="global-portal-search" className="sr-only">
            Search courses, lectures, PYQs, or assignments
          </label>
          <Search
            className="w-4 h-4 text-[#6B6358] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            id="global-portal-search"
            type="search"
            value={searchQuery}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder={
              role === 'admin'
                ? 'Search directory users, courses, departments...'
                : 'Search CSE 3153, Impartus concepts, PYQs...'
            }
            className="w-full min-h-[44px] pl-10 pr-14 rounded-xl bg-[#F7F1E7] border border-[#E8DFCF] text-sm text-[#2B2B2B] placeholder:text-[#6B6358] focus:bg-[#FFFCF7] focus:border-[#E78733] transition-colors"
          />
          <kbd className="inline-flex items-center px-1.5 py-0.5 text-[11px] font-medium text-[#6B6358] bg-[#FFFCF7] border border-[#E8DFCF] rounded-md absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
            ⌘K
          </kbd>

          {searchOpen && searchQuery.trim().length > 0 && (
            <div
              role="listbox"
              aria-label="Search results"
              className="absolute left-0 right-0 mt-2 bg-[#FFFCF7] border border-[#DDD1BE] rounded-2xl shadow-[0_18px_40px_-10px_rgba(43,43,43,0.18)] overflow-hidden z-50"
            >
              {searchResults.length === 0 ? (
                <div className="px-4 py-5 text-sm text-[#6B6358]">
                  No permitted results found for “{searchQuery}”.
                </div>
              ) : (
                <ul className="divide-y divide-[#E8DFCF]">
                  {searchResults.map((res) => (
                    <li key={res.id}>
                      <button
                        type="button"
                        onClick={() => {
                          navigate(res.route);
                          setSearchOpen(false);
                          setSearchQuery('');
                        }}
                        className="w-full min-h-[44px] px-4 py-2.5 text-left hover:bg-[#F7F1E7] transition-colors flex flex-col cursor-pointer"
                      >
                        <span className="text-sm font-semibold text-[#2B2B2B] truncate">
                          {res.title}
                        </span>
                        <span className="text-xs text-[#6B6358]">{res.meta}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Right Zone: Notifications + Profile & Role Switcher */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Notifications Dropdown */}
          <div ref={notifRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setProfileOpen(false);
              }}
              aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
              aria-expanded={notifOpen}
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#2B2B2B] hover:bg-[#F2E9DB] transition-colors cursor-pointer"
            >
              <Bell className="w-[19px] h-[19px]" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C0453A] text-[#FFFCF7] text-[10px] font-bold flex items-center justify-center tabular-nums shadow-xs">
                  {unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-[350px] max-w-[calc(100vw-2rem)] bg-[#FFFCF7] border border-[#DDD1BE] rounded-2xl shadow-[0_20px_44px_-12px_rgba(43,43,43,0.2)] overflow-hidden z-50">
                <div className="px-4 py-3.5 border-b border-[#E8DFCF] bg-[#FDF9F2] flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#2B2B2B]">Notifications</h2>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="text-xs font-semibold text-[#A85314] hover:text-[#C96B25] min-h-[32px] px-2 rounded-lg cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-[360px] overflow-y-auto divide-y divide-[#E8DFCF]">
                  {roleNotifications.length === 0 ? (
                    <div className="px-4 py-6 text-sm text-[#6B6358] text-center">
                      You are all caught up.
                    </div>
                  ) : (
                    roleNotifications.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(item.id);
                          navigate(item.targetRoute);
                          setNotifOpen(false);
                        }}
                        className={`w-full text-left px-4 py-3.5 hover:bg-[#F7F1E7] transition-colors cursor-pointer ${
                          item.unread ? 'bg-[#FDF7EE]' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold text-[#2B2B2B] leading-snug">
                            {item.title}
                          </span>
                          {item.unread && (
                            <span className="text-[11px] font-semibold text-[#A85314] shrink-0">
                              Unread
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[#6B6358] leading-relaxed">
                          {item.detail}
                        </p>
                        <div className="mt-1.5 text-[11px] text-[#6B6358] tabular-nums">
                          {item.timeAgo}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <span className="hidden sm:block h-6 w-px bg-[#E8DFCF]" aria-hidden="true" />

          {/* Profile Menu & Role Switcher */}
          <div ref={profileRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((prev) => !prev);
                setNotifOpen(false);
              }}
              aria-expanded={profileOpen}
              aria-label="Open profile and role switcher menu"
              className="min-h-[44px] pl-1.5 pr-2.5 py-1 rounded-xl hover:bg-[#F2E9DB]/80 transition-colors flex items-center gap-2.5 cursor-pointer"
            >
              <span className="w-9 h-9 rounded-xl bg-[#B95A16] text-[#FFFCF7] font-[Montserrat] font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                {profile.initials}
              </span>
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-[13px] font-semibold text-[#2B2B2B] whitespace-nowrap">
                  {profile.name}
                </div>
                <div className="text-[11px] text-[#6B6358] capitalize whitespace-nowrap tabular-nums">
                  {role} · {profile.idNumber}
                </div>
              </div>
              <ChevronDown className="w-4 h-4 text-[#6B6358] shrink-0" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-[310px] max-w-[calc(100vw-2rem)] bg-[#FFFCF7] border border-[#DDD1BE] rounded-2xl shadow-[0_20px_44px_-12px_rgba(43,43,43,0.2)] overflow-hidden z-50">
                <div className="px-4 py-3.5 border-b border-[#E8DFCF] bg-[#FDF9F2]">
                  <div className="text-sm font-bold text-[#2B2B2B]">{profile.name}</div>
                  <div className="text-xs text-[#6B6358] mt-0.5">{profile.subtitle}</div>
                  <div className="text-xs text-[#6B6358] mt-0.5 truncate">{profile.email}</div>
                </div>

                <div className="p-3 border-b border-[#E8DFCF]">
                  <div className="px-2 pb-2 text-[11px] font-semibold text-[#6B6358]">
                    Switch Academic Role Preview
                  </div>
                  <div className="space-y-1">
                    {ROLE_OPTIONS.map((opt) => {
                      const OptIcon = opt.icon;
                      const active = role === opt.value;
                      const targetProfile = ROLE_PROFILES[opt.value];
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setRole(opt.value);
                            setProfileOpen(false);
                          }}
                          className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#F4E9DA] text-[#2B2B2B]'
                              : 'text-[#2B2B2B] hover:bg-[#F7F1E7]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <OptIcon
                              className={`w-4 h-4 shrink-0 ${
                                active ? 'text-[#C96B25]' : 'text-[#6B6358]'
                              }`}
                            />
                            <div className="min-w-0 leading-tight">
                              <div className="text-sm font-semibold truncate">{opt.label}</div>
                              <div className="text-[11px] text-[#6B6358] truncate">
                                {targetProfile.name}
                              </div>
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 text-[#C96B25] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigate('settings');
                      setProfileOpen(false);
                    }}
                    className="w-full min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#2B2B2B] hover:bg-[#F7F1E7] transition-colors flex items-center gap-2.5 cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-[#6B6358]" />
                    <span>Account & Institutional Settings</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Body Below Permanent Top Bar: Collapsible Sidebar + Active Module Viewport */}
      <div className="flex-1 flex min-w-0">
        {/* Desktop Collapsible Sidebar Below Top Bar */}
        <aside
          aria-label="Primary navigation"
          className={`hidden lg:flex flex-col shrink-0 bg-[#FFFCF7] border-r border-[#E8DFCF] sticky top-[76px] h-[calc(100vh-76px)] transition-[width] duration-200 ease-out z-20 ${
            sidebarCollapsed ? 'w-[76px]' : 'w-[256px]'
          }`}
        >
          <nav className="flex-1 py-5 px-3 space-y-5 overflow-y-auto overflow-x-visible">
            {groupedNav.map((group) => (
              <div key={group.groupName} className="space-y-1">
                {!sidebarCollapsed && (
                  <div className="px-3 pb-1 text-[11px] font-semibold text-[#6B6358]/85 tracking-wide">
                    {group.groupName}
                  </div>
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeRoute === item.id;
                  const label =
                    role === 'admin' && item.adminLabel ? item.adminLabel : item.label;
                  return (
                    <div key={item.id} className="relative group">
                      <button
                        type="button"
                        onClick={() => handleNavClick(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                        aria-label={label}
                        className={`relative w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3 text-[13.5px] transition-all duration-150 cursor-pointer whitespace-nowrap ${
                          sidebarCollapsed ? 'justify-center px-0' : ''
                        } ${
                          isActive
                            ? 'bg-[#F4E9DA] text-[#2B2B2B] font-semibold shadow-[inset_0_0_0_1px_rgba(231,135,51,0.22)]'
                            : 'text-[#6B6358] font-medium hover:bg-[#F7F1E7] hover:text-[#2B2B2B]'
                        }`}
                      >
                        {isActive && !sidebarCollapsed && (
                          <span
                            aria-hidden="true"
                            className="absolute left-1 top-2.5 bottom-2.5 w-[3px] rounded-full bg-[#E78733]"
                          />
                        )}
                        <Icon
                          className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                            isActive
                              ? 'text-[#C96B25]'
                              : 'text-[#6B6358] group-hover:text-[#2B2B2B]'
                          }`}
                        />
                        {!sidebarCollapsed && <span className="truncate">{label}</span>}
                      </button>
                      {sidebarCollapsed && (
                        <span
                          role="tooltip"
                          className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 z-50 px-3 py-1.5 rounded-lg bg-[#2B2B2B] text-[#FFFCF7] text-xs font-medium whitespace-nowrap shadow-lg"
                        >
                          {label}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Sidebar Footer — Semester Term Progress */}
          {!sidebarCollapsed && (
            <div className="p-3 border-t border-[#E8DFCF] bg-[#FDF9F2]">
              <div className="px-2.5 py-2 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#2B2B2B]">MIT Manipal</span>
                  <span className="text-[#6B6358] tabular-nums">{systemConfig.academicYear}</span>
                </div>
                <div className="text-[11px] text-[#6B6358]">
                  {systemConfig.activeTerm} · Week 14 of 16
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E8DFCF] overflow-hidden">
                  <div className="h-full w-[86%] rounded-full bg-[#E78733]" />
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* Mobile Slide-Over Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-[#221D18]/45 backdrop-blur-[2px]"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside
              aria-label="Mobile navigation"
              className="relative w-[290px] max-w-[85vw] bg-[#FFFCF7] border-r border-[#E8DFCF] h-full flex flex-col shadow-2xl z-10"
            >
              <div className="h-[72px] flex items-center justify-between px-4 border-b border-[#E8DFCF]">
                <MitLogo collapsed={false} />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#6B6358] hover:bg-[#F2E9DB] hover:text-[#2B2B2B] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
                {groupedNav.map((group) => (
                  <div key={group.groupName} className="space-y-1">
                    <div className="px-3 pb-1 text-[11px] font-semibold text-[#6B6358]">
                      {group.groupName}
                    </div>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeRoute === item.id;
                      const label =
                        role === 'admin' && item.adminLabel ? item.adminLabel : item.label;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNavClick(item.id)}
                          aria-current={isActive ? 'page' : undefined}
                          className={`w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3.5 text-sm transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#F4E9DA] text-[#2B2B2B] font-semibold'
                              : 'text-[#6B6358] font-medium hover:bg-[#F7F1E7] hover:text-[#2B2B2B]'
                          }`}
                        >
                          <Icon
                            className={`w-[18px] h-[18px] shrink-0 ${
                              isActive ? 'text-[#C96B25]' : 'text-[#6B6358]'
                            }`}
                          />
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </nav>
              <div className="p-4 border-t border-[#E8DFCF] bg-[#FDF9F2] text-xs text-[#6B6358]">
                <div className="font-semibold text-[#2B2B2B]">{profile.name}</div>
                <div className="mt-0.5">{profile.subtitle}</div>
              </div>
            </aside>
          </div>
        )}

        {/* Active Module Content Viewport */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 min-w-0">
          {children}
        </main>
      </div>

      <ToastBanner />
    </div>
  );
}
