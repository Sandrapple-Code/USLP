import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Bot,
  CalendarClock,
  ClipboardCheck,
  Download,
  FileText,
  GraduationCap,
  RefreshCw,
  User,
  Video,
} from 'lucide-react';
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
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/apiClient';
import {
  Button,
  Card,
  EmptyState,
  Modal,
  PageHeader,
  SectionHeader,
  SkeletonCard,
  StatCard,
  StatusText,
} from '../components/ui/Primitives';

interface StudentOverviewData {
  student: {
    id: string;
    registration_number: string;
    full_name: string;
    email: string;
    branch: string;
    admission_year: number;
    academic_years?: { name: string } | null;
    semesters?: { name: string; number: number } | null;
    sections?: { name: string } | null;
  } | null;
  enrollments: Array<{
    id: string;
    subjects?: { id: string; code: string; name: string; credits: number; subject_type: string } | null;
    semesters?: { name: string; number: number } | null;
  }>;
  attendance: Array<{
    id: string;
    attended_classes: number;
    total_classes: number;
    attendance_percentage: number;
    subjects?: { id: string; code: string; name: string } | null;
  }>;
  internalMarks: Array<{
    id: string;
    quiz1: number;
    quiz2: number;
    assignment_marks: number;
    midsem_marks: number;
    total_internal: number;
    endsem_marks: number | null;
    total_marks: number;
    grade: string | null;
    subjects?: { id: string; code: string; name: string } | null;
  }>;
  semesterResults: Array<{
    id: string;
    sgpa: number;
    cgpa: number;
    credits_earned: number;
    credits_registered: number;
    result_status: string;
    standing: string;
    semesters?: { name: string; number: number } | null;
  }>;
  timetable: Array<{
    id: string;
    day_of_week: string;
    start_time: string;
    end_time: string;
    room: string;
    subjects?: { code: string; name: string } | null;
  }>;
  recentLectures: Array<{
    id: string;
    title: string;
    topic: string;
    professor_name: string;
    lecture_date: string;
    subjects?: { code: string; name: string } | null;
  }>;
  recentAnnouncements: Array<{
    id: string;
    title: string;
    body: string;
    priority: string;
    created_at: string;
    subjects?: { code: string; name: string } | null;
  }>;
  upcomingAssignments: Array<{
    id: string;
    title: string;
    due_date: string;
    max_marks: number;
    subjects?: { code: string; name: string } | null;
    submission?: { status: string; marks_awarded: number | null } | null;
  }>;
}

interface StudentPersonalProfile {
  student: {
    registration_number: string;
    full_name: string;
    email: string;
    father_name?: string | null;
    mother_name?: string | null;
    date_of_birth?: string | null;
    phone?: string | null;
    address?: string | null;
    branch: string;
    admission_year: number;
    admission_category?: string | null;
    academic_years?: { name: string } | null;
    semesters?: { name: string } | null;
    sections?: { name: string } | null;
  };
  admissionDocuments: Array<{
    id: string;
    doc_label: string;
    file_name: string;
    created_at: string;
  }>;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function StudentDashboardPage() {
  const { user, navigate, showToast } = useAuth();
  const [data, setData] = useState<StudentOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileData, setProfileData] = useState<StudentPersonalProfile | null>(null);

  const openMyProfile = async () => {
    setProfileOpen(true);
    if (profileData) return;
    setProfileLoading(true);
    try {
      const res = await apiRequest<StudentPersonalProfile>('/api/academics/student-profile');
      setProfileData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load personal profile.', 'error');
    } finally {
      setProfileLoading(false);
    }
  };

