import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Loader2,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { SUBJECT_TOPICS_MAP, formatDuration } from '../data/mockAcademicData';
import type { GeneratedTest } from '../types/academic';
import {
  Button,
  Card,
  PageHeader,
  ProgressRing,
  SelectField,
  StatusText,
} from '../components/ui/Primitives';

const SUBJECT_LIST = [
  { code: 'CSE 3153', name: 'Operating Systems' },
  { code: 'CSE 3152', name: 'Computer Networks' },
  { code: 'CSE 3151', name: 'Compiler Design' },
  { code: 'CSE 3154', name: 'Software Engineering' },
  { code: 'HUM 3051', name: 'Engineering Economics & Financial Management' },
  { code: 'MAT 2101', name: 'Engineering Mathematics III' },
];

export function TestGeneratorPage() {
  const { testHistory, recordTestAttempt } = useAcademic();

  const [subjectCode, setSubjectCode] = useState('CSE 3153');
  const [selectedTopics, setSelectedTopics] = useState<string[]>([
    SUBJECT_TOPICS_MAP['CSE 3153'][2],
    SUBJECT_TOPICS_MAP['CSE 3153'][3],
  ]);
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [questionCount, setQuestionCount] = useState<number>(5);

  const [stage, setStage] = useState<'configure' | 'taking' | 'results'>('configure');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeTest, setActiveTest] = useState<GeneratedTest | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [elapsedSec, setElapsedSec] = useState(0);

  const availableTopics = SUBJECT_TOPICS_MAP[subjectCode] ?? [];
  const selectedSubjectObj =
    SUBJECT_LIST.find((s) => s.code === subjectCode) ?? SUBJECT_LIST[0];

  // Elapsed timer while attempting test
  useEffect(() => {
    if (stage !== 'taking') return;
    const interval = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [stage]);

  const handleSubjectChange = (nextCode: string) => {
    setSubjectCode(nextCode);
    const topics = SUBJECT_TOPICS_MAP[nextCode] ?? [];
    setSelectedTopics(topics.slice(0, 2));
  };

  const toggleTopic = (topic: string) => {
    setSelectedTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  };

  const handleGenerateTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setGenerating(true);

    try {
      const response = await fetch('/api/ai/generate-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectCode: selectedSubjectObj.code,
          subjectName: selectedSubjectObj.name,
          topics: selectedTopics.length > 0 ? selectedTopics : availableTopics.slice(0, 3),
          difficulty,
          questionCount,
        }),
      });

      const data = (await response.json()) as GeneratedTest & { error?: string };
      if (!response.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error(data.error || 'Could not generate practice test. Please try again.');
      }

      setActiveTest(data);
      setAnswers({});
      setFlagged({});
      setCurrentIdx(0);
      setElapsedSec(0);
      setStage('taking');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate test right now. Please retry.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitTest = () => {
    if (!activeTest) return;
    const total = activeTest.questions.length;
    const score = activeTest.questions.reduce(
      (acc, q) => acc + (answers[q.id] === q.correctIndex ? 1 : 0),
      0
    );
    const percentage = Math.round((score / Math.max(1, total)) * 100);
    recordTestAttempt({
      title: activeTest.title,
      subjectCode: activeTest.subjectCode,
      difficulty: activeTest.difficulty,
      score,
      total,
      percentage,
    });
    setStage('results');
  };

  const resultMetrics = useMemo(() => {
    if (!activeTest) return null;
    const total = activeTest.questions.length;
    let correct = 0;
    const topicStats: Record<string, { topic: string; correct: number; total: number }> = {};

    activeTest.questions.forEach((q) => {
      const isRight = answers[q.id] === q.correctIndex;
      if (isRight) correct += 1;
      if (!topicStats[q.topic]) {
        topicStats[q.topic] = { topic: q.topic, correct: 0, total: 0 };
      }
      topicStats[q.topic].total += 1;
      if (isRight) topicStats[q.topic].correct += 1;
    });

    const topicChart = Object.values(topicStats).map((t) => ({
      topic: t.topic.length > 22 ? `${t.topic.slice(0, 22)}…` : t.topic,
      accuracy: Math.round((t.correct / Math.max(1, t.total)) * 100),
    }));

    return {
      correct,
      total,
      percentage: Math.round((correct / Math.max(1, total)) * 100),
      topicChart,
    };
  }, [activeTest, answers]);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Study Intelligence · MIT Manipal Exam Prep"
        title="Practice Test Generator"
        subtitle="Build MIT Manipal syllabus-calibrated MCQ tests by subject, topics, and difficulty with instant score feedback"
        actions={
          stage !== 'configure' ? (
            <Button variant="secondary" onClick={() => setStage('configure')}>
              <RotateCcw className="w-4 h-4" />
              <span>Configure New Test</span>
            </Button>
          ) : undefined
        }
      />

      {stage === 'configure' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <Card className="p-6 xl:col-span-8">
            <form onSubmit={handleGenerateTest} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SelectField
                  id="tg-subject"
                  label="Select Subject"
                  value={subjectCode}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                >
                  {SUBJECT_LIST.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.code} · {s.name}
                    </option>
                  ))}
                </SelectField>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[#2B2B2B]">Difficulty Level</span>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#EFE6D8] border border-[#E8DFCF]">
                    {(['Easy', 'Medium', 'Hard'] as const).map((diff) => (
                      <button
                        key={diff}
                        type="button"
                        onClick={() => setDifficulty(diff)}
                        className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          difficulty === diff
                            ? 'bg-[#FFFCF7] text-[#2B2B2B] shadow-xs'
                            : 'text-[#6B6358] hover:text-[#2B2B2B]'
                        }`}
                      >
                        {diff}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Topics Selection */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[#2B2B2B]">
                    Choose Topics ({selectedTopics.length} selected)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedTopics(
                        selectedTopics.length === availableTopics.length ? [] : [...availableTopics]
                      )
                    }
                    className="text-xs font-semibold text-[#A85314] hover:text-[#C96B25] cursor-pointer"
                  >
                    {selectedTopics.length === availableTopics.length
                      ? 'Clear selection'
                      : 'Select all'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {availableTopics.map((topic) => {
                    const active = selectedTopics.includes(topic);
                    return (
                      <button
                        key={topic}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleTopic(topic)}
                        className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#E78733]/18 border-[#E78733] text-[#A85314]'
                            : 'bg-[#F7F1E7] border-[#E8DFCF] text-[#6B6358] hover:text-[#2B2B2B]'
                        }`}
                      >
                        {topic}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Question Count */}
              <div>
                <span className="block text-xs font-semibold text-[#2B2B2B] mb-2">
                  Number of Questions
                </span>
                <div className="flex flex-wrap gap-2">
                  {[5, 8, 10, 12].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setQuestionCount(count)}
                      className={`min-h-[44px] min-w-[68px] px-4 rounded-xl text-sm font-semibold tabular-nums border transition-colors cursor-pointer ${
                        questionCount === count
                          ? 'bg-[#B95A16] border-[#B95A16] text-[#FFFCF7] shadow-xs'
                          : 'bg-[#FFFCF7] border-[#DDD1BE] text-[#2B2B2B] hover:bg-[#F2E9DB]'
                      }`}
                    >
                      {count} Qs
                    </button>
                  ))}
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#C0453A]/10 border border-[#C0453A]/30 p-4 flex items-start gap-2.5 text-sm text-[#A6352B]"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#E8DFCF]">
                <span className="text-xs text-[#6B6358] tabular-nums">
                  Estimated duration: ~{Math.max(10, questionCount * 2)} mins · {difficulty}{' '}
                  difficulty
                </span>
                <Button type="submit" disabled={generating}>
                  {generating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Generating MIT Practice Test...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>Generate & Start Test</span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          </Card>

          {/* Recent Practice Attempts */}
          <Card className="p-6 xl:col-span-4">
            <h2 className="text-base font-bold text-[#2B2B2B] mb-4">Recent Practice Attempts</h2>
            <div className="divide-y divide-[#E8DFCF]">
              {testHistory.map((item) => (
                <div key={item.id} className="py-3.5 first:pt-1 last:pb-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-[#6B6358]">
                      {item.subjectCode} · {item.difficulty} · {item.completedAt}
                    </div>
                    <p className="mt-0.5 text-sm font-semibold text-[#2B2B2B] truncate">
                      {item.title}
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-sm font-bold text-[#2B2B2B]">
                      {item.score}/{item.total}
                    </div>
                    <StatusText
                      tone={item.percentage >= 75 ? 'success' : item.percentage >= 50 ? 'warning' : 'error'}
                      label={`${item.percentage}%`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {stage === 'taking' && activeTest && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Active Question Card */}
          <Card className="p-6 xl:col-span-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E8DFCF]">
              <div>
                <div className="text-xs text-[#6B6358]">
                  {activeTest.subjectCode} · {activeTest.difficulty} ·{' '}
                  {activeTest.questions[currentIdx].topic}
                </div>
                <h2 className="mt-1 text-base font-bold text-[#2B2B2B]">{activeTest.title}</h2>
              </div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#2B2B2B] tabular-nums">
                <Clock className="w-4 h-4 text-[#C96B25]" />
                <span>{formatDuration(elapsedSec)}</span>
              </div>
            </div>

            {(() => {
              const q = activeTest.questions[currentIdx];
              const selectedOpt = answers[q.id];
              const isFlagged = Boolean(flagged[q.id]);
              return (
                <div className="space-y-5">
                  <div className="flex items-start justify-between gap-4">
                    <p className="text-base font-semibold text-[#2B2B2B] leading-relaxed">
                      <span className="text-[#A85314] tabular-nums mr-2">
                        Q{currentIdx + 1}.
                      </span>
                      {q.prompt}
                    </p>
                    <button
                      type="button"
                      onClick={() => setFlagged((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                      aria-pressed={isFlagged}
                      className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 border cursor-pointer ${
                        isFlagged
                          ? 'bg-[#D9A441]/15 border-[#D9A441] text-[#8F6414]'
                          : 'bg-[#FFFCF7] border-[#E8DFCF] text-[#6B6358] hover:text-[#2B2B2B]'
                      }`}
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>{isFlagged ? 'Flagged' : 'Flag'}</span>
                    </button>
                  </div>

                  <div className="space-y-3" role="radiogroup" aria-label={`Options for question ${currentIdx + 1}`}>
                    {q.options.map((opt, oi) => {
                      const picked = selectedOpt === oi;
                      const letter = String.fromCharCode(65 + oi);
                      return (
                        <button
                          key={oi}
                          type="button"
                          role="radio"
                          aria-checked={picked}
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                          className={`w-full min-h-[52px] px-4 py-3 rounded-xl border text-left text-sm flex items-start gap-3 transition-colors cursor-pointer ${
                            picked
                              ? 'bg-[#E78733]/15 border-[#E78733] text-[#2B2B2B] font-semibold'
                              : 'bg-[#FFFCF7] border-[#E8DFCF] text-[#2B2B2B] hover:bg-[#F7F1E7]'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                              picked
                                ? 'bg-[#B95A16] text-[#FFFCF7]'
                                : 'bg-[#EFE6D8] text-[#6B6358]'
                            }`}
                          >
                            {letter}
                          </span>
                          <span className="leading-relaxed">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <div className="pt-4 border-t border-[#E8DFCF] flex items-center justify-between gap-3">
              <Button
                variant="secondary"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous</span>
              </Button>

              {currentIdx < activeTest.questions.length - 1 ? (
                <Button onClick={() => setCurrentIdx((i) => i + 1)}>
                  <span>Next Question</span>
                  <ChevronRight className="w-4 h-4" />
                </Button>
              ) : (
                <Button onClick={handleSubmitTest}>Submit Practice Test</Button>
              )}
            </div>
          </Card>

          {/* Question Navigator */}
          <Card className="p-6 xl:col-span-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#2B2B2B]">Question Palette</h3>
              <span className="text-xs text-[#6B6358] tabular-nums">
                {Object.keys(answers).length} / {activeTest.questions.length} answered
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {activeTest.questions.map((q, idx) => {
                const answered = answers[q.id] !== undefined;
                const isCurrent = idx === currentIdx;
                const isFlag = flagged[q.id];
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`min-h-[44px] rounded-xl text-sm font-semibold tabular-nums border transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#B95A16] border-[#9E4A10] text-[#FFFCF7] shadow-xs'
                        : isFlag
                        ? 'bg-[#D9A441]/20 border-[#D9A441] text-[#8F6414]'
                        : answered
                        ? 'bg-[#3E8E5A]/15 border-[#3E8E5A]/40 text-[#2D6E44]'
                        : 'bg-[#F7F1E7] border-[#E8DFCF] text-[#6B6358]'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <Button variant="secondary" className="w-full" onClick={handleSubmitTest}>
              Finish & Grade Now
            </Button>
          </Card>
        </div>
      )}

      {stage === 'results' && activeTest && resultMetrics && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <Card className="p-6 xl:col-span-5 flex flex-col sm:flex-row items-center gap-6">
              <ProgressRing
                percentage={resultMetrics.percentage}
                size={112}
                strokeWidth={9}
                color={
                  resultMetrics.percentage >= 75
                    ? '#3E8E5A'
                    : resultMetrics.percentage >= 50
                    ? '#E78733'
                    : '#C0453A'
                }
                label={`${resultMetrics.percentage}%`}
                sublabel="Score"
              />
              <div>
                <div className="text-xs font-semibold text-[#A85314]">
                  {activeTest.subjectCode} · {activeTest.difficulty}
                </div>
                <h2 className="mt-1 text-xl font-bold text-[#2B2B2B] tabular-nums">
                  {resultMetrics.correct} of {resultMetrics.total} Correct
                </h2>
                <p className="mt-1.5 text-sm text-[#6B6358]">
                  Completed in {formatDuration(elapsedSec)}. Review detailed explanations below to
                  close syllabus gaps before exams.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setAnswers({});
                      setFlagged({});
                      setCurrentIdx(0);
                      setElapsedSec(0);
                      setStage('taking');
                    }}
                  >
                    Retake Test
                  </Button>
                  <Button onClick={() => setStage('configure')}>New Test</Button>
                </div>
              </div>
            </Card>

            <Card className="p-6 xl:col-span-7">
              <h2 className="text-base font-bold text-[#2B2B2B] mb-1">Topic-Wise Accuracy</h2>
              <p className="text-xs text-[#6B6358] mb-4">
                Identify which syllabus areas need Impartus or PYQ revision
              </p>
              <div className="h-[190px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={resultMetrics.topicChart}
                    margin={{ top: 6, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid stroke="#E8DFCF" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="topic" tick={{ fill: '#6B6358', fontSize: 11 }} axisLine={{ stroke: '#E8DFCF' }} tickLine={false} />
                    <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fill: '#6B6358', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFCF7',
                        borderColor: '#E8DFCF',
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                      formatter={(v) => [`${v ?? 0}%`, 'Accuracy']}
                    />
                    <Bar dataKey="accuracy" fill="#E78733" radius={[8, 8, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Per-Question Answer Review */}
          <Card className="p-6">
            <h2 className="text-base font-bold text-[#2B2B2B] mb-4">
              Question-by-Question Review & Explanations
            </h2>
            <div className="divide-y divide-[#E8DFCF]">
              {activeTest.questions.map((q, idx) => {
                const chosen = answers[q.id];
                const isCorrect = chosen === q.correctIndex;
                return (
                  <div key={q.id} className="py-5 first:pt-1 last:pb-0 space-y-2.5">
                    <div className="flex items-start justify-between gap-4">
                      <p className="text-sm font-bold text-[#2B2B2B] leading-relaxed">
                        <span className="text-[#A85314] tabular-nums mr-1.5">Q{idx + 1}.</span>
                        {q.prompt}
                      </p>
                      <span className="shrink-0 flex items-center gap-1 text-xs font-semibold">
                        {isCorrect ? (
                          <span className="inline-flex items-center gap-1 text-[#2D6E44]">
                            <CheckCircle2 className="w-4 h-4 text-[#3E8E5A]" />
                            Correct
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#A6352B]">
                            <XCircle className="w-4 h-4 text-[#C0453A]" />
                            {chosen === undefined ? 'Unanswered' : 'Incorrect'}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="text-xs text-[#6B6358] space-y-1">
                      {chosen !== undefined && !isCorrect && (
                        <p className="text-[#A6352B]">
                          Your answer: {q.options[chosen]}
                        </p>
                      )}
                      <p className="text-[#2D6E44] font-medium">
                        Correct answer: {q.options[q.correctIndex]}
                      </p>
                    </div>
                    <p className="text-xs text-[#2B2B2B] bg-[#F7F1E7] rounded-xl p-3 leading-relaxed">
                      <strong className="font-semibold">Explanation: </strong>
                      {q.explanation}
                    </p>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
