import express from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../config/supabase.ts';
import { mapAiProviderError } from '../config/groq.ts';
import { type AuthedRequest, requireAuth } from '../middleware/auth.ts';
import { runHybridRagQuery } from '../services/ragQueryService.ts';
import { semanticSearchChunks } from '../services/semanticSearchService.ts';
import {
  generateRagPracticeTest,
  type GeneratedQuestion,
} from '../services/testGeneratorService.ts';
import {
  generateRagExamPaper,
  listUserExamPapers,
} from '../services/examPaperGeneratorService.ts';

export const aiRouter = express.Router();

// ============================================================================
// SEMANTIC + HYBRID VECTOR SEARCH (Across LMS Notes, Lectures & PYQs)
// ============================================================================
aiRouter.post('/search', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const schema = z.object({
      query: z.string().trim().min(2, 'Enter at least 2 characters to search.').max(500),
      subjectId: z.string().uuid().optional().nullable(),
      documentCategory: z
        .enum(['all', 'lecture_transcript', 'lms_material', 'pyq_paper', 'academic_document'])
        .optional(),
      limit: z.number().int().min(1).max(25).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid search query.' });
      return;
    }

    const { query, subjectId, documentCategory, limit } = parsed.data;
    const documentTypes =
      documentCategory && documentCategory !== 'all' ? [documentCategory] : null;

    const { hits, searchMode } = await semanticSearchChunks({
      user: req.user!,
      query,
      subjectId: subjectId || null,
      documentTypes,
      matchThreshold: 0.24,
      matchCount: limit ?? 12,
    });

    res.json({
      query,
      searchMode,
      results: hits,
    });
  } catch (err) {
    const mapped = mapAiProviderError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ============================================================================
// HYBRID RAG AI ACADEMIC ASSISTANT (Per-User Persistent Chat History)
// ============================================================================
aiRouter.get('/chat-history', requireAuth, async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('chat_history')
    .select('*')
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: true })
    .limit(60);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ messages: data ?? [] });
});

aiRouter.delete('/chat-history', requireAuth, async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  const { error } = await admin
    .from('chat_history')
    .delete()
    .eq('user_id', req.user!.id);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ ok: true });
});

aiRouter.post('/chat', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const schema = z.object({
      question: z.string().min(1).max(4000),
      subjectId: z.string().uuid().optional().nullable(),
      documentCategory: z
        .enum(['all', 'lecture_transcript', 'lms_material', 'pyq_paper', 'academic_document'])
        .optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid academic question.' });
      return;
    }

    const admin = getSupabaseAdmin()!;
    const { question, subjectId, documentCategory } = parsed.data;

    // Fetch recent user conversation turns from PostgreSQL
    const { data: prevRows } = await admin
      .from('chat_history')
      .select('role, content')
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: false })
      .limit(8);

    const history = (prevRows ?? [])
      .reverse()
      .map((r) => ({ role: r.role as 'user' | 'assistant', content: r.content }));

    // Save user prompt
    await admin.from('chat_history').insert({
      user_id: req.user!.id,
      subject_id: subjectId || null,
      role: 'user',
      content: question.trim(),
    });

    const ragResult = await runHybridRagQuery({
      user: req.user!,
      question: question.trim(),
      history,
      subjectId: subjectId || null,
      documentCategory: documentCategory ?? 'all',
    });

    // Persist grounded assistant response + source citations
    const { data: savedReply } = await admin
      .from('chat_history')
      .insert({
        user_id: req.user!.id,
        subject_id: subjectId || null,
        role: 'assistant',
        content: ragResult.answer,
        intent: ragResult.intent,
        citations: ragResult.citations,
        used_db_context: ragResult.usedDbContext,
      })
      .select('*')
      .single();

    res.json({
      message: savedReply ?? {
        id: `msg-${Date.now()}`,
        role: 'assistant',
        content: ragResult.answer,
        intent: ragResult.intent,
        citations: ragResult.citations,
        used_db_context: ragResult.usedDbContext,
        created_at: new Date().toISOString(),
      },
    });
  } catch (err) {
    const mapped = mapAiProviderError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ============================================================================
// RAG PRACTICE TEST GENERATOR (Per-User Persistent Test History)
// ============================================================================
aiRouter.get('/tests', requireAuth, async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('test_history')
    .select('*')
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: false })
    .limit(25);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ tests: data ?? [] });
});

