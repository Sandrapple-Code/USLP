import express from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../config/supabase.ts';
import { type AuthedRequest, requireAuth, requireRole } from '../middleware/auth.ts';
import { uploadDocumentFile, uploadSpreadsheetFile } from '../middleware/upload.ts';
import { logAuditEvent } from '../services/auditService.ts';
import { previewStudentImport, type ParsedStudentRow } from '../services/bulkImportService.ts';
import { createSignedStorageUrl, uploadToSupabaseStorage } from '../services/storageService.ts';
import { generateTemporaryStudentPassword } from '../services/studentCredentials.ts';

export const adminRouter = express.Router();

// ============================================================================
// SHARED AUTHENTICATED ACADEMIC LOOKUPS (Years, Semesters, Sections, Subjects)
// ============================================================================
adminRouter.get('/structure', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const [yearsRes, semRes, secRes, subRes, teacherRes] = await Promise.all([
      admin.from('academic_years').select('*').order('start_date', { ascending: false }),
      admin.from('semesters').select('*, academic_years(name)').order('number', { ascending: false }),
      admin.from('sections').select('*, semesters(name, number)').order('name'),
      admin.from('subjects').select('*, semesters(name, number), academic_years(name)').order('code'),
      admin.from('teachers').select('id, employee_id, department, designation, profile_id, is_active, profiles(full_name, email)').order('created_at', { ascending: false }),
    ]);

    let subjects = subRes.data ?? [];
    if (req.user!.role === 'teacher') {
      subjects = subjects.filter((s) => req.user!.assignedSubjectIds.includes(s.id));
    } else if (req.user!.role === 'student' && req.user!.enrolledSubjectIds.length > 0) {
      // Students still get all subjects for PYQ browsing plus an `isEnrolled` flag
      subjects = subjects.map((s) => ({
        ...s,
        isEnrolled: req.user!.enrolledSubjectIds.includes(s.id),
      }));
    }

    res.json({
      academicYears: yearsRes.data ?? [],
      semesters: semRes.data ?? [],
      sections: secRes.data ?? [],
      subjects,
      teachers: (teacherRes.data ?? []).map((t) => {
        const p = t.profiles as unknown as { full_name?: string; email?: string } | null;
        return {
          ...t,
          fullName: p?.full_name ?? '',
          email: p?.email ?? '',
        };
      }),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load academic structure.' });
  }
});

// ============================================================================
// ADMIN DASHBOARD METRICS
// ============================================================================
adminRouter.get('/dashboard', requireAuth, requireRole('admin'), async (_req, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const [
      studentsCount,
      teachersCount,
      activeYears,
      subjectsCount,
      recentDocs,
      pendingDocs,
      failedDocs,
      recentAudits,
    ] = await Promise.all([
      admin.from('students').select('id', { count: 'exact', head: true }).eq('is_active', true),
      admin.from('teachers').select('id', { count: 'exact', head: true }).eq('is_active', true),
      admin.from('academic_years').select('*').eq('is_active', true),
      admin.from('subjects').select('id', { count: 'exact', head: true }),
      admin
        .from('documents')
        .select('id, title, document_type, source_filename, processing_status, chunk_count, error_message, created_at, subjects(code, name)')
        .order('created_at', { ascending: false })
        .limit(8),
      admin
        .from('documents')
        .select('id', { count: 'exact', head: true })
        .in('processing_status', [
          'Uploaded',
          'Processing',
          'Transcription in progress',
          'Extracting text',
          'Generating embeddings',
        ]),
      admin
        .from('documents')
        .select('id, title, source_filename, document_type, error_message, updated_at')
        .eq('processing_status', 'Failed')
        .order('updated_at', { ascending: false })
        .limit(10),
      admin
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(12),
    ]);

    res.json({
      metrics: {
        totalStudents: studentsCount.count ?? 0,
        totalTeachers: teachersCount.count ?? 0,
        activeAcademicYears: (activeYears.data ?? []).length,
        activeAcademicYearNames: (activeYears.data ?? []).map((y) => y.name),
        totalSubjects: subjectsCount.count ?? 0,
        documentsAwaitingProcessing: pendingDocs.count ?? 0,
        failedProcessingJobs: (failedDocs.data ?? []).length,
      },
      recentUploads: recentDocs.data ?? [],
      failedJobs: failedDocs.data ?? [],
      recentAuditLogs: recentAudits.data ?? [],
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load admin dashboard.' });
  }
});

// ============================================================================
// ACADEMIC YEARS, SEMESTERS, SECTIONS, SUBJECTS, TIMETABLE CRUD (ADMIN ONLY)
// ============================================================================
adminRouter.post('/academic-years', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    name: z.string().min(4).max(30),
    startDate: z.string().min(8),
    endDate: z.string().min(8),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid academic year.' });
    return;
  }
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('academic_years')
    .insert({
      name: parsed.data.name.trim(),
      start_date: parsed.data.startDate,
      end_date: parsed.data.endDate,
      is_active: parsed.data.isActive ?? true,
    })
    .select('*')
    .single();
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  await logAuditEvent({
    actor: req.user,
    action: 'CREATE_ACADEMIC_YEAR',
    entityType: 'academic_year',
    entityId: data.id,
    summary: `Created academic year ${data.name}`,
    newValues: data,
  });
  res.status(201).json({ academicYear: data });
});

