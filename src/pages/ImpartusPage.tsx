import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  FolderOpen,
  Layers,
  Pause,
  Play,
  Plus,
  Search,
  Upload,
  Video,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { formatDuration } from '../data/mockAcademicData';
import type { ImpartusLecture } from '../types/academic';
import {
  Button,
  Card,
  EmptyState,
  InputField,
  Modal,
  PageHeader,
  SelectField,
  StatusText,
} from '../components/ui/Primitives';

const QUICK_CONCEPTS = ['Banker', 'TCP', 'LALR', 'Belady', 'Dynamic Programming', 'B+ Tree', 'AVL'];
const PLAYBACK_SPEEDS = [1, 1.25, 1.5, 2];

const SEMESTER_FILTERS = [
  { value: 'all', label: 'All Semesters' },
  { value: '5', label: 'Sem 5 (Current)' },
  { value: '4', label: 'Sem 4' },
  { value: '3', label: 'Sem 3' },
] as const;

interface SubjectGroup {
  courseCode: string;
  courseName: string;
  semester: number;
  faculty: string;
  room: string;
  lectures: ImpartusLecture[];
  totalDurationSec: number;
  totalWatchedSec: number;
  completionPct: number;
}

export function ImpartusPage() {
  const {
    role,
    lectures,
    courses,
    uploadLecture,
    updateLectureProgress,
    impartusSubjectFilter,
    setImpartusSubjectFilter,
  } = useAcademic();

  const [query, setQuery] = useState('');
  const [semesterFilter, setSemesterFilter] = useState<string>('all');

  // Interactive Player State
  const [activeLectureId, setActiveLectureId] = useState<string | null>(null);
  const [currentSec, setCurrentSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  // Teacher Upload Modal State
  const [uploadOpen, setUploadOpen] = useState(false);
  const [upCourse, setUpCourse] = useState('CSE 3153');
  const [upModule, setUpModule] = useState('Module 4 · File Systems & Disk Scheduling');
  const [upTitle, setUpTitle] = useState('');
  const [upRoom, setUpRoom] = useState('AB-5 304');
  const [upConcept1, setUpConcept1] = useState('');
  const [upConcept1Time, setUpConcept1Time] = useState('08:30');
  const [upConcept2, setUpConcept2] = useState('');
  const [upConcept2Time, setUpConcept2Time] = useState('24:15');

  // Role-scoped + semester-scoped lectures (before subject selection)
  const semesterLectures = useMemo(() => {
    return lectures.filter((l) => {
      if (role === 'student' && l.status !== 'Approved') return false;
      const sem = l.semester ?? 5;
      if (semesterFilter !== 'all' && String(sem) !== semesterFilter) return false;
      return true;
    });
  }, [lectures, role, semesterFilter]);

  // Build subject summary directory from semesterLectures
  const subjectDirectory = useMemo<SubjectGroup[]>(() => {
    const map = new Map<string, SubjectGroup>();
    semesterLectures.forEach((lec) => {
      const existing = map.get(lec.courseCode);
      if (existing) {
        existing.lectures.push(lec);
        existing.totalDurationSec += lec.durationSec;
        existing.totalWatchedSec += lec.watchedSec;
      } else {
        map.set(lec.courseCode, {
          courseCode: lec.courseCode,
          courseName: lec.courseName,
          semester: lec.semester ?? 5,
          faculty: lec.faculty,
          room: lec.room,
          lectures: [lec],
          totalDurationSec: lec.durationSec,
          totalWatchedSec: lec.watchedSec,
          completionPct: 0,
        });
      }
    });

    return Array.from(map.values())
      .map((grp) => ({
        ...grp,
        completionPct:
          grp.totalDurationSec > 0
            ? Math.round((grp.totalWatchedSec / grp.totalDurationSec) * 100)
            : 0,
      }))
      .sort((a, b) => b.semester - a.semester || a.courseCode.localeCompare(b.courseCode));
  }, [semesterLectures]);

  // Reset subject filter if selected subject doesn't exist in chosen semester
  useEffect(() => {
    if (impartusSubjectFilter === 'All') return;
    const exists = subjectDirectory.some((s) => s.courseCode === impartusSubjectFilter);
    if (!exists) {
      setImpartusSubjectFilter('All');
    }
  }, [subjectDirectory, impartusSubjectFilter, setImpartusSubjectFilter]);

  const visibleLectures = useMemo(() => {
    return semesterLectures.filter((l) => {
      if (impartusSubjectFilter !== 'All' && l.courseCode !== impartusSubjectFilter) {
        return false;
      }
      return true;
    });
  }, [semesterLectures, impartusSubjectFilter]);

  const conceptMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{
      lecture: ImpartusLecture;
      conceptId: string;
      concept: string;
      timestampSec: number;
      summary: string;
    }> = [];

    visibleLectures.forEach((lecture) => {
      lecture.concepts.forEach((cm) => {
        if (
          cm.concept.toLowerCase().includes(q) ||
          cm.summary.toLowerCase().includes(q) ||
          lecture.courseCode.toLowerCase().includes(q) ||
          lecture.courseName.toLowerCase().includes(q) ||
          (lecture.moduleName ?? '').toLowerCase().includes(q) ||
          lecture.title.toLowerCase().includes(q)
        ) {
          results.push({
            lecture,
            conceptId: cm.id,
            concept: cm.concept,
            timestampSec: cm.timestampSec,
            summary: cm.summary,
          });
        }
      });
    });
    return results;
  }, [visibleLectures, query]);

  const filteredLectures = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return visibleLectures;
    return visibleLectures.filter(
      (l) =>
        `${l.courseCode} ${l.courseName} ${l.moduleName ?? ''} ${l.title} ${l.faculty}`
          .toLowerCase()
          .includes(q) ||
        l.concepts.some((cm) => `${cm.concept} ${cm.summary}`.toLowerCase().includes(q))
    );
  }, [visibleLectures, query]);

  // Group filtered lectures by subject for organized rendering
  const groupedSubjectSections = useMemo<SubjectGroup[]>(() => {
    const map = new Map<string, SubjectGroup>();
    filteredLectures.forEach((lec) => {
      const existing = map.get(lec.courseCode);
      if (existing) {
        existing.lectures.push(lec);
        existing.totalDurationSec += lec.durationSec;
        existing.totalWatchedSec += lec.watchedSec;
      } else {
        map.set(lec.courseCode, {
          courseCode: lec.courseCode,
          courseName: lec.courseName,
          semester: lec.semester ?? 5,
          faculty: lec.faculty,
          room: lec.room,
          lectures: [lec],
          totalDurationSec: lec.durationSec,
          totalWatchedSec: lec.watchedSec,
          completionPct: 0,
        });
      }
    });

    return Array.from(map.values())
      .map((grp) => ({
        ...grp,
        completionPct:
          grp.totalDurationSec > 0
            ? Math.round((grp.totalWatchedSec / grp.totalDurationSec) * 100)
            : 0,
      }))
      .sort((a, b) => b.semester - a.semester || a.courseCode.localeCompare(b.courseCode));
  }, [filteredLectures]);

  const activeLecture = useMemo(
    () => lectures.find((l) => l.id === activeLectureId) ?? null,
    [lectures, activeLectureId]
  );

  useEffect(() => {
    if (!activeLecture || !isPlaying) return;
    const intervalMs = Math.max(250, Math.round(1000 / playbackSpeed));
    const timer = window.setInterval(() => {
      setCurrentSec((prev) => {
        const next = Math.min(activeLecture.durationSec, prev + 1);
        if (next >= activeLecture.durationSec) setIsPlaying(false);
        return next;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [activeLecture, isPlaying, playbackSpeed]);

  const openLectureAt = (lecture: ImpartusLecture, startSec?: number) => {
    const initial =
      startSec !== undefined
        ? startSec
        : lecture.watchedSec > 0 && lecture.watchedSec < lecture.durationSec
        ? lecture.watchedSec
        : 0;
    setActiveLectureId(lecture.id);
    setCurrentSec(initial);
    setIsPlaying(true);
  };

  const closePlayer = () => {
    if (activeLecture) {
      updateLectureProgress(activeLecture.id, currentSec);
    }
    setIsPlaying(false);
    setActiveLectureId(null);
  };

  const parseTimestamp = (mmss: string): number => {
    const [m, s] = mmss.split(':').map((n) => Number(n) || 0);
    return m * 60 + s;
  };

  const handleUploadLecture = (e: React.FormEvent) => {
    e.preventDefault();
    if (!upTitle.trim()) return;
    const course = courses.find((c) => c.code === upCourse);
    const concepts = [];
    if (upConcept1.trim()) {
      concepts.push({
        id: `cm-u1-${Date.now()}`,
        concept: upConcept1.trim(),
        timestampSec: parseTimestamp(upConcept1Time),
        summary: `Faculty-indexed timestamp for ${upConcept1.trim()}.`,
      });
    }
    if (upConcept2.trim()) {
      concepts.push({
        id: `cm-u2-${Date.now()}`,
        concept: upConcept2.trim(),
        timestampSec: parseTimestamp(upConcept2Time),
        summary: `Faculty-indexed timestamp for ${upConcept2.trim()}.`,
      });
    }
    if (concepts.length === 0) {
      concepts.push({
        id: `cm-u0-${Date.now()}`,
        concept: 'Lecture Overview & Key Takeaways',
        timestampSec: 180,
        summary: 'Opening introduction and problem walkthrough.',
      });
    }

    uploadLecture({
      semester: course?.semester ?? 5,
      moduleName: upModule.trim() || 'Module 1 · Core Syllabus',
      courseCode: upCourse,
      courseName: course?.name ?? upCourse,
      title: upTitle.trim(),
      faculty: 'Dr. Meenakshi Rao',
      recordedDate: 'Nov 28, 2026',
      durationSec: 3120,
      room: upRoom.trim() || 'AB-5 304',
      concepts,
    });
    setUpTitle('');
    setUpConcept1('');
    setUpConcept2('');
    setUploadOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Lecture Capture System · Organized by Subject"
        title="Impartus Recordings"
        subtitle="Browse MIT Manipal classroom recordings grouped by subject and syllabus module, or search concepts to jump directly to exact timestamps"
        actions={
          role === 'teacher' ? (
            <Button onClick={() => setUploadOpen(true)}>
              <Upload className="w-4 h-4" />
              <span>Upload Lecture</span>
            </Button>
          ) : undefined
        }
      />

      {/* Concept Search + Semester Filter */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex-1 flex flex-col gap-1.5">
            <label htmlFor="impartus-concept-search" className="text-xs font-semibold text-[#2B2B2B]">
              Concept &amp; Timestamp Search
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#6B6358] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="impartus-concept-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search concepts like 'Banker', 'TCP Slow Start', 'LALR', 'B+ Tree', or 'AVL'..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#F7F1E7] border border-[#DDD1BE] text-sm text-[#2B2B2B] focus:bg-[#FFFCF7] focus:border-[#E78733]"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5 shrink-0">
            <span className="text-xs font-semibold text-[#2B2B2B]">Semester</span>
            <div
              role="group"
              aria-label="Filter Impartus recordings by semester"
              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFE6D8] border border-[#E8DFCF]"
            >
              {SEMESTER_FILTERS.map((opt) => {
                const active = semesterFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSemesterFilter(opt.value)}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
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
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#6B6358] font-medium">Indexed exam concepts:</span>
          {QUICK_CONCEPTS.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => setQuery(term)}
              className="min-h-[34px] px-3 rounded-lg bg-[#F7F1E7] border border-[#E8DFCF] text-[#2B2B2B] font-medium hover:border-[#E78733] hover:text-[#A85314] transition-colors cursor-pointer"
            >
              {term}
            </button>
          ))}
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="min-h-[34px] px-2.5 text-[#A85314] font-semibold hover:text-[#C96B25] cursor-pointer"
            >
              Clear search
            </button>
          )}
        </div>
      </Card>

      {/* Subject Directory Selector */}
      <section aria-label="Subjects with Impartus recordings" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-[#C96B25]" />
            <h2 className="text-sm font-bold text-[#2B2B2B]">
              Subjects ({subjectDirectory.length})
            </h2>
          </div>
          {impartusSubjectFilter !== 'All' && (
            <button
              type="button"
              onClick={() => setImpartusSubjectFilter('All')}
              className="min-h-[34px] px-2.5 text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
            >
              Show all subjects
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {/* All Subjects Option */}
          <button
            type="button"
            aria-pressed={impartusSubjectFilter === 'All'}
            onClick={() => setImpartusSubjectFilter('All')}
            className={`text-left rounded-2xl p-4 border transition-all cursor-pointer flex flex-col justify-between min-h-[108px] ${
              impartusSubjectFilter === 'All'
                ? 'bg-[#FDF4E7] border-[#E78733] shadow-xs'
                : 'bg-[#FFFCF7] border-[#E8DFCF] hover:border-[#D9C7AE]'
            }`}
          >
            <div>
              <div className="text-xs font-bold text-[#A85314] tabular-nums">
                ALL SUBJECTS · GROUPED
              </div>
              <div className="mt-1 text-sm font-bold text-[#2B2B2B]">
                Complete Lecture Library
              </div>
            </div>
            <div className="mt-3 text-xs text-[#6B6358] tabular-nums">
              {subjectDirectory.length} subjects · {semesterLectures.length} recordings
            </div>
          </button>

          {subjectDirectory.map((sub) => {
            const active = impartusSubjectFilter === sub.courseCode;
            return (
              <button
                key={sub.courseCode}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setImpartusSubjectFilter(active ? 'All' : sub.courseCode)
                }
                className={`text-left rounded-2xl p-4 border transition-all cursor-pointer flex flex-col justify-between min-h-[108px] ${
                  active
                    ? 'bg-[#FDF4E7] border-[#E78733] shadow-xs'
                    : 'bg-[#FFFCF7] border-[#E8DFCF] hover:border-[#D9C7AE]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs font-bold tabular-nums">
                    <span className="text-[#A85314]">{sub.courseCode}</span>
                    <span className="text-[#6B6358] font-medium">
                      Sem {sub.semester} · {sub.lectures.length}{' '}
                      {sub.lectures.length === 1 ? 'video' : 'videos'}
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#2B2B2B] leading-snug line-clamp-1">
                    {sub.courseName}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#6B6358] truncate">{sub.faculty}</div>
                </div>

                <div className="mt-3 space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[#6B6358] tabular-nums">
                    <span>Subject progress</span>
                    <span className="font-semibold text-[#2B2B2B]">{sub.completionPct}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#EFE6D8] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#E78733]"
                      style={{ width: `${sub.completionPct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Concept Search Matches */}
      {query.trim().length > 0 && (
        <Card className="overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E8DFCF] bg-[#FDF9F2]">
            <h2 className="text-[15px] font-bold text-[#2B2B2B]">
              Concept Timestamp Matches ({conceptMatches.length})
            </h2>
            <p className="text-xs text-[#6B6358] mt-0.5">
              Select any result to open the classroom recording directly at that timestamp
            </p>
          </div>

          {conceptMatches.length === 0 ? (
            <EmptyState
              title={`No concept timestamps matched “${query}”`}
              description="Try a broader concept keyword such as Deadlock, TCP, Parsing, Dynamic Programming, or AVL."
            />
          ) : (
            <div className="divide-y divide-[#E8DFCF]">
              {conceptMatches.map((m) => (
                <div
                  key={m.conceptId}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F7F1E7]/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs text-[#6B6358]">
                      <span className="font-semibold text-[#A85314]">{m.lecture.courseCode}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{m.lecture.courseName}</span>
                      {m.lecture.moduleName && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{m.lecture.moduleName}</span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-[#2B2B2B]">{m.concept}</h3>
                    <p className="mt-1 text-xs text-[#6B6358] leading-relaxed">{m.summary}</p>
                  </div>
                  <Button
                    onClick={() => openLectureAt(m.lecture, m.timestampSec)}
                    className="shrink-0 text-xs"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span className="tabular-nums">Jump to {formatDuration(m.timestampSec)}</span>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Recordings Grouped by Subject */}
      {groupedSubjectSections.length === 0 ? (
        <Card>
          <EmptyState
            title="No Impartus recordings match these filters"
            description="Clear the concept search or switch back to All Semesters and All Subjects."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setQuery('');
                  setSemesterFilter('all');
                  setImpartusSubjectFilter('All');
                }}
              >
                Reset Filters
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-8">
          {groupedSubjectSections.map((group) => (
            <section
              key={group.courseCode}
              aria-label={`${group.courseCode} ${group.courseName} recordings`}
              className="space-y-4"
            >
              {/* Subject Section Header */}
              <div className="rounded-2xl bg-[#FFFCF7] border border-[#E8DFCF] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#A85314] tabular-nums">
                    {group.courseCode} · Semester {group.semester} · {group.room} ·{' '}
                    {group.lectures.length}{' '}
                    {group.lectures.length === 1 ? 'Recording' : 'Recordings'}
                  </div>
                  <h2 className="mt-0.5 text-lg font-bold text-[#2B2B2B] leading-snug">
                    {group.courseName}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B6358] tabular-nums">
                    {group.faculty} · {Math.round(group.totalDurationSec / 60)} mins total ·{' '}
                    {group.completionPct}% watched
                  </p>
                </div>

                {impartusSubjectFilter === 'All' ? (
                  <Button
                    variant="secondary"
                    className="min-h-[38px] px-3.5 text-xs shrink-0"
                    onClick={() => setImpartusSubjectFilter(group.courseCode)}
                  >
                    <span>Focus Subject</span>
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    className="min-h-[38px] px-3.5 text-xs shrink-0"
                    onClick={() => setImpartusSubjectFilter('All')}
                  >
                    <span>View All Subjects</span>
                  </Button>
                )}
              </div>

              {/* Subject's Lecture Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {group.lectures.map((lec) => {
                  const pct = Math.round((lec.watchedSec / lec.durationSec) * 100);
                  return (
                    <Card
                      key={lec.id}
                      interactive
                      className="overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        {/* 16:9 Lecture Capture Thumbnail */}
                        <button
                          type="button"
                          onClick={() => openLectureAt(lec)}
                          aria-label={`Play ${lec.title}`}
                          className="mit-lecture-stage relative w-full aspect-[16/7.5] p-5 flex flex-col justify-between text-left group cursor-pointer"
                        >
                          <div className="flex items-center justify-between text-xs text-[#E8DFCF]">
                            <span className="font-semibold tracking-wide truncate pr-2">
                              {lec.courseCode} · {lec.room}
                            </span>
                            <span className="tabular-nums font-medium bg-[#1A1714]/70 px-2.5 py-1 rounded-lg shrink-0">
                              {formatDuration(lec.durationSec)}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-4 my-auto py-2">
                            <div className="min-w-0">
                              <div className="text-[11px] text-[#E78733] font-semibold truncate">
                                {lec.moduleName ?? 'Impartus Classroom Capture'}
                              </div>
                              <div className="mt-1 text-base font-bold text-[#FFFCF7] leading-snug line-clamp-2 max-w-md">
                                {lec.title}
                              </div>
                            </div>
                            <span className="w-12 h-12 rounded-2xl bg-[#FFFCF7]/95 text-[#B95A16] flex items-center justify-center shrink-0 shadow-lg group-hover:scale-105 transition-transform">
                              <Play className="w-5 h-5 fill-current ml-0.5" />
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] text-[#D8CFC2] tabular-nums">
                              <span>{lec.faculty}</span>
                              <span>{pct > 0 ? `${pct}% watched` : 'Unwatched'}</span>
                            </div>
                            <div className="h-1 w-full rounded-full bg-[#FFFCF7]/20 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#E78733]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </button>

                        {/* Metadata & Indexed Concepts */}
                        <div className="p-5 space-y-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B6358]">
                            <span className="inline-flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5 text-[#C96B25] shrink-0" />
                              <span>
                                Recorded {lec.recordedDate} ·{' '}
                                <span className="tabular-nums">{lec.views} views</span>
                              </span>
                            </span>
                            {lec.status === 'Pending' && (
                              <StatusText tone="warning" label="Pending Review" />
                            )}
                          </div>

                          <div className="space-y-2">
                            <div className="text-xs font-semibold text-[#6B6358]">
                              Indexed Concept Timestamps
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {lec.concepts.map((cm) => (
                                <button
                                  key={cm.id}
                                  type="button"
                                  onClick={() => openLectureAt(lec, cm.timestampSec)}
                                  className="min-h-[36px] px-3 py-1 rounded-lg bg-[#F7F1E7] border border-[#E8DFCF] text-xs text-[#2B2B2B] hover:border-[#E78733] hover:text-[#A85314] transition-colors flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Clock className="w-3 h-3 text-[#C96B25] shrink-0" />
                                  <span className="font-semibold tabular-nums">
                                    {formatDuration(cm.timestampSec)}
                                  </span>
                                  <span className="truncate max-w-[180px]">{cm.concept}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="px-5 py-3.5 border-t border-[#E8DFCF] bg-[#FDF9F2] flex items-center justify-between gap-4">
                        <span className="text-xs text-[#6B6358] tabular-nums">
                          {lec.concepts.length} searchable chapters
                        </span>
                        <Button
                          variant="secondary"
                          className="min-h-[38px] px-3.5 text-xs"
                          onClick={() => openLectureAt(lec)}
                        >
                          <Play className="w-3.5 h-3.5 text-[#C96B25]" />
                          <span>
                            {pct > 0 && pct < 100 ? 'Resume Lecture' : 'Watch Recording'}
                          </span>
                        </Button>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Studio Dual-Pane Lecture Player Modal */}
      <Modal
        open={Boolean(activeLecture)}
        onClose={closePlayer}
        title={activeLecture?.title ?? ''}
        subtitle={
          activeLecture
            ? `${activeLecture.courseCode} · ${activeLecture.courseName}${
                activeLecture.moduleName ? ` · ${activeLecture.moduleName}` : ''
              } · ${activeLecture.room}`
            : undefined
        }
        maxWidth="max-w-4xl"
      >
        {activeLecture && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="mit-lecture-stage rounded-2xl text-[#FFFCF7] p-6 space-y-6">
                <div className="flex items-center justify-between text-xs text-[#D8CFC2]">
                  <span>Impartus Studio · {activeLecture.room}</span>
                  <span className="tabular-nums font-semibold">
                    {formatDuration(currentSec)} / {formatDuration(activeLecture.durationSec)}
                  </span>
                </div>

                <div className="py-6 text-center space-y-2.5">
                  <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#E78733]/20 text-[#E78733]">
                    <Video className="w-7 h-7" />
                  </div>
                  <p className="text-base font-bold text-[#FFFCF7]">
                    {activeLecture.courseCode} · {activeLecture.courseName}
                  </p>
                  <p className="text-xs text-[#D8CFC2] max-w-md mx-auto leading-relaxed">
                    {(() => {
                      const currentConcept = [...activeLecture.concepts]
                        .reverse()
                        .find((c) => c.timestampSec <= currentSec);
                      return currentConcept
                        ? `Current Chapter: ${currentConcept.concept} — ${currentConcept.summary}`
                        : 'Dual-feed classroom blackboard and slide projection active.';
                    })()}
                  </p>
                </div>

                <div className="space-y-3">
                  <label htmlFor="lecture-scrubber" className="sr-only">
                    Seek lecture timestamp
                  </label>
                  <input
                    id="lecture-scrubber"
                    type="range"
                    min={0}
                    max={activeLecture.durationSec}
                    value={currentSec}
                    onChange={(e) => setCurrentSec(Number(e.target.value))}
                    className="w-full accent-[#E78733] cursor-pointer"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      onClick={() => setIsPlaying((p) => !p)}
                      className="min-h-[38px] px-4 text-xs"
                    >
                      {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      <span>{isPlaying ? 'Pause' : 'Play'}</span>
                    </Button>
                    <div className="flex items-center gap-1 bg-[#1A1714]/70 p-1 rounded-xl">
                      {PLAYBACK_SPEEDS.map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setPlaybackSpeed(spd)}
                          className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold tabular-nums cursor-pointer ${
                            playbackSpeed === spd
                              ? 'bg-[#E78733] text-[#1D1916]'
                              : 'text-[#D8CFC2] hover:text-[#FFFCF7]'
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <p className="text-xs text-[#6B6358]">
                Playback progress is saved automatically when you close this window.
              </p>
            </div>

            <div className="lg:col-span-5">
              <h3 className="text-xs font-bold text-[#6B6358] uppercase tracking-wider mb-2.5">
                Concept Chapters
              </h3>
              <div className="divide-y divide-[#E8DFCF] border border-[#E8DFCF] rounded-2xl overflow-hidden">
                {activeLecture.concepts.map((cm) => {
                  const isNear = Math.abs(currentSec - cm.timestampSec) < 90;
                  return (
                    <button
                      key={cm.id}
                      type="button"
                      onClick={() => {
                        setCurrentSec(cm.timestampSec);
                        setIsPlaying(true);
                      }}
                      className={`w-full text-left px-4 py-3.5 flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                        isNear ? 'bg-[#F4E9DA]' : 'bg-[#FFFCF7] hover:bg-[#F7F1E7]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#2B2B2B] leading-snug">
                          {cm.concept}
                        </div>
                        <div className="text-xs text-[#6B6358] mt-1 leading-relaxed">
                          {cm.summary}
                        </div>
                      </div>
                      <span className="text-xs font-bold text-[#A85314] tabular-nums shrink-0 pt-0.5">
                        {formatDuration(cm.timestampSec)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Teacher Upload Lecture Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Impartus Classroom Lecture"
        subtitle="Organize the recording under its subject and module with searchable concept timestamps"
      >
        <form onSubmit={handleUploadLecture} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField
              id="up-lec-course"
              label="Subject"
              value={upCourse}
              onChange={(e) => setUpCourse(e.target.value)}
            >
              <option value="CSE 3153">CSE 3153 · Operating Systems</option>
              <option value="CSE 3152">CSE 3152 · Computer Networks</option>
              <option value="CSE 3151">CSE 3151 · Compiler Design</option>
              <option value="CSE 3154">CSE 3154 · Software Engineering</option>
              <option value="HUM 3051">HUM 3051 · Engineering Economics</option>
            </SelectField>
            <InputField
              id="up-lec-room"
              label="Classroom"
              value={upRoom}
              onChange={(e) => setUpRoom(e.target.value)}
            />
          </div>
          <InputField
            id="up-lec-module"
            label="Syllabus Module"
            placeholder="e.g. Module 4 · File Systems & Disk Scheduling"
            value={upModule}
            onChange={(e) => setUpModule(e.target.value)}
          />
          <InputField
            id="up-lec-title"
            label="Lecture Title"
            placeholder="e.g. Disk Scheduling & Unix i-node File Allocation"
            value={upTitle}
            onChange={(e) => setUpTitle(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <InputField
                id="up-c1"
                label="Concept Marker 1"
                placeholder="e.g. SSTF vs C-LOOK Disk Scheduling"
                value={upConcept1}
                onChange={(e) => setUpConcept1(e.target.value)}
              />
            </div>
            <InputField
              id="up-t1"
              label="Timestamp (MM:SS)"
              value={upConcept1Time}
              onChange={(e) => setUpConcept1Time(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <InputField
                id="up-c2"
                label="Concept Marker 2"
                placeholder="e.g. Multi-level Indexed Allocation"
                value={upConcept2}
                onChange={(e) => setUpConcept2(e.target.value)}
              />
            </div>
            <InputField
              id="up-t2"
              label="Timestamp (MM:SS)"
              value={upConcept2Time}
              onChange={(e) => setUpConcept2Time(e.target.value)}
            />
          </div>
          <div className="pt-2 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <Plus className="w-4 h-4" />
              <span>Submit Recording</span>
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
