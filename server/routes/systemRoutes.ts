import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getEnvStatus } from '../config/env.ts';
import { GROQ_CHAT_MODEL, GROQ_TRANSCRIBE_MODEL } from '../config/groq.ts';
import {
  EMBEDDING_DIMENSION,
  LOCAL_EMBEDDING_DIMENSION,
  LOCAL_EMBEDDING_MODEL,
} from '../config/localEmbeddings.ts';
import { checkDatabaseReadiness, getSupabaseAdmin } from '../config/supabase.ts';
import { requireAuth, requireRole } from '../middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');

const REQUIRED_STORAGE_BUCKETS = [
  'academic-materials',
  'recorded-lectures',
  'pyq-papers',
  'admission-docs',
  'student-submissions',
];

const ACTIVE_RAG_STATUSES = [
  'Uploaded',
  'Processing',
  'Transcription in progress',
  'Extracting text',
  'Generating embeddings',
];

export const systemRouter = express.Router();

systemRouter.get('/status', async (_req, res) => {
  const env = getEnvStatus();
  const db = env.isSupabaseConfigured
    ? await checkDatabaseReadiness()
    : {
        connected: false,
        schemaReady: false,
        hasAdminAccount: false,
        storageReady: false,
        error: 'Supabase environment variables are not configured.',
      };

  res.json({
    ok: env.isSupabaseConfigured && env.groqConfigured && db.connected && db.schemaReady,
    env,
    db,
  });
});

systemRouter.get('/migrations', requireAuth, requireRole('admin'), (_req, res) => {
  try {
    const files = [
      '001_initial_schema.sql',
      '002_rls_policies.sql',
      '003_hybrid_semantic_search.sql',
      '004_lms_material_lifecycle.sql',
      '005_restrict_academic_history_deletes.sql',
      '006_assignment_announcement_lifecycle.sql',
    ];
    const payload = files.map((fileName) => {
      const fullPath = path.resolve(migrationsDir, fileName);
      if (!fullPath.startsWith(migrationsDir + path.sep)) {
        throw new Error('Invalid migration file path.');
      }
      const sql = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf-8') : '';
      return { fileName, sql };
    });
    res.json({ migrations: payload });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to load migration SQL files.',
    });
  }
});

