import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardList,
  FileText,
  GraduationCap,
  RefreshCw,
  Users,
  Video,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/apiClient';
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  SectionHeader,
  SkeletonCard,
  StatCard,
  StatusText,
} from '../components/ui/Primitives';

interface TeacherOverviewData {
  assignments: Array<{
    id: string;
    subject_id: string;
    subjects?: { id: string; code: string; name: string; credits: number; subject_type: string } | null;
    semesters?: { id: string; name: string; number: number } | null;
    sections?: { id: string; name: string; branch: string } | null;
    academic_years?: { id: string; name: string } | null;
  }>;
  enrolledStudents: Array<{
    subject_id: string;
    students?: {
      id: string;
      registration_number: string;
      full_name: string;
      email: string;
      sections?: { name: string } | null;
    } | null;
  }>;
  recentLectures: Array<{
    id: string;
    title: string;
    topic: string;
    lecture_date: string;
    subjects?: { code: string; name: string } | null;
  }>;
  recentMaterials: Array<{
    id: string;
    title: string;
    file_name: string;
    subjects?: { code: string; name: string } | null;
  }>;
  activeAssignments: Array<{
    id: string;
    title: string;
    due_date: string;
    max_marks: number;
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
}

export function TeacherDashboardPage() {
  const { user, navigate, showToast } = useAuth();
  const [data, setData] = useState<TeacherOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<TeacherOverviewData>('/api/academics/teacher-overview');
      setData(res);
      if (!selectedSubjectId && res.assignments[0]?.subject_id) {
        setSelectedSubjectId(res.assignments[0].subject_id);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load faculty dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedSubjectId, showToast]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const uniqueStudentCount = useMemo(() => {
    const ids = new Set<string>();
    for (const e of data?.enrolledStudents ?? []) {
      if (e.students?.id) ids.add(e.students.id);
    }
    return ids.size;
  }, [data]);

  const rosterForSubject = useMemo(() => {
    return (data?.enrolledStudents ?? [])
      .filter((e) => !selectedSubjectId || e.subject_id === selectedSubjectId)
      .map((e) => e.students)
      .filter(Boolean);
  }, [data, selectedSubjectId]);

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

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="MIT Manipal · Faculty Workspace"
        title={`Welcome, ${user?.fullName ?? 'Faculty Member'}`}
        subtitle="Manage only your assigned subjects and sections: attendance, internal marks, recorded lectures, LMS notes, assignments, and PYQ uploads."
        actions={
          <>
            <Button variant="secondary" onClick={() => void loadOverview()} disabled={loading}>
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
            <Button onClick={() => navigate('academic-records')}>
              <GraduationCap className="w-4 h-4" />
              <span>Enter Attendance / Marks</span>
            </Button>
          </>
        }
      />

      {/* Faculty KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Assigned Courses"
          value={data?.assignments.length ?? 0}
          icon={<BookOpen className="w-4 h-4" />}
          status={<StatusText tone="neutral" label="Current academic term" />}
        />
        <StatCard
          label="Enrolled Students"
          value={uniqueStudentCount}
          icon={<Users className="w-4 h-4" />}
          status={<StatusText tone="neutral" label="Across your subjects" />}
        />
        <StatCard
          label="Recorded Lectures"
          value={data?.recentLectures.length ?? 0}
          icon={<Video className="w-4 h-4" />}
          action={
            <button
              type="button"
              onClick={() => navigate('lectures')}
              className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
            >
              Upload
            </button>
          }
        />
        <StatCard
          label="Active Assignments"
          value={data?.activeAssignments.length ?? 0}
          icon={<ClipboardList className="w-4 h-4" />}
          action={
            <button
              type="button"
              onClick={() => navigate('lms')}
              className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
            >
              Manage
            </button>
          }
        />
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card interactive className="p-5 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#303030]">Upload Recorded Lecture</h3>
            <p className="text-xs text-[#6B6358] mt-0.5">
              Publish lecture recordings with automatic searchable transcripts.
            </p>
          </div>
          <Button variant="secondary" onClick={() => navigate('lectures')}>
            <Video className="w-4 h-4" />
          </Button>
        </Card>
        <Card interactive className="p-5 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#303030]">LMS Materials & Assignments</h3>
            <p className="text-xs text-[#6B6358] mt-0.5">
              Publish module PDFs, grade submissions, and post announcements.
            </p>
          </div>
          <Button variant="secondary" onClick={() => navigate('lms')}>
            <BookOpen className="w-4 h-4" />
          </Button>
        </Card>
        <Card interactive className="p-5 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#303030]">Upload PYQ Question Papers</h3>
            <p className="text-xs text-[#6B6358] mt-0.5">
              Add past exam PDFs for student revision and AI test generation.
            </p>
          </div>
          <Button variant="secondary" onClick={() => navigate('pyqs')}>
            <FileText className="w-4 h-4" />
          </Button>
        </Card>
      </div>

      {/* Assigned Courses + Student Roster */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="xl:col-span-5 p-6">
          <SectionHeader
            title="Your Assigned Subjects & Sections"
            subtitle="Select a course to inspect its enrolled student roster."
          />
          {!data || data.assignments.length === 0 ? (
            <EmptyState
              title="No subjects assigned yet"
              description="Ask an Administrator to assign subjects and sections to your faculty profile."
            />
          ) : (
            <div className="space-y-2.5">
              {data.assignments.map((asg) => {
                const active = selectedSubjectId === asg.subject_id;
                return (
                  <button
                    key={asg.id}
                    type="button"
                    onClick={() => setSelectedSubjectId(asg.subject_id)}
                    className={`w-full text-left rounded-xl p-4 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F8DFCA]/60 border-[#E78733]'
                        : 'bg-[#FDF9F2] border-[#E8DFCF] hover:border-[#D5C6AE]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#A85314]">
                        {asg.subjects?.code} · {asg.subjects?.credits} Credits
                      </span>
                      <span className="text-[11px] text-[#6B6358]">
                        {asg.semesters?.name}
                        {asg.sections?.name ? ` · Sec ${asg.sections.name}` : ''}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-[#303030] mt-1">{asg.subjects?.name}</p>
                    <p className="text-xs text-[#6B6358] mt-0.5">{asg.academic_years?.name}</p>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        <Card className="xl:col-span-7 p-6">
          <SectionHeader
            title="Enrolled Student Roster"
            subtitle="Students enrolled in the selected assigned subject."
            right={
              <span className="text-xs font-semibold text-[#6B6358] tabular-nums">
                {rosterForSubject.length} student(s)
              </span>
            }
          />
          {rosterForSubject.length === 0 ? (
            <EmptyState
              title="No students enrolled"
              description="Once students are enrolled in this course by an Administrator, they will appear here."
            />
          ) : (
            <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E8DFCF] text-[11px] font-bold text-[#6B6358] uppercase">
                    <th className="py-2.5 pr-4">Reg. No.</th>
                    <th className="py-2.5 px-3">Student Name</th>
                    <th className="py-2.5 px-3">Email</th>
                    <th className="py-2.5 pl-3 text-right">Section</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFE6D8] text-sm">
                  {rosterForSubject.map((st) =>
                    st ? (
                      <tr key={st.id}>
                        <td className="py-2.5 pr-4 font-semibold tabular-nums text-[#303030]">
                          {st.registration_number}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#303030]">{st.full_name}</td>
                        <td className="py-2.5 px-3 text-xs text-[#6B6358]">{st.email}</td>
                        <td className="py-2.5 pl-3 text-right text-xs text-[#6B6358]">
                          {st.sections?.name || '—'}
                        </td>
                      </tr>
                    ) : null
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
