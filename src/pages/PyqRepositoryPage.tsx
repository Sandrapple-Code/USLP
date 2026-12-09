import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Archive, Download, FileText, Plus, RefreshCw, RotateCcw, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, uploadFormDataWithProgress } from '../services/apiClient';
import {
  Button,
  Card,
  EmptyState,
  InputField,
  Modal,
  PageHeader,
  SelectField,
} from '../components/ui/Primitives';
import { FileUploadZone } from '../components/ui/FileUploadZone';
import { SemanticSearchPanel } from '../components/search/SemanticSearchPanel';

interface PyqRow {
  id: string;
  subject_id: string;
  semester_id?: string | null;
  academic_year_id?: string | null;
  exam_year: number;
  exam_type: 'Mid-Sem' | 'End-Sem' | 'Make-Up' | 'Quiz';
  title: string;
  file_name: string;
  downloads: number;
  archived_at?: string | null;
  subjects?: { id: string; code: string; name: string; department: string; semester_number: number } | null;
  semesters?: { id: string; name: string } | null;
  academic_years?: { id: string; name: string } | null;
  documents?: { id: string; processing_status: string; chunk_count: number } | null;
}

export function PyqRepositoryPage() {
  const { user, structure, showToast } = useAuth();
  const canManage = user?.role === 'admin' || user?.role === 'teacher';

  const [pyqs, setPyqs] = useState<PyqRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [examTypeFilter, setExamTypeFilter] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<PyqRow | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    academicYearId: '',
    semesterId: '',
    subjectId: '',
    examYear: String(new Date().getFullYear()),
    examType: 'End-Sem',
    title: '',
  });

  const loadPyqs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ pyqs: PyqRow[] }>(
        `/api/content/pyqs${includeArchived && canManage ? '?includeArchived=true' : ''}`
      );
      setPyqs(res.pyqs);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load PYQ papers.', 'error');
    } finally {
      setLoading(false);
    }
  }, [canManage, includeArchived, showToast]);

  useEffect(() => {
    void loadPyqs();
  }, [loadPyqs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pyqs.filter((p) => {
      if (subjectFilter && p.subject_id !== subjectFilter) return false;
      if (semesterFilter && p.semester_id !== semesterFilter) return false;
      if (examTypeFilter && p.exam_type !== examTypeFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.exam_year} ${p.exam_type} ${p.subjects?.code ?? ''} ${p.subjects?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [examTypeFilter, pyqs, search, semesterFilter, subjectFilter]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      showToast('Please attach a PDF question paper.', 'warning');
      return;
    }
    setBusy(true);
    setUploadPct(0);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('subjectId', form.subjectId);
      if (form.academicYearId) fd.append('academicYearId', form.academicYearId);
      if (form.semesterId) fd.append('semesterId', form.semesterId);
      fd.append('examYear', form.examYear);
      fd.append('examType', form.examType);
      fd.append('title', form.title);

      await uploadFormDataWithProgress('/api/content/pyqs', fd, setUploadPct);
      showToast('Question paper uploaded successfully.');
      setUploadOpen(false);
      setFile(null);
      setForm({ ...form, title: '' });
      await loadPyqs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PYQ upload failed.', 'error');
    } finally {
      setBusy(false);
      setUploadPct(null);
    }
  };

  const handleDownload = async (p: PyqRow) => {
    try {
      const { signedUrl } = await apiRequest<{ signedUrl: string }>(`/api/content/pyqs/${p.id}/download`);
      const a = document.createElement('a');
      a.href = signedUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      await loadPyqs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Download failed.', 'error');
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    const target = archiveTarget;
    try {
      await apiRequest(`/api/content/pyqs/${target.id}/archive`, { method: 'POST' });
      setArchiveTarget(null);
      showToast(`Archived "${target.title}".`, 'neutral');
      await loadPyqs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Archive failed.', 'error');
    }
  };

  const handleRestore = async (p: PyqRow) => {
    try {
      await apiRequest(`/api/content/pyqs/${p.id}/restore`, { method: 'POST' });
      showToast(`Restored "${p.title}".`);
      await loadPyqs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="MIT Manipal · Examination Archive"
        title="Previous Year Question Papers (PYQ)"
        subtitle="Filter archived Mid-Sem, End-Sem, and Make-Up question papers by subject, semester, and examination type."
        actions={
          <>
            <Button variant="secondary" onClick={() => void loadPyqs()} disabled={loading}>
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            {canManage && (
              <Button onClick={() => { setFile(null); setUploadOpen(true); }}>
                <Plus className="w-4 h-4" />
                <span>Upload PYQ Paper</span>
              </Button>
            )}
          </>
        }
      />

      {/* Filter Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="pyq-q" className="text-xs font-semibold text-[#303030] block mb-1.5">Search PYQs</label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#6B6358] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="pyq-q"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Course code, title, or year..."
                className="min-h-[44px] w-full rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] pl-9 pr-3 text-sm"
              />
            </div>
          </div>
          <SelectField id="pyq-sub" label="Subject" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
            <option value="">All Subjects</option>
            {structure.subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
            ))}
          </SelectField>
          <SelectField id="pyq-sem" label="Semester" value={semesterFilter} onChange={(e) => setSemesterFilter(e.target.value)}>
            <option value="">All Semesters</option>
            {structure.semesters.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </SelectField>
          <SelectField id="pyq-et" label="Exam Type" value={examTypeFilter} onChange={(e) => setExamTypeFilter(e.target.value)}>
            <option value="">All Exam Types</option>
            <option value="End-Sem">End-Sem</option>
            <option value="Mid-Sem">Mid-Sem</option>
            <option value="Make-Up">Make-Up</option>
            <option value="Quiz">Quiz</option>
          </SelectField>
        </div>
        {canManage && (
          <label className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-[#303030]">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="accent-[#B95A16]"
            />
            Include archived papers
          </label>
        )}
      </Card>

      {/* Semantic PYQ Question Search */}
      <SemanticSearchPanel
        defaultCategory="pyq_paper"
        hideCategoryFilter
        compact
        title="Semantic PYQ Question Search"
        placeholder="Search past exam papers by topic or concept (e.g. 'CPU scheduling turnaround time')..."
      />

      {/* PYQ Cards */}
      {filtered.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            title="No PYQ papers found"
            description={canManage ? 'Upload archived examination PDFs to make them downloadable and AI-searchable.' : 'No question papers match the selected filters.'}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((p) => (
              <Card interactive key={p.id} className="p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#A85314]">
                      {p.subjects?.code} · {p.exam_year} {p.exam_type}
                    </span>
                    <span className="text-[11px] text-[#6B6358] tabular-nums">{p.downloads} downloads</span>
                  </div>
                  <h3 className="text-sm font-bold text-[#303030] mt-1.5">{p.title}</h3>
                  {p.archived_at && <p className="text-[11px] font-semibold text-[#6B6358]">Archived</p>}
                  <p className="text-xs text-[#6B6358] mt-0.5">{p.subjects?.name}</p>
                  <p className="text-[11px] text-[#6B6358] mt-1 truncate">{p.file_name}</p>
                </div>

                <div className="pt-3 border-t border-[#EFE6D8]">
                  <div className="flex items-center gap-2">
                    <Button variant="secondary" className="min-h-[38px] text-xs flex-1" onClick={() => void handleDownload(p)}>
                      <Download className="w-3.5 h-3.5" />
                      <span>View / Download PDF</span>
                    </Button>
                    {canManage && (
                      <Button
                        variant="ghost"
                        className="min-h-[38px] px-2.5"
                        onClick={() => p.archived_at ? void handleRestore(p) : setArchiveTarget(p)}
                        title={p.archived_at ? 'Restore paper' : 'Archive paper'}
                      >
                        {p.archived_at ? (
                          <RotateCcw className="w-4 h-4 text-[#2B6B41]" />
                        ) : (
                          <Archive className="w-4 h-4 text-[#A85314]" />
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
          ))}
        </div>
      )}

      {/* Upload PYQ Modal */}
      <Modal
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title="Archive question paper?"
        subtitle="Students will no longer see this paper or retrieve it in semantic search. It can be restored later."
        maxWidth="max-w-lg"
      >
        {archiveTarget && (
          <div className="space-y-4">
            <p className="text-sm text-[#303030]">
              <span className="font-semibold">{archiveTarget.title}</span>
              {` · ${archiveTarget.subjects?.code ?? 'Unknown subject'} · ${archiveTarget.exam_year} ${archiveTarget.exam_type}`}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setArchiveTarget(null)}>
                Cancel
              </Button>
              <Button onClick={() => void handleArchive()}>
                <Archive className="w-4 h-4" />
                <span>Archive paper</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload Previous Year Question Paper">
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField id="up-psub" label="Subject" value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })} required>
              <option value="">Select Subject</option>
              {structure.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </SelectField>
            <SelectField id="up-psem" label="Semester" value={form.semesterId} onChange={(e) => setForm({ ...form, semesterId: e.target.value })}>
              <option value="">Optional</option>
              {structure.semesters.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </SelectField>
            <InputField id="up-pyear" label="Exam Year" type="number" min={2005} max={2035} value={form.examYear} onChange={(e) => setForm({ ...form, examYear: e.target.value })} required />
            <SelectField id="up-ptype" label="Exam Type" value={form.examType} onChange={(e) => setForm({ ...form, examType: e.target.value })}>
              <option value="End-Sem">End-Sem</option>
              <option value="Mid-Sem">Mid-Sem</option>
              <option value="Make-Up">Make-Up</option>
              <option value="Quiz">Quiz</option>
            </SelectField>
          </div>
          <InputField id="up-ptitle" label="Paper Title" placeholder="e.g. CSE 3101 End-Sem Nov 2024 (Set A)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <FileUploadZone
            id="pyq-pdf-file"
            label="Question Paper PDF"
            accept=".pdf,.txt,.md"
            maxSizeMb={30}
            helperText="PDF, TXT, or Markdown up to 30 MB"
            file={file}
            onFileSelect={setFile}
            uploadProgress={uploadPct}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>
              <FileText className="w-4 h-4" />
              <span>{busy ? 'Uploading...' : 'Upload Question Paper'}</span>
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