adminRouter.post('/semesters', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    academicYearId: z.string().uuid(),
    number: z.number().int().min(1).max(12),
    name: z.string().min(2).max(80),
    term: z.enum(['Odd', 'Even', 'Summer']),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid semester.' });
    return;
  }
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('semesters')
    .insert({
      academic_year_id: parsed.data.academicYearId,
      number: parsed.data.number,
      name: parsed.data.name.trim(),
      term: parsed.data.term,
      is_active: parsed.data.isActive ?? true,
    })
    .select('*')
    .single();
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  await logAuditEvent({
    actor: req.user,
    action: 'CREATE_SEMESTER',
    entityType: 'semester',
    entityId: data.id,
    summary: `Created semester ${data.name}`,
    newValues: data,
  });
  res.status(201).json({ semester: data });
});

adminRouter.post('/sections', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    semesterId: z.string().uuid(),
    name: z.string().min(1).max(30),
    branch: z.string().min(2).max(120),
    capacity: z.number().int().min(5).max(300).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid section.' });
    return;
  }
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('sections')
    .insert({
      semester_id: parsed.data.semesterId,
      name: parsed.data.name.trim(),
      branch: parsed.data.branch.trim(),
      capacity: parsed.data.capacity ?? 65,
    })
    .select('*')
    .single();
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.status(201).json({ section: data });
});

adminRouter.post('/subjects', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    code: z.string().min(2).max(24),
    name: z.string().min(2).max(160),
    department: z.string().min(2).max(120),
    credits: z.number().int().min(1).max(10),
    semesterNumber: z.number().int().min(1).max(12),
    academicYearId: z.string().uuid().optional().nullable(),
    semesterId: z.string().uuid().optional().nullable(),
    subjectType: z.enum(['Theory', 'Lab', 'Elective', 'Project']).optional(),
    description: z.string().max(600).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid subject fields.' });
    return;
  }
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('subjects')
    .insert({
      code: parsed.data.code.trim().toUpperCase(),
      name: parsed.data.name.trim(),
      department: parsed.data.department.trim(),
      credits: parsed.data.credits,
      semester_number: parsed.data.semesterNumber,
      academic_year_id: parsed.data.academicYearId || null,
      semester_id: parsed.data.semesterId || null,
      subject_type: parsed.data.subjectType ?? 'Theory',
      description: parsed.data.description?.trim() || null,
    })
    .select('*')
    .single();
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  await logAuditEvent({
    actor: req.user,
    action: 'CREATE_SUBJECT',
    entityType: 'subject',
    entityId: data.id,
    summary: `Created subject ${data.code} — ${data.name}`,
    newValues: data,
  });
  res.status(201).json({ subject: data });
});

adminRouter.get('/timetable', requireAuth, requireRole('admin', 'teacher'), async (_req, res) => {
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('timetable_slots')
    .select('*, semesters(name, number), sections(name, branch), subjects(code, name), teachers(employee_id, profiles(full_name))')
    .order('day_of_week')
    .order('start_time');
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ slots: data ?? [] });
});

adminRouter.post('/timetable', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    semesterId: z.string().uuid(),
    sectionId: z.string().uuid().optional().nullable(),
    subjectId: z.string().uuid(),
    teacherId: z.string().uuid().optional().nullable(),
    dayOfWeek: z.enum(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']),
    startTime: z.string().min(4).max(10),
    endTime: z.string().min(4).max(10),
    room: z.string().min(2).max(50),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid timetable slot.' });
    return;
  }
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('timetable_slots')
    .insert({
      semester_id: parsed.data.semesterId,
      section_id: parsed.data.sectionId || null,
      subject_id: parsed.data.subjectId,
      teacher_id: parsed.data.teacherId || null,
      day_of_week: parsed.data.dayOfWeek,
      start_time: parsed.data.startTime,
      end_time: parsed.data.endTime,
      room: parsed.data.room.trim(),
    })
    .select('*')
    .single();
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.status(201).json({ slot: data });
});

adminRouter.delete('/timetable/:id', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  const { error } = await admin.from('timetable_slots').delete().eq('id', req.params.id);
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  await logAuditEvent({
    actor: req.user,
    action: 'DELETE_TIMETABLE_SLOT',
    entityType: 'timetable_slot',
    entityId: req.params.id,
    summary: `Removed timetable slot ${req.params.id}`,
  });
  res.json({ ok: true });
});

// ============================================================================
// STUDENT MANAGEMENT (CRUD, PROMOTION, ADMISSION DOCS, BULK CSV/XLSX)
// ============================================================================
adminRouter.get('/students', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const search = String(req.query.search ?? '').trim().toLowerCase();
    const semesterId = String(req.query.semesterId ?? '').trim();
    const sectionId = String(req.query.sectionId ?? '').trim();

    let query = admin
      .from('students')
      .select('*, academic_years(name), semesters(name, number), sections(name)')
      .order('registration_number');

    if (semesterId) query = query.eq('semester_id', semesterId);
    if (sectionId) query = query.eq('section_id', sectionId);

    const { data, error } = await query;
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    let list = data ?? [];

    // Teachers can ONLY view students enrolled in their assigned subjects
    if (req.user!.role === 'teacher') {
      if (req.user!.assignedSubjectIds.length === 0) {
        res.json({ students: [] });
        return;
      }
      const { data: enrollments } = await admin
        .from('student_enrollments')
        .select('student_id')
        .in('subject_id', req.user!.assignedSubjectIds);
      const allowedIds = new Set((enrollments ?? []).map((e) => e.student_id));
      list = list.filter((s) => allowedIds.has(s.id));
    }

    if (search) {
      list = list.filter((s) =>
        `${s.registration_number} ${s.full_name} ${s.email} ${s.branch}`
          .toLowerCase()
          .includes(search)
      );
    }

    res.json({ students: list });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list students.' });
  }
});

