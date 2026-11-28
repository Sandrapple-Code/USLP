import React, { useMemo, useState } from 'react';
import { Download, Eye, FileText, Plus, RotateCcw, Upload } from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import type { PyqPaper } from '../types/academic';
import {
  Button,
  Card,
  EmptyState,
  InputField,
  Modal,
  OFFICIAL_MAHE_FULL_LOGO,
  PageHeader,
  SelectField,
  StatusText,
} from '../components/ui/Primitives';

export function PyqPage() {
  const { role, pyqs, incrementPyqDownload, uploadPyq, showToast } = useAcademic();

  const [branch, setBranch] = useState('All');
  const [semester, setSemester] = useState('All');
  const [subject, setSubject] = useState('All');
  const [year, setYear] = useState('All');

  const [previewPaper, setPreviewPaper] = useState<PyqPaper | null>(null);

  // Teacher Upload PYQ Modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [upBranch, setUpBranch] = useState('CSE');
  const [upSem, setUpSem] = useState('5');
  const [upCode, setUpCode] = useState('CSE 3153');
  const [upSubject, setUpSubject] = useState('Operating Systems');
  const [upYear, setUpYear] = useState('2025');
  const [upExamType, setUpExamType] = useState<'Mid-Sem' | 'End-Sem' | 'Make-Up'>('Mid-Sem');
  const [upSampleQ, setUpSampleQ] = useState('');

  const accessiblePapers = useMemo(
    () => pyqs.filter((p) => (role === 'student' ? p.status === 'Approved' : true)),
    [pyqs, role]
  );

  const branches = useMemo(
    () => Array.from(new Set(accessiblePapers.map((p) => p.branch))).sort(),
    [accessiblePapers]
  );
  const semesters = useMemo(
    () => Array.from(new Set(accessiblePapers.map((p) => p.semester))).sort((a, b) => a - b),
    [accessiblePapers]
  );
  const subjects = useMemo(
    () =>
      Array.from(
        new Set(accessiblePapers.map((p) => `${p.courseCode} · ${p.subjectName}`))
      ).sort(),
    [accessiblePapers]
  );
  const years = useMemo(
    () => Array.from(new Set(accessiblePapers.map((p) => p.year))).sort((a, b) => b - a),
    [accessiblePapers]
  );

  const filteredPapers = useMemo(() => {
    return accessiblePapers.filter((p) => {
      if (branch !== 'All' && p.branch !== branch) return false;
      if (semester !== 'All' && String(p.semester) !== semester) return false;
      if (subject !== 'All' && `${p.courseCode} · ${p.subjectName}` !== subject) return false;
      if (year !== 'All' && String(p.year) !== year) return false;
      return true;
    });
  }, [accessiblePapers, branch, semester, subject, year]);

  const handleDownload = (paper: PyqPaper) => {
    const contentLines = [
      'MANIPAL INSTITUTE OF TECHNOLOGY (MIT), MANIPAL',
      'A Constituent Unit of Manipal Academy of Higher Education (MAHE)',
      '====================================================================',
      `${paper.courseCode} — ${paper.subjectName}`,
      `${paper.examType} Examination (${paper.year}) · B.Tech ${paper.branch} · Semester ${paper.semester}`,
      `Duration: ${paper.duration} | Max Marks: ${paper.maxMarks}`,
      '====================================================================',
      '',
      ...paper.sections.flatMap((sec) => [
        sec.heading,
        `Instructions: ${sec.instructions}`,
        '',
        ...sec.questions,
        '',
      ]),
    ];

    const blob = new Blob([contentLines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${paper.courseCode.replace(/\s+/g, '_')}_${paper.year}_${paper.examType}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    incrementPyqDownload(paper.id);
    showToast(`Downloaded ${paper.courseCode} (${paper.year} ${paper.examType}).`);
  };

  const resetFilters = () => {
    setBranch('All');
    setSemester('All');
    setSubject('All');
    setYear('All');
  };

  const handleUploadPyq = (e: React.FormEvent) => {
    e.preventDefault();
    if (!upCode.trim() || !upSubject.trim()) return;
    uploadPyq({
      title: `${upSubject.trim()} — ${upExamType} Examination`,
      branch: upBranch,
      semester: Number(upSem) || 5,
      courseCode: upCode.trim().toUpperCase(),
      subjectName: upSubject.trim(),
      year: Number(upYear) || 2025,
      examType: upExamType,
      maxMarks: upExamType === 'Mid-Sem' ? 30 : 50,
      duration: upExamType === 'Mid-Sem' ? '90 Minutes' : '3 Hours',
      uploadedBy: 'Dr. Meenakshi Rao',
      sections: [
        {
          heading: `Section A — Core Theory & Numericals (${upExamType === 'Mid-Sem' ? 30 : 50} Marks)`,
          instructions: 'Answer all questions clearly with neat diagrams.',
          questions: [
            upSampleQ.trim() ||
              `1. Analyze key principles and problem derivations from ${upCode.trim().toUpperCase()} syllabus Units 1–3. [10 Marks]`,
          ],
        },
      ],
    });
    setUpSampleQ('');
    setUploadOpen(false);
  };

  const hasActiveFilters =
    branch !== 'All' || semester !== 'All' || subject !== 'All' || year !== 'All';

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="MIT Central Examination Archive · MAHE"
        title="PYQ Repository"
        subtitle="Filter, inspect, and download verified MIT Manipal Mid-Semester, End-Semester, and Make-Up question papers"
        actions={
          role === 'teacher' ? (
            <Button onClick={() => setUploadOpen(true)}>
              <Upload className="w-4 h-4" />
              <span>Upload Question Paper</span>
            </Button>
          ) : undefined
        }
      />

      {/* Four-Axis Filter Bar */}
      <Card className="p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <SelectField
            id="pyq-branch"
            label="Branch"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
          >
            <option value="All">All Branches</option>
            {branches.map((b) => (
              <option key={b} value={b}>
                B.Tech {b}
              </option>
            ))}
          </SelectField>

          <SelectField
            id="pyq-semester"
            label="Semester"
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
          >
            <option value="All">All Semesters</option>
            {semesters.map((s) => (
              <option key={s} value={String(s)}>
                Semester {s}
              </option>
            ))}
          </SelectField>

          <SelectField
            id="pyq-subject"
            label="Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          >
            <option value="All">All Subjects</option>
            {subjects.map((subj) => (
              <option key={subj} value={subj}>
                {subj}
              </option>
            ))}
          </SelectField>

          <SelectField
            id="pyq-year"
            label="Exam Year"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          >
            <option value="All">All Years</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </SelectField>
        </div>

        <div className="mt-4 pt-3 border-t border-[#E8DFCF] flex items-center justify-between text-xs text-[#6B6358]">
          <span className="tabular-nums">
            Showing <strong className="text-[#2B2B2B]">{filteredPapers.length}</strong> archived
            question paper{filteredPapers.length === 1 ? '' : 's'}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 font-semibold text-[#A85314] hover:text-[#C96B25] min-h-[36px] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      </Card>

      {/* PYQ Cards Grid */}
      {filteredPapers.length === 0 ? (
        <Card>
          <EmptyState
            title="No question papers match these filters"
            description="Try widening the branch, semester, subject, or year selection."
            action={
              <Button variant="secondary" onClick={resetFilters}>
                Clear All Filters
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredPapers.map((paper) => (
            <Card key={paper.id} interactive className="overflow-hidden flex flex-col justify-between">
              <div className="p-6 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-[#F7F1E7] border border-[#E8DFCF] text-[#C96B25] flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" />
                    </span>
                    <div>
                      <div className="text-xs font-bold text-[#A85314] tabular-nums">
                        {paper.courseCode} · {paper.year}
                      </div>
                      <div className="text-[11px] text-[#6B6358]">
                        {paper.examType} Examination
                      </div>
                    </div>
                  </div>
                  {paper.status === 'Pending' && <StatusText tone="warning" label="Pending" />}
                </div>

                <div>
                  <h2 className="text-[15px] font-bold text-[#2B2B2B] leading-snug">
                    {paper.subjectName}
                  </h2>
                  <div className="mt-2 text-xs text-[#6B6358] tabular-nums">
                    B.Tech {paper.branch} · Semester {paper.semester} · {paper.maxMarks} Marks ·{' '}
                    {paper.duration}
                  </div>
                </div>

                <div className="pt-2 text-xs text-[#6B6358] flex items-center justify-between border-t border-[#E8DFCF]/80">
                  <span>{paper.uploadedBy}</span>
                  <span className="tabular-nums">{paper.downloads} downloads</span>
                </div>
              </div>

              <div className="px-6 py-3.5 bg-[#FDF9F2] border-t border-[#E8DFCF] flex items-center gap-3">
                <Button
                  variant="secondary"
                  className="flex-1 min-h-[40px] text-xs"
                  onClick={() => setPreviewPaper(paper)}
                >
                  <Eye className="w-4 h-4" />
                  <span>Preview</span>
                </Button>
                <Button className="flex-1 min-h-[40px] text-xs" onClick={() => handleDownload(paper)}>
                  <Download className="w-4 h-4" />
                  <span>Download</span>
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Official MIT Manipal Question Paper Preview Modal */}
      <Modal
        open={Boolean(previewPaper)}
        onClose={() => setPreviewPaper(null)}
        title={previewPaper ? `${previewPaper.courseCode} · ${previewPaper.subjectName}` : ''}
        subtitle={
          previewPaper
            ? `${previewPaper.examType} (${previewPaper.year}) · B.Tech ${previewPaper.branch} Sem ${previewPaper.semester}`
            : undefined
        }
        maxWidth="max-w-3xl"
      >
        {previewPaper && (
          <div className="space-y-6">
            <div className="rounded-xl bg-[#FDF9F2] border border-[#DDD1BE] p-6 text-center space-y-2">
              <img
                src={OFFICIAL_MAHE_FULL_LOGO}
                alt="Manipal Academy of Higher Education"
                referrerPolicy="no-referrer"
                className="h-14 w-auto mx-auto object-contain mix-blend-multiply"
              />
              <div className="pt-1 text-xs font-bold tracking-wide text-[#2B2B2B]">
                MANIPAL INSTITUTE OF TECHNOLOGY, MANIPAL
              </div>
              <div className="text-sm font-bold text-[#2B2B2B] pt-1">
                {previewPaper.courseCode} — {previewPaper.subjectName}
              </div>
              <div className="text-xs text-[#6B6358] tabular-nums">
                {previewPaper.examType} Examination · {previewPaper.year} · Duration:{' '}
                {previewPaper.duration} · Max Marks: {previewPaper.maxMarks}
              </div>
            </div>

            <div className="space-y-5">
              {previewPaper.sections.map((sec, i) => (
                <div key={i} className="space-y-2.5">
                  <div className="border-b border-[#E8DFCF] pb-1.5">
                    <h3 className="text-sm font-bold text-[#2B2B2B]">{sec.heading}</h3>
                    <p className="text-xs text-[#6B6358] mt-0.5">{sec.instructions}</p>
                  </div>
                  <ol className="space-y-3 text-sm text-[#2B2B2B] leading-relaxed">
                    {sec.questions.map((q, qi) => (
                      <li key={qi} className="pl-1">
                        {q}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-[#E8DFCF] flex items-center justify-between gap-3">
              <span className="text-xs text-[#6B6358] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#C96B25]" />
                <span>Verified MIT Manipal examination archive format</span>
              </span>
              <Button onClick={() => handleDownload(previewPaper)}>
                <Download className="w-4 h-4" />
                <span>Download Paper</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Teacher Upload PYQ Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Previous Year Question Paper"
        subtitle="Submitted papers are routed to the Academic Dean Office moderation queue"
      >
        <form onSubmit={handleUploadPyq} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <SelectField
              id="up-pyq-branch"
              label="Branch"
              value={upBranch}
              onChange={(e) => setUpBranch(e.target.value)}
            >
              <option value="CSE">CSE</option>
              <option value="ECE">ECE</option>
              <option value="ICT">ICT</option>
              <option value="DSE">DSE</option>
              <option value="MEE">MEE</option>
            </SelectField>
            <InputField
              id="up-pyq-sem"
              label="Semester"
              type="number"
              min={1}
              max={8}
              value={upSem}
              onChange={(e) => setUpSem(e.target.value)}
            />
            <InputField
              id="up-pyq-year"
              label="Year"
              type="number"
              min={2018}
              max={2026}
              value={upYear}
              onChange={(e) => setUpYear(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField
              id="up-pyq-code"
              label="Course Code"
              value={upCode}
              onChange={(e) => setUpCode(e.target.value)}
              required
            />
            <SelectField
              id="up-pyq-type"
              label="Exam Type"
              value={upExamType}
              onChange={(e) => setUpExamType(e.target.value as 'Mid-Sem' | 'End-Sem' | 'Make-Up')}
            >
              <option value="Mid-Sem">Mid-Sem (30 Marks)</option>
              <option value="End-Sem">End-Sem (50 Marks)</option>
              <option value="Make-Up">Make-Up (50 Marks)</option>
            </SelectField>
          </div>
          <InputField
            id="up-pyq-subject"
            label="Subject Name"
            value={upSubject}
            onChange={(e) => setUpSubject(e.target.value)}
            required
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="up-pyq-q" className="text-xs font-semibold text-[#2B2B2B]">
              Sample / Lead Question for Preview
            </label>
            <textarea
              id="up-pyq-q"
              rows={3}
              value={upSampleQ}
              onChange={(e) => setUpSampleQ(e.target.value)}
              placeholder="Paste the opening question or syllabus notes for quick paper preview..."
              className="rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] p-3 text-sm text-[#2B2B2B] focus:border-[#E78733]"
            />
          </div>
          <div className="pt-2 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <Plus className="w-4 h-4" />
              <span>Upload Paper</span>
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
