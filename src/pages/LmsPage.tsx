import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  FolderOpen,
  Layers,
  Plus,
  Search,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { LMS_SUBJECT_COURSES } from '../data/lmsCoursesData';
import type {
  AssignmentItem,
  LmsCourseModule,
  LmsPdfLecture,
  LmsSubjectCourse,
  StudentSubmission,
} from '../types/academic';
import { downloadLmsPdfLecture } from '../utils/academicDownloads';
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

export function LmsPage() {
  const { role } = useAcademic();
  if (role === 'student') return <StudentLmsView />;
  if (role === 'teacher') return <TeacherLmsView />;
  return <AdminModerationView />;
}

const SEMESTER_FILTER_OPTIONS = [
  { value: '5', label: 'Sem 5 (Current)' },
  { value: '4', label: 'Sem 4' },
  { value: '3', label: 'Sem 3' },
  { value: '2', label: 'Sem 2' },
  { value: '1', label: 'Sem 1' },
  { value: 'all', label: 'All Semesters' },
] as const;

interface ActivePdfPreview {
  course: LmsSubjectCourse;
  module: LmsCourseModule;
  pdf: LmsPdfLecture;
}

function StudentLmsView() {
  const {
    assignments,
    lectures,
    submitAssignment,
    navigate,
    openImpartusForSubject,
    showToast,
  } = useAcademic();

  const [sectionTab, setSectionTab] = useState<'subjects' | 'assignments'>('subjects');
  const [semesterFilter, setSemesterFilter] = useState<string>('5');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCourseCode, setSelectedCourseCode] = useState<string>(
    LMS_SUBJECT_COURSES[0]?.courseCode ?? 'CSE 3153'
  );
  const [courseSubTab, setCourseSubTab] = useState<'modules' | 'assignments'>('modules');
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({});
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'Submitted' | 'Graded'>('All');

  const [activeAssignment, setActiveAssignment] = useState<AssignmentItem | null>(null);
  const [uploadFileName, setUploadFileName] = useState('');

  // Interactive PDF Viewer state
  const [activePdf, setActivePdf] = useState<ActivePdfPreview | null>(null);
  const [pdfViewMode, setPdfViewMode] = useState<'slides' | 'outline'>('slides');
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);

  // Filter subjects by semester + search query (matching subject, module, or PDF lecture)
  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return LMS_SUBJECT_COURSES.filter((course) => {
      if (semesterFilter !== 'all' && String(course.semester) !== semesterFilter) {
        return false;
      }
      if (!q) return true;
      const courseHay = `${course.courseCode} ${course.courseName} ${course.faculty} ${course.term}`.toLowerCase();
      if (courseHay.includes(q)) return true;
      return course.modules.some((m) => {
        const modHay = `module ${m.moduleNumber} ${m.title} ${m.description}`.toLowerCase();
        if (modHay.includes(q)) return true;
        return m.pdfs.some((p) =>
          `${p.lectureNo} ${p.title} ${p.fileName} ${p.summary} ${p.keyPoints.join(' ')}`
            .toLowerCase()
            .includes(q)
        );
      });
    });
  }, [semesterFilter, searchQuery]);

  // Keep selectedCourseCode valid when semester or search changes
  useEffect(() => {
    if (filteredCourses.length === 0) return;
    const stillVisible = filteredCourses.some((c) => c.courseCode === selectedCourseCode);
    if (!stillVisible) {
      setSelectedCourseCode(filteredCourses[0].courseCode);
      setCourseSubTab('modules');
    }
  }, [filteredCourses, selectedCourseCode]);

  const activeCourse = useMemo(
    () => filteredCourses.find((c) => c.courseCode === selectedCourseCode) ?? filteredCourses[0] ?? null,
    [filteredCourses, selectedCourseCode]
  );

  // Filter modules/PDFs inside the active subject when searching
  const visibleModulesForActiveCourse = useMemo(() => {
    if (!activeCourse) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeCourse.modules;
    const courseMatchesDirectly = `${activeCourse.courseCode} ${activeCourse.courseName} ${activeCourse.faculty}`
      .toLowerCase()
      .includes(q);
    if (courseMatchesDirectly) return activeCourse.modules;

    return activeCourse.modules
      .map((m) => {
        const modMatches = `module ${m.moduleNumber} ${m.title} ${m.description}`
          .toLowerCase()
          .includes(q);
        if (modMatches) return m;
        const matchingPdfs = m.pdfs.filter((p) =>
          `${p.lectureNo} ${p.title} ${p.fileName} ${p.summary} ${p.keyPoints.join(' ')}`
            .toLowerCase()
            .includes(q)
        );
        if (matchingPdfs.length > 0) {
          return { ...m, pdfs: matchingPdfs };
        }
        return null;
      })
      .filter((m): m is LmsCourseModule => m !== null);
  }, [activeCourse, searchQuery]);

  // Ensure first module of the selected subject is expanded by default
  const isModuleExpanded = (mod: LmsCourseModule, idx: number) => {
    if (searchQuery.trim().length > 0) return true;
    if (expandedModules[mod.id] !== undefined) return expandedModules[mod.id];
    return idx === 0;
  };

  const toggleModule = (modId: string, currentlyOpen: boolean) => {
    setExpandedModules((prev) => ({ ...prev, [modId]: !currentlyOpen }));
  };

  const setAllModulesForActiveCourse = (open: boolean) => {
    if (!activeCourse) return;
    const next: Record<string, boolean> = {};
    activeCourse.modules.forEach((m) => {
      next[m.id] = open;
    });
    setExpandedModules((prev) => ({ ...prev, ...next }));
  };

  const allModulesExpanded = useMemo(() => {
    if (visibleModulesForActiveCourse.length === 0) return false;
    return visibleModulesForActiveCourse.every((m, idx) =>
      expandedModules[m.id] !== undefined ? expandedModules[m.id] : idx === 0
    );
  }, [visibleModulesForActiveCourse, expandedModules]);

  const subjectAssignments = useMemo(() => {
    if (!activeCourse) return [];
    return assignments.filter((a) => a.courseCode === activeCourse.courseCode);
  }, [assignments, activeCourse]);

  const subjectImpartusCount = useMemo(() => {
    if (!activeCourse) return 0;
    return lectures.filter(
      (l) => l.status === 'Approved' && l.courseCode === activeCourse.courseCode
    ).length;
  }, [lectures, activeCourse]);

  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      const sem = a.semester ?? 5;
      if (semesterFilter !== 'all' && String(sem) !== semesterFilter) return false;
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      return true;
    });
  }, [assignments, semesterFilter, statusFilter]);

  const totalStatsForFilter = useMemo(() => {
    let modules = 0;
    let pdfs = 0;
    filteredCourses.forEach((c) => {
      modules += c.modules.length;
      c.modules.forEach((m) => {
        pdfs += m.pdfs.length;
      });
    });
    return { subjects: filteredCourses.length, modules, pdfs };
  }, [filteredCourses]);

  const handleOpenPdf = (course: LmsSubjectCourse, module: LmsCourseModule, pdf: LmsPdfLecture) => {
    setActivePdf({ course, module, pdf });
    setPdfViewMode('slides');
    setActiveSlideIdx(0);
  };

  const handleDownloadPdf = (
    course: LmsSubjectCourse,
    module: LmsCourseModule,
    pdf: LmsPdfLecture
  ) => {
    downloadLmsPdfLecture(course, module, pdf);
    showToast(`Downloaded ${pdf.fileName} (${course.courseCode} · Module ${module.moduleNumber}).`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssignment) return;
    const finalName =
      uploadFileName.trim() ||
      `230905142_${activeAssignment.courseCode.replace(/\s+/g, '_')}_Submission.pdf`;
    submitAssignment(activeAssignment.id, finalName);
    setUploadFileName('');
    setActiveAssignment(null);
  };

  const activeCoursePdfCount = useMemo(() => {
    if (!activeCourse) return 0;
    return activeCourse.modules.reduce((acc, m) => acc + m.pdfs.length, 0);
  }, [activeCourse]);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Learning Management System · Subject-Wise Modules & PDF Lectures"
        title="LMS Course Workspace"
        subtitle="Select any MIT Manipal subject across Semesters 1–5 to browse its syllabus modules, view PDF lecture decks, and manage coursework"
        actions={
          <Button variant="secondary" onClick={() => navigate('ai-assistant')}>
            <Bot className="w-4 h-4 text-[#C96B25]" />
            <span>Open AI Study Assistant</span>
          </Button>
        }
      />

      {/* Primary Section Switcher + Semester Filter */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="LMS workspace sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFE6D8] border border-[#E8DFCF] w-fit"
        >
          <button
            role="tab"
            type="button"
            aria-selected={sectionTab === 'subjects'}
            onClick={() => setSectionTab('subjects')}
            className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              sectionTab === 'subjects'
                ? 'bg-[#FFFCF7] text-[#2B2B2B] shadow-xs'
                : 'text-[#6B6358] hover:text-[#2B2B2B]'
            }`}
          >
            Subjects &amp; PDF Modules ({totalStatsForFilter.subjects})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={sectionTab === 'assignments'}
            onClick={() => setSectionTab('assignments')}
            className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              sectionTab === 'assignments'
                ? 'bg-[#FFFCF7] text-[#2B2B2B] shadow-xs'
                : 'text-[#6B6358] hover:text-[#2B2B2B]'
            }`}
          >
            All Assignments ({filteredAssignments.length})
          </button>
        </div>

        <div
          role="group"
          aria-label="Filter LMS by semester"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFE6D8] border border-[#E8DFCF] w-fit"
        >
          {SEMESTER_FILTER_OPTIONS.map((opt) => {
            const active = semesterFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => setSemesterFilter(opt.value)}
                className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#B95A16] text-[#FFFCF7] shadow-xs'
                    : 'text-[#6B6358] hover:text-[#2B2B2B]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: Subject-Wise Modules & PDF Lectures */}
      {sectionTab === 'subjects' && (
        <div className="space-y-5">
          {/* Search Bar + Aggregate Counter */}
          <Card className="p-4 sm:p-5">
            <div className="flex flex-col md:flex-row gap-3.5 items-stretch md:items-center justify-between">
              <div className="relative flex-1 max-w-xl">
                <Search
                  className="w-4 h-4 text-[#6B6358] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search subjects, modules, or PDF lectures"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search subject, module, or PDF lecture (e.g. Banker, TCP, LALR, B+ Trees, AVL, Laplace)..."
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#F7F1E7] border border-[#E8DFCF] text-sm text-[#2B2B2B] placeholder:text-[#6B6358] focus:bg-[#FFFCF7] focus:border-[#E78733]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-[#6B6358] tabular-nums">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <FolderOpen className="w-3.5 h-3.5 text-[#C96B25]" />
                  <span>{totalStatsForFilter.subjects} subjects</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Layers className="w-3.5 h-3.5 text-[#C96B25]" />
                  <span>{totalStatsForFilter.modules} modules</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <FileText className="w-3.5 h-3.5 text-[#C96B25]" />
                  <span>{totalStatsForFilter.pdfs} PDF lectures</span>
                </span>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="min-h-[32px] px-2 text-[#A85314] font-semibold hover:text-[#C96B25] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </Card>

          {filteredCourses.length === 0 || !activeCourse ? (
            <Card>
              <EmptyState
                title="No matching subjects or PDF lectures"
                description="Try clearing your search term or switching the semester filter to All Semesters."
                action={
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setSearchQuery('');
                      setSemesterFilter('all');
                    }}
                  >
                    Show All Subjects
                  </Button>
                }
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              {/* Left Sidebar: Subject Directory */}
              <Card className="xl:col-span-4 overflow-hidden">
                <div className="px-5 py-4 border-b border-[#E8DFCF] bg-[#FDF9F2]">
                  <h2 className="text-sm font-bold text-[#2B2B2B]">
                    Enrolled Subjects ({filteredCourses.length})
                  </h2>
                  <p className="text-xs text-[#6B6358] mt-0.5">
                    Select a subject to open its syllabus modules and PDF lectures
                  </p>
                </div>

                <nav aria-label="LMS subject directory" className="divide-y divide-[#E8DFCF]">
                  {filteredCourses.map((course) => {
                    const isSelected = course.courseCode === activeCourse.courseCode;
                    const pdfCount = course.modules.reduce((acc, m) => acc + m.pdfs.length, 0);
                    return (
                      <button
                        key={course.courseCode}
                        type="button"
                        aria-current={isSelected ? 'true' : undefined}
                        onClick={() => {
                          setSelectedCourseCode(course.courseCode);
                          setCourseSubTab('modules');
                        }}
                        className={`w-full text-left px-5 py-4 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#FDF4E7]'
                            : 'bg-[#FFFCF7] hover:bg-[#F7F1E7]/70'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold tabular-nums flex items-center gap-1.5">
                            <span className={isSelected ? 'text-[#A85314]' : 'text-[#C96B25]'}>
                              {course.courseCode}
                            </span>
                            <span className="text-[#6B6358] font-medium">
                              · Sem {course.semester} · {course.type}
                            </span>
                          </div>
                          <div
                            className={`mt-1 text-sm font-bold leading-snug ${
                              isSelected ? 'text-[#2B2B2B]' : 'text-[#2B2B2B]/90'
                            }`}
                          >
                            {course.courseName}
                          </div>
                          <div className="mt-1 text-[11px] text-[#6B6358] tabular-nums truncate">
                            {course.modules.length} modules · {pdfCount} PDFs · {course.faculty}
                          </div>
                        </div>
                        <ChevronRight
                          className={`w-4 h-4 shrink-0 transition-transform ${
                            isSelected ? 'text-[#B95A16] translate-x-0.5' : 'text-[#6B6358]/60'
                          }`}
                        />
                      </button>
                    );
                  })}
                </nav>
              </Card>

              {/* Right Workspace: Selected Subject Course Room */}
              <div className="xl:col-span-8 space-y-5">
                {/* Subject Overview Banner */}
                <Card className="p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#A85314] tabular-nums">
                        {activeCourse.courseCode} · Semester {activeCourse.semester} ({activeCourse.term}) ·{' '}
                        {activeCourse.credits} Credits · {activeCourse.room}
                      </div>
                      <h2 className="mt-1 text-xl font-bold text-[#2B2B2B] leading-snug">
                        {activeCourse.courseName}
                      </h2>
                      <p className="mt-1 text-xs text-[#6B6358] tabular-nums">
                        Faculty: {activeCourse.faculty} · {activeCourse.modules.length} Syllabus Modules ·{' '}
                        {activeCoursePdfCount} PDF Lectures
                      </p>
                    </div>

                    {subjectImpartusCount > 0 && (
                      <Button
                        variant="secondary"
                        className="shrink-0 text-xs"
                        onClick={() => openImpartusForSubject(activeCourse.courseCode)}
                      >
                        <Video className="w-4 h-4 text-[#C96B25]" />
                        <span>Impartus Videos ({subjectImpartusCount})</span>
                      </Button>
                    )}
                  </div>

                  {/* Course Room Sub-Tabs + Expand/Collapse Control */}
                  <div className="pt-3 border-t border-[#E8DFCF] flex flex-wrap items-center justify-between gap-3">
                    <div
                      role="tablist"
                      aria-label={`${activeCourse.courseCode} course sections`}
                      className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFE6D8] border border-[#E8DFCF]"
                    >
                      <button
                        role="tab"
                        type="button"
                        aria-selected={courseSubTab === 'modules'}
                        onClick={() => setCourseSubTab('modules')}
                        className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          courseSubTab === 'modules'
                            ? 'bg-[#FFFCF7] text-[#2B2B2B] shadow-xs'
                            : 'text-[#6B6358] hover:text-[#2B2B2B]'
                        }`}
                      >
                        Modules &amp; PDF Lectures ({visibleModulesForActiveCourse.length})
                      </button>
                      <button
                        role="tab"
                        type="button"
                        aria-selected={courseSubTab === 'assignments'}
                        onClick={() => setCourseSubTab('assignments')}
                        className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          courseSubTab === 'assignments'
                            ? 'bg-[#FFFCF7] text-[#2B2B2B] shadow-xs'
                            : 'text-[#6B6358] hover:text-[#2B2B2B]'
                        }`}
                      >
                        Subject Assignments ({subjectAssignments.length})
                      </button>
                    </div>

                    {courseSubTab === 'modules' && visibleModulesForActiveCourse.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setAllModulesForActiveCourse(!allModulesExpanded)}
                        className="min-h-[38px] px-3 text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
                      >
                        {allModulesExpanded ? 'Collapse all modules' : 'Expand all modules'}
                      </button>
                    )}
                  </div>
                </Card>

                {/* Modules Accordions with PDF Lectures Inside */}
                {courseSubTab === 'modules' ? (
                  <div className="space-y-4">
                    {visibleModulesForActiveCourse.map((mod, idx) => {
                      const open = isModuleExpanded(mod, idx);
                      return (
                        <Card key={mod.id} className="overflow-hidden">
                          <button
                            type="button"
                            aria-expanded={open}
                            onClick={() => toggleModule(mod.id, open)}
                            className="w-full px-6 py-4 text-left flex items-start justify-between gap-4 hover:bg-[#FDF9F2] transition-colors cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-[#A85314] tabular-nums">
                                Module {mod.moduleNumber} · {mod.weekRange} · {mod.pdfs.length}{' '}
                                {mod.pdfs.length === 1 ? 'PDF Lecture' : 'PDF Lectures'}
                              </div>
                              <h3 className="mt-1 text-base font-bold text-[#2B2B2B] leading-snug">
                                {mod.title}
                              </h3>
                              <p className="mt-1 text-xs text-[#6B6358] leading-relaxed">
                                {mod.description}
                              </p>
                            </div>
                            <span className="w-9 h-9 rounded-xl bg-[#F7F1E7] border border-[#E8DFCF] text-[#6B6358] flex items-center justify-center shrink-0 mt-0.5">
                              {open ? (
                                <ChevronDown className="w-4 h-4 text-[#A85314]" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </span>
                          </button>

                          {open && (
                            <div className="border-t border-[#E8DFCF] divide-y divide-[#E8DFCF] bg-[#FFFCF7]">
                              {mod.pdfs.map((pdf) => (
                                <div
                                  key={pdf.id}
                                  className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#FDF9F2]/80 transition-colors"
                                >
                                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                                    <div className="w-10 h-10 rounded-xl bg-[#FDF4E7] border border-[#E8DFCF] text-[#B95A16] flex flex-col items-center justify-center shrink-0 mt-0.5">
                                      <FileText className="w-4 h-4" />
                                      <span className="text-[9px] font-bold leading-none mt-0.5">
                                        PDF
                                      </span>
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="text-xs font-semibold text-[#6B6358] tabular-nums">
                                        {pdf.lectureNo} · {pdf.pages} pages · {pdf.fileSize} · Uploaded{' '}
                                        {pdf.uploadedAt}
                                      </div>
                                      <h4 className="mt-0.5 text-sm font-bold text-[#2B2B2B] leading-snug">
                                        {pdf.title}
                                      </h4>
                                      <div className="mt-0.5 text-[11px] font-medium text-[#A85314] truncate">
                                        {pdf.fileName}
                                      </div>
                                      <p className="mt-1.5 text-xs text-[#6B6358] leading-relaxed">
                                        {pdf.summary}
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <Button
                                      variant="secondary"
                                      className="min-h-[40px] px-3.5 text-xs"
                                      onClick={() => handleOpenPdf(activeCourse, mod, pdf)}
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>View PDF</span>
                                    </Button>
                                    <Button
                                      className="min-h-[40px] px-3.5 text-xs"
                                      onClick={() => handleDownloadPdf(activeCourse, mod, pdf)}
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span>Download</span>
                                    </Button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </Card>
                      );
                    })}
                  </div>
                ) : (
                  /* Subject-Specific Assignments Sub-Tab */
                  <div className="space-y-4">
                    {subjectAssignments.length === 0 ? (
                      <Card>
                        <EmptyState
                          title={`No assignments posted for ${activeCourse.courseCode}`}
                          description="Switch back to Modules & PDF Lectures to review course slide decks, or inspect all semesters' assignments."
                          action={
                            <Button
                              variant="secondary"
                              onClick={() => setCourseSubTab('modules')}
                            >
                              Back to Modules &amp; PDFs
                            </Button>
                          }
                        />
                      </Card>
                    ) : (
                      subjectAssignments.map((asg) => (
                        <Card key={asg.id} interactive className="p-6">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                            <div className="min-w-0 flex-1">
                              <div className="text-xs text-[#6B6358] tabular-nums">
                                <span className="font-semibold text-[#A85314]">
                                  {asg.courseCode}
                                </span>
                                <span aria-hidden="true"> · </span>
                                <span>{asg.maxMarks} Marks</span>
                                <span aria-hidden="true"> · </span>
                                <span>
                                  Sem {asg.semester ?? 5}
                                  {asg.term ? ` (${asg.term})` : ''}
                                </span>
                              </div>
                              <h3 className="mt-1 text-base font-bold text-[#2B2B2B]">
                                {asg.title}
                              </h3>
                              <p className="mt-2 text-sm text-[#6B6358] leading-relaxed">
                                {asg.description}
                              </p>
                            </div>
                            <div className="shrink-0">
                              {asg.status === 'Pending' && (
                                <StatusText tone="warning" label="Pending" />
                              )}
                              {asg.status === 'Submitted' && (
                                <StatusText tone="neutral" label="Submitted" />
                              )}
                              {asg.status === 'Graded' && (
                                <StatusText
                                  tone="success"
                                  label={`Graded · ${asg.obtainedMarks}/${asg.maxMarks}`}
                                />
                              )}
                            </div>
                          </div>

                          {asg.feedback && (
                            <div className="mt-4 pt-3 border-t border-[#E8DFCF] text-xs text-[#2B2B2B]">
                              <span className="font-semibold text-[#6B6358]">
                                Faculty Feedback:{' '}
                              </span>
                              {asg.feedback}
                            </div>
                          )}

                          <div className="mt-4 pt-4 border-t border-[#E8DFCF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="text-xs text-[#6B6358] tabular-nums">
                              {asg.status === 'Pending'
                                ? `Due ${asg.dueDate}`
                                : `Submitted ${asg.submittedFile ?? ''} · ${asg.submittedAt ?? ''}`}
                            </div>
                            {asg.status === 'Pending' && (
                              <Button
                                onClick={() => {
                                  setActiveAssignment(asg);
                                  setUploadFileName(
                                    `230905142_${asg.courseCode.replace(/\s+/g, '_')}_Deliverable.pdf`
                                  );
                                }}
                              >
                                <Upload className="w-4 h-4" />
                                <span>Submit Assignment</span>
                              </Button>
                            )}
                          </div>
                        </Card>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: All Assignments Across Semesters */}
      {sectionTab === 'assignments' && (
        <div className="space-y-4">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFE6D8] border border-[#E8DFCF]">
            {(['All', 'Pending', 'Submitted', 'Graded'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#FFFCF7] text-[#2B2B2B] shadow-xs'
                    : 'text-[#6B6358] hover:text-[#2B2B2B]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {filteredAssignments.length === 0 ? (
            <Card>
              <EmptyState
                title={`No ${statusFilter === 'All' ? '' : statusFilter.toLowerCase() + ' '}assignments found`}
                description="Switch the semester or status filter to view other coursework records."
              />
            </Card>
          ) : (
            <div className="space-y-4">
              {filteredAssignments.map((asg) => (
                <Card key={asg.id} interactive className="p-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-[#6B6358] tabular-nums">
                        <span className="font-semibold text-[#A85314]">{asg.courseCode}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{asg.courseName}</span>
                        <span aria-hidden="true"> · </span>
                        <span>
                          Sem {asg.semester ?? 5}
                          {asg.term ? ` (${asg.term})` : ''}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span>{asg.maxMarks} Marks</span>
                      </div>
                      <h2 className="mt-1 text-base font-bold text-[#2B2B2B]">{asg.title}</h2>
                      <p className="mt-2 text-sm text-[#6B6358] leading-relaxed">
                        {asg.description}
                      </p>
                    </div>
                    <div className="shrink-0">
                      {asg.status === 'Pending' && <StatusText tone="warning" label="Pending" />}
                      {asg.status === 'Submitted' && (
                        <StatusText tone="neutral" label="Submitted" />
                      )}
                      {asg.status === 'Graded' && (
                        <StatusText
                          tone="success"
                          label={`Graded · ${asg.obtainedMarks}/${asg.maxMarks}`}
                        />
                      )}
                    </div>
                  </div>

                  {asg.feedback && (
                    <div className="mt-4 pt-3 border-t border-[#E8DFCF] text-xs text-[#2B2B2B]">
                      <span className="font-semibold text-[#6B6358]">Faculty Feedback: </span>
                      {asg.feedback}
                    </div>
                  )}

                  <div className="mt-4 pt-4 border-t border-[#E8DFCF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-[#6B6358] tabular-nums">
                      {asg.status === 'Pending'
                        ? `Due ${asg.dueDate}`
                        : `Submitted ${asg.submittedFile ?? ''} · ${asg.submittedAt ?? ''}`}
                    </div>
                    {asg.status === 'Pending' && (
                      <Button
                        onClick={() => {
                          setActiveAssignment(asg);
                          setUploadFileName(
                            `230905142_${asg.courseCode.replace(/\s+/g, '_')}_Deliverable.pdf`
                          );
                        }}
                      >
                        <Upload className="w-4 h-4" />
                        <span>Submit Assignment</span>
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Interactive PDF Lecture Viewer Modal */}
      <Modal
        open={Boolean(activePdf)}
        onClose={() => setActivePdf(null)}
        title={activePdf ? `${activePdf.pdf.lectureNo} · ${activePdf.pdf.title}` : ''}
        subtitle={
          activePdf
            ? `${activePdf.course.courseCode} (${activePdf.course.courseName}) · Module ${activePdf.module.moduleNumber}: ${activePdf.module.title}`
            : undefined
        }
        maxWidth="max-w-3xl"
      >
        {activePdf && (
          <div className="space-y-5">
            {/* Institutional PDF Header */}
            <div className="rounded-xl bg-[#FDF9F2] border border-[#DDD1BE] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <img
                  src={OFFICIAL_MAHE_FULL_LOGO}
                  alt="Manipal Academy of Higher Education"
                  referrerPolicy="no-referrer"
                  className="h-9 w-auto object-contain mix-blend-multiply shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#2B2B2B] truncate">
                    {activePdf.pdf.fileName}
                  </div>
                  <div className="text-[11px] text-[#6B6358] tabular-nums">
                    {activePdf.pdf.pages} pages · {activePdf.pdf.fileSize} ·{' '}
                    {activePdf.course.faculty} · Uploaded {activePdf.pdf.uploadedAt}
                  </div>
                </div>
              </div>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFE6D8] border border-[#E8DFCF] shrink-0">
                <button
                  type="button"
                  onClick={() => setPdfViewMode('slides')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                    pdfViewMode === 'slides'
                      ? 'bg-[#FFFCF7] text-[#2B2B2B] shadow-xs'
                      : 'text-[#6B6358] hover:text-[#2B2B2B]'
                  }`}
                >
                  Slide Deck
                </button>
                <button
                  type="button"
                  onClick={() => setPdfViewMode('outline')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                    pdfViewMode === 'outline'
                      ? 'bg-[#FFFCF7] text-[#2B2B2B] shadow-xs'
                      : 'text-[#6B6358] hover:text-[#2B2B2B]'
                  }`}
                >
                  Full Outline
                </button>
              </div>
            </div>

            {pdfViewMode === 'slides' ? (
              <div className="space-y-4">
                {/* Active Slide Page Canvas */}
                {(() => {
                  const slide = activePdf.pdf.slides[activeSlideIdx] ?? activePdf.pdf.slides[0];
                  return (
                    <div className="rounded-2xl bg-[#FFFCF7] border border-[#DDD1BE] shadow-sm p-6 sm:p-8 min-h-[240px] flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between text-xs text-[#6B6358] pb-3 border-b border-[#E8DFCF]">
                          <span className="font-semibold text-[#A85314]">
                            {activePdf.course.courseCode} · Module {activePdf.module.moduleNumber}
                          </span>
                          <span className="tabular-nums font-semibold">
                            Slide {slide.slideNo} of {activePdf.pdf.slides.length}
                          </span>
                        </div>
                        <h3 className="mt-5 text-lg font-bold text-[#2B2B2B] leading-snug">
                          {slide.heading}
                        </h3>
                        <p className="mt-3 text-sm text-[#2B2B2B]/90 leading-relaxed">
                          {slide.content}
                        </p>
                      </div>

                      <div className="mt-6 pt-3 border-t border-[#E8DFCF] flex items-center justify-between text-[11px] text-[#6B6358]">
                        <span>MIT Manipal · {activePdf.course.faculty}</span>
                        <span>{activePdf.pdf.lectureNo}</span>
                      </div>
                    </div>
                  );
                })()}

                {/* Slide Pager Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Button
                    variant="secondary"
                    className="min-h-[40px] px-3.5 text-xs"
                    disabled={activeSlideIdx === 0}
                    onClick={() => setActiveSlideIdx((i) => Math.max(0, i - 1))}
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Previous Slide</span>
                  </Button>

                  <div className="flex items-center gap-1.5">
                    {activePdf.pdf.slides.map((sl, idx) => (
                      <button
                        key={sl.slideNo}
                        type="button"
                        aria-label={`Go to slide ${sl.slideNo}`}
                        onClick={() => setActiveSlideIdx(idx)}
                        className={`min-w-[36px] min-h-[36px] rounded-lg text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                          idx === activeSlideIdx
                            ? 'bg-[#B95A16] text-[#FFFCF7]'
                            : 'bg-[#F7F1E7] border border-[#E8DFCF] text-[#6B6358] hover:text-[#2B2B2B]'
                        }`}
                      >
                        {sl.slideNo}
                      </button>
                    ))}
                  </div>

                  <Button
                    variant="secondary"
                    className="min-h-[40px] px-3.5 text-xs"
                    disabled={activeSlideIdx >= activePdf.pdf.slides.length - 1}
                    onClick={() =>
                      setActiveSlideIdx((i) => Math.min(activePdf.pdf.slides.length - 1, i + 1))
                    }
                  >
                    <span>Next Slide</span>
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>

                {/* Key Takeaways Strip */}
                <div className="rounded-xl bg-[#F7F1E7] border border-[#E8DFCF] p-4 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wide text-[#6B6358]">
                    Key Takeaways in this PDF
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#2B2B2B]">
                    {activePdf.pdf.keyPoints.map((kp, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <BookOpen className="w-3.5 h-3.5 text-[#C96B25] shrink-0 mt-0.5" />
                        <span>{kp}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              /* Full Document Outline Mode */
              <div className="space-y-4">
                <div className="rounded-xl bg-[#F7F1E7] border border-[#E8DFCF] p-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-[#6B6358] mb-1">
                    Lecture Overview
                  </div>
                  <p className="text-sm text-[#2B2B2B]/90 leading-relaxed">
                    {activePdf.pdf.summary}
                  </p>
                </div>

                <div className="space-y-3">
                  {activePdf.pdf.slides.map((sl) => (
                    <div
                      key={sl.slideNo}
                      className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-4 space-y-1.5"
                    >
                      <div className="text-xs font-bold text-[#A85314] tabular-nums">
                        Slide {sl.slideNo} · {sl.heading}
                      </div>
                      <p className="text-sm text-[#2B2B2B]/90 leading-relaxed">{sl.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-[#E8DFCF] flex flex-wrap items-center justify-between gap-3">
              <Button variant="secondary" onClick={() => setActivePdf(null)}>
                Close Viewer
              </Button>
              <Button
                onClick={() =>
                  handleDownloadPdf(activePdf.course, activePdf.module, activePdf.pdf)
                }
              >
                <Download className="w-4 h-4" />
                <span>Download PDF ({activePdf.pdf.fileSize})</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Submit Assignment Modal */}
      <Modal
        open={Boolean(activeAssignment)}
        onClose={() => setActiveAssignment(null)}
        title="Submit Course Deliverable"
        subtitle={
          activeAssignment
            ? `${activeAssignment.courseCode} · ${activeAssignment.title}`
            : undefined
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="assignment-file-picker" className="text-xs font-semibold text-[#2B2B2B]">
              Choose File (PDF, ZIP, or XLSX)
            </label>
            <input
              id="assignment-file-picker"
              type="file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setUploadFileName(file.name);
              }}
              className="min-h-[44px] w-full rounded-xl bg-[#F7F1E7] border border-[#E8DFCF] px-3 py-2 text-sm text-[#2B2B2B]"
            />
          </div>
          <InputField
            id="assignment-file-name"
            label="Submission File Name"
            value={uploadFileName}
            onChange={(e) => setUploadFileName(e.target.value)}
            required
          />
          <div className="pt-2 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setActiveAssignment(null)}>
              Cancel
            </Button>
            <Button type="submit">
              <Check className="w-4 h-4" />
              <span>Confirm Submission</span>
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function TeacherLmsView() {
  const { courses, assignments, submissions, createAssignment, gradeSubmission } = useAcademic();
  const facultyCourses = courses.filter((c) => c.faculty === 'Dr. Meenakshi Rao');

  const [createOpen, setCreateOpen] = useState(false);
  const [courseCode, setCourseCode] = useState(facultyCourses[0]?.code ?? 'CSE 3153');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('Dec 10, 2026 · 11:59 PM');
  const [maxMarks, setMaxMarks] = useState('10');

  const [gradingItem, setGradingItem] = useState<StudentSubmission | null>(null);
  const [gradeValue, setGradeValue] = useState('');
  const [gradeFeedback, setGradeFeedback] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    createAssignment({
      courseCode,
      title: title.trim(),
      description: description.trim() || 'Refer to lecture slides and submit a PDF report.',
      dueDate: dueDate.trim(),
      maxMarks: Number(maxMarks) || 10,
    });
    setTitle('');
    setDescription('');
    setCreateOpen(false);
  };

  const handleSaveGrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingItem) return;
    const numeric = Math.min(gradingItem.maxMarks, Math.max(0, Number(gradeValue) || 0));
    gradeSubmission(gradingItem.id, numeric, gradeFeedback.trim());
    setGradingItem(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="LMS · Assignment & Grade Management"
        subtitle="Publish coursework for your sections and evaluate student submissions"
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4" />
            <span>Create Assignment</span>
          </Button>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Active Assignments */}
        <Card className="p-6 xl:col-span-5 h-fit">
          <h2 className="text-base font-bold text-[#2B2B2B] mb-4">Published Assignments (Sem 5)</h2>
          <div className="divide-y divide-[#E8DFCF]">
            {assignments
              .filter((asg) => (asg.semester ?? 5) === 5)
              .map((asg) => (
                <div key={asg.id} className="py-3.5 first:pt-1 last:pb-0">
                  <div className="text-xs text-[#6B6358] tabular-nums">
                    {asg.courseCode} · {asg.maxMarks} Marks · Due {asg.dueDate.split('·')[0].trim()}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-[#2B2B2B]">{asg.title}</p>
                  <div className="mt-1.5 text-xs text-[#6B6358] tabular-nums">
                    {asg.submittedCount ?? 0} / {asg.totalStudents ?? 64} submitted
                  </div>
                </div>
              ))}
          </div>
        </Card>

        {/* Grading Queue */}
        <Card className="overflow-hidden xl:col-span-7">
          <div className="px-6 py-4 border-b border-[#E8DFCF]">
            <h2 className="text-base font-bold text-[#2B2B2B]">Student Submission Grading Queue</h2>
            <p className="text-xs text-[#6B6358] mt-0.5">
              Grades automatically sync to the student’s LMS view and activity ledger
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E8DFCF] text-xs font-semibold text-[#6B6358] bg-[#F7F1E7]/50">
                  <th className="py-3 px-6">Student</th>
                  <th className="py-3 px-4">File</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFCF] text-sm">
                {submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-[#F7F1E7]/45 transition-colors">
                    <td className="py-3.5 px-6">
                      <div className="font-semibold text-[#2B2B2B]">{sub.studentName}</div>
                      <div className="text-xs text-[#6B6358] tabular-nums">
                        {sub.regNo} · {sub.submittedAt}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#6B6358] max-w-[180px] truncate">
                      {sub.fileName}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums">
                      {sub.status === 'Graded' ? (
                        <StatusText tone="success" label={`${sub.marks}/${sub.maxMarks}`} />
                      ) : (
                        <StatusText tone="warning" label="Needs Grading" />
                      )}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <Button
                        variant="secondary"
                        className="px-3 text-xs"
                        onClick={() => {
                          setGradingItem(sub);
                          setGradeValue(sub.marks !== undefined ? String(sub.marks) : '9');
                          setGradeFeedback(sub.feedback ?? '');
                        }}
                      >
                        {sub.status === 'Graded' ? 'Edit Grade' : 'Grade'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Create Assignment Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Publish New Assignment"
        subtitle="Students in the selected course section will see this immediately in LMS"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <SelectField
            id="asg-course"
            label="Course"
            value={courseCode}
            onChange={(e) => setCourseCode(e.target.value)}
          >
            {facultyCourses.map((c) => (
              <option key={c.id} value={c.code}>
                {c.code} · {c.name}
              </option>
            ))}
          </SelectField>
          <InputField
            id="asg-title"
            label="Assignment Title"
            placeholder="e.g. Page Replacement Simulator Benchmark"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="asg-desc" className="text-xs font-semibold text-[#2B2B2B]">
              Instructions
            </label>
            <textarea
              id="asg-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Outline submission format, rubric criteria, and deliverables..."
              className="rounded-xl bg-[#FFFCF7] border border-[#E8DFCF] p-3 text-sm text-[#2B2B2B] focus:border-[#E78733]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField
              id="asg-due"
              label="Due Date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              required
            />
            <InputField
              id="asg-marks"
              label="Max Marks"
              type="number"
              min={5}
              max={50}
              value={maxMarks}
              onChange={(e) => setMaxMarks(e.target.value)}
              required
            />
          </div>
          <div className="pt-2 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Publish Assignment</Button>
          </div>
        </form>
      </Modal>

      {/* Grade Submission Modal */}
      <Modal
        open={Boolean(gradingItem)}
        onClose={() => setGradingItem(null)}
        title="Grade Student Submission"
        subtitle={
          gradingItem
            ? `${gradingItem.studentName} (${gradingItem.regNo}) · ${gradingItem.fileName}`
            : undefined
        }
      >
        <form onSubmit={handleSaveGrade} className="space-y-4">
          <InputField
            id="grade-marks"
            label={`Marks Awarded (out of ${gradingItem?.maxMarks ?? 10})`}
            type="number"
            step="0.5"
            min={0}
            max={gradingItem?.maxMarks ?? 10}
            value={gradeValue}
            onChange={(e) => setGradeValue(e.target.value)}
            required
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="grade-feedback" className="text-xs font-semibold text-[#2B2B2B]">
              Evaluator Remarks
            </label>
            <textarea
              id="grade-feedback"
              rows={3}
              value={gradeFeedback}
              onChange={(e) => setGradeFeedback(e.target.value)}
              placeholder="Share constructive feedback on methodology or rubric points..."
              className="rounded-xl bg-[#FFFCF7] border border-[#E8DFCF] p-3 text-sm text-[#2B2B2B] focus:border-[#E78733]"
            />
          </div>
          <div className="pt-2 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setGradingItem(null)}>
              Cancel
            </Button>
            <Button type="submit">Save Grade</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function AdminModerationView() {
  const { pyqs, lectures, moderatePyq, moderateLecture } = useAcademic();
  const pendingPyqs = pyqs.filter((p) => p.status === 'Pending');
  const pendingLectures = lectures.filter((l) => l.status === 'Pending');
  const approvedCount =
    pyqs.filter((p) => p.status === 'Approved').length +
    lectures.filter((l) => l.status === 'Approved').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Content Moderation"
        subtitle="Verify faculty-uploaded PYQ papers and Impartus classroom recordings before student release"
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
        <Card className="p-5">
          <p className="text-xs font-medium text-[#6B6358]">Pending PYQ Papers</p>
          <p className="mt-1.5 text-2xl font-bold text-[#2B2B2B] tabular-nums">
            {pendingPyqs.length}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-[#6B6358]">Pending Impartus Lectures</p>
          <p className="mt-1.5 text-2xl font-bold text-[#2B2B2B] tabular-nums">
            {pendingLectures.length}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-[#6B6358]">Published Live Resources</p>
          <p className="mt-1.5 text-2xl font-bold text-[#2B2B2B] tabular-nums">{approvedCount}</p>
        </Card>
      </div>

      <Card className="p-6">
        <h2 className="text-base font-bold text-[#2B2B2B] mb-4">Items Requiring Approval</h2>
        {pendingPyqs.length === 0 && pendingLectures.length === 0 ? (
          <EmptyState
            title="Moderation queue is completely clear"
            description="New PYQ papers or Impartus recordings uploaded by faculty will appear here for institutional approval."
          />
        ) : (
          <div className="divide-y divide-[#E8DFCF]">
            {pendingPyqs.map((p) => (
              <div
                key={p.id}
                className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-xs text-[#6B6358] flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-[#C96B25]" />
                    <span>
                      PYQ Paper · {p.courseCode} · {p.branch} Sem {p.semester} · {p.year}{' '}
                      {p.examType}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-[#2B2B2B]">{p.title}</h3>
                  <p className="mt-0.5 text-xs text-[#6B6358]">Uploaded by {p.uploadedBy}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button variant="secondary" onClick={() => moderatePyq(p.id, 'Rejected')}>
                    <X className="w-4 h-4 text-[#C0453A]" />
                    <span>Reject</span>
                  </Button>
                  <Button onClick={() => moderatePyq(p.id, 'Approved')}>
                    <Check className="w-4 h-4" />
                    <span>Approve & Publish</span>
                  </Button>
                </div>
              </div>
            ))}
            {pendingLectures.map((l) => (
              <div
                key={l.id}
                className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-xs text-[#6B6358]">
                    Impartus Lecture · {l.courseCode} · {l.room} · {l.concepts.length} concept
                    markers
                  </div>
                  <h3 className="mt-1 text-sm font-bold text-[#2B2B2B]">{l.title}</h3>
                  <p className="mt-0.5 text-xs text-[#6B6358]">
                    Recorded by {l.faculty} on {l.recordedDate}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button variant="secondary" onClick={() => moderateLecture(l.id, 'Rejected')}>
                    <X className="w-4 h-4 text-[#C0453A]" />
                    <span>Reject</span>
                  </Button>
                  <Button onClick={() => moderateLecture(l.id, 'Approved')}>
                    <Check className="w-4 h-4" />
                    <span>Approve & Publish</span>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