adminRouter.get('/students/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const studentId = req.params.id;
    const [stRes, enrRes, attRes, marksRes, semRes, docsRes] = await Promise.all([
      admin
        .from('students')
        .select('*, academic_years(name), semesters(name, number), sections(name)')
        .eq('id', studentId)
        .single(),
      admin
        .from('student_enrollments')
        .select('*, subjects(code, name, credits), semesters(name, number)')
        .eq('student_id', studentId),
      admin
        .from('attendance')
        .select('*, subjects(code, name)')
        .eq('student_id', studentId),
      admin
        .from('internal_marks')
        .select('*, subjects(code, name)')
        .eq('student_id', studentId),
      admin
        .from('semester_results')
        .select('*, semesters(name, number)')
        .eq('student_id', studentId),
      admin
        .from('admission_documents')
        .select('*')
        .eq('student_id', studentId)
        .order('created_at', { ascending: false }),
    ]);

    if (stRes.error || !stRes.data) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    res.json({
      student: stRes.data,
      enrollments: enrRes.data ?? [],
      attendance: attRes.data ?? [],
      internalMarks: marksRes.data ?? [],
      semesterResults: semRes.data ?? [],
      admissionDocuments: docsRes.data ?? [],
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load student profile.' });
  }
});

const createStudentSchema = z.object({
  registrationNumber: z.string().min(3).max(40),
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  fatherName: z.string().max(120).optional(),
  motherName: z.string().max(120).optional(),
  dateOfBirth: z.string().optional(),
  phone: z.string().max(30).optional(),
  address: z.string().max(400).optional(),
  branch: z.string().min(2).max(120).optional(),
  admissionYear: z.number().int().min(2000).max(2100).optional(),
  admissionCategory: z.string().max(60).optional(),
  academicYearId: z.string().uuid().optional().nullable(),
  semesterId: z.string().uuid().optional().nullable(),
  sectionId: z.string().uuid().optional().nullable(),
  autoEnrollSemesterSubjects: z.boolean().optional(),
});

adminRouter.post('/students', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  try {
    const parsed = createStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid student details.' });
      return;
    }
    const admin = getSupabaseAdmin()!;
    const d = parsed.data;
    const regNo = d.registrationNumber.trim().toUpperCase();
    const email = d.email.trim().toLowerCase();

    // Prevent accidental duplicate overwrite
    const { data: dup } = await admin
      .from('students')
      .select('id, registration_number, email')
      .or(`registration_number.eq.${regNo},email.eq.${email}`)
      .maybeSingle();

    if (dup) {
      res.status(409).json({
        error: `A student with registration number ${regNo} or email ${email} already exists.`,
      });
      return;
    }

    const { data: existingProfile, error: profileLookupError } = await admin
      .from('profiles')
      .select('id, role, is_active')
      .eq('email', email)
      .maybeSingle();
    if (profileLookupError) {
      res.status(500).json({ error: `Could not check for an existing student login: ${profileLookupError.message}` });
      return;
    }

    if (existingProfile && existingProfile.role !== 'student') {
      res.status(409).json({ error: 'This email belongs to a non-student account and cannot be linked.' });
      return;
    }

    if (existingProfile && !existingProfile.is_active) {
      res.status(409).json({ error: 'This student login is deactivated. Reactivate it before linking.' });
      return;
    }

    let uid: string;
    let temporaryPassword: string | undefined;
    let createdAuthUser = false;
    if (existingProfile) {
      const { data: linkedStudent, error: linkedStudentError } = await admin
        .from('students')
        .select('id')
        .eq('profile_id', existingProfile.id)
        .maybeSingle();
      if (linkedStudentError) {
        res.status(500).json({ error: `Could not verify the existing account link: ${linkedStudentError.message}` });
        return;
      }
      if (linkedStudent) {
        res.status(409).json({ error: 'This student login is already linked to an academic record.' });
        return;
      }
      uid = existingProfile.id;
      const { error: profileUpdateError } = await admin
        .from('profiles')
        .update({ full_name: d.fullName.trim(), phone: d.phone?.trim() || null })
        .eq('id', uid);
      if (profileUpdateError) {
        res.status(500).json({ error: `Could not update the existing student login: ${profileUpdateError.message}` });
        return;
      }
    } else {
      temporaryPassword = generateTemporaryStudentPassword();
      const { data: authUser, error: authErr } = await admin.auth.admin.createUser({
        email,
        password: temporaryPassword,
        email_confirm: true,
        user_metadata: { full_name: d.fullName.trim(), registration_number: regNo },
      });

      if (authErr || !authUser.user) {
        res.status(400).json({ error: authErr?.message || 'Failed to provision Supabase Auth login.' });
        return;
      }

      uid = authUser.user.id;
      createdAuthUser = true;
      const { error: profErr } = await admin.from('profiles').insert({
        id: uid,
        email,
        full_name: d.fullName.trim(),
        role: 'student',
        phone: d.phone?.trim() || null,
        is_active: true,
      });

      if (profErr) {
        await admin.auth.admin.deleteUser(uid);
        res.status(500).json({ error: profErr.message });
        return;
      }
    }

    const { data: student, error: stErr } = await admin
      .from('students')
      .insert({
        profile_id: uid,
        registration_number: regNo,
        full_name: d.fullName.trim(),
        email,
        father_name: d.fatherName?.trim() || null,
        mother_name: d.motherName?.trim() || null,
        date_of_birth: d.dateOfBirth || null,
        phone: d.phone?.trim() || null,
        address: d.address?.trim() || null,
        branch: d.branch?.trim() || 'Computer Science & Engineering',
        admission_year: d.admissionYear ?? new Date().getFullYear(),
        admission_category: d.admissionCategory?.trim() || 'General',
        academic_year_id: d.academicYearId || null,
        semester_id: d.semesterId || null,
        section_id: d.sectionId || null,
        is_active: true,
      })
      .select('*')
      .single();

    if (stErr || !student) {
      if (createdAuthUser) {
        await admin.auth.admin.deleteUser(uid);
      }
      res.status(500).json({ error: stErr?.message || 'Failed to insert student record.' });
      return;
    }

    // Auto-enroll into subjects for the selected semester if requested
    if (d.autoEnrollSemesterSubjects !== false && d.semesterId && d.academicYearId) {
      const { data: semSubjects } = await admin
        .from('subjects')
        .select('id')
        .eq('semester_id', d.semesterId);
      if (semSubjects && semSubjects.length > 0) {
        await admin.from('student_enrollments').upsert(
          semSubjects.map((sub) => ({
            student_id: student.id,
            subject_id: sub.id,
            academic_year_id: d.academicYearId!,
            semester_id: d.semesterId!,
            section_id: d.sectionId || null,
            status: 'Enrolled',
          })),
          { onConflict: 'student_id,subject_id,semester_id' }
        );
      }
    }

    await logAuditEvent({
      actor: req.user,
      action: 'CREATE_STUDENT',
      entityType: 'student',
      entityId: student.id,
      summary: existingProfile
        ? `Created and linked student ${student.full_name} (${student.registration_number}) to an existing student login`
        : `Created student ${student.full_name} (${student.registration_number})`,
      newValues: { registration_number: regNo, email, branch: student.branch },
    });

    res.status(201).json({ student, temporaryPassword, accountLinked: Boolean(existingProfile) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create student.' });
  }
});

