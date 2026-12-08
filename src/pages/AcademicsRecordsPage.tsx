import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardEdit,
  Download,
  FileSpreadsheet,
  History,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, uploadFormDataWithProgress } from '../services/apiClient';
import { downloadCsvTemplate } from '../services/csvTemplates';
import {
  Button,
  Card,
  EmptyState,
  InputField,
  Modal,
  PageHeader,
  SectionHeader,
  SelectField,
  StatusText,
} from '../components/ui/Primitives';
import { FileUploadZone } from '../components/ui/FileUploadZone';

interface AcademicRecordsResponse {
  attendance: Array<{
    id: string;
    student_id: string;
    subject_id: string;
    attended_classes: number;
    total_classes: number;
    attendance_percentage: number;
    updated_at: string;
    students?: { id: string; registration_number: string; full_name: string } | null;
    subjects?: { id: string; code: string; name: string } | null;
    semesters?: { name: string } | null;
  }>;
  internalMarks: Array<{
    id: string;
    student_id: string;
    subject_id: string;
    quiz1: number;
    quiz2: number;
    assignment_marks: number;
    midsem_marks: number;
    total_internal: number;
    endsem_marks: number | null;
    total_marks: number;
    grade: string | null;
    updated_at: string;
    students?: { id: string; registration_number: string; full_name: string } | null;
    subjects?: { id: string; code: string; name: string } | null;
    semesters?: { name: string } | null;
  }>;
  semesterResults: Array<{
    id: string;
    student_id: string;
    sgpa: number;
    cgpa: number;
    credits_registered: number;
    credits_earned: number;
    result_status: string;
    standing: string;
    students?: { id: string; registration_number: string; full_name: string } | null;
    semesters?: { name: string; number: number } | null;
  }>;
  editHistory: Array<{
    id: string;
    actor_email?: string | null;
    action: string;
    summary: string;
    created_at: string;
  }>;
}

interface RosterStudent {
  id: string;
  registration_number: string;
  full_name: string;
}

interface BulkAcademicPreview {
  recordType: 'attendance' | 'internal_marks' | 'semester_results';
  totalRows: number;
  validCount: number;
  invalidCount: number;
  rows: Array<{
    rowNumber: number;
    registrationNumber: string;
    studentId?: string;
    studentName?: string;
    status: 'valid_insert' | 'valid_update' | 'invalid';
    errors: string[];
    attendedClasses?: number;
    totalClasses?: number;
    quiz1?: number;
    quiz2?: number;
    assignmentMarks?: number;
    midsemMarks?: number;
    endsemMarks?: number | null;
    sgpa?: number;
    cgpa?: number;
  }>;
}

