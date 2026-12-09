import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileUp,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  UserX,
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

interface StudentRow {
  id: string;
  profile_id?: string | null;
  registration_number: string;
  full_name: string;
  email: string;
  father_name?: string | null;
  mother_name?: string | null;
  date_of_birth?: string | null;
  phone?: string | null;
  address?: string | null;
  branch: string;
  admission_year: number;
  admission_category?: string | null;
  academic_year_id?: string | null;
  semester_id?: string | null;
  section_id?: string | null;
  is_active: boolean;
  academic_years?: { name: string } | null;
  semesters?: { name: string; number: number } | null;
  sections?: { name: string } | null;
}

interface StudentCredential {
  registrationNumber: string;
  fullName: string;
  email: string;
  temporaryPassword: string;
}

function csvCell(value: string): string {
  const safeValue = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

function downloadStudentCredentialsCsv(credentials: StudentCredential[]) {
  const rows = [
    ['registration_number', 'full_name', 'email', 'temporary_password'],
    ...credentials.map((credential) => [
      credential.registrationNumber,
      credential.fullName,
      credential.email,
      credential.temporaryPassword,
    ]),
  ];
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `student-credentials-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface StudentProfileDetail {
  student: StudentRow;
  enrollments: Array<{
    id: string;
    status: string;
    subjects?: { code: string; name: string; credits: number } | null;
    semesters?: { name: string } | null;
  }>;
  attendance: Array<{
    id: string;
    attended_classes: number;
    total_classes: number;
    attendance_percentage: number;
    subjects?: { code: string; name: string } | null;
  }>;
  internalMarks: Array<{
    id: string;
    total_internal: number;
    endsem_marks: number | null;
    total_marks: number;
    grade: string | null;
    subjects?: { code: string; name: string } | null;
  }>;
  semesterResults: Array<{
    id: string;
    sgpa: number;
    cgpa: number;
    result_status: string;
    semesters?: { name: string } | null;
  }>;
  admissionDocuments: Array<{
    id: string;
    doc_label: string;
    file_name: string;
    created_at: string;
  }>;
}

interface BulkStudentPreview {
  totalRows: number;
  newCount: number;
  existingDuplicateCount: number;
  duplicateInFileCount: number;
  invalidCount: number;
  rows: Array<{
    rowNumber: number;
    registrationNumber: string;
    fullName: string;
    email: string;
    branch: string;
    status: 'new' | 'duplicate_existing' | 'duplicate_in_file' | 'invalid';
    errors: string[];
    existingStudentId?: string;
  }>;
}

export function AdminStudentsPage() {
  const { structure, showToast } = useAuth();
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [sectionFilter, setSectionFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [detailData, setDetailData] = useState<StudentProfileDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [provisionedCredentials, setProvisionedCredentials] = useState<StudentCredential[]>([]);

  // Create student form
  const [form, setForm] = useState({
    registrationNumber: '',
    fullName: '',
    email: '',
    fatherName: '',
    motherName: '',
    dateOfBirth: '',
    phone: '',
    address: '',
    branch: 'Computer Science & Engineering',
    admissionYear: String(new Date().getFullYear()),
    admissionCategory: 'General',
    academicYearId: '',
    semesterId: '',
    sectionId: '',
  });
  const [saving, setSaving] = useState(false);

  // Bulk import state
  const [bulkFile, setBulkFile] = useState<File | null>(null);
  const [bulkPreview, setBulkPreview] = useState<BulkStudentPreview | null>(null);
  const [bulkYearId, setBulkYearId] = useState('');
  const [bulkSemesterId, setBulkSemesterId] = useState('');
  const [bulkSectionId, setBulkSectionId] = useState('');
  const [updateExisting, setUpdateExisting] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ completed: number; total: number } | null>(null);

  // Promote state
  const [promoteYearId, setPromoteYearId] = useState('');
  const [promoteSemId, setPromoteSemId] = useState('');
  const [promoteSecId, setPromoteSecId] = useState('');

  // Admission doc upload & profile editing / enrolment inside profile modal
  const [admDocLabel, setAdmDocLabel] = useState('');
  const [admDocFile, setAdmDocFile] = useState<File | null>(null);
  const [admUploading, setAdmUploading] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [editForm, setEditForm] = useState({
    fullName: '',
    fatherName: '',
    motherName: '',
    phone: '',
    address: '',
    branch: '',
    academicYearId: '',
    semesterId: '',
    sectionId: '',
  });
  const [enrollForm, setEnrollForm] = useState({
    subjectId: '',
    academicYearId: '',
    semesterId: '',
  });

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (semesterFilter) params.set('semesterId', semesterFilter);
      if (sectionFilter) params.set('sectionId', sectionFilter);
      const res = await apiRequest<{ students: StudentRow[] }>(
        `/api/admin/students?${params.toString()}`
      );
      setStudents(res.students);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load students.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, semesterFilter, sectionFilter, showToast]);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const result = await apiRequest<{
        student: StudentRow;
        temporaryPassword?: string;
        accountLinked: boolean;
      }>('/api/admin/students', {
        method: 'POST',
        body: {
          ...form,
          admissionYear: Number(form.admissionYear) || new Date().getFullYear(),
          academicYearId: form.academicYearId || null,
          semesterId: form.semesterId || null,
          sectionId: form.sectionId || null,
          autoEnrollSemesterSubjects: true,
        },
      });
      showToast(
        result.accountLinked
          ? `Student ${form.fullName} linked to their existing account.`
          : `Student ${form.fullName} (${form.registrationNumber}) created.`
      );
      setCreateOpen(false);
      setForm({
        registrationNumber: '',
        fullName: '',
        email: '',
        fatherName: '',
        motherName: '',
        dateOfBirth: '',
        phone: '',
        address: '',
        branch: 'Computer Science & Engineering',
        admissionYear: String(new Date().getFullYear()),
        admissionCategory: 'General',
        academicYearId: '',
        semesterId: '',
        sectionId: '',
      });
      setProvisionedCredentials(
        result.temporaryPassword
          ? [{
              registrationNumber: result.student.registration_number,
              fullName: result.student.full_name,
              email: result.student.email,
              temporaryPassword: result.temporaryPassword,
            }]
          : []
      );
      await loadStudents();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create student.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (st: StudentRow) => {
    try {
      await apiRequest(`/api/admin/students/${st.id}`, {
        method: 'PATCH',
        body: { isActive: !st.is_active },
      });
      showToast(
        `${st.full_name} ${st.is_active ? 'deactivated' : 'reactivated'}.`,
        st.is_active ? 'warning' : 'success'
      );
      await loadStudents();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const openProfile = async (studentId: string) => {
    setDetailLoading(true);
    setEditingProfile(false);
    try {
      const res = await apiRequest<StudentProfileDetail>(`/api/admin/students/${studentId}`);
      setDetailData(res);
      setEditForm({
        fullName: res.student.full_name || '',
        fatherName: res.student.father_name || '',
        motherName: res.student.mother_name || '',
        phone: res.student.phone || '',
        address: res.student.address || '',
        branch: res.student.branch || '',
        academicYearId: res.student.academic_year_id || '',
        semesterId: res.student.semester_id || '',
        sectionId: res.student.section_id || '',
      });
      setEnrollForm({
        subjectId: '',
        academicYearId: res.student.academic_year_id || structure.academicYears[0]?.id || '',
        semesterId: res.student.semester_id || structure.semesters[0]?.id || '',
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load student profile.', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleResetStudentPassword = async () => {
    if (!detailData || !window.confirm(`Generate a new password for ${detailData.student.full_name}? Their current password will stop working.`)) {
      return;
    }

    setSaving(true);
    try {
      const result = await apiRequest<{
        student: Pick<StudentCredential, 'registrationNumber' | 'fullName' | 'email'>;
        temporaryPassword: string;
      }>(`/api/admin/students/${detailData.student.id}/reset-password`, { method: 'POST' });
      setDetailData(null);
      setProvisionedCredentials([{ ...result.student, temporaryPassword: result.temporaryPassword }]);
      showToast('Password reset. Share the temporary password securely.', 'warning');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Password reset failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleLinkStudentAccount = async () => {
    if (
      !detailData ||
      !window.confirm(
        `Link the existing student login for ${detailData.student.email} to this academic record? The email must match exactly.`
      )
    ) {
      return;
    }

    setSaving(true);
    try {
      await apiRequest(`/api/admin/students/${detailData.student.id}/link-account`, {
        method: 'POST',
      });
      showToast('Existing student account linked. Their chosen password remains unchanged.');
      await Promise.all([openProfile(detailData.student.id), loadStudents()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Student account linking failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfileEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailData) return;
    setSaving(true);
    try {
      await apiRequest(`/api/admin/students/${detailData.student.id}`, {
        method: 'PATCH',
        body: editForm,
      });
      showToast('Student profile updated and logged.');
      setEditingProfile(false);
      await Promise.all([openProfile(detailData.student.id), loadStudents()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Profile update failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEnrollSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailData || !enrollForm.subjectId || !enrollForm.academicYearId || !enrollForm.semesterId) return;
    setSaving(true);
    try {
      await apiRequest('/api/admin/enrollments', {
        method: 'POST',
        body: {
          studentId: detailData.student.id,
          subjectId: enrollForm.subjectId,
          academicYearId: enrollForm.academicYearId,
          semesterId: enrollForm.semesterId,
          sectionId: detailData.student.section_id || null,
        },
      });
      showToast('Student enrolled in subject.');
      setEnrollForm((f) => ({ ...f, subjectId: '' }));
      await openProfile(detailData.student.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Enrolment failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveEnrollment = async (enrollmentId: string) => {
    if (!detailData) return;
    try {
      await apiRequest(`/api/admin/enrollments/${enrollmentId}`, { method: 'DELETE' });
      showToast('Subject enrolment removed.', 'neutral');
      await openProfile(detailData.student.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove enrolment.', 'error');
    }
  };

  const handleUploadAdmissionDoc = async () => {
    if (!detailData || !admDocFile || !admDocLabel.trim()) return;
    setAdmUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', admDocFile);
      fd.append('docLabel', admDocLabel.trim());
      await uploadFormDataWithProgress(
        `/api/admin/students/${detailData.student.id}/admission-documents`,
        fd
      );
      showToast('Admission document uploaded securely.');
      setAdmDocLabel('');
      setAdmDocFile(null);
      await openProfile(detailData.student.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Document upload failed.', 'error');
    } finally {
      setAdmUploading(false);
    }
  };

  const openSignedAdmissionDoc = async (docId: string) => {
    try {
      const { signedUrl } = await apiRequest<{ signedUrl: string }>(
        `/api/admin/admission-documents/${docId}/signed-url`
      );
      const a = document.createElement('a');
      a.href = signedUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open document.', 'error');
    }
  };

  const handleBulkPreview = async () => {
    if (!bulkFile) return;
    setBulkBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', bulkFile);
      const res = await uploadFormDataWithProgress<BulkStudentPreview>(
        '/api/admin/students/bulk-preview',
        fd
      );
      setBulkPreview(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Spreadsheet parsing failed.', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkCommit = async () => {
    if (!bulkPreview) return;
    setBulkBusy(true);
    const total = bulkPreview.rows.length;
    const batchSize = 20;
    let completed = 0;
    const credentials: StudentCredential[] = [];
    const failures: Array<{ rowNumber: number; registrationNumber: string; error: string }> = [];
    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    setBulkProgress({ completed, total });

    try {
      for (let offset = 0; offset < total; offset += batchSize) {
        const res = await apiRequest<{
          createdCount: number;
          updatedCount: number;
          skippedCount: number;
          failures: Array<{ rowNumber: number; registrationNumber: string; error: string }>;
          credentials: StudentCredential[];
        }>('/api/admin/students/bulk-commit', {
          method: 'POST',
          body: {
            rows: bulkPreview.rows.slice(offset, offset + batchSize),
            academicYearId: bulkYearId || null,
            semesterId: bulkSemesterId || null,
            sectionId: bulkSectionId || null,
            updateExisting,
          },
        });
        createdCount += res.createdCount;
        updatedCount += res.updatedCount;
        skippedCount += res.skippedCount;
        failures.push(...res.failures);
        credentials.push(...res.credentials);
        completed = Math.min(offset + batchSize, total);
        setBulkProgress({ completed, total });
      }

      showToast(
        `Bulk import finished: ${createdCount} created, ${updatedCount} updated, ${skippedCount} skipped, ${failures.length} failed.`,
        failures.length > 0 ? 'warning' : 'success'
      );
      setBulkOpen(false);
      setBulkFile(null);
      setBulkPreview(null);
      if (credentials.length > 0) {
        setProvisionedCredentials(credentials);
      }
      await loadStudents();
    } catch (err) {
      setBulkPreview(null);
      if (credentials.length > 0) {
        setBulkOpen(false);
        setProvisionedCredentials(credentials);
      }
      if (completed < total) {
        showToast(
          `Import stopped after ${completed} of ${total} rows: ${err instanceof Error ? err.message : 'Bulk commit failed.'} Some rows in the current batch may have been created; validate the file again before retrying.`,
          'error'
        );
      } else {
        showToast(err instanceof Error ? err.message : 'Bulk commit failed.', 'error');
      }
    } finally {
      setBulkProgress(null);
      setBulkBusy(false);
    }
  };

  const handlePromote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoteYearId || !promoteSemId || selectedIds.length === 0) return;
    setSaving(true);
    try {
      await apiRequest('/api/admin/students/promote', {
        method: 'POST',
        body: {
          studentIds: selectedIds,
          targetAcademicYearId: promoteYearId,
          targetSemesterId: promoteSemId,
          targetSectionId: promoteSecId || null,
          autoEnroll: true,
        },
      });
      showToast(`Promoted ${selectedIds.length} student(s) and auto-enrolled semester subjects.`);
      setSelectedIds([]);
      setPromoteOpen(false);
      await loadStudents();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Promotion failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="MIT Manipal · Student Lifecycle Registry"
        title="Student Management"
        subtitle="Create individual student logins, bulk import CSV/Excel rosters with duplicate detection, manage admission documents, and promote cohorts across semesters."
        actions={
          <>
            {selectedIds.length > 0 && (
              <Button variant="secondary" onClick={() => setPromoteOpen(true)}>
                <ArrowUpRight className="w-4 h-4" />
                <span>Promote Selected ({selectedIds.length})</span>
              </Button>
            )}
            <Button variant="secondary" onClick={() => setBulkOpen(true)}>
              <FileSpreadsheet className="w-4 h-4" />
              <span>Bulk CSV/Excel Import</span>
            </Button>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" />
              <span>Add Student</span>
            </Button>
          </>
        }
      />

      {/* Search & Filters */}
      <Card className="p-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5 relative">
            <label htmlFor="st-search" className="text-xs font-semibold text-[#303030] block mb-1.5">
              Search Students
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#6B6358] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="st-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Registration number, name, email, or branch..."
                className="min-h-[44px] w-full rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] pl-10 pr-3.5 text-sm text-[#303030] focus:border-[#E78733]"
              />
            </div>
          </div>
          <div className="md:col-span-3">
            <SelectField
              id="st-filter-sem"
              label="Semester"
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
            >
              <option value="">All Semesters</option>
              {structure.semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.academic_years?.name || ''})
                </option>
              ))}
            </SelectField>
          </div>
          <div className="md:col-span-3">
            <SelectField
              id="st-filter-sec"
              label="Section"
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
            >
              <option value="">All Sections</option>
              {structure.sections.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  Sec {sec.name} — {sec.branch}
                </option>
              ))}
            </SelectField>
          </div>
          <div className="md:col-span-1 flex justify-end">
            <Button variant="secondary" onClick={() => void loadStudents()} aria-label="Refresh list">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </div>
      </Card>

      {/* Student Roster Table */}
      <Card className="p-6">
        <SectionHeader
          title="Registered Students"
          subtitle="Select students to promote to a new semester or open a complete profile for admission documents & academic records."
          right={
            <span className="text-xs font-semibold text-[#6B6358] tabular-nums">
              {students.length} student(s)
            </span>
          }
        />

        {students.length === 0 ? (
          <EmptyState
            title="No students found"
            description="Add a student manually or bulk import a CSV/Excel cohort roster to get started."
            action={
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setBulkOpen(true)}>
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Bulk CSV/Excel Import</span>
                </Button>
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus className="w-4 h-4" />
                  <span>Add Student</span>
                </Button>
              </div>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E8DFCF] text-[11px] font-bold text-[#6B6358] uppercase">
                  <th className="py-2.5 pr-3 w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all students"
                      checked={selectedIds.length === students.length && students.length > 0}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? students.map((s) => s.id) : [])
                      }
                    />
                  </th>
                  <th className="py-2.5 pr-4">Reg. No.</th>
                  <th className="py-2.5 px-3">Student</th>
                  <th className="py-2.5 px-3">Branch & Semester</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE6D8] text-sm">
                {students.map((st) => (
                  <tr key={st.id} className="hover:bg-[#FDF9F2]/80">
                    <td className="py-3 pr-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${st.full_name}`}
                        checked={selectedIds.includes(st.id)}
                        onChange={() => toggleSelect(st.id)}
                      />
                    </td>
                    <td className="py-3 pr-4 font-bold tabular-nums text-[#303030]">
                      {st.registration_number}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-[#303030]">{st.full_name}</div>
                      <div className="text-xs text-[#6B6358]">{st.email}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-xs font-semibold text-[#303030]">{st.branch}</div>
                      <div className="text-xs text-[#6B6358]">
                        {st.semesters?.name || 'No Semester'}
                        {st.sections?.name ? ` · Sec ${st.sections.name}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <StatusText
                        tone={st.is_active ? 'success' : 'error'}
                        label={st.is_active ? 'Active' : 'Inactive'}
                      />
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          variant="secondary"
                          className="min-h-[36px] px-3 text-xs"
                          onClick={() => void openProfile(st.id)}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Profile</span>
                        </Button>
                        <Button
                          variant="ghost"
                          className="min-h-[36px] px-2.5 text-xs"
                          onClick={() => void toggleActive(st)}
                          title={st.is_active ? 'Deactivate student' : 'Reactivate student'}
                        >
                          {st.is_active ? (
                            <UserX className="w-4 h-4 text-[#C0453A]" />
                          ) : (
                            <UserCheck className="w-4 h-4 text-[#3E8E5A]" />
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Add Student Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Register New Student"
        subtitle="Creates the academic profile and enrollments. If the student has already self-registered with this email, their chosen password is retained."
      >
        <form onSubmit={handleCreateStudent} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField
              id="new-regno"
              label="Registration Number"
              placeholder="e.g. 220905114"
              value={form.registrationNumber}
              onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
              required
            />
            <InputField
              id="new-fullname"
              label="Full Name"
              placeholder="e.g. Ananya Deshmukh"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              required
            />
            <InputField
              id="new-email"
              label="Institutional Email"
              type="email"
              placeholder="student@learner.manipal.edu"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
            <p className="sm:col-span-2 text-xs text-[#6B6358]">
              New accounts receive a one-time password to share securely. Existing self-registered accounts are linked without changing their password.
            </p>
            <InputField
              id="new-branch"
              label="Branch / Program"
              value={form.branch}
              onChange={(e) => setForm({ ...form, branch: e.target.value })}
              required
            />
            <InputField
              id="new-admyear"
              label="Admission Year"
              type="number"
              value={form.admissionYear}
              onChange={(e) => setForm({ ...form, admissionYear: e.target.value })}
            />
            <InputField
              id="new-father"
              label="Father's Name"
              value={form.fatherName}
              onChange={(e) => setForm({ ...form, fatherName: e.target.value })}
            />
            <InputField
              id="new-mother"
              label="Mother's Name"
              value={form.motherName}
              onChange={(e) => setForm({ ...form, motherName: e.target.value })}
            />
            <InputField
              id="new-dob"
              label="Date of Birth"
              type="date"
              value={form.dateOfBirth}
              onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
            />
            <InputField
              id="new-phone"
              label="Phone Number"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <SelectField
              id="new-ay"
              label="Academic Year"
              value={form.academicYearId}
              onChange={(e) => setForm({ ...form, academicYearId: e.target.value })}
            >
              <option value="">Select Academic Year</option>
              {structure.academicYears.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="new-sem"
              label="Current Semester"
              value={form.semesterId}
              onChange={(e) => setForm({ ...form, semesterId: e.target.value })}
            >
              <option value="">Select Semester</option>
              {structure.semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="new-sec"
              label="Section"
              value={form.sectionId}
              onChange={(e) => setForm({ ...form, sectionId: e.target.value })}
            >
              <option value="">Select Section</option>
              {structure.sections.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  Sec {sec.name} ({sec.branch})
                </option>
              ))}
            </SelectField>
            <InputField
              id="new-cat"
              label="Admission Category"
              value={form.admissionCategory}
              onChange={(e) => setForm({ ...form, admissionCategory: e.target.value })}
            />
          </div>
          <InputField
            id="new-addr"
            label="Permanent / Hostel Address"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Provisioning...' : 'Create Student Account'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Bulk CSV/XLSX Import Modal */}
      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        maxWidth="max-w-4xl"
        title="Bulk Student Import (CSV / Excel)"
        subtitle="Each newly created student gets a unique temporary password, shown once after import."
      >
        <div className="space-y-5">
          <FileUploadZone
            id="bulk-student-file"
            label="Upload Cohort Roster (.csv, .xlsx, .xls)"
            accept=".csv,.xlsx,.xls"
            maxSizeMb={10}
            helperText="CSV or Excel spreadsheet"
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
              onClick={() => downloadCsvTemplate('students')}
            >
              <Download className="w-4 h-4" />
              <span>Download Sample CSV Template</span>
            </Button>
            <Button
              variant="secondary"
              disabled={!bulkFile || bulkBusy}
              onClick={() => void handleBulkPreview()}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{bulkBusy ? 'Validating Spreadsheet...' : 'Validate & Preview Rows'}</span>
            </Button>
          </div>

          {bulkPreview && (
            <div className="space-y-4 pt-4 border-t border-[#E8DFCF]">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-3">
                  <div className="text-[11px] font-semibold text-[#6B6358]">Ready to Create</div>
                  <div className="text-xl font-bold text-[#2B6B41] tabular-nums">
                    {bulkPreview.newCount}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-3">
                  <div className="text-[11px] font-semibold text-[#6B6358]">Existing Duplicates</div>
                  <div className="text-xl font-bold text-[#8C6112] tabular-nums">
                    {bulkPreview.existingDuplicateCount}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-3">
                  <div className="text-[11px] font-semibold text-[#6B6358]">In-File Duplicates</div>
                  <div className="text-xl font-bold text-[#8C6112] tabular-nums">
                    {bulkPreview.duplicateInFileCount}
                  </div>
                </div>
                <div className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-3">
                  <div className="text-[11px] font-semibold text-[#6B6358]">Invalid Rows</div>
                  <div className="text-xl font-bold text-[#A6352B] tabular-nums">
                    {bulkPreview.invalidCount}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <SelectField
                  id="bulk-ay"
                  label="Assign Academic Year"
                  value={bulkYearId}
                  onChange={(e) => setBulkYearId(e.target.value)}
                >
                  <option value="">Optional</option>
                  {structure.academicYears.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  id="bulk-sem"
                  label="Assign Semester"
                  value={bulkSemesterId}
                  onChange={(e) => setBulkSemesterId(e.target.value)}
                >
                  <option value="">Optional</option>
                  {structure.semesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  id="bulk-sec"
                  label="Assign Section"
                  value={bulkSectionId}
                  onChange={(e) => setBulkSectionId(e.target.value)}
                >
                  <option value="">Optional</option>
                  {structure.sections.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      Sec {sec.name}
                    </option>
                  ))}
                </SelectField>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#303030] cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateExisting}
                  onChange={(e) => setUpdateExisting(e.target.checked)}
                />
                <span>Update existing student records when duplicate registration numbers are found</span>
              </label>

              {bulkProgress && (
                <p className="rounded-lg bg-[#FDF9F2] px-3 py-2 text-xs text-[#6B6358]" role="status">
                  Importing {bulkProgress.completed} of {bulkProgress.total} rows in small batches. Keep this window open.
                </p>
              )}

              <div className="max-h-60 overflow-y-auto border border-[#E8DFCF] rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#FDF9F2] border-b border-[#E8DFCF] text-[#6B6358]">
                    <tr>
                      <th className="py-2 px-3">Row</th>
                      <th className="py-2 px-3">Reg. No.</th>
                      <th className="py-2 px-3">Name & Email</th>
                      <th className="py-2 px-3">Validation Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE6D8]">
                    {bulkPreview.rows.map((r) => (
                      <tr key={r.rowNumber}>
                        <td className="py-2 px-3 tabular-nums">#{r.rowNumber}</td>
                        <td className="py-2 px-3 font-semibold">{r.registrationNumber || '—'}</td>
                        <td className="py-2 px-3">
                          <div className="font-medium text-[#303030]">{r.fullName}</div>
                          <div className="text-[#6B6358]">{r.email}</div>
                        </td>
                        <td className="py-2 px-3">
                          <StatusText
                            tone={
                              r.status === 'new'
                                ? 'success'
                                : r.status === 'invalid'
                                  ? 'error'
                                  : 'warning'
                            }
                            label={
                              r.errors.length > 0 ? r.errors.join('; ') : 'Ready to import'
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setBulkOpen(false)}>
                  Cancel
                </Button>
                <Button disabled={bulkBusy} onClick={() => void handleBulkCommit()}>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {bulkProgress
                      ? `Importing ${bulkProgress.completed}/${bulkProgress.total}...`
                      : bulkBusy
                        ? 'Working...'
                        : 'Confirm & Commit Import'}
                  </span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* Promote Cohort Modal */}
      <Modal
        open={promoteOpen}
        onClose={() => setPromoteOpen(false)}
        title={`Promote ${selectedIds.length} Student(s)`}
        subtitle="Moves selected students to the target academic year, semester, and section and auto-enrolls them into the target semester's subjects."
      >
        <form onSubmit={handlePromote} className="space-y-4">
          <SelectField
            id="prom-ay"
            label="Target Academic Year"
            value={promoteYearId}
            onChange={(e) => setPromoteYearId(e.target.value)}
            required
          >
            <option value="">Select Academic Year</option>
            {structure.academicYears.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            id="prom-sem"
            label="Target Semester"
            value={promoteSemId}
            onChange={(e) => setPromoteSemId(e.target.value)}
            required
          >
            <option value="">Select Semester</option>
            {structure.semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            id="prom-sec"
            label="Target Section (Optional)"
            value={promoteSecId}
            onChange={(e) => setPromoteSecId(e.target.value)}
          >
            <option value="">Keep Unassigned / None</option>
            {structure.sections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                Sec {sec.name} ({sec.branch})
              </option>
            ))}
          </SelectField>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setPromoteOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Promoting...' : 'Confirm Promotion'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Complete Student Profile & Admission Documents Modal */}
      <Modal
        open={Boolean(detailData) || detailLoading}
        onClose={() => setDetailData(null)}
        maxWidth="max-w-4xl"
        title={detailData ? `${detailData.student.full_name} (${detailData.student.registration_number})` : 'Loading Profile...'}
        subtitle={
          detailData
            ? `${detailData.student.branch} · ${detailData.student.email} · Admission ${detailData.student.admission_year}`
            : undefined
        }
      >
        {detailLoading || !detailData ? (
          <p className="text-sm text-[#6B6358]">Loading complete student dossier...</p>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#303030]">Personal &amp; Academic Details</h3>
              <div className="flex flex-wrap justify-end gap-2">
                {detailData.student.profile_id ? (
                  <Button
                    variant="secondary"
                    className="min-h-[36px] text-xs"
                    onClick={() => void handleResetStudentPassword()}
                    disabled={saving}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Generate New Password</span>
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    className="min-h-[36px] text-xs"
                    onClick={() => void handleLinkStudentAccount()}
                    disabled={saving}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Link Existing Account</span>
                  </Button>
                )}
                <Button
                  variant="secondary"
                  className="min-h-[36px] text-xs"
                  onClick={() => setEditingProfile((v) => !v)}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{editingProfile ? 'Cancel Edit' : 'Edit Profile'}</span>
                </Button>
              </div>
            </div>

            {editingProfile ? (
              <form
                onSubmit={handleSaveProfileEdit}
                className="space-y-3 bg-[#FDF9F2] border border-[#E8DFCF] rounded-xl p-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <InputField id="ed-name" label="Full Name" value={editForm.fullName} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} required />
                  <InputField id="ed-branch" label="Branch" value={editForm.branch} onChange={(e) => setEditForm({ ...editForm, branch: e.target.value })} required />
                  <InputField id="ed-father" label="Father's Name" value={editForm.fatherName} onChange={(e) => setEditForm({ ...editForm, fatherName: e.target.value })} />
                  <InputField id="ed-mother" label="Mother's Name" value={editForm.motherName} onChange={(e) => setEditForm({ ...editForm, motherName: e.target.value })} />
                  <InputField id="ed-phone" label="Phone" value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
                  <SelectField id="ed-ay" label="Academic Year" value={editForm.academicYearId} onChange={(e) => setEditForm({ ...editForm, academicYearId: e.target.value })}>
                    <option value="">None</option>
                    {structure.academicYears.map((y) => (
                      <option key={y.id} value={y.id}>{y.name}</option>
                    ))}
                  </SelectField>
                  <SelectField id="ed-sem" label="Semester" value={editForm.semesterId} onChange={(e) => setEditForm({ ...editForm, semesterId: e.target.value })}>
                    <option value="">None</option>
                    {structure.semesters.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </SelectField>
                  <SelectField id="ed-sec" label="Section" value={editForm.sectionId} onChange={(e) => setEditForm({ ...editForm, sectionId: e.target.value })}>
                    <option value="">None</option>
                    {structure.sections.map((sec) => (
                      <option key={sec.id} value={sec.id}>Sec {sec.name} ({sec.branch})</option>
                    ))}
                  </SelectField>
                </div>
                <InputField id="ed-addr" label="Address" value={editForm.address} onChange={(e) => setEditForm({ ...editForm, address: e.target.value })} />
                <div className="flex justify-end">
                  <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</Button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-[#FDF9F2] border border-[#E8DFCF] rounded-xl p-4">
                <div>
                  <span className="text-[#6B6358] block">Father's Name</span>
                  <span className="font-semibold text-[#303030]">
                    {detailData.student.father_name || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#6B6358] block">Mother's Name</span>
                  <span className="font-semibold text-[#303030]">
                    {detailData.student.mother_name || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#6B6358] block">Phone</span>
                  <span className="font-semibold text-[#303030]">
                    {detailData.student.phone || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#6B6358] block">Semester & Section</span>
                  <span className="font-semibold text-[#303030]">
                    {detailData.student.semesters?.name || '—'}
                    {detailData.student.sections?.name ? ` · Sec ${detailData.student.sections.name}` : ''}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-[#6B6358] block">Address</span>
                  <span className="font-semibold text-[#303030]">
                    {detailData.student.address || '—'}
                  </span>
                </div>
              </div>
            )}

            {/* Enrolled Subjects Management (Current & Past Semesters) */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#303030]">
                Enrolled Subjects ({detailData.enrollments.length})
              </h3>
              <form
                onSubmit={handleEnrollSubject}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end bg-[#FDF9F2] border border-[#E8DFCF] rounded-xl p-3.5"
              >
                <div className="sm:col-span-4">
                  <SelectField
                    id="enr-sub"
                    label="Subject"
                    value={enrollForm.subjectId}
                    onChange={(e) => setEnrollForm({ ...enrollForm, subjectId: e.target.value })}
                    required
                  >
                    <option value="">Select Subject</option>
                    {structure.subjects.map((s) => (
                      <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                    ))}
                  </SelectField>
                </div>
                <div className="sm:col-span-3">
                  <SelectField
                    id="enr-ay"
                    label="Academic Year"
                    value={enrollForm.academicYearId}
                    onChange={(e) => setEnrollForm({ ...enrollForm, academicYearId: e.target.value })}
                    required
                  >
                    <option value="">Year</option>
                    {structure.academicYears.map((y) => (
                      <option key={y.id} value={y.id}>{y.name}</option>
                    ))}
                  </SelectField>
                </div>
                <div className="sm:col-span-3">
                  <SelectField
                    id="enr-sem"
                    label="Semester"
                    value={enrollForm.semesterId}
                    onChange={(e) => setEnrollForm({ ...enrollForm, semesterId: e.target.value })}
                    required
                  >
                    <option value="">Semester</option>
                    {structure.semesters.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </SelectField>
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <Button type="submit" disabled={saving} className="w-full">
                    <Plus className="w-4 h-4" />
                    <span>Enroll</span>
                  </Button>
                </div>
              </form>

              {detailData.enrollments.length > 0 && (
                <div className="divide-y divide-[#EFE6D8] border border-[#E8DFCF] rounded-xl px-4 max-h-44 overflow-y-auto">
                  {detailData.enrollments.map((enr) => (
                    <div key={enr.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-[#303030]">
                          {enr.subjects?.code} — {enr.subjects?.name}
                        </span>
                        <span className="text-[#6B6358] ml-2">
                          ({enr.semesters?.name || 'Semester'} · {enr.status})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRemoveEnrollment(enr.id)}
                        className="p-1.5 rounded-lg text-[#C0453A] hover:bg-[#FDF2F0] cursor-pointer"
                        title="Remove enrolment"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Admission Documents */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#303030]">
                Admission &amp; Verification Documents
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end bg-[#FDF9F2] border border-[#E8DFCF] rounded-xl p-4">
                <div className="sm:col-span-4">
                  <InputField
                    id="adm-doc-label"
                    label="Document Label"
                    placeholder="e.g. Class 12 Marksheet"
                    value={admDocLabel}
                    onChange={(e) => setAdmDocLabel(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-5">
                  <input
                    type="file"
                    accept=".pdf,.txt,.md,.doc,.docx"
                    onChange={(e) => setAdmDocFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-xs text-[#6B6358] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#F8DFCA] file:text-[#A85314] file:font-semibold"
                  />
                </div>
                <div className="sm:col-span-3 flex justify-end">
                  <Button
                    variant="secondary"
                    disabled={!admDocFile || !admDocLabel.trim() || admUploading}
                    onClick={() => void handleUploadAdmissionDoc()}
                  >
                    <FileUp className="w-4 h-4" />
                    <span>{admUploading ? 'Uploading...' : 'Upload'}</span>
                  </Button>
                </div>
              </div>

              {detailData.admissionDocuments.length === 0 ? (
                <p className="text-xs text-[#6B6358]">No admission documents uploaded yet.</p>
              ) : (
                <div className="divide-y divide-[#EFE6D8] border border-[#E8DFCF] rounded-xl px-4">
                  {detailData.admissionDocuments.map((doc) => (
                    <div key={doc.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#303030]">{doc.doc_label}</p>
                        <p className="text-[11px] text-[#6B6358] truncate">{doc.file_name}</p>
                      </div>
                      <Button
                        variant="ghost"
                        className="min-h-[34px] text-xs"
                        onClick={() => void openSignedAdmissionDoc(doc.id)}
                      >
                        Signed View
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Academic Snapshot */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="border border-[#E8DFCF] rounded-xl p-4">
                <h4 className="text-xs font-bold text-[#303030] mb-2">
                  Attendance ({detailData.attendance.length})
                </h4>
                {detailData.attendance.length === 0 ? (
                  <p className="text-xs text-[#6B6358]">No attendance records yet.</p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {detailData.attendance.map((a) => (
                      <div key={a.id} className="flex justify-between">
                        <span>{a.subjects?.code}</span>
                        <span className="font-semibold tabular-nums">
                          {Number(a.attendance_percentage).toFixed(1)}% ({a.attended_classes}/
                          {a.total_classes})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border border-[#E8DFCF] rounded-xl p-4">
                <h4 className="text-xs font-bold text-[#303030] mb-2">
                  Semester Results ({detailData.semesterResults.length})
                </h4>
                {detailData.semesterResults.length === 0 ? (
                  <p className="text-xs text-[#6B6358]">No semester results published yet.</p>
                ) : (
                  <div className="space-y-1.5 text-xs">
                    {detailData.semesterResults.map((r) => (
                      <div key={r.id} className="flex justify-between">
                        <span>{r.semesters?.name}</span>
                        <span className="font-semibold tabular-nums">
                          SGPA {Number(r.sgpa).toFixed(2)} · CGPA {Number(r.cgpa).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={provisionedCredentials.length > 0}
        onClose={() => setProvisionedCredentials([])}
        maxWidth="max-w-3xl"
        title="Temporary Student Login Credentials"
        subtitle="Passwords are shown once and are not stored by the application. Share them with students through a secure channel."
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            Download or securely record these credentials before closing. You can generate a new password later, but the original cannot be recovered.
          </div>
          <div className="max-h-72 overflow-auto rounded-xl border border-[#E8DFCF]">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-[#FDF9F2] text-[#6B6358]">
                <tr>
                  <th className="p-2">Registration Number</th>
                  <th className="p-2">Name</th>
                  <th className="p-2">Email</th>
                  <th className="p-2">Temporary Password</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE6D8]">
                {provisionedCredentials.map((credential) => (
                  <tr key={`${credential.registrationNumber}-${credential.email}`}>
                    <td className="p-2">{credential.registrationNumber}</td>
                    <td className="p-2">{credential.fullName}</td>
                    <td className="p-2">{credential.email}</td>
                    <td className="break-all p-2 font-mono">{credential.temporaryPassword}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => downloadStudentCredentialsCsv(provisionedCredentials)}
            >
              <Download className="h-4 w-4" />
              <span>Download Credentials CSV</span>
            </Button>
            <Button onClick={() => setProvisionedCredentials([])}>Done</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