adminRouter.post(
  '/students/:id/reset-password',
  requireAuth,
  requireRole('admin'),
  async (req: AuthedRequest, res) => {
    try {
      const admin = getSupabaseAdmin()!;
      const { data: student, error: studentErr } = await admin
        .from('students')
        .select('id, profile_id, registration_number, full_name, email')
        .eq('id', req.params.id)
        .single();

      if (studentErr || !student) {
        res.status(404).json({ error: 'Student not found.' });
        return;
      }
      if (!student.profile_id) {
        res.status(409).json({ error: 'This student has no linked login account.' });
        return;
      }

      const temporaryPassword = generateTemporaryStudentPassword();
      const { error: updateErr } = await admin.auth.admin.updateUserById(student.profile_id, {
        password: temporaryPassword,
      });

      if (updateErr) {
        res.status(400).json({ error: updateErr.message });
        return;
      }

      await logAuditEvent({
        actor: req.user,
        action: 'RESET_STUDENT_PASSWORD',
        entityType: 'student',
        entityId: student.id,
        summary: `Generated a new temporary password for ${student.full_name} (${student.registration_number})`,
        newValues: { registration_number: student.registration_number, email: student.email },
      });

      res.json({
        student: {
          registrationNumber: student.registration_number,
          fullName: student.full_name,
          email: student.email,
        },
        temporaryPassword,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to reset student password.' });
    }
  }
);

adminRouter.post(
  '/students/:id/link-account',
  requireAuth,
  requireRole('admin'),
  async (req: AuthedRequest, res) => {
    try {
      const admin = getSupabaseAdmin()!;
      const { data: student, error: studentError } = await admin
        .from('students')
        .select('id, profile_id, registration_number, full_name, email')
        .eq('id', req.params.id)
        .single();

      if (studentError || !student) {
        res.status(404).json({ error: 'Student academic record not found.' });
        return;
      }
      if (student.profile_id) {
        res.status(409).json({ error: 'This academic record already has a login account.' });
        return;
      }

      const { data: profile, error: profileError } = await admin
        .from('profiles')
        .select('id, role, is_active')
        .eq('email', student.email)
        .maybeSingle();
      if (profileError) {
        res.status(500).json({ error: `Could not find a matching student login: ${profileError.message}` });
        return;
      }
      if (!profile || profile.role !== 'student') {
        res.status(404).json({ error: 'No self-registered student login matches this academic record email.' });
        return;
      }
      if (!profile.is_active) {
        res.status(409).json({ error: 'The matching student login is deactivated.' });
        return;
      }

      const { data: existingLink, error: existingLinkError } = await admin
        .from('students')
        .select('id')
        .eq('profile_id', profile.id)
        .maybeSingle();
      if (existingLinkError) {
        res.status(500).json({ error: `Could not verify the student login link: ${existingLinkError.message}` });
        return;
      }
      if (existingLink) {
        res.status(409).json({ error: 'This login is already linked to another student record.' });
        return;
      }

      const { data: linkedStudent, error: linkError } = await admin
        .from('students')
        .update({ profile_id: profile.id, updated_at: new Date().toISOString() })
        .eq('id', student.id)
        .is('profile_id', null)
        .select('id')
        .maybeSingle();
      if (linkError) {
        res.status(500).json({ error: `Could not link the student login: ${linkError.message}` });
        return;
      }
      if (!linkedStudent) {
        res.status(409).json({ error: 'This academic record was linked by another administrator. Refresh and retry.' });
        return;
      }

      await logAuditEvent({
        actor: req.user,
        action: 'LINK_STUDENT_ACCOUNT',
        entityType: 'student',
        entityId: student.id,
        summary: `Linked existing student login to ${student.full_name} (${student.registration_number})`,
        newValues: { email: student.email, profile_id: profile.id },
      });

      res.json({ ok: true, studentId: student.id, profileId: profile.id });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to link student login.',
      });
    }
  }
);

