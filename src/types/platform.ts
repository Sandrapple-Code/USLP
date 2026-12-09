export type PlatformRole = 'admin' | 'teacher' | 'student';

export type AppRoute =
  | 'dashboard'
  | 'students'
  | 'academic-setup'
  | 'academic-records'
  | 'lectures'
  | 'lms'
  | 'pyqs'
  | 'ai-assistant'
  | 'test-generator'
  | 'exam-paper-generator'
  | 'system-settings';

export interface PlatformUser {
  id: string;
  email: string;
  fullName: string;
  role: PlatformRole;
  isActive: boolean;
  studentId?: string;
  registrationNumber?: string;
  teacherId?: string;
  assignedSubjectIds: string[];
  enrolledSubjectIds: string[];
}

export interface SystemStatusResponse {
  ok: boolean;
  env: {
    supabaseUrlConfigured: boolean;
    supabaseAnonKeyConfigured: boolean;
    supabaseServiceRoleConfigured: boolean;
    geminiConfigured: boolean;
    isSupabaseConfigured: boolean;
    missingVars: string[];
  };
  db: {
    connected: boolean;
    schemaReady: boolean;
    hasAdminAccount: boolean;
    storageReady: boolean;
    error?: string;
  };
}

export interface AcademicYearRow {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
}

export interface SemesterRow {
  id: string;
  academic_year_id: string;
  number: number;
  name: string;
  term: 'Odd' | 'Even' | 'Summer';
  is_active: boolean;
  academic_years?: { name: string } | null;
}

export interface SectionRow {
  id: string;
  semester_id: string;
  name: string;
  branch: string;
  capacity: number;
  semesters?: { name: string; number: number } | null;
}

export interface SubjectRow {
  id: string;
  code: string;
  name: string;
  department: string;
  credits: number;
  semester_number: number;
  academic_year_id: string | null;
  semester_id: string | null;
  subject_type: 'Theory' | 'Lab' | 'Elective' | 'Project';
  description?: string | null;
  semesters?: { name: string; number: number } | null;
  academic_years?: { name: string } | null;
  isEnrolled?: boolean;
}

export interface TeacherSummaryRow {
  id: string;
  employee_id: string;
  department: string;
  designation: string;
  profile_id: string;
  is_active: boolean;
  fullName: string;
  email: string;
}

export interface AcademicStructureData {
  academicYears: AcademicYearRow[];
  semesters: SemesterRow[];
  sections: SectionRow[];
  subjects: SubjectRow[];
  teachers: TeacherSummaryRow[];
}

export interface RagCitation {
  documentId: string;
  sourceFilename: string;
  documentType: string;
  topic: string;
  lectureId?: string | null;
  lectureTitle?: string | null;
  timestampSec?: number | null;
  timestampLabel?: string | null;
  similarity: number;
  snippet: string;
}

export interface ChatHistoryMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  intent?: string | null;
  citations?: RagCitation[];
  used_db_context?: boolean;
  created_at: string;
}

export interface GeneratedQuestionItem {
  id: string;
  questionType: 'MCQ' | 'True/False' | 'Short Answer';
  topic: string;
  prompt: string;
  options: string[];
  correctIndex: number | null;
  correctAnswerText: string;
  explanation: string;
  sourceCitation: string;
}

export interface TestHistoryRecord {
  id: string;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  title: string;
  topics: string[];
  difficulty: 'Easy' | 'Medium' | 'Hard';
  question_types: string[];
  questions: GeneratedQuestionItem[];
  user_answers: Record<string, string | number>;
  source_citations: Array<{
    documentId: string;
    sourceFilename: string;
    documentType: string;
    timestampLabel?: string | null;
  }>;
  score: number;
  total_questions: number;
  percentage: number;
  status: 'Generated' | 'Completed';
  completed_at?: string | null;
  created_at: string;
}

export interface SemanticSearchHit {
  id: string;
  documentId: string;
  content: string;
  documentType: string;
  subjectId: string | null;
  subjectCode: string | null;
  subjectName: string | null;
  lectureId: string | null;
  lectureTitle: string | null;
  topic: string;
  sourceFilename: string;
  timestampSec: number | null;
  timestampLabel: string | null;
  similarity: number;
  lexicalScore: number;
  combinedScore: number;
  matchSource: 'hybrid' | 'semantic' | 'keyword';
  snippet: string;
}

export interface SemanticSearchResponse {
  query: string;
  searchMode: 'hybrid_rrf' | 'pgvector_cosine';
  results: SemanticSearchHit[];
}

export type ExamPaperType = 'Mid-Sem' | 'End-Sem';

export interface ExamPaperQuestionItem {
  label: string;
  questionType: 'MCQ' | 'Descriptive';
  marks: number;
  topic: string;
  prompt: string;
  options?: string[];
  correctIndex?: number | null;
  answerKey: string;
  sourceCitation: string;
}

export interface ExamPaperSectionItem {
  sectionCode: string;
  sectionDurationMins?: number | null;
  instructions: string[];
  questions: ExamPaperQuestionItem[];
}

export interface ExamPaperBlueprintMeta {
  examType: ExamPaperType;
  totalMarks: number;
  durationMins: number;
  institutionName: string;
  examTitleLine: string;
}

export interface ExamPaperRecord {
  id: string;
  user_id: string;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  exam_type: ExamPaperType;
  semester_label: string;
  department_label: string;
  exam_date_label: string;
  exam_session_label?: string | null;
  total_marks: number;
  duration_mins: number;
  topics: string[];
  difficulty: 'Easy' | 'Medium' | 'Hard';
  blueprint: ExamPaperBlueprintMeta;
  sections: ExamPaperSectionItem[];
  source_citations: Array<{
    documentId: string;
    sourceFilename: string;
    documentType: string;
    timestampLabel?: string | null;
  }>;
  created_at: string;
  persisted?: boolean;
}
