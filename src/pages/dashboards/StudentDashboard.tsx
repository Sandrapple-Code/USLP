import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Play,
  Sparkles,
} from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import {
  GPA_HISTORY,
  STUDY_PROGRESS_DATA,
  WEEKLY_TIMETABLE,
  formatDuration,
} from '../../data/mockAcademicData';
import {
  Button,
  Card,
  ChartLegend,
  ProgressRing,
  SectionHeader,
  StatCard,
  StatusText,
} from '../../components/ui/Primitives';

export function StudentDashboard() {
  const { courses, assignments, lectures, activities, navigate, systemConfig, profile } =
    useAcademic();

  const cseSem5Courses = useMemo(
    () => courses.filter((c) => c.branch === 'CSE' && c.semester === 5),
    [courses]
  );

  const attendanceSummary = useMemo(() => {
    const attended = cseSem5Courses.reduce((sum, c) => sum + c.attended, 0);
    const total = cseSem5Courses.reduce((sum, c) => sum + c.totalClasses, 0);
    const pct = total > 0 ? Math.round((attended / total) * 1000) / 10 : 0;
    const belowThreshold = cseSem5Courses.filter(
      (c) =>
        c.totalClasses > 0 && (c.attended / c.totalClasses) * 100 < systemConfig.minAttendancePct
    ).length;
    return { attended, total, pct, belowThreshold };
  }, [cseSem5Courses, systemConfig.minAttendancePct]);

  const attendanceChartData = useMemo(
    () =>
      cseSem5Courses
        .filter((c) => c.type === 'Theory')
        .map((c) => ({
          code: c.code,
          name: c.name,
          pct: c.totalClasses > 0 ? Math.round((c.attended / c.totalClasses) * 1000) / 10 : 0,
        })),
    [cseSem5Courses]
  );

  const sem5Assignments = useMemo(
    () => assignments.filter((a) => (a.semester ?? 5) === 5),
    [assignments]
  );
  const pendingAssignments = sem5Assignments.filter((a) => a.status === 'Pending');
  const completedAssignmentsCount = sem5Assignments.filter((a) => a.status !== 'Pending').length;
  const assignmentCompletionPct = Math.round(
    (completedAssignmentsCount / Math.max(1, sem5Assignments.length)) * 100
  );

  const continueWatching = useMemo(
    () =>
      lectures
        .filter((l) => l.status === 'Approved' && l.watchedSec > 0 && l.watchedSec < l.durationSec)
        .slice(0, 3),
    [lectures]
  );

  const studentActivities = useMemo(
    () => activities.filter((a) => a.roles.includes('student')).slice(0, 5),
    [activities]
  );

  const upcomingExams = [
    {
      code: 'CSE 3153',
      subject: 'Operating Systems',
      type: 'End-Sem',
      date: 'Dec 14, 2026',
      slot: '09:00 AM · AB-5 304',
    },
    {
      code: 'CSE 3152',
      subject: 'Computer Networks',
      type: 'End-Sem',
      date: 'Dec 16, 2026',
      slot: '09:00 AM · AB-5 402',
    },
    {
      code: 'CSE 3151',
      subject: 'Compiler Design',
      type: 'End-Sem',
      date: 'Dec 19, 2026',
      slot: '09:00 AM · NLH 203',
    },
  ];

  const todayClasses = WEEKLY_TIMETABLE.filter((t) => t.day === 'Mon');

  return (
    <div className="space-y-6">
      {/* Executive Academic Masthead Card */}
      <div className="mit-card mit-masthead-pattern p-6 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="min-w-0 space-y-1.5">
            <div className="text-xs font-semibold text-[#A85314] tracking-wide">
              Manipal Institute of Technology · {systemConfig.activeTerm} {systemConfig.academicYear}
            </div>
            <h1 className="text-2xl sm:text-[28px] font-bold text-[#2B2B2B] leading-tight">
              Good morning, {profile.name}
            </h1>
            <p className="text-sm text-[#6B6358] tabular-nums">
              Reg. {profile.idNumber} · {profile.subtitle} · 20 Credits Registered · Academic Block 5
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button variant="secondary" onClick={() => navigate('ai-assistant')}>
              <Sparkles className="w-4 h-4 text-[#C96B25]" />
              <span>AI Study Assistant</span>
            </Button>
            <Button onClick={() => navigate('test-generator')}>Generate Practice Test</Button>
          </div>
        </div>
      </div>

      {/* Row 1: Structured KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          label="Cumulative Attendance"
          value={`${attendanceSummary.pct}%`}
          subtext={`${attendanceSummary.attended}/${attendanceSummary.total}`}
          icon={<CheckCircle2 className="w-4 h-4" />}
          ring={
            <ProgressRing
              percentage={attendanceSummary.pct}
              size={64}
              strokeWidth={5.5}
              color={attendanceSummary.pct >= systemConfig.minAttendancePct ? '#3E8E5A' : '#C0453A'}
              label={`${Math.round(attendanceSummary.pct)}%`}
            />
          }
          status={
            attendanceSummary.belowThreshold > 0 ? (
              <StatusText
                tone="error"
                label={`${attendanceSummary.belowThreshold} subject below ${systemConfig.minAttendancePct}%`}
              />
            ) : (
              <StatusText tone="success" label="All subjects compliant" />
            )
          }
          action={
            <button
              type="button"
              onClick={() => navigate('slcm')}
              className="text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
            >
              SLCM
            </button>
          }
        />

        <StatCard
          label="Cumulative CGPA"
          value="8.69"
          subtext="/ 10.0"
          icon={<Award className="w-4 h-4" />}
          progress={86.9}
          progressColor="#E78733"
          status={<StatusText tone="success" label="Sem 4 GPA 8.95 · +0.18" />}
          action={
            <button
              type="button"
              onClick={() => navigate('slcm')}
              className="text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
            >
              Transcript
            </button>
          }
        />

        <StatCard
          label="Pending Assignments"
          value={pendingAssignments.length}
          subtext={`of ${sem5Assignments.length} Sem 5`}
          icon={<BookOpen className="w-4 h-4" />}
          progress={assignmentCompletionPct}
          progressColor="#3E8E5A"
          status={
            <StatusText
              tone={pendingAssignments.length > 0 ? 'warning' : 'success'}
              label={pendingAssignments.length > 0 ? 'Next due Dec 03' : 'All submitted'}
            />
          }
          action={
            <button
              type="button"
              onClick={() => navigate('lms')}
              className="text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
            >
              Open LMS
            </button>
          }
        />

        <StatCard
          label="End-Sem Countdown"
          value="16 Days"
          subtext="Dec 14"
          icon={<Clock className="w-4 h-4" />}
          progress={84}
          progressColor="#C96B25"
          status={<span className="text-xs text-[#6B6358]">First paper: CSE 3153</span>}
          action={
            <button
              type="button"
              onClick={() => navigate('pyq')}
              className="text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
            >
              PYQs
            </button>
          }
        />
      </div>

      {/* Row 2: Attendance & GPA Analytics */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="p-6 xl:col-span-7">
          <SectionHeader
            title="Theory Subject Attendance Compliance"
            subtitle={`MIT Manipal mandates ${systemConfig.minAttendancePct}% attendance per course`}
            right={
              <ChartLegend
                items={[
                  { label: 'Safe (≥80%)', color: '#E78733' },
                  { label: 'Borderline', color: '#D9A441' },
                  { label: 'Shortfall', color: '#C0453A' },
                ]}
              />
            }
          />
          <div className="h-[268px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={attendanceChartData}
                margin={{ top: 12, right: 12, left: -14, bottom: 0 }}
              >
                <CartesianGrid stroke="#EFE6D8" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="code"
                  tick={{ fill: '#6B6358', fontSize: 12, fontWeight: 500 }}
                  axisLine={{ stroke: '#E8DFCF' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: '#6B6358', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F7F1E7', opacity: 0.7 }}
                  contentStyle={{
                    backgroundColor: '#FFFCF7',
                    borderColor: '#DDD1BE',
                    borderRadius: 12,
                    fontSize: 12,
                    color: '#2B2B2B',
                    boxShadow: '0 8px 20px -6px rgba(43,43,43,0.14)',
                  }}
                  formatter={(value) => [`${value ?? 0}%`, 'Attendance']}
                />
                <ReferenceLine
                  y={systemConfig.minAttendancePct}
                  stroke="#C0453A"
                  strokeDasharray="4 4"
                  label={{
                    value: `${systemConfig.minAttendancePct}% Min`,
                    fill: '#A6352B',
                    fontSize: 11,
                    fontWeight: 600,
                    position: 'insideTopRight',
                  }}
                />
                <Bar dataKey="pct" radius={[8, 8, 0, 0]} maxBarSize={42}>
                  {attendanceChartData.map((entry) => (
                    <Cell
                      key={entry.code}
                      fill={
                        entry.pct < systemConfig.minAttendancePct
                          ? '#C0453A'
                          : entry.pct < 80
                          ? '#D9A441'
                          : '#E78733'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-6 xl:col-span-5">
          <SectionHeader
            title="GPA & CGPA Progression"
            subtitle="Semester-wise 10-point MAHE performance"
            right={
              <ChartLegend
                items={[
                  { label: 'Sem GPA', color: '#E78733' },
                  { label: 'CGPA', color: '#3E8E5A' },
                ]}
              />
            }
          />
          <div className="h-[268px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={GPA_HISTORY} margin={{ top: 12, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="studentGpaGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E78733" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#E78733" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#EFE6D8" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="semester"
                  tick={{ fill: '#6B6358', fontSize: 12 }}
                  axisLine={{ stroke: '#E8DFCF' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[7.5, 10]}
                  tick={{ fill: '#6B6358', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFCF7',
                    borderColor: '#DDD1BE',
                    borderRadius: 12,
                    fontSize: 12,
                    boxShadow: '0 8px 20px -6px rgba(43,43,43,0.14)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="gpa"
                  name="Semester GPA"
                  stroke="#E78733"
                  strokeWidth={2.5}
                  fill="url(#studentGpaGradient)"
                  dot={{ r: 3.5, fill: '#E78733', strokeWidth: 0 }}
                />
                <Area
                  type="monotone"
                  dataKey="cgpa"
                  name="Cumulative CGPA"
                  stroke="#3E8E5A"
                  strokeWidth={2}
                  fill="none"
                  dot={{ r: 3, fill: '#3E8E5A', strokeWidth: 0 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Row 3: Continue Watching Impartus + Weekly Study Progress & Rings */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="p-6 xl:col-span-7 flex flex-col">
          <SectionHeader
            title="Continue Watching · Impartus"
            subtitle="Resume classroom lecture recordings with indexed concept markers"
            right={
              <button
                type="button"
                onClick={() => navigate('impartus')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#A85314] hover:text-[#C96B25] min-h-[36px] cursor-pointer"
              >
                <span>Open Library</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />

          <div className="space-y-3.5 flex-1">
            {continueWatching.map((lec) => {
              const pct = Math.round((lec.watchedSec / lec.durationSec) * 100);
              return (
                <div
                  key={lec.id}
                  className="p-3 rounded-xl bg-[#F7F1E7]/70 border border-[#E8DFCF] hover:border-[#D6C3A8] transition-colors flex flex-col sm:flex-row sm:items-center gap-4"
                >
                  {/* Realistic Mini Lecture Capture Thumbnail */}
                  <button
                    type="button"
                    onClick={() => navigate('impartus')}
                    aria-label={`Resume ${lec.title}`}
                    className="mit-lecture-stage relative w-full sm:w-[148px] h-[84px] rounded-xl overflow-hidden shrink-0 flex flex-col justify-between p-2.5 text-left group cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-[10px] font-semibold text-[#E8DFCF]">
                      <span>{lec.courseCode}</span>
                      <span className="tabular-nums">{formatDuration(lec.durationSec)}</span>
                    </div>
                    <div className="self-center w-8 h-8 rounded-full bg-[#FFFCF7]/90 text-[#B95A16] flex items-center justify-center group-hover:scale-105 transition-transform">
                      <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    </div>
                    <div className="h-1 w-full rounded-full bg-[#FFFCF7]/25 overflow-hidden">
                      <div
                        className="h-full bg-[#E78733]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-[#6B6358]">
                      <span>{lec.faculty}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{lec.room}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums">{pct}% complete</span>
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-[#2B2B2B] leading-snug line-clamp-1">
                      {lec.title}
                    </h3>
                    <div className="mt-1.5 text-xs text-[#6B6358] tabular-nums">
                      Paused at {formatDuration(lec.watchedSec)} · {lec.concepts.length} indexed
                      concepts
                    </div>
                  </div>

                  <Button
                    variant="secondary"
                    onClick={() => navigate('impartus')}
                    className="px-3.5 text-xs self-start sm:self-center"
                  >
                    Resume
                  </Button>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-6 xl:col-span-5 flex flex-col justify-between">
          <div>
            <SectionHeader
              title="Weekly Study Pace"
              subtitle="Logged study hours vs 18h semester target"
              right={
                <ChartLegend
                  items={[
                    { label: 'Actual', color: '#E78733' },
                    { label: 'Target', color: '#E2D6C3' },
                  ]}
                />
              }
            />
            <div className="h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={STUDY_PROGRESS_DATA}
                  margin={{ top: 6, right: 6, left: -22, bottom: 0 }}
                >
                  <CartesianGrid stroke="#EFE6D8" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="week"
                    tick={{ fill: '#6B6358', fontSize: 11 }}
                    axisLine={{ stroke: '#E8DFCF' }}
                    tickLine={false}
                  />
                  <YAxis tick={{ fill: '#6B6358', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFCF7',
                      borderColor: '#DDD1BE',
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Bar
                    dataKey="hours"
                    name="Study Hours"
                    fill="#E78733"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={26}
                  />
                  <Bar
                    dataKey="target"
                    name="Target Hours"
                    fill="#E2D6C3"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={26}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-5 pt-5 border-t border-[#E8DFCF] grid grid-cols-3 gap-3">
            <div className="flex flex-col items-center text-center">
              <ProgressRing percentage={78} size={72} strokeWidth={5.5} color="#E78733" label="78%" />
              <span className="mt-2 text-xs font-semibold text-[#2B2B2B]">Syllabus</span>
            </div>
            <div className="flex flex-col items-center text-center">
              <ProgressRing
                percentage={assignmentCompletionPct}
                size={72}
                strokeWidth={5.5}
                color="#3E8E5A"
                label={`${assignmentCompletionPct}%`}
              />
              <span className="mt-2 text-xs font-semibold text-[#2B2B2B]">Assignments</span>
            </div>
            <div className="flex flex-col items-center text-center">
              <ProgressRing percentage={84} size={72} strokeWidth={5.5} color="#C96B25" label="84%" />
              <span className="mt-2 text-xs font-semibold text-[#2B2B2B]">Lectures</span>
            </div>
          </div>
        </Card>
      </div>

      {/* Row 4: Today's Schedule, Upcoming Deadlines/Exams, and Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="p-6 xl:col-span-4">
          <SectionHeader
            title="Monday Timetable · AB-5"
            subtitle="Section B classroom & lab slots"
            right={
              <button
                type="button"
                onClick={() => navigate('slcm')}
                className="text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
              >
                Full Week
              </button>
            }
          />
          <div className="relative pl-4 border-l border-[#E8DFCF] space-y-4">
            {todayClasses.map((slot) => (
              <div key={slot.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full bg-[#E78733] ring-4 ring-[#FFFCF7]"
                />
                <div className="text-[11px] font-semibold text-[#A85314] tabular-nums">
                  {slot.time}
                </div>
                <div className="text-sm font-bold text-[#2B2B2B] mt-0.5">
                  {slot.courseCode} · {slot.courseName}
                </div>
                <div className="text-xs text-[#6B6358] mt-0.5">
                  {slot.room} · {slot.faculty}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="overflow-hidden xl:col-span-5">
          <div className="px-6 pt-6 pb-4 border-b border-[#E8DFCF] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-bold text-[#2B2B2B]">
                Deadlines & End-Sem Schedule
              </h2>
              <p className="text-xs text-[#6B6358] mt-0.5">Upcoming deliverables and exam dates</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('lms')}
              className="text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
            >
              LMS
            </button>
          </div>
          <div className="divide-y divide-[#E8DFCF]">
            {pendingAssignments.map((asg) => (
              <div
                key={asg.id}
                className="px-6 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F7F1E7]/50 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs text-[#6B6358]">
                    {asg.courseCode} · Assignment · {asg.maxMarks} Marks
                  </div>
                  <div className="text-sm font-semibold text-[#2B2B2B] truncate mt-0.5">
                    {asg.title}
                  </div>
                </div>
                <StatusText tone="warning" label={asg.dueDate.split('·')[0].trim()} />
              </div>
            ))}
            {upcomingExams.map((ex) => (
              <div
                key={ex.code}
                className="px-6 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F7F1E7]/50 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs text-[#6B6358]">
                    {ex.code} · {ex.type}
                  </div>
                  <div className="text-sm font-semibold text-[#2B2B2B] truncate mt-0.5">
                    {ex.subject}
                  </div>
                </div>
                <div className="text-right text-xs text-[#6B6358] tabular-nums shrink-0">
                  <div className="font-semibold text-[#2B2B2B]">{ex.date}</div>
                  <div>{ex.slot}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6 xl:col-span-3">
          <SectionHeader title="Recent Activity" subtitle="Latest portal actions" />
          <div className="divide-y divide-[#E8DFCF]">
            {studentActivities.map((act) => (
              <div key={act.id} className="py-3 first:pt-0 last:pb-0">
                <p className="text-[13px] font-medium text-[#2B2B2B] leading-snug">{act.action}</p>
                <div className="mt-1 text-[11px] text-[#6B6358] flex items-center justify-between gap-2">
                  <span className="truncate">{act.meta}</span>
                  <span className="tabular-nums shrink-0">{act.timeAgo}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
