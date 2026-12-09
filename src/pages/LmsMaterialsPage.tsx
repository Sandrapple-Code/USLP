import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  ClipboardCheck,
  Download,
  FileUp,
  Plus,
  Pencil,
  RefreshCw,
  Replace,
  Archive,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, uploadFormDataWithProgress } from '../services/apiClient';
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
import { SemanticSearchPanel } from '../components/search/SemanticSearchPanel';

interface CourseMaterialRow {
  id: string;
  subject_id: string;
  semester_id?: string | null;
  module_number: number;
  module_title: string;
  title: string;
  description?: string | null;
  material_type: string;
  file_name: string;
  file_size_bytes: number;
  version: number;
  created_at: string;
  archived_at?: string | null;
  subjects?: { id: string; code: string; name: string; credits: number } | null;
  semesters?: { id?: string; name: string } | null;
  documents?: { id: string; processing_status: string; chunk_count: number } | null;
}

interface AssignmentRow {
  id: string;
  subject_id: string;
  title: string;
  description: string;
  due_date: string;
  max_marks: number;
  instruction_file_name?: string | null;
  archived_at?: string | null;
  subjects?: { id: string; code: string; name: string } | null;
}

interface SubmissionRow {
  id: string;
  assignment_id: string;
  student_id: string;
  file_name: string;
  submitted_at: string;
  marks_awarded?: number | null;
  feedback?: string | null;
  status: string;
  students?: { registration_number: string; full_name: string } | null;
}

interface AnnouncementRow {
  id: string;
  subject_id?: string | null;
  title: string;
  body: string;
  priority: string;
  created_at: string;
  archived_at?: string | null;
  subjects?: { code: string; name: string } | null;
  profiles?: { full_name: string } | null;
}

function toLocalDateTimeInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function LmsMaterialsPage() {
  const { user, structure, showToast } = useAuth();
  const canManage = user?.role === 'admin' || user?.role === 'teacher';
  const canManageAnnouncement = (announcement: AnnouncementRow) =>
    user?.role === 'admin' ||
    (user?.role === 'teacher' &&
      Boolean(announcement.subject_id) &&
      user.assignedSubjectIds.includes(announcement.subject_id ?? ''));

  const [tab, setTab] = useState<'materials' | 'assignments' | 'announcements'>('materials');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [materials, setMaterials] = useState<CourseMaterialRow[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionRow[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [uploadMatOpen, setUploadMatOpen] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<CourseMaterialRow | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<CourseMaterialRow | null>(null);
  const [assignmentArchiveTarget, setAssignmentArchiveTarget] = useState<AssignmentRow | null>(null);
  const [announcementArchiveTarget, setAnnouncementArchiveTarget] = useState<AnnouncementRow | null>(null);
  const [editAssignmentTarget, setEditAssignmentTarget] = useState<AssignmentRow | null>(null);
  const [editAnnouncementTarget, setEditAnnouncementTarget] = useState<AnnouncementRow | null>(null);
  const [asgModalOpen, setAsgModalOpen] = useState(false);
  const [annModalOpen, setAnnModalOpen] = useState(false);
  const [submitTarget, setSubmitTarget] = useState<AssignmentRow | null>(null);
  const [gradeTarget, setGradeTarget] = useState<SubmissionRow | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const [matForm, setMatForm] = useState({
    academicYearId: '',
    semesterId: '',
    subjectId: '',
    moduleNumber: '1',
    moduleTitle: 'Module 1',
    title: '',
    description: '',
    materialType: 'Lecture PDF',
  });
  const [asgForm, setAsgForm] = useState({
    subjectId: '',
    title: '',
    description: '',
    dueDate: '',
    maxMarks: '10',
  });
  const [annForm, setAnnForm] = useState({
    subjectId: '',
    title: '',
    body: '',
    priority: 'Normal',
  });
  const [gradeForm, setGradeForm] = useState({ marksAwarded: '', feedback: '' });
  const [assignmentEditForm, setAssignmentEditForm] = useState({
    title: '',
    description: '',
    dueDate: '',
    maxMarks: '',
  });
  const [announcementEditForm, setAnnouncementEditForm] = useState({
    title: '',
    body: '',
    priority: 'Normal',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, aRes, annRes] = await Promise.all([
        apiRequest<{ materials: CourseMaterialRow[] }>(
          `/api/content/lms/materials${includeArchived && canManage ? '?includeArchived=true' : ''}`
        ),
        apiRequest<{ assignments: AssignmentRow[]; submissions: SubmissionRow[] }>(
          `/api/content/lms/assignments${includeArchived && canManage ? '?includeArchived=true' : ''}`
        ),
        apiRequest<{ announcements: AnnouncementRow[] }>(
          `/api/content/lms/announcements${includeArchived && canManage ? '?includeArchived=true' : ''}`
        ),
      ]);
      setMaterials(mRes.materials);
      setAssignments(aRes.assignments);
      setSubmissions(aRes.submissions);
      setAnnouncements(annRes.announcements);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load LMS data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [canManage, includeArchived, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Group materials by Subject -> Module (supports filtering by Semester & Subject for past semesters)
  const materialsBySubject = useMemo(() => {
    const filtered = materials.filter((m) => {
      if (selectedSubjectId && m.subject_id !== selectedSubjectId) return false;
      if (selectedSemesterId && m.semester_id !== selectedSemesterId) return false;
      return true;
    });

    const map = new Map<string, { subjectLabel: string; modules: Map<string, CourseMaterialRow[]> }>();
    for (const m of filtered) {
      const subLabel = m.subjects ? `${m.subjects.code} — ${m.subjects.name}` : 'Course';
      if (!map.has(subLabel)) map.set(subLabel, { subjectLabel: subLabel, modules: new Map() });
      const modKey = `Module ${m.module_number}: ${m.module_title}`;
      const bucket = map.get(subLabel)!;
      if (!bucket.modules.has(modKey)) bucket.modules.set(modKey, []);
      bucket.modules.get(modKey)!.push(m);
    }
    return Array.from(map.values());
  }, [materials, selectedSemesterId, selectedSubjectId]);

  const handleUploadMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      showToast('Please select a PDF or document file.', 'warning');
      return;
    }
    setBusy(true);
    setUploadPct(0);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('subjectId', matForm.subjectId);
      if (matForm.academicYearId) fd.append('academicYearId', matForm.academicYearId);
      if (matForm.semesterId) fd.append('semesterId', matForm.semesterId);
      fd.append('moduleNumber', matForm.moduleNumber);
      fd.append('moduleTitle', matForm.moduleTitle);
      fd.append('title', matForm.title);
      if (matForm.description) fd.append('description', matForm.description);
      fd.append('materialType', matForm.materialType);

      await uploadFormDataWithProgress('/api/content/lms/materials', fd, setUploadPct);
      showToast('Course material uploaded successfully.');
      setUploadMatOpen(false);
      setFile(null);
      setMatForm({ ...matForm, title: '', description: '' });
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Material upload failed.', 'error');
    } finally {
      setBusy(false);
      setUploadPct(null);
    }
  };

  const handleReplaceMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replaceTarget || !file) return;
    setBusy(true);
    setUploadPct(0);
    try {
      const fd = new FormData();
      fd.append('file', file);
      await uploadFormDataWithProgress(
        `/api/content/lms/materials/${replaceTarget.id}/replace`,
        fd,
        setUploadPct,
        'PUT'
      );
      showToast('Course material updated to a new version.');
      setReplaceTarget(null);
      setFile(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Replace failed.', 'error');
    } finally {
      setBusy(false);
      setUploadPct(null);
    }
  };

  const handleArchiveMaterial = async () => {
    if (!archiveTarget) return;
    const target = archiveTarget;
    setBusy(true);
    try {
      await apiRequest(`/api/content/lms/materials/${target.id}/archive`, { method: 'POST' });
      setArchiveTarget(null);
      showToast(`Archived "${target.title}".`, 'neutral');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Archive failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreMaterial = async (m: CourseMaterialRow) => {
    setBusy(true);
    try {
      await apiRequest(`/api/content/lms/materials/${m.id}/restore`, { method: 'POST' });
      showToast(`Restored "${m.title}".`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openSignedMaterial = async (m: CourseMaterialRow) => {
    try {
      const { signedUrl } = await apiRequest<{ signedUrl: string }>(
        `/api/content/lms/materials/${m.id}/signed-url`
      );
      const a = document.createElement('a');
      a.href = signedUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open file.', 'error');
    }
  };

  const openSignedUrl = async (endpoint: string) => {
    try {
      const { signedUrl } = await apiRequest<{ signedUrl: string }>(endpoint);
      const a = document.createElement('a');
      a.href = signedUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open file.', 'error');
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('subjectId', asgForm.subjectId);
      fd.append('title', asgForm.title);
      fd.append('description', asgForm.description);
      fd.append('dueDate', asgForm.dueDate);
      fd.append('maxMarks', asgForm.maxMarks);
      if (file) fd.append('instructionFile', file);
      await uploadFormDataWithProgress('/api/content/lms/assignments', fd);
      showToast('Assignment published to enrolled students.');
      setAsgModalOpen(false);
      setFile(null);
      setAsgForm({ subjectId: '', title: '', description: '', dueDate: '', maxMarks: '10' });
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create assignment.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitTarget || !file) return;
    setBusy(true);
    setUploadPct(0);
    try {
      const fd = new FormData();
      fd.append('file', file);
      await uploadFormDataWithProgress(
        `/api/content/lms/assignments/${submitTarget.id}/submit`,
        fd,
        setUploadPct
      );
      showToast('Assignment submission uploaded successfully.');
      setSubmitTarget(null);
      setFile(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Submission upload failed.', 'error');
    } finally {
      setBusy(false);
      setUploadPct(null);
    }
  };

  const handleGradeSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradeTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/content/lms/submissions/${gradeTarget.id}/grade`, {
        method: 'PATCH',
        body: {
          marksAwarded: Number(gradeForm.marksAwarded),
          feedback: gradeForm.feedback,
        },
      });
      showToast('Submission graded.');
      setGradeTarget(null);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Grading failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/content/lms/announcements', {
        method: 'POST',
        body: {
          subjectId: annForm.subjectId || undefined,
          title: annForm.title,
          body: annForm.body,
          priority: annForm.priority,
        },
      });
      showToast('Announcement published.');
      setAnnModalOpen(false);
      setAnnForm({ subjectId: '', title: '', body: '', priority: 'Normal' });
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Publish failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openAssignmentEditor = (assignment: AssignmentRow) => {
    setAssignmentEditForm({
      title: assignment.title,
      description: assignment.description,
      dueDate: toLocalDateTimeInput(assignment.due_date),
      maxMarks: String(assignment.max_marks),
    });
    setEditAssignmentTarget(assignment);
  };

  const handleSaveAssignmentEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAssignmentTarget) return;
    const dueDate = new Date(assignmentEditForm.dueDate);
    if (Number.isNaN(dueDate.getTime())) {
      showToast('Choose a valid assignment due date.', 'warning');
      return;
    }

    setBusy(true);
    try {
      await apiRequest(`/api/content/lms/assignments/${editAssignmentTarget.id}`, {
        method: 'PATCH',
        body: {
          ...assignmentEditForm,
          dueDate: dueDate.toISOString(),
          maxMarks: Number(assignmentEditForm.maxMarks),
        },
      });
      setEditAssignmentTarget(null);
      showToast(`Updated "${assignmentEditForm.title}".`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Assignment update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveAssignment = async () => {
    if (!assignmentArchiveTarget) return;
    const target = assignmentArchiveTarget;
    setBusy(true);
    try {
      await apiRequest(`/api/content/lms/assignments/${target.id}/archive`, { method: 'POST' });
      setAssignmentArchiveTarget(null);
      showToast(`Archived "${target.title}".`, 'neutral');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Assignment archive failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreAssignment = async (assignment: AssignmentRow) => {
    setBusy(true);
    try {
      await apiRequest(`/api/content/lms/assignments/${assignment.id}/restore`, { method: 'POST' });
      showToast(`Restored "${assignment.title}".`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Assignment restore failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openAnnouncementEditor = (announcement: AnnouncementRow) => {
    setAnnouncementEditForm({
      title: announcement.title,
      body: announcement.body,
      priority: announcement.priority,
    });
    setEditAnnouncementTarget(announcement);
  };

  const handleSaveAnnouncementEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAnnouncementTarget) return;
    setBusy(true);
    try {
      await apiRequest(`/api/content/lms/announcements/${editAnnouncementTarget.id}`, {
        method: 'PATCH',
        body: announcementEditForm,
      });
      setEditAnnouncementTarget(null);
      showToast(`Updated "${announcementEditForm.title}".`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Announcement update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveAnnouncement = async () => {
    if (!announcementArchiveTarget) return;
    const target = announcementArchiveTarget;
    setBusy(true);
    try {
      await apiRequest(`/api/content/lms/announcements/${target.id}/archive`, { method: 'POST' });
      setAnnouncementArchiveTarget(null);
      showToast(`Archived "${target.title}".`, 'neutral');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Announcement archive failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreAnnouncement = async (announcement: AnnouncementRow) => {
    setBusy(true);
    try {
      await apiRequest(`/api/content/lms/announcements/${announcement.id}/restore`, { method: 'POST' });
      showToast(`Restored "${announcement.title}".`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Announcement restore failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="MIT Manipal · Subject-Wise & Module-Wise LMS"
        title="Learning Management System"
        subtitle="Access module-organized PDF notes, slides, assignments, submissions, and course announcements across current and past semesters."
        actions={
          <>
            <Button variant="secondary" onClick={() => void loadAll()} disabled={loading}>
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            {canManage && (
              <>
                <Button variant="secondary" onClick={() => setAnnModalOpen(true)}>
                  <Bell className="w-4 h-4" />
                  <span>Announcement</span>
                </Button>
                <Button variant="secondary" onClick={() => setAsgModalOpen(true)}>
                  <ClipboardCheck className="w-4 h-4" />
                  <span>New Assignment</span>
                </Button>
                <Button onClick={() => { setFile(null); setUploadMatOpen(true); }}>
                  <Plus className="w-4 h-4" />
                  <span>Upload Material</span>
                </Button>
              </>
            )}
          </>
        }
      />

      {/* Tabs & Subject Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'materials', label: `Course Materials (${materials.length})`, icon: BookOpen },
              { id: 'assignments', label: `Assignments (${assignments.length})`, icon: ClipboardCheck },
              { id: 'announcements', label: `Announcements (${announcements.length})`, icon: Bell },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                  tab === t.id
                    ? 'bg-[#B95A16] text-[#FFFCF7]'
                    : 'bg-[#FFFCF7] text-[#303030] border border-[#DDD1BE] hover:bg-[#F5EDE1]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by semester"
            value={selectedSemesterId}
            onChange={(e) => setSelectedSemesterId(e.target.value)}
            className="min-h-[40px] rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] px-3 text-xs font-medium text-[#303030]"
          >
            <option value="">All Semesters (Incl. Past)</option>
            {structure.semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by subject"
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            className="min-h-[40px] rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] px-3 text-xs font-medium text-[#303030]"
          >
            <option value="">All Subjects</option>
            {structure.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
          {canManage && (
            <label className="min-h-[40px] flex items-center gap-2 text-xs font-medium text-[#303030]">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
                className="accent-[#B95A16]"
              />
              Include archived
            </label>
          )}
        </div>
      </div>

      {/* TAB 1: MATERIALS */}
      {tab === 'materials' && (
        <div className="space-y-4">
          <SemanticSearchPanel
            defaultCategory="lms_material"
            hideCategoryFilter
            compact
            title="Semantic Course Material Search"
            placeholder="Search inside uploaded PDFs & notes by meaning (e.g. 'deadlock recovery strategies')..."
          />

          {materialsBySubject.length === 0 ? (
          <Card className="p-6">
            <EmptyState
              title="No LMS course materials uploaded yet"
              description={canManage ? 'Upload PDF lecture notes, lab manuals, or syllabus documents per subject and module.' : 'Course materials for your enrolled subjects will appear here.'}
            />
          </Card>
        ) : (
          <div className="space-y-6">
            {materialsBySubject.map((sub) => (
              <Card key={sub.subjectLabel} className="p-6 space-y-5">
                <SectionHeader title={sub.subjectLabel} subtitle="Organized sequentially by syllabus module." />
                {Array.from(sub.modules.entries()).map(([modTitle, modItems]) => (
                  <div key={modTitle} className="space-y-2.5">
                    <h3 className="text-xs font-bold text-[#A85314] border-b border-[#EFE6D8] pb-1.5">
                      {modTitle}
                    </h3>
                    <div className="divide-y divide-[#EFE6D8]">
                      {modItems.map((mat) => {
                        const st = mat.documents?.processing_status;
                        return (
                          <div key={mat.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold text-[#303030]">{mat.title}</span>
                                <span className="text-[11px] font-semibold text-[#6B6358]">
                                  v{mat.version} · {mat.material_type}
                                </span>
                                {mat.archived_at && (
                                  <StatusText tone="neutral" label="Archived" />
                                )}
                              </div>
                              <p className="text-xs text-[#6B6358] mt-0.5 truncate">
                                {mat.file_name} ({(mat.file_size_bytes / 1024).toFixed(0)} KB)
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <Button
                                variant="secondary"
                                className="min-h-[38px] text-xs"
                                onClick={() => void openSignedMaterial(mat)}
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>View / Download</span>
                              </Button>
                              {canManage && (
                                <div className="flex items-center gap-2">
                                  {!mat.archived_at && (
                                    <Button
                                      variant="ghost"
                                      className="min-h-[38px] px-2.5"
                                      title="Replace file with a new version"
                                      onClick={() => {
                                        setFile(null);
                                        setReplaceTarget(mat);
                                      }}
                                    >
                                      <Replace className="w-4 h-4 text-[#C96B25]" />
                                    </Button>
                                  )}
                                  <Button
                                    variant="ghost"
                                    className="min-h-[38px] px-2.5"
                                    title={mat.archived_at ? 'Restore material' : 'Archive material'}
                                    onClick={() =>
                                      mat.archived_at
                                        ? void handleRestoreMaterial(mat)
                                        : setArchiveTarget(mat)
                                    }
                                    disabled={busy}
                                  >
                                    {mat.archived_at ? (
                                      <RotateCcw className="w-4 h-4 text-[#2B6B41]" />
                                    ) : (
                                      <Archive className="w-4 h-4 text-[#A85314]" />
                                    )}
                                  </Button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </Card>
            ))}
          </div>
        )}
        </div>
      )}

      {/* TAB 2: ASSIGNMENTS */}
      {tab === 'assignments' && (
        <div className="space-y-4">
          {assignments.length === 0 ? (
            <Card className="p-6">
              <EmptyState title="No assignments published" description="Course assignments and submissions will appear here." />
            </Card>
          ) : (
            assignments
              .filter((a) => !selectedSubjectId || a.subject_id === selectedSubjectId)
              .map((asg) => {
                const asgSubs = submissions.filter((s) => s.assignment_id === asg.id);
                const mySub = user?.role === 'student' ? asgSubs[0] : null;
                return (
                  <Card key={asg.id} className="p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold text-[#A85314]">
                          {asg.subjects?.code} · Max {asg.max_marks} Marks · Due {new Date(asg.due_date).toLocaleDateString()}
                        </span>
                        <div className="mt-1 flex items-center gap-2 flex-wrap">
                          <h3 className="text-base font-bold text-[#303030]">{asg.title}</h3>
                          {asg.archived_at && <StatusText tone="neutral" label="Archived" />}
                        </div>
                        <p className="text-xs text-[#6B6358] mt-1">{asg.description}</p>
                        {asg.instruction_file_name && (
                          <button
                            type="button"
                            onClick={() => void openSignedUrl(`/api/content/lms/assignments/${asg.id}/instruction-url`)}
                            className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Instruction Sheet: {asg.instruction_file_name}</span>
                          </button>
                        )}
                      </div>
                      {user?.role === 'student' && (
                        <Button
                          variant={mySub ? 'secondary' : 'primary'}
                          onClick={() => {
                            setFile(null);
                            setSubmitTarget(asg);
                          }}
                        >
                          <FileUp className="w-4 h-4" />
                          <span>{mySub ? 'Resubmit Work' : 'Upload Submission'}</span>
                        </Button>
                      )}
                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            className="min-h-[38px] px-2.5"
                            title="Edit assignment"
                            onClick={() => openAssignmentEditor(asg)}
                            disabled={busy}
                          >
                            <Pencil className="w-4 h-4 text-[#C96B25]" />
                          </Button>
                          <Button
                            variant="ghost"
                            className="min-h-[38px] px-2.5"
                            title={asg.archived_at ? 'Restore assignment' : 'Archive assignment'}
                            onClick={() =>
                              asg.archived_at
                                ? void handleRestoreAssignment(asg)
                                : setAssignmentArchiveTarget(asg)
                            }
                            disabled={busy}
                          >
                            {asg.archived_at ? (
                              <RotateCcw className="w-4 h-4 text-[#2B6B41]" />
                            ) : (
                              <Archive className="w-4 h-4 text-[#A85314]" />
                            )}
                          </Button>
                        </div>
                      )}
                    </div>

                    {user?.role === 'student' && mySub && (
                      <div className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3 flex-wrap">
                          <span>
                            Submitted: <strong>{mySub.file_name}</strong> ({mySub.status})
                          </span>
                          <button
                            type="button"
                            onClick={() => void openSignedUrl(`/api/content/lms/submissions/${mySub.id}/signed-url`)}
                            className="inline-flex items-center gap-1 font-semibold text-[#B95A16] hover:underline cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download My File</span>
                          </button>
                        </div>
                        {mySub.marks_awarded !== null && mySub.marks_awarded !== undefined && (
                          <StatusText
                            tone="success"
                            label={`Graded: ${mySub.marks_awarded}/${asg.max_marks}${mySub.feedback ? ` — ${mySub.feedback}` : ''}`}
                          />
                        )}
                      </div>
                    )}

                    {canManage && asgSubs.length > 0 && (
                      <div className="border-t border-[#EFE6D8] pt-3 space-y-2">
                        <p className="text-xs font-bold text-[#303030]">
                          Student Submissions ({asgSubs.length})
                        </p>
                        {asgSubs.map((sub) => (
                          <div
                            key={sub.id}
                            className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                          >
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-[#303030]">
                                {sub.students?.registration_number} — {sub.students?.full_name}
                              </span>
                              <button
                                type="button"
                                onClick={() => void openSignedUrl(`/api/content/lms/submissions/${sub.id}/signed-url`)}
                                className="inline-flex items-center gap-1 font-semibold text-[#B95A16] hover:underline cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>{sub.file_name}</span>
                              </button>
                            </div>
                            <div className="flex items-center gap-3">
                              {sub.status === 'Graded' && (
                                <StatusText tone="success" label={`${sub.marks_awarded}/${asg.max_marks}`} />
                              )}
                              <Button
                                variant="secondary"
                                className="min-h-[34px] px-3 text-xs"
                                onClick={() => {
                                  setGradeForm({
                                    marksAwarded: String(sub.marks_awarded ?? ''),
                                    feedback: sub.feedback ?? '',
                                  });
                                  setGradeTarget(sub);
                                }}
                              >
                                Grade
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                );
              })
          )}
        </div>
      )}

      {/* TAB 3: ANNOUNCEMENTS */}
      {tab === 'announcements' && (
        <Card className="p-6">
          <SectionHeader title="Course & Departmental Announcements" />
          {announcements.length === 0 ? (
            <EmptyState title="No announcements yet" description="Course updates and important academic notices will appear here." />
          ) : (
            <div className="space-y-3">
              {announcements.map((a) => (
                <div key={a.id} className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        <span className="font-bold text-[#A85314]">
                          {a.subjects ? `${a.subjects.code} — ${a.subjects.name}` : 'Institution-Wide'} · {a.priority}
                        </span>
                        {a.archived_at && <StatusText tone="neutral" label="Archived" />}
                      </div>
                      <span className="text-xs text-[#6B6358]">{new Date(a.created_at).toLocaleString()}</span>
                    </div>
                    {canManageAnnouncement(a) && (
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          variant="ghost"
                          className="min-h-[34px] px-2"
                          title="Edit announcement"
                          onClick={() => openAnnouncementEditor(a)}
                          disabled={busy}
                        >
                          <Pencil className="w-4 h-4 text-[#C96B25]" />
                        </Button>
                        <Button
                          variant="ghost"
                          className="min-h-[34px] px-2"
                          title={a.archived_at ? 'Restore announcement' : 'Archive announcement'}
                          onClick={() =>
                            a.archived_at
                              ? void handleRestoreAnnouncement(a)
                              : setAnnouncementArchiveTarget(a)
                          }
                          disabled={busy}
                        >
                          {a.archived_at ? (
                            <RotateCcw className="w-4 h-4 text-[#2B6B41]" />
                          ) : (
                            <Archive className="w-4 h-4 text-[#A85314]" />
                          )}
                        </Button>
                      </div>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-[#303030] mt-1">{a.title}</h3>
                  <p className="text-xs text-[#6B6358] mt-1 leading-relaxed">{a.body}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Upload LMS Material Modal */}
      <Modal open={uploadMatOpen} onClose={() => setUploadMatOpen(false)} title="Upload LMS Course Material">
        <form onSubmit={handleUploadMaterial} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField id="mat-sub" label="Subject" value={matForm.subjectId} onChange={(e) => setMatForm({ ...matForm, subjectId: e.target.value })} required>
              <option value="">Select Subject</option>
              {structure.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </SelectField>
            <SelectField id="mat-type" label="Material Type" value={matForm.materialType} onChange={(e) => setMatForm({ ...matForm, materialType: e.target.value })}>
              <option value="Lecture PDF">Lecture PDF</option>
              <option value="Slides">Slides</option>
              <option value="Lab Manual">Lab Manual</option>
              <option value="Reference Notes">Reference Notes</option>
              <option value="Syllabus">Syllabus</option>
            </SelectField>
            <InputField id="mat-mnum" label="Module Number" type="number" min={1} max={12} value={matForm.moduleNumber} onChange={(e) => setMatForm({ ...matForm, moduleNumber: e.target.value })} required />
            <InputField id="mat-mtitle" label="Module Title" value={matForm.moduleTitle} onChange={(e) => setMatForm({ ...matForm, moduleTitle: e.target.value })} required />
          </div>
          <InputField id="mat-title" label="Document Title" placeholder="e.g. Unit 2: Process Synchronization & Semaphores" value={matForm.title} onChange={(e) => setMatForm({ ...matForm, title: e.target.value })} required />
          <FileUploadZone
            id="mat-file"
            label="PDF / Text / Markdown Document"
            accept=".pdf,.txt,.md,.doc,.docx"
            maxSizeMb={40}
            helperText="PDF, DOCX, TXT, or Markdown up to 40 MB"
            file={file}
            onFileSelect={setFile}
            uploadProgress={uploadPct}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setUploadMatOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Uploading...' : 'Upload Material'}</Button>
          </div>
        </form>
      </Modal>

      {/* Replace Material Modal */}
      <Modal
        open={Boolean(replaceTarget)}
        onClose={() => setReplaceTarget(null)}
        title={`Replace "${replaceTarget?.title ?? ''}"`}
        subtitle="Upload an updated file to publish a new version for students."
      >
        <form onSubmit={handleReplaceMaterial} className="space-y-4">
          <FileUploadZone
            id="mat-replace-file"
            label="Updated Document File"
            accept=".pdf,.txt,.md,.doc,.docx"
            maxSizeMb={40}
            helperText="Replaces the current file and increments the version number"
            file={file}
            onFileSelect={setFile}
            uploadProgress={uploadPct}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setReplaceTarget(null)}>Cancel</Button>
            <Button type="submit" disabled={busy || !file}>{busy ? 'Updating...' : 'Update Material'}</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(archiveTarget)}
        onClose={() => {
          if (!busy) setArchiveTarget(null);
        }}
        title="Archive course material?"
        subtitle="This removes the material from normal student listings and semantic search. It can be restored later."
        maxWidth="max-w-lg"
      >
        {archiveTarget && (
          <div className="space-y-4">
            <p className="text-sm text-[#303030]">
              <span className="font-semibold">{archiveTarget.title}</span>
              {archiveTarget.subjects && ` · ${archiveTarget.subjects.code} — ${archiveTarget.subjects.name}`}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setArchiveTarget(null)} disabled={busy}>
                Cancel
              </Button>
              <Button onClick={() => void handleArchiveMaterial()} disabled={busy}>
                <Archive className="w-4 h-4" />
                <span>{busy ? 'Archiving...' : 'Archive material'}</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(assignmentArchiveTarget)}
        onClose={() => {
          if (!busy) setAssignmentArchiveTarget(null);
        }}
        title="Archive assignment?"
        subtitle="Students will no longer see it or submit new work. Existing submissions and grades are preserved."
        maxWidth="max-w-lg"
      >
        {assignmentArchiveTarget && (
          <div className="space-y-4">
            <p className="text-sm text-[#303030]">
              <span className="font-semibold">{assignmentArchiveTarget.title}</span>
              {assignmentArchiveTarget.subjects && ` · ${assignmentArchiveTarget.subjects.code}`}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAssignmentArchiveTarget(null)} disabled={busy}>
                Cancel
              </Button>
              <Button onClick={() => void handleArchiveAssignment()} disabled={busy}>
                <Archive className="w-4 h-4" />
                <span>{busy ? 'Archiving...' : 'Archive assignment'}</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(announcementArchiveTarget)}
        onClose={() => {
          if (!busy) setAnnouncementArchiveTarget(null);
        }}
        title="Archive announcement?"
        subtitle="The announcement will be hidden from regular student and staff feeds. It can be restored later."
        maxWidth="max-w-lg"
      >
        {announcementArchiveTarget && (
          <div className="space-y-4">
            <p className="text-sm text-[#303030]">
              <span className="font-semibold">{announcementArchiveTarget.title}</span>
              {` · ${announcementArchiveTarget.subjects?.code ?? 'Institution-wide'}`}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAnnouncementArchiveTarget(null)} disabled={busy}>
                Cancel
              </Button>
              <Button onClick={() => void handleArchiveAnnouncement()} disabled={busy}>
                <Archive className="w-4 h-4" />
                <span>{busy ? 'Archiving...' : 'Archive announcement'}</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(editAssignmentTarget)}
        onClose={() => {
          if (!busy) setEditAssignmentTarget(null);
        }}
        title={`Edit "${editAssignmentTarget?.title ?? 'assignment'}"`}
      >
        <form onSubmit={handleSaveAssignmentEdit} className="space-y-4">
          <InputField
            id="asg-edit-title"
            label="Assignment Title"
            value={assignmentEditForm.title}
            onChange={(e) => setAssignmentEditForm({ ...assignmentEditForm, title: e.target.value })}
            required
          />
          <div>
            <label htmlFor="asg-edit-description" className="text-xs font-semibold text-[#303030] block mb-1.5">
              Instructions
            </label>
            <textarea
              id="asg-edit-description"
              rows={4}
              value={assignmentEditForm.description}
              onChange={(e) => setAssignmentEditForm({ ...assignmentEditForm, description: e.target.value })}
              required
              className="w-full rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] p-3 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <InputField
              id="asg-edit-due"
              label="Due Date"
              type="datetime-local"
              value={assignmentEditForm.dueDate}
              onChange={(e) => setAssignmentEditForm({ ...assignmentEditForm, dueDate: e.target.value })}
              required
            />
            <InputField
              id="asg-edit-max"
              label="Max Marks"
              type="number"
              min={0.01}
              max={100}
              step="0.01"
              value={assignmentEditForm.maxMarks}
              onChange={(e) => setAssignmentEditForm({ ...assignmentEditForm, maxMarks: e.target.value })}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditAssignmentTarget(null)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving...' : 'Save Assignment'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editAnnouncementTarget)}
        onClose={() => {
          if (!busy) setEditAnnouncementTarget(null);
        }}
        title={`Edit "${editAnnouncementTarget?.title ?? 'announcement'}"`}
      >
        <form onSubmit={handleSaveAnnouncementEdit} className="space-y-4">
          <InputField
            id="ann-edit-title"
            label="Headline"
            value={announcementEditForm.title}
            onChange={(e) => setAnnouncementEditForm({ ...announcementEditForm, title: e.target.value })}
            required
          />
          <SelectField
            id="ann-edit-priority"
            label="Priority"
            value={announcementEditForm.priority}
            onChange={(e) => setAnnouncementEditForm({ ...announcementEditForm, priority: e.target.value })}
          >
            <option value="Normal">Normal</option>
            <option value="Important">Important</option>
            <option value="Urgent">Urgent</option>
          </SelectField>
          <div>
            <label htmlFor="ann-edit-body" className="text-xs font-semibold text-[#303030] block mb-1.5">
              Message
            </label>
            <textarea
              id="ann-edit-body"
              rows={5}
              value={announcementEditForm.body}
              onChange={(e) => setAnnouncementEditForm({ ...announcementEditForm, body: e.target.value })}
              required
              className="w-full rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditAnnouncementTarget(null)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving...' : 'Save Announcement'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Create Assignment Modal */}
      <Modal open={asgModalOpen} onClose={() => setAsgModalOpen(false)} title="Publish New Assignment">
        <form onSubmit={handleCreateAssignment} className="space-y-4">
          <SelectField id="asg-sub" label="Subject" value={asgForm.subjectId} onChange={(e) => setAsgForm({ ...asgForm, subjectId: e.target.value })} required>
            <option value="">Select Subject</option>
            {structure.subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
            ))}
          </SelectField>
          <InputField id="asg-title" label="Assignment Title" value={asgForm.title} onChange={(e) => setAsgForm({ ...asgForm, title: e.target.value })} required />
          <div className="grid grid-cols-2 gap-3">
            <InputField id="asg-due" label="Due Date" type="datetime-local" value={asgForm.dueDate} onChange={(e) => setAsgForm({ ...asgForm, dueDate: e.target.value })} required />
            <InputField id="asg-max" label="Max Marks" type="number" min={1} max={100} value={asgForm.maxMarks} onChange={(e) => setAsgForm({ ...asgForm, maxMarks: e.target.value })} required />
          </div>
          <div>
            <label htmlFor="asg-desc" className="text-xs font-semibold text-[#303030] block mb-1.5">Instructions</label>
            <textarea id="asg-desc" rows={3} value={asgForm.description} onChange={(e) => setAsgForm({ ...asgForm, description: e.target.value })} className="w-full rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] p-3 text-sm" />
          </div>
          <FileUploadZone
            id="asg-inst-file"
            label="Optional Instruction Sheet PDF"
            accept=".pdf,.doc,.docx,.txt"
            maxSizeMb={20}
            helperText="Attached to the assignment for students to download"
            file={file}
            onFileSelect={setFile}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAsgModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Publishing...' : 'Publish Assignment'}</Button>
          </div>
        </form>
      </Modal>

      {/* Student Submission Upload Modal */}
      <Modal open={Boolean(submitTarget)} onClose={() => setSubmitTarget(null)} title={`Submit: ${submitTarget?.title ?? ''}`}>
        <form onSubmit={handleStudentSubmit} className="space-y-4">
          <FileUploadZone
            id="student-sub-file"
            label="Assignment Submission File"
            accept=".pdf,.doc,.docx,.zip,.txt"
            maxSizeMb={25}
            helperText="PDF, DOCX, ZIP, or TXT"
            file={file}
            onFileSelect={setFile}
            uploadProgress={uploadPct}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSubmitTarget(null)}>Cancel</Button>
            <Button type="submit" disabled={busy || !file}>{busy ? 'Uploading...' : 'Submit Assignment'}</Button>
          </div>
        </form>
      </Modal>

      {/* Grade Submission Modal */}
      <Modal open={Boolean(gradeTarget)} onClose={() => setGradeTarget(null)} title={`Grade Submission (${gradeTarget?.students?.full_name ?? ''})`}>
        <form onSubmit={handleGradeSubmission} className="space-y-4">
          <InputField id="grd-marks" label="Marks Awarded" type="number" step="0.5" min={0} value={gradeForm.marksAwarded} onChange={(e) => setGradeForm({ ...gradeForm, marksAwarded: e.target.value })} required />
          <InputField id="grd-fb" label="Feedback" value={gradeForm.feedback} onChange={(e) => setGradeForm({ ...gradeForm, feedback: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setGradeTarget(null)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save Grade'}</Button>
          </div>
        </form>
      </Modal>

      {/* Announcement Modal */}
      <Modal open={annModalOpen} onClose={() => setAnnModalOpen(false)} title="Publish Announcement">
        <form onSubmit={handlePublishAnnouncement} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField id="ann-sub" label="Target Subject" value={annForm.subjectId} onChange={(e) => setAnnForm({ ...annForm, subjectId: e.target.value })} required={user?.role === 'teacher'}>
              <option value="">{user?.role === 'admin' ? 'Institution-Wide' : 'Select Assigned Subject'}</option>
              {structure.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </SelectField>
            <SelectField id="ann-pri" label="Priority" value={annForm.priority} onChange={(e) => setAnnForm({ ...annForm, priority: e.target.value })}>
              <option value="Normal">Normal</option>
              <option value="Important">Important</option>
              <option value="Urgent">Urgent</option>
            </SelectField>
          </div>
          <InputField id="ann-title" label="Headline" value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} required />
          <div>
            <label htmlFor="ann-body" className="text-xs font-semibold text-[#303030] block mb-1.5">Message</label>
            <textarea id="ann-body" rows={4} value={annForm.body} onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })} required className="w-full rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] p-3 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAnnModalOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? 'Publishing...' : 'Publish'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