adminRouter.patch('/students/:id', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const studentId = req.params.id;
    const { data: existing, error: findErr } = await admin
      .from('students')
      .select('*')
      .eq('id', studentId)
      .single();

    if (findErr || !existing) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    const allowedMap: Array<[string, string]> = [
      ['fullName', 'full_name'],
      ['fatherName', 'father_name'],
      ['motherName', 'mother_name'],
      ['dateOfBirth', 'date_of_birth'],
      ['phone', 'phone'],
      ['address', 'address'],
      ['branch', 'branch'],
      ['admissionCategory', 'admission_category'],
      ['academicYearId', 'academic_year_id'],
      ['semesterId', 'semester_id'],
      ['sectionId', 'section_id'],
      ['isActive', 'is_active'],
    ];

    for (const [bodyKey, colKey] of allowedMap) {
      if (req.body[bodyKey] !== undefined) {
        patch[colKey] = req.body[bodyKey] === '' ? null : req.body[bodyKey];
      }
    }

    const { data: updated, error: updErr } = await admin
      .from('students')
      .update(patch)
      .eq('id', studentId)
      .select('*')
      .single();

    if (updErr) {
      res.status(400).json({ error: updErr.message });
      return;
    }

    // Mirror active flag and full name into profiles table
    if (existing.profile_id && (patch.is_active !== undefined || patch.full_name !== undefined)) {
      const profPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (patch.is_active !== undefined) profPatch.is_active = patch.is_active;
      if (patch.full_name !== undefined) profPatch.full_name = patch.full_name;
      await admin.from('profiles').update(profPatch).eq('id', existing.profile_id);
    }

    await logAuditEvent({
      actor: req.user,
      action: patch.is_active === false ? 'DEACTIVATE_STUDENT' : 'UPDATE_STUDENT',
      entityType: 'student',
      entityId: studentId,
      summary: `Updated student ${existing.registration_number}`,
      oldValues: {
        full_name: existing.full_name,
        semester_id: existing.semester_id,
        section_id: existing.section_id,
        is_active: existing.is_active,
      },
      newValues: patch,
    });

    res.json({ student: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update student.' });
  }
});

adminRouter.post('/students/promote', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    studentIds: z.array(z.string().uuid()).min(1),
    targetAcademicYearId: z.string().uuid(),
    targetSemesterId: z.string().uuid(),
    targetSectionId: z.string().uuid().optional().nullable(),
    autoEnroll: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid promotion payload.' });
    return;
  }

  const admin = getSupabaseAdmin()!;
  const { studentIds, targetAcademicYearId, targetSemesterId, targetSectionId, autoEnroll } =
    parsed.data;

  const { error } = await admin
    .from('students')
    .update({
      academic_year_id: targetAcademicYearId,
      semester_id: targetSemesterId,
      section_id: targetSectionId || null,
      updated_at: new Date().toISOString(),
    })
    .in('id', studentIds);

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  if (autoEnroll !== false) {
    const { data: semSubjects } = await admin
      .from('subjects')
      .select('id')
      .eq('semester_id', targetSemesterId);
    if (semSubjects && semSubjects.length > 0) {
      const enrollments = studentIds.flatMap((sid) =>
        semSubjects.map((sub) => ({
          student_id: sid,
          subject_id: sub.id,
          academic_year_id: targetAcademicYearId,
          semester_id: targetSemesterId,
          section_id: targetSectionId || null,
          status: 'Enrolled',
        }))
      );
      await admin
        .from('student_enrollments')
        .upsert(enrollments, { onConflict: 'student_id,subject_id,semester_id' });
    }
  }

  await logAuditEvent({
    actor: req.user,
    action: 'PROMOTE_STUDENTS',
    entityType: 'student',
    summary: `Promoted ${studentIds.length} student(s) to target semester`,
    newValues: { count: studentIds.length, targetAcademicYearId, targetSemesterId },
  });

  res.json({ promotedCount: studentIds.length });
});

adminRouter.post(
  '/students/:id/admission-documents',
  requireAuth,
  requireRole('admin'),
  uploadDocumentFile.single('file'),
  async (req: AuthedRequest, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please attach a document file.' });
        return;
      }
      const docLabel = String(req.body.docLabel ?? req.file.originalname).trim();
      const studentId = req.params.id;
      const admin = getSupabaseAdmin()!;

      const { storagePath } = await uploadToSupabaseStorage({
        bucket: 'admission-docs',
        folder: `students/${studentId}`,
        originalName: req.file.originalname,
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
      });

      const { data, error } = await admin
        .from('admission_documents')
        .insert({
          student_id: studentId,
          doc_label: docLabel,
          file_name: req.file.originalname,
          storage_bucket: 'admission-docs',
          storage_path: storagePath,
          uploaded_by: req.user!.id,
        })
        .select('*')
        .single();

      if (error) {
        res.status(400).json({ error: error.message });
        return;
      }

      await logAuditEvent({
        actor: req.user,
        action: 'UPLOAD_ADMISSION_DOC',
        entityType: 'admission_document',
        entityId: data.id,
        summary: `Uploaded admission document "${docLabel}" for student ${studentId}`,
      });

      res.status(201).json({ document: data });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to upload admission document.' });
    }
  }
);

