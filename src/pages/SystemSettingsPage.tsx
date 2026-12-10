import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Database,
  HardDrive,
  KeyRound,
  Layers,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/apiClient';
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  SectionHeader,
  SkeletonCard,
  StatusText,
} from '../components/ui/Primitives';

interface DiagnosticDocumentRow {
  id: string;
  title: string;
  document_type: string;
  source_filename: string;
  file_size_bytes?: number;
  processing_status: string;
  chunk_count?: number;
  error_message?: string | null;
  created_at?: string;
  updated_at: string;
  subjects?: { code: string; name: string } | null;
}

interface AdminDiagnosticsPayload {
  checkedAt: string;
  database: {
    connected: boolean;
    schemaReady: boolean;
    error: string | null;
    counts: {
      profiles: number;
      students: number;
      teachers: number;
      subjects: number;
    };
  };
  authentication: {
    configured: boolean;
    serviceRoleConfigured: boolean;
    hasAdminAccount: boolean;
    activeAdmins: number;
    activeTeachers: number;
    activeStudents: number;
  };
  storage: {
    ready: boolean;
    buckets: Array<{ id: string; exists: boolean }>;
    error: string | null;
  };
  vectorDatabase: {
    ready: boolean;
    hybridSearchReady?: boolean;
    totalChunks: number;
    embeddingModel: string;
    dimensions: number;
    error: string | null;
  };
  ragProcessing: {
    totalDocuments: number;
    indexedCount: number;
    processingCount: number;
    failedCount: number;
    documents: DiagnosticDocumentRow[];
  };
  groqApi: {
    configured: boolean;
    chatModel: string;
    transcriptionModel: string;
  };
  localEmbeddings: {
    model: string;
    dimensions: number;
    storedDimensions: number;
  };
  documentErrors: DiagnosticDocumentRow[];
  failedJobs: DiagnosticDocumentRow[];
}

const ACTIVE_STATUSES = new Set([
  'Uploaded',
  'Processing',
  'Transcription in progress',
  'Extracting text',
  'Generating embeddings',
]);

interface MigrationFile {
  fileName: string;
  sql: string;
}

