import { Type } from '@google/genai';
import { getSupabaseAdmin } from '../config/supabase.ts';
import { GEMINI_CHAT_MODEL, getGeminiClient } from '../config/gemini.ts';
import type { AuthenticatedUser } from '../middleware/auth.ts';
import { semanticSearchChunks } from './semanticSearchService.ts';

export type ExamPaperType = 'Mid-Sem' | 'End-Sem';
export type ExamDifficulty = 'Easy' | 'Medium' | 'Hard';
export type ExamSourceType = 'lms_material' | 'lecture_transcript' | 'pyq_paper';

export interface ExamPaperQuestion {
  label: string;
  questionType: 'MCQ' | 'Descriptive';
  marks: number;
  topic: string;
  prompt: string;
  options?: string[];
  correctIndex?: number | null;
  answerKey: string;
  sourceCitation: string;
}

export interface ExamPaperSection {
  sectionCode: string;
  sectionDurationMins?: number | null;
  instructions: string[];
  questions: ExamPaperQuestion[];
}

export interface ExamPaperBlueprintMeta {
  examType: ExamPaperType;
  totalMarks: number;
  durationMins: number;
  institutionName: string;
  examTitleLine: string;
}

export interface GeneratedExamPaperRecord {
  id: string;
  user_id: string;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  exam_type: ExamPaperType;
  semester_label: string;
  department_label: string;
  exam_date_label: string;
  exam_session_label: string | null;
  total_marks: number;
  duration_mins: number;
  topics: string[];
  difficulty: ExamDifficulty;
  blueprint: ExamPaperBlueprintMeta;
  sections: ExamPaperSection[];
  source_citations: Array<{
    documentId: string;
    sourceFilename: string;
    documentType: string;
    timestampLabel?: string | null;
  }>;
  created_at: string;
  persisted?: boolean;
}

export interface ExamSlotSpec {
  sectionCode: string;
  label: string;
  questionType: 'MCQ' | 'Descriptive';
  marks: number;
}

export const MID_SEM_SLOTS: ExamSlotSpec[] = [
  ...Array.from({ length: 10 }, (_, idx) => ({
    sectionCode: 'A',
    label: `${idx + 1})`,
    questionType: 'MCQ' as const,
    marks: 0.5,
  })),
  { sectionCode: 'B', label: '11)', questionType: 'Descriptive', marks: 5 },
  { sectionCode: 'B', label: '12)', questionType: 'Descriptive', marks: 5 },
  { sectionCode: 'B', label: '13)', questionType: 'Descriptive', marks: 5 },
  { sectionCode: 'B', label: '14)', questionType: 'Descriptive', marks: 4 },
  { sectionCode: 'B', label: '15)', questionType: 'Descriptive', marks: 4 },
  { sectionCode: 'B', label: '16)', questionType: 'Descriptive', marks: 2 },
];

export const END_SEM_SLOTS: ExamSlotSpec[] = [1, 2, 3, 4, 5].flatMap((qNum) => [
  { sectionCode: 'A', label: `${qNum}A)`, questionType: 'Descriptive' as const, marks: 3 },
  { sectionCode: 'A', label: `${qNum}B)`, questionType: 'Descriptive' as const, marks: 3 },
  { sectionCode: 'A', label: `${qNum}C)`, questionType: 'Descriptive' as const, marks: 4 },
]);

export function getBlueprintSpec(examType: ExamPaperType): {
  totalMarks: number;
  durationMins: number;
  slots: ExamSlotSpec[];
} {
  if (examType === 'Mid-Sem') {
    return {
      totalMarks: 30,
      durationMins: 90,
      slots: MID_SEM_SLOTS,
    };
  }
  return {
    totalMarks: 50,
    durationMins: 180,
    slots: END_SEM_SLOTS,
  };
}

export function isMissingExamPapersTableError(message: string, code?: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    lower.includes('exam_papers') && (lower.includes('does not exist') || lower.includes('could not find the table'))
  );
}

interface RawAiQuestion {
  label?: string;
  topic?: string;
  prompt?: string;
  options?: string[];
  correctIndex?: number;
  answerKey?: string;
  sourceCitation?: string;
}