adminRouter.get('/admission-documents/:id/signed-url', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const { data: doc, error } = await admin
      .from('admission_documents')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (error || !doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }

    if (req.user!.role !== 'admin' && req.user!.studentId !== doc.student_id) {
      res.status(403).json({ error: 'Access denied to this admission document.' });
      return;
    }

    const signedUrl = await createSignedStorageUrl(doc.storage_bucket, doc.storage_path);
    res.json({ signedUrl, fileName: doc.file_name });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to generate download link.' });
  }
});

// Bulk CSV/XLSX Student Import: Preview -> Confirm Commit
adminRouter.post(
  '/students/bulk-preview',
  requireAuth,
  requireRole('admin'),
  uploadSpreadsheetFile.single('file'),
  async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please upload a .csv or .xlsx student roster file.' });
        return;
      }
      const preview = await previewStudentImport(req.file.buffer, req.file.originalname);
      res.json(preview);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse spreadsheet.' });
    }
  }
);

adminRouter.post('/students/bulk-commit', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  try {
    const {
      rows,
      academicYearId,
      semesterId,
      sectionId,
      updateExisting = false,
    } = req.body as {
      rows?: ParsedStudentRow[];
      academicYearId?: string | null;
      semesterId?: string | null;
      sectionId?: string | null;
      updateExisting?: boolean;
    };

    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'No validated rows provided for import.' });
      return;
    }

    const admin = getSupabaseAdmin()!;
    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const credentials: Array<{
      registrationNumber: string;
      fullName: string;
      email: string;
      temporaryPassword: string;
    }> = [];
    const failures: Array<{ rowNumber: number; registrationNumber: string; error: string }> = [];

    const { data: semSubjects } = semesterId
      ? await admin.from('subjects').select('id').eq('semester_id', semesterId)
      : { data: [] };

    type ImportOutcome =
      | { kind: 'created'; credential?: (typeof credentials)[number]; failure?: (typeof failures)[number] }
      | { kind: 'updated' }
      | { kind: 'skipped' }
      | { kind: 'failed'; failure: (typeof failures)[number] };

    const makeFailure = (row: ParsedStudentRow, error: string) => ({
      rowNumber: row.rowNumber,
      registrationNumber: row.registrationNumber,
      error,
    });

    const deleteAuthUser = async (userId: string): Promise<string | null> => {
      try {
        const { error } = await admin.auth.admin.deleteUser(userId);
        return error?.message ?? null;
      } catch (err) {
        return err instanceof Error ? err.message : 'Unknown cleanup error';
      }
    };

    const processRow = async (row: ParsedStudentRow): Promise<ImportOutcome> => {
      if (row.status === 'invalid' || row.status === 'duplicate_in_file') {
        return { kind: 'skipped' };
      }

      let authUserId: string | null = null;
      let createdAuthUser = false;
      let studentInsertAttempted = false;
      let studentCreated = false;
      let credential: (typeof credentials)[number] | null = null;

      try {
        if (row.status === 'duplicate_existing') {
          if (!updateExisting || !row.existingStudentId) {
            return { kind: 'skipped' };
          }

          const { error } = await admin
            .from('students')
            .update({
              full_name: row.fullName,
              father_name: row.fatherName || null,
              mother_name: row.motherName || null,
              date_of_birth: row.dateOfBirth || null,
              phone: row.phone || null,
              address: row.address || null,
              branch: row.branch,
              academic_year_id: academicYearId || null,
              semester_id: semesterId || null,
              section_id: sectionId || null,
              updated_at: new Date().toISOString(),
            })
            .eq('id', row.existingStudentId);

          return error
            ? { kind: 'failed', failure: makeFailure(row, error.message) }
            : { kind: 'updated' };
        }

        const { data: existingProfile, error: profileLookupError } = await admin
          .from('profiles')
          .select('id, role, is_active')
          .eq('email', row.email)
          .maybeSingle();
        if (profileLookupError) {
          return { kind: 'failed', failure: makeFailure(row, profileLookupError.message) };
        }

        let uid: string;
        if (existingProfile) {
          if (existingProfile.role !== 'student') {
            return {
              kind: 'failed',
              failure: makeFailure(row, 'Email belongs to a non-student account and cannot be linked.'),
            };
          }
          if (!existingProfile.is_active) {
            return {
              kind: 'failed',
              failure: makeFailure(row, 'Matching student login is deactivated; reactivate it before importing.'),
            };
          }

          const { data: linkedStudent, error: linkedStudentError } = await admin
            .from('students')
            .select('id')
            .eq('profile_id', existingProfile.id)
            .maybeSingle();
          if (linkedStudentError) {
            return { kind: 'failed', failure: makeFailure(row, linkedStudentError.message) };
          }
          if (linkedStudent) {
            return {
              kind: 'failed',
              failure: makeFailure(row, 'Matching login is already linked to a different student record.'),
            };
          }

          uid = existingProfile.id;
          const { error: profileUpdateError } = await admin
            .from('profiles')
            .update({ full_name: row.fullName, phone: row.phone || null })
            .eq('id', uid);
          if (profileUpdateError) {
            return { kind: 'failed', failure: makeFailure(row, profileUpdateError.message) };
          }
        } else {
          const temporaryPassword = generateTemporaryStudentPassword();
          const { data: authRes, error: authErr } = await admin.auth.admin.createUser({
            email: row.email,
            password: temporaryPassword,
            email_confirm: true,
            user_metadata: { full_name: row.fullName, registration_number: row.registrationNumber },
          });

          if (authErr || !authRes.user) {
            return { kind: 'failed', failure: makeFailure(row, authErr?.message || 'Auth provisioning failed') };
          }

          uid = authRes.user.id;
          createdAuthUser = true;
          const { error: profErr } = await admin.from('profiles').insert({
            id: uid,
            email: row.email,
            full_name: row.fullName,
            role: 'student',
            phone: row.phone || null,
            is_active: true,
          });

          if (profErr) {
            const cleanupError = await deleteAuthUser(uid);
            const error = cleanupError
              ? `${profErr.message}; failed to remove the incomplete auth account: ${cleanupError}`
              : profErr.message;
            return { kind: 'failed', failure: makeFailure(row, error) };
          }

          credential = {
            registrationNumber: row.registrationNumber,
            fullName: row.fullName,
            email: row.email,
            temporaryPassword,
          };
        }
        authUserId = uid;
        studentInsertAttempted = true;
        const { data: student, error: studentErr } = await admin
          .from('students')
          .insert({
            profile_id: uid,
            registration_number: row.registrationNumber,
            full_name: row.fullName,
            email: row.email,
            father_name: row.fatherName || null,
            mother_name: row.motherName || null,
            date_of_birth: row.dateOfBirth || null,
            phone: row.phone || null,
            address: row.address || null,
            branch: row.branch,
            admission_year: row.admissionYear,
            admission_category: row.admissionCategory,
            academic_year_id: academicYearId || null,
            semester_id: semesterId || null,
            section_id: sectionId || null,
            is_active: true,
          })
          .select('id')
          .single();

        if (studentErr || !student) {
          const cleanupError = createdAuthUser ? await deleteAuthUser(uid) : null;
          if (createdAuthUser) authUserId = null;
          const message = studentErr?.message || 'Student insert failed';
          const error = cleanupError
            ? `${message}; failed to remove the incomplete auth account: ${cleanupError}`
            : message;
          return { kind: 'failed', failure: makeFailure(row, error) };
        }

        studentCreated = true;

        if (academicYearId && semesterId && semSubjects && semSubjects.length > 0) {
          const { error: enrollmentErr } = await admin.from('student_enrollments').upsert(
            semSubjects.map((sub) => ({
              student_id: student.id,
              subject_id: sub.id,
              academic_year_id: academicYearId,
              semester_id: semesterId,
              section_id: sectionId || null,
              status: 'Enrolled',
            })),
            { onConflict: 'student_id,subject_id,semester_id' }
          );

          if (enrollmentErr) {
            return {
              kind: 'created',
              ...(credential ? { credential } : {}),
              failure: makeFailure(row, `Student account created, but subject enrolment failed: ${enrollmentErr.message}`),
            };
          }
        }

        return { kind: 'created', ...(credential ? { credential } : {}) };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unexpected row import error';
        if (studentCreated) {
          return {
            kind: 'created',
            ...(credential ? { credential } : {}),
            failure: makeFailure(row, `Student account created, but a follow-up step failed: ${message}`),
          };
        }

        if (authUserId && studentInsertAttempted) {
          try {
            const { data: savedStudent, error: lookupErr } = await admin
              .from('students')
              .select('id')
              .eq('profile_id', authUserId)
              .maybeSingle();

            if (lookupErr) {
              return {
                kind: 'failed',
                failure: makeFailure(row, `Could not confirm whether the student record was saved: ${lookupErr.message}. Check this row before retrying.`),
              };
            }
            if (savedStudent) {
              return {
                kind: 'created',
                ...(credential ? { credential } : {}),
                failure: makeFailure(row, `Student record was saved, but a follow-up step failed: ${message}`),
              };
            }
          } catch (lookupErr) {
            const detail = lookupErr instanceof Error ? lookupErr.message : 'Unknown lookup error';
            return {
              kind: 'failed',
              failure: makeFailure(row, `Could not confirm whether the student record was saved: ${detail}. Check this row before retrying.`),
            };
          }
        }

        const cleanupError = authUserId && createdAuthUser ? await deleteAuthUser(authUserId) : null;
        const error = cleanupError
          ? `${message}; failed to remove the incomplete auth account: ${cleanupError}`
          : message;
        return { kind: 'failed', failure: makeFailure(row, error) };
      }
    };

    const batchSize = 8;
    for (let offset = 0; offset < rows.length; offset += batchSize) {
      const outcomes = await Promise.all(rows.slice(offset, offset + batchSize).map(processRow));
      for (const outcome of outcomes) {
        if (outcome.kind === 'created') {
          if (outcome.credential) credentials.push(outcome.credential);
          createdCount++;
          if (outcome.failure) failures.push(outcome.failure);
        } else if (outcome.kind === 'updated') {
          updatedCount++;
        } else if (outcome.kind === 'skipped') {
          skippedCount++;
        } else {
          failures.push(outcome.failure);
        }
      }
    }

    await logAuditEvent({
      actor: req.user,
      action: 'BULK_IMPORT_STUDENTS',
      entityType: 'student',
      summary: `Bulk student import: ${createdCount} created, ${updatedCount} updated, ${skippedCount} skipped, ${failures.length} failed`,
      newValues: { createdCount, updatedCount, skippedCount, failedCount: failures.length },
    });

    res.json({ createdCount, updatedCount, skippedCount, failures, credentials });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Bulk student import failed.' });
  }
});

