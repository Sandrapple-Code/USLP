import express from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../config/supabase.ts';
import {
  type AuthedRequest,
  canManageSubject,
  requireAuth,
  requireRole,
} from '../middleware/auth.ts';
import { uploadSpreadsheetFile } from '../middleware/upload.ts';
import { logAuditEvent } from '../services/auditService.ts';
import {
  previewAcademicRecordImport,
  type ParsedAcademicRecordRow,
} from '../services/bulkImportService.ts';

export const academicsRouter = express.Router();

// ============================================================================
// STUDENT DASHBOARD OVERVIEW (Strictly Own Private Records)
// ============================================================================
academicsRouter.get('/student-overview', requireAuth, requireRole('student'), async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const studentId = req.user!.studentId;
    if (!studentId) {
      res.json({
        student: null,
        enrollments: [],
        attendance: [],
        internalMarks: [],
        semesterResults: [],
        timetable: [],
        recentLectures: [],
        recentAnnouncements: [],
        upcomingAssignments: [],
      });
      return;
    }

    const [stRes, enrRes, attRes, marksRes, semRes, annRes] = await Promise.all([
      admin
        .from('students')
        .select('*, academic_years(name), semesters(name, number), sections(name)')
        .eq('id', studentId)
        .single(),
      admin
        .from('student_enrollments')
        .select('*, subjects(id, code, name, credits, subject_type), semesters(name, number)')
        .eq('student_id', studentId),
      admin
        .from('attendance')
        .select('*, subjects(id, code, name)')
        .eq('student_id', studentId),
      admin
        .from('internal_marks')
        .select('*, subjects(id, code, name)')
        .eq('student_id', studentId),
      admin
        .from('semester_results')
        .select('*, semesters(name, number)')
        .eq('student_id', studentId)
        .order('published_at', { ascending: false }),
      admin
        .from('announcements')
        .select('*, subjects(code, name)')
        .is('archived_at', null)
        .order('created_at', { ascending: false })
        .limit(8),
    ]);

    const enrolledIds = req.user!.enrolledSubjectIds;
    const student = stRes.data;

    const [lecturesRes, assignmentsRes, submissionsRes, timetableRes] = await Promise.all([
      enrolledIds.length > 0
        ? admin
            .from('lectures')
            .select('id, title, topic, professor_name, lecture_date, subjects(code, name)')
            .in('subject_id', enrolledIds)
            .order('lecture_date', { ascending: false })
            .limit(6)
        : Promise.resolve({ data: [] }),
      enrolledIds.length > 0
        ? admin
            .from('assignments')
            .select('id, title, description, due_date, max_marks, subject_id, subjects(code, name)')
            .in('subject_id', enrolledIds)
            .is('archived_at', null)
            .order('due_date', { ascending: true })
            .limit(8)
        : Promise.resolve({ data: [] }),
      admin
        .from('submissions')
        .select('assignment_id, status, marks_awarded')
        .eq('student_id', studentId),
      student?.semester_id
        ? admin
            .from('timetable_slots')
            .select('*, subjects(code, name), teachers(profiles(full_name))')
            .eq('semester_id', student.semester_id)
            .order('start_time')
        : Promise.resolve({ data: [] }),
    ]);

    const filteredAnnouncements = (annRes.data ?? []).filter(
      (a) => !a.subject_id || enrolledIds.includes(a.subject_id)
    );

    const subMap = new Map((submissionsRes.data ?? []).map((s) => [s.assignment_id, s]));
    const upcomingAssignments = (assignmentsRes.data ?? []).map((a) => ({
      ...a,
      submission: subMap.get(a.id) ?? null,
    }));

    res.json({
      student,
      enrollments: enrRes.data ?? [],
      attendance: attRes.data ?? [],
      internalMarks: marksRes.data ?? [],
      semesterResults: semRes.data ?? [],
      timetable: timetableRes.data ?? [],
      recentLectures: lecturesRes.data ?? [],
      recentAnnouncements: filteredAnnouncements,
      upcomingAssignments,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load student overview.' });
  }
});

