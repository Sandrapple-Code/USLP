import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Lock,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button, Card, InputField, MitLogo, OFFICIAL_MAHE_CREST_LOGO } from '../components/ui/Primitives';

interface LoginPageProps {
  onBackHome?: () => void;
}

export function LoginPage({ onBackHome }: LoginPageProps) {
  const { status, statusLoading, refreshStatus, login, registerStudent, bootstrapAdmin } = useAuth();
  const isPortalReady = Boolean(status?.ok);
  const needsBootstrap = Boolean(status?.ok && status.db.schemaReady && !status.db.hasAdminAccount);

  const [mode, setMode] = useState<'login' | 'signup' | 'bootstrap'>(
    needsBootstrap ? 'bootstrap' : 'signup'
  );

  useEffect(() => {
    if (needsBootstrap) {
      setMode('bootstrap');
    } else {
      setMode((current) => (current === 'bootstrap' ? 'signup' : current));
    }
  }, [needsBootstrap]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [employeeId, setEmployeeId] = useState('ADMIN-MIT-001');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      if (mode === 'bootstrap') {
        await bootstrapAdmin({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
          employeeId: employeeId.trim() || undefined,
        });
      } else if (mode === 'signup') {
        const result = await registerStudent({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
        });
        if (result.confirmationRequired) {
          setSuccess(result.message ?? 'Check your email for a confirmation link, then sign in.');
          setMode('login');
          setPassword('');
        }
      } else {
        await login(email.trim(), password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F1E7] text-[#303030] flex flex-col">
      {/* Permanent Official Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-[#FFFCF7] border-b border-[#E8DFCF] px-4 sm:px-8 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackHome}
          className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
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

        {onBackHome && (
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold text-[#6B6358] hover:text-[#303030] hover:bg-[#F5EDE1] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </button>
        )}
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Institutional Context Panel */}
          <Card className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between bg-[#FDF9F2]">
            <div className="space-y-5">
              <img
                src={OFFICIAL_MAHE_CREST_LOGO}
                alt="Manipal Academy of Higher Education Crest"
                className="w-16 h-16 object-contain mix-blend-multiply"
              />
              <div>
                <p className="text-xs font-semibold text-[#A85314] tracking-wide">
                  Manipal Institute of Technology, Manipal
                </p>
                <h1 className="mt-1.5 text-2xl font-bold text-[#303030] leading-tight">
                  MIT Manipal Academic Portal
                </h1>
                <p className="mt-2.5 text-sm text-[#6B6358] leading-relaxed">
                  Create a student account to explore published course materials, lectures, past
                  papers, and AI study tools. Administrators can link your academic records later.
                </p>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-[#E8DFCF] space-y-3 text-xs text-[#6B6358]">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#C96B25] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#303030]">Administrators</span> manage
                  academic years, semesters, student profiles, faculty assignments, bulk roster
                  imports, and system configuration.
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#C96B25] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#303030]">Faculty Members</span> manage
                  assigned courses, attendance, internal marks, recorded lectures, course materials,
                  and examination archives.
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#C96B25] shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-[#303030]">Students</span> can register with
                  any email and choose their own password. Private attendance, marks, and results
                  remain available only after an administrator links their academic record.
                </div>
              </div>
            </div>
          </Card>

          {/* Sign In / Bootstrap Form */}
          <Card className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
            {!isPortalReady && (
              <div className="mb-6 rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs leading-relaxed text-[#6B6358]">
                  <p className="font-bold text-[#303030]">Portal Service Awaiting Initialization</p>
                  <p className="mt-0.5">
                    Sign-in will activate automatically once an authorized administrator completes
                    the server environment setup.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  className="min-h-[38px] text-xs shrink-0"
                  disabled={statusLoading}
                  onClick={() => void refreshStatus()}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
                  <span>Refresh Status</span>
                </Button>
              </div>
            )}

            {needsBootstrap && (
              <div className="mb-6 rounded-xl bg-[#F8DFCA]/55 border border-[#E78733]/40 p-4 flex items-start gap-3">
                <UserPlus className="w-5 h-5 text-[#A85314] shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed text-[#303030]">
                  <p className="font-bold">Initial Portal Setup Required</p>
                  <p className="mt-0.5 text-[#6B6358]">
                    No Administrator account has been created yet. Set up the first Administrator
                    account below to configure academic terms, faculty profiles, and student
                    enrollments.
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 mb-6">
              <div>
                <h2 className="text-xl font-bold text-[#303030]">
                  {mode === 'bootstrap'
                    ? 'Create First Administrator'
                    : mode === 'signup'
                      ? 'Create Student Account'
                      : 'Sign In to Portal'}
                </h2>
                <p className="text-xs text-[#6B6358] mt-1">
                  {mode === 'bootstrap'
                    ? 'Creates the primary institutional Administrator account.'
                    : mode === 'signup'
                      ? 'Choose your own password. You can access the learning library and AI tools right away.'
                      : 'You will be directed to your role dashboard automatically after sign in.'}
                </p>
              </div>
              {mode !== 'bootstrap' && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccess(null);
                    setMode((current) => (current === 'signup' ? 'login' : 'signup'));
                  }}
                  className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer shrink-0"
                >
                  {mode === 'signup' ? 'Already registered? Sign in' : 'Create student account'}
                </button>
              )}
              {needsBootstrap && mode !== 'bootstrap' && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setSuccess(null);
                    setMode('bootstrap');
                  }}
                  className="text-xs font-semibold text-[#6B6358] hover:underline cursor-pointer shrink-0"
                >
                  Initial administrator setup
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {(mode === 'bootstrap' || mode === 'signup') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <InputField
                    id="auth-fullname"
                    label="Full Name"
                    placeholder="Your name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                  {mode === 'bootstrap' && (
                    <InputField
                      id="bootstrap-empid"
                      label="Employee ID"
                      placeholder="ADMIN-MIT-001"
                      value={employeeId}
                      onChange={(e) => setEmployeeId(e.target.value)}
                    />
                  )}
                </div>
              )}

              <InputField
                id="auth-email"
                label="Email address"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <InputField
                id="auth-password"
                label="Password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder={mode === 'login' ? 'Enter your password' : 'At least 8 characters'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={mode === 'login' ? undefined : 8}
                required
              />

              {mode === 'signup' && (
                <p className="text-[11px] text-[#6B6358]">
                  If email confirmation is enabled, verify your address before signing in.
                </p>
              )}

              {success && (
                <div
                  role="status"
                  className="rounded-xl bg-[#EAF4EC] border border-[#A9D0B1] px-4 py-3 text-xs text-[#285C36]"
                >
                  {success}
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#FDF2F1] border border-[#E5B8B4] px-4 py-3 text-xs text-[#A6352B] flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="pt-2">
                <Button type="submit" disabled={submitting} className="w-full">
                  <Lock className="w-4 h-4" />
                  <span>
                    {submitting
                      ? mode === 'bootstrap'
                        ? 'Provisioning Administrator...'
                        : mode === 'signup'
                          ? 'Creating student account...'
                          : 'Authenticating...'
                      : mode === 'bootstrap'
                        ? 'Create Administrator & Enter Portal'
                        : mode === 'signup'
                          ? 'Create Student Account'
                          : 'Sign In'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </form>

            <p className="mt-6 text-[11px] text-[#6B6358] leading-relaxed">
              New accounts have student access only. Academic records, course enrollment, and
              submissions remain restricted until an administrator links your official record.
            </p>
          </Card>
        </div>
      </main>
    </div>
  );
}