// ============================================================================
// TEACHER MANAGEMENT, COURSE ASSIGNMENTS, ENROLMENTS & AUDIT LOGS
// ============================================================================
adminRouter.post('/teachers', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    fullName: z.string().min(2).max(120),
    email: z.string().email(),
    password: z.string().min(8).max(128),
    employeeId: z.string().min(2).max(40),
    department: z.string().min(2).max(120),
    designation: z.string().min(2).max(100),
    specialization: z.string().max(160).optional(),
    officeRoom: z.string().max(60).optional(),
    phone: z.string().max(30).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid teacher fields.' });
    return;
  }

  const admin = getSupabaseAdmin()!;
  const d = parsed.data;
  const email = d.email.trim().toLowerCase();

  const { data: authRes, error: authErr } = await admin.auth.admin.createUser({
    email,
    password: d.password,
    email_confirm: true,
    user_metadata: { full_name: d.fullName.trim() },
  });

  if (authErr || !authRes.user) {
    res.status(400).json({ error: authErr?.message || 'Unable to provision teacher login.' });
    return;
  }

  const uid = authRes.user.id;
  const { error: profErr } = await admin.from('profiles').insert({
    id: uid,
    email,
    full_name: d.fullName.trim(),
    role: 'teacher',
    phone: d.phone?.trim() || null,
    is_active: true,
  });

  if (profErr) {
    await admin.auth.admin.deleteUser(uid);
    res.status(400).json({ error: profErr.message });
    return;
  }

  const { data: teacher, error: tcErr } = await admin
    .from('teachers')
    .insert({
      profile_id: uid,
      employee_id: d.employeeId.trim().toUpperCase(),
      department: d.department.trim(),
      designation: d.designation.trim(),
      specialization: d.specialization?.trim() || null,
      office_room: d.officeRoom?.trim() || null,
      phone: d.phone?.trim() || null,
      is_active: true,
    })
    .select('*')
    .single();

  if (tcErr || !teacher) {
    await admin.auth.admin.deleteUser(uid);
    res.status(400).json({ error: tcErr?.message || 'Failed to save teacher record.' });
    return;
  }

  await logAuditEvent({
    actor: req.user,
    action: 'CREATE_TEACHER',
    entityType: 'teacher',
    entityId: teacher.id,
    summary: `Added faculty member ${d.fullName} (${teacher.employee_id})`,
  });

  res.status(201).json({ teacher });
});