academicsRouter.get('/student-profile', requireAuth, requireRole('student'), async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const studentId = req.user!.studentId;
    if (!studentId) {
      res.status(404).json({ error: 'Student profile not linked yet.' });
      return;
    }

    const [stRes, docsRes] = await Promise.all([
      admin
        .from('students')
        .select('*, academic_years(name), semesters(name, number), sections(name)')
        .eq('id', studentId)
        .single(),
      admin
        .from('admission_documents')
        .select('id, doc_label, file_name, created_at')
        .eq('student_id', studentId)
        .order('created_at', { ascending: false }),
    ]);

    if (stRes.error || !stRes.data) {
      res.status(404).json({ error: 'Student record not found.' });
      return;
    }

    res.json({
      student: stRes.data,
      admissionDocuments: docsRes.data ?? [],
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load personal profile.' });
  }
});

// ============================================================================
// TEACHER DASHBOARD OVERVIEW (Strictly Assigned Subjects & Sections)
// ============================================================================
academicsRouter.get('/teacher-overview', requireAuth, requireRole('teacher'), async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const teacherId = req.user!.teacherId;
    if (!teacherId) {
      res.status(404).json({ error: 'Faculty profile not found.' });
      return;
    }

    const { data: assignments } = await admin
      .from('teacher_assignments')
      .select('*, subjects(id, code, name, credits, subject_type), semesters(id, name, number), sections(id, name, branch), academic_years(id, name)')
      .eq('teacher_id', teacherId);

    const assignedSubjectIds = req.user!.assignedSubjectIds;

    const [enrollmentsRes, lecturesRes, materialsRes, assignmentsRes, announcementsRes] =
      await Promise.all([
        assignedSubjectIds.length > 0
          ? admin
              .from('student_enrollments')
              .select('subject_id, students(id, registration_number, full_name, email, sections(name))')
              .in('subject_id', assignedSubjectIds)
          : Promise.resolve({ data: [] }),
        assignedSubjectIds.length > 0
          ? admin
              .from('lectures')
              .select('id, title, topic, lecture_date, subjects(code, name)')
              .in('subject_id', assignedSubjectIds)
              .order('created_at', { ascending: false })
              .limit(6)
          : Promise.resolve({ data: [] }),
        assignedSubjectIds.length > 0
          ? admin
              .from('course_materials')
              .select('id, title, file_name, subjects(code, name)')
              .in('subject_id', assignedSubjectIds)
              .order('created_at', { ascending: false })
              .limit(6)
          : Promise.resolve({ data: [] }),
        assignedSubjectIds.length > 0
          ? admin
              .from('assignments')
              .select('id, title, due_date, max_marks, subjects(code, name)')
              .in('subject_id', assignedSubjectIds)
              .is('archived_at', null)
              .order('due_date', { ascending: true })
              .limit(6)
          : Promise.resolve({ data: [] }),
        assignedSubjectIds.length > 0
          ? admin
              .from('announcements')
              .select('id, title, body, priority, created_at, subjects(code, name)')
              .in('subject_id', assignedSubjectIds)
              .is('archived_at', null)
              .order('created_at', { ascending: false })
              .limit(6)
          : Promise.resolve({ data: [] }),
      ]);

    res.json({
      assignments: assignments ?? [],
      enrolledStudents: enrollmentsRes.data ?? [],
      recentLectures: lecturesRes.data ?? [],
      recentMaterials: materialsRes.data ?? [],
      activeAssignments: assignmentsRes.data ?? [],
      recentAnnouncements: announcementsRes.data ?? [],
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load teacher overview.' });
  }
});

