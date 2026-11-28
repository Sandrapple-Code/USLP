import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  Download,
  Eye,
  FileText,
  Plus,
  Save,
  Search,
  UserPlus,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { STUDENT_SEMESTER_RECORDS, WEEKLY_TIMETABLE } from '../data/mockAcademicData';
import type { DetailedSubjectMark, StudyMaterial, UserRole } from '../types/academic';
import { downloadSemesterGradeSheet, downloadStudyMaterialFile } from '../utils/academicDownloads';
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

const DAYS: Array<'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat'> = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
];

function computeAttendanceBuffer(attended: number, total: number, minPct: number) {
  if (total === 0) return { pct: 100, note: 'No classes held yet', tone: 'neutral' as const };
  const pct = (attended / total) * 100;
  const ratio = minPct / 100;
  if (pct >= minPct) {
    const canMiss = Math.floor(attended / ratio - total);
    return {
      pct: Math.round(pct * 10) / 10,
      note: canMiss > 0 ? `Can miss ${canMiss} class${canMiss === 1 ? '' : 'es'}` : 'On exact threshold',
      tone: pct >= minPct + 5 ? ('success' as const) : ('warning' as const),
    };
  }
  const mustAttend = Math.ceil((ratio * total - attended) / (1 - ratio));
  return {
    pct: Math.round(pct * 10) / 10,
    note: `Attend next ${mustAttend} class${mustAttend === 1 ? '' : 'es'}`,
    tone: 'error' as const,
  };
}

export function SlcmPage() {
  const { role } = useAcademic();

  if (role === 'student') return <StudentSlcmView />;
  if (role === 'teacher') return <TeacherSlcmView />;
  return <AdminSlcmView />;
}

