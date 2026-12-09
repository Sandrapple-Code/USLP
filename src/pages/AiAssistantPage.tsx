import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Bot,
  FileText,
  Search,
  Send,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/apiClient';
import type { ChatHistoryMessage, SemanticSearchHit } from '../types/platform';
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  SelectField,
  StatusText,
} from '../components/ui/Primitives';
import { SemanticSearchPanel } from '../components/search/SemanticSearchPanel';

const QUICK_PROMPTS = [
  'Summarize my current attendance and flag any subject below 75%.',
  'What are my internal marks and SGPA/CGPA progress so far?',
  'Explain the key concepts covered in my course lecture transcripts and notes.',
  'List the most frequently tested questions from past PYQ papers for this subject.',
];

export function AiAssistantPage() {
  const { user, structure, showToast, navigate } = useAuth();
  const hasLinkedAcademicProfile = Boolean(user?.studentId);
  const quickPrompts = hasLinkedAcademicProfile ? QUICK_PROMPTS : QUICK_PROMPTS.slice(2);
  const [messages, setMessages] = useState<ChatHistoryMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [input, setInput] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [documentCategory, setDocumentCategory] = useState<
    'all' | 'lecture_transcript' | 'lms_material' | 'pyq_paper' | 'academic_document'
  >('all');
  const [sending, setSending] = useState(false);
  const [mode, setMode] = useState<'chat' | 'search'>('chat');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await apiRequest<{ messages: ChatHistoryMessage[] }>('/api/ai/chat-history');
      setMessages(res.messages);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load chat history.', 'error');
    } finally {
      setLoadingHistory(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendQuestion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const optimisticUserMsg: ChatHistoryMessage = {
      id: `local-${Date.now()}`,
      role: 'user',
      content: trimmed,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await apiRequest<{ message: ChatHistoryMessage }>('/api/ai/chat', {
        method: 'POST',
        body: {
          question: trimmed,
          subjectId: subjectId || null,
          documentCategory,
        },
      });
      setMessages((prev) => [...prev, res.message]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI query failed.', 'error');
    } finally {
      setSending(false);
    }
  };

  const clearHistory = async () => {
    try {
      await apiRequest('/api/ai/chat-history', { method: 'DELETE' });
      setMessages([]);
      showToast('Chat history cleared.', 'neutral');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to clear chat history.', 'error');
    }
  };

  const handleAskFromHit = (hit: SemanticSearchHit) => {
    setMode('chat');
    if (hit.subjectId) setSubjectId(hit.subjectId);
    setInput(
      `Explain "${hit.topic}" from ${hit.sourceFilename}${hit.timestampLabel ? ` around ${hit.timestampLabel}` : ''}.`
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="MIT Manipal · Academic Support"
        title="AI Study Assistant"
        subtitle={
          hasLinkedAcademicProfile
            ? 'Ask about your personal academic records, or search course materials, recorded lectures, and past question papers with source citations.'
            : 'Ask about published course materials, recorded lectures, and past question papers. Private academic records are not available until your student profile is linked.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#EFE6D8] border border-[#E8DFCF]">
              <button
                type="button"
                onClick={() => setMode('chat')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  mode === 'chat'
                    ? 'bg-[#FFFCF7] text-[#303030] shadow-xs'
                    : 'text-[#6B6358] hover:text-[#303030]'
                }`}
              >
                <Bot className="w-3.5 h-3.5 text-[#C96B25]" />
                <span>AI Chat</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('search')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                  mode === 'search'
                    ? 'bg-[#FFFCF7] text-[#303030] shadow-xs'
                    : 'text-[#6B6358] hover:text-[#303030]'
                }`}
              >
                <Search className="w-3.5 h-3.5 text-[#C96B25]" />
                <span>Semantic Search</span>
              </button>
            </div>

            {mode === 'chat' && messages.length > 0 && (
              <Button variant="secondary" onClick={() => void clearHistory()}>
                <Trash2 className="w-4 h-4 text-[#C0453A]" />
                <span>Clear History</span>
              </Button>
            )}
          </div>
        }
      />

      {mode === 'search' ? (
        <SemanticSearchPanel
          defaultSubjectId={subjectId}
          onAskAi={handleAskFromHit}
        />
      ) : (
        <>

      {/* Retrieval Scope Controls */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end">
          <SelectField
            id="rag-sub-filter"
            label="Filter by Subject"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
          >
            <option value="">All Authorized Subjects</option>
            {structure.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </SelectField>
          <SelectField
            id="rag-cat-filter"
            label="Knowledge Source Filter"
            value={documentCategory}
            onChange={(e) =>
              setDocumentCategory(
                e.target.value as
                  | 'all'
                  | 'lecture_transcript'
                  | 'lms_material'
                  | 'pyq_paper'
                  | 'academic_document'
              )
            }
          >
            <option value="all">All Course Sources (Notes, Lectures &amp; PYQs)</option>
            <option value="lms_material">LMS Course Materials &amp; PDFs Only</option>
            <option value="lecture_transcript">Recorded Lecture Transcripts Only</option>
            <option value="pyq_paper">Previous Year Question Papers Only</option>
          </SelectField>
          <div className="flex items-center gap-2 pb-2">
            <StatusText
              tone="success"
              label={
                user?.role === 'student'
                  ? hasLinkedAcademicProfile
                    ? 'Scoped to your private records & enrolled subjects'
                    : 'Published learning resources only; no private academic records'
                  : 'Scoped to your assigned courses'
              }
            />
          </div>
        </div>
      </Card>

      {/* Chat Workspace */}
      <Card className="flex flex-col h-[620px] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-[#FDF9F2]/60">
          {loadingHistory ? (
            <p className="text-xs text-[#6B6358]">Loading conversation history...</p>
          ) : messages.length === 0 ? (
            <div className="py-8 space-y-6">
              <EmptyState
                title="Ask a Question About Your Courses or Records"
                description="Answers are drawn directly from your academic records, course materials, recorded lecture transcripts, and past question papers with source citations."
              />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-w-3xl mx-auto">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendQuestion(prompt)}
                    className="text-left rounded-xl bg-[#FFFCF7] border border-[#E8DFCF] hover:border-[#E78733] p-3.5 text-xs text-[#303030] font-medium transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#C96B25] mb-1.5" />
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-3xl rounded-2xl px-4 py-3.5 space-y-3 ${
                      isUser
                        ? 'bg-[#B95A16] text-[#FFFCF7]'
                        : 'bg-[#FFFCF7] border border-[#E8DFCF] text-[#303030]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 text-[11px]">
                      <span className={`font-bold flex items-center gap-1.5 ${isUser ? 'text-[#F8DFCA]' : 'text-[#A85314]'}`}>
                        {!isUser && <Bot className="w-3.5 h-3.5" />}
                        {isUser ? 'You' : 'MIT Academic AI'}
                      </span>
                      {!isUser && msg.used_db_context && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2B6B41]">
                          <BookOpen className="w-3 h-3" />
                          <span>Academic records referenced</span>
                        </span>
                      )}
                    </div>

                    <div className="text-sm whitespace-pre-wrap leading-relaxed">
                      {msg.content}
                    </div>

                    {/* Source Citations */}
                    {!isUser && Array.isArray(msg.citations) && msg.citations.length > 0 && (
                      <div className="pt-2.5 border-t border-[#EFE6D8] space-y-2">
                        <p className="text-[11px] font-bold text-[#6B6358] uppercase tracking-wider">
                          Referenced Course Sources ({msg.citations.length})
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {msg.citations.map((c, idx) => {
                            const targetRoute =
                              c.documentType === 'lecture_transcript'
                                ? 'lectures'
                                : c.documentType === 'pyq_paper'
                                  ? 'pyqs'
                                  : 'lms';
                            const targetLabel =
                              c.documentType === 'lecture_transcript'
                                ? 'Open Lectures'
                                : c.documentType === 'pyq_paper'
                                  ? 'Open PYQs'
                                  : 'Open LMS';
                            return (
                              <div
                                key={`${c.documentId}-${idx}`}
                                className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-2.5 text-xs space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-[#303030] truncate flex items-center gap-1.5">
                                    {c.documentType === 'lecture_transcript' ? (
                                      <Video className="w-3.5 h-3.5 text-[#C96B25] shrink-0" />
                                    ) : (
                                      <FileText className="w-3.5 h-3.5 text-[#C96B25] shrink-0" />
                                    )}
                                    <span className="truncate">{c.sourceFilename}</span>
                                  </span>
                                  <span className="text-[10px] font-semibold text-[#6B6358] tabular-nums shrink-0">
                                    {Math.round((c.similarity ?? 0) * 100)}%
                                  </span>
                                </div>
                                <div className="text-[11px] text-[#A85314] font-semibold">
                                  {c.topic}
                                  {c.timestampLabel ? ` · Timestamp [${c.timestampLabel}]` : ''}
                                </div>
                                <p className="text-[11px] text-[#6B6358] line-clamp-2">{c.snippet}</p>
                                <div className="pt-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => navigate(targetRoute)}
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B95A16] hover:text-[#9C4810] cursor-pointer"
                                  >
                                    <span>{targetLabel}</span>
                                    <ArrowUpRight className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-[#FFFCF7] border border-[#E8DFCF] px-4 py-3 text-xs text-[#6B6358] flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#C96B25] animate-pulse" />
                <span>Searching your academic records and course materials...</span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion(input);
          }}
          className="p-4 bg-[#FFFCF7] border-t border-[#E8DFCF] flex items-center gap-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your attendance, marks, lecture concepts, or PYQs..."
            className="flex-1 min-h-[44px] rounded-xl bg-[#FDF9F2] border border-[#DDD1BE] px-4 text-sm text-[#303030] focus:border-[#E78733]"
          />
          <Button type="submit" disabled={sending || !input.trim()}>
            <Send className="w-4 h-4" />
            <span>Send</span>
          </Button>
        </form>
      </Card>
        </>
      )}
    </div>
  );
}
