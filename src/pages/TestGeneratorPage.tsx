import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  History,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/apiClient';
import type { TestHistoryRecord } from '../types/platform';
import {
  Button,
  Card,
  EmptyState,
  InputField,
  PageHeader,
  SectionHeader,
  SelectField,
  StatusText,
} from '../components/ui/Primitives';

export function TestGeneratorPage() {
  const { structure, showToast } = useAuth();
  const [tests, setTests] = useState<TestHistoryRecord[]>([]);
  const [activeTest, setActiveTest] = useState<TestHistoryRecord | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | number>>({});
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Generator config
  const [subjectId, setSubjectId] = useState('');
  const [topicsInput, setTopicsInput] = useState('');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [questionCount, setQuestionCount] = useState('5');
  const [questionTypes, setQuestionTypes] = useState<Array<'MCQ' | 'True/False' | 'Short Answer'>>(['MCQ']);
  const [sourceTypes, setSourceTypes] = useState<Array<'lms_material' | 'lecture_transcript' | 'pyq_paper'>>([
    'lms_material',
    'lecture_transcript',
    'pyq_paper',
  ]);

  const loadTests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ tests: TestHistoryRecord[] }>('/api/ai/tests');
      setTests(res.tests);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load test history.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadTests();
  }, [loadTests]);

  const toggleQuestionType = (qt: 'MCQ' | 'True/False' | 'Short Answer') => {
    setQuestionTypes((prev) =>
      prev.includes(qt) ? (prev.length > 1 ? prev.filter((x) => x !== qt) : prev) : [...prev, qt]
    );
  };

  const toggleSourceType = (st: 'lms_material' | 'lecture_transcript' | 'pyq_paper') => {
    setSourceTypes((prev) =>
      prev.includes(st) ? (prev.length > 1 ? prev.filter((x) => x !== st) : prev) : [...prev, st]
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectId) {
      showToast('Select a subject first.', 'warning');
      return;
    }
    setGenerating(true);
    try {
      const topics = topicsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await apiRequest<{ test: TestHistoryRecord }>('/api/ai/tests/generate', {
        method: 'POST',
        body: {
          subjectId,
          topics,
          difficulty,
          questionCount: Number(questionCount),
          questionTypes,
          sourceTypes,
        },
      });
      setActiveTest(res.test);
      setAnswers({});
      setTests((prev) => [res.test, ...prev]);
      showToast('Practice test generated from your subject materials.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Test generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitAttempt = async () => {
    if (!activeTest) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{ test: TestHistoryRecord }>(
        `/api/ai/tests/${activeTest.id}/submit`,
        {
          method: 'POST',
          body: { answers },
        }
      );
      setActiveTest(res.test);
      setTests((prev) => prev.map((t) => (t.id === res.test.id ? res.test : t)));
      showToast(`Test graded: ${res.test.score}/${res.test.total_questions} (${res.test.percentage}%).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to score attempt.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="MIT Manipal · Exam Preparation"
        title="Practice Test Generator"
        subtitle="Generate MCQ, True/False, and Short Answer practice exams directly from your course notes, recorded lecture transcripts, and previous year question papers."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Generator Config + Previous Tests */}
        <div className="xl:col-span-4 space-y-6">
          <Card className="p-6">
            <SectionHeader title="Configure Practice Test" subtitle="Select a subject with uploaded course materials." />
            <form onSubmit={handleGenerate} className="space-y-4">
              <SelectField
                id="tg-sub"
                label="Subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                required
              >
                <option value="">Select Subject</option>
                {structure.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </SelectField>

              <InputField
                id="tg-topics"
                label="Focus Topics (Comma-Separated, Optional)"
                placeholder="e.g. Deadlocks, Paging, CPU Scheduling"
                value={topicsInput}
                onChange={(e) => setTopicsInput(e.target.value)}
              />

              <div className="grid grid-cols-2 gap-3">
                <SelectField
                  id="tg-diff"
                  label="Difficulty"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard')}
                >
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </SelectField>
                <InputField
                  id="tg-count"
                  label="Questions (3–15)"
                  type="number"
                  min={3}
                  max={15}
                  value={questionCount}
                  onChange={(e) => setQuestionCount(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[#303030] block">Question Formats</span>
                <div className="flex flex-wrap gap-2">
                  {(['MCQ', 'True/False', 'Short Answer'] as const).map((qt) => (
                    <button
                      key={qt}
                      type="button"
                      onClick={() => toggleQuestionType(qt)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                        questionTypes.includes(qt)
                          ? 'bg-[#F8DFCA] border-[#E78733] text-[#A85314]'
                          : 'bg-[#FDF9F2] border-[#DDD1BE] text-[#6B6358]'
                      }`}
                    >
                      {qt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[#303030] block">Study Sources</span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'lms_material', label: 'LMS Notes' },
                      { id: 'lecture_transcript', label: 'Lectures' },
                      { id: 'pyq_paper', label: 'PYQs' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleSourceType(st.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                        sourceTypes.includes(st.id)
                          ? 'bg-[#F8DFCA] border-[#E78733] text-[#A85314]'
                          : 'bg-[#FDF9F2] border-[#DDD1BE] text-[#6B6358]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <Button type="submit" disabled={generating} className="w-full">
                <Sparkles className="w-4 h-4" />
                <span>{generating ? 'Generating Practice Test...' : 'Generate Practice Test'}</span>
              </Button>
            </form>
          </Card>

          <Card className="p-6">
            <SectionHeader
              title="Previous Test History"
              subtitle="Your saved practice tests and scores."
              right={<History className="w-4 h-4 text-[#C96B25]" />}
            />
            {loading ? (
              <p className="text-xs text-[#6B6358]">Loading history...</p>
            ) : tests.length === 0 ? (
              <p className="text-xs text-[#6B6358]">No tests generated yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {tests.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setActiveTest(t);
                      setAnswers(t.user_answers ?? {});
                    }}
                    className={`w-full text-left rounded-xl p-3 border transition-colors cursor-pointer ${
                      activeTest?.id === t.id
                        ? 'bg-[#F8DFCA]/60 border-[#E78733]'
                        : 'bg-[#FDF9F2] border-[#E8DFCF] hover:border-[#D5C6AE]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#A85314]">{t.subject_code}</span>
                      <span className="font-semibold text-[#303030] tabular-nums">
                        {t.status === 'Completed' ? `${t.score}/${t.total_questions} (${t.percentage}%)` : 'In Progress'}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#303030] truncate mt-0.5">{t.title}</p>
                    <p className="text-[11px] text-[#6B6358]">
                      {t.difficulty} · {new Date(t.created_at).toLocaleDateString()}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right: Active Test Player / Results Review */}
        <div className="xl:col-span-8">
          <Card className="p-6">
            {!activeTest ? (
              <EmptyState
                title="Select or Generate a Practice Test"
                description="Choose a subject on the left to generate a new practice test from your course materials, or open a previous attempt to review explanations and citations."
              />
            ) : (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E8DFCF]">
                  <div>
                    <span className="text-xs font-bold text-[#A85314]">
                      {activeTest.subject_code} — {activeTest.subject_name} · {activeTest.difficulty}
                    </span>
                    <h2 className="text-lg font-bold text-[#303030] mt-0.5">{activeTest.title}</h2>
                  </div>
                  {activeTest.status === 'Completed' ? (
                    <div className="rounded-xl bg-[#EDF7F0] border border-[#C6E4CF] px-4 py-2 text-right">
                      <div className="text-xs font-semibold text-[#2B6B41]">Final Score</div>
                      <div className="text-lg font-bold text-[#2B6B41] tabular-nums">
                        {activeTest.score} / {activeTest.total_questions} ({activeTest.percentage}%)
                      </div>
                    </div>
                  ) : (
                    <StatusText tone="warning" label="Attempt in progress" />
                  )}
                </div>

                {/* Questions */}
                <div className="space-y-5">
                  {activeTest.questions.map((q, idx) => {
                    const isCompleted = activeTest.status === 'Completed';
                    const selected = answers[q.id];
                    const isCorrect =
                      isCompleted &&
                      q.questionType !== 'Short Answer' &&
                      q.correctIndex !== null &&
                      Number(selected) === q.correctIndex;

                    return (
                      <div key={q.id} className="rounded-2xl bg-[#FDF9F2] border border-[#E8DFCF] p-5 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="text-[11px] font-bold text-[#A85314]">
                              Q{idx + 1} · {q.questionType} · {q.topic}
                            </span>
                            <p className="text-sm font-semibold text-[#303030] mt-1 leading-relaxed">
                              {q.prompt}
                            </p>
                          </div>
                          {isCompleted && q.questionType !== 'Short Answer' && (
                            isCorrect ? (
                              <CheckCircle2 className="w-5 h-5 text-[#3E8E5A] shrink-0" />
                            ) : (
                              <XCircle className="w-5 h-5 text-[#C0453A] shrink-0" />
                            )
                          )}
                        </div>

                        {q.questionType === 'Short Answer' ? (
                          <textarea
                            rows={3}
                            disabled={isCompleted}
                            value={String(selected ?? '')}
                            onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                            placeholder="Write your concise answer here..."
                            className="w-full rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] p-3 text-sm text-[#303030]"
                          />
                        ) : (
                          <div className="space-y-2">
                            {q.options.map((opt, optIdx) => {
                              const picked = Number(selected) === optIdx;
                              const isRightOpt = isCompleted && q.correctIndex === optIdx;
                              return (
                                <button
                                  key={optIdx}
                                  type="button"
                                  disabled={isCompleted}
                                  onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                                  className={`w-full text-left rounded-xl px-4 py-2.5 text-sm border transition-colors ${
                                    isRightOpt
                                      ? 'bg-[#EDF7F0] border-[#3E8E5A] text-[#2B6B41] font-semibold'
                                      : picked
                                        ? 'bg-[#F8DFCA]/70 border-[#E78733] text-[#303030] font-semibold'
                                        : 'bg-[#FFFCF7] border-[#DDD1BE] text-[#303030] hover:border-[#C96B25]'
                                  } ${isCompleted ? 'cursor-default' : 'cursor-pointer'}`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {isCompleted && (
                          <div className="pt-3 border-t border-[#E8DFCF] text-xs space-y-1">
                            <p className="font-semibold text-[#2B6B41]">
                              Reference Answer: {q.correctAnswerText}
                            </p>
                            <p className="text-[#303030] leading-relaxed">{q.explanation}</p>
                            <p className="text-[11px] font-semibold text-[#A85314]">
                              Source Citation: {q.sourceCitation}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {activeTest.status !== 'Completed' && (
                  <div className="flex justify-end pt-2">
                    <Button disabled={submitting} onClick={() => void handleSubmitAttempt()}>
                      <ClipboardCheck className="w-4 h-4" />
                      <span>{submitting ? 'Scoring Attempt...' : 'Submit & Grade Practice Test'}</span>
                    </Button>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
