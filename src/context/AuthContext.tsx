import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setApiAccessToken } from '../services/apiClient';
import type {
  AcademicStructureData,
  AppRoute,
  PlatformRole,
  PlatformUser,
  SystemStatusResponse,
} from '../types/platform';

interface ToastState {
  id: number;
  message: string;
  tone: 'neutral' | 'success' | 'warning' | 'error';
}

const STUDY_ROUTES: AppRoute[] = ['dashboard', 'my-study', 'ai-assistant', 'test-generator'];

export const ROLE_ROUTES: Record<PlatformRole, AppRoute[]> = {
  admin: STUDY_ROUTES,
  teacher: STUDY_ROUTES,
  student: STUDY_ROUTES,
};

interface AuthContextValue {
  status: SystemStatusResponse | null;
  statusLoading: boolean;
  refreshStatus: () => Promise<void>;

  user: PlatformUser | null;
  activeRoute: AppRoute;
  allowedRoutes: AppRoute[];
  navigate: (route: AppRoute) => void;

  structure: AcademicStructureData;
  refreshStructure: () => Promise<void>;

  login: (email: string, password: string) => Promise<void>;
  registerStudent: (input: { fullName: string; email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;

  toast: ToastState | null;
  showToast: (message: string, tone?: ToastState['tone']) => void;
  dismissToast: () => void;
}

const EMPTY_STRUCTURE: AcademicStructureData = {
  academicYears: [],
  semesters: [],
  sections: [],
  subjects: [],
  teachers: [],
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<SystemStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [user, setUser] = useState<PlatformUser | null>(null);
  const [activeRoute, setActiveRoute] = useState<AppRoute>('dashboard');
  const [structure, setStructure] = useState<AcademicStructureData>(EMPTY_STRUCTURE);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'success') => {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 4200);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const data = await apiRequest<SystemStatusResponse>('/api/system/status');
      setStatus(data);
    } catch {
      setStatus(null);
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const refreshStructure = useCallback(async () => {
    setStructure(EMPTY_STRUCTURE);
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    if (user) {
      void refreshStructure();
    } else {
      setStructure(EMPTY_STRUCTURE);
    }
  }, [user, refreshStructure]);

  const allowedRoutes: AppRoute[] = user ? ROLE_ROUTES[user.role] : [];

  const navigate = useCallback(
    (route: AppRoute) => {
      if (!user) return;
      if (!ROLE_ROUTES[user.role].includes(route)) {
        setActiveRoute('dashboard');
        return;
      }
      setActiveRoute(route);
    },
    [user]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await apiRequest<{ accessToken: string; user: PlatformUser }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setApiAccessToken(data.accessToken);
      setUser(data.user);
      setActiveRoute('dashboard');
      showToast(`Welcome back, ${data.user.fullName}.`);
    },
    [showToast]
  );

  const registerStudent = useCallback(
    async (input: { fullName: string; email: string; password: string }) => {
      const data = await apiRequest<{ accessToken: string; user: PlatformUser }>('/api/auth/signup', {
        method: 'POST',
        body: input,
      });

      setApiAccessToken(data.accessToken);
      setUser(data.user);
      setActiveRoute('dashboard');
      showToast(`Welcome, ${data.user.fullName}. Your student account is ready.`);
    },
    [showToast]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during logout
    }
    setApiAccessToken(null);
    setUser(null);
    setActiveRoute('dashboard');
    setStructure(EMPTY_STRUCTURE);
    showToast('Signed out safely.', 'neutral');
  }, [showToast]);

  return (
    <AuthContext.Provider
      value={{
        status,
        statusLoading,
        refreshStatus,
        user,
        activeRoute,
        allowedRoutes,
        navigate,
        structure,
        refreshStructure,
        login,
        registerStudent,
        logout,
        toast,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
