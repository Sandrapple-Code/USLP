-- ============================================================================
-- MIT MANIPAL UNIFIED ACADEMIC PLATFORM
-- Migration 002: Row Level Security (RLS) Policies & Supabase Storage Buckets
-- Execute in Supabase Dashboard -> SQL Editor AFTER 001_initial_schema.sql
-- ============================================================================

-- Helper Functions (SECURITY DEFINER to safely check caller role without recursion)
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and is_active = true limit 1;
$$;

create or replace function public.current_student_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.students where profile_id = auth.uid() and is_active = true limit 1;
$$;

create or replace function public.current_teacher_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.teachers where profile_id = auth.uid() and is_active = true limit 1;
$$;

create or replace function public.teacher_has_subject(target_subject_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.teacher_assignments ta
    where ta.teacher_id = public.current_teacher_id()
      and ta.subject_id = target_subject_id
  );
$$;

create or replace function public.student_enrolled_subject(target_subject_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.student_enrollments se
    where se.student_id = public.current_student_id()
      and se.subject_id = target_subject_id
  );
$$;

-- Enable RLS across ALL tables
alter table public.profiles enable row level security;
alter table public.academic_years enable row level security;
alter table public.semesters enable row level security;
alter table public.sections enable row level security;
alter table public.subjects enable row level security;
alter table public.administrators enable row level security;
alter table public.teachers enable row level security;
alter table public.students enable row level security;
alter table public.student_enrollments enable row level security;
alter table public.teacher_assignments enable row level security;
alter table public.attendance enable row level security;
alter table public.internal_marks enable row level security;
alter table public.semester_results enable row level security;
alter table public.timetable_slots enable row level security;
alter table public.admission_documents enable row level security;
alter table public.lectures enable row level security;
alter table public.lecture_transcripts enable row level security;
alter table public.course_materials enable row level security;
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;
alter table public.announcements enable row level security;
alter table public.pyq_papers enable row level security;
alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;
alter table public.chat_history enable row level security;
alter table public.test_history enable row level security;
alter table public.audit_logs enable row level security;

-- PROFILES: Users can read their own profile; Admins manage all. Students CANNOT alter their role.
drop policy if exists "profiles_select_self_or_admin" on public.profiles;
create policy "profiles_select_self_or_admin" on public.profiles
  for select using (id = auth.uid() or public.current_user_role() = 'admin');

drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all" on public.profiles
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- ACADEMIC STRUCTURE: Authenticated users can read; only Admins write.
do $$
declare tbl text;
begin
  foreach tbl in array array['academic_years','semesters','sections','subjects','timetable_slots'] loop
    execute format('drop policy if exists "%s_auth_select" on public.%I', tbl, tbl);
    execute format('create policy "%s_auth_select" on public.%I for select using (auth.uid() is not null)', tbl, tbl);
    execute format('drop policy if exists "%s_admin_write" on public.%I', tbl, tbl);
    execute format('create policy "%s_admin_write" on public.%I for all using (public.current_user_role() = ''admin'') with check (public.current_user_role() = ''admin'')', tbl, tbl);
  end loop;
end $$;

-- STUDENTS: Students see only own record; Teachers see students enrolled in assigned subjects; Admins full access.
drop policy if exists "students_select_scoped" on public.students;
create policy "students_select_scoped" on public.students
  for select using (
    public.current_user_role() = 'admin'
    or profile_id = auth.uid()
    or (
      public.current_user_role() = 'teacher'
      and exists (
        select 1 from public.student_enrollments se
        join public.teacher_assignments ta on ta.subject_id = se.subject_id
        where se.student_id = students.id and ta.teacher_id = public.current_teacher_id()
      )
    )
  );

drop policy if exists "students_admin_write" on public.students;
create policy "students_admin_write" on public.students
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- TEACHERS & ADMINISTRATORS
drop policy if exists "teachers_select_auth" on public.teachers;
create policy "teachers_select_auth" on public.teachers
  for select using (auth.uid() is not null);

