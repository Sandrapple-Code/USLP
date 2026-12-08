import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import { getSupabaseAdmin } from '../config/supabase.ts';
import { embedSingleQuery, GEMINI_CHAT_MODEL, getGeminiClient } from '../config/gemini.ts';
import type { AuthenticatedUser } from '../middleware/auth.ts';
import { formatSec } from './ragIngestionService.ts';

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

interface RetrievedChunk {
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
}

const RagGraphState = Annotation.Root({
  question: Annotation<string>,
  history: Annotation<Array<{ role: 'user' | 'assistant'; content: string }>>,
  user: Annotation<AuthenticatedUser>,
  subjectId: Annotation<string | null>,
  documentCategory: Annotation<string | null>,
  intent: Annotation<'structured_db' | 'vector_rag' | 'hybrid'>,
  structuredContext: Annotation<string>,
  retrievedChunks: Annotation<RetrievedChunk[]>,
  citations: Annotation<RagCitation[]>,
  answer: Annotation<string>,
  usedDbContext: Annotation<boolean>,
});

const STRUCTURED_KEYWORDS = [
  'attendance',
  'present',
  'absent',
  'marks',
  'internal',
  'midsem',
  'mid-sem',
  'endsem',
  'end-sem',
  'quiz',
  'sgpa',
  'cgpa',
  'gpa',
  'grade',
  'result',
  'semester result',
  'score',
  'registration number',
  'my profile',
  'enrolled',
  'my subjects',
  'my performance',
  'timetable',
  'schedule',
  'revision recommendation',
  'weak subject',
];

const VECTOR_KEYWORDS = [
  'explain',
  'lecture',
  'notes',
  'pdf',
  'pyq',
  'previous year',
  'question paper',
  'summarize',
  'summary',
  'algorithm',
  'theorem',
  'formula',
  'concept',
  'rotation',
  'deadlock',
  'tcp',
  'normalization',
  'syllabus',
  'professor',
  'timestamp',
  'module',
  'how does',
  'what is',
  'define',
  'compare',
  'derive',
];

async function classifyIntentNode(state: typeof RagGraphState.State) {
  const q = state.question.toLowerCase();
  const wantsDb = STRUCTURED_KEYWORDS.some((kw) => q.includes(kw));
  const wantsVector = VECTOR_KEYWORDS.some((kw) => q.includes(kw));

  let intent: 'structured_db' | 'vector_rag' | 'hybrid' = 'vector_rag';
  if (wantsDb && wantsVector) {
    intent = 'hybrid';
  } else if (wantsDb && state.user.role === 'student') {
    intent = 'structured_db';
  } else if (wantsDb) {
    intent = 'hybrid';
  } else {
    intent = 'vector_rag';
  }

  return { intent };
}