export function normalizeExamPaperSections(params: {
  examType: ExamPaperType;
  rawQuestions: RawAiQuestion[];
  fallbackTopic: string;
  fallbackCitation: string;
}): ExamPaperSection[] {
  const { slots } = getBlueprintSpec(params.examType);
  const byLabel = new Map<string, RawAiQuestion>();

  for (const item of params.rawQuestions) {
    if (item.label) {
      byLabel.set(item.label.trim().toUpperCase(), item);
    }
  }

  const normalizedBySection = new Map<string, ExamPaperQuestion[]>();

  slots.forEach((slot, idx) => {
    const raw =
      byLabel.get(slot.label.toUpperCase()) ??
      params.rawQuestions[idx] ??
      {};

    const promptText = String(raw.prompt ?? '').trim();
    if (!promptText) {
      throw new Error(`AI response omitted question text for ${slot.label}.`);
    }

    let options: string[] | undefined;
    let correctIndex: number | null | undefined;

    if (slot.questionType === 'MCQ') {
      const cleanedOpts = Array.isArray(raw.options)
        ? raw.options.map((o) => String(o).trim()).filter(Boolean)
        : [];
      if (cleanedOpts.length < 4) {
        throw new Error(`Generated Mid-Sem MCQ ${slot.label} must contain 4 distinct options.`);
      }
      options = cleanedOpts.slice(0, 4);
      const rawIdx = typeof raw.correctIndex === 'number' ? raw.correctIndex : 0;
      correctIndex = rawIdx >= 0 && rawIdx < 4 ? rawIdx : 0;
    }

    const answerKey =
      String(raw.answerKey ?? '').trim() ||
      (options && correctIndex !== undefined && correctIndex !== null
        ? options[correctIndex]
        : 'Refer to the cited course material.');

    const question: ExamPaperQuestion = {
      label: slot.label,
      questionType: slot.questionType,
      marks: slot.marks,
      topic: String(raw.topic ?? '').trim() || params.fallbackTopic,
      prompt: promptText,
      ...(options ? { options, correctIndex } : {}),
      answerKey,
      sourceCitation: String(raw.sourceCitation ?? '').trim() || params.fallbackCitation,
    };

    const list = normalizedBySection.get(slot.sectionCode) ?? [];
    list.push(question);
    normalizedBySection.set(slot.sectionCode, list);
  });

  if (params.examType === 'Mid-Sem') {
    return [
      {
        sectionCode: 'A',
        sectionDurationMins: 20,
        instructions: [
          'Answer all the questions.',
          'Select the correct answer for the following questions',
        ],
        questions: normalizedBySection.get('A') ?? [],
      },
      {
        sectionCode: 'B',
        sectionDurationMins: null,
        instructions: [
          'Answer all the questions.',
          'Any missing data can be assumed suitably with proper reasoning.',
        ],
        questions: normalizedBySection.get('B') ?? [],
      },
    ];
  }

  return [
    {
      sectionCode: 'A',
      sectionDurationMins: null,
      instructions: ['Answer all the questions.'],
      questions: normalizedBySection.get('A') ?? [],
    },
  ];
}

export async function listUserExamPapers(userId: string): Promise<{
  papers: GeneratedExamPaperRecord[];
  storageAvailable: boolean;
}> {
  const admin = getSupabaseAdmin();
  if (!admin) throw new Error('Supabase is not configured.');

  const { data, error } = await admin
    .from('exam_papers')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(25);

  if (error) {
    if (isMissingExamPapersTableError(error.message, error.code)) {
      return { papers: [], storageAvailable: false };
    }
    throw new Error(error.message);
  }

  return {
    papers: (data ?? []) as GeneratedExamPaperRecord[],
    storageAvailable: true,
  };
}

