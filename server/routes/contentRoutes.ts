import express from 'express';
import { getSupabaseAdmin } from '../config/supabase.ts';
import {
  type AuthedRequest,
  canAccessSubject,
  canManageSubject,
  requireAuth,
  requireRole,
} from '../middleware/auth.ts';
import {
  uploadDocumentFile,
  uploadLectureMediaFile,
  uploadSubmissionFile,
} from '../middleware/upload.ts';
import { logAuditEvent } from '../services/auditService.ts';
import {
  enqueueDocumentIngestion,
  purgeDocumentVectors,
  retryDocumentIngestion,
} from '../services/ragIngestionService.ts';
import {
  computeSha256,
  createSignedStorageUrl,
  deleteFromSupabaseStorage,
  uploadToSupabaseStorage,
} from '../services/storageService.ts';

export const contentRouter = express.Router();

function isValidHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

// ============================================================================
// RECORDED LECTURES (Year -> Semester -> Subject -> Professor -> Lectures)
// ============================================================================
contentRouter.get('/lectures', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    let query = admin
      .from('lectures')
      .select(
        '*, academic_years(id, name), semesters(id, name, number), subjects(id, code, name), documents(id, processing_status, chunk_count, error_message)'
      )
      .order('lecture_date', { ascending: false });

    if (req.user!.role === 'teacher') {
      if (req.user!.assignedSubjectIds.length === 0) {
        res.json({ lectures: [] });
        return;
      }
      query = query.in('subject_id', req.user!.assignedSubjectIds);
    } else if (req.user!.role === 'student') {
      if (req.user!.enrolledSubjectIds.length === 0) {
        res.json({ lectures: [] });
        return;
      }
      query = query.in('subject_id', req.user!.enrolledSubjectIds);
    }

    const { data, error } = await query;
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.json({ lectures: data ?? [] });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load lectures.' });
  }
});