  const openAdmissionDoc = async (docId: string) => {
    try {
      const { signedUrl } = await apiRequest<{ signedUrl: string }>(
        `/api/admin/admission-documents/${docId}/signed-url`
      );
      const a = document.createElement('a');
      a.href = signedUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open document.', 'error');
    }
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<StudentOverviewData>('/api/academics/student-overview');
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load student overview.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <SkeletonCard lines={2} />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      </div>
    );
  }

  const student = data?.student;
  const totalAttended = (data?.attendance ?? []).reduce((acc, a) => acc + a.attended_classes, 0);
  const totalClasses = (data?.attendance ?? []).reduce((acc, a) => acc + a.total_classes, 0);
  const overallAttendance = totalClasses > 0 ? Math.round((totalAttended / totalClasses) * 1000) / 10 : null;
  const latestResult = data?.semesterResults?.[0];
  const todayName = DAY_NAMES[new Date().getDay()];
  const todaySlots = (data?.timetable ?? []).filter((t) => t.day_of_week === todayName);
  const displaySlots = todaySlots.length > 0 ? todaySlots : (data?.timetable ?? []).slice(0, 6);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker={
          student
            ? `${student.branch} · ${student.semesters?.name ?? 'Current Semester'}${
                student.sections?.name ? ` · Section ${student.sections.name}` : ''
              }`
            : 'MIT Manipal · Student Portal'
        }
        title={student ? `Welcome, ${student.full_name}` : `Welcome, ${user?.fullName ?? 'Student'}`}
        subtitle={
          student
            ? `Registration No. ${student.registration_number} · Academic Year ${
                student.academic_years?.name ?? 'Unassigned'
              }`
            : 'Your account is ready. Browse published learning resources and AI tools while an administrator links your academic record.'
        }
        actions={
          <>
            {user?.studentId && (
              <Button variant="secondary" onClick={() => void openMyProfile()}>
                <User className="w-4 h-4" />
                <span>My Profile &amp; Docs</span>
              </Button>
            )}
            <Button variant="secondary" onClick={() => void loadOverview()} disabled={loading}>
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
            <Button onClick={() => navigate('ai-assistant')}>
              <Bot className="w-4 h-4" />
              <span>AI Study Assistant</span>
            </Button>
          </>
        }
      />

      {!user?.studentId && (
        <Card className="p-5 border border-[#E8DFCF] bg-[#FDF9F2]">
          <h2 className="text-sm font-bold text-[#303030]">Your student account is active</h2>
          <p className="text-xs text-[#6B6358] mt-1 leading-relaxed">
            You can use the learning library, AI assistant, and practice tests now. Attendance,
            grades, assignments, and other personal academic records will appear after an
            administrator links your official student profile and enrollments.
          </p>
        </Card>
      )}

      {/* Core Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Overall Attendance"
          value={overallAttendance !== null ? `${overallAttendance}%` : '—'}
          subtext={totalClasses > 0 ? `${totalAttended}/${totalClasses} classes` : 'No sessions logged'}
          icon={<GraduationCap className="w-4 h-4" />}
          progress={overallAttendance ?? 0}
          progressColor={
            overallAttendance === null
              ? '#D5C6AE'
              : overallAttendance >= 75
                ? '#3E8E5A'
                : '#C0453A'
          }
          status={
            overallAttendance === null ? (
              <StatusText tone="neutral" label="Awaiting attendance data" />
            ) : overallAttendance >= 75 ? (
              <StatusText tone="success" label="Meets 75% MIT requirement" />
            ) : (
              <StatusText tone="error" label="Below 75% requirement" />
            )
          }
          action={
            <button
              type="button"
              onClick={() => navigate('academic-records')}
              className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
            >
              Details
            </button>
          }
        />

        <StatCard
          label="Latest CGPA / SGPA"
          value={latestResult ? Number(latestResult.cgpa).toFixed(2) : '—'}
          subtext={latestResult ? `SGPA ${Number(latestResult.sgpa).toFixed(2)}` : 'No results published'}
          icon={<Award className="w-4 h-4" />}
          status={
            latestResult ? (
              <StatusText tone="success" label={latestResult.standing} />
            ) : (
              <StatusText tone="neutral" label="Pending publication" />
            )
          }
          action={
            <button
              type="button"
              onClick={() => navigate('academic-records')}
              className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
            >
              Transcript
            </button>
          }
        />

        <StatCard
          label="Enrolled Subjects"
          value={data?.enrollments.length ?? 0}
          subtext="active courses"
          icon={<BookOpen className="w-4 h-4" />}
          status={<StatusText tone="neutral" label={`${data?.internalMarks.length ?? 0} mark sheets`} />}
          action={
            <button
              type="button"
              onClick={() => navigate('lms')}
              className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
            >
              Open LMS
            </button>
          }
        />

        <StatCard
          label="Pending Assignments"
          value={
            (data?.upcomingAssignments ?? []).filter((a) => !a.submission).length
          }
          subtext={`of ${data?.upcomingAssignments.length ?? 0} total`}
          icon={<ClipboardCheck className="w-4 h-4" />}
          status={<StatusText tone="neutral" label="Coursework tracker" />}
          action={
            <button
              type="button"
              onClick={() => navigate('lms')}
              className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
            >
              Submit
            </button>
          }
        />
      </div>

      {/* Shortcuts Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card interactive className="p-5 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#303030]">PYQ Repository</h3>
            <p className="text-xs text-[#6B6358] mt-0.5">
              Download previous year mid-sem & end-sem papers.
            </p>
          </div>
          <Button variant="secondary" onClick={() => navigate('pyqs')}>
            <FileText className="w-4 h-4" />
            <span>Browse</span>
          </Button>
        </Card>
        <Card interactive className="p-5 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#303030]">AI Study Assistant</h3>
            <p className="text-xs text-[#6B6358] mt-0.5">
              Ask about your marks, attendance, course notes, or lecture topics.
            </p>
          </div>
          <Button variant="secondary" onClick={() => navigate('ai-assistant')}>
            <Bot className="w-4 h-4" />
            <span>Ask AI</span>
          </Button>
        </Card>
        <Card interactive className="p-5 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#303030]">Practice Test Generator</h3>
            <p className="text-xs text-[#6B6358] mt-0.5">
              Generate practice quizzes from your course notes, lectures, and past papers.
            </p>
          </div>
          <Button variant="secondary" onClick={() => navigate('test-generator')}>
            <ClipboardCheck className="w-4 h-4" />
            <span>Practice</span>
          </Button>
        </Card>
      </div>

      {/* Live Analytics Charts (Rendered Only When PostgreSQL Data Exists) */}
      {data && (data.attendance.length > 0 || data.semesterResults.length > 0) && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {data.attendance.length > 0 && (
            <Card className="p-6">
              <SectionHeader
                title="Attendance by Subject"
                subtitle="Live attendance percentages vs. MIT Manipal 75% eligibility threshold."
              />
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.attendance.map((a) => ({
                      code: a.subjects?.code ?? 'Course',
                      percentage: Number(a.attendance_percentage),
                    }))}
                    margin={{ top: 10, right: 16, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE6D8" />
                    <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#6B6358' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#6B6358' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFCF7',
                        borderColor: '#E8DFCF',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <ReferenceLine y={75} stroke="#C0453A" strokeDasharray="4 4" />
                    <Bar dataKey="percentage" name="Attendance %" fill="#E78733" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          {data.semesterResults.length > 0 && (
            <Card className="p-6">
              <SectionHeader
                title="SGPA & CGPA Progression"
                subtitle="Published semester performance trend across attended semesters."
              />
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={[...data.semesterResults].reverse().map((r) => ({
                      sem: r.semesters?.name ?? 'Sem',
                      sgpa: Number(r.sgpa),
                      cgpa: Number(r.cgpa),
                    }))}
                    margin={{ top: 10, right: 16, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE6D8" />
                    <XAxis dataKey="sem" tick={{ fontSize: 11, fill: '#6B6358' }} />
                    <YAxis domain={[0, 10]} tick={{ fontSize: 11, fill: '#6B6358' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFCF7',
                        borderColor: '#E8DFCF',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Line type="monotone" dataKey="sgpa" name="SGPA" stroke="#E78733" strokeWidth={2.5} dot={{ r: 4 }} />
                    <Line type="monotone" dataKey="cgpa" name="CGPA" stroke="#3E8E5A" strokeWidth={2.5} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Attendance & Marks Breakdown + Timetable */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="xl:col-span-7 p-6">
          <SectionHeader
            title="Subject-Wise Attendance & Internal Marks"
            subtitle="Live read-only view of your enrolled subjects."
            right={
              <button
                type="button"
                onClick={() => navigate('academic-records')}
                className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
              >
                Full Academic Record
              </button>
            }
          />
          {!data || (data.attendance.length === 0 && data.internalMarks.length === 0) ? (
            <EmptyState
              title="No attendance or marks published yet"
              description="Once your faculty or administrator enters attendance and internal marks, they will appear here automatically."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E8DFCF] text-[11px] font-bold text-[#6B6358] uppercase tracking-wider">
                    <th className="py-2.5 pr-4">Subject</th>
                    <th className="py-2.5 px-3">Attendance</th>
                    <th className="py-2.5 px-3">Internal (/50)</th>
                    <th className="py-2.5 pl-3 text-right">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE6D8] text-sm">
                  {data.enrollments.map((enr) => {
                    const subj = enr.subjects;
                    if (!subj) return null;
                    const att = data.attendance.find((a) => a.subjects?.id === subj.id);
                    const mk = data.internalMarks.find((m) => m.subjects?.id === subj.id);
                    const pct = att ? Number(att.attendance_percentage) : null;
                    return (
                      <tr key={enr.id}>
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-[#303030]">{subj.code}</div>
                          <div className="text-xs text-[#6B6358]">{subj.name}</div>
                        </td>
                        <td className="py-3 px-3 tabular-nums">
                          {att ? (
                            <span
                              className={`font-semibold ${
                                (pct ?? 0) < 75 ? 'text-[#C0453A]' : 'text-[#2B6B41]'
                              }`}
                            >
                              {pct?.toFixed(1)}% ({att.attended_classes}/{att.total_classes})
                            </span>
                          ) : (
                            <span className="text-xs text-[#6B6358]">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3 tabular-nums font-medium text-[#303030]">
                          {mk ? `${Number(mk.total_internal).toFixed(1)}` : '—'}
                        </td>
                        <td className="py-3 pl-3 text-right font-bold text-[#A85314]">
                          {mk?.grade || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="xl:col-span-5 p-6">
          <SectionHeader
            title={todaySlots.length > 0 ? `Today's Timetable (${todayName})` : 'Weekly Timetable'}
            subtitle="Scheduled class hours for your current semester."
            right={<CalendarClock className="w-4 h-4 text-[#C96B25]" />}
          />
          {displaySlots.length === 0 ? (
            <EmptyState
              title="No timetable slots published"
              description="The academic office has not configured timetable slots for your semester yet."
            />
          ) : (
            <div className="space-y-3">
              {displaySlots.map((slot) => (
                <div
                  key={slot.id}
                  className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#A85314]">
                      {slot.day_of_week} · {slot.start_time} – {slot.end_time}
                    </div>
                    <div className="text-sm font-semibold text-[#303030] truncate mt-0.5">
                      {slot.subjects?.code} — {slot.subjects?.name}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-[#6B6358] shrink-0">{slot.room}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Lectures & Announcements */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card className="p-6">
          <SectionHeader
            title="Recent Recorded Lectures"
            subtitle="Authorized recordings for your enrolled subjects."
            right={
              <button
                type="button"
                onClick={() => navigate('lectures')}
                className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
              >
                All Lectures
              </button>
            }
          />
          {!data || data.recentLectures.length === 0 ? (
            <EmptyState
              title="No recorded lectures yet"
              description="Lectures uploaded by your faculty for enrolled subjects will appear here."
            />
          ) : (
            <div className="divide-y divide-[#EFE6D8]">
              {data.recentLectures.map((lec) => (
                <div key={lec.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#303030] truncate">{lec.title}</p>
                    <p className="text-xs text-[#6B6358] mt-0.5">
                      {lec.subjects?.code} · {lec.professor_name} · {lec.topic}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('lectures')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#B95A16] hover:underline shrink-0 cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Watch</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-6">
          <SectionHeader
            title="Announcements & Deadlines"
            subtitle="Departmental notices and upcoming course assignments."
            right={<Bell className="w-4 h-4 text-[#C96B25]" />}
          />
          {!data || (data.recentAnnouncements.length === 0 && data.upcomingAssignments.length === 0) ? (
            <EmptyState
              title="No announcements or deadlines"
              description="Course announcements and assignment deadlines will be shown here."
            />
          ) : (
            <div className="space-y-3">
              {data.recentAnnouncements.slice(0, 4).map((ann) => (
                <div key={ann.id} className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#A85314]">
                      {ann.subjects?.code || 'MIT Manipal'} · {ann.priority}
                    </span>
                    <span className="text-[11px] text-[#6B6358]">
                      {new Date(ann.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-[#303030] mt-1">{ann.title}</p>
                  <p className="text-xs text-[#6B6358] mt-0.5 line-clamp-2">{ann.body}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Private Student Profile & Admission Documents Modal */}
      <Modal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        maxWidth="max-w-3xl"
        title="My Student Profile & Admission Documents"
        subtitle="Read-only verified record maintained by the MIT Manipal Academic Section."
      >
        {profileLoading || !profileData ? (
          <p className="text-sm text-[#6B6358]">Loading your institutional profile...</p>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#FDF9F2] border border-[#E8DFCF] rounded-xl p-4">
              <div>
                <span className="text-[#6B6358] block">Full Name</span>
                <span className="font-bold text-[#303030]">{profileData.student.full_name}</span>
              </div>
              <div>
                <span className="text-[#6B6358] block">Registration Number</span>
                <span className="font-bold text-[#303030] tabular-nums">{profileData.student.registration_number}</span>
              </div>
              <div>
                <span className="text-[#6B6358] block">Branch &amp; Admission Year</span>
                <span className="font-semibold text-[#303030]">
                  {profileData.student.branch} ({profileData.student.admission_year})
                </span>
              </div>
              <div>
                <span className="text-[#6B6358] block">Current Semester / Section</span>
                <span className="font-semibold text-[#303030]">
                  {profileData.student.semesters?.name || '—'}
                  {profileData.student.sections?.name ? ` · Sec ${profileData.student.sections.name}` : ''}
                </span>
              </div>
              <div>
                <span className="text-[#6B6358] block">Father&apos;s Name</span>
                <span className="font-semibold text-[#303030]">{profileData.student.father_name || '—'}</span>
              </div>
              <div>
                <span className="text-[#6B6358] block">Mother&apos;s Name</span>
                <span className="font-semibold text-[#303030]">{profileData.student.mother_name || '—'}</span>
              </div>
              <div>
                <span className="text-[#6B6358] block">Date of Birth / Category</span>
                <span className="font-semibold text-[#303030]">
                  {profileData.student.date_of_birth || '—'} · {profileData.student.admission_category || 'General'}
                </span>
              </div>
              <div>
                <span className="text-[#6B6358] block">Phone &amp; Email</span>
                <span className="font-semibold text-[#303030]">
                  {profileData.student.phone || '—'} · {profileData.student.email}
                </span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[#6B6358] block">Address</span>
                <span className="font-semibold text-[#303030]">{profileData.student.address || '—'}</span>
              </div>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#303030]">Verified Admission Documents</h3>
              {profileData.admissionDocuments.length === 0 ? (
                <p className="text-xs text-[#6B6358]">No admission documents have been uploaded to your profile yet.</p>
              ) : (
                <div className="divide-y divide-[#EFE6D8] border border-[#E8DFCF] rounded-xl px-4">
                  {profileData.admissionDocuments.map((doc) => (
                    <div key={doc.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#303030]">{doc.doc_label}</p>
                        <p className="text-[11px] text-[#6B6358] truncate">{doc.file_name}</p>
                      </div>
                      <Button
                        variant="secondary"
                        className="min-h-[36px] text-xs"
                        onClick={() => void openAdmissionDoc(doc.id)}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>View</span>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
