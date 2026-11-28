export type UserRole = 'student' | 'teacher' | 'admin';

export type ModuleRoute =
  | 'dashboard'
  | 'slcm'
  | 'lms'
  | 'impartus'
  | 'pyq'
  | 'ai-assistant'
  | 'test-generator'
  | 'settings';

export interface RoleProfile {
  role: UserRole;
  name: string;
  idNumber: string;
  subtitle: string;
  department: string;
  email: string;
  initials: string;
}

export interface CourseRecord {
  id: string;
  code: string;
  name: string;
  branch: string;
  semester: number;
  credits: number;
  type: 'Theory' | 'Lab';
  faculty: string;
  room: string;
  attended: number;
  totalClasses: number;
  midSem: number; // out of 30
  internal: number; // out of 20
  predictedGrade: string;
  section?: string;
  enrolledCount: number;
}

export interface SemesterGpa {
  semester: string;
  semesterNumber: number;
  gpa: number;
  cgpa: number;
  credits: number;
}

export interface DetailedSubjectMark {
  id: string;
  code: string;
  name: string;
  semester: number;
  credits: number;
  type: 'Theory' | 'Lab';
  faculty: string;
  room: string;
  attended: number;
  totalClasses: number;
  quiz1: number; // out of 5
  quiz2: number; // out of 5
  assignments: number; // out of 10
  internal: number; // out of 20
  midSem: number; // out of 30
  endSem: number | null; // out of 50 (null while semester is ongoing)
  totalMarks: number | null; // out of 100 (null while semester is ongoing)
  grade: string;
  gradePoints: number;
  remarks: string;
}

export interface DetailedSemesterRecord {
  semester: number;
  label: string;
  shortLabel: string;
  term: string;
  cycle: string;
  status: 'Ongoing' | 'Completed';
  gpa: number;
  cgpa: number;
  creditsEarned: number;
  creditsRegistered: number;
  standing: string;
  resultDate: string;
  subjects: DetailedSubjectMark[];
}

export interface TimetableSlot {
  id: string;
  day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';
  time: string;
  courseCode: string;
  courseName: string;
  room: string;
  faculty: string;
  type: 'Theory' | 'Lab';
}

export interface AssignmentItem {
  id: string;
  semester?: number;
  term?: string;
  courseCode: string;
  courseName: string;
  title: string;
  description: string;
  dueDate: string;
  maxMarks: number;
  status: 'Pending' | 'Submitted' | 'Graded';
  submittedFile?: string;
  submittedAt?: string;
  obtainedMarks?: number;
  feedback?: string;
  totalStudents?: number;
  submittedCount?: number;
}

export interface StudentSubmission {
  id: string;
  assignmentId: string;
  studentName: string;
  regNo: string;
  submittedAt: string;
  fileName: string;
  marks?: number;
  maxMarks: number;
  feedback?: string;
  status: 'Needs Grading' | 'Graded';
}

export interface RosterStudent {
  id: string;
  regNo: string;
  name: string;
  section: string;
  branch: string;
  semester: number;
  overallAttendance: number;
  cgpa: number;
  email: string;
  presentToday: boolean;
}

export interface ConceptMarker {
  id: string;
  concept: string;
  timestampSec: number;
  summary: string;
}

export interface ImpartusLecture {
  id: string;
  semester?: number;
  moduleName?: string;
  courseCode: string;
  courseName: string;
  title: string;
  faculty: string;
  recordedDate: string;
  durationSec: number;
  watchedSec: number;
  room: string;
  views: number;
  status: 'Approved' | 'Pending';
  concepts: ConceptMarker[];
}

export interface LmsPdfLecture {
  id: string;
  fileName: string;
  title: string;
  lectureNo: string;
  pages: number;
  fileSize: string;
  uploadedAt: string;
  summary: string;
  keyPoints: string[];
  slides: Array<{
    slideNo: number;
    heading: string;
    content: string;
  }>;
}

export interface LmsCourseModule {
  id: string;
  moduleNumber: number;
  title: string;
  weekRange: string;
  description: string;
  pdfs: LmsPdfLecture[];
}

export interface LmsSubjectCourse {
  courseCode: string;
  courseName: string;
  semester: number;
  term: string;
  faculty: string;
  credits: number;
  type: 'Theory' | 'Lab';
  room: string;
  modules: LmsCourseModule[];
}

export interface PyqPaper {
  id: string;
  title: string;
  branch: string;
  semester: number;
  courseCode: string;
  subjectName: string;
  year: number;
  examType: 'Mid-Sem' | 'End-Sem' | 'Make-Up';
  maxMarks: number;
  duration: string;
  uploadedBy: string;
  downloads: number;
  status: 'Approved' | 'Pending';
  sections: Array<{
    heading: string;
    instructions: string;
    questions: string[];
  }>;
}

export interface StudyMaterial {
  id: string;
  semester: number;
  term: string;
  courseCode: string;
  courseName: string;
  title: string;
  type: 'Lecture Notes' | 'Syllabus Unit' | 'PYQ Digest' | 'Lab Manual';
  faculty: string;
  pages: number;
  updatedAt: string;
  excerpt: string;
  keyTopics: string[];
  contentSections: Array<{
    heading: string;
    body: string;
  }>;
  enabled: boolean;
}

export interface PlatformUser {
  id: string;
  name: string;
  identifier: string;
  email: string;
  role: UserRole;
  department: string;
  status: 'Active' | 'Inactive';
  lastActive: string;
}

export interface NotificationItem {
  id: string;
  roles: UserRole[];
  title: string;
  detail: string;
  timeAgo: string;
  targetRoute: ModuleRoute;
  unread: boolean;
  tone: 'neutral' | 'success' | 'warning' | 'error';
}

export interface ActivityItem {
  id: string;
  roles: UserRole[];
  action: string;
  meta: string;
  timeAgo: string;
  tone: 'neutral' | 'success' | 'warning' | 'error';
}

export interface PracticeQuestion {
  id: string;
  topic: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface GeneratedTest {
  title: string;
  subjectCode: string;
  subjectName: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  estimatedMinutes: number;
  questions: PracticeQuestion[];
}

export interface TestAttemptSummary {
  id: string;
  title: string;
  subjectCode: string;
  difficulty: string;
  score: number;
  total: number;
  percentage: number;
  completedAt: string;
}

export interface SystemConfig {
  academicYear: string;
  activeTerm: string;
  minAttendancePct: number;
  allowStudentPyqDownload: boolean;
  autoApproveFacultyLectures: boolean;
}