contentRouter.get('/lectures/:id/transcript', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const { data: lec, error } = await admin
      .from('lectures')
      .select('id, subject_id, title, storage_bucket, storage_path, video_url')
      .eq('id', req.params.id)
      .single();

    if (error || !lec) {
      res.status(404).json({ error: 'Lecture not found.' });
      return;
    }
    if (!canAccessSubject(req.user!, lec.subject_id)) {
      res.status(403).json({ error: 'Access denied to this lecture.' });
      return;
    }

    const { data: segments } = await admin
      .from('lecture_transcripts')
      .select('*')
      .eq('lecture_id', lec.id)
      .order('segment_index');

    let signedVideoUrl: string | null = null;
    if (lec.storage_bucket && lec.storage_path) {
      signedVideoUrl = await createSignedStorageUrl(lec.storage_bucket, lec.storage_path, 1800);
    }

    const formatTs = (sec: number) => {
      const safe = Math.max(0, Math.floor(Number(sec) || 0));
      const m = Math.floor(safe / 60);
      const s = safe % 60;
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    res.json({
      lecture: lec,
      signedVideoUrl,
      videoUrl: lec.video_url,
      transcript: (segments ?? []).map((seg) => ({
        id: seg.id,
        segment_index: seg.segment_index,
        start_seconds: Number(seg.start_sec ?? 0),
        end_seconds: Number(seg.end_sec ?? 0),
        timestamp_label: formatTs(seg.start_sec ?? 0),
        text: seg.transcript_text ?? '',
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to load lecture details.' });
  }
});

contentRouter.post(
  '/lectures',
  requireAuth,
  requireRole('admin', 'teacher'),
  uploadLectureMediaFile.single('mediaFile'),
  async (req: AuthedRequest, res) => {
    try {
      const {
        academicYearId,
        semesterId,
        subjectId,
        professorId,
        professorName,
        title,
        topic,
        moduleName,
        lectureDate,
        description,
        videoUrl,
        transcriptText,
      } = req.body as Record<string, string | undefined>;

      if (!academicYearId || !semesterId || !subjectId || !title?.trim() || !topic?.trim()) {
        res.status(400).json({
          error: 'Academic year, semester, subject, lecture title, and topic are required.',
        });
        return;
      }

      if (!canManageSubject(req.user!, subjectId)) {
        res.status(403).json({ error: 'You are not assigned to upload lectures for this subject.' });
        return;
      }

      if (videoUrl && videoUrl.trim() && !isValidHttpUrl(videoUrl.trim())) {
        res.status(400).json({ error: 'Video link must be a valid http:// or https:// URL.' });
        return;
      }

      if (!req.file && !videoUrl?.trim()) {
        res.status(400).json({ error: 'Provide either a recorded lecture media file or an authorized video URL.' });
        return;
      }

      const admin = getSupabaseAdmin()!;
      let storageBucket: string | null = null;
      let storagePath: string | null = null;
      let checksum: string | null = null;
      let fileSize = 0;
      let sourceFilename = `${title.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60)}_transcript.txt`;
      let mimeType = 'text/plain';

      if (req.file) {
        const uploaded = await uploadToSupabaseStorage({
          bucket: 'recorded-lectures',
          folder: `subjects/${subjectId}`,
          originalName: req.file.originalname,
          buffer: req.file.buffer,
          mimeType: req.file.mimetype,
        });
        storageBucket = 'recorded-lectures';
        storagePath = uploaded.storagePath;
        checksum = uploaded.checksum;
        fileSize = req.file.size;
        sourceFilename = req.file.originalname;
        mimeType = req.file.mimetype;
      } else if (transcriptText?.trim()) {
        const buf = Buffer.from(transcriptText.trim(), 'utf-8');
        const uploaded = await uploadToSupabaseStorage({
          bucket: 'recorded-lectures',
          folder: `transcripts/${subjectId}`,
          originalName: sourceFilename,
          buffer: buf,
          mimeType: 'text/plain',
        });
        storageBucket = 'recorded-lectures';
        storagePath = uploaded.storagePath;
        checksum = uploaded.checksum;
        fileSize = buf.byteLength;
      }

      // Create central RAG document entry when media or transcript exists
      let documentId: string | null = null;
      if (storageBucket && storagePath) {
        const { data: docRow, error: docErr } = await admin
          .from('documents')
          .insert({
            title: title.trim(),
            document_type: 'lecture_transcript',
            academic_year_id: academicYearId,
            semester_id: semesterId,
            subject_id: subjectId,
            professor_id: professorId || req.user!.teacherId || null,
            topic: topic.trim(),
            source_filename: sourceFilename,
            mime_type: mimeType,
            file_size_bytes: fileSize,
            file_checksum: checksum,
            storage_bucket: storageBucket,
            storage_path: storagePath,
            processing_status: 'Uploaded',
            uploaded_by: req.user!.id,
          })
          .select('id')
          .single();

        if (docErr) throw new Error(docErr.message);
        documentId = docRow.id;
      }

      const resolvedProfessorName = professorName?.trim() || req.user!.fullName;
      const { data: lecture, error: lecErr } = await admin
        .from('lectures')
        .insert({
          academic_year_id: academicYearId,
          semester_id: semesterId,
          subject_id: subjectId,
          professor_id: professorId || req.user!.teacherId || null,
          professor_name: resolvedProfessorName,
          title: title.trim(),
          topic: topic.trim(),
          module_name: moduleName?.trim() || null,
          lecture_date: lectureDate || new Date().toISOString().slice(0, 10),
          description: description?.trim() || null,
          video_url: videoUrl?.trim() || null,
          storage_bucket: storageBucket,
          storage_path: storagePath,
          document_id: documentId,
          uploaded_by: req.user!.id,
        })
        .select('*')
        .single();

      if (lecErr || !lecture) {
        res.status(400).json({ error: lecErr?.message || 'Failed to save lecture.' });
        return;
      }

      // Launch non-blocking background transcription & pgvector embedding job
      if (documentId) {
        enqueueDocumentIngestion({
          documentId,
          buffer: req.file?.buffer,
          lectureId: lecture.id,
          manualTranscript: transcriptText?.trim() || null,
        });
      }

      await logAuditEvent({
        actor: req.user,
        action: 'UPLOAD_LECTURE',
        entityType: 'lecture',
        entityId: lecture.id,
        summary: `Uploaded recorded lecture "${lecture.title}" (${lecture.professor_name})`,
      });

      res.status(201).json({ lecture, documentId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Lecture upload failed.' });
    }
  }
);

contentRouter.delete('/lectures/:id', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const { data: lec, error } = await admin
      .from('lectures')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (error || !lec) {
      res.status(404).json({ error: 'Lecture not found.' });
      return;
    }
    if (!canManageSubject(req.user!, lec.subject_id)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    if (lec.document_id) {
      await purgeDocumentVectors(lec.document_id);
      await admin.from('documents').delete().eq('id', lec.document_id);
    }
    if (lec.storage_bucket && lec.storage_path) {
      await deleteFromSupabaseStorage(lec.storage_bucket, lec.storage_path);
    }
    await admin.from('lectures').delete().eq('id', lec.id);

    await logAuditEvent({
      actor: req.user,
      action: 'DELETE_LECTURE',
      entityType: 'lecture',
      entityId: lec.id,
      summary: `Deleted recorded lecture "${lec.title}" and purged vector embeddings`,
    });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete lecture.' });
  }
});

// ============================================================================
// LMS COURSE MATERIALS (Upload, Replace w/ Re-index, Delete w/ Vector Purge)
// ============================================================================
contentRouter.get('/lms/materials', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    let query = admin
      .from('course_materials')
      .select('*, subjects(id, code, name, credits), semesters(id, name, number), academic_years(id, name), documents(id, processing_status, chunk_count, error_message)')
      .order('module_number')
      .order('created_at', { ascending: false });

    if (req.user!.role === 'teacher') {
      if (req.user!.assignedSubjectIds.length === 0) {
        res.json({ materials: [] });
        return;
      }
      query = query.in('subject_id', req.user!.assignedSubjectIds);
    } else if (req.user!.role === 'student') {
      if (req.user!.enrolledSubjectIds.length === 0) {
        res.json({ materials: [] });
        return;
      }
      query = query.in('subject_id', req.user!.enrolledSubjectIds);
    }

    const { data, error } = await query;
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.json({ materials: data ?? [] });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load LMS materials.' });
  }
});

contentRouter.post(
  '/lms/materials',
  requireAuth,
  requireRole('admin', 'teacher'),
  uploadDocumentFile.single('file'),
  async (req: AuthedRequest, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please upload a PDF, TXT, or Markdown course material.' });
        return;
      }
      const {
        academicYearId,
        semesterId,
        subjectId,
        moduleNumber,
        moduleTitle,
        title,
        description,
        materialType,
        allowDuplicate,
      } = req.body as Record<string, string | undefined>;

      if (!subjectId || !title?.trim()) {
        res.status(400).json({ error: 'Subject and material title are required.' });
        return;
      }
      if (!canManageSubject(req.user!, subjectId)) {
        res.status(403).json({ error: 'You are not assigned to manage materials for this subject.' });
        return;
      }

      const admin = getSupabaseAdmin()!;
      const checksum = computeSha256(req.file.buffer);
      if (allowDuplicate !== 'true') {
        const { data: existingDup } = await admin
          .from('documents')
          .select('id, title, source_filename')
          .eq('subject_id', subjectId)
          .eq('file_checksum', checksum)
          .maybeSingle();

        if (existingDup) {
          res.status(409).json({
            error: `Duplicate file detected: "${existingDup.source_filename}" (${existingDup.title}) is already uploaded for this subject.`,
            code: 'DUPLICATE_FILE',
          });
          return;
        }
      }

      const uploaded = await uploadToSupabaseStorage({
        bucket: 'academic-materials',
        folder: `subjects/${subjectId}/module_${Number(moduleNumber) || 1}`,
        originalName: req.file.originalname,
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
      });

      const { data: docRow, error: docErr } = await admin
        .from('documents')
        .insert({
          title: title.trim(),
          document_type: 'lms_material',
          academic_year_id: academicYearId || null,
          semester_id: semesterId || null,
          subject_id: subjectId,
          professor_id: req.user!.teacherId || null,
          topic: moduleTitle?.trim() || title.trim(),
          source_filename: req.file.originalname,
          mime_type: req.file.mimetype,
          file_size_bytes: req.file.size,
          file_checksum: uploaded.checksum,
          storage_bucket: 'academic-materials',
          storage_path: uploaded.storagePath,
          processing_status: 'Uploaded',
          uploaded_by: req.user!.id,
        })
        .select('id')
        .single();

      if (docErr || !docRow) throw new Error(docErr?.message || 'Document registry insert failed.');

      const { data: material, error: matErr } = await admin
        .from('course_materials')
        .insert({
          academic_year_id: academicYearId || null,
          semester_id: semesterId || null,
          subject_id: subjectId,
          module_number: Number(moduleNumber) || 1,
          module_title: moduleTitle?.trim() || `Module ${Number(moduleNumber) || 1}`,
          title: title.trim(),
          description: description?.trim() || null,
          material_type: materialType || 'Lecture PDF',
          document_id: docRow.id,
          storage_bucket: 'academic-materials',
          storage_path: uploaded.storagePath,
          file_name: req.file.originalname,
          file_size_bytes: req.file.size,
          uploaded_by: req.user!.id,
        })
        .select('*')
        .single();

      if (matErr || !material) throw new Error(matErr?.message || 'Course material save failed.');

      // Non-blocking RAG PDF extraction + chunking + pgvector embedding
      enqueueDocumentIngestion({ documentId: docRow.id, buffer: req.file.buffer });

      await logAuditEvent({
        actor: req.user,
        action: 'UPLOAD_LMS_MATERIAL',
        entityType: 'course_material',
        entityId: material.id,
        summary: `Uploaded LMS material "${material.title}" (${req.file.originalname})`,
      });

      res.status(201).json({ material, documentId: docRow.id });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Material upload failed.' });
    }
  }
);

contentRouter.put(
  '/lms/materials/:id/replace',
  requireAuth,
  requireRole('admin', 'teacher'),
  uploadDocumentFile.single('file'),
  async (req: AuthedRequest, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Attach the replacement PDF/document file.' });
        return;
      }
      const admin = getSupabaseAdmin()!;
      const { data: existing, error: findErr } = await admin
        .from('course_materials')
        .select('*')
        .eq('id', req.params.id)
        .single();

      if (findErr || !existing) {
        res.status(404).json({ error: 'Material not found.' });
        return;
      }
      if (!canManageSubject(req.user!, existing.subject_id)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      const uploaded = await uploadToSupabaseStorage({
        bucket: 'academic-materials',
        folder: `subjects/${existing.subject_id}/module_${existing.module_number}`,
        originalName: req.file.originalname,
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
      });

      // Remove old file from storage
      await deleteFromSupabaseStorage(existing.storage_bucket, existing.storage_path);

      if (existing.document_id) {
        // Purge outdated vectors immediately before re-indexing new file
        await purgeDocumentVectors(existing.document_id);
        await admin
          .from('documents')
          .update({
            source_filename: req.file.originalname,
            mime_type: req.file.mimetype,
            file_size_bytes: req.file.size,
            file_checksum: uploaded.checksum,
            storage_path: uploaded.storagePath,
            processing_status: 'Uploaded',
            error_message: null,
            chunk_count: 0,
            updated_at: new Date().toISOString(),
          })
          .eq('id', existing.document_id);

        enqueueDocumentIngestion({ documentId: existing.document_id, buffer: req.file.buffer });
      }

      const { data: updated, error: updErr } = await admin
        .from('course_materials')
        .update({
          storage_path: uploaded.storagePath,
          file_name: req.file.originalname,
          file_size_bytes: req.file.size,
          version: (existing.version ?? 1) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
        .select('*')
        .single();

      if (updErr) throw new Error(updErr.message);

      await logAuditEvent({
        actor: req.user,
        action: 'REPLACE_LMS_MATERIAL',
        entityType: 'course_material',
        entityId: existing.id,
        summary: `Replaced "${existing.title}" with ${req.file.originalname} (v${(existing.version ?? 1) + 1}) and triggered RAG re-indexing`,
      });

      res.json({ material: updated });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Material replacement failed.' });
    }
  }
);

contentRouter.delete('/lms/materials/:id', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const { data: mat, error } = await admin
      .from('course_materials')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (error || !mat) {
      res.status(404).json({ error: 'Material not found.' });
      return;
    }
    if (!canManageSubject(req.user!, mat.subject_id)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    if (mat.document_id) {
      await purgeDocumentVectors(mat.document_id);
      await admin.from('documents').delete().eq('id', mat.document_id);
    }
    await deleteFromSupabaseStorage(mat.storage_bucket, mat.storage_path);
    await admin.from('course_materials').delete().eq('id', mat.id);

    await logAuditEvent({
      actor: req.user,
      action: 'DELETE_LMS_MATERIAL',
      entityType: 'course_material',
      entityId: mat.id,
      summary: `Deleted LMS material "${mat.title}" and purged pgvector embeddings`,
    });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Delete failed.' });
  }
});

contentRouter.get('/lms/materials/:id/signed-url', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const { data: mat, error } = await admin
      .from('course_materials')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (error || !mat) {
      res.status(404).json({ error: 'Material not found.' });
      return;
    }
    if (!canAccessSubject(req.user!, mat.subject_id)) {
      res.status(403).json({ error: 'Access denied to this course material.' });
      return;
    }
    const signedUrl = await createSignedStorageUrl(mat.storage_bucket, mat.storage_path);
    res.json({ signedUrl, fileName: mat.file_name });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to sign download URL.' });
  }
});

