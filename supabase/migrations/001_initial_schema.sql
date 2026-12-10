-- ============================================================================
-- MIT MANIPAL UNIFIED ACADEMIC PLATFORM
-- Migration 001: Complete Relational Schema + pgvector RAG Tables & RPC
-- Execute in Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Required Extensions
create extension if not exists "pgcrypto";
create extension if not exists "vector";

-- 2. Custom Types / Enums
do $$ begin
  create type public.user_role as enum ('admin', 'teacher', 'student');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.document_processing_status as enum (
    'Uploaded',
    'Processing',
    'Transcription in progress',
    'Extracting text',
    'Generating embeddings',
    'Indexed successfully',
    'Failed'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.document_category as enum (
    'lecture_transcript',
    'lms_material',
    'pyq_paper',
    'admission_document',
    'academic_document'
  );
exception when duplicate_object then null; end $$;

-- 3. Core Identity & Role Profiles (linked to Supabase Auth users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  role public.user_role not null,
  is_active boolean not null default true,
  avatar_url text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_active on public.profiles(is_active);

-- 4. Academic Hierarchy (Common DB across all batches/years/semesters)
create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  name text not null unique, -- e.g. '2026-27'
  start_date date not null,
  end_date date not null,
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.semesters (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  number integer not null check (number between 1 and 12),
  name text not null, -- e.g. 'Semester 5 (Odd 2026-27)'
  term text not null check (term in ('Odd', 'Even', 'Summer')),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  unique (academic_year_id, number)
);

create index if not exists idx_semesters_year on public.semesters(academic_year_id);

create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  semester_id uuid not null references public.semesters(id) on delete cascade,
  name text not null, -- e.g. 'CSE-A', 'CSE-B'
  branch text not null default 'Computer Science & Engineering',
  capacity integer not null default 65,
  created_at timestamptz not null default now(),
  unique (semester_id, name, branch)
);

create index if not exists idx_sections_semester on public.sections(semester_id);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  code text not null, -- e.g. 'CSE 3153'
  name text not null,
  department text not null default 'Computer Science & Engineering',
  credits integer not null default 4 check (credits between 1 and 10),
  semester_number integer not null check (semester_number between 1 and 12),
  academic_year_id uuid references public.academic_years(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  subject_type text not null default 'Theory' check (subject_type in ('Theory', 'Lab', 'Elective', 'Project')),
  description text,
  created_at timestamptz not null default now(),
  unique (code, semester_id)
);

create index if not exists idx_subjects_code on public.subjects(code);
create index if not exists idx_subjects_semester on public.subjects(semester_id);

-- 5. Role-Specific Entity Tables
create table if not exists public.administrators (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  employee_id text not null unique,
  title text not null default 'Academic Portal Administrator',
  department text not null default 'Academic Section, MIT Manipal',
  created_at timestamptz not null default now()
);

create table if not exists public.teachers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  employee_id text not null unique,
  department text not null,
  designation text not null default 'Assistant Professor',
  specialization text,
  office_room text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_teachers_dept on public.teachers(department);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references public.profiles(id) on delete set null,
  registration_number text not null unique, -- Unique MIT Manipal Reg No e.g. 230905142
  full_name text not null,
  email text not null unique,
  father_name text,
  mother_name text,
  date_of_birth date,
  phone text,
  address text,
  branch text not null default 'Computer Science & Engineering',
  admission_year integer not null default extract(year from now()),
  admission_category text default 'General',
  admission_date date default current_date,
  academic_year_id uuid references public.academic_years(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  section_id uuid references public.sections(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_students_reg on public.students(registration_number);
create index if not exists idx_students_sem_sec on public.students(semester_id, section_id);
create index if not exists idx_students_profile on public.students(profile_id);

-- 6. Enrolments & Teaching Assignments
create table if not exists public.student_enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  semester_id uuid not null references public.semesters(id) on delete cascade,
  section_id uuid references public.sections(id) on delete set null,
  status text not null default 'Enrolled' check (status in ('Enrolled', 'Completed', 'Dropped')),
  created_at timestamptz not null default now(),
  unique (student_id, subject_id, semester_id)
);

create index if not exists idx_enrollments_student on public.student_enrollments(student_id);
create index if not exists idx_enrollments_subject on public.student_enrollments(subject_id);

create table if not exists public.teacher_assignments (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  semester_id uuid not null references public.semesters(id) on delete cascade,
  section_id uuid references public.sections(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (teacher_id, subject_id, semester_id, section_id)
);

create index if not exists idx_teacher_assign_teacher on public.teacher_assignments(teacher_id);
create index if not exists idx_teacher_assign_subject on public.teacher_assignments(subject_id);

-- 7. Structured Academic Records (PostgreSQL Source of Truth)
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  academic_year_id uuid references public.academic_years(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  attended_classes integer not null default 0 check (attended_classes >= 0),
  total_classes integer not null default 0 check (total_classes >= 0),
  last_session_date date default current_date,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (student_id, subject_id, semester_id)
);

create index if not exists idx_attendance_student on public.attendance(student_id);
create index if not exists idx_attendance_subject on public.attendance(subject_id);

create table if not exists public.internal_marks (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  academic_year_id uuid references public.academic_years(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  quiz1 numeric(5,2) not null default 0 check (quiz1 >= 0 and quiz1 <= 10),
  quiz2 numeric(5,2) not null default 0 check (quiz2 >= 0 and quiz2 <= 10),
  assignment_marks numeric(5,2) not null default 0 check (assignment_marks >= 0 and assignment_marks <= 20),
  midsem_marks numeric(5,2) not null default 0 check (midsem_marks >= 0 and midsem_marks <= 30),
  endsem_marks numeric(5,2) check (endsem_marks is null or (endsem_marks >= 0 and endsem_marks <= 50)),
  total_internal numeric(5,2) generated always as (quiz1 + quiz2 + assignment_marks + midsem_marks) stored,
  total_marks numeric(5,2) generated always as (quiz1 + quiz2 + assignment_marks + midsem_marks + coalesce(endsem_marks, 0)) stored,
  grade text,
  remarks text,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (student_id, subject_id, semester_id)
);

create index if not exists idx_internal_marks_student on public.internal_marks(student_id);
create index if not exists idx_internal_marks_subject on public.internal_marks(subject_id);

create table if not exists public.semester_results (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  academic_year_id uuid references public.academic_years(id) on delete set null,
  semester_id uuid not null references public.semesters(id) on delete cascade,
  sgpa numeric(4,2) not null check (sgpa >= 0 and sgpa <= 10),
  cgpa numeric(4,2) not null check (cgpa >= 0 and cgpa <= 10),
  credits_registered integer not null default 0,
  credits_earned integer not null default 0,
  result_status text not null default 'Published' check (result_status in ('Ongoing', 'Published', 'Withheld')),
  standing text default 'Good Standing',
  published_at timestamptz default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (student_id, semester_id)
);

create index if not exists idx_sem_results_student on public.semester_results(student_id);

create table if not exists public.timetable_slots (
  id uuid primary key default gen_random_uuid(),
  semester_id uuid not null references public.semesters(id) on delete cascade,
  section_id uuid references public.sections(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  teacher_id uuid references public.teachers(id) on delete set null,
  day_of_week text not null check (day_of_week in ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat')),
  start_time text not null, -- '09:00'
  end_time text not null,   -- '10:00'
  room text not null,
  created_at timestamptz not null default now()
);

-- 8. Central Document Registry & Vector Chunks (pgvector RAG)
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  document_type public.document_category not null,
  academic_year_id uuid references public.academic_years(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete set null,
  professor_id uuid references public.teachers(id) on delete set null,
  topic text,
  source_filename text not null,
  mime_type text not null,
  file_size_bytes bigint not null default 0,
  file_checksum text,
  storage_bucket text not null,
  storage_path text not null,
  processing_status public.document_processing_status not null default 'Uploaded',
  error_message text,
  chunk_count integer not null default 0,
  access_permissions jsonb not null default '{"roles":["admin","teacher","student"]}'::jsonb,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_documents_status on public.documents(processing_status);
create index if not exists idx_documents_subject on public.documents(subject_id);
create index if not exists idx_documents_checksum on public.documents(file_checksum);

create table if not exists public.admission_documents (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  doc_label text not null, -- e.g. '12th Marks Card', 'MET Rank Card', 'Aadhaar ID'
  file_name text not null,
  storage_bucket text not null,
  storage_path text not null,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 9. Recorded Lectures & Transcripts (Year -> Semester -> Subject -> Professor -> Lectures)
create table if not exists public.lectures (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  semester_id uuid not null references public.semesters(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  professor_id uuid references public.teachers(id) on delete set null,
  professor_name text not null,
  title text not null,
  topic text not null,
  module_name text,
  lecture_date date not null default current_date,
  description text,
  video_url text,
  storage_bucket text,
  storage_path text,
  duration_sec integer default 0,
  document_id uuid references public.documents(id) on delete set null,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_lectures_hierarchy on public.lectures(academic_year_id, semester_id, subject_id, professor_id);

create table if not exists public.lecture_transcripts (
  id uuid primary key default gen_random_uuid(),
  lecture_id uuid not null references public.lectures(id) on delete cascade,
  segment_index integer not null,
  start_sec integer not null default 0,
  end_sec integer not null default 0,
  speaker text,
  transcript_text text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_transcripts_lecture on public.lecture_transcripts(lecture_id, segment_index);

-- 10. LMS Materials, Assignments, Submissions & Announcements
create table if not exists public.course_materials (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid references public.academic_years(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  module_number integer not null default 1,
  module_title text not null default 'Module 1',
  title text not null,
  description text,
  material_type text not null default 'Lecture PDF' check (material_type in ('Lecture PDF', 'Notes', 'Lab Manual', 'Syllabus', 'Reference')),
  document_id uuid references public.documents(id) on delete set null,
  storage_bucket text not null,
  storage_path text not null,
  file_name text not null,
  file_size_bytes bigint not null default 0,
  version integer not null default 1,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_course_materials_subject on public.course_materials(subject_id, module_number);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid references public.academic_years(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  section_id uuid references public.sections(id) on delete set null,
  title text not null,
  description text not null,
  due_date timestamptz not null,
  max_marks numeric(5,2) not null default 10,
  instruction_storage_path text,
  instruction_file_name text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_assignments_subject on public.assignments(subject_id);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  file_name text not null,
  storage_bucket text not null,
  storage_path text not null,
  submitted_at timestamptz not null default now(),
  marks_awarded numeric(5,2),
  feedback text,
  status text not null default 'Submitted' check (status in ('Submitted', 'Graded')),
  graded_by uuid references public.profiles(id) on delete set null,
  graded_at timestamptz,
  unique (assignment_id, student_id)
);

create index if not exists idx_submissions_assignment on public.submissions(assignment_id);
create index if not exists idx_submissions_student on public.submissions(student_id);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid references public.academic_years(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete cascade,
  title text not null,
  body text not null,
  priority text not null default 'Normal' check (priority in ('Normal', 'Important', 'Urgent')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 11. PYQ Repository
create table if not exists public.pyq_papers (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid references public.academic_years(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  exam_year integer not null,
  exam_type text not null check (exam_type in ('Mid-Sem', 'End-Sem', 'Make-Up', 'Quiz')),
  title text not null,
  document_id uuid references public.documents(id) on delete set null,
  storage_bucket text not null,
  storage_path text not null,
  file_name text not null,
  downloads integer not null default 0,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_pyq_subject_year on public.pyq_papers(subject_id, exam_year);

-- 12. Document Vector Chunks (768-dim storage; local 384-dim embeddings are padded to fit)
create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  chunk_index integer not null,
  content text not null,
  embedding vector(768) not null,
  document_type public.document_category not null,
  academic_year_id uuid references public.academic_years(id) on delete set null,
  semester_id uuid references public.semesters(id) on delete set null,
  subject_id uuid references public.subjects(id) on delete set null,
  professor_id uuid references public.teachers(id) on delete set null,
  lecture_id uuid references public.lectures(id) on delete cascade,
  topic text,
  source_filename text not null,
  timestamp_start_sec integer,
  timestamp_end_sec integer,
  access_permissions jsonb not null default '{"roles":["admin","teacher","student"]}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_chunks_document on public.document_chunks(document_id);
create index if not exists idx_chunks_subject on public.document_chunks(subject_id);
create index if not exists idx_chunks_type on public.document_chunks(document_type);
create index if not exists idx_chunks_embedding_hnsw
  on public.document_chunks
  using hnsw (embedding vector_cosine_ops);

-- 13. Per-Student AI Chat History, Practice Test History & Audit Logs
create table if not exists public.chat_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  intent text,
  citations jsonb not null default '[]'::jsonb,
  used_db_context boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_history_user on public.chat_history(user_id, created_at desc);

create table if not exists public.test_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  subject_code text not null,
  subject_name text not null,
  title text not null,
  topics text[] not null default '{}',
  difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  question_types text[] not null default '{"MCQ"}',
  questions jsonb not null,
  user_answers jsonb not null default '{}'::jsonb,
  source_citations jsonb not null default '[]'::jsonb,
  score integer not null default 0,
  total_questions integer not null default 0,
  percentage integer not null default 0,
  status text not null default 'Generated' check (status in ('Generated', 'Completed')),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_test_history_user on public.test_history(user_id, created_at desc);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_email text,
  actor_role public.user_role,
  action text not null,
  entity_type text not null,
  entity_id text,
  summary text not null,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created on public.audit_logs(created_at desc);
create index if not exists idx_audit_logs_entity on public.audit_logs(entity_type, entity_id);

-- 14. Semantic Vector Search RPC Function (pgvector cosine similarity + strict metadata filters)
create or replace function public.match_document_chunks(
  query_embedding vector(768),
  match_threshold float default 0.35,
  match_count int default 8,
  filter_subject_ids uuid[] default null,
  filter_doc_types text[] default null,
  filter_semester_id uuid default null
)
returns table (
  id uuid,
  document_id uuid,
  content text,
  document_type public.document_category,
  subject_id uuid,
  lecture_id uuid,
  topic text,
  source_filename text,
  timestamp_start_sec integer,
  timestamp_end_sec integer,
  metadata jsonb,
  similarity float
)
language sql
stable
as $$
  select
    dc.id,
    dc.document_id,
    dc.content,
    dc.document_type,
    dc.subject_id,
    dc.lecture_id,
    dc.topic,
    dc.source_filename,
    dc.timestamp_start_sec,
    dc.timestamp_end_sec,
    dc.metadata,
    1 - (dc.embedding <=> query_embedding) as similarity
  from public.document_chunks dc
  inner join public.documents d on d.id = dc.document_id
  where d.processing_status = 'Indexed successfully'
    and (filter_subject_ids is null or dc.subject_id = any(filter_subject_ids))
    and (filter_doc_types is null or dc.document_type::text = any(filter_doc_types))
    and (filter_semester_id is null or dc.semester_id = filter_semester_id)
    and 1 - (dc.embedding <=> query_embedding) >= match_threshold
  order by dc.embedding <=> query_embedding
  limit match_count;
$$;
