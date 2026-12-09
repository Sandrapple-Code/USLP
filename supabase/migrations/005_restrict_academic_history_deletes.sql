-- Preserve academic history when deleting parent records.
do $$
declare
  fk record;
begin
  for fk in
    select * from (values
      ('semesters', 'semesters_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('sections', 'sections_semester_id_fkey', 'semester_id', 'semesters'),
      ('subjects', 'subjects_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('subjects', 'subjects_semester_id_fkey', 'semester_id', 'semesters'),
      ('students', 'students_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('students', 'students_semester_id_fkey', 'semester_id', 'semesters'),
      ('students', 'students_section_id_fkey', 'section_id', 'sections'),
      ('student_enrollments', 'student_enrollments_student_id_fkey', 'student_id', 'students'),
      ('student_enrollments', 'student_enrollments_subject_id_fkey', 'subject_id', 'subjects'),
      ('student_enrollments', 'student_enrollments_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('student_enrollments', 'student_enrollments_semester_id_fkey', 'semester_id', 'semesters'),
      ('student_enrollments', 'student_enrollments_section_id_fkey', 'section_id', 'sections'),
      ('teacher_assignments', 'teacher_assignments_teacher_id_fkey', 'teacher_id', 'teachers'),
      ('teacher_assignments', 'teacher_assignments_subject_id_fkey', 'subject_id', 'subjects'),
      ('teacher_assignments', 'teacher_assignments_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('teacher_assignments', 'teacher_assignments_semester_id_fkey', 'semester_id', 'semesters'),
      ('teacher_assignments', 'teacher_assignments_section_id_fkey', 'section_id', 'sections'),
      ('attendance', 'attendance_student_id_fkey', 'student_id', 'students'),
      ('attendance', 'attendance_subject_id_fkey', 'subject_id', 'subjects'),
      ('attendance', 'attendance_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('attendance', 'attendance_semester_id_fkey', 'semester_id', 'semesters'),
      ('internal_marks', 'internal_marks_student_id_fkey', 'student_id', 'students'),
      ('internal_marks', 'internal_marks_subject_id_fkey', 'subject_id', 'subjects'),
      ('internal_marks', 'internal_marks_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('internal_marks', 'internal_marks_semester_id_fkey', 'semester_id', 'semesters'),
      ('semester_results', 'semester_results_student_id_fkey', 'student_id', 'students'),
      ('semester_results', 'semester_results_semester_id_fkey', 'semester_id', 'semesters'),
      ('semester_results', 'semester_results_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('timetable_slots', 'timetable_slots_semester_id_fkey', 'semester_id', 'semesters'),
      ('timetable_slots', 'timetable_slots_section_id_fkey', 'section_id', 'sections'),
      ('timetable_slots', 'timetable_slots_subject_id_fkey', 'subject_id', 'subjects'),
      ('documents', 'documents_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('documents', 'documents_semester_id_fkey', 'semester_id', 'semesters'),
      ('documents', 'documents_subject_id_fkey', 'subject_id', 'subjects'),
      ('lectures', 'lectures_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('lectures', 'lectures_semester_id_fkey', 'semester_id', 'semesters'),
      ('lectures', 'lectures_subject_id_fkey', 'subject_id', 'subjects'),
      ('lecture_transcripts', 'lecture_transcripts_lecture_id_fkey', 'lecture_id', 'lectures'),
      ('course_materials', 'course_materials_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('course_materials', 'course_materials_semester_id_fkey', 'semester_id', 'semesters'),
      ('course_materials', 'course_materials_subject_id_fkey', 'subject_id', 'subjects'),
      ('assignments', 'assignments_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('assignments', 'assignments_semester_id_fkey', 'semester_id', 'semesters'),
      ('assignments', 'assignments_subject_id_fkey', 'subject_id', 'subjects'),
      ('assignments', 'assignments_section_id_fkey', 'section_id', 'sections'),
      ('submissions', 'submissions_assignment_id_fkey', 'assignment_id', 'assignments'),
      ('submissions', 'submissions_student_id_fkey', 'student_id', 'students'),
      ('announcements', 'announcements_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('announcements', 'announcements_semester_id_fkey', 'semester_id', 'semesters'),
      ('announcements', 'announcements_subject_id_fkey', 'subject_id', 'subjects'),
      ('pyq_papers', 'pyq_papers_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('pyq_papers', 'pyq_papers_semester_id_fkey', 'semester_id', 'semesters'),
      ('pyq_papers', 'pyq_papers_subject_id_fkey', 'subject_id', 'subjects'),
      ('admission_documents', 'admission_documents_student_id_fkey', 'student_id', 'students'),
      ('document_chunks', 'document_chunks_document_id_fkey', 'document_id', 'documents'),
      ('document_chunks', 'document_chunks_academic_year_id_fkey', 'academic_year_id', 'academic_years'),
      ('document_chunks', 'document_chunks_semester_id_fkey', 'semester_id', 'semesters'),
      ('document_chunks', 'document_chunks_subject_id_fkey', 'subject_id', 'subjects'),
      ('document_chunks', 'document_chunks_lecture_id_fkey', 'lecture_id', 'lectures'),
      ('administrators', 'administrators_profile_id_fkey', 'profile_id', 'profiles'),
      ('teachers', 'teachers_profile_id_fkey', 'profile_id', 'profiles')
    ) as constraints(table_name, constraint_name, column_name, referenced_table)
  loop
    execute format(
      'alter table public.%I drop constraint if exists %I',
      fk.table_name,
      fk.constraint_name
    );
    execute format(
      'alter table public.%I add constraint %I foreign key (%I) references public.%I(id) on delete restrict',
      fk.table_name,
      fk.constraint_name,
      fk.column_name,
      fk.referenced_table
    );
  end loop;
end;
$$;