// ============================================================================
// ASSIGNMENTS, SUBMISSIONS & ANNOUNCEMENTS
// ============================================================================
contentRouter.get('/lms/assignments', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    let query = admin
      .from('assignments')
      .select('*, subjects(id, code, name), semesters(name, number)')
      .order('due_date', { ascending: true });

    if (req.user!.role === 'teacher') {
      if (req.user!.assignedSubjectIds.length === 0) {
        res.json({ assignments: [], submissions: [] });
        return;
      }
      query = query.in('subject_id', req.user!.assignedSubjectIds);
    } else if (req.user!.role === 'student') {
      if (req.user!.enrolledSubjectIds.length === 0) {
        res.json({ assignments: [], submissions: [] });
        return;
      }
      query = query.in('subject_id', req.user!.enrolledSubjectIds);
    }

    const { data: assignments, error } = await query;
    if (error) throw new Error(error.message);

    let subQuery = admin
      .from('submissions')
      .select('*, students(registration_number, full_name)')
      .order('submitted_at', { ascending: false });

    if (req.user!.role === 'student' && req.user!.studentId) {
      subQuery = subQuery.eq('student_id', req.user!.studentId);
    } else if (req.user!.role === 'teacher') {
      const asgIds = (assignments ?? []).map((a) => a.id);
      if (asgIds.length > 0) {
        subQuery = subQuery.in('assignment_id', asgIds);
      } else {
        res.json({ assignments: [], submissions: [] });
        return;
      }
    }

    const { data: submissions } = await subQuery;
    res.json({ assignments: assignments ?? [], submissions: submissions ?? [] });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load assignments.' });
  }
});

