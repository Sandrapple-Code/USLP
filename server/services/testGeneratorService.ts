import { Type } from '@google/genai';
import { getSupabaseAdmin } from '../config/supabase.ts';
import { GEMINI_CHAT_MODEL, getGeminiClient } from '../config/gemini.ts';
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
  topics: string[];
  difficulty: 'Easy' | 'Medium' | 'Hard';
  questionCount: number;
  questionTypes: Array<'MCQ' | 'True/False' | 'Short Answer'>;
}) {
  const admin = getSupabaseAdmin();
  const ai = getGeminiClient();
  if (!admin) throw new Error('Supabase is not configured.');
  if (!ai) throw new Error('GEMINI_API_KEY is not configured on the server.');

  const safeCount = Math.min(Math.max(params.questionCount || 5, 3), 15);
  const topicText =
    params.topics.length > 0
      ? params.topics.join(', ')
      : 'key concepts, important definitions, examples, and relationships in my study materials';

  const { hits: retrieved } = await semanticSearchChunks({
    user: params.user,
    query: topicText,
    documentTypes: ['student_upload'],
    matchThreshold: 0.22,
    matchCount: 10,
  });

  if (retrieved.length === 0) {
    const err = new Error(
      'No indexed study documents were found. Upload and index your study materials before generating a practice test.'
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
    'Generate a grounded practice test from the student’s personal study-library documents.',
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
        topic: q.topic || params.topics[idx % Math.max(1, params.topics.length)] || 'Study materials',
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

  const title = parsed.title || `Study Practice Test (${params.difficulty})`;

  const { data: inserted, error: saveErr } = await admin
    .from('test_history')
    .insert({
      user_id: params.user.id,
      subject_id: null,
      subject_code: 'PERSONAL',
      subject_name: 'My Study Library',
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