export function AcademicsRecordsPage() {
  const { user, structure, showToast } = useAuth();
  const canEdit = user?.role === 'admin' || user?.role === 'teacher';
  const isAdmin = user?.role === 'admin';

  const [tab, setTab] = useState<'attendance' | 'marks' | 'results' | 'history'>('attendance');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [data, setData] = useState<AcademicRecordsResponse>({
    attendance: [],
    internalMarks: [],
    semesterResults: [],
    editHistory: [],
  });
  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [loading, setLoading] = useState(true);

  // Manual entry modals
  const [attModal, setAttModal] = useState(false);
  const [marksModal, setMarksModal] = useState(false);
  const [resModal, setResModal] = useState(false);
  const [bulkModal, setBulkModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [attForm, setAttForm] = useState({
    studentId: '',
    subjectId: '',
    semesterId: '',
    attendedClasses: '24',
    totalClasses: '28',
  });
  const [marksForm, setMarksForm] = useState({
    studentId: '',
    subjectId: '',
    semesterId: '',
    quiz1: '8',
    quiz2: '8',
    assignmentMarks: '16',
    midsemMarks: '22',
    endsemMarks: '',
    grade: '',
  });
  const [resForm, setResForm] = useState({
    studentId: '',
    semesterId: '',
    sgpa: '8.75',
    cgpa: '8.62',
    creditsRegistered: '22',
    creditsEarned: '22',
    standing: 'Good Standing',
  });

  // Bulk upload state
  const [bulkType, setBulkType] = useState<'attendance' | 'internal_marks' | 'semester_results'>('attendance');
  const [bulkSubId, setBulkSubId] = useState('');
  const [bulkSemId, setBulkSemId] = useState('');
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [bulkPreview, setBulkPreview] = useState<BulkAcademicPreview | null>(null);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (subjectFilter) params.set('subjectId', subjectFilter);
      if (semesterFilter) params.set('semesterId', semesterFilter);
      const res = await apiRequest<AcademicRecordsResponse>(`/api/academics/records?${params.toString()}`);
      setData(res);
      if (canEdit) {
        const stRes = await apiRequest<{ students: RosterStudent[] }>('/api/admin/students');
        setRoster(stRes.students);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load academic records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [canEdit, semesterFilter, showToast, subjectFilter]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const submitManualAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/academics/attendance', {
        method: 'PUT',
        body: {
          studentId: attForm.studentId,
          subjectId: attForm.subjectId,
          semesterId: attForm.semesterId || null,
          attendedClasses: Number(attForm.attendedClasses),
          totalClasses: Number(attForm.totalClasses),
        },
      });
      showToast('Attendance updated and logged to audit trail.');
      setAttModal(false);
      await loadRecords();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const submitManualMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/academics/marks', {
        method: 'PUT',
        body: {
          studentId: marksForm.studentId,
          subjectId: marksForm.subjectId,
          semesterId: marksForm.semesterId || null,
          quiz1: Number(marksForm.quiz1),
          quiz2: Number(marksForm.quiz2),
          assignmentMarks: Number(marksForm.assignmentMarks),
          midsemMarks: Number(marksForm.midsemMarks),
          endsemMarks: marksForm.endsemMarks === '' ? null : Number(marksForm.endsemMarks),
          grade: marksForm.grade.trim() || null,
        },
      });
      showToast('Marks saved and logged to audit trail.');
      setMarksModal(false);
      await loadRecords();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const submitManualResult = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/academics/results', {
        method: 'PUT',
        body: {
          studentId: resForm.studentId,
          semesterId: resForm.semesterId,
          sgpa: Number(resForm.sgpa),
          cgpa: Number(resForm.cgpa),
          creditsRegistered: Number(resForm.creditsRegistered),
          creditsEarned: Number(resForm.creditsEarned),
          standing: resForm.standing,
        },
      });
      showToast('Semester result published.');
      setResModal(false);
      await loadRecords();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Publish failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkPreview = async () => {
    if (!bulkFile) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('file', bulkFile);
      fd.append('recordType', bulkType);
      if (bulkSubId) fd.append('subjectId', bulkSubId);
      if (bulkSemId) fd.append('semesterId', bulkSemId);
      const preview = await uploadFormDataWithProgress<BulkAcademicPreview>(
        '/api/academics/bulk-preview',
        fd
      );
      setBulkPreview(preview);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to parse spreadsheet.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkCommit = async () => {
    if (!bulkPreview) return;
    setSaving(true);
    try {
      const res = await apiRequest<{ savedCount: number }>('/api/academics/bulk-commit', {
        method: 'POST',
        body: {
          recordType: bulkType,
          subjectId: bulkSubId || undefined,
          semesterId: bulkSemId || undefined,
          rows: bulkPreview.rows,
        },
      });
      showToast(`Saved ${res.savedCount} academic record(s) matched by registration number.`);
      setBulkModal(false);
      setBulkFile(null);
      setBulkPreview(null);
      await loadRecords();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk commit failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="MIT Manipal · SLCM Academic Records"
        title="Marks, Attendance & Semester Results"
        subtitle={
          canEdit
            ? 'Enter attendance, internal/end-sem marks, and semester results manually or via bulk CSV/Excel upload matched by student registration number.'
            : 'Read-only view of your personal attendance, internal assessments, end-semester grades, and SGPA/CGPA transcript.'
        }
        actions={
          canEdit && (
            <>
              <Button variant="secondary" onClick={() => setBulkModal(true)}>
                <FileSpreadsheet className="w-4 h-4" />
                <span>Bulk CSV/Excel Upload</span>
              </Button>
              <Button variant="secondary" onClick={() => setAttModal(true)}>
                <ClipboardEdit className="w-4 h-4" />
                <span>Enter Attendance</span>
              </Button>
              <Button onClick={() => setMarksModal(true)}>
                <ClipboardEdit className="w-4 h-4" />
                <span>Enter Marks</span>
              </Button>
              {isAdmin && (
                <Button variant="secondary" onClick={() => setResModal(true)}>
                  <Award className="w-4 h-4" />
                  <span>Publish SGPA/CGPA</span>
                </Button>
              )}
            </>
          )
        }
      />

      {/* Tabs & Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'attendance', label: `Attendance (${data.attendance.length})` },
              { id: 'marks', label: `Internal & Exam Marks (${data.internalMarks.length})` },
              ...(user?.role !== 'teacher'
                ? [{ id: 'results' as const, label: `Semester Results (${data.semesterResults.length})` }]
                : []),
              ...(canEdit ? [{ id: 'history' as const, label: `Edit Audit History` }] : []),
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                tab === t.id
                  ? 'bg-[#B95A16] text-[#FFFCF7]'
                  : 'bg-[#FFFCF7] text-[#303030] border border-[#DDD1BE] hover:bg-[#F5EDE1]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="min-h-[40px] rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] px-3 text-xs font-medium text-[#303030]"
          >
            <option value="">All Subjects</option>
            {structure.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by semester"
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="min-h-[40px] rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] px-3 text-xs font-medium text-[#303030]"
          >
            <option value="">All Semesters</option>
            {structure.semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <Button variant="secondary" onClick={() => void loadRecords()} disabled={loading}>
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Attendance Tab */}
      {tab === 'attendance' && (
        <Card className="p-6">
          <SectionHeader title="Attendance Register" subtitle="Calculated automatically from attended vs. total classes held." />
          {data.attendance.length === 0 ? (
            <EmptyState
              title="No attendance records found"
              description={canEdit ? 'Use Enter Attendance or Bulk CSV/Excel Upload to record attendance.' : 'Your faculty have not published attendance yet.'}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E8DFCF] text-[11px] font-bold text-[#6B6358] uppercase">
                    {canEdit && <th className="py-2.5 pr-4">Student</th>}
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Classes</th>
                    <th className="py-2.5 px-3">Percentage</th>
                    <th className="py-2.5 pl-3 text-right">Standing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE6D8]">
                  {data.attendance.map((row) => {
                    const pct = Number(row.attendance_percentage);
                    return (
                      <tr key={row.id}>
                        {canEdit && (
                          <td className="py-3 pr-4">
                            <div className="font-semibold text-[#303030]">{row.students?.full_name}</div>
                            <div className="text-xs text-[#6B6358] tabular-nums">
                              {row.students?.registration_number}
                            </div>
                          </td>
                        )}
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#303030]">{row.subjects?.code}</div>
                          <div className="text-xs text-[#6B6358]">{row.subjects?.name}</div>
                        </td>
                        <td className="py-3 px-3 tabular-nums">
                          {row.attended_classes} / {row.total_classes}
                        </td>
                        <td className="py-3 px-3 font-bold tabular-nums">{pct.toFixed(1)}%</td>
                        <td className="py-3 pl-3 text-right">
                          <StatusText
                            tone={pct >= 75 ? 'success' : 'error'}
                            label={pct >= 75 ? 'Eligible (>=75%)' : 'Shortage (<75%)'}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Internal & Exam Marks Tab */}
      {tab === 'marks' && (
        <Card className="p-6">
          <SectionHeader title="Internal & End-Semester Marks" subtitle="Quiz 1 (/10), Quiz 2 (/10), Assignment (/20), Mid-Sem (/30), End-Sem (/50)." />
          {data.internalMarks.length === 0 ? (
            <EmptyState title="No marks records found" description="Marks entered by faculty or uploaded via spreadsheet will appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E8DFCF] text-[11px] font-bold text-[#6B6358] uppercase">
                    {canEdit && <th className="py-2.5 pr-4">Student</th>}
                    <th className="py-2.5 px-2">Subject</th>
                    <th className="py-2.5 px-2">Q1</th>
                    <th className="py-2.5 px-2">Q2</th>
                    <th className="py-2.5 px-2">Asgn</th>
                    <th className="py-2.5 px-2">Mid-Sem</th>
                    <th className="py-2.5 px-2">Internal</th>
                    <th className="py-2.5 px-2">End-Sem</th>
                    <th className="py-2.5 pl-2 text-right">Total / Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE6D8] tabular-nums">
                  {data.internalMarks.map((m) => (
                    <tr key={m.id}>
                      {canEdit && (
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-[#303030]">{m.students?.full_name}</div>
                          <div className="text-xs text-[#6B6358]">{m.students?.registration_number}</div>
                        </td>
                      )}
                      <td className="py-3 px-2">
                        <div className="font-semibold text-[#303030]">{m.subjects?.code}</div>
                        <div className="text-xs text-[#6B6358]">{m.subjects?.name}</div>
                      </td>
                      <td className="py-3 px-2">{m.quiz1}</td>
                      <td className="py-3 px-2">{m.quiz2}</td>
                      <td className="py-3 px-2">{m.assignment_marks}</td>
                      <td className="py-3 px-2">{m.midsem_marks}</td>
                      <td className="py-3 px-2 font-bold text-[#303030]">{Number(m.total_internal).toFixed(1)}</td>
                      <td className="py-3 px-2">{m.endsem_marks ?? '—'}</td>
                      <td className="py-3 pl-2 text-right font-bold text-[#A85314]">
                        {Number(m.total_marks).toFixed(1)} {m.grade ? `(${m.grade})` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Semester Results Tab */}
      {tab === 'results' && (
        <Card className="p-6">
          <SectionHeader title="Semester Results (SGPA / CGPA)" subtitle="Official published semester grade point averages." />
          {data.semesterResults.length === 0 ? (
            <EmptyState title="No semester results published" description="Published SGPA/CGPA summaries will appear here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E8DFCF] text-[11px] font-bold text-[#6B6358] uppercase">
                    {canEdit && <th className="py-2.5 pr-4">Student</th>}
                    <th className="py-2.5 px-3">Semester</th>
                    <th className="py-2.5 px-3">SGPA</th>
                    <th className="py-2.5 px-3">CGPA</th>
                    <th className="py-2.5 px-3">Credits</th>
                    <th className="py-2.5 pl-3 text-right">Standing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE6D8] tabular-nums">
                  {data.semesterResults.map((r) => (
                    <tr key={r.id}>
                      {canEdit && (
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-[#303030]">{r.students?.full_name}</div>
                          <div className="text-xs text-[#6B6358]">{r.students?.registration_number}</div>
                        </td>
                      )}
                      <td className="py-3 px-3 font-semibold text-[#303030]">{r.semesters?.name}</td>
                      <td className="py-3 px-3 font-bold text-[#A85314]">{Number(r.sgpa).toFixed(2)}</td>
                      <td className="py-3 px-3 font-bold text-[#303030]">{Number(r.cgpa).toFixed(2)}</td>
                      <td className="py-3 px-3">
                        {r.credits_earned} / {r.credits_registered}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <StatusText tone="success" label={`${r.result_status} · ${r.standing}`} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Edit History Tab */}
      {tab === 'history' && canEdit && (
        <Card className="p-6">
          <SectionHeader
            title="Academic Records Audit History"
            subtitle="Every manual or bulk update to attendance, marks, or results is permanently logged."
            right={<History className="w-4 h-4 text-[#C96B25]" />}
          />
          {data.editHistory.length === 0 ? (
            <EmptyState title="No edits logged yet" description="Modifications to academic records will appear here." />
          ) : (
            <div className="divide-y divide-[#EFE6D8]">
              {data.editHistory.map((h) => (
                <div key={h.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold text-[#A85314]">{h.action}</span>
                    <p className="text-xs text-[#303030] mt-0.5">{h.summary}</p>
                    <p className="text-[11px] text-[#6B6358]">Updated by {h.actor_email || 'System'}</p>
                  </div>
                  <span className="text-[11px] text-[#6B6358] tabular-nums shrink-0">
                    {new Date(h.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Manual Attendance Modal */}
      <Modal open={attModal} onClose={() => setAttModal(false)} title="Enter / Update Attendance">
        <form onSubmit={submitManualAttendance} className="space-y-4">
          <SelectField
            id="m-att-st"
            label="Student"
            value={attForm.studentId}
            onChange={(e) => setAttForm({ ...attForm, studentId: e.target.value })}
            required
          >
            <option value="">Select Student</option>
            {roster.map((s) => (
              <option key={s.id} value={s.id}>
                {s.registration_number} — {s.full_name}
              </option>
            ))}
          </SelectField>
          <SelectField
            id="m-att-sub"
            label="Subject"
            value={attForm.subjectId}
            onChange={(e) => setAttForm({ ...attForm, subjectId: e.target.value })}
            required
          >
            <option value="">Select Subject</option>
            {structure.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            id="m-att-sem"
            label="Semester"
            value={attForm.semesterId}
            onChange={(e) => setAttForm({ ...attForm, semesterId: e.target.value })}
          >
            <option value="">Optional</option>
            {structure.semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </SelectField>
          <div className="grid grid-cols-2 gap-3">
            <InputField
              id="m-att-a"
              label="Attended Classes"
              type="number"
              min={0}
              value={attForm.attendedClasses}
              onChange={(e) => setAttForm({ ...attForm, attendedClasses: e.target.value })}
              required
            />
            <InputField
              id="m-att-t"
              label="Total Classes"
              type="number"
              min={0}
              value={attForm.totalClasses}
              onChange={(e) => setAttForm({ ...attForm, totalClasses: e.target.value })}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAttModal(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Attendance'}</Button>
          </div>
        </form>
      </Modal>

      {/* Manual Marks Modal */}
      <Modal open={marksModal} onClose={() => setMarksModal(false)} title="Enter / Update Subject Marks">
        <form onSubmit={submitManualMarks} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              id="m-mk-st"
              label="Student"
              value={marksForm.studentId}
              onChange={(e) => setMarksForm({ ...marksForm, studentId: e.target.value })}
              required
            >
              <option value="">Select Student</option>
              {roster.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.registration_number} — {s.full_name}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="m-mk-sub"
              label="Subject"
              value={marksForm.subjectId}
              onChange={(e) => setMarksForm({ ...marksForm, subjectId: e.target.value })}
              required
            >
              <option value="">Select Subject</option>
              {structure.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <InputField id="mk-q1" label="Quiz 1 (/10)" type="number" step="0.5" min={0} max={10} value={marksForm.quiz1} onChange={(e) => setMarksForm({ ...marksForm, quiz1: e.target.value })} required />
            <InputField id="mk-q2" label="Quiz 2 (/10)" type="number" step="0.5" min={0} max={10} value={marksForm.quiz2} onChange={(e) => setMarksForm({ ...marksForm, quiz2: e.target.value })} required />
            <InputField id="mk-asg" label="Assignment (/20)" type="number" step="0.5" min={0} max={20} value={marksForm.assignmentMarks} onChange={(e) => setMarksForm({ ...marksForm, assignmentMarks: e.target.value })} required />
            <InputField id="mk-mid" label="Mid-Sem (/30)" type="number" step="0.5" min={0} max={30} value={marksForm.midsemMarks} onChange={(e) => setMarksForm({ ...marksForm, midsemMarks: e.target.value })} required />
            <InputField id="mk-end" label="End-Sem (/50)" type="number" step="0.5" min={0} max={50} placeholder="Optional" value={marksForm.endsemMarks} onChange={(e) => setMarksForm({ ...marksForm, endsemMarks: e.target.value })} />
            <InputField id="mk-gr" label="Grade" placeholder="A+" value={marksForm.grade} onChange={(e) => setMarksForm({ ...marksForm, grade: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setMarksModal(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Marks'}</Button>
          </div>
        </form>
      </Modal>

      {/* Publish Semester Results Modal (Admin Only) */}
      <Modal open={resModal} onClose={() => setResModal(false)} title="Publish Semester Result (SGPA / CGPA)">
        <form onSubmit={submitManualResult} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField id="res-st" label="Student" value={resForm.studentId} onChange={(e) => setResForm({ ...resForm, studentId: e.target.value })} required>
              <option value="">Select Student</option>
              {roster.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.registration_number} — {s.full_name}
                </option>
              ))}
            </SelectField>
            <SelectField id="res-sem" label="Semester" value={resForm.semesterId} onChange={(e) => setResForm({ ...resForm, semesterId: e.target.value })} required>
              <option value="">Select Semester</option>
              {structure.semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </SelectField>
            <InputField id="res-sgpa" label="SGPA (/10)" type="number" step="0.01" min={0} max={10} value={resForm.sgpa} onChange={(e) => setResForm({ ...resForm, sgpa: e.target.value })} required />
            <InputField id="res-cgpa" label="CGPA (/10)" type="number" step="0.01" min={0} max={10} value={resForm.cgpa} onChange={(e) => setResForm({ ...resForm, cgpa: e.target.value })} required />
            <InputField id="res-cr" label="Credits Registered" type="number" value={resForm.creditsRegistered} onChange={(e) => setResForm({ ...resForm, creditsRegistered: e.target.value })} required />
            <InputField id="res-ce" label="Credits Earned" type="number" value={resForm.creditsEarned} onChange={(e) => setResForm({ ...resForm, creditsEarned: e.target.value })} required />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setResModal(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Publishing...' : 'Publish Result'}</Button>
          </div>
        </form>
      </Modal>

      {/* Bulk CSV/XLSX Upload Modal */}
      <Modal
        open={bulkModal}
        onClose={() => setBulkModal(false)}
        maxWidth="max-w-4xl"
        title="Bulk Upload Academic Records (CSV / Excel)"
        subtitle="Automatically matches every row to registered students by registration_number, validates ranges, and shows a preview before committing."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SelectField
              id="blk-type"
              label="Record Type"
              value={bulkType}
              onChange={(e) => {
                setBulkType(e.target.value as 'attendance' | 'internal_marks' | 'semester_results');
                setBulkPreview(null);
              }}
            >
              <option value="attendance">Attendance (registration_number, attended_classes, total_classes)</option>
              <option value="internal_marks">Marks (registration_number, quiz1, quiz2, assignment_marks, midsem_marks, endsem_marks)</option>
              {isAdmin && <option value="semester_results">Semester Results (registration_number, sgpa, cgpa)</option>}
            </SelectField>
            {bulkType !== 'semester_results' && (
              <SelectField
                id="blk-sub"
                label="Target Subject"
                value={bulkSubId}
                onChange={(e) => setBulkSubId(e.target.value)}
                required
              >
                <option value="">Select Subject</option>
                {structure.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </SelectField>
            )}
            <SelectField
              id="blk-sem"
              label="Target Semester"
              value={bulkSemId}
              onChange={(e) => setBulkSemId(e.target.value)}
            >
              <option value="">Select Semester</option>
              {structure.semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </SelectField>
          </div>

          <FileUploadZone
            id="blk-acad-file"
            label="Upload Spreadsheet (.csv, .xlsx)"
            accept=".csv,.xlsx,.xls"
            maxSizeMb={10}
            helperText="Columns matched case-insensitively by registration_number"
            file={bulkFile}
            onFileSelect={(f) => {
              setBulkFile(f);
              setBulkPreview(null);
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="ghost"
              className="text-xs"
              onClick={() => downloadCsvTemplate(bulkType)}
            >
              <Download className="w-4 h-4" />
              <span>Download {bulkType.replace('_', ' ')} CSV Template</span>
            </Button>
            <Button variant="secondary" disabled={!bulkFile || saving} onClick={() => void handleBulkPreview()}>
              {saving ? 'Validating...' : 'Preview Matched Records'}
            </Button>
          </div>

          {bulkPreview && (
            <div className="space-y-3 pt-3 border-t border-[#E8DFCF]">
              <div className="flex items-center gap-4 text-xs font-semibold">
                <StatusText tone="success" label={`${bulkPreview.validCount} matched & valid`} />
                <StatusText tone="error" label={`${bulkPreview.invalidCount} invalid / unmatched`} />
              </div>

              <div className="max-h-56 overflow-y-auto border border-[#E8DFCF] rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#FDF9F2] border-b border-[#E8DFCF] text-[#6B6358]">
                    <tr>
                      <th className="py-2 px-3">Row</th>
                      <th className="py-2 px-3">Reg. No.</th>
                      <th className="py-2 px-3">Matched Student</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE6D8]">
                    {bulkPreview.rows.map((r) => (
                      <tr key={r.rowNumber}>
                        <td className="py-2 px-3 tabular-nums">#{r.rowNumber}</td>
                        <td className="py-2 px-3 font-semibold">{r.registrationNumber}</td>
                        <td className="py-2 px-3">{r.studentName || 'Not found'}</td>
                        <td className="py-2 px-3">
                          <StatusText
                            tone={r.status !== 'invalid' ? 'success' : 'error'}
                            label={
                              r.status === 'valid_update'
                                ? 'Matched (will update existing)'
                                : r.status === 'valid_insert'
                                  ? 'Matched (ready to save)'
                                  : r.errors.join('; ')
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setBulkModal(false)}>Cancel</Button>
                <Button disabled={saving || bulkPreview.validCount === 0} onClick={() => void handleBulkCommit()}>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : `Commit ${bulkPreview.validCount} Record(s)`}</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