contentRouter.post(
  '/lms/assignments',
  requireAuth,
  requireRole('admin', 'teacher'),
  uploadDocumentFile.single('instructionFile'),
  async (req: AuthedRequest, res) => {
    try {
      const { subjectId, semesterId, academicYearId, title, description, dueDate, maxMarks } =
        req.body as Record<string, string | undefined>;
      if (!subjectId || !title?.trim() || !dueDate) {
        res.status(400).json({ error: 'Subject, title, and due date are required.' });
        return;
      }
      if (!canManageSubject(req.user!, subjectId)) {
        res.status(403).json({ error: 'You are not assigned to this subject.' });
        return;
      }

      let instructionPath: string | null = null;
      let instructionName: string | null = null;
      if (req.file) {
        const up = await uploadToSupabaseStorage({
          bucket: 'academic-materials',
          folder: `assignments/${subjectId}`,
          originalName: req.file.originalname,
          buffer: req.file.buffer,
          mimeType: req.file.mimetype,
        });
        instructionPath = up.storagePath;
        instructionName = req.file.originalname;
      }

      const admin = getSupabaseAdmin()!;
      const { data, error } = await admin
        .from('assignments')
        .insert({
          academic_year_id: academicYearId || null,
          semester_id: semesterId || null,
          subject_id: subjectId,
          title: title.trim(),
          description: description?.trim() || 'Follow attached instructions.',
          due_date: new Date(dueDate).toISOString(),
          max_marks: Number(maxMarks) || 10,
          instruction_storage_path: instructionPath,
          instruction_file_name: instructionName,
          created_by: req.user!.id,
        })
        .select('*')
        .single();

      if (error) throw new Error(error.message);
      res.status(201).json({ assignment: data });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to create assignment.' });
    }
  }
);

