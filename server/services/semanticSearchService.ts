import { embedSingleQuery } from '../config/gemini.ts';
import { getSupabaseAdmin } from '../config/supabase.ts';
import { isSelfRegisteredStudent, type AuthenticatedUser } from '../middleware/auth.ts';
import { formatSec } from './ragIngestionService.ts';

export type SearchMode = 'hybrid_rrf' | 'pgvector_cosine';

export interface SemanticChunkHit {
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
  metadata: Record<string, unknown> | null;
}

interface RpcChunkRow {
  id: string;
  document_id: string;
  content: string;
  document_type: string;
  subject_id: string | null;
  lecture_id: string | null;
  topic: string | null;
  source_filename: string;
  timestamp_start_sec: number | null;
  timestamp_end_sec: number | null;
  metadata: Record<string, unknown> | null;
  similarity: number;
  lexical_score?: number;
  combined_score?: number;
  match_source?: string;
}

interface SubjectScope {
  allowedSubjectIds: string[] | null;
  includeCrossSubjectPyqs: boolean;
  restrictToPyqOnly: boolean;
}

const SELF_REGISTERED_STUDENT_DOCUMENT_TYPES = [
  'student_upload',
];

export function resolveSearchableDocumentTypes(
  user: AuthenticatedUser,
  requestedTypes?: string[] | null
): string[] | null {
  if (user.role !== 'student') {
    return requestedTypes && requestedTypes.length > 0 ? requestedTypes : null;
  }

  if (!requestedTypes || requestedTypes.length === 0) {
    return SELF_REGISTERED_STUDENT_DOCUMENT_TYPES;
  }

  return SELF_REGISTERED_STUDENT_DOCUMENT_TYPES.filter((type) => requestedTypes.includes(type));
}

export function resolvePersonalDocumentSearchScope(user: AuthenticatedUser): {
  ownerId: string;
  documentType: 'student_upload';
} {
  if (user.role !== 'student') {
    throw new Error('Only student accounts can search a personal study library.');
  }
  return { ownerId: user.id, documentType: 'student_upload' };
}

export function resolveAuthorizedSubjectScope(
  user: AuthenticatedUser,
  requestedSubjectId?: string | null
): SubjectScope {
  if (user.role === 'student') {
    if (isSelfRegisteredStudent(user)) {
      return {
        allowedSubjectIds: requestedSubjectId ? [requestedSubjectId] : null,
        includeCrossSubjectPyqs: true,
        restrictToPyqOnly: false,
      };
    }

    if (requestedSubjectId) {
      const enrolled = user.enrolledSubjectIds.includes(requestedSubjectId);
      return {
        allowedSubjectIds: [requestedSubjectId],
        includeCrossSubjectPyqs: false,
        restrictToPyqOnly: !enrolled,
      };
    }
    return {
      allowedSubjectIds: user.enrolledSubjectIds,
      includeCrossSubjectPyqs: true,
      restrictToPyqOnly: false,
    };
  }

  if (user.role === 'teacher') {
    if (requestedSubjectId) {
      const assigned = user.assignedSubjectIds.includes(requestedSubjectId);
      return {
        allowedSubjectIds: [requestedSubjectId],
        includeCrossSubjectPyqs: false,
        restrictToPyqOnly: !assigned,
      };
    }
    return {
      allowedSubjectIds: user.assignedSubjectIds,
      includeCrossSubjectPyqs: true,
      restrictToPyqOnly: false,
    };
  }

  return {
    allowedSubjectIds: requestedSubjectId ? [requestedSubjectId] : null,
    includeCrossSubjectPyqs: !requestedSubjectId,
    restrictToPyqOnly: false,
  };
}

function isMissingHybridRpcError(message: string, code?: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === '42883' ||
    code === 'PGRST202' ||
    lower.includes('could not find the function') ||
    lower.includes('hybrid_search_document_chunks')
  );
}