async function fetchStructuredAcademicDataNode(state: typeof RagGraphState.State) {
  if (state.intent === 'vector_rag') {
    return { structuredContext: '', usedDbContext: false };
  }

  const admin = getSupabaseAdmin();
  if (!admin) return { structuredContext: '', usedDbContext: false };

  // Strictly scope personal academic queries to the logged-in student's own studentId
  if (state.user.role !== 'student' || !state.user.studentId) {
    return {
      structuredContext: `Authenticated user is ${state.user.fullName} (Role: ${state.user.role}). No personal student marks/attendance record is bound to this role.`,
      usedDbContext: false,
    };
  }

  const studentId = state.user.studentId;
  const [studentRes, enrollRes, attRes, marksRes, resultsRes] = await Promise.all([
    admin
      .from('students')
      .select('registration_number, full_name, branch, admission_year, semesters(name, number), sections(name)')
      .eq('id', studentId)
      .maybeSingle(),
    admin
      .from('student_enrollments')
      .select('status, subjects(code, name, credits)')
      .eq('student_id', studentId),
    admin
      .from('attendance')
      .select('attended_classes, total_classes, last_session_date, subjects(code, name)')
      .eq('student_id', studentId),
    admin
      .from('internal_marks')
      .select('quiz1, quiz2, assignment_marks, midsem_marks, endsem_marks, total_internal, total_marks, grade, subjects(code, name)')
      .eq('student_id', studentId),
    admin
      .from('semester_results')
      .select('sgpa, cgpa, credits_earned, credits_registered, standing, result_status, semesters(name, number)')
      .eq('student_id', studentId)
      .order('published_at', { ascending: false }),
  ]);

  const sections: string[] = [];
  const st = studentRes.data;
  if (st) {
    const semObj = st.semesters as unknown as { name?: string; number?: number } | null;
    const secObj = st.sections as unknown as { name?: string } | null;
    sections.push(
      `STUDENT PROFILE (Verified PostgreSQL Record): ${st.full_name} | Reg No: ${st.registration_number} | Branch: ${st.branch} | Current Semester: ${semObj?.name ?? 'N/A'} | Section: ${secObj?.name ?? 'N/A'}`
    );
  }

  const enrollments = enrollRes.data ?? [];
  if (enrollments.length > 0) {
    const list = enrollments.map((e) => {
      const sub = e.subjects as unknown as { code?: string; name?: string; credits?: number } | null;
      return `${sub?.code ?? ''} ${sub?.name ?? ''} (${sub?.credits ?? 0} cr, ${e.status})`;
    });
    sections.push(`ENROLLED SUBJECTS:\n- ${list.join('\n- ')}`);
  }

  const attendanceRows = attRes.data ?? [];
  if (attendanceRows.length > 0) {
    const lines = attendanceRows.map((a) => {
      const sub = a.subjects as unknown as { code?: string; name?: string } | null;
      const pct =
        a.total_classes > 0
          ? ((a.attended_classes / a.total_classes) * 100).toFixed(1)
          : '0.0';
      return `${sub?.code ?? ''} ${sub?.name ?? ''}: ${a.attended_classes}/${a.total_classes} classes (${pct}%) [Last updated: ${a.last_session_date ?? 'N/A'}]`;
    });
    sections.push(`ATTENDANCE RECORDS (PostgreSQL Official):\n- ${lines.join('\n- ')}`);
  } else {
    sections.push('ATTENDANCE RECORDS: No attendance records uploaded yet for this student.');
  }

  const marksRows = marksRes.data ?? [];
  if (marksRows.length > 0) {
    const lines = marksRows.map((m) => {
      const sub = m.subjects as unknown as { code?: string; name?: string } | null;
      return `${sub?.code ?? ''} ${sub?.name ?? ''}: Quiz1=${m.quiz1}, Quiz2=${m.quiz2}, Assignments=${m.assignment_marks}, Mid-Sem=${m.midsem_marks}, Total Internal=${m.total_internal}/50, End-Sem=${m.endsem_marks ?? 'Pending'}, Total=${m.total_marks}${m.grade ? `, Grade=${m.grade}` : ''}`;
    });
    sections.push(`INTERNAL & EXAM MARKS (PostgreSQL Official):\n- ${lines.join('\n- ')}`);
  } else {
    sections.push('INTERNAL MARKS: No internal marks records uploaded yet for this student.');
  }

  const resultRows = resultsRes.data ?? [];
  if (resultRows.length > 0) {
    const lines = resultRows.map((r) => {
      const sem = r.semesters as unknown as { name?: string; number?: number } | null;
      return `${sem?.name ?? 'Semester'}: SGPA=${r.sgpa}, CGPA=${r.cgpa}, Credits=${r.credits_earned}/${r.credits_registered}, Status=${r.result_status}`;
    });
    sections.push(`SEMESTER RESULTS (PostgreSQL Official):\n- ${lines.join('\n- ')}`);
  }

  return {
    structuredContext: sections.join('\n\n'),
    usedDbContext: true,
  };
}

async function retrieveVectorChunksNode(state: typeof RagGraphState.State) {
  if (state.intent === 'structured_db') {
    return { retrievedChunks: [], citations: [] };
  }

  const admin = getSupabaseAdmin();
  if (!admin) return { retrievedChunks: [], citations: [] };

  // Determine authorized subject IDs strictly from backend user session
  let allowedSubjectIds: string[] | null = null;
  if (state.user.role === 'student') {
    if (state.subjectId) {
      // Allow PYQs across subjects or student's enrolled subject
      allowedSubjectIds = state.user.enrolledSubjectIds.includes(state.subjectId)
        ? [state.subjectId]
        : state.user.enrolledSubjectIds.length > 0
        ? state.user.enrolledSubjectIds
        : [state.subjectId];
    } else if (state.user.enrolledSubjectIds.length > 0) {
      allowedSubjectIds = state.user.enrolledSubjectIds;
    }
  } else if (state.user.role === 'teacher') {
    if (state.subjectId && state.user.assignedSubjectIds.includes(state.subjectId)) {
      allowedSubjectIds = [state.subjectId];
    } else if (state.user.assignedSubjectIds.length > 0) {
      allowedSubjectIds = state.user.assignedSubjectIds;
    }
  } else if (state.subjectId) {
    allowedSubjectIds = [state.subjectId];
  }

  const filterDocTypes =
    state.documentCategory && state.documentCategory !== 'all'
      ? [state.documentCategory]
      : null;

  const queryEmbedding = await embedSingleQuery(state.question);
  const { data: chunks, error } = await admin.rpc('match_document_chunks', {
    query_embedding: `[${queryEmbedding.join(',')}]`,
    match_threshold: 0.32,
    match_count: 8,
    filter_subject_ids: allowedSubjectIds,
    filter_doc_types: filterDocTypes,
    filter_semester_id: null,
  });

  if (error) {
    throw new Error(`Vector retrieval failed: ${error.message}`);
  }

  const retrieved = (chunks ?? []) as RetrievedChunk[];

  // Enrich lecture titles for chunks linked to recorded lectures
  const lectureIds = Array.from(
    new Set(retrieved.map((c) => c.lecture_id).filter((id): id is string => Boolean(id)))
  );
  const lectureTitleMap = new Map<string, string>();
  if (lectureIds.length > 0) {
    const { data: lecRows } = await admin
      .from('lectures')
      .select('id, title')
      .in('id', lectureIds);
    (lecRows ?? []).forEach((l) => lectureTitleMap.set(l.id, l.title));
  }

  const citations: RagCitation[] = retrieved.map((c) => ({
    documentId: c.document_id,
    sourceFilename: c.source_filename,
    documentType: c.document_type,
    topic: c.topic ?? (typeof c.metadata?.document_title === 'string' ? c.metadata.document_title : c.source_filename),
    lectureId: c.lecture_id,
    lectureTitle: c.lecture_id ? lectureTitleMap.get(c.lecture_id) ?? null : null,
    timestampSec: c.timestamp_start_sec,
    timestampLabel:
      c.timestamp_start_sec !== null ? formatSec(c.timestamp_start_sec) : null,
    similarity: Number(c.similarity.toFixed(3)),
    snippet: c.content.slice(0, 220),
  }));

  return { retrievedChunks: retrieved, citations };
}