contentRouter.post(
  '/lms/assignments/:id/submit',
  requireAuth,
  requireRole('student'),
  uploadSubmissionFile.single('file'),
  async (req: AuthedRequest, res) => {
    try {
      if (!req.user!.studentId) {
        res.status(403).json({ error: 'Student profile not linked.' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Please attach your submission file.' });
        return;
      }
      const admin = getSupabaseAdmin()!;
      const { data: asg } = await admin
        .from('assignments')
        .select('id, subject_id')
        .eq('id', req.params.id)
        .single();

      if (!asg || !canAccessSubject(req.user!, asg.subject_id)) {
        res.status(403).json({ error: 'You are not enrolled in this course.' });
        return;
      }

      const up = await uploadToSupabaseStorage({
        bucket: 'student-submissions',
        folder: `assignments/${asg.id}/${req.user!.studentId}`,
        originalName: req.file.originalname,
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
      });

      const { data, error } = await admin
        .from('submissions')
        .upsert(
          {
            assignment_id: asg.id,
            student_id: req.user!.studentId,
            file_name: req.file.originalname,
            storage_bucket: 'student-submissions',
            storage_path: up.storagePath,
            submitted_at: new Date().toISOString(),
            status: 'Submitted',
          },
          { onConflict: 'assignment_id,student_id' }
        )
        .select('*')
        .single();

      if (error) throw new Error(error.message);
      res.status(201).json({ submission: data });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Submission upload failed.' });
    }
  }
);

contentRouter.patch(
  '/lms/submissions/:id/grade',
  requireAuth,
  requireRole('admin', 'teacher'),
  async (req: AuthedRequest, res) => {
    try {
      const marksAwarded = Number(req.body.marksAwarded);
      const feedback = String(req.body.feedback ?? '').trim();
      if (!Number.isFinite(marksAwarded) || marksAwarded < 0) {
        res.status(400).json({ error: 'Enter valid numeric marks.' });
        return;
      }
      const admin = getSupabaseAdmin()!;
      const { data: sub } = await admin
        .from('submissions')
        .select('id, assignment_id, assignments(subject_id)')
        .eq('id', req.params.id)
        .single();

      const subjId = (sub?.assignments as unknown as { subject_id?: string } | null)?.subject_id;
      if (!sub || !subjId || !canManageSubject(req.user!, subjId)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      const { data, error } = await admin
        .from('submissions')
        .update({
          marks_awarded: marksAwarded,
          feedback: feedback || null,
          status: 'Graded',
          graded_by: req.user!.id,
          graded_at: new Date().toISOString(),
        })
        .eq('id', sub.id)
        .select('*')
        .single();

      if (error) throw new Error(error.message);
      res.json({ submission: data });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to grade submission.' });
    }
  }
);

contentRouter.get('/lms/assignments/:id/instruction-url', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const { data: asg, error } = await admin
      .from('assignments')
      .select('id, subject_id, instruction_storage_path, instruction_file_name')
      .eq('id', req.params.id)
      .single();

    if (error || !asg || !asg.instruction_storage_path) {
      res.status(404).json({ error: 'Instruction file not found.' });
      return;
    }
    if (!canAccessSubject(req.user!, asg.subject_id)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const signedUrl = await createSignedStorageUrl('academic-materials', asg.instruction_storage_path);
    res.json({ signedUrl, fileName: asg.instruction_file_name });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to sign instruction URL.' });
  }
});

contentRouter.get('/lms/submissions/:id/signed-url', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const { data: sub, error } = await admin
      .from('submissions')
      .select('id, student_id, file_name, storage_bucket, storage_path, assignments(subject_id)')
      .eq('id', req.params.id)
      .single();

    if (error || !sub) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }
    const subjId = (sub.assignments as unknown as { subject_id?: string } | null)?.subject_id;
    const isOwnerStudent = req.user!.role === 'student' && req.user!.studentId === sub.student_id;
    const isAuthorizedStaff =
      req.user!.role === 'admin' ||
      (req.user!.role === 'teacher' && Boolean(subjId) && canManageSubject(req.user!, subjId!));

    if (!isOwnerStudent && !isAuthorizedStaff) {
      res.status(403).json({ error: 'Access denied to this submission file.' });
      return;
    }
    const signedUrl = await createSignedStorageUrl(sub.storage_bucket, sub.storage_path);
    res.json({ signedUrl, fileName: sub.file_name });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to sign submission URL.' });
  }
});