export async function semanticSearchChunks(params: {
  user: AuthenticatedUser;
  query: string;
  subjectId?: string | null;
  documentTypes?: string[] | null;
  semesterId?: string | null;
  matchThreshold?: number;
  matchCount?: number;
}): Promise<{ hits: SemanticChunkHit[]; searchMode: SearchMode }> {
  const admin = getSupabaseAdmin();
  if (!admin) {
    throw new Error('Supabase is not configured on the server.');
  }

  const cleanQuery = params.query.trim();
  if (!cleanQuery) {
    return { hits: [], searchMode: 'hybrid_rrf' };
  }

  const matchThreshold = params.matchThreshold ?? 0.28;
  const matchCount = Math.min(Math.max(params.matchCount ?? 10, 1), 30);
  const queryEmbedding = await embedSingleQuery(cleanQuery);
  const vectorLiteral = `[${queryEmbedding.join(',')}]`;

  let rows: RpcChunkRow[] = [];
  let searchMode: SearchMode = 'hybrid_rrf';

  if (params.user.role === 'student') {
    const filterDocTypes = resolveSearchableDocumentTypes(params.user, params.documentTypes);
    if (!filterDocTypes?.includes('student_upload')) {
      return { hits: [], searchMode };
    }

    const scope = resolvePersonalDocumentSearchScope(params.user);
    const ownDocumentsRes = await admin.rpc('search_student_document_chunks', {
      p_owner_id: scope.ownerId,
      query_embedding: vectorLiteral,
      query_text: cleanQuery,
      match_threshold: matchThreshold,
      match_count: matchCount,
    });
    if (ownDocumentsRes.error) {
      throw new Error(
        `Personal document search is unavailable. Apply migration 007_student_study_workspace.sql: ${ownDocumentsRes.error.message}`
      );
    }
    rows = (ownDocumentsRes.data ?? []) as RpcChunkRow[];
  } else {
    const scope = resolveAuthorizedSubjectScope(params.user, params.subjectId);
    let filterDocTypes = resolveSearchableDocumentTypes(params.user, params.documentTypes);
    if (filterDocTypes && filterDocTypes.length === 0) {
      return { hits: [], searchMode };
    }

    if (scope.restrictToPyqOnly) {
      if (filterDocTypes && !filterDocTypes.includes('pyq_paper')) {
        return { hits: [], searchMode };
      }
      filterDocTypes = ['pyq_paper'];
    }

    const hybridRes = await admin.rpc('hybrid_search_document_chunks', {
      query_embedding: vectorLiteral,
      query_text: cleanQuery,
      match_threshold: matchThreshold,
      match_count: matchCount,
      filter_subject_ids: scope.allowedSubjectIds,
      filter_doc_types: filterDocTypes,
      filter_semester_id: params.semesterId ?? null,
      include_cross_subject_pyqs: scope.includeCrossSubjectPyqs,
    });

    if (hybridRes.error) {
      if (!isMissingHybridRpcError(hybridRes.error.message, hybridRes.error.code)) {
        throw new Error(`Vector retrieval failed: ${hybridRes.error.message}`);
      }

      searchMode = 'pgvector_cosine';
      const fallbackSubjectIds =
        scope.allowedSubjectIds && scope.allowedSubjectIds.length > 0
          ? scope.allowedSubjectIds
          : null;
      const safeFallbackDocTypes =
        scope.allowedSubjectIds !== null && scope.allowedSubjectIds.length === 0
          ? ['pyq_paper']
          : filterDocTypes;

      const fallbackRes = await admin.rpc('match_document_chunks', {
        query_embedding: vectorLiteral,
        match_threshold: matchThreshold,
        match_count: matchCount,
        filter_subject_ids: fallbackSubjectIds,
        filter_doc_types: safeFallbackDocTypes,
        filter_semester_id: params.semesterId ?? null,
      });

      if (fallbackRes.error) {
        throw new Error(`Vector retrieval failed: ${fallbackRes.error.message}`);
      }
      rows = (fallbackRes.data ?? []) as RpcChunkRow[];
    } else {
      rows = (hybridRes.data ?? []) as RpcChunkRow[];
    }
  }

  if (rows.length === 0) {
    return { hits: [], searchMode };
  }

  // Enrich lecture titles and subject codes/names in parallel
  const lectureIds = Array.from(
    new Set(rows.map((r) => r.lecture_id).filter((id): id is string => Boolean(id)))
  );
  const subjectIds = Array.from(
    new Set(rows.map((r) => r.subject_id).filter((id): id is string => Boolean(id)))
  );

  const [lecRes, subRes] = await Promise.all([
    lectureIds.length > 0
      ? admin.from('lectures').select('id, title').in('id', lectureIds)
      : Promise.resolve({ data: [] as Array<{ id: string; title: string }>, error: null }),
    subjectIds.length > 0
      ? admin.from('subjects').select('id, code, name').in('id', subjectIds)
      : Promise.resolve({
          data: [] as Array<{ id: string; code: string; name: string }>,
          error: null,
        }),
  ]);

  if (lecRes.error) {
    throw new Error(`Failed to load lecture search metadata: ${lecRes.error.message}`);
  }
  if (subRes.error) {
    throw new Error(`Failed to load subject search metadata: ${subRes.error.message}`);
  }

  const lectureTitleMap = new Map<string, string>();
  (lecRes.data ?? []).forEach((l) => lectureTitleMap.set(l.id, l.title));

  const subjectMap = new Map<string, { code: string; name: string }>();
  (subRes.data ?? []).forEach((s) => subjectMap.set(s.id, { code: s.code, name: s.name }));

  const hits: SemanticChunkHit[] = rows.map((r) => {
    const sub = r.subject_id ? subjectMap.get(r.subject_id) : undefined;
    const rawMatchSource = r.match_source;
    const matchSource: SemanticChunkHit['matchSource'] =
      rawMatchSource === 'hybrid' || rawMatchSource === 'keyword' ? rawMatchSource : 'semantic';

    return {
      id: r.id,
      documentId: r.document_id,
      content: r.content,
      documentType: r.document_type,
      subjectId: r.subject_id,
      subjectCode: sub?.code ?? null,
      subjectName: sub?.name ?? null,
      lectureId: r.lecture_id,
      lectureTitle: r.lecture_id ? lectureTitleMap.get(r.lecture_id) ?? null : null,
      topic:
        r.topic ??
        (typeof r.metadata?.document_title === 'string'
          ? r.metadata.document_title
          : r.source_filename),
      sourceFilename: r.source_filename,
      timestampSec: r.timestamp_start_sec,
      timestampLabel: r.timestamp_start_sec !== null ? formatSec(r.timestamp_start_sec) : null,
      similarity: Number((r.similarity ?? 0).toFixed(3)),
      lexicalScore: Number((r.lexical_score ?? 0).toFixed(4)),
      combinedScore: Number((r.combined_score ?? r.similarity ?? 0).toFixed(4)),
      matchSource,
      snippet: r.content.slice(0, 260),
      metadata: r.metadata,
    };
  });

  return { hits, searchMode };
}