adminRouter.get('/teacher-assignments', requireAuth, requireRole('admin'), async (_req, res) => {
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('teacher_assignments')
    .select('*, teachers(employee_id, profiles(full_name, email)), subjects(code, name), semesters(name, number), sections(name), academic_years(name)')
    .order('created_at', { ascending: false });
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ assignments: data ?? [] });
});

adminRouter.post('/teacher-assignments', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    teacherId: z.string().uuid(),
    subjectId: z.string().uuid(),
    academicYearId: z.string().uuid(),
    semesterId: z.string().uuid(),
    sectionId: z.string().uuid().optional().nullable(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid teacher assignment.' });
    return;
  }
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('teacher_assignments')
    .insert({
      teacher_id: parsed.data.teacherId,
      subject_id: parsed.data.subjectId,
      academic_year_id: parsed.data.academicYearId,
      semester_id: parsed.data.semesterId,
      section_id: parsed.data.sectionId || null,
    })
    .select('*')
    .single();

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  await logAuditEvent({
    actor: req.user,
    action: 'ASSIGN_TEACHER_SUBJECT',
    entityType: 'teacher_assignment',
    entityId: data.id,
    summary: `Assigned teacher ${parsed.data.teacherId} to subject ${parsed.data.subjectId}`,
  });

  res.status(201).json({ assignment: data });
});

adminRouter.delete('/teacher-assignments/:id', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  const { error } = await admin.from('teacher_assignments').delete().eq('id', req.params.id);
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  await logAuditEvent({
    actor: req.user,
    action: 'REMOVE_TEACHER_ASSIGNMENT',
    entityType: 'teacher_assignment',
    entityId: req.params.id,
    summary: `Removed teacher subject assignment ${req.params.id}`,
  });
  res.json({ ok: true });
});

adminRouter.post('/enrollments', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  const schema = z.object({
    studentId: z.string().uuid(),
    subjectId: z.string().uuid(),
    academicYearId: z.string().uuid(),
    semesterId: z.string().uuid(),
    sectionId: z.string().uuid().optional().nullable(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid enrolment.' });
    return;
  }
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('student_enrollments')
    .upsert(
      {
        student_id: parsed.data.studentId,
        subject_id: parsed.data.subjectId,
        academic_year_id: parsed.data.academicYearId,
        semester_id: parsed.data.semesterId,
        section_id: parsed.data.sectionId || null,
        status: 'Enrolled',
      },
      { onConflict: 'student_id,subject_id,semester_id' }
    )
    .select('*')
    .single();
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.status(201).json({ enrollment: data });
});

adminRouter.delete('/enrollments/:id', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  const { error } = await admin.from('student_enrollments').delete().eq('id', req.params.id);
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  await logAuditEvent({
    actor: req.user,
    action: 'REMOVE_ENROLLMENT',
    entityType: 'student_enrollment',
    entityId: req.params.id,
    summary: `Removed student subject enrolment ${req.params.id}`,
  });
  res.json({ ok: true });
});

adminRouter.get('/audit-logs', requireAuth, requireRole('admin'), async (_req, res) => {
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ logs: data ?? [] });
});
