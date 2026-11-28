import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  BookOpen,
  Check,
  GraduationCap,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAcademic } from '../../context/AcademicContext';
import {
  ADMIN_BRANCH_ENROLLMENT,
  ADMIN_PLATFORM_USAGE,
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

export function AdminDashboard() {
  const {
    users,
    courses,
    pyqs,
    lectures,
    activities,
    moderatePyq,
    moderateLecture,
    navigate,
    systemConfig,
    profile,
  } = useAcademic();

  const pendingPyqs = useMemo(() => pyqs.filter((p) => p.status === 'Pending'), [pyqs]);
  const pendingLectures = useMemo(() => lectures.filter((l) => l.status === 'Pending'), [lectures]);
  const totalPendingMod = pendingPyqs.length + pendingLectures.length;

  const adminActivities = useMemo(
    () => activities.filter((a) => a.roles.includes('admin')).slice(0, 5),
    [activities]
  );

  return (
    <div className="space-y-6">
      {/* Executive Governance Masthead */}
      <div className="mit-card mit-masthead-pattern p-6 sm:p-7">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="min-w-0 space-y-1.5">
            <div className="text-xs font-semibold text-[#A85314] tracking-wide">
              Office of Academic Affairs · Academic Block 1 · MIT Manipal
            </div>
            <h1 className="text-2xl sm:text-[28px] font-bold text-[#2B2B2B] leading-tight">
              Institutional Administration Console
            </h1>
            <p className="text-sm text-[#6B6358]">
              {profile.name} · {systemConfig.activeTerm} · Academic Year {systemConfig.academicYear}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button variant="secondary" onClick={() => navigate('slcm')}>
              Users & Course Setup
            </Button>
            <Button onClick={() => navigate('lms')}>
              <ShieldCheck className="w-4 h-4" />
              <span>Moderation Queue ({totalPendingMod})</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Row 1: Institutional KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          label="Enrolled Students"
          value="5,270"
          subtext="6 B.Tech Branches"
          icon={<GraduationCap className="w-4 h-4" />}
          progress={92}
          progressColor="#E78733"
          status={<StatusText tone="success" label="+4.8% YoY enrollment" />}
        />

        <StatCard
          label="Directory Accounts"
          value={users.length}
          subtext={`${users.filter((u) => u.status === 'Active').length} active`}
          icon={<Users className="w-4 h-4" />}
          progress={Math.round(
            (users.filter((u) => u.status === 'Active').length / Math.max(1, users.length)) * 100
          )}
          progressColor="#3E8E5A"
          status={<span className="text-xs text-[#6B6358]">Student, Faculty & Admin</span>}
          action={
            <button
              type="button"
              onClick={() => navigate('slcm')}
              className="text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
            >
              Directory
            </button>
          }
        />

        <StatCard
          label="Active Course Codes"
          value={courses.length}
          subtext={`Odd Sem ${systemConfig.academicYear}`}
          icon={<BookOpen className="w-4 h-4" />}
          progress={88}
          progressColor="#C96B25"
          status={<span className="text-xs text-[#6B6358]">Theory & Laboratory units</span>}
        />

        <StatCard
          label="Moderation Queue"
          value={totalPendingMod}
          icon={<ShieldCheck className="w-4 h-4" />}
          ring={
            <ProgressRing
              percentage={totalPendingMod === 0 ? 100 : 82}
              size={64}
              strokeWidth={5.5}
              color={totalPendingMod === 0 ? '#3E8E5A' : '#E78733'}
              label={totalPendingMod === 0 ? '100%' : '82%'}
            />
          }
          status={
            <StatusText
              tone={totalPendingMod > 0 ? 'warning' : 'success'}
              label={totalPendingMod > 0 ? 'Awaiting approval' : 'All reviewed'}
            />
          }
        />
      </div>

      {/* Row 2: Platform Usage Analytics & Branch Enrollment */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="p-6 xl:col-span-7">
          <SectionHeader
            title="Platform Adoption & Monthly Sessions"
            subtitle="Active student and faculty sessions across MIT Manipal modules"
            right={
              <ChartLegend
                items={[
                  { label: 'SLCM', color: '#E78733' },
                  { label: 'Impartus', color: '#B95A16' },
                  { label: 'LMS', color: '#3E8E5A' },
                  { label: 'AI Tools', color: '#6B6358', dashed: true },
                ]}
              />
            }
          />
          <div className="h-[272px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={ADMIN_PLATFORM_USAGE}
                margin={{ top: 10, right: 12, left: -10, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="slcmUsageFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E78733" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#E78733" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#EFE6D8" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#6B6358', fontSize: 12 }}
                  axisLine={{ stroke: '#E8DFCF' }}
                  tickLine={false}
                />
                <YAxis tick={{ fill: '#6B6358', fontSize: 12 }} axisLine={false} tickLine={false} />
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
                  dataKey="slcm"
                  name="SLCM"
                  stroke="#E78733"
                  fill="url(#slcmUsageFill)"
                  strokeWidth={2.2}
                />
                <Area
                  type="monotone"
                  dataKey="impartus"
                  name="Impartus"
                  stroke="#B95A16"
                  fill="none"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="lms"
                  name="LMS"
                  stroke="#3E8E5A"
                  fill="none"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="aiTools"
                  name="AI Study Tools"
                  stroke="#6B6358"
                  fill="none"
                  strokeWidth={1.8}
                  strokeDasharray="4 4"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-6 xl:col-span-5">
          <SectionHeader
            title="Branch-Wise Enrollment"
            subtitle="Active B.Tech undergraduates by department"
          />
          <div className="h-[272px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={ADMIN_BRANCH_ENROLLMENT}
                margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid stroke="#EFE6D8" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="branch"
                  tick={{ fill: '#6B6358', fontSize: 12 }}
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
                />
                <Bar
                  dataKey="students"
                  name="Students"
                  fill="#E78733"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={38}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Row 3: Pending Moderation Queue & Recent Governance Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="overflow-hidden xl:col-span-7">
          <div className="px-6 py-4 border-b border-[#E8DFCF] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-bold text-[#2B2B2B]">Content Moderation Queue</h2>
              <p className="text-xs text-[#6B6358] mt-0.5">
                Faculty PYQ papers and Impartus captures pending verification
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('lms')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
            >
              <span>Full Queue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {totalPendingMod === 0 ? (
            <div className="py-10 px-6 text-center text-sm text-[#6B6358]">
              All uploaded PYQs and Impartus lectures have been moderated.
            </div>
          ) : (
            <div className="divide-y divide-[#E8DFCF]">
              {pendingPyqs.map((item) => (
                <div
                  key={item.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7F1E7]/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs text-[#6B6358]">
                      PYQ Paper · {item.courseCode} · Uploaded by {item.uploadedBy}
                    </div>
                    <p className="text-sm font-semibold text-[#2B2B2B] mt-0.5">{item.title}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="secondary"
                      className="min-h-[38px] px-3 text-xs"
                      onClick={() => moderatePyq(item.id, 'Rejected')}
                    >
                      <X className="w-3.5 h-3.5 text-[#C0453A]" />
                      <span>Reject</span>
                    </Button>
                    <Button
                      className="min-h-[38px] px-3 text-xs"
                      onClick={() => moderatePyq(item.id, 'Approved')}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </Button>
                  </div>
                </div>
              ))}
              {pendingLectures.map((lec) => (
                <div
                  key={lec.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F7F1E7]/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs text-[#6B6358]">
                      Impartus Recording · {lec.courseCode} · {lec.faculty}
                    </div>
                    <p className="text-sm font-semibold text-[#2B2B2B] mt-0.5">{lec.title}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="secondary"
                      className="min-h-[38px] px-3 text-xs"
                      onClick={() => moderateLecture(lec.id, 'Rejected')}
                    >
                      <X className="w-3.5 h-3.5 text-[#C0453A]" />
                      <span>Reject</span>
                    </Button>
                    <Button
                      className="min-h-[38px] px-3 text-xs"
                      onClick={() => moderateLecture(lec.id, 'Approved')}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-6 xl:col-span-5">
          <SectionHeader title="Recent Governance Activity" subtitle="Audit trail across MIT modules" />
          <div className="divide-y divide-[#E8DFCF]">
            {adminActivities.map((act) => (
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