// ============================================================================
// ADMIN-ONLY SYSTEM DIAGNOSTICS (Database, Auth, Storage, pgvector, RAG, AI providers)
// ============================================================================
systemRouter.get(
  '/admin-diagnostics',
  requireAuth,
  requireRole('admin'),
  async (_req, res) => {
    try {
      const env = getEnvStatus();
      const db = env.isSupabaseConfigured
        ? await checkDatabaseReadiness()
        : {
            connected: false,
            schemaReady: false,
            hasAdminAccount: false,
            storageReady: false,
            error: 'Supabase environment variables are not configured.',
          };

      const admin = getSupabaseAdmin();
      if (!admin || !db.connected || !db.schemaReady) {
        res.json({
          checkedAt: new Date().toISOString(),
          database: {
            connected: db.connected,
            schemaReady: db.schemaReady,
            error: db.error ?? null,
            counts: { profiles: 0, students: 0, teachers: 0, subjects: 0 },
          },
          authentication: {
            configured: env.supabaseUrlConfigured && env.supabaseAnonKeyConfigured,
            serviceRoleConfigured: env.supabaseServiceRoleConfigured,
            hasAdminAccount: db.hasAdminAccount,
            activeAdmins: 0,
            activeTeachers: 0,
            activeStudents: 0,
          },
          storage: {
            ready: false,
            buckets: REQUIRED_STORAGE_BUCKETS.map((id) => ({ id, exists: false })),
            error: db.error ?? 'Database or storage unavailable.',
          },
          vectorDatabase: {
            ready: false,
            hybridSearchReady: false,
            totalChunks: 0,
            embeddingModel: LOCAL_EMBEDDING_MODEL,
            dimensions: EMBEDDING_DIMENSION,
            error: db.error ?? 'Vector store unavailable.',
          },
          ragProcessing: {
            totalDocuments: 0,
            indexedCount: 0,
            processingCount: 0,
            failedCount: 0,
            documents: [],
          },
          groqApi: {
            configured: env.groqConfigured,
            chatModel: GROQ_CHAT_MODEL,
            transcriptionModel: GROQ_TRANSCRIBE_MODEL,
          },
          localEmbeddings: {
            model: LOCAL_EMBEDDING_MODEL,
            dimensions: LOCAL_EMBEDDING_DIMENSION,
            storedDimensions: EMBEDDING_DIMENSION,
          },
          documentErrors: [],
          failedJobs: [],
        });
        return;
      }

      const [
        profilesCount,
        adminProfilesCount,
        teacherProfilesCount,
        studentProfilesCount,
        studentsCount,
        teachersCount,
        subjectsCount,
        bucketsRes,
        chunksRes,
        hybridProbeRes,
        allDocsRes,
        errorDocsRes,
        failedDocsRes,
      ] = await Promise.all([
        admin.from('profiles').select('id', { count: 'exact', head: true }),
        admin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin').eq('is_active', true),
        admin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'teacher').eq('is_active', true),
        admin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student').eq('is_active', true),
        admin.from('students').select('id', { count: 'exact', head: true }).eq('is_active', true),
        admin.from('teachers').select('id', { count: 'exact', head: true }).eq('is_active', true),
        admin.from('subjects').select('id', { count: 'exact', head: true }),
        admin.storage.listBuckets(),
        admin.from('document_chunks').select('id', { count: 'exact', head: true }),
        admin.from('document_chunks').select('content_tsv').limit(1),
        admin
          .from('documents')
          .select('id, title, document_type, source_filename, file_size_bytes, processing_status, chunk_count, error_message, created_at, updated_at, subjects(code, name)')
          .order('updated_at', { ascending: false })
          .limit(100),
        admin
          .from('documents')
          .select('id, title, document_type, source_filename, processing_status, error_message, updated_at, subjects(code, name)')
          .not('error_message', 'is', null)
          .order('updated_at', { ascending: false })
          .limit(50),
        admin
          .from('documents')
          .select('id, title, document_type, source_filename, processing_status, chunk_count, error_message, updated_at, subjects(code, name)')
          .eq('processing_status', 'Failed')
          .order('updated_at', { ascending: false })
          .limit(50),
      ]);

      const existingBucketIds = new Set((bucketsRes.data ?? []).map((b) => b.id));
      const buckets = REQUIRED_STORAGE_BUCKETS.map((id) => ({
        id,
        exists: existingBucketIds.has(id),
      }));

      const docs = allDocsRes.data ?? [];
      const indexedCount = docs.filter((d) => d.processing_status === 'Indexed successfully').length;
      const processingCount = docs.filter((d) => ACTIVE_RAG_STATUSES.includes(d.processing_status)).length;
      const failedCount = docs.filter((d) => d.processing_status === 'Failed').length;

      res.json({
        checkedAt: new Date().toISOString(),
        database: {
          connected: db.connected,
          schemaReady: db.schemaReady,
          error: db.error ?? null,
          counts: {
            profiles: profilesCount.count ?? 0,
            students: studentsCount.count ?? 0,
            teachers: teachersCount.count ?? 0,
            subjects: subjectsCount.count ?? 0,
          },
        },
        authentication: {
          configured: env.supabaseUrlConfigured && env.supabaseAnonKeyConfigured,
          serviceRoleConfigured: env.supabaseServiceRoleConfigured,
          hasAdminAccount: db.hasAdminAccount,
          activeAdmins: adminProfilesCount.count ?? 0,
          activeTeachers: teacherProfilesCount.count ?? 0,
          activeStudents: studentProfilesCount.count ?? 0,
        },
        storage: {
          ready: !bucketsRes.error && buckets.every((b) => b.exists),
          buckets,
          error: bucketsRes.error?.message ?? null,
        },
        vectorDatabase: {
          ready: !chunksRes.error,
          hybridSearchReady: !chunksRes.error && !hybridProbeRes.error,
          totalChunks: chunksRes.count ?? 0,
          embeddingModel: LOCAL_EMBEDDING_MODEL,
          dimensions: EMBEDDING_DIMENSION,
          error: chunksRes.error?.message ?? null,
        },
        ragProcessing: {
          totalDocuments: docs.length,
          indexedCount,
          processingCount,
          failedCount,
          documents: docs,
        },
        groqApi: {
          configured: env.groqConfigured,
          chatModel: GROQ_CHAT_MODEL,
          transcriptionModel: GROQ_TRANSCRIBE_MODEL,
        },
        localEmbeddings: {
          model: LOCAL_EMBEDDING_MODEL,
          dimensions: LOCAL_EMBEDDING_DIMENSION,
          storedDimensions: EMBEDDING_DIMENSION,
        },
        documentErrors: (errorDocsRes.data ?? []).filter((d) => Boolean(d.error_message?.trim())),
        failedJobs: failedDocsRes.data ?? [],
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to fetch system diagnostics.',
      });
    }
  }
);
