import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarRange,
  Clock,
  Layers,
  Plus,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/apiClient';
import {
  Button,
  Card,
  EmptyState,
  InputField,
  PageHeader,
  SectionHeader,
  SelectField,
  StatusText,
} from '../components/ui/Primitives';

type SetupTab = 'structure' | 'subjects' | 'faculty' | 'timetable' | 'audit';

interface TeacherAssignmentRow {
  id: string;
  teachers?: { employee_id: string; profiles?: { full_name?: string; email?: string } | null } | null;
  subjects?: { code: string; name: string } | null;
  semesters?: { name: string; number: number } | null;
  sections?: { name: string } | null;
  academic_years?: { name: string } | null;
}

interface AuditLogRow {
  id: string;
  actor_email?: string | null;
  actor_role?: string | null;
  action: string;
  entity_type: string;
  summary: string;
  created_at: string;
}

interface TimetableSlotRow {
  id: string;
  day_of_week: string;
  start_time: string;
  end_time: string;
  room: string;
  semesters?: { name: string; number: number } | null;
  sections?: { name: string; branch: string } | null;
  subjects?: { code: string; name: string } | null;
  teachers?: { employee_id: string; profiles?: { full_name?: string } | null } | null;
}

export function AdminAcademicSetupPage() {
  const { structure, refreshStructure, showToast } = useAuth();
  const [tab, setTab] = useState<SetupTab>('structure');
  const [assignments, setAssignments] = useState<TeacherAssignmentRow[]>([]);
  const [timetableSlots, setTimetableSlots] = useState<TimetableSlotRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [busy, setBusy] = useState(false);

  // Forms
  const [ayForm, setAyForm] = useState({ name: '2025-2026', startDate: '2025-07-15', endDate: '2026-05-30' });
  const [semForm, setSemForm] = useState({ academicYearId: '', number: '5', name: 'Semester 5', term: 'Odd' });
  const [secForm, setSecForm] = useState({ semesterId: '', name: 'A', branch: 'Computer Science & Engineering', capacity: '65' });
  const [subForm, setSubForm] = useState({
    code: '',
    name: '',
    department: 'Computer Science & Engineering',
    credits: '4',
    semesterNumber: '5',
    academicYearId: '',
    semesterId: '',
    subjectType: 'Theory',
  });
  const [teacherForm, setTeacherForm] = useState({
    fullName: '',
    email: '',
    password: '',
    employeeId: '',
    department: 'Computer Science & Engineering',
    designation: 'Associate Professor',
  });
  const [assignForm, setAssignForm] = useState({
    teacherId: '',
    subjectId: '',
    academicYearId: '',
    semesterId: '',
    sectionId: '',
  });
  const [ttForm, setTtForm] = useState({
    semesterId: '',
    sectionId: '',
    subjectId: '',
    teacherId: '',
    dayOfWeek: 'Mon',
    startTime: '09:00',
    endTime: '10:00',
    room: 'AB5-302',
  });

  const loadExtra = useCallback(async () => {
    try {
      const [asgRes, ttRes, logRes] = await Promise.all([
        apiRequest<{ assignments: TeacherAssignmentRow[] }>('/api/admin/teacher-assignments'),
        apiRequest<{ slots: TimetableSlotRow[] }>('/api/admin/timetable'),
        apiRequest<{ logs: AuditLogRow[] }>('/api/admin/audit-logs'),
      ]);
      setAssignments(asgRes.assignments);
      setTimetableSlots(ttRes.slots);
      setAuditLogs(logRes.logs);
    } catch {
      // Handled gracefully
    }
  }, []);

  useEffect(() => {
    void loadExtra();
  }, [loadExtra]);

  const runAction = async (fn: () => Promise<void>, successMessage: string) => {
    setBusy(true);
    try {
      await fn();
      showToast(successMessage);
      await Promise.all([refreshStructure(), loadExtra()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Operation failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="MIT Manipal · Institutional Configuration"
        title="Academic & Faculty Setup"
        subtitle="Configure academic years, semesters, sections, curriculum subjects, faculty accounts, course assignments, weekly timetables, and review audit logs."
      />

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'structure', label: 'Years, Semesters & Sections', icon: CalendarRange },
            { id: 'subjects', label: 'Subjects', icon: BookOpen },
            { id: 'faculty', label: 'Faculty & Assignments', icon: Users },
            { id: 'timetable', label: 'Timetable Slots', icon: Clock },
            { id: 'audit', label: 'Audit Logs', icon: Shield },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#B95A16] text-[#FFFCF7]'
                  : 'bg-[#FFFCF7] text-[#303030] border border-[#DDD1BE] hover:bg-[#F5EDE1]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: ACADEMIC YEARS, SEMESTERS & SECTIONS */}
      {tab === 'structure' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="p-6 space-y-4">
            <SectionHeader title="1. Academic Years" subtitle="Create active academic sessions." />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest('/api/admin/academic-years', { method: 'POST', body: ayForm });
                }, `Academic Year ${ayForm.name} created.`);
              }}
              className="space-y-3"
            >
              <InputField
                id="ay-name"
                label="Academic Year Name"
                placeholder="2025-2026"
                value={ayForm.name}
                onChange={(e) => setAyForm({ ...ayForm, name: e.target.value })}
                required
              />
              <div className="grid grid-cols-2 gap-2">
                <InputField
                  id="ay-start"
                  label="Start Date"
                  type="date"
                  value={ayForm.startDate}
                  onChange={(e) => setAyForm({ ...ayForm, startDate: e.target.value })}
                  required
                />
                <InputField
                  id="ay-end"
                  label="End Date"
                  type="date"
                  value={ayForm.endDate}
                  onChange={(e) => setAyForm({ ...ayForm, endDate: e.target.value })}
                  required
                />
              </div>
              <Button type="submit" disabled={busy} className="w-full">
                <Plus className="w-4 h-4" />
                <span>Add Academic Year</span>
              </Button>
            </form>

            <div className="pt-3 border-t border-[#EFE6D8] space-y-2">
              {structure.academicYears.map((y) => (
                <div key={y.id} className="flex items-center justify-between text-xs py-1">
                  <span className="font-semibold text-[#303030]">{y.name}</span>
                  <StatusText tone={y.is_active ? 'success' : 'neutral'} label={y.is_active ? 'Active' : 'Archived'} />
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <SectionHeader title="2. Semesters" subtitle="Link semesters to an academic year." />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest('/api/admin/semesters', {
                    method: 'POST',
                    body: {
                      academicYearId: semForm.academicYearId,
                      number: Number(semForm.number),
                      name: semForm.name,
                      term: semForm.term,
                    },
                  });
                }, `Created ${semForm.name}.`);
              }}
              className="space-y-3"
            >
              <SelectField
                id="sem-ay"
                label="Academic Year"
                value={semForm.academicYearId}
                onChange={(e) => setSemForm({ ...semForm, academicYearId: e.target.value })}
                required
              >
                <option value="">Select Academic Year</option>
                {structure.academicYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
              </SelectField>
              <div className="grid grid-cols-2 gap-2">
                <InputField
                  id="sem-num"
                  label="Semester #"
                  type="number"
                  min={1}
                  max={12}
                  value={semForm.number}
                  onChange={(e) => setSemForm({ ...semForm, number: e.target.value })}
                  required
                />
                <SelectField
                  id="sem-term"
                  label="Term"
                  value={semForm.term}
                  onChange={(e) => setSemForm({ ...semForm, term: e.target.value })}
                >
                  <option value="Odd">Odd</option>
                  <option value="Even">Even</option>
                  <option value="Summer">Summer</option>
                </SelectField>
              </div>
              <InputField
                id="sem-name"
                label="Display Name"
                placeholder="Semester 5 (Odd)"
                value={semForm.name}
                onChange={(e) => setSemForm({ ...semForm, name: e.target.value })}
                required
              />
              <Button type="submit" disabled={busy} className="w-full">
                <Layers className="w-4 h-4" />
                <span>Add Semester</span>
              </Button>
            </form>

            <div className="pt-3 border-t border-[#EFE6D8] space-y-2 max-h-48 overflow-y-auto">
              {structure.semesters.map((s) => (
                <div key={s.id} className="flex items-center justify-between text-xs py-1">
                  <span className="font-semibold text-[#303030]">{s.name}</span>
                  <span className="text-[#6B6358]">{s.academic_years?.name}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-6 space-y-4">
            <SectionHeader title="3. Sections" subtitle="Define branch sections for each semester." />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest('/api/admin/sections', {
                    method: 'POST',
                    body: {
                      semesterId: secForm.semesterId,
                      name: secForm.name,
                      branch: secForm.branch,
                      capacity: Number(secForm.capacity) || 65,
                    },
                  });
                }, `Section ${secForm.name} created.`);
              }}
              className="space-y-3"
            >
              <SelectField
                id="sec-sem"
                label="Semester"
                value={secForm.semesterId}
                onChange={(e) => setSecForm({ ...secForm, semesterId: e.target.value })}
                required
              >
                <option value="">Select Semester</option>
                {structure.semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.academic_years?.name})
                  </option>
                ))}
              </SelectField>
              <div className="grid grid-cols-2 gap-2">
                <InputField
                  id="sec-name"
                  label="Section Code"
                  placeholder="A"
                  value={secForm.name}
                  onChange={(e) => setSecForm({ ...secForm, name: e.target.value })}
                  required
                />
                <InputField
                  id="sec-cap"
                  label="Capacity"
                  type="number"
                  value={secForm.capacity}
                  onChange={(e) => setSecForm({ ...secForm, capacity: e.target.value })}
                />
              </div>
              <InputField
                id="sec-branch"
                label="Branch"
                value={secForm.branch}
                onChange={(e) => setSecForm({ ...secForm, branch: e.target.value })}
                required
              />
              <Button type="submit" disabled={busy} className="w-full">
                <Plus className="w-4 h-4" />
                <span>Add Section</span>
              </Button>
            </form>

            <div className="pt-3 border-t border-[#EFE6D8] space-y-2 max-h-48 overflow-y-auto">
              {structure.sections.map((sec) => (
                <div key={sec.id} className="flex items-center justify-between text-xs py-1">
                  <span className="font-semibold text-[#303030]">
                    Sec {sec.name} · {sec.branch}
                  </span>
                  <span className="text-[#6B6358]">{sec.semesters?.name}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: SUBJECTS */}
      {tab === 'subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-5 p-6">
            <SectionHeader title="Create Subject" subtitle="Add an MIT Manipal curriculum course." />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest('/api/admin/subjects', {
                    method: 'POST',
                    body: {
                      code: subForm.code,
                      name: subForm.name,
                      department: subForm.department,
                      credits: Number(subForm.credits),
                      semesterNumber: Number(subForm.semesterNumber),
                      academicYearId: subForm.academicYearId || null,
                      semesterId: subForm.semesterId || null,
                      subjectType: subForm.subjectType,
                    },
                  });
                  setSubForm({ ...subForm, code: '', name: '' });
                }, `Subject ${subForm.code.toUpperCase()} added.`);
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <InputField
                  id="sub-code"
                  label="Course Code"
                  placeholder="CSE 3101"
                  value={subForm.code}
                  onChange={(e) => setSubForm({ ...subForm, code: e.target.value })}
                  required
                />
                <InputField
                  id="sub-credits"
                  label="Credits"
                  type="number"
                  min={1}
                  max={10}
                  value={subForm.credits}
                  onChange={(e) => setSubForm({ ...subForm, credits: e.target.value })}
                  required
                />
              </div>
              <InputField
                id="sub-name"
                label="Course Title"
                placeholder="Operating Systems"
                value={subForm.name}
                onChange={(e) => setSubForm({ ...subForm, name: e.target.value })}
                required
              />
              <InputField
                id="sub-dept"
                label="Department"
                value={subForm.department}
                onChange={(e) => setSubForm({ ...subForm, department: e.target.value })}
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <InputField
                  id="sub-semnum"
                  label="Semester Number"
                  type="number"
                  min={1}
                  max={12}
                  value={subForm.semesterNumber}
                  onChange={(e) => setSubForm({ ...subForm, semesterNumber: e.target.value })}
                  required
                />
                <SelectField
                  id="sub-type"
                  label="Type"
                  value={subForm.subjectType}
                  onChange={(e) => setSubForm({ ...subForm, subjectType: e.target.value })}
                >
                  <option value="Theory">Theory</option>
                  <option value="Lab">Lab</option>
                  <option value="Elective">Elective</option>
                  <option value="Project">Project</option>
                </SelectField>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <SelectField
                  id="sub-ay"
                  label="Academic Year"
                  value={subForm.academicYearId}
                  onChange={(e) => setSubForm({ ...subForm, academicYearId: e.target.value })}
                >
                  <option value="">Select Year</option>
                  {structure.academicYears.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  id="sub-sem"
                  label="Linked Semester"
                  value={subForm.semesterId}
                  onChange={(e) => setSubForm({ ...subForm, semesterId: e.target.value })}
                >
                  <option value="">Select Semester</option>
                  {structure.semesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </SelectField>
              </div>
              <Button type="submit" disabled={busy} className="w-full">
                <Plus className="w-4 h-4" />
                <span>Create Subject</span>
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-7 p-6">
            <SectionHeader
              title="Curriculum Subjects"
              subtitle="All configured courses across departments and semesters."
              right={<span className="text-xs font-semibold text-[#6B6358]">{structure.subjects.length} subjects</span>}
            />
            {structure.subjects.length === 0 ? (
              <EmptyState title="No subjects created" description="Add subjects to enable enrollments, recorded lectures, LMS materials, and past papers." />
            ) : (
              <div className="divide-y divide-[#EFE6D8] max-h-[500px] overflow-y-auto">
                {structure.subjects.map((sub) => (
                  <div key={sub.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#303030]">
                        {sub.code} — {sub.name}
                      </p>
                      <p className="text-xs text-[#6B6358]">
                        {sub.department} · Sem {sub.semester_number} · {sub.credits} Credits · {sub.subject_type}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#A85314]">
                      {sub.semesters?.name || 'Unlinked'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: FACULTY & COURSE ASSIGNMENTS */}
      {tab === 'faculty' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-6">
              <SectionHeader title="Provision Faculty Account" subtitle="Creates a Faculty portal login and profile." />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest('/api/admin/teachers', { method: 'POST', body: teacherForm });
                    setTeacherForm({
                      fullName: '',
                      email: '',
                      password: '',
                      employeeId: '',
                      department: 'Computer Science & Engineering',
                      designation: 'Associate Professor',
                    });
                  }, `Faculty account created for ${teacherForm.fullName}.`);
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-2 gap-3">
                  <InputField
                    id="tc-name"
                    label="Full Name"
                    placeholder="Dr. Arvind Shenoy"
                    value={teacherForm.fullName}
                    onChange={(e) => setTeacherForm({ ...teacherForm, fullName: e.target.value })}
                    required
                  />
                  <InputField
                    id="tc-emp"
                    label="Employee ID"
                    placeholder="MIT-CSE-104"
                    value={teacherForm.employeeId}
                    onChange={(e) => setTeacherForm({ ...teacherForm, employeeId: e.target.value })}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <InputField
                    id="tc-email"
                    label="Email"
                    type="email"
                    placeholder="faculty@manipal.edu"
                    value={teacherForm.email}
                    onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })}
                    required
                  />
                  <InputField
                    id="tc-pass"
                    label="Initial Password"
                    type="password"
                    minLength={8}
                    value={teacherForm.password}
                    onChange={(e) => setTeacherForm({ ...teacherForm, password: e.target.value })}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <InputField
                    id="tc-dept"
                    label="Department"
                    value={teacherForm.department}
                    onChange={(e) => setTeacherForm({ ...teacherForm, department: e.target.value })}
                    required
                  />
                  <InputField
                    id="tc-desig"
                    label="Designation"
                    value={teacherForm.designation}
                    onChange={(e) => setTeacherForm({ ...teacherForm, designation: e.target.value })}
                    required
                  />
                </div>
                <Button type="submit" disabled={busy} className="w-full">
                  <UserPlus className="w-4 h-4" />
                  <span>Create Faculty Account</span>
                </Button>
              </form>
            </Card>

            <Card className="p-6">
              <SectionHeader
                title="Assign Faculty to Subject & Section"
                subtitle="Controls which courses a teacher can manage under strict RBAC."
              />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    await apiRequest('/api/admin/teacher-assignments', {
                      method: 'POST',
                      body: {
                        ...assignForm,
                        sectionId: assignForm.sectionId || null,
                      },
                    });
                  }, 'Course assigned to faculty member.');
                }}
                className="space-y-3"
              >
                <SelectField
                  id="asg-tc"
                  label="Faculty Member"
                  value={assignForm.teacherId}
                  onChange={(e) => setAssignForm({ ...assignForm, teacherId: e.target.value })}
                  required
                >
                  <option value="">Select Teacher</option>
                  {structure.teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} ({t.employee_id})
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  id="asg-sub"
                  label="Subject"
                  value={assignForm.subjectId}
                  onChange={(e) => setAssignForm({ ...assignForm, subjectId: e.target.value })}
                  required
                >
                  <option value="">Select Subject</option>
                  {structure.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </SelectField>
                <div className="grid grid-cols-3 gap-2">
                  <SelectField
                    id="asg-ay"
                    label="Year"
                    value={assignForm.academicYearId}
                    onChange={(e) => setAssignForm({ ...assignForm, academicYearId: e.target.value })}
                    required
                  >
                    <option value="">Year</option>
                    {structure.academicYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField
                    id="asg-sem"
                    label="Semester"
                    value={assignForm.semesterId}
                    onChange={(e) => setAssignForm({ ...assignForm, semesterId: e.target.value })}
                    required
                  >
                    <option value="">Semester</option>
                    {structure.semesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField
                    id="asg-sec"
                    label="Section"
                    value={assignForm.sectionId}
                    onChange={(e) => setAssignForm({ ...assignForm, sectionId: e.target.value })}
                  >
                    <option value="">All</option>
                    {structure.sections.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        Sec {sec.name}
                      </option>
                    ))}
                  </SelectField>
                </div>
                <Button type="submit" disabled={busy} className="w-full">
                  <Plus className="w-4 h-4" />
                  <span>Assign Course</span>
                </Button>
              </form>
            </Card>
          </div>

          <Card className="p-6">
            <SectionHeader title="Active Faculty Course Assignments" />
            {assignments.length === 0 ? (
              <EmptyState title="No faculty assignments yet" description="Assign faculty members to subjects above." />
            ) : (
              <div className="divide-y divide-[#EFE6D8]">
                {assignments.map((a) => (
                  <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#303030]">
                        {a.teachers?.profiles?.full_name} ({a.teachers?.employee_id}) → {a.subjects?.code} — {a.subjects?.name}
                      </p>
                      <p className="text-xs text-[#6B6358]">
                        {a.academic_years?.name} · {a.semesters?.name}
                        {a.sections?.name ? ` · Sec ${a.sections.name}` : ' · All Sections'}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      onClick={() =>
                        void runAction(async () => {
                          await apiRequest(`/api/admin/teacher-assignments/${a.id}`, {
                            method: 'DELETE',
                          });
                        }, 'Assignment removed.')
                      }
                    >
                      <Trash2 className="w-4 h-4 text-[#C0453A]" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 4: TIMETABLE */}
      {tab === 'timetable' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-5 p-6">
            <SectionHeader
              title="Publish Weekly Timetable Slot"
              subtitle="Slots automatically appear on students' dashboards for the linked semester."
            />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAction(async () => {
                  await apiRequest('/api/admin/timetable', {
                    method: 'POST',
                    body: {
                      ...ttForm,
                      sectionId: ttForm.sectionId || null,
                      teacherId: ttForm.teacherId || null,
                    },
                  });
                }, 'Timetable slot published.');
              }}
              className="space-y-3"
            >
              <SelectField
                id="tt-sem"
                label="Semester"
                value={ttForm.semesterId}
                onChange={(e) => setTtForm({ ...ttForm, semesterId: e.target.value })}
                required
              >
                <option value="">Select Semester</option>
                {structure.semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </SelectField>
              <SelectField
                id="tt-sub"
                label="Subject"
                value={ttForm.subjectId}
                onChange={(e) => setTtForm({ ...ttForm, subjectId: e.target.value })}
                required
              >
                <option value="">Select Subject</option>
                {structure.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </SelectField>
              <div className="grid grid-cols-2 gap-3">
                <SelectField
                  id="tt-sec"
                  label="Section (Optional)"
                  value={ttForm.sectionId}
                  onChange={(e) => setTtForm({ ...ttForm, sectionId: e.target.value })}
                >
                  <option value="">All Sections</option>
                  {structure.sections.map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      Sec {sec.name} ({sec.branch})
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  id="tt-tc"
                  label="Faculty (Optional)"
                  value={ttForm.teacherId}
                  onChange={(e) => setTtForm({ ...ttForm, teacherId: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {structure.teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <SelectField
                  id="tt-day"
                  label="Day of Week"
                  value={ttForm.dayOfWeek}
                  onChange={(e) => setTtForm({ ...ttForm, dayOfWeek: e.target.value })}
                >
                  {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </SelectField>
                <InputField
                  id="tt-room"
                  label="Room / Lab"
                  value={ttForm.room}
                  onChange={(e) => setTtForm({ ...ttForm, room: e.target.value })}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <InputField
                  id="tt-start"
                  label="Start Time"
                  type="time"
                  value={ttForm.startTime}
                  onChange={(e) => setTtForm({ ...ttForm, startTime: e.target.value })}
                  required
                />
                <InputField
                  id="tt-end"
                  label="End Time"
                  type="time"
                  value={ttForm.endTime}
                  onChange={(e) => setTtForm({ ...ttForm, endTime: e.target.value })}
                  required
                />
              </div>
              <Button type="submit" disabled={busy} className="w-full">
                <Plus className="w-4 h-4" />
                <span>Add Timetable Slot</span>
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-7 p-6">
            <SectionHeader
              title="Published Weekly Timetable"
              subtitle="All active timetable slots synced to student dashboards."
              right={<span className="text-xs font-semibold text-[#6B6358]">{timetableSlots.length} slot(s)</span>}
            />
            {timetableSlots.length === 0 ? (
              <EmptyState
                title="No timetable slots published"
                description="Add class periods on the left to publish them to enrolled students."
              />
            ) : (
              <div className="divide-y divide-[#EFE6D8] max-h-[520px] overflow-y-auto">
                {timetableSlots.map((slot) => (
                  <div key={slot.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#A85314]">
                        {slot.day_of_week} · {slot.start_time} – {slot.end_time} · {slot.room}
                      </div>
                      <p className="text-sm font-semibold text-[#303030] mt-0.5">
                        {slot.subjects?.code} — {slot.subjects?.name}
                      </p>
                      <p className="text-xs text-[#6B6358]">
                        {slot.semesters?.name}
                        {slot.sections?.name ? ` · Sec ${slot.sections.name}` : ''}
                        {slot.teachers?.profiles?.full_name ? ` · ${slot.teachers.profiles.full_name}` : ''}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      onClick={() =>
                        void runAction(async () => {
                          await apiRequest(`/api/admin/timetable/${slot.id}`, { method: 'DELETE' });
                        }, 'Timetable slot removed.')
                      }
                    >
                      <Trash2 className="w-4 h-4 text-[#C0453A]" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 5: AUDIT LOGS */}
      {tab === 'audit' && (
        <Card className="p-6">
          <SectionHeader
            title="Institutional Audit Trail"
            subtitle="Complete chronological log of administrative, grading, attendance, and content actions."
          />
          {auditLogs.length === 0 ? (
            <EmptyState title="No audit events logged yet" description="Actions performed across the platform will be logged automatically." />
          ) : (
            <div className="divide-y divide-[#EFE6D8] max-h-[540px] overflow-y-auto">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#A85314]">{log.action}</span>
                      <span className="text-[11px] text-[#6B6358]">({log.entity_type})</span>
                    </div>
                    <p className="text-xs text-[#303030] mt-0.5">{log.summary}</p>
                    <p className="text-[11px] text-[#6B6358]">
                      Actor: {log.actor_email || 'System'} · Role: {log.actor_role || 'system'}
                    </p>
                  </div>
                  <span className="text-[11px] text-[#6B6358] tabular-nums shrink-0">
                    {new Date(log.created_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
