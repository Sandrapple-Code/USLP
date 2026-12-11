import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpenCheck,
  Eye,
  EyeOff,
  FileText,
  History,
  Printer,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/apiClient';
import type {
  ExamPaperRecord,
  ExamPaperType,
} from '../types/platform';
import {
  Button,
  Card,
  EmptyState,
  InputField,
  PageHeader,
  SectionHeader,
  SelectField,
} from '../components/ui/Primitives';

function MaheCrestEmblem() {
  return (
    <svg
      viewBox="0 0 64 64"
      className="w-11 h-11 mx-auto mb-1.5"
      aria-hidden="true"
    >
      <circle cx="32" cy="30" r="21" fill="none" stroke="#8B4513" strokeWidth="1.8" strokeDasharray="3 2" />
      <circle cx="32" cy="30" r="15" fill="#B95A16" />
      <text
        x="32"
        y="35"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="14"
        fontWeight="700"
        fontFamily="Georgia, Times New Roman, serif"
      >
        MIT
      </text>
      <path
        d="M14 48 C22 56, 42 56, 50 48"
        fill="none"
        stroke="#8B4513"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ExamPaperGeneratorPage() {
  const { structure, showToast } = useAuth();
  const [papers, setPapers] = useState<ExamPaperRecord[]>([]);
  const [activePaper, setActivePaper] = useState<ExamPaperRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [includeAnswerKeyInPrint, setIncludeAnswerKeyInPrint] = useState(false);

  // Generator form state
  const [subjectId, setSubjectId] = useState('');
  const [examType, setExamType] = useState<ExamPaperType>('Mid-Sem');
  const [semesterLabel, setSemesterLabel] = useState('');
  const [departmentLabel, setDepartmentLabel] = useState('');
  const [examDateLabel, setExamDateLabel] = useState('');
  const [examSessionLabel, setExamSessionLabel] = useState('09:30 AM - 12:30 PM');
  const [topicsInput, setTopicsInput] = useState('');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [sourceTypes, setSourceTypes] = useState<
    Array<'lms_material' | 'lecture_transcript' | 'pyq_paper'>
  >(['lms_material', 'lecture_transcript', 'pyq_paper']);

  const loadPapers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ papers: ExamPaperRecord[]; storageAvailable?: boolean }>(
        '/api/ai/exam-papers'
      );
      setPapers(res.papers ?? []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load exam paper history.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadPapers();
  }, [loadPapers]);

  const toggleSourceType = (st: 'lms_material' | 'lecture_transcript' | 'pyq_paper') => {
    setSourceTypes((prev) =>
      prev.includes(st) ? (prev.length > 1 ? prev.filter((x) => x !== st) : prev) : [...prev, st]
    );
  };

  const handleSubjectChange = (newSubjectId: string) => {
    setSubjectId(newSubjectId);
    const chosen = structure.subjects.find((s) => s.id === newSubjectId);
    if (chosen) {
      if (!departmentLabel && chosen.department) {
        setDepartmentLabel(chosen.department);
      }
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectId) {
      showToast('Select a subject first.', 'warning');
      return;
    }
    setGenerating(true);
    try {
      const topics = topicsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await apiRequest<{ paper: ExamPaperRecord }>('/api/ai/exam-papers/generate', {
        method: 'POST',
        body: {
          subjectId,
          examType,
          semesterLabel: semesterLabel.trim() || undefined,
          departmentLabel: departmentLabel.trim() || undefined,
          examDateLabel: examDateLabel.trim() || undefined,
          examSessionLabel: examType === 'End-Sem' ? examSessionLabel.trim() || undefined : undefined,
          topics,
          difficulty,
          sourceTypes,
        },
      });

      setActivePaper(res.paper);
      setShowAnswerKey(false);
      setPapers((prev) => [res.paper, ...prev.filter((p) => p.id !== res.paper.id)]);
      if (res.paper.persisted === false) {
        showToast(
          'Question paper generated! Run migration 007_exam_papers.sql in Supabase to persist paper history.',
          'warning'
        );
      } else {
        showToast(
          `${res.paper.exam_type} question paper (${res.paper.total_marks} marks) generated from indexed materials.`
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Exam paper generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handlePrintPaper = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader
          kicker="MIT Manipal · Examination Blueprints"
          title="Mid-Sem & End-Sem Question Paper Generator"
          subtitle="Generate official MAHE-formatted Mid-Term (30 Marks / 90 mins) and End-Semester (50 Marks / 180 mins) examination papers strictly grounded in uploaded course notes, lecture transcripts, and PYQs."
          actions={
            activePaper ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => setShowAnswerKey((v) => !v)}
                >
                  {showAnswerKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  <span>{showAnswerKey ? 'Hide Answer Key' : 'Show Answer Key'}</span>
                </Button>
                <Button onClick={handlePrintPaper}>
                  <Printer className="w-4 h-4" />
                  <span>Print / Save PDF</span>
                </Button>
              </div>
            ) : undefined
          }
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left column: Blueprint configuration & saved papers (hidden on print) */}
        <div className="xl:col-span-4 space-y-6 print:hidden">
          <Card className="p-6">
            <SectionHeader
              title="Configure Exam Paper"
              subtitle="Follows official MAHE Mid-Term and End-Semester layouts."
            />
            <form onSubmit={handleGenerate} className="space-y-4">
              {/* Exam Type Selector */}
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[#303030] block">Examination Format</span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      {
                        id: 'Mid-Sem' as const,
                        label: 'Mid-Sem',
                        meta: '30 Marks · 90 mins',
                      },
                      {
                        id: 'End-Sem' as const,
                        label: 'End-Sem',
                        meta: '50 Marks · 180 mins',
                      },
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setExamType(opt.id)}
                      className={`text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                        examType === opt.id
                          ? 'bg-[#F8DFCA] border-[#E78733] text-[#A85314]'
                          : 'bg-[#FDF9F2] border-[#DDD1BE] text-[#6B6358] hover:border-[#C96B25]'
                      }`}
                    >
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className="text-[11px] opacity-85 mt-0.5">{opt.meta}</div>
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[#6B6358] leading-snug pt-0.5">
                  {examType === 'Mid-Sem'
                    ? 'Section A: 10 MCQs × 0.5M (20 mins) · Section B: 6 Descriptive Qs (5, 5, 5, 4, 4, 2M)'
                    : 'Section A: 5 Main Questions (1A/1B/1C … 5A/5B/5C) · 3 + 3 + 4 = 10M each'}
                </p>
              </div>

              <SelectField
                id="ep-subject"
                label="Subject"
                value={subjectId}
                onChange={(e) => handleSubjectChange(e.target.value)}
                required
              >
                <option value="">Select Subject</option>
                {structure.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </SelectField>

              <InputField
                id="ep-topics"
                label="Syllabus Modules / Focus Topics (Optional)"
                placeholder="e.g. Module 1, Module 2, Constructors, Inheritance"
                value={topicsInput}
                onChange={(e) => setTopicsInput(e.target.value)}
              />

              <div className="grid grid-cols-2 gap-3">
                <InputField
                  id="ep-sem"
                  label="Semester Label"
                  placeholder={examType === 'Mid-Sem' ? 'e.g. II semester' : 'e.g. THIRD SEMESTER'}
                  value={semesterLabel}
                  onChange={(e) => setSemesterLabel(e.target.value)}
                />
                <SelectField
                  id="ep-diff"
                  label="Difficulty"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard')}
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </SelectField>
              </div>

              {examType === 'End-Sem' && (
                <InputField
                  id="ep-dept"
                  label="Department / Branch"
                  placeholder="e.g. COMPUTER SCIENCE & ENGINEERING"
                  value={departmentLabel}
                  onChange={(e) => setDepartmentLabel(e.target.value)}
                />
              )}

              <div className="grid grid-cols-2 gap-3">
                <InputField
                  id="ep-date"
                  label="Exam Date (Optional)"
                  placeholder={examType === 'Mid-Sem' ? '04-03-2026' : '02-Dec-2026'}
                  value={examDateLabel}
                  onChange={(e) => setExamDateLabel(e.target.value)}
                />
                {examType === 'End-Sem' && (
                  <InputField
                    id="ep-session"
                    label="Exam Timing"
                    placeholder="09:30 AM - 12:30 PM"
                    value={examSessionLabel}
                    onChange={(e) => setExamSessionLabel(e.target.value)}
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[#303030] block">RAG Study Sources</span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'lms_material', label: 'LMS Notes' },
                      { id: 'lecture_transcript', label: 'Lectures' },
                      { id: 'pyq_paper', label: 'PYQs' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleSourceType(st.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                        sourceTypes.includes(st.id)
                          ? 'bg-[#F8DFCA] border-[#E78733] text-[#A85314]'
                          : 'bg-[#FDF9F2] border-[#DDD1BE] text-[#6B6358]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <Button type="submit" disabled={generating} className="w-full">
                <Sparkles className="w-4 h-4" />
                <span>
                  {generating
                    ? `Generating ${examType} Paper...`
                    : `Generate ${examType} Question Paper`}
                </span>
              </Button>
            </form>
          </Card>

          <Card className="p-6">
            <SectionHeader
              title="Generated Papers"
              subtitle="Previously generated Mid-Sem & End-Sem papers."
              right={<History className="w-4 h-4 text-[#C96B25]" />}
            />
            {loading ? (
              <p className="text-xs text-[#6B6358]">Loading paper history...</p>
            ) : papers.length === 0 ? (
              <p className="text-xs text-[#6B6358]">No exam papers generated yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {papers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setActivePaper(p);
                      setShowAnswerKey(false);
                    }}
                    className={`w-full text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                      activePaper?.id === p.id
                        ? 'bg-[#F8DFCA]/60 border-[#E78733]'
                        : 'bg-[#FDF9F2] border-[#E8DFCF] hover:border-[#D5C6AE]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#A85314]">
                        {p.subject_code} · {p.exam_type}
                      </span>
                      <span className="font-semibold text-[#303030] tabular-nums">
                        {p.total_marks}M · {p.duration_mins}m
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#303030] truncate mt-0.5">
                      {p.subject_name}
                    </p>
                    <p className="text-[11px] text-[#6B6358]">
                      {p.difficulty} · {new Date(p.created_at).toLocaleDateString()}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right column: Official MAHE Printable Question Paper Preview */}
        <div className="xl:col-span-8 print:col-span-12">
          {!activePaper ? (
            <Card className="p-8 print:hidden">
              <EmptyState
                title="Generate an Official MAHE Question Paper"
                description="Choose Mid-Sem (30 Marks / 90 mins) or End-Sem (50 Marks / 180 mins) on the left to build a print-ready question paper grounded in your indexed subject materials."
              />
            </Card>
          ) : (
            <div className="space-y-5">
              {/* Print options toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FFFCF7] border border-[#E8DFCF] px-4 py-3 print:hidden">
                <div className="flex items-center gap-2 text-xs text-[#6B6358]">
                  <FileText className="w-4 h-4 text-[#C96B25]" />
                  <span>
                    Grounded in <strong className="text-[#303030]">{activePaper.source_citations.length}</strong>{' '}
                    indexed source{activePaper.source_citations.length === 1 ? '' : 's'}
                  </span>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#303030] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeAnswerKeyInPrint}
                    onChange={(e) => setIncludeAnswerKeyInPrint(e.target.checked)}
                    className="accent-[#B95A16]"
                  />
                  Include Model Answer Key when printing
                </label>
              </div>

              {/* Official MAHE Paper Sheet */}
              <div
                className="mahe-exam-sheet bg-white text-black border border-[#D8CEBE] rounded-2xl shadow-sm p-6 sm:p-10 print:border-0 print:rounded-none print:shadow-none print:p-0"
                style={{ fontFamily: "'Times New Roman', Georgia, Cambria, serif" }}
              >
                {/* Top Date & Time line for End-Sem */}
                {activePaper.exam_type === 'End-Sem' && (
                  <div className="text-[13px] mb-2 text-left">
                    Exam Date &amp; Time: {activePaper.exam_date_label}
                    {activePaper.exam_session_label ? ` (${activePaper.exam_session_label})` : ''}
                  </div>
                )}

                {/* Centered MAHE Header */}
                <div className="text-center space-y-1 mb-4">
                  <MaheCrestEmblem />
                  <h2
                    className="text-lg sm:text-xl font-bold tracking-wide uppercase text-black"
                    style={{ fontFamily: "'Times New Roman', Georgia, serif" }}
                  >
                    {activePaper.blueprint.institutionName}
                  </h2>

                  {activePaper.exam_type === 'Mid-Sem' ? (
                    <>
                      <p className="text-sm font-bold text-black">
                        {activePaper.blueprint.examTitleLine}
                      </p>
                      <p className="text-sm font-bold text-black">
                        ({activePaper.exam_date_label})
                      </p>
                      <p className="text-sm font-bold uppercase text-black pt-0.5">
                        {activePaper.subject_name} [{activePaper.subject_code}]
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-[13px] font-bold uppercase text-black leading-snug">
                        {activePaper.blueprint.examTitleLine}
                      </p>
                      <p className="text-[13px] font-bold uppercase text-black">
                        SUBJECT: {activePaper.subject_code} - {activePaper.subject_name}
                      </p>
                      <p className="text-[13px] font-bold uppercase text-black">
                        {activePaper.subject_name} [{activePaper.subject_code}]
                      </p>
                    </>
                  )}
                </div>

                {/* Marks & Duration row */}
                <div className="flex items-center justify-between text-sm font-bold text-black pb-2 mb-3 border-b border-black/20">
                  <span>Marks: {activePaper.total_marks}</span>
                  <span>Duration: {activePaper.duration_mins} mins.</span>
                </div>

                {/* Sections */}
                <div className="space-y-6">
                  {activePaper.sections.map((section) => (
                    <section key={section.sectionCode} className="space-y-3">
                      <div className="text-center font-bold text-sm text-black">
                        {section.sectionCode}
                      </div>

                      <div className="space-y-0.5 text-[13px] text-black">
                        <div className="flex items-baseline justify-between gap-4">
                          <span className="font-bold">
                            {section.instructions[0] ?? 'Answer all the questions.'}
                          </span>
                          {section.sectionDurationMins ? (
                            <span className="text-[13px] shrink-0">
                              Section Duration: {section.sectionDurationMins} mins
                            </span>
                          ) : null}
                        </div>
                        {section.instructions.slice(1).map((line, idx) => (
                          <p key={idx} className="text-[13px]">
                            {line}
                          </p>
                        ))}
                      </div>

                      {/* Questions Table-Like Layout (Label | Question Body | Right-Aligned Marks) */}
                      <div className="space-y-4 pt-1">
                        {section.questions.map((q) => (
                          <div
                            key={q.label}
                            className="grid grid-cols-[44px_1fr_48px] gap-2 items-start text-[13.5px] leading-relaxed text-black break-inside-avoid"
                          >
                            <div className="font-normal">{q.label}</div>

                            <div className="space-y-2 min-w-0">
                              <div className="whitespace-pre-wrap">{q.prompt}</div>

                              {q.questionType === 'MCQ' && Array.isArray(q.options) && q.options.length > 0 && (
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[12.5px]">
                                  {q.options.map((opt, optIdx) => (
                                    <div
                                      key={optIdx}
                                      className="px-2 py-1 border border-black/15 rounded text-center"
                                    >
                                      <span className="font-semibold mr-1">
                                        {String.fromCharCode(65 + optIdx)}.
                                      </span>
                                      <span>{opt}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="text-right tabular-nums">({q.marks})</div>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>

                <div className="text-left text-[13px] text-black pt-8">
                  -----End-----
                </div>
              </div>

              {/* Model Answer Key & RAG Citations */}
              {(showAnswerKey || includeAnswerKeyInPrint) && (
                <Card
                  className={`p-6 space-y-4 ${
                    showAnswerKey ? '' : 'hidden'
                  } ${includeAnswerKeyInPrint ? 'print:block print:border-0 print:shadow-none print:break-before-page' : 'print:hidden'}`}
                >
                  <div className="flex items-center justify-between gap-3 border-b border-[#E8DFCF] pb-3">
                    <div className="flex items-center gap-2">
                      <BookOpenCheck className="w-5 h-5 text-[#2B6B41]" />
                      <div>
                        <h3 className="text-sm font-bold text-[#303030]">
                          Model Answer Key &amp; Source Citations
                        </h3>
                        <p className="text-xs text-[#6B6358]">
                          {activePaper.subject_code} · {activePaper.exam_type} ({activePaper.total_marks} Marks)
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {activePaper.sections.flatMap((sec) =>
                      sec.questions.map((q) => (
                        <div
                          key={`ans-${sec.sectionCode}-${q.label}`}
                          className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-3.5 text-xs space-y-1 break-inside-avoid"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#A85314]">
                              Section {sec.sectionCode} · {q.label} ({q.marks}M) · {q.topic}
                            </span>
                            <span className="text-[11px] font-semibold text-[#6B6358]">
                              Source: {q.sourceCitation}
                            </span>
                          </div>
                          <p className="text-[#303030] whitespace-pre-wrap leading-relaxed">
                            {q.answerKey}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </Card>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
