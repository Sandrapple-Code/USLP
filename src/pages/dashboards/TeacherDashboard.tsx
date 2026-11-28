import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  FilePlus2,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import {
  TEACHER_PERFORMANCE_DISTRIBUTION,
  TEACHER_WEEKLY_ATTENDANCE,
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

export function TeacherDashboard() {
  const {
    courses,
    submissions,
    roster,
    lectures,
    pyqs,
    activities,
    navigate,
    systemConfig,
    profile,
  } = useAcademic();

  const myClasses = useMemo(
    () => courses.filter((c) => c.faculty === 'Dr. Meenakshi Rao'),
    [courses]
  );

  const pendingGrading = useMemo(
    () => submissions.filter((s) => s.status === 'Needs Grading'),
    [submissions]
  );

  const avgAttendance = useMemo(() => {
    const sum = roster.reduce((acc, r) => acc + r.overallAttendance, 0);
    return Math.round((sum / Math.max(1, roster.length)) * 10) / 10;
  }, [roster]);

  const atRiskStudents = roster.filter((r) => r.overallAttendance < systemConfig.minAttendancePct);

  const myUploadsCount =
    lectures.filter((l) => l.faculty === 'Dr. Meenakshi Rao').length +
    pyqs.filter((p) => p.uploadedBy === 'Dr. Meenakshi Rao').length;

  const teacherActivities = useMemo(
    () => activities.filter((a) => a.roles.includes('teacher')).slice(0, 5),
    [activities]
  );

  return (
    <div className="space-y-6">
      {/* Executive Faculty Masthead */}
      <div className="mit-card mit-masthead-pattern p-6 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="min-w-0 space-y-1.5">
            <div className="text-xs font-semibold text-[#A85314] tracking-wide">
              Faculty Portal · Dept. of Computer Science & Engineering · MIT Manipal
            </div>
            <h1 className="text-2xl sm:text-[28px] font-bold text-[#2B2B2B] leading-tight">
              {profile.name}
            </h1>
            <p className="text-sm text-[#6B6358] tabular-nums">
              Faculty ID {profile.idNumber} · {myClasses.length} Assigned Sections · 192 Enrolled
              Seats · {systemConfig.activeTerm} {systemConfig.academicYear}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button variant="secondary" onClick={() => navigate('impartus')}>
              <Video className="w-4 h-4 text-[#C96B25]" />
              <span>Upload Lecture</span>
            </Button>
            <Button onClick={() => navigate('slcm')}>
              <UserCheck className="w-4 h-4" />
              <span>Mark Attendance</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Row 1: Faculty KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          label="Assigned Sections"
          value={myClasses.length}
          subtext="2 Theory · 2 Labs"
          icon={<BookOpen className="w-4 h-4" />}
          progress={100}
          progressColor="#E78733"
          status={<span className="text-xs text-[#6B6358]">AB-5 304, 402 & Labs 3–4</span>}
        />

        <StatCard
          label="Section B Attendance"
          value={`${avgAttendance}%`}
          icon={<Users className="w-4 h-4" />}
          ring={
            <ProgressRing
              percentage={avgAttendance}
              size={64}
              strokeWidth={5.5}
              color="#3E8E5A"
              label={`${Math.round(avgAttendance)}%`}
            />
          }
          status={
            <StatusText
              tone={atRiskStudents.length > 0 ? 'warning' : 'success'}
              label={`${atRiskStudents.length} below ${systemConfig.minAttendancePct}%`}
            />
          }
          action={
            <button
              type="button"
              onClick={() => navigate('slcm')}
              className="text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
            >
              Roster
            </button>
          }
        />

        <StatCard
          label="Awaiting Grading"
          value={pendingGrading.length}
          subtext={`of ${submissions.length} total`}
          icon={<ClipboardCheck className="w-4 h-4" />}
          progress={Math.round(
            ((submissions.length - pendingGrading.length) / Math.max(1, submissions.length)) * 100
          )}
          progressColor="#D9A441"
          status={
            <StatusText
              tone={pendingGrading.length > 0 ? 'warning' : 'success'}
              label={pendingGrading.length > 0 ? 'Submissions ready' : 'All graded'}
            />
          }
          action={
            <button
              type="button"
              onClick={() => navigate('lms')}
              className="text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
            >
              Grade
            </button>
          }
        />

        <StatCard
          label="Published Resources"
          value={myUploadsCount}
          subtext="Lectures & PYQs"
          icon={<FilePlus2 className="w-4 h-4" />}
          progress={76}
          progressColor="#C96B25"
          status={<span className="text-xs text-[#6B6358]">Impartus + PYQ Archive</span>}
          action={
            <button
              type="button"
              onClick={() => navigate('pyq')}
              className="text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
            >
              Upload
            </button>
          }
        />
      </div>

      {/* Row 2: Attendance Trend & Student Performance Overview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="p-6 xl:col-span-7">
          <SectionHeader
            title="Section Attendance Trend"
            subtitle="Weekly presence across CSE 3153 (OS) and CSE 3152 (CN)"
            right={
              <ChartLegend
                items={[
                  { label: 'CSE 3152 (CN)', color: '#E78733' },
                  { label: 'CSE 3153 (OS)', color: '#3E8E5A' },
                  { label: `${systemConfig.minAttendancePct}% Min`, color: '#C0453A', dashed: true },
                ]}
              />
            }
          />
          <div className="h-[268px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={TEACHER_WEEKLY_ATTENDANCE}
                margin={{ top: 10, right: 16, left: -14, bottom: 0 }}
              >
                <CartesianGrid stroke="#EFE6D8" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="week"
                  tick={{ fill: '#6B6358', fontSize: 12 }}
                  axisLine={{ stroke: '#E8DFCF' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[65, 100]}
                  tickFormatter={(v) => `${v}%`}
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
                <ReferenceLine
                  y={systemConfig.minAttendancePct}
                  stroke="#C0453A"
                  strokeDasharray="4 4"
                />
                <Line
                  type="monotone"
                  dataKey="cse3152"
                  name="CSE 3152 (CN)"
                  stroke="#E78733"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#E78733', strokeWidth: 0 }}
                />
                <Line
                  type="monotone"
                  dataKey="cse3153"
                  name="CSE 3153 (OS)"
                  stroke="#3E8E5A"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#3E8E5A', strokeWidth: 0 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-6 xl:col-span-5">
          <SectionHeader
            title="Cohort Grade Distribution"
            subtitle="Projected bands based on Mid-Sem + Internal scores (64 students)"
          />
          <div className="h-[268px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={TEACHER_PERFORMANCE_DISTRIBUTION}
                margin={{ top: 10, right: 12, left: -18, bottom: 0 }}
              >
                <CartesianGrid stroke="#EFE6D8" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="band"
                  tick={{ fill: '#6B6358', fontSize: 11 }}
                  axisLine={{ stroke: '#E8DFCF' }}
                  tickLine={false}
                />
                <YAxis tick={{ fill: '#6B6358', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#F7F1E7', opacity: 0.7 }}
                  contentStyle={{
                    backgroundColor: '#FFFCF7',
                    borderColor: '#DDD1BE',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                  formatter={(v) => [`${v ?? 0} students`, 'Count']}
                />
                <Bar dataKey="count" fill="#E78733" radius={[8, 8, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Row 3: Assigned Courses Table & Activity Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="overflow-hidden xl:col-span-8">
          <div className="px-6 py-4 border-b border-[#E8DFCF] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-bold text-[#2B2B2B]">Classes Taught This Semester</h2>
              <p className="text-xs text-[#6B6358] mt-0.5">
                Quick access to attendance rosters and PYQ paper uploads
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('pyq')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
            >
              <span>Upload PYQ</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E8DFCF] text-xs font-semibold text-[#6B6358] bg-[#FDF9F2]">
                  <th className="py-3 px-6">Course</th>
                  <th className="py-3 px-4">Section & Room</th>
                  <th className="py-3 px-4 text-right">Enrolled</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFCF] text-sm">
                {myClasses.map((course) => (
                  <tr key={course.id} className="hover:bg-[#F7F1E7]/50 transition-colors">
                    <td className="py-3.5 px-6">
                      <div className="font-semibold text-[#2B2B2B]">{course.code}</div>
                      <div className="text-xs text-[#6B6358]">{course.name}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#6B6358]">
                      {course.section} · {course.room}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums font-semibold text-[#2B2B2B]">
                      {course.enrolledCount}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <Button
                        variant="secondary"
                        className="min-h-[38px] px-3 text-xs"
                        onClick={() => navigate('slcm')}
                      >
                        Attendance Roster
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-6 xl:col-span-4">
          <SectionHeader
            title="Recent Faculty Activity"
            right={
              <button
                type="button"
                onClick={() => navigate('lms')}
                className="text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
              >
                LMS ({pendingGrading.length})
              </button>
            }
          />
          <div className="divide-y divide-[#E8DFCF]">
            {teacherActivities.map((act) => (
              <div key={act.id} className="py-3.5 first:pt-0 last:pb-0">
                <p className="text-[13px] font-medium text-[#2B2B2B] leading-snug">{act.action}</p>
                <div className="mt-1 text-[11px] text-[#6B6358] flex items-center justify-between gap-2">
                  <span>{act.meta}</span>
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