drop policy if exists "teachers_admin_write" on public.teachers;
create policy "teachers_admin_write" on public.teachers
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "admins_admin_only" on public.administrators;
create policy "admins_admin_only" on public.administrators
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- ENROLMENTS & TEACHER ASSIGNMENTS
drop policy if exists "enrollments_select_scoped" on public.student_enrollments;
create policy "enrollments_select_scoped" on public.student_enrollments
  for select using (
    public.current_user_role() = 'admin'
    or student_id = public.current_student_id()
    or public.teacher_has_subject(subject_id)
  );

drop policy if exists "enrollments_admin_write" on public.student_enrollments;
create policy "enrollments_admin_write" on public.student_enrollments
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "teacher_assignments_select_auth" on public.teacher_assignments;
create policy "teacher_assignments_select_auth" on public.teacher_assignments
  for select using (auth.uid() is not null);

drop policy if exists "teacher_assignments_admin_write" on public.teacher_assignments;
create policy "teacher_assignments_admin_write" on public.teacher_assignments
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- ATTENDANCE & INTERNAL MARKS: Student reads own; Teacher manages assigned subjects; Admin manages all.
drop policy if exists "attendance_select_scoped" on public.attendance;
create policy "attendance_select_scoped" on public.attendance
  for select using (
    public.current_user_role() = 'admin'
    or student_id = public.current_student_id()
    or public.teacher_has_subject(subject_id)
  );

drop policy if exists "attendance_write_scoped" on public.attendance;
create policy "attendance_write_scoped" on public.attendance
  for all using (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
  )
  with check (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
  );

drop policy if exists "marks_select_scoped" on public.internal_marks;
create policy "marks_select_scoped" on public.internal_marks
  for select using (
    public.current_user_role() = 'admin'
    or student_id = public.current_student_id()
    or public.teacher_has_subject(subject_id)
  );

drop policy if exists "marks_write_scoped" on public.internal_marks;
create policy "marks_write_scoped" on public.internal_marks
  for all using (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
  )
  with check (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
  );

-- SEMESTER RESULTS & ADMISSION DOCS: Student reads own; Admin manages all.
drop policy if exists "sem_results_select_scoped" on public.semester_results;
create policy "sem_results_select_scoped" on public.semester_results
  for select using (
    public.current_user_role() = 'admin'
    or student_id = public.current_student_id()
  );

drop policy if exists "sem_results_admin_write" on public.semester_results;
create policy "sem_results_admin_write" on public.semester_results
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "admission_docs_select_scoped" on public.admission_documents;
create policy "admission_docs_select_scoped" on public.admission_documents
  for select using (
    public.current_user_role() = 'admin'
    or student_id = public.current_student_id()
  );

drop policy if exists "admission_docs_admin_write" on public.admission_documents;
create policy "admission_docs_admin_write" on public.admission_documents
  for all using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- LECTURES, LMS MATERIALS, ASSIGNMENTS, ANNOUNCEMENTS, PYQS
drop policy if exists "lectures_select_scoped" on public.lectures;
create policy "lectures_select_scoped" on public.lectures
  for select using (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
    or public.student_enrolled_subject(subject_id)
  );

drop policy if exists "lectures_write_scoped" on public.lectures;
create policy "lectures_write_scoped" on public.lectures
  for all using (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
  )
  with check (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
  );

drop policy if exists "transcripts_select_scoped" on public.lecture_transcripts;
create policy "transcripts_select_scoped" on public.lecture_transcripts
  for select using (
    exists (select 1 from public.lectures l where l.id = lecture_transcripts.lecture_id)
  );

drop policy if exists "materials_select_scoped" on public.course_materials;
create policy "materials_select_scoped" on public.course_materials
  for select using (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
    or public.student_enrolled_subject(subject_id)
  );

drop policy if exists "materials_write_scoped" on public.course_materials;
create policy "materials_write_scoped" on public.course_materials
  for all using (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
  )
  with check (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
  );

drop policy if exists "assignments_select_scoped" on public.assignments;
create policy "assignments_select_scoped" on public.assignments
  for select using (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
    or public.student_enrolled_subject(subject_id)
  );