contentRouter.get('/lms/announcements', requireAuth, async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('announcements')
    .select('*, subjects(code, name), profiles(full_name)')
    .order('created_at', { ascending: false })
    .limit(40);
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  const filtered = (data ?? []).filter((a) => {
    if (req.user!.role === 'admin' || !a.subject_id) return true;
    return canAccessSubject(req.user!, a.subject_id);
  });
  res.json({ announcements: filtered });
});

contentRouter.post('/lms/announcements', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
  const { subjectId, semesterId, academicYearId, title, body, priority } = req.body as Record<
    string,
    string | undefined
  >;
  if (!title?.trim() || !body?.trim()) {
    res.status(400).json({ error: 'Announcement title and message are required.' });
    return;
  }
  if (req.user!.role === 'teacher' && (!subjectId || !canManageSubject(req.user!, subjectId))) {
    res.status(403).json({ error: 'Teachers can only publish announcements for their assigned subjects.' });
    return;
  }
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('announcements')
    .insert({
      academic_year_id: academicYearId || null,
      semester_id: semesterId || null,
      subject_id: subjectId || null,
      title: title.trim(),
      body: body.trim(),
      priority: priority === 'Important' || priority === 'Urgent' ? priority : 'Normal',
      created_by: req.user!.id,
    })
    .select('*')
    .single();
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }
  res.status(201).json({ announcement: data });
});

