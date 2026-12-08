import { Type } from '@google/genai';
import { getSupabaseAdmin } from '../config/supabase.ts';
import { embedSingleQuery, GEMINI_CHAT_MODEL, getGeminiClient } from '../config/gemini.ts';
import type { AuthenticatedUser } from '../middleware/auth.ts';
import { formatSec } from './ragIngestionService.ts';

export interface GeneratedQuestion {
  id: string;
  questionType: 'MCQ' | 'True/False' | 'Short Answer';
  topic: string;
  prompt: string;
  options: string[];
  correctIndex: number | null;
  correctAnswerText: string;
  explanation: string;
  sourceCitation: string;
}

export async function generateRagPracticeTest(params: {
  user: AuthenticatedUser;
  subjectId: string;
  topics: string[];
  difficulty: 'Easy' | 'Medium' | 'Hard';
  questionCount: number;
  questionTypes: Array<'MCQ' | 'True/False' | 'Short Answer'>;
  sourceTypes: Array<'lms_material' | 'lecture_transcript' | 'pyq_paper'>;
}) {
  const admin = getSupabaseAdmin();
  const ai = getGeminiClient();
  if (!admin) throw new Error('Supabase is not configured.');
  if (!ai) throw new Error('GEMINI_API_KEY is not configured on the server.');

  // Verify student/teacher access to the requested subject
  if (
    params.user.role === 'student' &&
    params.user.enrolledSubjectIds.length > 0 &&
    !params.user.enrolledSubjectIds.includes(params.subjectId)
  ) {
    throw new Error('You are not enrolled in the selected subject.');
  }

  const { data: subject, error: subErr } = await admin
    .from('subjects')
    .select('id, code, name')
    .eq('id', params.subjectId)
    .single();

  if (subErr || !subject) {
    throw new Error('Selected subject was not found.');
  }

  const safeCount = Math.min(Math.max(params.questionCount || 5, 3), 15);
  const topicText =
    params.topics.length > 0 ? params.topics.join(', ') : `${subject.name} core concepts`;
  const retrievalQuery = `${subject.code} ${subject.name} ${topicText}`;
  const queryEmbedding = await embedSingleQuery(retrievalQuery);

  const { data: chunks, error: rpcErr } = await admin.rpc('match_document_chunks', {
    query_embedding: `[${queryEmbedding.join(',')}]`,
    match_threshold: 0.25,
    match_count: 10,
    filter_subject_ids: [subject.id],
    filter_doc_types: params.sourceTypes.length > 0 ? params.sourceTypes : null,
    filter_semester_id: null,
  });

  if (rpcErr) {
    throw new Error(`Vector retrieval failed: ${rpcErr.message}`);
  }

  const retrieved = (chunks ?? []) as Array<{
    document_id: string;
    content: string;
    document_type: string;
    source_filename: string;
    timestamp_start_sec: number | null;
    topic: string | null;
    similarity: number;
  }>;

  if (retrieved.length === 0) {
    const err = new Error(
      `No indexed course materials, lecture transcripts, or PYQs were found for ${subject.code} (${subject.name}). Upload and index study documents for this subject first before generating a RAG practice test.`
    );
    (err as Error & { statusCode?: number }).statusCode = 422;
    throw err;
  }

  const contextStr = retrieved
    .map(
      (c, i) =>
        `[CHUNK ${i + 1}] Source: ${c.source_filename} (${c.document_type}${
          c.timestamp_start_sec !== null ? ` @ ${formatSec(c.timestamp_start_sec)}` : ''
        })\n${c.content}`
    )
    .join('\n\n---\n\n');

  const typesStr =
    params.questionTypes.length > 0 ? params.questionTypes.join(', ') : 'MCQ';

  const prompt = [
    `Generate a grounded MIT Manipal practice test for ${subject.code} — ${subject.name}.`,
    `Target Topics: ${topicText}`,
    `Difficulty: ${params.difficulty}`,
    `Exact Question Count: ${safeCount}`,
    `Allowed Question Types: ${typesStr}`,
    'Rules:',
    '- Every single question MUST be strictly grounded in the retrieved document chunks below.',
    '- For MCQ: provide exactly 4 distinct options and integer correctIndex (0..3) plus correctAnswerText matching options[correctIndex].',
    '- For True/False: provide options ["True", "False"] and integer correctIndex (0 or 1).',
    '- For Short Answer: set options to [] and correctIndex to -1, and put the model answer in correctAnswerText.',
    '- Cite the exact source filename (and timestamp if present) in sourceCitation.',
    '',
    'RETRIEVED COURSE CONTEXT:',
    contextStr,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: GEMINI_CHAT_MODEL,
    contents: prompt,
    config: {
      systemInstruction:
        'You are an engineering exam-setter at MIT Manipal. Generate strictly valid JSON adhering to the schema and grounded solely in the supplied document chunks.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                questionType: { type: Type.STRING },
                topic: { type: Type.STRING },
                prompt: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER },
                correctAnswerText: { type: Type.STRING },
                explanation: { type: Type.STRING },
                sourceCitation: { type: Type.STRING },
              },
              required: [
                'id',
                'questionType',
                'topic',
                'prompt',
                'options',
                'correctIndex',
                'correctAnswerText',
                'explanation',
                'sourceCitation',
              ],
            },
          },
        },
        required: ['title', 'questions'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    title?: string;
    questions?: Array<Partial<GeneratedQuestion>>;
  };

  if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
    throw new Error('AI returned an invalid or empty question set.');
  }

  // Strict server-side structural validation before saving or returning
  const validatedQuestions: GeneratedQuestion[] = parsed.questions
    .slice(0, safeCount)
    .map((q, idx) => {
      const qType: GeneratedQuestion['questionType'] =
        q.questionType === 'True/False' || q.questionType === 'Short Answer'
          ? q.questionType
          : 'MCQ';

      let options = Array.isArray(q.options) ? q.options.map(String) : [];
      let correctIndex: number | null =
        typeof q.correctIndex === 'number' ? q.correctIndex : null;

      if (qType === 'True/False') {
        options = ['True', 'False'];
        correctIndex = correctIndex === 1 ? 1 : 0;
      } else if (qType === 'MCQ') {
        if (options.length < 4) {
          throw new Error(`Generated MCQ #${idx + 1} did not contain 4 valid options.`);
        }
        options = options.slice(0, 4);
        if (correctIndex === null || correctIndex < 0 || correctIndex >= 4) {
          correctIndex = 0;
        }
      } else {
        options = [];
        correctIndex = null;
      }

      return {
        id: q.id || `q-${idx + 1}`,
        questionType: qType,
        topic: q.topic || params.topics[idx % Math.max(1, params.topics.length)] || subject.name,
        prompt: String(q.prompt || '').trim(),
        options,
        correctIndex,
        correctAnswerText:
          String(q.correctAnswerText || (correctIndex !== null ? options[correctIndex] : '')).trim(),
        explanation: String(q.explanation || 'Refer to the cited course material.').trim(),
        sourceCitation: String(q.sourceCitation || retrieved[0].source_filename).trim(),
      };
    })
    .filter((q) => q.prompt.length > 0);

  const uniqueSources = Array.from(
    new Map(
      retrieved.map((c) => [
        c.source_filename,
        {
          documentId: c.document_id,
          sourceFilename: c.source_filename,
          documentType: c.document_type,
          timestampLabel: c.timestamp_start_sec !== null ? formatSec(c.timestamp_start_sec) : null,
        },
      ])
    ).values()
  );

  const title = parsed.title || `${subject.code} Practice Test (${params.difficulty})`;

  const { data: inserted, error: saveErr } = await admin
    .from('test_history')
    .insert({
      user_id: params.user.id,
      subject_id: subject.id,
      subject_code: subject.code,
      subject_name: subject.name,
      title,
      topics: params.topics,
      difficulty: params.difficulty,
      question_types: params.questionTypes,
      questions: validatedQuestions,
      source_citations: uniqueSources,
      total_questions: validatedQuestions.length,
      status: 'Generated',
    })
    .select('*')
    .single();

  if (saveErr || !inserted) {
    throw new Error(`Failed to save generated test: ${saveErr?.message}`);
  }

  return inserted;
}
