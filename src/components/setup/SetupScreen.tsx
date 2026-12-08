import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/apiClient';
import { Button, Card, OFFICIAL_MAHE_FULL_LOGO, StatusText } from '../ui/Primitives';

interface MigrationFile {
  fileName: string;
  sql: string;
}

export function SetupScreen() {
  const { status, statusLoading, refreshStatus, showToast } = useAuth();
  const [migrations, setMigrations] = useState<MigrationFile[]>([]);
  const [activeMigration, setActiveMigration] = useState(0);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  useEffect(() => {
    apiRequest<{ migrations: MigrationFile[] }>('/api/system/migrations')
      .then((res) => setMigrations(res.migrations ?? []))
      .catch(() => setMigrations([]));
  }, []);

  const handleCopySql = async (sql: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(sql);
      setCopiedIdx(idx);
      showToast('SQL migration copied to clipboard.');
      window.setTimeout(() => setCopiedIdx(null), 2000);
    } catch {
      showToast('Unable to copy automatically — select the SQL text manually.', 'warning');
    }
  };

  const env = status?.env;
  const db = status?.db;

  return (
    <div className="min-h-screen bg-[#F7F1E7] text-[#303030]">
      {/* Permanent Institutional Header */}
      <header className="sticky top-0 z-30 h-16 bg-[#FFFCF7] border-b border-[#E8DFCF] px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <img
            src={OFFICIAL_MAHE_FULL_LOGO}
            alt="Manipal Academy of Higher Education"
            referrerPolicy="no-referrer"
            className="h-10 sm:h-11 w-auto object-contain mix-blend-multiply"
          />
          <div className="hidden sm:block pl-3.5 border-l border-[#E8DFCF] min-w-0">
            <div className="text-sm font-bold text-[#303030] truncate leading-tight">
              MIT Manipal Academic Portal
            </div>
            <div className="text-[11px] text-[#6B6358] truncate">
              Unified Academic &amp; Learning Platform
            </div>
          </div>
        </div>

        <Button onClick={() => void refreshStatus()} disabled={statusLoading}>
          <RefreshCw className={`w-4 h-4 ${statusLoading ? 'animate-spin' : ''}`} />
          <span>Check Readiness</span>
        </Button>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#A85314]">
            Administrator First-Time Setup
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#303030]">
            Complete Initial Portal Configuration
          </h1>
          <p className="text-sm text-[#6B6358] max-w-3xl leading-relaxed">
            Before students and faculty can sign in, an authorized administrator must configure the
            server environment secrets and initialize the institutional database schema below, then
            select <strong>Check Readiness</strong>.
          </p>
        </div>

        {/* Live Server Readiness Checklist */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <Server className="w-4 h-4 text-[#C96B25]" />
              <h2 className="text-sm font-bold text-[#303030]">1. Server Environment Secrets</h2>
            </div>
            <p className="text-xs text-[#6B6358] leading-relaxed">
              Configure the following server-side variables in your deployment environment or{' '}
              <strong>Settings &gt; Secrets</strong> panel (never expose service keys to the browser):
            </p>
            <div className="divide-y divide-[#E8DFCF] text-xs">
              {[
                { name: 'SUPABASE_URL', ok: env?.supabaseUrlConfigured },
                { name: 'SUPABASE_ANON_KEY', ok: env?.supabaseAnonKeyConfigured },
                { name: 'SUPABASE_SERVICE_ROLE_KEY', ok: env?.supabaseServiceRoleConfigured },
                { name: 'GEMINI_API_KEY', ok: env?.geminiConfigured },
              ].map((item) => (
                <div key={item.name} className="py-2.5 flex items-center justify-between gap-2">
                  <code className="font-mono font-semibold text-[#303030]">{item.name}</code>
                  {item.ok ? (
                    <StatusText tone="success" label="Configured" />
                  ) : (
                    <StatusText tone="error" label="Missing" />
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <Database className="w-4 h-4 text-[#C96B25]" />
              <h2 className="text-sm font-bold text-[#303030]">2. Supabase Database &amp; Storage</h2>
            </div>
            <p className="text-xs text-[#6B6358] leading-relaxed">
              Live status probed from your configured Supabase project:
            </p>
            <div className="divide-y divide-[#E8DFCF] text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <span>PostgreSQL Connectivity</span>
                <StatusText
                  tone={db?.connected ? 'success' : 'error'}
                  label={db?.connected ? 'Connected' : 'Not Connected'}
                />
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span>26+ Relational Tables &amp; pgvector RPC</span>
                <StatusText
                  tone={db?.schemaReady ? 'success' : 'warning'}
                  label={db?.schemaReady ? 'Schema Ready' : 'Migrations Pending'}
                />
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span>Private Storage Buckets (5)</span>
                <StatusText
                  tone={db?.storageReady ? 'success' : 'warning'}
                  label={db?.storageReady ? 'Buckets Provisioned' : 'Pending Migration 002'}
                />
              </div>
            </div>

            {db?.error && (
              <div className="rounded-xl bg-[#FDF2F0] border border-[#EBC6C1] p-3 text-xs text-[#A6352B] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{db.error}</span>
              </div>
            )}
          </Card>
        </div>

        {/* Step-by-Step Instructions */}
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#C96B25]" />
            <h2 className="text-base font-bold text-[#303030]">
              How to Execute Migrations in Supabase
            </h2>
          </div>

          <ol className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-[#6B6358]">
            <li className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-4 space-y-1.5">
              <div className="font-bold text-[#A85314]">Step 1 · Create Project</div>
              <p className="leading-relaxed">
                Create a Supabase project, then open <strong>Project Settings → API</strong> and copy
                your Project URL, <code>anon</code> public key, and <code>service_role</code> secret
                into server Secrets.
              </p>
            </li>
            <li className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-4 space-y-1.5">
              <div className="font-bold text-[#A85314]">Step 2 · Run Both SQL Migrations</div>
              <p className="leading-relaxed">
                Open <strong>SQL Editor</strong> in Supabase. Copy and run{' '}
                <code>001_initial_schema.sql</code> first (enables <code>pgvector</code> and creates
                all 26+ tables), then run <code>002_rls_policies.sql</code> (enables RLS &amp; 5
                private storage buckets).
              </p>
            </li>
            <li className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-4 space-y-1.5">
              <div className="font-bold text-[#A85314]">Step 3 · Bootstrap First Admin</div>
              <p className="leading-relaxed">
                Click <strong>Verify Live Connection</strong> above. You will be routed to the
                one-time Administrator Setup screen to claim the first MIT Manipal Admin account.
              </p>
            </li>
          </ol>

          {/* SQL Migration Viewer & One-Click Copy */}
          {migrations.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFE6D8] border border-[#E8DFCF]">
                  {migrations.map((m, idx) => (
                    <button
                      key={m.fileName}
                      type="button"
                      onClick={() => setActiveMigration(idx)}
                      className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        activeMigration === idx
                          ? 'bg-[#FFFCF7] text-[#303030] shadow-xs'
                          : 'text-[#6B6358] hover:text-[#303030]'
                      }`}
                    >
                      {m.fileName}
                    </button>
                  ))}
                </div>

                <Button
                  variant="secondary"
                  className="min-h-[38px] text-xs"
                  onClick={() =>
                    void handleCopySql(migrations[activeMigration]?.sql ?? '', activeMigration)
                  }
                >
                  {copiedIdx === activeMigration ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#3E8E5A]" />
                      <span>Copied SQL</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy {migrations[activeMigration]?.fileName}</span>
                    </>
                  )}
                </Button>
              </div>

              <pre className="max-h-72 overflow-auto rounded-xl bg-[#26221E] text-[#F5EDE1] p-4 text-[11px] leading-relaxed font-mono">
                {migrations[activeMigration]?.sql}
              </pre>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6B6358]">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#3E8E5A]" />
              <span>Once connected, technical diagnostics remain restricted to Administrator System Settings.</span>
            </span>
          </div>
        </Card>
      </main>
    </div>
  );
}