export async function generateRagExamPaper(params: {
  user: AuthenticatedUser;
  subjectId: string;
  examType: ExamPaperType;
  semesterLabel?: string;
  departmentLabel?: string;
  examDateLabel?: string;
  examSessionLabel?: string;
  topics: string[];
  difficulty: ExamDifficulty;
  sourceTypes: ExamSourceType[];
}): Promise<GeneratedExamPaperRecord> {
  const admin = getSupabaseAdmin();
  const ai = getGeminiClient();
  if (!admin) throw new Error('Supabase is not configured.');
  if (!ai) throw new Error('GEMINI_API_KEY is not configured on the server.');

  if (
    params.user.role === 'student' &&
    params.user.enrolledSubjectIds.length > 0 &&
    !params.user.enrolledSubjectIds.includes(params.subjectId)
  ) {
    throw new Error('You are not enrolled in the selected subject.');
  }

  if (
    params.user.role === 'teacher' &&
    params.user.assignedSubjectIds.length > 0 &&
    !params.user.assignedSubjectIds.includes(params.subjectId)
  ) {
    throw new Error('You are not assigned to the selected subject.');
  }

  const { data: subject, error: subErr } = await admin
    .from('subjects')
    .select('id, code, name, department, semester_number, semesters(name, number)')
    .eq('id', params.subjectId)
    .single();

  if (subErr || !subject) {
    throw new Error('Selected subject was not found.');
  }

  const topicText =
    params.topics.length > 0 ? params.topics.join(', ') : `${subject.name} full syllabus concepts`;
  const retrievalQuery = `${subject.code} ${subject.name} ${params.examType} ${topicText}`;

  const { hits: retrieved } = await semanticSearchChunks({
    user: params.user,
    query: retrievalQuery,
    subjectId: subject.id,
    documentTypes: params.sourceTypes.length > 0 ? params.sourceTypes : null,
    matchThreshold: 0.2,
    matchCount: 16,
  });

  if (retrieved.length === 0) {
    const err = new Error(
      `No indexed course materials, lecture transcripts, or PYQs were found for ${subject.code} (${subject.name}). Upload and index study materials for this subject first before generating a ${params.examType} question paper.`
    );
    (err as Error & { statusCode?: number }).statusCode = 422;
    throw err;
  }

  const blueprintSpec = getBlueprintSpec(params.examType);
  const contextStr = retrieved
    .map(
      (c, i) =>
        `[CHUNK ${i + 1}] Source: ${c.sourceFilename} (${c.documentType}${
          c.timestampLabel ? ` @ ${c.timestampLabel}` : ''
        })\n${c.content}`
    )
    .join('\n\n---\n\n');

  const slotListText = blueprintSpec.slots
    .map(
      (s) =>
        `- ${s.label} [Section ${s.sectionCode} | ${s.questionType} | ${s.marks} mark${
          s.marks === 1 ? '' : 's'
        }]`
    )
    .join('\n');

  const examRules =
    params.examType === 'Mid-Sem'
      ? [
          'Official MAHE MIT Manipal MID-TERM Examination Blueprint (Total: 30 Marks, Duration: 90 mins):',
          '- Section A (5 Marks, 20 mins): Questions 1) to 10) are 10 MCQs worth 0.5 marks each. Every MCQ MUST include exactly 4 distinct options and correctIndex (0..3).',
          '- Section B (25 Marks): Questions 11) to 16) are descriptive/problem-solving/design questions with exact marks: 11)=5, 12)=5, 13)=5, 14)=4, 15)=4, 16)=2. Set options to [] and correctIndex to -1 for Section B.',
          '- Match real university rigor: include code snippets, derivations, numerical problems, or multi-part requirements (a, b, c / 1, 2, 3) where appropriate for 4-mark and 5-mark questions.',
        ]
      : [
          'Official MAHE MIT Manipal END-SEMESTER Examination Blueprint (Total: 50 Marks, Duration: 180 mins):',
          '- Section A (50 Marks): 5 main questions (1 to 5), each split into 3 sub-parts A, B, C (labels 1A), 1B), 1C) through 5A), 5B), 5C)).',
          '- Exact marks per main question: xA)=3 marks, xB)=3 marks, xC)=4 marks (10 marks per main question, 50 marks total).',
          '- All 15 sub-questions are descriptive/analytical/numerical/proof-based. Set options to [] and correctIndex to -1 for all questions.',
          '- Distribute the 5 main questions cleanly across the modules/topics present in the retrieved course material.',
        ];

  const prompt = [
    `Generate a complete, authentic Manipal Academy of Higher Education (MIT Manipal) ${params.examType} examination question paper for ${subject.code} — ${subject.name}.`,
    `Target Topics / Modules: ${topicText}`,
    `Difficulty Level: ${params.difficulty}`,
    '',
    ...examRules,
    '',
    'REQUIRED QUESTION SLOTS (return EVERY slot in exact order with matching label):',
    slotListText,
    '',
    'STRICT GROUNDING RULES:',
    '- Every question and its answerKey MUST be strictly grounded in the RETRIEVED COURSE CONTEXT below.',
    '- Do NOT invent topics absent from the retrieved chunks.',
    '- Include a concise, accurate model solution / marking key in answerKey for each question.',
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
        'You are a senior examination paper setter at Manipal Institute of Technology (MAHE). Return strictly valid JSON matching the schema and grounded exclusively in the supplied course chunks.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                topic: { type: Type.STRING },
                prompt: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER },
                answerKey: { type: Type.STRING },
                sourceCitation: { type: Type.STRING },
              },
              required: [
                'label',
                'topic',
                'prompt',
                'options',
                'correctIndex',
                'answerKey',
                'sourceCitation',
              ],
            },
          },
        },
        required: ['questions'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    questions?: RawAiQuestion[];
  };

  if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
    throw new Error('AI returned an empty or invalid exam paper.');
  }

  const sections = normalizeExamPaperSections({
    examType: params.examType,
    rawQuestions: parsed.questions,
    fallbackTopic: subject.name,
    fallbackCitation: retrieved[0].sourceFilename,
  });

  const semObj = subject.semesters as unknown as { name?: string; number?: number } | null;
  const romanSemesters = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
  const wordSemesters = [
    'FIRST',
    'SECOND',
    'THIRD',
    'FOURTH',
    'FIFTH',
    'SIXTH',
    'SEVENTH',
    'EIGHTH',
  ];
  const semNum = semObj?.number ?? subject.semester_number ?? 1;
  const defaultSemesterLabel =
    params.examType === 'Mid-Sem'
      ? `${romanSemesters[Math.max(0, Math.min(semNum - 1, 7))] ?? String(semNum)} semester`
      : `${wordSemesters[Math.max(0, Math.min(semNum - 1, 7))] ?? String(semNum)} SEMESTER`;

  const semesterLabel = params.semesterLabel?.trim() || defaultSemesterLabel;
  const departmentLabel =
    params.departmentLabel?.trim() || subject.department || 'COMPUTER SCIENCE & ENGINEERING';
  const today = new Date();
  const defaultDateLabel =
    params.examType === 'Mid-Sem'
      ? `${String(today.getDate()).padStart(2, '0')}-${String(today.getMonth() + 1).padStart(
          2,
          '0'
        )}-${today.getFullYear()}`
      : `${String(today.getDate()).padStart(2, '0')}-${today.toLocaleString('en-US', {
          month: 'short',
        })}-${today.getFullYear()}`;
  const examDateLabel = params.examDateLabel?.trim() || defaultDateLabel;
  const examSessionLabel =
    params.examSessionLabel?.trim() ||
    (params.examType === 'End-Sem' ? '09:30 AM - 12:30 PM' : null);

  const monthYear = `${today
    .toLocaleString('en-US', { month: 'long' })
    .toUpperCase()} ${today.getFullYear()}`;
  const examTitleLine =
    params.examType === 'Mid-Sem'
      ? `${semesterLabel} B.Tech MID-TERM Examination`
      : `${semesterLabel.toUpperCase()} B.TECH. (${departmentLabel.toUpperCase()}) EXAMINATIONS - ${monthYear}`;

  const blueprint: ExamPaperBlueprintMeta = {
    examType: params.examType,
    totalMarks: blueprintSpec.totalMarks,
    durationMins: blueprintSpec.durationMins,
    institutionName: 'MANIPAL ACADEMY OF HIGHER EDUCATION',
    examTitleLine,
  };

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

  const insertPayload = {
    user_id: params.user.id,
    subject_id: subject.id,
    subject_code: subject.code,
    subject_name: subject.name,
    exam_type: params.examType,
    semester_label: semesterLabel,
    department_label: departmentLabel,
    exam_date_label: examDateLabel,
    exam_session_label: examSessionLabel,
    total_marks: blueprintSpec.totalMarks,
    duration_mins: blueprintSpec.durationMins,
    topics: params.topics,
    difficulty: params.difficulty,
    blueprint,
    sections,
    source_citations: uniqueSources,
  };

  const { data: inserted, error: saveErr } = await admin
    .from('exam_papers')
    .insert(insertPayload)
    .select('*')
    .single();

  if (saveErr) {
    if (isMissingExamPapersTableError(saveErr.message, saveErr.code)) {
      return {
        id: `local-paper-${Date.now()}`,
        ...insertPayload,
        created_at: new Date().toISOString(),
        persisted: false,
      };
    }
    throw new Error(`Failed to save generated exam paper: ${saveErr.message}`);
  }

  return {
    ...(inserted as GeneratedExamPaperRecord),
    persisted: true,
  };
}