// ============================================================================
// ACADEMIC RECORDS QUERY (Attendance, Marks, Semester Results — Role-Scoped)
// ============================================================================
academicsRouter.get('/records', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const subjectId = String(req.query.subjectId ?? '').trim();
    const semesterId = String(req.query.semesterId ?? '').trim();

    if (req.user!.role === 'teacher' && subjectId && !canManageSubject(req.user!, subjectId)) {
      res.status(403).json({ error: 'You are not assigned to this subject.' });
      return;
    }

    let attQuery = admin
      .from('attendance')
      .select('*, students(id, registration_number, full_name), subjects(id, code, name), semesters(name, number)')
      .order('updated_at', { ascending: false });

    let marksQuery = admin
      .from('internal_marks')
      .select('*, students(id, registration_number, full_name), subjects(id, code, name), semesters(name, number)')
      .order('updated_at', { ascending: false });

    let resultsQuery = admin
      .from('semester_results')
      .select('*, students(id, registration_number, full_name), semesters(name, number)')
      .order('updated_at', { ascending: false });

    if (req.user!.role === 'student') {
      if (!req.user!.studentId) {
        res.json({ attendance: [], internalMarks: [], semesterResults: [], editHistory: [] });
        return;
      }
      attQuery = attQuery.eq('student_id', req.user!.studentId);
      marksQuery = marksQuery.eq('student_id', req.user!.studentId);
      resultsQuery = resultsQuery.eq('student_id', req.user!.studentId);
    } else if (req.user!.role === 'teacher') {
      const assigned = req.user!.assignedSubjectIds;
      if (assigned.length === 0) {
        res.json({ attendance: [], internalMarks: [], semesterResults: [], editHistory: [] });
        return;
      }
      attQuery = attQuery.in('subject_id', assigned);
      marksQuery = marksQuery.in('subject_id', assigned);
      // Teachers do not manage whole-semester SGPA/CGPA results
      resultsQuery = resultsQuery.eq('id', '00000000-0000-0000-0000-000000000000');
    }

    if (subjectId) {
      attQuery = attQuery.eq('subject_id', subjectId);
      marksQuery = marksQuery.eq('subject_id', subjectId);
    }
    if (semesterId) {
      attQuery = attQuery.eq('semester_id', semesterId);
      marksQuery = marksQuery.eq('semester_id', semesterId);
      resultsQuery = resultsQuery.eq('semester_id', semesterId);
    }

    const [attRes, marksRes, resultsRes, historyRes] = await Promise.all([
      attQuery,
      marksQuery,
      resultsQuery,
      req.user!.role === 'student'
        ? Promise.resolve({ data: [] })
        : admin
            .from('audit_logs')
            .select('*')
            .in('entity_type', ['attendance', 'internal_marks', 'semester_result'])
            .order('created_at', { ascending: false })
            .limit(30),
    ]);

    res.json({
      attendance: attRes.data ?? [],
      internalMarks: marksRes.data ?? [],
      semesterResults: resultsRes.data ?? [],
      editHistory: historyRes.data ?? [],
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load academic records.' });
  }
});

// ============================================================================
// MANUAL ENTRY / UPDATE (Attendance, Marks, Semester Results + Audit Trail)
// ============================================================================
academicsRouter.put('/attendance', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    studentId: z.string().uuid(),
    subjectId: z.string().uuid(),
    academicYearId: z.string().uuid().optional().nullable(),
    semesterId: z.string().uuid().optional().nullable(),
    attendedClasses: z.number().int().min(0),
    totalClasses: z.number().int().min(0),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid attendance input.' });
    return;
  }
  const d = parsed.data;
  if (d.attendedClasses > d.totalClasses) {
    res.status(400).json({ error: 'Attended classes cannot exceed total classes.' });
    return;
  }
  if (!canManageSubject(req.user!, d.subjectId)) {
    res.status(403).json({ error: 'You are not authorized to modify attendance for this subject.' });
    return;
  }

  const admin = getSupabaseAdmin()!;
  const { data: prev } = await admin
    .from('attendance')
    .select('*')
    .eq('student_id', d.studentId)
    .eq('subject_id', d.subjectId)
    .maybeSingle();

  const { data, error } = await admin
    .from('attendance')
    .upsert(
      {
        student_id: d.studentId,
        subject_id: d.subjectId,
        academic_year_id: d.academicYearId || null,
        semester_id: d.semesterId || null,
        attended_classes: d.attendedClasses,
        total_classes: d.totalClasses,
        last_session_date: new Date().toISOString().slice(0, 10),
        updated_by: req.user!.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'student_id,subject_id,semester_id' }
    )
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  await logAuditEvent({
    actor: req.user,
    action: prev ? 'UPDATE_ATTENDANCE' : 'CREATE_ATTENDANCE',
    entityType: 'attendance',
    entityId: data.id,
    summary: `Attendance set to ${d.attendedClasses}/${d.totalClasses} for student ${d.studentId}`,
    oldValues: prev ? { attended: prev.attended_classes, total: prev.total_classes } : null,
    newValues: { attended: d.attendedClasses, total: d.totalClasses },
  });

  res.json({ attendance: data });
});