// ============================================================================
// PYQ REPOSITORY (Upload -> Supabase Storage + Auto RAG pgvector Indexing)
// ============================================================================
contentRouter.get('/pyqs', requireAuth, async (_req, res) => {
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('pyq_papers')
    .select('*, subjects(id, code, name, department, semester_number), semesters(id, name, number), academic_years(id, name), documents(id, processing_status, chunk_count, error_message)')
    .order('exam_year', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ pyqs: data ?? [] });
});

contentRouter.post(
  '/pyqs',
  requireAuth,
  requireRole('admin', 'teacher'),
  uploadDocumentFile.single('file'),
  async (req: AuthedRequest, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please upload a PDF question paper.' });
        return;
      }
      const { academicYearId, semesterId, subjectId, examYear, examType, title } = req.body as Record<
        string,
        string | undefined
      >;
      if (!subjectId || !examYear || !examType || !title?.trim()) {
        res.status(400).json({ error: 'Subject, exam year, exam type, and title are required.' });
        return;
      }
      if (!canManageSubject(req.user!, subjectId)) {
        res.status(403).json({ error: 'You are not authorized to upload PYQs for this subject.' });
        return;
      }

      const admin = getSupabaseAdmin()!;
      const uploaded = await uploadToSupabaseStorage({
        bucket: 'pyq-papers',
        folder: `subjects/${subjectId}/${examYear}`,
        originalName: req.file.originalname,
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
      });

      const { data: docRow, error: docErr } = await admin
        .from('documents')
        .insert({
          title: title.trim(),
          document_type: 'pyq_paper',
          academic_year_id: academicYearId || null,
          semester_id: semesterId || null,
          subject_id: subjectId,
          topic: `${examYear} ${examType}`,
          source_filename: req.file.originalname,
          mime_type: req.file.mimetype,
          file_size_bytes: req.file.size,
          file_checksum: uploaded.checksum,
          storage_bucket: 'pyq-papers',
          storage_path: uploaded.storagePath,
          processing_status: 'Uploaded',
          uploaded_by: req.user!.id,
        })
        .select('id')
        .single();

      if (docErr || !docRow) throw new Error(docErr?.message || 'Document insert failed.');

      const { data: pyq, error: pyqErr } = await admin
        .from('pyq_papers')
        .insert({
          academic_year_id: academicYearId || null,
          semester_id: semesterId || null,
          subject_id: subjectId,
          exam_year: Number(examYear),
          exam_type: examType,
          title: title.trim(),
          document_id: docRow.id,
          storage_bucket: 'pyq-papers',
          storage_path: uploaded.storagePath,
          file_name: req.file.originalname,
          uploaded_by: req.user!.id,
        })
        .select('*')
        .single();

      if (pyqErr || !pyq) throw new Error(pyqErr?.message || 'PYQ save failed.');

      enqueueDocumentIngestion({ documentId: docRow.id, buffer: req.file.buffer });

      await logAuditEvent({
        actor: req.user,
        action: 'UPLOAD_PYQ',
        entityType: 'pyq_paper',
        entityId: pyq.id,
        summary: `Uploaded PYQ paper "${pyq.title}" (${pyq.exam_year} ${pyq.exam_type})`,
      });

      res.status(201).json({ pyq, documentId: docRow.id });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'PYQ upload failed.' });
    }
  }
);

