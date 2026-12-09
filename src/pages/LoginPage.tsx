import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button, Card, InputField, MitLogo, OFFICIAL_MAHE_CREST_LOGO } from '../components/ui/Primitives';

interface LoginPageProps {
  onBackHome?: () => void;
}

export function LoginPage({ onBackHome }: LoginPageProps) {
  const { login, registerStudent } = useAuth();
  const [mode, setMode] = useState<'login' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'signup') {
        await registerStudent({
          fullName: fullName.trim(),
          email: email.trim(),
          password,
        });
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
      <header className="sticky top-0 z-30 h-16 bg-[#FFFCF7] border-b border-[#E8DFCF] px-4 sm:px-8 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackHome}
          className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
        >
          <MitLogo />
          <div className="hidden md:block pl-3 border-l border-[#E8DFCF] min-w-0">
            <div className="text-sm font-bold text-[#303030] truncate leading-tight">
              MIT Manipal · RAG-SLCM
            </div>
            <div className="text-[11px] text-[#6B6358] truncate">Student AI Study Workspace</div>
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
          <Card className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between bg-[#FDF9F2]">
            <div className="space-y-5">
              <img
                src={OFFICIAL_MAHE_CREST_LOGO}
                alt="Manipal Academy of Higher Education Crest"
                className="w-16 h-16 object-contain mix-blend-multiply"
              />
              <div>
                <p className="text-xs font-semibold text-[#A85314] tracking-wide">
                  MIT Manipal · Project 1
                </p>
                <h1 className="mt-1.5 text-2xl font-bold text-[#303030] leading-tight">
                  RAG-Based SLCM
                </h1>
                <p className="mt-2.5 text-sm text-[#6B6358] leading-relaxed">
                  Upload your own lecture slides and notes, ask questions grounded in those files,
                  and generate MCQs or practice papers from your study materials.
                </p>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-[#E8DFCF] flex items-start gap-2.5 text-xs text-[#6B6358]">
              <ShieldCheck className="w-4 h-4 text-[#C96B25] shrink-0 mt-0.5" />
              <p>
                Your documents, chat history, and generated tests are scoped to your account. Other
                students cannot search your uploads.
              </p>
            </div>
          </Card>

          <Card className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
            <div className="flex items-center justify-between gap-3 mb-6">
              <div>
                <h2 className="text-xl font-bold text-[#303030]">
                  {mode === 'signup' ? 'Create your student account' : 'Sign in to your workspace'}
                </h2>
                <p className="text-xs text-[#6B6358] mt-1">
                  {mode === 'signup'
                    ? 'Choose a password and start your private study workspace.'
                    : 'Continue with the account you created.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode((current) => (current === 'signup' ? 'login' : 'signup'));
                }}
                className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer shrink-0"
              >
                {mode === 'signup' ? 'Already registered? Sign in' : 'Create account'}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <InputField
                  id="auth-fullname"
                  label="Full Name"
                  placeholder="Your name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  required
                />
              )}
              <InputField
                id="auth-email"
                label="Email address"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
              <InputField
                id="auth-password"
                label="Password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder={mode === 'login' ? 'Enter your password' : 'At least 8 characters'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={mode === 'login' ? undefined : 8}
                required
              />

              {mode === 'signup' && (
                <p className="text-[11px] text-[#6B6358]">
                  No confirmation email is sent. Check your email address carefully for account recovery.
                </p>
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

              <Button type="submit" disabled={submitting} className="w-full">
                <Lock className="w-4 h-4" />
                <span>
                  {submitting
                    ? mode === 'signup'
                      ? 'Creating your workspace...'
                      : 'Signing in...'
                    : mode === 'signup'
                      ? 'Create Student Account'
                      : 'Sign In'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>
          </Card>
        </div>
      </main>
    </div>
  );
}
