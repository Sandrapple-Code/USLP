import { getSupabaseAdmin } from '../config/supabase.ts';
import { getGroqClient, GROQ_CHAT_MODEL } from '../config/groq.ts';
import type { AuthenticatedUser } from '../middleware/auth.ts';
import { semanticSearchChunks } from './semanticSearchService.ts';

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
  const ai = getGroqClient();
  if (!admin) throw new Error('Supabase is not configured.');
  if (!ai) throw new Error('GROQ_API_KEY is not configured on the server.');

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

  const { hits: retrieved } = await semanticSearchChunks({
    user: params.user,
    query: retrievalQuery,
    subjectId: subject.id,
    documentTypes: params.sourceTypes.length > 0 ? params.sourceTypes : null,
    matchThreshold: 0.22,
    matchCount: 10,
  });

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
        `[CHUNK ${i + 1}] Source: ${c.sourceFilename} (${c.documentType}${
          c.timestampLabel ? ` @ ${c.timestampLabel}` : ''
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

  const response = await ai.chat.completions.create({
    model: GROQ_CHAT_MODEL,
    messages: [
      {
        role: 'system',
        content:
          'You are an engineering exam-setter at MIT Manipal. Generate strictly valid JSON adhering to the schema and grounded solely in the supplied document chunks.',
      },
      { role: 'user', content: prompt },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'rag_practice_test',
        strict: true,
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  questionType: { type: 'string', enum: ['MCQ', 'True/False', 'Short Answer'] },
                  topic: { type: 'string' },
                  prompt: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  correctIndex: { type: 'integer' },
                  correctAnswerText: { type: 'string' },
                  explanation: { type: 'string' },
                  sourceCitation: { type: 'string' },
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
                additionalProperties: false,
              },
            },
          },
          required: ['title', 'questions'],
          additionalProperties: false,
        },
      },
    },
  });

  const generated = response.choices[0]?.message.content;
  const parsed = JSON.parse((typeof generated === 'string' ? generated : '{}').trim()) as {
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
        sourceCitation: String(q.sourceCitation || retrieved[0].sourceFilename).trim(),
      };
    })
    .filter((q) => q.prompt.length > 0);

  const uniqueSources = Array.from(
    new Map(
      retrieved.map((c) => [
        c.sourceFilename,
        {
          documentId: c.documentId,
          sourceFilename: c.sourceFilename,
          documentType: c.documentType,
          timestampLabel: c.timestampLabel,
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