function StudentSlcmView() {
  const { courses, studyMaterials, systemConfig, profile, showToast, navigate } = useAcademic();
  const [tab, setTab] = useState<'grades' | 'attendance' | 'timetable'>('grades');
  const [selectedSemester, setSelectedSemester] = useState<number>(5);
  const [selectedDay, setSelectedDay] = useState<'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat'>('Mon');
  const [inspectedSubject, setInspectedSubject] = useState<DetailedSubjectMark | null>(null);
  const [readingMaterial, setReadingMaterial] = useState<StudyMaterial | null>(null);

  // Merge live Sem 5 course updates (attendance/internal/midSem) into STUDENT_SEMESTER_RECORDS
  const semesterRecords = useMemo(() => {
    const liveSem5Map = new Map(
      courses
        .filter((c) => c.branch === 'CSE' && c.semester === 5)
        .map((c) => [c.code, c])
    );

    return STUDENT_SEMESTER_RECORDS.map((record) => {
      if (record.semester !== 5) return record;
      return {
        ...record,
        subjects: record.subjects.map((sub) => {
          const live = liveSem5Map.get(sub.code);
          if (!live) return sub;
          return {
            ...sub,
            attended: live.attended,
            totalClasses: live.totalClasses,
            midSem: live.midSem,
            internal: live.internal,
            grade: live.predictedGrade,
          };
        }),
      };
    });
  }, [courses]);

  const activeRecord = useMemo(
    () => semesterRecords.find((r) => r.semester === selectedSemester) ?? semesterRecords[0],
    [semesterRecords, selectedSemester]
  );

  const semesterAttendanceSummary = useMemo(() => {
    const attended = activeRecord.subjects.reduce((s, sub) => s + sub.attended, 0);
    const total = activeRecord.subjects.reduce((s, sub) => s + sub.totalClasses, 0);
    const pct = total > 0 ? Math.round((attended / total) * 1000) / 10 : 100;
    return { attended, total, pct };
  }, [activeRecord]);

  const linkedMaterials = useMemo(() => {
    if (!inspectedSubject) return [];
    return studyMaterials.filter(
      (m) => m.courseCode === inspectedSubject.code || (m.semester === inspectedSubject.semester && m.courseName === inspectedSubject.name)
    );
  }, [inspectedSubject, studyMaterials]);

  const daySlots = useMemo(
    () => WEEKLY_TIMETABLE.filter((s) => s.day === selectedDay),
    [selectedDay]
  );

  const handleDownloadGradeSheet = () => {
    downloadSemesterGradeSheet(activeRecord, profile);
    showToast(`Downloaded ${activeRecord.label} Statement of Marks (${activeRecord.term}).`);
  };

  const handleDownloadMaterial = (mat: StudyMaterial) => {
    downloadStudyMaterialFile(mat);
    showToast(`Downloaded ${mat.courseCode} · ${mat.title}.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Student Lifecycle Management · MIT Manipal"
        title="Academic Records, Past Semesters & Timetable"
        subtitle="Inspect detailed subject-wise marks, component scores, attendance history across Semesters 1–5, and your current AB-5 timetable"
        actions={
          <Button variant="secondary" onClick={handleDownloadGradeSheet}>
            <Download className="w-4 h-4" />
            <span>Download {activeRecord.shortLabel} Grade Sheet</span>
          </Button>
        }
      />

      {/* Top Controls Row: Section Tabs + Semester Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="SLCM sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFE6D8] border border-[#E8DFCF] w-fit"
        >
          {(
            [
              { id: 'grades', label: 'Marks & Transcript' },
              { id: 'attendance', label: 'Attendance Register' },
              { id: 'timetable', label: 'Weekly Timetable' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              role="tab"
              type="button"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-[#FFFCF7] text-[#2B2B2B] shadow-xs'
                  : 'text-[#6B6358] hover:text-[#2B2B2B]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab !== 'timetable' && (
          <div
            role="group"
            aria-label="Select attended semester"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFE6D8] border border-[#E8DFCF] w-fit"
          >
            {semesterRecords.map((rec) => {
              const isSelected = rec.semester === selectedSemester;
              return (
                <button
                  key={rec.semester}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedSemester(rec.semester)}
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#B95A16] text-[#FFFCF7] shadow-xs'
                      : 'text-[#6B6358] hover:text-[#2B2B2B]'
                  }`}
                >
                  {rec.semester === 5 ? 'Sem 5 (Current)' : rec.shortLabel}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {tab === 'grades' && (
        <div className="space-y-6">
          {/* Interactive Semester-Wise Transcript Strip */}
          <Card className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-[#2B2B2B]">
                  All Attended Semesters · Transcript Overview
                </h2>
                <p className="text-xs text-[#6B6358] mt-0.5">
                  Select any semester below to inspect complete subject-level internal, Mid-Sem, and End-Sem marks
                </p>
              </div>
              <span className="text-xs font-semibold text-[#6B6358] tabular-nums">
                86 Credits Completed · 20 In Progress
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {[...semesterRecords].reverse().map((sem) => {
                const isSelected = sem.semester === selectedSemester;
                return (
                  <button
                    key={sem.semester}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedSemester(sem.semester)}
                    className={`text-left rounded-xl p-4 border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#FDF6EC] border-[#E78733] shadow-[0_6px_18px_-8px_rgba(201,107,37,0.35)]'
                        : 'bg-[#F7F1E7] border-[#E8DFCF] hover:border-[#D6C3A8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          isSelected ? 'text-[#A85314]' : 'text-[#6B6358]'
                        }`}
                      >
                        {sem.shortLabel}
                      </span>
                      <span className="text-[11px] text-[#6B6358]">
                        {sem.status === 'Ongoing' ? 'Current' : 'Cleared'}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xl font-bold text-[#2B2B2B] tabular-nums">
                      {sem.gpa.toFixed(2)}{' '}
                      <span className="text-xs font-semibold text-[#6B6358]">
                        {sem.status === 'Ongoing' ? 'Est. GPA' : 'SGPA'}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-[#6B6358] tabular-nums">
                      CGPA {sem.cgpa.toFixed(2)} · {sem.creditsRegistered} Cr
                    </div>
                    <div className="mt-1 text-[11px] text-[#6B6358] truncate">{sem.term}</div>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Detailed Marks Register for Active Semester */}
          <Card className="overflow-hidden">
            <div className="px-6 py-5 border-b border-[#E8DFCF] bg-[#FDF9F2] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-[#A85314]">
                  {activeRecord.term} · {activeRecord.cycle}
                </div>
                <h2 className="text-base font-bold text-[#2B2B2B] mt-0.5">
                  {activeRecord.label} — Detailed Statement of Marks
                </h2>
                <p className="text-xs text-[#6B6358] mt-1">
                  {activeRecord.standing} ·{' '}
                  {activeRecord.status === 'Completed'
                    ? `Published ${activeRecord.resultDate}`
                    : 'Mid-Sem (30) + CIA (20) locked; End-Sem (50) upcoming'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-6 text-xs tabular-nums">
                <div>
                  <div className="text-[#6B6358]">
                    {activeRecord.status === 'Ongoing' ? 'Projected SGPA' : 'Semester GPA'}
                  </div>
                  <div className="text-lg font-bold text-[#2B2B2B]">
                    {activeRecord.gpa.toFixed(2)}
                  </div>
                </div>
                <div className="h-8 w-px bg-[#E8DFCF]" aria-hidden="true" />
                <div>
                  <div className="text-[#6B6358]">Cumulative CGPA</div>
                  <div className="text-lg font-bold text-[#A85314]">
                    {activeRecord.cgpa.toFixed(2)}
                  </div>
                </div>
                <div className="h-8 w-px bg-[#E8DFCF]" aria-hidden="true" />
                <div>
                  <div className="text-[#6B6358]">Credits</div>
                  <div className="text-lg font-bold text-[#2B2B2B]">
                    {activeRecord.status === 'Completed'
                      ? `${activeRecord.creditsEarned}/${activeRecord.creditsRegistered}`
                      : `${activeRecord.creditsRegistered} Reg.`}
                  </div>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E8DFCF] text-xs font-semibold text-[#6B6358] bg-[#F7F1E7]/50">
                    <th className="py-3 px-6">Subject</th>
                    <th className="py-3 px-3 text-right">Cr</th>
                    <th className="py-3 px-3 text-right">Att. %</th>
                    <th className="py-3 px-3 text-right">CIA / 20</th>
                    <th className="py-3 px-3 text-right">Mid-Sem / 30</th>
                    <th className="py-3 px-3 text-right">End-Sem / 50</th>
                    <th className="py-3 px-3 text-right">
                      {activeRecord.status === 'Completed' ? 'Total / 100' : 'Int. / 50'}
                    </th>
                    <th className="py-3 px-3 text-right">Grade</th>
                    <th className="py-3 px-6 text-right">Breakdown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DFCF] text-sm">
                  {activeRecord.subjects.map((sub) => {
                    const attPct =
                      sub.totalClasses > 0
                        ? Math.round((sub.attended / sub.totalClasses) * 1000) / 10
                        : 100;
                    const internalTotal = sub.midSem + sub.internal;
                    const hasLinkedMaterial = studyMaterials.some(
                      (m) => m.courseCode === sub.code
                    );

                    return (
                      <tr key={sub.id} className="hover:bg-[#F7F1E7]/45 transition-colors">
                        <td className="py-3.5 px-6">
                          <div className="font-semibold text-[#2B2B2B] flex items-center gap-2">
                            <span>{sub.code}</span>
                            <span className="text-[11px] font-medium text-[#6B6358]">
                              · {sub.type}
                            </span>
                          </div>
                          <div className="text-xs text-[#6B6358] mt-0.5">{sub.name}</div>
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-[#6B6358]">
                          {sub.credits}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-xs font-semibold">
                          <span
                            className={
                              attPct < systemConfig.minAttendancePct
                                ? 'text-[#A6352B]'
                                : attPct < 80
                                ? 'text-[#9A6F1C]'
                                : 'text-[#2D6E44]'
                            }
                          >
                            {attPct}%
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums">
                          <div className="font-medium text-[#2B2B2B]">{sub.internal}</div>
                          <div className="text-[11px] text-[#6B6358]">
                            Q1 {sub.quiz1} · Q2 {sub.quiz2} · A {sub.assignments}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-[#2B2B2B]">
                          {sub.midSem}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-[#2B2B2B]">
                          {sub.endSem !== null ? (
                            sub.endSem
                          ) : (
                            <span className="text-xs text-[#6B6358]">Scheduled</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums font-bold text-[#2B2B2B]">
                          {sub.totalMarks !== null ? sub.totalMarks : internalTotal}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums">
                          <div className="font-bold text-[#A85314]">{sub.grade}</div>
                          <div className="text-[11px] text-[#6B6358]">GP {sub.gradePoints}</div>
                        </td>
                        <td className="py-3.5 px-6 text-right">
                          <Button
                            variant="secondary"
                            className="min-h-[38px] px-3 text-xs"
                            onClick={() => setInspectedSubject(sub)}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{hasLinkedMaterial ? 'Marks & Notes' : 'Details'}</span>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'attendance' && (
        <Card className="overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E8DFCF] bg-[#FDF9F2] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-bold text-[#2B2B2B]">
                {activeRecord.label} · {activeRecord.term} Attendance
              </h2>
              <p className="text-xs text-[#6B6358] mt-0.5">
                {activeRecord.status === 'Ongoing'
                  ? `Minimum ${systemConfig.minAttendancePct}% attendance is mandatory per subject to avoid DT (Detained) status.`
                  : 'Final locked attendance register verified prior to End-Semester examination hall tickets.'}
              </p>
            </div>
            <span className="text-xs font-semibold text-[#2B2B2B] tabular-nums">
              Overall {semesterAttendanceSummary.pct}% ({semesterAttendanceSummary.attended}/
              {semesterAttendanceSummary.total} classes)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E8DFCF] text-xs font-semibold text-[#6B6358] bg-[#F7F1E7]/50">
                  <th className="py-3 px-6">Course</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Faculty</th>
                  <th className="py-3 px-4 text-right">Attended</th>
                  <th className="py-3 px-4 w-[180px]">Standing</th>
                  <th className="py-3 px-6">
                    {activeRecord.status === 'Ongoing' ? 'Action Needed' : 'Exam Eligibility'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFCF] text-sm">
                {activeRecord.subjects.map((sub) => {
                  const info = computeAttendanceBuffer(
                    sub.attended,
                    sub.totalClasses,
                    systemConfig.minAttendancePct
                  );
                  const barColor =
                    info.tone === 'error'
                      ? '#C0453A'
                      : info.tone === 'warning'
                      ? '#D9A441'
                      : '#3E8E5A';
                  return (
                    <tr key={sub.id} className="hover:bg-[#F7F1E7]/45 transition-colors">
                      <td className="py-3.5 px-6">
                        <div className="font-semibold text-[#2B2B2B]">{sub.code}</div>
                        <div className="text-xs text-[#6B6358]">{sub.name}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#6B6358]">{sub.type}</td>
                      <td className="py-3.5 px-4 text-xs text-[#6B6358]">{sub.faculty}</td>
                      <td className="py-3.5 px-4 text-right tabular-nums text-[#2B2B2B] font-medium">
                        {sub.attended} / {sub.totalClasses}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="h-1.5 flex-1 rounded-full bg-[#EFE6D8] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, info.pct)}%`,
                                backgroundColor: barColor,
                              }}
                            />
                          </div>
                          <span className="w-12 text-right tabular-nums font-bold text-xs text-[#2B2B2B]">
                            {info.pct}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-6">
                        {activeRecord.status === 'Ongoing' ? (
                          <StatusText tone={info.tone} label={info.note} />
                        ) : (
                          <StatusText tone="success" label="Cleared · Hall Ticket Issued" />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'timetable' && (
        <Card className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-bold text-[#2B2B2B] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#C96B25]" />
                <span>B.Tech CSE · Section B Weekly Timetable (Sem 5)</span>
              </h2>
              <p className="text-xs text-[#6B6358] mt-0.5">
                Academic Block 5 (AB-5) and New Lecture Hall (NLH) room schedule
              </p>
            </div>
            <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-[#EFE6D8]">
              {DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDay(d)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    selectedDay === d
                      ? 'bg-[#FFFCF7] text-[#2B2B2B] shadow-xs'
                      : 'text-[#6B6358] hover:text-[#2B2B2B]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[#E8DFCF]">
            {daySlots.map((slot) => (
              <div
                key={slot.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start sm:items-center gap-4">
                  <div className="w-[128px] shrink-0 text-sm font-semibold text-[#A85314] tabular-nums">
                    {slot.time}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#2B2B2B]">
                      {slot.courseCode} · {slot.courseName}
                    </div>
                    <div className="text-xs text-[#6B6358] mt-0.5">
                      {slot.faculty} · {slot.type}
                    </div>
                  </div>
                </div>
                <div className="text-xs font-semibold text-[#2B2B2B] sm:text-right shrink-0">
                  {slot.room}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Detailed Subject Marks & Linked Materials Modal */}
      <Modal
        open={Boolean(inspectedSubject)}
        onClose={() => setInspectedSubject(null)}
        title={inspectedSubject ? `${inspectedSubject.code} · ${inspectedSubject.name}` : ''}
        subtitle={
          inspectedSubject
            ? `Semester ${inspectedSubject.semester} · ${inspectedSubject.faculty} · ${inspectedSubject.room} · ${inspectedSubject.credits} Credits`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {inspectedSubject && (
          <div className="space-y-6">
            {/* Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-[#F7F1E7] border border-[#E8DFCF] p-3.5">
                <div className="text-[11px] font-medium text-[#6B6358]">
                  {inspectedSubject.totalMarks !== null ? 'Final Score' : 'Internal Total'}
                </div>
                <div className="mt-1 text-xl font-bold text-[#2B2B2B] tabular-nums">
                  {inspectedSubject.totalMarks !== null
                    ? `${inspectedSubject.totalMarks} / 100`
                    : `${inspectedSubject.midSem + inspectedSubject.internal} / 50`}
                </div>
              </div>
              <div className="rounded-xl bg-[#F7F1E7] border border-[#E8DFCF] p-3.5">
                <div className="text-[11px] font-medium text-[#6B6358]">Letter Grade</div>
                <div className="mt-1 text-xl font-bold text-[#A85314] tabular-nums">
                  {inspectedSubject.grade}{' '}
                  <span className="text-xs font-semibold text-[#6B6358]">
                    ({inspectedSubject.gradePoints} GP)
                  </span>
                </div>
              </div>
              <div className="rounded-xl bg-[#F7F1E7] border border-[#E8DFCF] p-3.5">
                <div className="text-[11px] font-medium text-[#6B6358]">Credit Points</div>
                <div className="mt-1 text-xl font-bold text-[#2B2B2B] tabular-nums">
                  {inspectedSubject.credits * inspectedSubject.gradePoints}
                  <span className="text-xs font-medium text-[#6B6358]">
                    {' '}
                    / {inspectedSubject.credits * 10}
                  </span>
                </div>
              </div>
              <div className="rounded-xl bg-[#F7F1E7] border border-[#E8DFCF] p-3.5">
                <div className="text-[11px] font-medium text-[#6B6358]">Attendance</div>
                <div className="mt-1 text-xl font-bold text-[#2B2B2B] tabular-nums">
                  {Math.round((inspectedSubject.attended / Math.max(1, inspectedSubject.totalClasses)) * 1000) / 10}%
                </div>
                <div className="text-[11px] text-[#6B6358] tabular-nums">
                  {inspectedSubject.attended} / {inspectedSubject.totalClasses} classes
                </div>
              </div>
            </div>

            {/* Component-wise Breakdown */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#6B6358]">
                Component-Wise Marks Breakdown
              </h3>
              <div className="rounded-xl border border-[#E8DFCF] divide-y divide-[#E8DFCF] overflow-hidden">
                {[
                  { label: 'Quiz 1 (Continuous Internal)', score: inspectedSubject.quiz1, max: 5 },
                  { label: 'Quiz 2 (Continuous Internal)', score: inspectedSubject.quiz2, max: 5 },
                  {
                    label:
                      inspectedSubject.type === 'Lab'
                        ? 'Weekly Lab Evaluation & Viva'
                        : 'Assignments & Tutorials',
                    score: inspectedSubject.assignments,
                    max: 10,
                  },
                  {
                    label: 'Mid-Semester Examination',
                    score: inspectedSubject.midSem,
                    max: 30,
                  },
                  {
                    label: 'End-Semester Examination',
                    score: inspectedSubject.endSem,
                    max: 50,
                  },
                ].map((row) => {
                  const pct = row.score !== null ? Math.min(100, (row.score / row.max) * 100) : 0;
                  return (
                    <div
                      key={row.label}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#FFFCF7]"
                    >
                      <span className="text-sm font-medium text-[#2B2B2B]">{row.label}</span>
                      <div className="flex items-center gap-3 sm:w-[220px]">
                        <div className="h-1.5 flex-1 rounded-full bg-[#EFE6D8] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#E78733]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-20 text-right text-sm font-semibold text-[#2B2B2B] tabular-nums">
                          {row.score !== null ? `${row.score} / ${row.max}` : 'Upcoming'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Faculty Remarks */}
            <div className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-4">
              <div className="text-xs font-semibold text-[#6B6358]">Faculty Evaluation Note</div>
              <p className="mt-1 text-sm text-[#2B2B2B] leading-relaxed">
                {inspectedSubject.remarks}
              </p>
            </div>

            {/* Linked Archived Course Materials */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[#6B6358] flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#C96B25]" />
                  <span>Course Materials & Study Notes</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setInspectedSubject(null);
                    navigate('lms');
                  }}
                  className="text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
                >
                  Open Full LMS Archive
                </button>
              </div>
              {linkedMaterials.length === 0 ? (
                <div className="rounded-xl border border-[#E8DFCF] px-4 py-3 text-xs text-[#6B6358]">
                  Additional syllabus handouts for {inspectedSubject.code} can be accessed in the LMS Semester {inspectedSubject.semester} archive.
                </div>
              ) : (
                <div className="divide-y divide-[#E8DFCF] rounded-xl border border-[#E8DFCF] overflow-hidden">
                  {linkedMaterials.map((mat) => (
                    <div
                      key={mat.id}
                      className="p-3.5 bg-[#FFFCF7] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-[#6B6358] tabular-nums">
                          {mat.type} · {mat.pages} pages · Updated {mat.updatedAt}
                        </div>
                        <div className="text-sm font-semibold text-[#2B2B2B] mt-0.5">
                          {mat.title}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="secondary"
                          className="min-h-[38px] px-3 text-xs"
                          onClick={() => setReadingMaterial(mat)}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Read Notes</span>
                        </Button>
                        <Button
                          className="min-h-[38px] px-3 text-xs"
                          onClick={() => handleDownloadMaterial(mat)}
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Material Reader Modal (opened directly from Subject Details) */}
      <Modal
        open={Boolean(readingMaterial)}
        onClose={() => setReadingMaterial(null)}
        title={readingMaterial ? `${readingMaterial.courseCode} · ${readingMaterial.courseName}` : ''}
        subtitle={
          readingMaterial
            ? `Semester ${readingMaterial.semester} (${readingMaterial.term}) · ${readingMaterial.type} · ${readingMaterial.faculty}`
            : undefined
        }
        maxWidth="max-w-3xl"
      >
        {readingMaterial && (
          <div className="space-y-5">
            <div className="rounded-xl bg-[#FDF9F2] border border-[#DDD1BE] p-5 text-center space-y-1.5">
              <img
                src={OFFICIAL_MAHE_FULL_LOGO}
                alt="Manipal Academy of Higher Education"
                referrerPolicy="no-referrer"
                className="h-12 w-auto mx-auto object-contain mix-blend-multiply"
              />
              <div className="text-sm font-bold text-[#2B2B2B] pt-1">{readingMaterial.title}</div>
              <div className="text-xs text-[#6B6358] tabular-nums">
                {readingMaterial.courseCode} · Semester {readingMaterial.semester} ·{' '}
                {readingMaterial.pages} pages · {readingMaterial.faculty}
              </div>
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-[#6B6358] mb-2">
                Key Topics Covered
              </div>
              <div className="text-xs text-[#2B2B2B] leading-relaxed">
                {readingMaterial.keyTopics.join(' · ')}
              </div>
            </div>

            <div className="space-y-4">
              {readingMaterial.contentSections.map((sec, idx) => (
                <div key={idx} className="space-y-1.5">
                  <h3 className="text-sm font-bold text-[#2B2B2B]">{sec.heading}</h3>
                  <p className="text-sm text-[#2B2B2B]/90 leading-relaxed">{sec.body}</p>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-[#E8DFCF] flex items-center justify-between gap-3">
              <span className="text-xs text-[#6B6358]">
                MIT Manipal Archived Academic Handout · {readingMaterial.term}
              </span>
              <Button onClick={() => handleDownloadMaterial(readingMaterial)}>
                <Download className="w-4 h-4" />
                <span>Download Study Pack</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function TeacherSlcmView() {
  const { courses, roster, toggleRosterAttendance, saveAttendanceSession, systemConfig } =
    useAcademic();
  const facultyCourses = useMemo(
    () => courses.filter((c) => c.faculty === 'Dr. Meenakshi Rao'),
    [courses]
  );
  const [selectedCourseCode, setSelectedCourseCode] = useState(
    facultyCourses[0]?.code ?? 'CSE 3153'
  );
  const [searchTerm, setSearchTerm] = useState('');

  const filteredRoster = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter(
      (s) => s.name.toLowerCase().includes(q) || s.regNo.toLowerCase().includes(q)
    );
  }, [roster, searchTerm]);

  const presentCount = roster.filter((r) => r.presentToday).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="SLCM · Faculty Attendance & Classes"
        subtitle="Record daily classroom attendance for your assigned MIT Manipal sections and monitor 75% compliance"
        actions={
          <Button onClick={() => saveAttendanceSession(selectedCourseCode)}>
            <Save className="w-4 h-4" />
            <span>Save Today’s Attendance ({presentCount}/{roster.length})</span>
          </Button>
        }
      />

      <Card className="p-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <SelectField
            id="faculty-course-select"
            label="Select Class Section"
            value={selectedCourseCode}
            onChange={(e) => setSelectedCourseCode(e.target.value)}
          >
            {facultyCourses.map((c) => (
              <option key={c.id} value={c.code}>
                {c.code} · {c.name} ({c.section})
              </option>
            ))}
          </SelectField>

          <InputField
            id="roster-search"
            label="Filter Student Roster"
            placeholder="Search by name or Reg. No..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />

          <div className="text-xs text-[#6B6358] md:text-right pb-2 tabular-nums">
            Present today: <strong className="text-[#2B2B2B]">{presentCount}</strong> · Absent:{' '}
            <strong className="text-[#A6352B]">{roster.length - presentCount}</strong>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E8DFCF] text-xs font-semibold text-[#6B6358] bg-[#F7F1E7]/50">
                <th className="py-3 px-6">Reg. No.</th>
                <th className="py-3 px-4">Student Name</th>
                <th className="py-3 px-4 text-right">CGPA</th>
                <th className="py-3 px-4 text-right">Cumulative Attendance</th>
                <th className="py-3 px-6 text-right">Today’s Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DFCF] text-sm">
              {filteredRoster.map((st) => (
                <tr key={st.id} className="hover:bg-[#F7F1E7]/45 transition-colors">
                  <td className="py-3.5 px-6 tabular-nums font-medium text-[#6B6358]">
                    {st.regNo}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-[#2B2B2B]">{st.name}</div>
                    <div className="text-xs text-[#6B6358]">{st.section} · Sem {st.semester}</div>
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums text-[#2B2B2B]">
                    {st.cgpa.toFixed(2)}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums">
                    <StatusText
                      tone={
                        st.overallAttendance < systemConfig.minAttendancePct
                          ? 'error'
                          : st.overallAttendance < 80
                          ? 'warning'
                          : 'success'
                      }
                      label={`${st.overallAttendance}%`}
                    />
                  </td>
                  <td className="py-3.5 px-6 text-right">
                    <button
                      type="button"
                      onClick={() => toggleRosterAttendance(st.id)}
                      aria-pressed={st.presentToday}
                      className={`min-h-[40px] min-w-[104px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        st.presentToday
                          ? 'bg-[#3E8E5A]/15 text-[#2D6E44] hover:bg-[#3E8E5A]/25'
                          : 'bg-[#C0453A]/15 text-[#A6352B] hover:bg-[#C0453A]/25'
                      }`}
                    >
                      {st.presentToday ? 'Present' : 'Absent'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function AdminSlcmView() {
  const { users, courses, addPlatformUser, updateUserRole, toggleUserStatus, addCourse } =
    useAcademic();
  const [tab, setTab] = useState<'users' | 'courses'>('users');
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');

  const [addUserOpen, setAddUserOpen] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserId, setNewUserId] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('student');
  const [newUserDept, setNewUserDept] = useState('CSE');

  const [addCourseOpen, setAddCourseOpen] = useState(false);
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [courseBranch, setCourseBranch] = useState('CSE');
  const [courseSem, setCourseSem] = useState('5');
  const [courseCredits, setCourseCredits] = useState('4');
  const [courseFaculty, setCourseFaculty] = useState('Dr. Meenakshi Rao');
  const [courseRoom, setCourseRoom] = useState('AB-5 306');

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      const matchesRole = roleFilter === 'all' || u.role === roleFilter;
      const matchesQuery =
        !q ||
        `${u.name} ${u.identifier} ${u.email} ${u.department}`.toLowerCase().includes(q);
      return matchesRole && matchesQuery;
    });
  }, [users, userSearch, roleFilter]);

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserId.trim() || !newUserEmail.trim()) return;
    addPlatformUser({
      name: newUserName.trim(),
      identifier: newUserId.trim(),
      email: newUserEmail.trim(),
      role: newUserRole,
      department: newUserDept,
      status: 'Active',
    });
    setNewUserName('');
    setNewUserId('');
    setNewUserEmail('');
    setAddUserOpen(false);
  };

  const handleCreateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseCode.trim() || !courseName.trim()) return;
    addCourse({
      code: courseCode.trim().toUpperCase(),
      name: courseName.trim(),
      branch: courseBranch,
      semester: Number(courseSem) || 5,
      credits: Number(courseCredits) || 3,
      type: 'Theory',
      faculty: courseFaculty.trim(),
      room: courseRoom.trim(),
      section: 'Sec A',
      enrolledCount: 60,
    });
    setCourseCode('');
    setCourseName('');
    setAddCourseOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="SLCM · User, Role & Course Administration"
        subtitle="Manage MIT Manipal student/faculty directory roles and configure semester course codes"
        actions={
          tab === 'users' ? (
            <Button onClick={() => setAddUserOpen(true)}>
              <UserPlus className="w-4 h-4" />
              <span>Add User</span>
            </Button>
          ) : (
            <Button onClick={() => setAddCourseOpen(true)}>
              <Plus className="w-4 h-4" />
              <span>Add Course Subject</span>
            </Button>
          )
        }
      />

      <div
        role="tablist"
        aria-label="Admin SLCM sections"
        className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFE6D8] border border-[#E8DFCF]"
      >
        <button
          role="tab"
          type="button"
          aria-selected={tab === 'users'}
          onClick={() => setTab('users')}
          className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            tab === 'users' ? 'bg-[#FFFCF7] text-[#2B2B2B] shadow-xs' : 'text-[#6B6358] hover:text-[#2B2B2B]'
          }`}
        >
          Users & Roles ({users.length})
        </button>
        <button
          role="tab"
          type="button"
          aria-selected={tab === 'courses'}
          onClick={() => setTab('courses')}
          className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            tab === 'courses' ? 'bg-[#FFFCF7] text-[#2B2B2B] shadow-xs' : 'text-[#6B6358] hover:text-[#2B2B2B]'
          }`}
        >
          Courses & Subjects ({courses.length})
        </button>
      </div>

      {tab === 'users' && (
        <Card className="overflow-hidden">
          <div className="p-5 border-b border-[#E8DFCF] flex flex-col sm:flex-row gap-4 justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#6B6358] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Search users"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search by name, Reg. No., or department..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#F7F1E7] border border-[#E8DFCF] text-sm text-[#2B2B2B]"
              />
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EFE6D8]">
              {(['all', 'student', 'teacher', 'admin'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                    roleFilter === r
                      ? 'bg-[#FFFCF7] text-[#2B2B2B] shadow-xs'
                      : 'text-[#6B6358] hover:text-[#2B2B2B]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <EmptyState
              title="No matching accounts"
              description="Adjust your search query or role filter to find MIT Manipal users."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E8DFCF] text-xs font-semibold text-[#6B6358] bg-[#F7F1E7]/50">
                    <th className="py-3 px-6">User</th>
                    <th className="py-3 px-4">ID / Reg. No.</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Role Assignment</th>
                    <th className="py-3 px-6 text-right">Account Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DFCF] text-sm">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-[#F7F1E7]/45 transition-colors">
                      <td className="py-3.5 px-6">
                        <div className="font-semibold text-[#2B2B2B]">{u.name}</div>
                        <div className="text-xs text-[#6B6358]">{u.email}</div>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-xs font-medium text-[#6B6358]">
                        {u.identifier}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#2B2B2B]">{u.department}</td>
                      <td className="py-3.5 px-4">
                        <select
                          aria-label={`Change role for ${u.name}`}
                          value={u.role}
                          onChange={(e) => updateUserRole(u.id, e.target.value as UserRole)}
                          className="min-h-[38px] rounded-lg bg-[#FFFCF7] border border-[#E8DFCF] px-2.5 text-xs font-semibold text-[#2B2B2B]"
                        >
                          <option value="student">Student</option>
                          <option value="teacher">Teacher</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => toggleUserStatus(u.id)}
                          className="min-h-[38px] px-3 rounded-lg text-xs font-semibold border border-[#E8DFCF] hover:bg-[#F2E9DB] cursor-pointer"
                        >
                          <StatusText
                            tone={u.status === 'Active' ? 'success' : 'neutral'}
                            label={u.status}
                          />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'courses' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E8DFCF] text-xs font-semibold text-[#6B6358] bg-[#F7F1E7]/50">
                  <th className="py-3 px-6">Course Code & Title</th>
                  <th className="py-3 px-4">Branch · Sem</th>
                  <th className="py-3 px-4">Faculty</th>
                  <th className="py-3 px-4 text-right">Credits</th>
                  <th className="py-3 px-6 text-right">Enrolled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFCF] text-sm">
                {courses.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F7F1E7]/45 transition-colors">
                    <td className="py-3.5 px-6">
                      <div className="font-semibold text-[#2B2B2B]">{c.code}</div>
                      <div className="text-xs text-[#6B6358]">{c.name}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#6B6358] tabular-nums">
                      {c.branch} · Sem {c.semester} · {c.type}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#2B2B2B]">{c.faculty}</td>
                    <td className="py-3.5 px-4 text-right tabular-nums font-medium">{c.credits}</td>
                    <td className="py-3.5 px-6 text-right tabular-nums text-[#6B6358]">
                      {c.enrolledCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add User Modal */}
      <Modal
        open={addUserOpen}
        onClose={() => setAddUserOpen(false)}
        title="Provision MIT Manipal Account"
        subtitle="Create a new Student, Teacher, or Admin profile in the campus directory"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField
              id="new-user-name"
              label="Full Name"
              placeholder="e.g. Aditya Kamath"
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              required
            />
            <InputField
              id="new-user-id"
              label="Registration / Faculty ID"
              placeholder="e.g. 230905240 or MIT-CSE-088"
              value={newUserId}
              onChange={(e) => setNewUserId(e.target.value)}
              required
            />
          </div>
          <InputField
            id="new-user-email"
            label="MAHE Email"
            type="email"
            placeholder="name@learner.manipal.edu"
            value={newUserEmail}
            onChange={(e) => setNewUserEmail(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField
              id="new-user-role"
              label="Role"
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as UserRole)}
            >
              <option value="student">Student</option>
              <option value="teacher">Teacher</option>
              <option value="admin">Admin</option>
            </SelectField>
            <SelectField
              id="new-user-dept"
              label="Department"
              value={newUserDept}
              onChange={(e) => setNewUserDept(e.target.value)}
            >
              <option value="CSE">CSE</option>
              <option value="ECE">ECE</option>
              <option value="ICT">ICT</option>
              <option value="DSE">DSE</option>
              <option value="MEE">Mechanical</option>
              <option value="Mathematics">Mathematics</option>
            </SelectField>
          </div>
          <div className="pt-2 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setAddUserOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">
              <Check className="w-4 h-4" />
              <span>Create Account</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Course Modal */}
      <Modal
        open={addCourseOpen}
        onClose={() => setAddCourseOpen(false)}
        title="Add Course Subject"
        subtitle="Register a new MIT Manipal course code for the active semester"
      >
        <form onSubmit={handleCreateCourse} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <InputField
              id="course-code"
              label="Course Code"
              placeholder="e.g. CSE 3251"
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              required
            />
            <SelectField
              id="course-branch"
              label="Branch"
              value={courseBranch}
              onChange={(e) => setCourseBranch(e.target.value)}
            >
              <option value="CSE">CSE</option>
              <option value="ECE">ECE</option>
              <option value="ICT">ICT</option>
              <option value="DSE">DSE</option>
              <option value="MEE">MEE</option>
            </SelectField>
          </div>
          <InputField
            id="course-name"
            label="Subject Title"
            placeholder="e.g. Distributed Systems"
            value={courseName}
            onChange={(e) => setCourseName(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <InputField
              id="course-sem"
              label="Semester"
              type="number"
              min={1}
              max={8}
              value={courseSem}
              onChange={(e) => setCourseSem(e.target.value)}
            />
            <InputField
              id="course-credits"
              label="Credits"
              type="number"
              min={1}
              max={5}
              value={courseCredits}
              onChange={(e) => setCourseCredits(e.target.value)}
            />
            <InputField
              id="course-room"
              label="Classroom"
              value={courseRoom}
              onChange={(e) => setCourseRoom(e.target.value)}
            />
          </div>
          <InputField
            id="course-faculty"
            label="Assigned Faculty"
            value={courseFaculty}
            onChange={(e) => setCourseFaculty(e.target.value)}
            required
          />
          <div className="pt-2 flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setAddCourseOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Course</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