contentRouter.get('/pyqs/:id/download', requireAuth, async (req, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const { data: pyq, error } = await admin
      .from('pyq_papers')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (error || !pyq) {
      res.status(404).json({ error: 'PYQ paper not found.' });
      return;
    }

    await admin
      .from('pyq_papers')
      .update({ downloads: (pyq.downloads ?? 0) + 1 })
      .eq('id', pyq.id);

    const signedUrl = await createSignedStorageUrl(pyq.storage_bucket, pyq.storage_path);
    res.json({ signedUrl, fileName: pyq.file_name });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Download link failed.' });
  }
});

contentRouter.delete('/pyqs/:id', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const { data: pyq, error } = await admin
      .from('pyq_papers')
      .select('*')
      .eq('id', req.params.id)
      .single();
    if (error || !pyq) {
      res.status(404).json({ error: 'PYQ not found.' });
      return;
    }
    if (!canManageSubject(req.user!, pyq.subject_id)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    if (pyq.document_id) {
      await purgeDocumentVectors(pyq.document_id);
      await admin.from('documents').delete().eq('id', pyq.document_id);
    }
    await deleteFromSupabaseStorage(pyq.storage_bucket, pyq.storage_path);
    await admin.from('pyq_papers').delete().eq('id', pyq.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete PYQ.' });
  }
});

// ============================================================================
// RAG DOCUMENT PROCESSING PIPELINE MONITOR & RETRY
// ============================================================================
contentRouter.get('/documents', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  let query = admin
    .from('documents')
    .select('*, subjects(code, name), semesters(name, number), academic_years(name)')
    .order('updated_at', { ascending: false })
    .limit(100);

  if (req.user!.role === 'teacher') {
    if (req.user!.assignedSubjectIds.length === 0) {
      res.json({ documents: [] });
      return;
    }
    query = query.in('subject_id', req.user!.assignedSubjectIds);
  }

  const { data, error } = await query;
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ documents: data ?? [] });
});

contentRouter.post('/documents/:id/retry', requireAuth, requireRole('admin', 'teacher'), async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin()!;
    const { data: doc } = await admin
      .from('documents')
      .select('id, subject_id, title')
      .eq('id', req.params.id)
      .single();

    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    if (doc.subject_id && !canManageSubject(req.user!, doc.subject_id)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    await retryDocumentIngestion(doc.id);
    await logAuditEvent({
      actor: req.user,
      action: 'RETRY_RAG_INDEXING',
      entityType: 'document',
      entityId: doc.id,
      summary: `Retried RAG ingestion pipeline for "${doc.title}"`,
    });
    res.json({ ok: true, status: 'Uploaded' });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Retry failed.' });
  }
});
