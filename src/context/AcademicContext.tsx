import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_ACTIVITIES,
  INITIAL_ASSIGNMENTS,
  INITIAL_COURSES,
  INITIAL_LECTURES,
  INITIAL_NOTIFICATIONS,
  INITIAL_PYQS,
  INITIAL_ROSTER,
  INITIAL_STUDY_MATERIALS,
  INITIAL_SUBMISSIONS,
  INITIAL_SYSTEM_CONFIG,
  INITIAL_TEST_HISTORY,
  INITIAL_USERS,
  ROLE_ALLOWED_ROUTES,
  ROLE_PROFILES,
} from '../data/mockAcademicData';
import type {
  ActivityItem,
  AssignmentItem,
  CourseRecord,
  ImpartusLecture,
  ModuleRoute,
  NotificationItem,
  PlatformUser,
  PyqPaper,
  RoleProfile,
  RosterStudent,
  StudentSubmission,
  StudyMaterial,
  SystemConfig,
  TestAttemptSummary,
  UserRole,
} from '../types/academic';

const STORAGE_KEY = 'mit_manipal_academic_portal_v3';
const LEGACY_STORAGE_KEYS = [
  'mit_manipal_academic_portal_v2',
  'mit_manipal_academic_portal_v1',
];

interface ToastState {
  id: number;
  message: string;
  tone: 'neutral' | 'success' | 'warning' | 'error';
}

interface AcademicContextValue {
  role: UserRole;
  profile: RoleProfile;
  activeRoute: ModuleRoute;
  allowedRoutes: ModuleRoute[];
  setRole: (nextRole: UserRole) => void;
  navigate: (route: ModuleRoute) => void;
  impartusSubjectFilter: string;
  setImpartusSubjectFilter: (courseCode: string) => void;
  openImpartusForSubject: (courseCode: string) => void;

  courses: CourseRecord[];
  assignments: AssignmentItem[];
  submissions: StudentSubmission[];
  roster: RosterStudent[];
  lectures: ImpartusLecture[];
  pyqs: PyqPaper[];
  studyMaterials: StudyMaterial[];
  users: PlatformUser[];
  notifications: NotificationItem[];
  activities: ActivityItem[];
  testHistory: TestAttemptSummary[];
  systemConfig: SystemConfig;

  customLogoUrl: string | null;
  setCustomLogoUrl: (url: string | null) => void;
  reduceMotion: boolean;
  setReduceMotion: (val: boolean) => void;
  emailAlerts: boolean;
  setEmailAlerts: (val: boolean) => void;
  attendanceAlerts: boolean;
  setAttendanceAlerts: (val: boolean) => void;

