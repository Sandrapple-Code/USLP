import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { getSupabaseAdmin } from '../config/supabase.ts';
import { type AuthedRequest, requireAuth } from '../middleware/auth.ts';
import { uploadDocumentFile } from '../middleware/upload.ts';
import { enqueueDocumentIngestion } from '../services/ragIngestionService.ts';
import {
  createSignedStorageUrl,
  deleteFromSupabaseStorage,
  uploadToSupabaseStorage,
} from '../services/storageService.ts';

export const studyRouter = express.Router();

const uploadRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  keyGenerator: (req) => (req as AuthedRequest).user?.id ?? 'unauthenticated',
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Upload limit reached. Try again later.' },
});

const uploadMetadataSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  topic: z.string().trim().max(160).optional(),
});

studyRouter.get('/documents', requireAuth, async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('documents')
    .select(
      'id, title, source_filename, mime_type, file_size_bytes, processing_status, error_message, chunk_count, created_at'
    )
    .eq('uploaded_by', req.user!.id)
    .eq('document_type', 'student_upload')
    .is('archived_at', null)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    res.status(500).json({ error: `Could not load your study materials: ${error.message}` });
    return;
  }
  res.json({ documents: data ?? [] });
});

studyRouter.post(
  '/documents',
  requireAuth,
  uploadRateLimit,
  uploadDocumentFile.single('file'),
  async (req: AuthedRequest, res) => {
    const parsed = uploadMetadataSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid document details.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Choose a PDF, Word document, Markdown, or text file to upload.' });
      return;
    }

    const admin = getSupabaseAdmin()!;
    const title =
      parsed.data.title ||
      req.file.originalname.replace(/\.[^.]+$/, '').trim().slice(0, 120) ||
      'Study material';

    try {
      const uploaded = await uploadToSupabaseStorage({
        bucket: 'academic-materials',
        folder: `student-uploads/${req.user!.id}`,
        originalName: req.file.originalname,
        buffer: req.file.buffer,
        mimeType: req.file.mimetype,
      });

      const { data: document, error: insertError } = await admin
        .from('documents')
        .insert({
          title,
          document_type: 'student_upload',
          topic: parsed.data.topic || null,
          source_filename: req.file.originalname,
          mime_type: req.file.mimetype || 'application/octet-stream',
          file_size_bytes: req.file.size,
          file_checksum: uploaded.checksum,
          storage_bucket: 'academic-materials',
          storage_path: uploaded.storagePath,
          processing_status: 'Uploaded',
          access_permissions: { owner_id: req.user!.id },
          uploaded_by: req.user!.id,
        })
        .select(
          'id, title, source_filename, mime_type, file_size_bytes, processing_status, error_message, chunk_count, created_at'
        )
        .single();

      if (insertError || !document) {
        try {
          await deleteFromSupabaseStorage('academic-materials', uploaded.storagePath);
        } catch (cleanupError) {
          const detail = cleanupError instanceof Error ? cleanupError.message : 'Unknown cleanup error';
          res.status(500).json({
            error: `Could not save your document (${insertError?.message || 'no document returned'}); uploaded file cleanup failed: ${detail}`,
          });
          return;
        }
        res.status(500).json({
          error: `Could not save your document: ${insertError?.message || 'No document returned.'}`,
        });
        return;
      }

      enqueueDocumentIngestion({ documentId: document.id, buffer: req.file.buffer });
      res.status(202).json({ document });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Study document upload failed.',
      });
    }
  }
);

studyRouter.get('/documents/:id/download', requireAuth, async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  const { data: document, error } = await admin
    .from('documents')
    .select('storage_bucket, storage_path, source_filename')
    .eq('id', req.params.id)
    .eq('uploaded_by', req.user!.id)
    .eq('document_type', 'student_upload')
    .is('archived_at', null)
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  if (!document) {
    res.status(404).json({ error: 'Study document not found.' });
    return;
  }

  try {
    const signedUrl = await createSignedStorageUrl(document.storage_bucket, document.storage_path, 600);
    res.json({ signedUrl, fileName: document.source_filename });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Could not create a document download link.',
    });
  }
});

studyRouter.delete('/documents/:id', requireAuth, async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  const { data: document, error: lookupError } = await admin
    .from('documents')
    .select('id, storage_bucket, storage_path')
    .eq('id', req.params.id)
    .eq('uploaded_by', req.user!.id)
    .eq('document_type', 'student_upload')
    .is('archived_at', null)
    .maybeSingle();

  if (lookupError) {
    res.status(500).json({ error: lookupError.message });
    return;
  }
  if (!document) {
    res.status(404).json({ error: 'Study document not found.' });
    return;
  }

  const { error: deleteError } = await admin
    .from('documents')
    .delete()
    .eq('id', document.id)
    .eq('uploaded_by', req.user!.id)
    .eq('document_type', 'student_upload');

  if (deleteError) {
    res.status(500).json({ error: `Could not remove the document from your library: ${deleteError.message}` });
    return;
  }

  try {
    await deleteFromSupabaseStorage(document.storage_bucket, document.storage_path);
  } catch (err) {
    res.status(500).json({
      error: `The document was removed from your library, but its storage file could not be deleted: ${err instanceof Error ? err.message : 'Unknown cleanup error'}`,
    });
    return;
  }

  res.json({ ok: true });
});