aiRouter.post('/tests/generate', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const schema = z.object({
      subjectId: z.string().uuid(),
      topics: z.array(z.string().max(120)).optional(),
      difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
      questionCount: z.number().int().min(3).max(15).optional(),
      questionTypes: z.array(z.enum(['MCQ', 'True/False', 'Short Answer'])).optional(),
      sourceTypes: z.array(z.enum(['lms_material', 'lecture_transcript', 'pyq_paper'])).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid test configuration.' });
      return;
    }

    const test = await generateRagPracticeTest({
      user: req.user!,
      subjectId: parsed.data.subjectId,
      topics: (parsed.data.topics ?? []).map((t) => t.trim()).filter(Boolean),
      difficulty: parsed.data.difficulty ?? 'Medium',
      questionCount: parsed.data.questionCount ?? 5,
      questionTypes: parsed.data.questionTypes?.length ? parsed.data.questionTypes : ['MCQ'],
      sourceTypes: parsed.data.sourceTypes?.length
        ? parsed.data.sourceTypes
        : ['lms_material', 'lecture_transcript', 'pyq_paper'],
    });

    res.status(201).json({ test });
  } catch (err) {
    const statusCode = (err as Error & { statusCode?: number }).statusCode;
    if (statusCode === 422) {
      res.status(422).json({ error: err instanceof Error ? err.message : 'No indexed materials found.' });
      return;
    }
    const mapped = mapAiProviderError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

aiRouter.post('/tests/:id/submit', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const answers = (req.body.answers ?? {}) as Record<string, string | number>;
    const admin = getSupabaseAdmin()!;

    const { data: test, error } = await admin
      .from('test_history')
      .select('*')
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id)
      .single();

    if (error || !test) {
      res.status(404).json({ error: 'Practice test not found.' });
      return;
    }

    const questions = (test.questions ?? []) as GeneratedQuestion[];
    let score = 0;

    for (const q of questions) {
      const userAns = answers[q.id];
      if (q.questionType === 'Short Answer') {
        const expectedWords = q.correctAnswerText
          .toLowerCase()
          .split(/\W+/)
          .filter((w) => w.length > 3);
        const given = String(userAns ?? '').toLowerCase();
        const overlap = expectedWords.filter((w) => given.includes(w)).length;
        if (expectedWords.length > 0 && overlap / expectedWords.length >= 0.4) {
          score++;
        }
      } else if (q.correctIndex !== null && Number(userAns) === q.correctIndex) {
        score++;
      }
    }

    const percentage =
      questions.length > 0 ? Math.round((score / questions.length) * 100) : 0;

    const { data: updated, error: updErr } = await admin
      .from('test_history')
      .update({
        user_answers: answers,
        score,
        total_questions: questions.length,
        percentage,
        status: 'Completed',
        completed_at: new Date().toISOString(),
      })
      .eq('id', test.id)
      .eq('user_id', req.user!.id)
      .select('*')
      .single();

    if (updErr) throw new Error(updErr.message);
    res.json({ test: updated });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to score test attempt.' });
  }
});

// ============================================================================
// RAG MID-SEM & END-SEM QUESTION PAPER GENERATOR (Official MAHE Blueprints)
// ============================================================================
aiRouter.get('/exam-papers', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await listUserExamPapers(req.user!.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load exam papers.' });
  }
});

aiRouter.post('/exam-papers/generate', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const schema = z.object({
      subjectId: z.string().uuid(),
      examType: z.enum(['Mid-Sem', 'End-Sem']),
      semesterLabel: z.string().trim().max(80).optional(),
      departmentLabel: z.string().trim().max(140).optional(),
      examDateLabel: z.string().trim().max(40).optional(),
      examSessionLabel: z.string().trim().max(60).optional(),
      topics: z.array(z.string().max(120)).optional(),
      difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
      sourceTypes: z.array(z.enum(['lms_material', 'lecture_transcript', 'pyq_paper'])).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid exam paper configuration.' });
      return;
    }

    const paper = await generateRagExamPaper({
      user: req.user!,
      subjectId: parsed.data.subjectId,
      examType: parsed.data.examType,
      semesterLabel: parsed.data.semesterLabel,
      departmentLabel: parsed.data.departmentLabel,
      examDateLabel: parsed.data.examDateLabel,
      examSessionLabel: parsed.data.examSessionLabel,
      topics: (parsed.data.topics ?? []).map((t) => t.trim()).filter(Boolean),
      difficulty: parsed.data.difficulty ?? 'Medium',
      sourceTypes: parsed.data.sourceTypes?.length
        ? parsed.data.sourceTypes
        : ['lms_material', 'lecture_transcript', 'pyq_paper'],
    });

    res.status(201).json({ paper });
  } catch (err) {
    const statusCode = (err as Error & { statusCode?: number }).statusCode;
    if (statusCode === 422) {
      res.status(422).json({ error: err instanceof Error ? err.message : 'No indexed materials found.' });
      return;
    }
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
