import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Bot,
  CheckSquare,
  Loader2,
  RotateCcw,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import { Button, Card, OFFICIAL_MAHE_CREST_LOGO, PageHeader } from '../components/ui/Primitives';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  usedMaterials?: string[];
}

const SUGGESTED_PROMPTS = [
  'Walk through Banker’s Safety Algorithm step-by-step for a CSE 3153 End-Sem numerical.',
  'Compare TCP Tahoe vs TCP Reno when 3 duplicate ACKs arrive (CSE 3152).',
  'Why can merging LR(0) cores in LALR(1) create reduce-reduce but never shift-reduce conflicts?',
  'Summarize Effective Access Time (EAT) with TLB and page faults using a quick example.',
];

function renderFormattedText(text: string) {
  const blocks = text.split(/\n{2,}/);
  return blocks.map((block, bi) => {
    const lines = block.split('\n');
    const isBulletList = lines.every((l) => /^\s*[-*•]\s+/.test(l) || l.trim() === '');

    if (isBulletList) {
      return (
        <ul key={bi} className="list-disc pl-5 space-y-1.5 my-2">
          {lines
            .filter((l) => l.trim().length > 0)
            .map((line, li) => (
              <li key={li}>{renderInlineFormatting(line.replace(/^\s*[-*•]\s+/, ''))}</li>
            ))}
        </ul>
      );
    }

    return (
      <div key={bi} className="space-y-1.5 my-2 first:mt-0 last:mb-0">
        {lines.map((line, li) => {
          if (/^#{1,3}\s+/.test(line)) {
            return (
              <h4 key={li} className="font-[Montserrat] font-bold text-sm text-[#2B2B2B] pt-1">
                {line.replace(/^#{1,3}\s+/, '')}
              </h4>
            );
          }
          return (
            <p key={li} className="leading-relaxed">
              {renderInlineFormatting(line)}
            </p>
          );
        })}
      </div>
    );
  });
}

function renderInlineFormatting(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[#2B2B2B]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#EFE6D8] text-[#2B2B2B] text-[13px] font-mono"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function AiAssistantPage() {
  const { studyMaterials, toggleStudyMaterial, profile } = useAcademic();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      role: 'assistant',
      content:
        'Hello Aarav. I am grounded in your pinned MIT Manipal course notes on the right panel — including current Semester 5 subjects and your archived Semester 1–4 materials. Toggle any semester’s notes to explain concepts, solve numericals, or drill exam topics.',
      timestamp: 'Ready',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<string | null>(null);
  const [materialSemFilter, setMaterialSemFilter] = useState<string>('all');

  const bottomRef = useRef<HTMLDivElement>(null);

  const activeMaterials = studyMaterials.filter((m) => m.enabled);
  const visibleMaterials =
    materialSemFilter === 'all'
      ? studyMaterials
      : studyMaterials.filter((m) => String(m.semester) === materialSemFilter);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || loading) return;

    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content,
      timestamp: nowLabel,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setErrorMsg(null);
    setLastPrompt(content);
    setLoading(true);

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory
            .filter((m) => m.id !== 'welcome-1')
            .map((m) => ({ role: m.role, content: m.content })),
          materials: activeMaterials.map((m) => ({
            courseCode: m.courseCode,
            title: m.title,
            type: m.type,
            excerpt: m.excerpt,
          })),
          studentContext: `${profile.name} (${profile.subtitle})`,
        }),
      });

      const data = (await response.json()) as {
        reply?: string;
        usedMaterials?: string[];
        error?: string;
      };

      if (!response.ok || !data.reply) {
        throw new Error(data.error || 'Could not generate a response from the AI Study Assistant.');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply!,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          usedMaterials: data.usedMaterials,
        },
      ]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to contact the AI study service. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleClearChat = () => {
    setMessages([
      {
        id: 'welcome-1',
        role: 'assistant',
        content:
          'Conversation cleared. Select the course materials you want referenced on the right panel and ask any MIT Manipal coursework question.',
        timestamp: 'Ready',
      },
    ]);
    setErrorMsg(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Study Intelligence · Grounded in MIT Manipal Coursework"
        title="AI Study Assistant"
        subtitle="Ask subject-specific questions grounded in your pinned MIT Manipal lecture notes and syllabus units"
        actions={
          <Button variant="secondary" onClick={handleClearChat}>
            <Trash2 className="w-4 h-4" />
            <span>New Session</span>
          </Button>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Chat Panel */}
        <Card className="xl:col-span-8 flex flex-col min-h-[600px] max-h-[76vh] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E8DFCF] bg-[#FDF9F2] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFFCF7] border border-[#E8DFCF] p-1 flex items-center justify-center shrink-0">
                <img
                  src={OFFICIAL_MAHE_CREST_LOGO}
                  alt="MIT Manipal Crest"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 object-contain mix-blend-multiply"
                />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#2B2B2B]">MIT Syllabus Tutor</h2>
                <p className="text-xs text-[#6B6358] tabular-nums">
                  {activeMaterials.length} course material{activeMaterials.length === 1 ? '' : 's'}{' '}
                  in active context
                </p>
              </div>
            </div>
          </div>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3.5 text-sm ${
                      isUser
                        ? 'bg-[#B95A16] text-[#FFFCF7] font-medium shadow-xs'
                        : 'bg-[#F7F1E7] border border-[#E8DFCF] text-[#2B2B2B]'
                    }`}
                  >
                    {isUser ? (
                      <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      renderFormattedText(msg.content)
                    )}
                  </div>
                  <div className="mt-1.5 px-1 text-[11px] text-[#6B6358] flex flex-wrap items-center gap-2 tabular-nums">
                    <span>{isUser ? 'You' : 'MIT Study Assistant'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{msg.timestamp}</span>
                    {msg.usedMaterials && msg.usedMaterials.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Grounded in {msg.usedMaterials.length} pinned files</span>
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="flex items-center gap-2.5 text-sm text-[#6B6358] px-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#C96B25]" />
                <span>Reviewing your pinned MIT course notes...</span>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl bg-[#C0453A]/10 border border-[#C0453A]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-sm text-[#A6352B]">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
                {lastPrompt && (
                  <Button
                    variant="secondary"
                    className="text-xs px-3"
                    onClick={() => sendMessage(lastPrompt)}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </Button>
                )}
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Suggested Prompts */}
          {messages.length <= 2 && (
            <div className="px-6 pb-3 flex flex-wrap gap-2">
              {SUGGESTED_PROMPTS.map((prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={loading}
                  onClick={() => sendMessage(prompt)}
                  className="text-left text-xs text-[#2B2B2B] bg-[#F7F1E7] border border-[#E8DFCF] hover:border-[#E78733] hover:text-[#A85314] rounded-xl px-3 py-2 min-h-[40px] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-4 border-t border-[#E8DFCF] bg-[#FFFCF7] flex items-end gap-3"
          >
            <div className="flex-1">
              <label htmlFor="ai-chat-input" className="sr-only">
                Ask a study question
              </label>
              <textarea
                id="ai-chat-input"
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Ask about Operating Systems, Computer Networks, Compiler Design, or paste an exam problem..."
                className="w-full rounded-xl bg-[#F7F1E7] border border-[#E8DFCF] px-4 py-2.5 text-sm text-[#2B2B2B] placeholder:text-[#6B6358] focus:bg-[#FFFCF7] focus:border-[#E78733] resize-none"
              />
            </div>
            <Button type="submit" disabled={loading || !input.trim()} aria-label="Send message">
              <Send className="w-4 h-4" />
              <span>Send</span>
            </Button>
          </form>
        </Card>

        {/* Course Materials Context Panel */}
        <Card className="p-6 xl:col-span-4">
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#C96B25]" />
              <h2 className="text-base font-bold text-[#2B2B2B]">Course Materials in Context</h2>
            </div>
            <span className="text-xs font-semibold text-[#A85314] tabular-nums">
              {activeMaterials.length} pinned
            </span>
          </div>
          <p className="text-xs text-[#6B6358] mb-3">
            Toggle handouts from current or past semesters (Sem 1–5) to ground AI answers.
          </p>

          <div
            role="group"
            aria-label="Filter materials by semester"
            className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EFE6D8] border border-[#E8DFCF] mb-4"
          >
            {[
              { value: 'all', label: 'All' },
              { value: '5', label: 'S5' },
              { value: '4', label: 'S4' },
              { value: '3', label: 'S3' },
              { value: '2', label: 'S2' },
              { value: '1', label: 'S1' },
            ].map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={materialSemFilter === opt.value}
                onClick={() => setMaterialSemFilter(opt.value)}
                className={`flex-1 min-h-[34px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  materialSemFilter === opt.value
                    ? 'bg-[#FFFCF7] text-[#2B2B2B] shadow-xs'
                    : 'text-[#6B6358] hover:text-[#2B2B2B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="divide-y divide-[#E8DFCF] max-h-[500px] overflow-y-auto pr-1">
            {visibleMaterials.map((mat) => (
              <button
                key={mat.id}
                type="button"
                role="checkbox"
                aria-checked={mat.enabled}
                onClick={() => toggleStudyMaterial(mat.id)}
                className="w-full text-left py-3.5 first:pt-1 last:pb-0 flex items-start gap-3 group cursor-pointer"
              >
                <span className="pt-0.5 shrink-0">
                  {mat.enabled ? (
                    <CheckSquare className="w-4 h-4 text-[#C96B25]" />
                  ) : (
                    <Square className="w-4 h-4 text-[#6B6358] group-hover:text-[#2B2B2B]" />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="text-xs text-[#6B6358] tabular-nums">
                    <span className="font-semibold text-[#A85314]">{mat.courseCode}</span>
                    <span aria-hidden="true"> · </span>
                    <span>Sem {mat.semester}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{mat.type}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{mat.pages} pp</span>
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-[#2B2B2B] leading-snug">
                    {mat.title}
                  </div>
                  <p className="mt-1 text-xs text-[#6B6358] line-clamp-2 leading-relaxed">
                    {mat.excerpt}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