  // Interactive handlers
  submitAssignment: (assignmentId: string, fileName: string) => void;
  createAssignment: (input: {
    courseCode: string;
    title: string;
    description: string;
    dueDate: string;
    maxMarks: number;
  }) => void;
  gradeSubmission: (submissionId: string, marks: number, feedback: string) => void;
  toggleRosterAttendance: (studentId: string) => void;
  saveAttendanceSession: (courseCode: string) => void;
  uploadLecture: (lecture: Omit<ImpartusLecture, 'id' | 'views' | 'watchedSec' | 'status'>) => void;
  updateLectureProgress: (lectureId: string, watchedSec: number) => void;
  uploadPyq: (pyq: Omit<PyqPaper, 'id' | 'downloads' | 'status'>) => void;
  incrementPyqDownload: (pyqId: string) => void;
  moderatePyq: (pyqId: string, decision: 'Approved' | 'Rejected') => void;
  moderateLecture: (lectureId: string, decision: 'Approved' | 'Rejected') => void;
  toggleStudyMaterial: (materialId: string) => void;
  addPlatformUser: (user: Omit<PlatformUser, 'id' | 'lastActive'>) => void;
  updateUserRole: (userId: string, role: UserRole) => void;
  toggleUserStatus: (userId: string) => void;
  addCourse: (course: Omit<CourseRecord, 'id' | 'attended' | 'totalClasses' | 'midSem' | 'internal' | 'predictedGrade'>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  recordTestAttempt: (attempt: Omit<TestAttemptSummary, 'id' | 'completedAt'>) => void;
  updateSystemConfig: (partial: Partial<SystemConfig>) => void;
  resetDemoData: () => void;

  toast: ToastState | null;
  showToast: (message: string, tone?: ToastState['tone']) => void;
  dismissToast: () => void;
}

const AcademicContext = createContext<AcademicContextValue | null>(null);

interface PersistedState {
  role: UserRole;
  courses: CourseRecord[];
  assignments: AssignmentItem[];
  submissions: StudentSubmission[];
  roster: RosterStudent[];
  lectures: ImpartusLecture[];
  pyqs: PyqPaper[];
  studyMaterials: StudyMaterial[];
  users: PlatformUser[];
  notifications: NotificationItem[];
  activities: ActivityItem[];
  testHistory: TestAttemptSummary[];
  systemConfig: SystemConfig;
  customLogoUrl: string | null;
  reduceMotion: boolean;
  emailAlerts: boolean;
  attendanceAlerts: boolean;
}

function loadPersisted(): Partial<PersistedState> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as Partial<PersistedState>;
    }
    // Preserve custom institutional logo preference across storage schema upgrades
    for (const key of LEGACY_STORAGE_KEYS) {
      const legacyRaw = window.localStorage.getItem(key);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw) as Partial<PersistedState>;
        if (legacy.customLogoUrl) {
          return { customLogoUrl: legacy.customLogoUrl };
        }
      }
    }
    return {};
  } catch {
    return {};
  }
}

