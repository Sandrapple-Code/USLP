import express from 'express';
import { z } from 'zod';
import { getSupabaseAdmin } from '../config/supabase.ts';
import { mapGeminiError } from '../config/gemini.ts';
import { type AuthedRequest, requireAuth } from '../middleware/auth.ts';
import { runHybridRagQuery } from '../services/ragQueryService.ts';
import { semanticSearchChunks } from '../services/semanticSearchService.ts';
import {
  generateRagPracticeTest,
  type GeneratedQuestion,
} from '../services/testGeneratorService.ts';

export const aiRouter = express.Router();

// ============================================================================
// SEMANTIC + HYBRID VECTOR SEARCH (Across LMS Notes, Lectures & PYQs)
// ============================================================================
aiRouter.post('/search', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const schema = z.object({
      query: z.string().trim().min(2, 'Enter at least 2 characters to search.').max(500),
      documentCategory: z.enum(['all', 'student_upload']).optional(),
      limit: z.number().int().min(1).max(25).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid search query.' });
      return;
    }

    const { query, documentCategory, limit } = parsed.data;
    const documentTypes =
      documentCategory && documentCategory !== 'all' ? [documentCategory] : null;

    const { hits, searchMode } = await semanticSearchChunks({
      user: req.user!,
      query,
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
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// ============================================================================
// HYBRID RAG AI ACADEMIC ASSISTANT (Per-User Persistent Chat History)
// ============================================================================
aiRouter.get('/chat-history', requireAuth, async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  const { data, error } = await admin
    .from('study_chat_history')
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
    .from('study_chat_history')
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
      documentCategory: z.enum(['all', 'student_upload']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid study question.' });
      return;
    }

    const admin = getSupabaseAdmin()!;
    const { question, documentCategory } = parsed.data;

    // Fetch recent user conversation turns from PostgreSQL
    const { data: prevRows, error: historyError } = await admin
      .from('study_chat_history')
      .select('role, content')
      .eq('user_id', req.user!.id)
      .order('created_at', { ascending: false })
      .limit(8);
    if (historyError) {
      res.status(500).json({ error: `Could not load your study chat history: ${historyError.message}` });
      return;
    }

    const history = (prevRows ?? [])
      .reverse()
      .map((r) => ({ role: r.role as 'user' | 'assistant', content: r.content }));

    // Save user prompt
    const { error: promptSaveError } = await admin.from('study_chat_history').insert({
      user_id: req.user!.id,
      role: 'user',
      content: question.trim(),
    });
    if (promptSaveError) {
      res.status(500).json({ error: `Could not save your question: ${promptSaveError.message}` });
      return;
    }

    const ragResult = await runHybridRagQuery({
      user: req.user!,
      question: question.trim(),
      history,
      documentCategory: documentCategory ?? 'all',
    });

    // Persist grounded assistant response + source citations
    const { data: savedReply, error: replySaveError } = await admin
      .from('study_chat_history')
      .insert({
        user_id: req.user!.id,
        role: 'assistant',
        content: ragResult.answer,
        intent: ragResult.intent,
        citations: ragResult.citations,
        used_db_context: ragResult.usedDbContext,
      })
      .select('*')
      .single();
    if (replySaveError || !savedReply) {
      res.status(500).json({
        error: `Your response was generated but could not be saved to chat history: ${replySaveError?.message || 'No saved response was returned.'}`,
      });
      return;
    }

    res.json({ message: savedReply });
  } catch (err) {
    const mapped = mapGeminiError(err);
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
    .is('subject_id', null)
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
      topics: z.array(z.string().max(120)).optional(),
      difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
      questionCount: z.number().int().min(3).max(15).optional(),
      questionTypes: z.array(z.enum(['MCQ', 'True/False', 'Short Answer'])).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid test configuration.' });
      return;
    }

    const test = await generateRagPracticeTest({
      user: req.user!,
      topics: (parsed.data.topics ?? []).map((t) => t.trim()).filter(Boolean),
      difficulty: parsed.data.difficulty ?? 'Medium',
      questionCount: parsed.data.questionCount ?? 5,
      questionTypes: parsed.data.questionTypes?.length ? parsed.data.questionTypes : ['MCQ'],
    });

    res.status(201).json({ test });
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

aiRouter.post('/tests/:id/submit', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const answers = (req.body.answers ?? {}) as Record<string, string | number>;
    const admin = getSupabaseAdmin()!;

    const { data: test, error } = await admin
      .from('test_history')
      .select('*')
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id)
      .is('subject_id', null)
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