academicsRouter.put('/marks', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    studentId: z.string().uuid(),
    subjectId: z.string().uuid(),
    academicYearId: z.string().uuid().optional().nullable(),
    semesterId: z.string().uuid().optional().nullable(),
    quiz1: z.number().min(0).max(10),
    quiz2: z.number().min(0).max(10),
    assignmentMarks: z.number().min(0).max(20),
    midsemMarks: z.number().min(0).max(30),
    endsemMarks: z.number().min(0).max(50).nullable().optional(),
    grade: z.string().max(5).optional().nullable(),
    remarks: z.string().max(300).optional().nullable(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid marks payload.' });
    return;
  }
  const d = parsed.data;
  if (!canManageSubject(req.user!, d.subjectId)) {
    res.status(403).json({ error: 'You are not authorized to enter marks for this subject.' });
    return;
  }

  const admin = getSupabaseAdmin()!;
  const { data: prev } = await admin
    .from('internal_marks')
    .select('*')
    .eq('student_id', d.studentId)
    .eq('subject_id', d.subjectId)
    .maybeSingle();

  const { data, error } = await admin
    .from('internal_marks')
    .upsert(
      {
        student_id: d.studentId,
        subject_id: d.subjectId,
        academic_year_id: d.academicYearId || null,
        semester_id: d.semesterId || null,
        quiz1: d.quiz1,
        quiz2: d.quiz2,
        assignment_marks: d.assignmentMarks,
        midsem_marks: d.midsemMarks,
        endsem_marks: d.endsemMarks ?? null,
        grade: d.grade || null,
        remarks: d.remarks || null,
        updated_by: req.user!.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'student_id,subject_id,semester_id' }
    )
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  await logAuditEvent({
    actor: req.user,
    action: prev ? 'UPDATE_MARKS' : 'CREATE_MARKS',
    entityType: 'internal_marks',
    entityId: data.id,
    summary: `Saved marks (Internal: ${data.total_internal}, Total: ${data.total_marks}) for student ${d.studentId}`,
    oldValues: prev
      ? {
          quiz1: prev.quiz1,
          quiz2: prev.quiz2,
          assignment_marks: prev.assignment_marks,
          midsem_marks: prev.midsem_marks,
          endsem_marks: prev.endsem_marks,
        }
      : null,
    newValues: {
      quiz1: d.quiz1,
      quiz2: d.quiz2,
      assignment_marks: d.assignmentMarks,
      midsem_marks: d.midsemMarks,
      endsem_marks: d.endsemMarks ?? null,
    },
  });

  res.json({ marks: data });
});

academicsRouter.put('/results', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    studentId: z.string().uuid(),
    academicYearId: z.string().uuid().optional().nullable(),
    semesterId: z.string().uuid(),
    sgpa: z.number().min(0).max(10),
    cgpa: z.number().min(0).max(10),
    creditsRegistered: z.number().int().min(0).max(40),
    creditsEarned: z.number().int().min(0).max(40),
    resultStatus: z.enum(['Ongoing', 'Published', 'Withheld']).optional(),
    standing: z.string().max(80).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid semester result.' });
    return;
  }
  const d = parsed.data;
  const admin = getSupabaseAdmin()!;

  const { data: prev } = await admin
    .from('semester_results')
    .select('*')
    .eq('student_id', d.studentId)
    .eq('semester_id', d.semesterId)
    .maybeSingle();

  const { data, error } = await admin
    .from('semester_results')
    .upsert(
      {
        student_id: d.studentId,
        academic_year_id: d.academicYearId || null,
        semester_id: d.semesterId,
        sgpa: d.sgpa,
        cgpa: d.cgpa,
        credits_registered: d.creditsRegistered,
        credits_earned: d.creditsEarned,
        result_status: d.resultStatus ?? 'Published',
        standing: d.standing ?? 'Good Standing',
        updated_by: req.user!.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'student_id,semester_id' }
    )
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  await logAuditEvent({
    actor: req.user,
    action: prev ? 'UPDATE_SEMESTER_RESULT' : 'PUBLISH_SEMESTER_RESULT',
    entityType: 'semester_result',
    entityId: data.id,
    summary: `Saved SGPA ${d.sgpa} / CGPA ${d.cgpa} for student ${d.studentId}`,
    oldValues: prev ? { sgpa: prev.sgpa, cgpa: prev.cgpa } : null,
    newValues: { sgpa: d.sgpa, cgpa: d.cgpa },
  });

  res.json({ result: data });
});