export function AcademicProvider({ children }: { children: React.ReactNode }) {
  const persisted = useMemo(() => loadPersisted(), []);

  const [role, setRoleState] = useState<UserRole>(persisted.role ?? 'student');
  const [activeRoute, setActiveRoute] = useState<ModuleRoute>('dashboard');
  const [impartusSubjectFilter, setImpartusSubjectFilter] = useState<string>('All');

  const [courses, setCourses] = useState<CourseRecord[]>(persisted.courses ?? INITIAL_COURSES);
  const [assignments, setAssignments] = useState<AssignmentItem[]>(persisted.assignments ?? INITIAL_ASSIGNMENTS);
  const [submissions, setSubmissions] = useState<StudentSubmission[]>(persisted.submissions ?? INITIAL_SUBMISSIONS);
  const [roster, setRoster] = useState<RosterStudent[]>(persisted.roster ?? INITIAL_ROSTER);
  const [lectures, setLectures] = useState<ImpartusLecture[]>(persisted.lectures ?? INITIAL_LECTURES);
  const [pyqs, setPyqs] = useState<PyqPaper[]>(persisted.pyqs ?? INITIAL_PYQS);
  const [studyMaterials, setStudyMaterials] = useState<StudyMaterial[]>(
    persisted.studyMaterials ?? INITIAL_STUDY_MATERIALS
  );
  const [users, setUsers] = useState<PlatformUser[]>(persisted.users ?? INITIAL_USERS);
  const [notifications, setNotifications] = useState<NotificationItem[]>(
    persisted.notifications ?? INITIAL_NOTIFICATIONS
  );
  const [activities, setActivities] = useState<ActivityItem[]>(persisted.activities ?? INITIAL_ACTIVITIES);
  const [testHistory, setTestHistory] = useState<TestAttemptSummary[]>(
    persisted.testHistory ?? INITIAL_TEST_HISTORY
  );
  const [systemConfig, setSystemConfig] = useState<SystemConfig>(
    persisted.systemConfig ?? INITIAL_SYSTEM_CONFIG
  );

  const [customLogoUrl, setCustomLogoUrl] = useState<string | null>(persisted.customLogoUrl ?? null);
  const [reduceMotion, setReduceMotion] = useState<boolean>(persisted.reduceMotion ?? false);
  const [emailAlerts, setEmailAlerts] = useState<boolean>(persisted.emailAlerts ?? true);
  const [attendanceAlerts, setAttendanceAlerts] = useState<boolean>(persisted.attendanceAlerts ?? true);

  const [toast, setToast] = useState<ToastState | null>(null);

  const allowedRoutes = ROLE_ALLOWED_ROUTES[role];
  const profile = ROLE_PROFILES[role];

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduceMotion);
  }, [reduceMotion]);

  useEffect(() => {
    const payload: PersistedState = {
      role,
      courses,
      assignments,
      submissions,
      roster,
      lectures,
      pyqs,
      studyMaterials,
      users,
      notifications,
      activities,
      testHistory,
      systemConfig,
      customLogoUrl,
      reduceMotion,
      emailAlerts,
      attendanceAlerts,
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota issues cleanly
    }
  }, [
    role,
    courses,
    assignments,
    submissions,
    roster,
    lectures,
    pyqs,
    studyMaterials,
    users,
    notifications,
    activities,
    testHistory,
    systemConfig,
    customLogoUrl,
    reduceMotion,
    emailAlerts,
    attendanceAlerts,
  ]);

  const showToast = (message: string, tone: ToastState['tone'] = 'success') => {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 3600);
  };

  const dismissToast = () => setToast(null);

  const pushActivity = (action: string, meta: string, roles: UserRole[], tone: ActivityItem['tone'] = 'neutral') => {
    setActivities((prev) => [
      {
        id: `act-${Date.now()}`,
        roles,
        action,
        meta,
        timeAgo: 'Just now',
        tone,
      },
      ...prev.slice(0, 19),
    ]);
  };

  const setRole = (nextRole: UserRole) => {
    setRoleState(nextRole);
    const nextAllowed = ROLE_ALLOWED_ROUTES[nextRole];
    if (!nextAllowed.includes(activeRoute)) {
      setActiveRoute('dashboard');
    }
    showToast(`Switched preview to ${ROLE_PROFILES[nextRole].name} (${nextRole.charAt(0).toUpperCase() + nextRole.slice(1)})`, 'neutral');
  };

  const navigate = (route: ModuleRoute) => {
    if (!allowedRoutes.includes(route)) {
      setActiveRoute('dashboard');
      return;
    }
    setActiveRoute(route);
  };

  const openImpartusForSubject = (courseCode: string) => {
    setImpartusSubjectFilter(courseCode);
    navigate('impartus');
  };

  const submitAssignment = (assignmentId: string, fileName: string) => {
    const target = assignments.find((a) => a.id === assignmentId);
    setAssignments((prev) =>
      prev.map((a) =>
        a.id === assignmentId
          ? {
              ...a,
              status: 'Submitted',
              submittedFile: fileName,
              submittedAt: 'Just now',
              submittedCount: (a.submittedCount ?? 0) + 1,
            }
          : a
      )
    );
    if (target) {
      setSubmissions((prev) => [
        {
          id: `sub-${Date.now()}`,
          assignmentId,
          studentName: ROLE_PROFILES.student.name,
          regNo: ROLE_PROFILES.student.idNumber,
          submittedAt: 'Just now',
          fileName,
          maxMarks: target.maxMarks,
          status: 'Needs Grading',
        },
        ...prev,
      ]);
      pushActivity(`Submitted ${target.title}`, `LMS · ${target.courseCode}`, ['student', 'teacher'], 'success');
      showToast(`Submitted "${fileName}" for ${target.courseCode}.`);
    }
  };

  const createAssignment = (input: {
    courseCode: string;
    title: string;
    description: string;
    dueDate: string;
    maxMarks: number;
  }) => {
    const course = courses.find((c) => c.code === input.courseCode);
    const created: AssignmentItem = {
      id: `asg-${Date.now()}`,
      semester: course?.semester ?? 5,
      term: `${systemConfig.activeTerm.split('(')[0].trim()} ${systemConfig.academicYear}`,
      courseCode: input.courseCode,
      courseName: course?.name ?? input.courseCode,
      title: input.title,
      description: input.description,
      dueDate: input.dueDate,
      maxMarks: input.maxMarks,
      status: 'Pending',
      totalStudents: course?.enrolledCount ?? 64,
      submittedCount: 0,
    };
    setAssignments((prev) => [created, ...prev]);
    pushActivity(`Published assignment: ${input.title}`, `LMS · ${input.courseCode}`, ['teacher', 'student'], 'success');
    showToast(`Published "${input.title}" to ${input.courseCode}.`);
  };

  const gradeSubmission = (submissionId: string, marks: number, feedback: string) => {
    const target = submissions.find((s) => s.id === submissionId);
    setSubmissions((prev) =>
      prev.map((s) =>
        s.id === submissionId
          ? {
              ...s,
              marks,
              feedback,
              status: 'Graded',
            }
          : s
      )
    );
    if (target && target.regNo === ROLE_PROFILES.student.idNumber) {
      setAssignments((prev) =>
        prev.map((a) =>
          a.id === target.assignmentId
            ? { ...a, status: 'Graded', obtainedMarks: marks, feedback }
            : a
        )
      );
    }
    if (target) {
      pushActivity(`Graded ${target.studentName} (${marks}/${target.maxMarks})`, `LMS Grading`, ['teacher'], 'success');
      showToast(`Saved grade (${marks}/${target.maxMarks}) for ${target.studentName}.`);
    }
  };

  const toggleRosterAttendance = (studentId: string) => {
    setRoster((prev) =>
      prev.map((st) => (st.id === studentId ? { ...st, presentToday: !st.presentToday } : st))
    );
  };

  const saveAttendanceSession = (courseCode: string) => {
    const presentCount = roster.filter((r) => r.presentToday).length;
    const studentSelf = roster.find((r) => r.regNo === ROLE_PROFILES.student.idNumber);
    setCourses((prev) =>
      prev.map((c) =>
        c.code === courseCode
          ? {
              ...c,
              totalClasses: c.totalClasses + 1,
              attended: c.attended + (studentSelf?.presentToday ? 1 : 0),
            }
          : c
      )
    );
    setRoster((prev) =>
      prev.map((r) => ({
        ...r,
        overallAttendance: Math.min(
          100,
          Math.max(50, Math.round((r.overallAttendance * 34 + (r.presentToday ? 100 : 0)) / 35))
        ),
      }))
    );
    pushActivity(
      `Saved attendance for ${courseCode} (${presentCount}/${roster.length} present)`,
      'SLCM Attendance Register',
      ['teacher', 'student'],
      'success'
    );
    showToast(`Attendance saved for ${courseCode}: ${presentCount} of ${roster.length} present.`);
  };

  const uploadLecture = (lecture: Omit<ImpartusLecture, 'id' | 'views' | 'watchedSec' | 'status'>) => {
    const status = systemConfig.autoApproveFacultyLectures ? 'Approved' : 'Pending';
    const created: ImpartusLecture = {
      ...lecture,
      id: `lec-${Date.now()}`,
      views: 0,
      watchedSec: 0,
      status,
    };
    setLectures((prev) => [created, ...prev]);
    pushActivity(
      `Uploaded Impartus lecture: ${lecture.title}`,
      `Impartus · ${lecture.courseCode}`,
      ['teacher', 'admin'],
      status === 'Approved' ? 'success' : 'warning'
    );
    showToast(
      status === 'Approved'
        ? `Lecture "${lecture.title}" published live.`
        : `Lecture "${lecture.title}" submitted for Admin moderation.`
    );
  };

  const updateLectureProgress = (lectureId: string, watchedSec: number) => {
    setLectures((prev) =>
      prev.map((l) =>
        l.id === lectureId
          ? { ...l, watchedSec: Math.min(l.durationSec, Math.max(0, watchedSec)) }
          : l
      )
    );
  };

  const uploadPyq = (pyq: Omit<PyqPaper, 'id' | 'downloads' | 'status'>) => {
    const created: PyqPaper = {
      ...pyq,
      id: `pyq-${Date.now()}`,
      downloads: 0,
      status: 'Pending',
    };
    setPyqs((prev) => [created, ...prev]);
    pushActivity(
      `Uploaded PYQ paper: ${pyq.courseCode} (${pyq.year} ${pyq.examType})`,
      'PYQ Repository',
      ['teacher', 'admin'],
      'warning'
    );
    showToast(`Uploaded ${pyq.courseCode} ${pyq.year} paper to moderation queue.`);
  };

  const incrementPyqDownload = (pyqId: string) => {
    setPyqs((prev) =>
      prev.map((p) => (p.id === pyqId ? { ...p, downloads: p.downloads + 1 } : p))
    );
  };

  const moderatePyq = (pyqId: string, decision: 'Approved' | 'Rejected') => {
    const target = pyqs.find((p) => p.id === pyqId);
    if (decision === 'Rejected') {
      setPyqs((prev) => prev.filter((p) => p.id !== pyqId));
    } else {
      setPyqs((prev) =>
        prev.map((p) => (p.id === pyqId ? { ...p, status: 'Approved' } : p))
      );
    }
    if (target) {
      pushActivity(
        `${decision} PYQ: ${target.courseCode} ${target.year} ${target.examType}`,
        'Content Moderation',
        ['admin', 'teacher'],
        decision === 'Approved' ? 'success' : 'error'
      );
      showToast(`${decision} "${target.title}".`, decision === 'Approved' ? 'success' : 'warning');
    }
  };

  const moderateLecture = (lectureId: string, decision: 'Approved' | 'Rejected') => {
    const target = lectures.find((l) => l.id === lectureId);
    if (decision === 'Rejected') {
      setLectures((prev) => prev.filter((l) => l.id !== lectureId));
    } else {
      setLectures((prev) =>
        prev.map((l) => (l.id === lectureId ? { ...l, status: 'Approved' } : l))
      );
    }
    if (target) {
      pushActivity(
        `${decision} Impartus lecture: ${target.courseCode} — ${target.title}`,
        'Content Moderation',
        ['admin', 'teacher'],
        decision === 'Approved' ? 'success' : 'error'
      );
      showToast(`${decision} "${target.title}".`, decision === 'Approved' ? 'success' : 'warning');
    }
  };

  const toggleStudyMaterial = (materialId: string) => {
    setStudyMaterials((prev) =>
      prev.map((m) => (m.id === materialId ? { ...m, enabled: !m.enabled } : m))
    );
  };

  const addPlatformUser = (user: Omit<PlatformUser, 'id' | 'lastActive'>) => {
    const created: PlatformUser = {
      ...user,
      id: `u-${Date.now()}`,
      lastActive: 'Just added',
    };
    setUsers((prev) => [created, ...prev]);
    pushActivity(`Provisioned ${user.role} account for ${user.name}`, `User Management · ${user.department}`, ['admin'], 'success');
    showToast(`Added ${user.name} (${user.role}).`);
  };

  const updateUserRole = (userId: string, nextRole: UserRole) => {
    const target = users.find((u) => u.id === userId);
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role: nextRole } : u)));
    if (target) {
      pushActivity(`Updated ${target.name} role to ${nextRole}`, 'User Management', ['admin'], 'neutral');
      showToast(`Updated ${target.name} to ${nextRole}.`);
    }
  };

  const toggleUserStatus = (userId: string) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.id === userId ? { ...u, status: u.status === 'Active' ? 'Inactive' : 'Active' } : u
      )
    );
  };

  const addCourse = (
    course: Omit<CourseRecord, 'id' | 'attended' | 'totalClasses' | 'midSem' | 'internal' | 'predictedGrade'>
  ) => {
    const created: CourseRecord = {
      ...course,
      id: `c-${Date.now()}`,
      attended: 0,
      totalClasses: 0,
      midSem: 0,
      internal: 0,
      predictedGrade: '—',
    };
    setCourses((prev) => [created, ...prev]);
    pushActivity(`Added subject ${course.code} — ${course.name}`, `Course Setup · Sem ${course.semester}`, ['admin'], 'success');
    showToast(`Created course ${course.code} (${course.credits} credits).`);
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, unread: false } : n)));
  };

  const markAllNotificationsRead = () => {
    setNotifications((prev) =>
      prev.map((n) => (n.roles.includes(role) ? { ...n, unread: false } : n))
    );
  };

  const recordTestAttempt = (attempt: Omit<TestAttemptSummary, 'id' | 'completedAt'>) => {
    const created: TestAttemptSummary = {
      ...attempt,
      id: `ta-${Date.now()}`,
      completedAt: 'Just now',
    };
    setTestHistory((prev) => [created, ...prev]);
    pushActivity(
      `Scored ${attempt.score}/${attempt.total} (${attempt.percentage}%) on ${attempt.subjectCode} quiz`,
      'Test Generator',
      ['student'],
      attempt.percentage >= 70 ? 'success' : 'warning'
    );
  };

  const updateSystemConfig = (partial: Partial<SystemConfig>) => {
    setSystemConfig((prev) => ({ ...prev, ...partial }));
    showToast('System configuration saved.');
  };

  const resetDemoData = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    setCourses(INITIAL_COURSES);
    setAssignments(INITIAL_ASSIGNMENTS);
    setSubmissions(INITIAL_SUBMISSIONS);
    setRoster(INITIAL_ROSTER);
    setLectures(INITIAL_LECTURES);
    setPyqs(INITIAL_PYQS);
    setStudyMaterials(INITIAL_STUDY_MATERIALS);
    setUsers(INITIAL_USERS);
    setNotifications(INITIAL_NOTIFICATIONS);
    setActivities(INITIAL_ACTIVITIES);
    setTestHistory(INITIAL_TEST_HISTORY);
    setSystemConfig(INITIAL_SYSTEM_CONFIG);
    setCustomLogoUrl(null);
    showToast('Restored default MIT Manipal demo dataset.', 'neutral');
  };

  const value: AcademicContextValue = {
    role,
    profile,
    activeRoute,
    allowedRoutes,
    setRole,
    navigate,
    impartusSubjectFilter,
    setImpartusSubjectFilter,
    openImpartusForSubject,
    courses,
    assignments,
    submissions,
    roster,
    lectures,
    pyqs,
    studyMaterials,
    users,
    notifications,
    activities,
    testHistory,
    systemConfig,
    customLogoUrl,
    setCustomLogoUrl,
    reduceMotion,
    setReduceMotion,
    emailAlerts,
    setEmailAlerts,
    attendanceAlerts,
    setAttendanceAlerts,
    submitAssignment,
    createAssignment,
    gradeSubmission,
    toggleRosterAttendance,
    saveAttendanceSession,
    uploadLecture,
    updateLectureProgress,
    uploadPyq,
    incrementPyqDownload,
    moderatePyq,
    moderateLecture,
    toggleStudyMaterial,
    addPlatformUser,
    updateUserRole,
    toggleUserStatus,
    addCourse,
    markNotificationRead,
    markAllNotificationsRead,
    recordTestAttempt,
    updateSystemConfig,
    resetDemoData,
    toast,
    showToast,
    dismissToast,
  };

  return <AcademicContext.Provider value={value}>{children}</AcademicContext.Provider>;
}

export function useAcademic() {
  const ctx = useContext(AcademicContext);
  if (!ctx) {
    throw new Error('useAcademic must be used inside AcademicProvider');
  }
  return ctx;
}