export function SystemSettingsPage() {
  const { user, status, refreshStatus, showToast } = useAuth();
  const [data, setData] = useState<AdminDiagnosticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [retryingId, setRetryingId] = useState<string | null>(null);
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

  const loadDiagnostics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminDiagnosticsPayload>('/api/system/admin-diagnostics');
      setData(res);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to load system diagnostics.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadDiagnostics();
  }, [loadDiagnostics]);

  // Auto-poll every 5 seconds while any document is actively processing
  useEffect(() => {
    if (!data) return;
    const hasActive = data.ragProcessing.documents.some((d) =>
      ACTIVE_STATUSES.has(d.processing_status)
    );
    if (!hasActive) return;
    const timer = window.setInterval(() => {
      void loadDiagnostics();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [data, loadDiagnostics]);

  const handleRetryJob = async (docId: string) => {
    setRetryingId(docId);
    try {
      await apiRequest(`/api/content/documents/${docId}/retry`, { method: 'POST' });
      showToast('Document re-queued for text extraction and vector indexing.');
      await loadDiagnostics();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to re-queue document.', 'error');
    } finally {
      setRetryingId(null);
    }
  };

  // Defense-in-depth UI guard (backend also enforces requireRole('admin'))
  if (user?.role !== 'admin') {
    return (
      <Card className="p-6">
        <EmptyState
          title="Administrator Access Required"
          description="System configuration and infrastructure diagnostics are restricted to authorized administrators."
        />
      </Card>
    );
  }

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <SkeletonCard lines={2} />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Administrator Only · Platform Infrastructure"
        title="System Settings"
        subtitle="Monitor live database connectivity, authentication, private file storage, vector search indexing, AI model configuration, and document processing diagnostics."
        actions={
          <Button
            variant="secondary"
            onClick={() => {
              void refreshStatus();
              void loadDiagnostics();
            }}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Status</span>
          </Button>
        }
      />

      {/* Non-Destructive Configuration Warning if Supabase / Storage / Groq needs setup */}
      {status && (!status.ok || !status.db.storageReady || !status.env.groqConfigured) && (
        <Card className="p-4 border-[#E5C994] bg-[#FDF8EC] flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#A85314] shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed text-[#303030]">
            <p className="font-bold">Configuration Incomplete</p>
            <p className="text-[#6B6358] mt-0.5">
              {status.env.missingVars.length > 0
                ? `Missing server environment secrets: ${status.env.missingVars.join(', ')}. Configure them in Settings > Secrets and click Refresh Status.`
                : !status.db.schemaReady || !status.db.storageReady
                  ? 'Run the SQL migration scripts in the Database Setup & Migrations section below inside your Supabase SQL Editor.'
                  : 'Review the service diagnostics cards below.'}
            </p>
          </div>
        </Card>
      )}

      {/* Core Infrastructure Status Grid (6 Dedicated Sections) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {/* 1. Database Connection Status */}
        <Card className="p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#C96B25]" />
                <h2 className="text-sm font-bold text-[#303030]">Database Connection</h2>
              </div>
              <StatusText
                tone={data?.database.connected && data?.database.schemaReady ? 'success' : 'error'}
                label={
                  data?.database.connected && data?.database.schemaReady
                    ? 'Connected'
                    : data?.database.connected
                      ? 'Schema Pending'
                      : 'Disconnected'
                }
              />
            </div>

            <div className="divide-y divide-[#EFE6D8] text-xs">
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#6B6358]">Engine</span>
                <span className="font-semibold text-[#303030]">Supabase PostgreSQL</span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#6B6358]">Schema &amp; RLS Migrations</span>
                <span className="font-semibold text-[#303030]">
                  {data?.database.schemaReady ? 'Verified' : 'Incomplete'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#6B6358]">Records (Students / Faculty / Subjects)</span>
                <span className="font-semibold text-[#303030] tabular-nums">
                  {data?.database.counts.students ?? 0} / {data?.database.counts.teachers ?? 0} /{' '}
                  {data?.database.counts.subjects ?? 0}
                </span>
              </div>
            </div>
          </div>

          {data?.database.error && (
            <p className="text-xs text-[#A6352B] bg-[#FDF2F0] border border-[#EBC6C1] rounded-xl p-2.5">
              {data.database.error}
            </p>
          )}
        </Card>

        {/* 2. Authentication Status */}
        <Card className="p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#C96B25]" />
                <h2 className="text-sm font-bold text-[#303030]">Authentication Status</h2>
              </div>
              <StatusText
                tone={
                  data?.authentication.configured && data?.authentication.serviceRoleConfigured
                    ? 'success'
                    : 'error'
                }
                label={data?.authentication.configured ? 'Active' : 'Unconfigured'}
              />
            </div>

            <div className="divide-y divide-[#EFE6D8] text-xs">
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#6B6358]">Provider</span>
                <span className="font-semibold text-[#303030]">Supabase Auth (JWT + RBAC)</span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#6B6358]">Server Service Role</span>
                <span className="font-semibold text-[#303030]">
                  {data?.authentication.serviceRoleConfigured ? 'Configured (Server-Only)' : 'Missing'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#6B6358]">Active Accounts (Admin / Faculty / Student)</span>
                <span className="font-semibold text-[#303030] tabular-nums">
                  {data?.authentication.activeAdmins ?? 0} / {data?.authentication.activeTeachers ?? 0} /{' '}
                  {data?.authentication.activeStudents ?? 0}
                </span>
              </div>
            </div>
          </div>
        </Card>

        {/* 3. File Storage Status */}
        <Card className="p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#C96B25]" />
                <h2 className="text-sm font-bold text-[#303030]">File Storage Status</h2>
              </div>
              <StatusText
                tone={data?.storage.ready ? 'success' : 'warning'}
                label={data?.storage.ready ? 'All Buckets Ready' : 'Attention Needed'}
              />
            </div>

            <div className="divide-y divide-[#EFE6D8] text-xs">
              {(data?.storage.buckets ?? []).map((b) => (
                <div key={b.id} className="py-1.5 flex items-center justify-between gap-2">
                  <code className="font-mono text-[11px] text-[#303030]">{b.id}</code>
                  {b.exists ? (
                    <span className="inline-flex items-center gap-1 text-[#2B6B41] font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Ready</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#A6352B] font-semibold">
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Missing</span>
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {data?.storage.error && (
            <p className="text-xs text-[#A6352B] bg-[#FDF2F0] border border-[#EBC6C1] rounded-xl p-2.5">
              {data.storage.error}
            </p>
          )}
        </Card>

        {/* 4. Vector Database Status */}
        <Card className="p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#C96B25]" />
                <h2 className="text-sm font-bold text-[#303030]">Vector Database Status</h2>
              </div>
              <StatusText
                tone={data?.vectorDatabase.ready ? 'success' : 'error'}
                label={data?.vectorDatabase.ready ? 'Operational' : 'Unavailable'}
              />
            </div>

            <div className="divide-y divide-[#EFE6D8] text-xs">
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#6B6358]">Extension</span>
                <span className="font-semibold text-[#303030]">pgvector (HNSW Cosine Index)</span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#6B6358]">Hybrid Semantic + FTS</span>
                <span className="font-semibold text-[#303030]">
                  {data?.vectorDatabase.hybridSearchReady ? 'Active (Migration 003)' : 'Cosine Only (Run Migration 003)'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#6B6358]">Embedding Dimensions</span>
                <span className="font-semibold text-[#303030] tabular-nums">
                  {data?.vectorDatabase.dimensions ?? 768}-dim
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#6B6358]">Stored Vector Chunks</span>
                <span className="font-semibold text-[#303030] tabular-nums">
                  {(data?.vectorDatabase.totalChunks ?? 0).toLocaleString()}
                </span>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-[#8A5A18] bg-[#FDF8EC] border border-[#E5C994] rounded-xl p-2.5">
              After changing embedding models, re-index existing documents before relying on semantic search.
            </p>
          </div>

          {data?.vectorDatabase.error && (
            <p className="text-xs text-[#A6352B] bg-[#FDF2F0] border border-[#EBC6C1] rounded-xl p-2.5">
              {data.vectorDatabase.error}
            </p>
          )}
        </Card>

        {/* 5. RAG Processing Status */}
        <Card className="p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#C96B25]" />
                <h2 className="text-sm font-bold text-[#303030]">RAG Processing Status</h2>
              </div>
              <StatusText
                tone={
                  (data?.ragProcessing.failedCount ?? 0) > 0
                    ? 'error'
                    : (data?.ragProcessing.processingCount ?? 0) > 0
                      ? 'warning'
                      : 'success'
                }
                label={
                  (data?.ragProcessing.failedCount ?? 0) > 0
                    ? `${data?.ragProcessing.failedCount} Failed`
                    : (data?.ragProcessing.processingCount ?? 0) > 0
                      ? `${data?.ragProcessing.processingCount} Active`
                      : 'Healthy'
                }
              />
            </div>

            <div className="divide-y divide-[#EFE6D8] text-xs">
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#6B6358]">Orchestration</span>
                <span className="font-semibold text-[#303030]">LangChain + LangGraph</span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#6B6358]">Indexed Successfully</span>
                <span className="font-semibold text-[#2B6B41] tabular-nums">
                  {data?.ragProcessing.indexedCount ?? 0} / {data?.ragProcessing.totalDocuments ?? 0}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="text-[#6B6358]">Queued / Active / Failed</span>
                <span className="font-semibold text-[#303030] tabular-nums">
                  {data?.ragProcessing.processingCount ?? 0} active ·{' '}
                  <span
                    className={
                      (data?.ragProcessing.failedCount ?? 0) > 0 ? 'text-[#A6352B]' : ''
                    }
                  >
                    {data?.ragProcessing.failedCount ?? 0} failed
                  </span>
                </span>
              </div>
            </div>
          </div>
        </Card>

        {/* 6. AI Provider Configuration */}
        <Card className="p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C96B25]" />
                <h2 className="text-sm font-bold text-[#303030]">AI Provider Configuration</h2>
              </div>
              <StatusText
                tone={data?.groqApi.configured ? 'success' : 'error'}
                label={data?.groqApi.configured ? 'Groq Configured' : 'GROQ_API_KEY Missing'}
              />
            </div>

            <div className="divide-y divide-[#EFE6D8] text-xs">
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#6B6358] flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#C96B25]" />
                  <span>Chat &amp; Reasoning</span>
                </span>
                <code className="font-mono text-[11px] font-semibold text-[#303030]">
                  {data?.groqApi.chatModel ?? '—'}
                </code>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#6B6358]">Local Embeddings</span>
                <code className="font-mono text-[11px] font-semibold text-[#303030]">
                  {data?.localEmbeddings.model ?? '—'} ({data?.localEmbeddings.dimensions ?? '—'}-dim output, {data?.localEmbeddings.storedDimensions ?? '—'}-dim stored)
                </code>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#6B6358]">Lecture Transcription</span>
                <code className="font-mono text-[11px] font-semibold text-[#303030]">
                  {data?.groqApi.transcriptionModel ?? '—'}
                </code>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* 7. Failed Indexing Jobs & 8. Document Processing Errors */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card className="p-6">
          <SectionHeader
            title="Failed Indexing Jobs"
            subtitle="Documents that stopped during extraction, transcription, or embedding generation."
            right={
              <StatusText
                tone={(data?.failedJobs.length ?? 0) > 0 ? 'error' : 'success'}
                label={
                  (data?.failedJobs.length ?? 0) > 0
                    ? `${data?.failedJobs.length} failed`
                    : 'No failed jobs'
                }
              />
            }
          />
          {!data || data.failedJobs.length === 0 ? (
            <EmptyState
              title="No failed indexing jobs"
              description="All submitted academic documents have processed without failure."
            />
          ) : (
            <div className="space-y-3">
              {data.failedJobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-xl bg-[#FDF8F7] border border-[#EBC6C1] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#C0453A] shrink-0" />
                      <p className="text-sm font-bold text-[#303030] truncate">{job.title}</p>
                    </div>
                    <p className="text-xs text-[#6B6358] mt-0.5 truncate">
                      {job.document_type} · {job.source_filename}
                    </p>
                    {job.error_message && (
                      <p className="text-xs text-[#A6352B] mt-1">{job.error_message}</p>
                    )}
                  </div>
                  <Button
                    variant="secondary"
                    className="min-h-[38px] text-xs shrink-0"
                    disabled={retryingId === job.id}
                    onClick={() => void handleRetryJob(job.id)}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{retryingId === job.id ? 'Retrying...' : 'Retry Indexing'}</span>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-6">
          <SectionHeader
            title="Document Processing Errors"
            subtitle="Recent extraction, OCR, speech-to-text, or embedding diagnostics."
            right={
              <StatusText
                tone={(data?.documentErrors.length ?? 0) > 0 ? 'warning' : 'success'}
                label={
                  (data?.documentErrors.length ?? 0) > 0
                    ? `${data?.documentErrors.length} error(s)`
                    : 'No errors recorded'
                }
              />
            }
          />
          {!data || data.documentErrors.length === 0 ? (
            <EmptyState
              title="No document processing errors"
              description="Extraction, transcription, and embedding errors will be logged here if any occur."
            />
          ) : (
            <div className="divide-y divide-[#EFE6D8] max-h-[340px] overflow-y-auto pr-1">
              {data.documentErrors.map((errDoc) => (
                <div key={errDoc.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#303030] truncate">{errDoc.title}</span>
                    <span className="text-[11px] text-[#6B6358] tabular-nums shrink-0">
                      {new Date(errDoc.updated_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6B6358] truncate">
                    {errDoc.subjects ? `${errDoc.subjects.code} · ` : ''}
                    {errDoc.source_filename} · Status: {errDoc.processing_status}
                  </p>
                  <p className="text-xs text-[#A6352B] leading-relaxed">{errDoc.error_message}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Full RAG Document Ingestion Queue Table */}
      <Card className="p-6">
        <SectionHeader
          title="RAG Document Indexing Queue"
          subtitle="Stages: Uploaded → Processing → Extracting text / Transcription in progress → Generating embeddings → Indexed successfully."
          right={
            data?.checkedAt ? (
              <span className="text-xs text-[#6B6358] tabular-nums">
                Checked {new Date(data.checkedAt).toLocaleTimeString()}
              </span>
            ) : undefined
          }
        />

        {!data || data.ragProcessing.documents.length === 0 ? (
          <EmptyState
            title="No indexed documents yet"
            description="Uploaded LMS materials, recorded lectures, and PYQ papers will appear here with real-time RAG indexing metrics."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E8DFCF] text-[11px] font-bold text-[#6B6358] uppercase">
                  <th className="py-2.5 pr-4">Document</th>
                  <th className="py-2.5 px-3">Type &amp; Subject</th>
                  <th className="py-2.5 px-3">Pipeline Status</th>
                  <th className="py-2.5 px-3">Vector Chunks</th>
                  <th className="py-2.5 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE6D8]">
                {data.ragProcessing.documents.map((doc) => {
                  const tone =
                    doc.processing_status === 'Indexed successfully'
                      ? 'success'
                      : doc.processing_status === 'Failed'
                        ? 'error'
                        : 'warning';
                  return (
                    <tr key={doc.id}>
                      <td className="py-3 pr-4">
                        <div className="font-semibold text-[#303030]">{doc.title}</div>
                        <div className="text-xs text-[#6B6358] truncate max-w-xs">
                          {doc.source_filename}
                        </div>
                        {doc.error_message && (
                          <div className="text-xs text-[#A6352B] mt-1">{doc.error_message}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs">
                        <div className="font-semibold text-[#303030]">{doc.document_type}</div>
                        <div className="text-[#6B6358]">
                          {doc.subjects ? `${doc.subjects.code} — ${doc.subjects.name}` : 'General'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <StatusText tone={tone} label={doc.processing_status} />
                      </td>
                      <td className="py-3 px-3 font-semibold tabular-nums">
                        {doc.chunk_count ?? 0}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <Button
                          variant="secondary"
                          className="min-h-[36px] text-xs"
                          disabled={retryingId === doc.id}
                          onClick={() => void handleRetryJob(doc.id)}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{retryingId === doc.id ? 'Retrying...' : 'Re-Index'}</span>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Database Environment & SQL Migrations Reference (Admin-Only Configuration Panel) */}
      <Card className="p-6 space-y-5">
        <SectionHeader
          title="Environment Secrets &amp; SQL Migrations"
          subtitle="Verify server-side environment variables and copy institutional SQL migrations for Supabase SQL Editor."
          right={<Server className="w-4 h-4 text-[#C96B25]" />}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            { name: 'SUPABASE_URL', ok: status?.env.supabaseUrlConfigured },
            { name: 'SUPABASE_ANON_KEY', ok: status?.env.supabaseAnonKeyConfigured },
            { name: 'SUPABASE_SERVICE_ROLE_KEY', ok: status?.env.supabaseServiceRoleConfigured },
            { name: 'GROQ_API_KEY', ok: status?.env.groqConfigured },
          ].map((item) => (
            <div
              key={item.name}
              className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] px-3.5 py-2.5 flex items-center justify-between gap-2"
            >
              <code className="font-mono font-semibold text-[11px] text-[#303030] truncate">
                {item.name}
              </code>
              <StatusText tone={item.ok ? 'success' : 'error'} label={item.ok ? 'Set' : 'Missing'} />
            </div>
          ))}
        </div>

        {migrations.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFE6D8] border border-[#E8DFCF]">
                {migrations.map((m, idx) => (
                  <button
                    key={m.fileName}
                    type="button"
                    onClick={() => setActiveMigration(idx)}
                    className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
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
                className="min-h-[36px] text-xs"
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

            <pre className="max-h-64 overflow-auto rounded-xl bg-[#26221E] text-[#F5EDE1] p-4 text-[11px] leading-relaxed font-mono">
              {migrations[activeMigration]?.sql}
            </pre>
          </div>
        )}
      </Card>
    </div>
  );
}
