import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarRange,
  FileText,
  GraduationCap,
  RefreshCw,
  Settings,
  Shield,
  Users,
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
  StatCard,
  StatusText,
} from '../components/ui/Primitives';

interface AdminDashboardData {
  metrics: {
    totalStudents: number;
    totalTeachers: number;
    activeAcademicYears: number;
    activeAcademicYearNames: string[];
    totalSubjects: number;
    documentsAwaitingProcessing: number;
    failedProcessingJobs: number;
  };
  recentUploads: Array<{
    id: string;
    title: string;
    document_type: string;
    source_filename: string;
    processing_status: string;
    chunk_count: number;
    error_message?: string | null;
    created_at: string;
    subjects?: { code: string; name: string } | null;
  }>;
  failedJobs: Array<{
    id: string;
    title: string;
    source_filename: string;
    document_type: string;
    error_message?: string | null;
    updated_at: string;
  }>;
  recentAuditLogs: Array<{
    id: string;
    actor_email?: string | null;
    actor_role?: string | null;
    action: string;
    entity_type: string;
    summary: string;
    created_at: string;
  }>;
}

function formatUploadStatus(status: string): { label: string; tone: 'success' | 'warning' | 'error' } {
  if (status === 'Indexed successfully') return { label: 'Published', tone: 'success' };
  if (status === 'Failed') return { label: 'Needs attention', tone: 'error' };
  return { label: 'Processing', tone: 'warning' };
}