drop policy if exists "assignments_write_scoped" on public.assignments;
create policy "assignments_write_scoped" on public.assignments
  for all using (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
  )
  with check (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
  );

drop policy if exists "submissions_scoped" on public.submissions;
create policy "submissions_scoped" on public.submissions
  for all using (
    public.current_user_role() = 'admin'
    or student_id = public.current_student_id()
    or exists (
      select 1 from public.assignments a
      where a.id = submissions.assignment_id
        and public.teacher_has_subject(a.subject_id)
    )
  )
  with check (
    public.current_user_role() = 'admin'
    or student_id = public.current_student_id()
    or exists (
      select 1 from public.assignments a
      where a.id = submissions.assignment_id
        and public.teacher_has_subject(a.subject_id)
    )
  );

drop policy if exists "announcements_select_auth" on public.announcements;
create policy "announcements_select_auth" on public.announcements
  for select using (
    public.current_user_role() = 'admin'
    or subject_id is null
    or public.teacher_has_subject(subject_id)
    or public.student_enrolled_subject(subject_id)
  );

drop policy if exists "announcements_write_scoped" on public.announcements;
create policy "announcements_write_scoped" on public.announcements
  for all using (
    public.current_user_role() = 'admin'
    or (subject_id is not null and public.teacher_has_subject(subject_id))
  )
  with check (
    public.current_user_role() = 'admin'
    or (subject_id is not null and public.teacher_has_subject(subject_id))
  );

drop policy if exists "pyq_select_auth" on public.pyq_papers;
create policy "pyq_select_auth" on public.pyq_papers
  for select using (auth.uid() is not null);

drop policy if exists "pyq_write_scoped" on public.pyq_papers;
create policy "pyq_write_scoped" on public.pyq_papers
  for all using (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
  )
  with check (
    public.current_user_role() = 'admin'
    or public.teacher_has_subject(subject_id)
  );

-- DOCUMENTS & CHUNKS
drop policy if exists "documents_select_scoped" on public.documents;
create policy "documents_select_scoped" on public.documents
  for select using (
    public.current_user_role() = 'admin'
    or (subject_id is not null and (public.teacher_has_subject(subject_id) or public.student_enrolled_subject(subject_id)))
    or document_type = 'pyq_paper'
  );

drop policy if exists "documents_admin_teacher_write" on public.documents;
create policy "documents_admin_teacher_write" on public.documents
  for all using (
    public.current_user_role() = 'admin'
    or (subject_id is not null and public.teacher_has_subject(subject_id))
  )
  with check (
    public.current_user_role() = 'admin'
    or (subject_id is not null and public.teacher_has_subject(subject_id))
  );

drop policy if exists "chunks_select_scoped" on public.document_chunks;
create policy "chunks_select_scoped" on public.document_chunks
  for select using (
    public.current_user_role() = 'admin'
    or document_type = 'pyq_paper'
    or (subject_id is not null and (public.teacher_has_subject(subject_id) or public.student_enrolled_subject(subject_id)))
  );

-- CHAT HISTORY & TEST HISTORY: Strictly private to each user
drop policy if exists "chat_history_self_only" on public.chat_history;
create policy "chat_history_self_only" on public.chat_history
  for all using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "test_history_self_only" on public.test_history;
create policy "test_history_self_only" on public.test_history
  for all using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- AUDIT LOGS: Admin read-only (inserts performed by backend service role)
drop policy if exists "audit_logs_admin_select" on public.audit_logs;
create policy "audit_logs_admin_select" on public.audit_logs
  for select using (public.current_user_role() = 'admin');

-- STORAGE BUCKETS (Private buckets; files accessed via backend-verified signed URLs)
insert into storage.buckets (id, name, public)
values
  ('academic-materials', 'academic-materials', false),
  ('recorded-lectures', 'recorded-lectures', false),
  ('pyq-papers', 'pyq-papers', false),
  ('admission-docs', 'admission-docs', false),
  ('student-submissions', 'student-submissions', false)
on conflict (id) do nothing;

-- The server-side service_role bypasses RLS but still needs SQL privileges.
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