// ============================================================================
// BULK CSV/XLSX ACADEMIC RECORDS UPLOAD (Preview -> Confirm Commit)
// ============================================================================
academicsRouter.post(
  '/bulk-preview',
  requireAuth,
  requireRole('admin', 'teacher'),
  uploadSpreadsheetFile.single('file'),
  async (req: AuthedRequest, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please attach a .csv or .xlsx spreadsheet.' });
        return;
      }
      const recordType = String(req.body.recordType ?? '') as
        | 'attendance'
        | 'internal_marks'
        | 'semester_results';
      const subjectId = String(req.body.subjectId ?? '').trim() || undefined;
      const semesterId = String(req.body.semesterId ?? '').trim() || undefined;

      if (!['attendance', 'internal_marks', 'semester_results'].includes(recordType)) {
        res.status(400).json({ error: 'Invalid recordType.' });
        return;
      }
      if (recordType === 'semester_results' && req.user!.role !== 'admin') {
        res.status(403).json({ error: 'Only Administrators can bulk upload semester results.' });
        return;
      }
      if ((recordType === 'attendance' || recordType === 'internal_marks') && subjectId) {
        if (!canManageSubject(req.user!, subjectId)) {
          res.status(403).json({ error: 'You are not assigned to this subject.' });
          return;
        }
      }

      const preview = await previewAcademicRecordImport({
        buffer: req.file.buffer,
        filename: req.file.originalname,
        recordType,
        subjectId,
        semesterId,
      });
      res.json(preview);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to preview spreadsheet.' });
    }
  }
);

academicsRouter.post('/bulk-commit', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
  try {
    const { recordType, subjectId, semesterId, academicYearId, rows } = req.body as {
      recordType: 'attendance' | 'internal_marks' | 'semester_results';
      subjectId?: string;
      semesterId?: string;
      academicYearId?: string;
      rows: ParsedAcademicRecordRow[];
    };

    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'No validated rows provided.' });
      return;
    }
    if (recordType === 'semester_results' && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Only Administrators can publish semester results.' });
      return;
    }
    if ((recordType === 'attendance' || recordType === 'internal_marks') && (!subjectId || !canManageSubject(req.user!, subjectId))) {
      res.status(403).json({ error: 'Unauthorized subject for bulk academic update.' });
      return;
    }

    const admin = getSupabaseAdmin()!;
    const validRows = rows.filter((r) => r.status !== 'invalid' && r.studentId);
    let savedCount = 0;

    if (recordType === 'attendance' && subjectId) {
      const payload = validRows.map((r) => ({
        student_id: r.studentId!,
        subject_id: subjectId,
        academic_year_id: academicYearId || null,
        semester_id: semesterId || null,
        attended_classes: r.attendedClasses ?? 0,
        total_classes: r.totalClasses ?? 0,
        last_session_date: new Date().toISOString().slice(0, 10),
        updated_by: req.user!.id,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await admin
        .from('attendance')
        .upsert(payload, { onConflict: 'student_id,subject_id,semester_id' });
      if (error) throw new Error(error.message);
      savedCount = payload.length;
    } else if (recordType === 'internal_marks' && subjectId) {
      const payload = validRows.map((r) => ({
        student_id: r.studentId!,
        subject_id: subjectId,
        academic_year_id: academicYearId || null,
        semester_id: semesterId || null,
        quiz1: r.quiz1 ?? 0,
        quiz2: r.quiz2 ?? 0,
        assignment_marks: r.assignmentMarks ?? 0,
        midsem_marks: r.midsemMarks ?? 0,
        endsem_marks: r.endsemMarks ?? null,
        grade: r.grade || null,
        updated_by: req.user!.id,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await admin
        .from('internal_marks')
        .upsert(payload, { onConflict: 'student_id,subject_id,semester_id' });
      if (error) throw new Error(error.message);
      savedCount = payload.length;
    } else if (recordType === 'semester_results' && semesterId) {
      const payload = validRows.map((r) => ({
        student_id: r.studentId!,
        academic_year_id: academicYearId || null,
        semester_id: semesterId,
        sgpa: r.sgpa ?? 0,
        cgpa: r.cgpa ?? 0,
        credits_registered: r.creditsRegistered ?? 22,
        credits_earned: r.creditsEarned ?? 22,
        result_status: 'Published',
        updated_by: req.user!.id,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await admin
        .from('semester_results')
        .upsert(payload, { onConflict: 'student_id,semester_id' });
      if (error) throw new Error(error.message);
      savedCount = payload.length;
    }

    await logAuditEvent({
      actor: req.user,
      action: `BULK_UPLOAD_${recordType.toUpperCase()}`,
      entityType: recordType === 'semester_results' ? 'semester_result' : recordType,
      entityId: subjectId ?? semesterId ?? null,
      summary: `Bulk imported ${savedCount} ${recordType} record(s) matched by registration number`,
      newValues: { savedCount, subjectId, semesterId },
    });

    res.json({ savedCount });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Bulk commit failed.' });
  }
});