export function AdminDashboardPage() {
  const { status, navigate, showToast } = useAuth();
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminDashboardData>('/api/admin/dashboard');
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <SkeletonCard lines={2} />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      </div>
    );
  }

  const m = data?.metrics;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="MIT Manipal · Academic Office Administration"
        title="Administrator Overview"
        subtitle="Institutional summary of active students, faculty members, curriculum structure, course materials, and audit activity."
        actions={
          <>
            <Button variant="secondary" onClick={() => void loadDashboard()} disabled={loading}>
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
            <Button variant="secondary" onClick={() => navigate('system-settings')}>
              <Settings className="w-4 h-4" />
              <span>System Settings</span>
            </Button>
            <Button onClick={() => navigate('students')}>
              <Users className="w-4 h-4" />
              <span>Manage Students</span>
            </Button>
          </>
        }
      />

      {/* Non-Destructive Administrator Configuration Warning (Only if a service needs attention) */}
      {status && (!status.ok || !status.db.storageReady || !status.env.geminiConfigured) && (
        <Card className="p-4 border-[#E5C994] bg-[#FDF8EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#A85314] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-[#303030]">
              <p className="font-bold">System Configuration Attention Needed</p>
              <p className="text-[#6B6358] mt-0.5">
                {!status.ok
                  ? 'Database connection or schema initialization is incomplete.'
                  : !status.db.storageReady
                    ? 'One or more private file storage buckets still need to be initialized.'
                    : 'AI service credentials are not configured on the server.'}{' '}
                All portal navigation remains available; open System Settings to inspect details.
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            className="min-h-[38px] text-xs shrink-0"
            onClick={() => navigate('system-settings')}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Open System Settings</span>
          </Button>
        </Card>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Active Students"
          value={m?.totalStudents ?? 0}
          icon={<GraduationCap className="w-4 h-4" />}
          status={<StatusText tone="neutral" label="Enrolled & active" />}
          action={
            <button
              type="button"
              onClick={() => navigate('students')}
              className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
            >
              Open Roster
            </button>
          }
        />
        <StatCard
          label="Active Faculty"
          value={m?.totalTeachers ?? 0}
          icon={<Users className="w-4 h-4" />}
          status={<StatusText tone="neutral" label="Course-assigned" />}
          action={
            <button
              type="button"
              onClick={() => navigate('academic-setup')}
              className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
            >
              Manage Faculty
            </button>
          }
        />
        <StatCard
          label="Active Academic Years"
          value={m?.activeAcademicYears ?? 0}
          subtext={m?.activeAcademicYearNames?.slice(0, 2).join(', ') || 'None configured'}
          icon={<CalendarRange className="w-4 h-4" />}
          status={<StatusText tone="neutral" label={`${m?.totalSubjects ?? 0} total subjects`} />}
          action={
            <button
              type="button"
              onClick={() => navigate('academic-setup')}
              className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
            >
              Configure
            </button>
          }
        />
        <StatCard
          label="Resource Processing"
          value={m?.documentsAwaitingProcessing ?? 0}
          subtext="pending uploads"
          icon={<FileText className="w-4 h-4" />}
          status={
            (m?.failedProcessingJobs ?? 0) > 0 ? (
              <StatusText tone="error" label={`${m?.failedProcessingJobs} need review`} />
            ) : (
              <StatusText tone="success" label="All resources ready" />
            )
          }
          action={
            <button
              type="button"
              onClick={() => navigate('system-settings')}
              className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
            >
              System Settings
            </button>
          }
        />
      </div>

      {/* Quick Workflows */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card interactive className="p-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#303030]">Academic Structure &amp; Faculty</h3>
            <p className="text-xs text-[#6B6358] mt-1">
              Set up years, semesters, sections, subjects, timetables, and faculty assignments.
            </p>
          </div>
          <Button variant="secondary" onClick={() => navigate('academic-setup')}>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </Card>
        <Card interactive className="p-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#303030]">Attendance, Marks &amp; Results</h3>
            <p className="text-xs text-[#6B6358] mt-1">
              Enter manually or bulk-upload CSV/Excel sheets matched by registration number.
            </p>
          </div>
          <Button variant="secondary" onClick={() => navigate('academic-records')}>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </Card>
        <Card interactive className="p-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#303030]">Lectures, LMS &amp; PYQ Uploads</h3>
            <p className="text-xs text-[#6B6358] mt-1">
              Manage course PDFs, recorded lectures, and archived examination question papers.
            </p>
          </div>
          <Button variant="secondary" onClick={() => navigate('lms')}>
            <BookOpen className="w-4 h-4" />
          </Button>
        </Card>
      </div>

      {/* Recent Uploads & Institutional Audit Log */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card className="p-6">
          <SectionHeader
            title="Recent Academic Resource Uploads"
            subtitle="Recently added lectures, course PDFs, and examination papers."
            right={
              <button
                type="button"
                onClick={() => navigate('system-settings')}
                className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
              >
                System Settings
              </button>
            }
          />
          {!data || data.recentUploads.length === 0 ? (
            <EmptyState
              title="No course resources uploaded yet"
              description="Upload LMS materials, recorded lectures, or previous year question papers to populate the academic library."
            />
          ) : (
            <div className="divide-y divide-[#EFE6D8]">
              {data.recentUploads.map((doc) => {
                const st = formatUploadStatus(doc.processing_status);
                return (
                  <div key={doc.id} className="py-3.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#303030] truncate">{doc.title}</p>
                      <p className="text-xs text-[#6B6358] mt-0.5 truncate">
                        {doc.subjects ? `${doc.subjects.code} · ` : ''}
                        {doc.source_filename}
                      </p>
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      <StatusText tone={st.tone} label={st.label} />
                      <div className="text-[11px] text-[#6B6358] tabular-nums">
                        {new Date(doc.created_at).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="p-6">
          <SectionHeader
            title="Recent Audit Trail"
            subtitle="Logged changes to student records, attendance, marks, results, and course uploads."
            right={
              <span className="inline-flex items-center gap-1.5 text-xs text-[#6B6358]">
                <Shield className="w-3.5 h-3.5 text-[#C96B25]" />
                <span>Institutional Audit Log</span>
              </span>
            }
          />
          {!data || data.recentAuditLogs.length === 0 ? (
            <EmptyState
              title="No audit activity recorded yet"
              description="Administrative actions and academic record updates appear here automatically."
            />
          ) : (
            <div className="divide-y divide-[#EFE6D8] max-h-[380px] overflow-y-auto pr-1">
              {data.recentAuditLogs.map((log) => (
                <div key={log.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#A85314]">{log.action}</span>
                    <span className="text-[11px] text-[#6B6358] tabular-nums">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs text-[#303030]">{log.summary}</p>
                  <p className="text-[11px] text-[#6B6358]">
                    By {log.actor_email || 'System'} ({log.actor_role || 'system'})
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