async function generateGroundedResponseNode(state: typeof RagGraphState.State) {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const vectorContext =
    state.retrievedChunks.length > 0
      ? state.retrievedChunks
          .map((c, idx) => {
            const cit = state.citations[idx];
            const tsInfo = cit?.timestampLabel ? ` | Timestamp: ${cit.timestampLabel}` : '';
            const lecInfo = cit?.lectureTitle ? ` | Lecture: ${cit.lectureTitle}` : '';
            return `[SOURCE ${idx + 1}] File: ${c.source_filename} | Type: ${c.document_type}${lecInfo}${tsInfo} | Similarity: ${(c.similarity * 100).toFixed(0)}%\n${c.content}`;
          })
          .join('\n\n---\n\n')
      : 'NO MATCHING INDEXED DOCUMENTS WERE RETRIEVED FROM PGVECTOR.';

  const systemInstruction = [
    'You are the official Hybrid-RAG Academic Assistant for Manipal Institute of Technology (MIT), Manipal.',
    'STRICT GROUNDING RULES:',
    '1. For personal student academic data (attendance, marks, SGPA/CGPA, enrolments), rely EXCLUSIVELY on the VERIFIED POSTGRESQL RECORDS section below. Never invent, alter, or estimate official marks or attendance.',
    '2. For course concepts, lecture explanations, notes summaries, and PYQ answers, rely EXCLUSIVELY on the RETRIEVED ACADEMIC DOCUMENTS section below.',
    '3. Whenever you use retrieved documents, cite the exact source filename and lecture timestamp if available (e.g., [Source: OS_Module2.pdf] or [Lecture: Deadlocks @ 18:40]).',
    '4. If NO relevant supporting documents were retrieved for a subject-material question and no database record answers it, clearly state: "I could not find supporting uploaded course materials, lecture transcripts, or PYQs for this question in your authorized subjects." Do NOT fabricate citations or pretend notes exist.',
    '5. Keep answers well-structured, concise, accurate, and easy to scan.',
    '',
    state.structuredContext ? `=== VERIFIED POSTGRESQL RECORDS ===\n${state.structuredContext}\n` : '',
    `=== RETRIEVED ACADEMIC DOCUMENTS (pgvector) ===\n${vectorContext}`,
  ].join('\n');

  const priorTurns = state.history.slice(-8).map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content.slice(0, 3000) }],
  }));

  const response = await ai.models.generateContent({
    model: GEMINI_CHAT_MODEL,
    contents: [
      ...priorTurns,
      { role: 'user', parts: [{ text: state.question.slice(0, 4000) }] },
    ],
    config: {
      systemInstruction,
    },
  });

  const answer = (response.text ?? '').trim();
  if (!answer) {
    throw new Error('Gemini returned an empty response.');
  }

  return { answer };
}

const hybridRagGraph = new StateGraph(RagGraphState)
  .addNode('classifyIntent', classifyIntentNode)
  .addNode('fetchStructuredDb', fetchStructuredAcademicDataNode)
  .addNode('retrieveVectorChunks', retrieveVectorChunksNode)
  .addNode('generateGroundedAnswer', generateGroundedResponseNode)
  .addEdge(START, 'classifyIntent')
  .addEdge('classifyIntent', 'fetchStructuredDb')
  .addEdge('fetchStructuredDb', 'retrieveVectorChunks')
  .addEdge('retrieveVectorChunks', 'generateGroundedAnswer')
  .addEdge('generateGroundedAnswer', END)
  .compile();

export async function runHybridRagQuery(params: {
  user: AuthenticatedUser;
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  subjectId?: string | null;
  documentCategory?: string | null;
}): Promise<{
  answer: string;
  intent: string;
  citations: RagCitation[];
  usedDbContext: boolean;
}> {
  const result = await hybridRagGraph.invoke({
    question: params.question,
    history: params.history,
    user: params.user,
    subjectId: params.subjectId ?? null,
    documentCategory: params.documentCategory ?? null,
    intent: 'vector_rag',
    structuredContext: '',
    retrievedChunks: [],
    citations: [],
    answer: '',
    usedDbContext: false,
  });

  return {
    answer: result.answer,
    intent: result.intent,
    citations: result.citations,
    usedDbContext: result.usedDbContext,
  };
}
