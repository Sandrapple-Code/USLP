import React, { useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  FileText,
  Play,
  Search,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/apiClient';
import type { AppRoute, SemanticSearchHit, SemanticSearchResponse } from '../../types/platform';
import { Button, Card, EmptyState, SelectField, StatusText } from '../ui/Primitives';

type SearchCategory =
  | 'all'
  | 'lecture_transcript'
  | 'lms_material'
  | 'pyq_paper'
  | 'academic_document';

interface SemanticSearchPanelProps {
  defaultCategory?: SearchCategory;
  hideCategoryFilter?: boolean;
  defaultSubjectId?: string;
  placeholder?: string;
  title?: string;
  subtitle?: string;
  compact?: boolean;
  onOpenLectureTimestamp?: (lectureId: string, timestampSec: number | null) => void;
  onAskAi?: (hit: SemanticSearchHit) => void;
}

const MATCH_BADGE: Record<SemanticSearchHit['matchSource'], { label: string; cls: string }> = {
  hybrid: {
    label: 'Semantic + Keyword',
    cls: 'bg-[#EEF6F0] text-[#2B6B41] border-[#CBE3D2]',
  },
  semantic: {
    label: 'Semantic Concept',
    cls: 'bg-[#FDF4E9] text-[#A85314] border-[#F0D4B2]',
  },
  keyword: {
    label: 'Exact Term',
    cls: 'bg-[#F4EFE6] text-[#6B6358] border-[#DDD1BE]',
  },
};

export function SemanticSearchPanel({
  defaultCategory = 'all',
  hideCategoryFilter = false,
  defaultSubjectId = '',
  placeholder = 'Search by concept, formula, or question (e.g. "how to prevent deadlocks in OS")...',
  title = 'Semantic Vector Search',
  subtitle = 'Searches inside indexed PDFs, lecture transcripts, and PYQ papers by meaning using Gemini embeddings and pgvector.',
  compact = false,
  onOpenLectureTimestamp,
  onAskAi,
}: SemanticSearchPanelProps) {
  const { structure, navigate, showToast } = useAuth();
  const [query, setQuery] = useState('');
  const [subjectId, setSubjectId] = useState(defaultSubjectId);
  const [category, setCategory] = useState<SearchCategory>(defaultCategory);
  const [loading, setLoading] = useState(false);
  const [searchedQuery, setSearchedQuery] = useState<string | null>(null);
  const [searchMode, setSearchMode] = useState<SemanticSearchResponse['searchMode'] | null>(null);
  const [results, setResults] = useState<SemanticSearchHit[]>([]);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      showToast('Enter at least 2 characters for semantic search.', 'warning');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<SemanticSearchResponse>('/api/ai/search', {
        method: 'POST',
        body: {
          query: trimmed,
          subjectId: subjectId || null,
          documentCategory: category,
          limit: 12,
        },
      });
      setResults(res.results);
      setSearchMode(res.searchMode);
      setSearchedQuery(res.query);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Semantic search failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const clearResults = () => {
    setQuery('');
    setResults([]);
    setSearchedQuery(null);
    setSearchMode(null);
  };

  const getTargetRoute = (docType: string): { route: AppRoute; label: string } => {
    if (docType === 'lecture_transcript') return { route: 'lectures', label: 'Open Lectures' };
    if (docType === 'pyq_paper') return { route: 'pyqs', label: 'Open PYQs' };
    return { route: 'lms', label: 'Open LMS' };
  };

  return (
    <Card className={compact ? 'p-4 space-y-4' : 'p-5 space-y-4'}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#C96B25]" />
            <h2 className="text-sm font-bold text-[#303030]">{title}</h2>
          </div>
          {!compact && <p className="text-xs text-[#6B6358] mt-0.5">{subtitle}</p>}
        </div>
        {searchMode && (
          <StatusText
            tone="success"
            label={
              searchMode === 'hybrid_rrf'
                ? 'pgvector + Full-Text Hybrid'
                : 'pgvector Cosine Search'
            }
          />
        )}
      </div>

      <form onSubmit={handleSearch} className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6B6358] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="min-h-[44px] w-full rounded-xl bg-[#FDF9F2] border border-[#DDD1BE] pl-10 pr-9 text-sm text-[#303030] focus:border-[#E78733]"
            />
            {(query || searchedQuery) && (
              <button
                type="button"
                onClick={clearResults}
                aria-label="Clear semantic search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B6358] hover:text-[#303030] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <Button type="submit" disabled={loading || query.trim().length < 2}>
            <Sparkles className="w-4 h-4" />
            <span>{loading ? 'Searching...' : 'Semantic Search'}</span>
          </Button>
        </div>

        <div className={`grid grid-cols-1 ${hideCategoryFilter ? 'sm:grid-cols-1' : 'sm:grid-cols-2'} gap-3`}>
          <SelectField
            id={`sem-sub-${defaultCategory}`}
            label="Subject Scope"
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

          {!hideCategoryFilter && (
            <SelectField
              id={`sem-cat-${defaultCategory}`}
              label="Document Source"
              value={category}
              onChange={(e) => setCategory(e.target.value as SearchCategory)}
            >
              <option value="all">All Indexed Sources (LMS, Lectures &amp; PYQs)</option>
              <option value="lms_material">LMS Course Materials &amp; Notes</option>
              <option value="lecture_transcript">Recorded Lecture Transcripts</option>
              <option value="pyq_paper">Previous Year Question Papers</option>
            </SelectField>
          )}
        </div>
      </form>

      {searchedQuery !== null && (
        <div className="space-y-3 pt-2 border-t border-[#EFE6D8]">
          <div className="flex items-center justify-between text-xs text-[#6B6358]">
            <span>
              {results.length} semantic result{results.length === 1 ? '' : 's'} for{' '}
              <strong className="text-[#303030]">&ldquo;{searchedQuery}&rdquo;</strong>
            </span>
            {results.length > 0 && (
              <button
                type="button"
                onClick={clearResults}
                className="text-xs font-semibold text-[#B95A16] hover:underline cursor-pointer"
              >
                Clear results
              </button>
            )}
          </div>

          {results.length === 0 ? (
            <EmptyState
              title="No matching concepts found in indexed documents"
              description="Try broader terminology, switch to All Authorized Subjects, or confirm documents for this course have finished vector indexing in System Settings."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {results.map((hit) => {
                const badge = MATCH_BADGE[hit.matchSource];
                const target = getTargetRoute(hit.documentType);
                return (
                  <div
                    key={hit.id}
                    className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-3.5 flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-[#303030] truncate flex items-center gap-1.5">
                          {hit.documentType === 'lecture_transcript' ? (
                            <Video className="w-3.5 h-3.5 text-[#C96B25] shrink-0" />
                          ) : hit.documentType === 'lms_material' ? (
                            <BookOpen className="w-3.5 h-3.5 text-[#C96B25] shrink-0" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 text-[#C96B25] shrink-0" />
                          )}
                          <span className="truncate">{hit.lectureTitle || hit.sourceFilename}</span>
                        </span>
                        {hit.matchSource !== 'keyword' && (
                          <span className="text-[11px] font-bold text-[#A85314] tabular-nums shrink-0">
                            {Math.round(hit.similarity * 100)}% semantic match
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {hit.subjectCode && (
                          <span className="px-2 py-0.5 rounded-md bg-[#EFE6D8] text-[#303030] font-semibold">
                            {hit.subjectCode}
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded-md border font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                        {hit.timestampLabel && (
                          <span className="px-2 py-0.5 rounded-md bg-[#F8DFCA] text-[#A85314] font-bold tabular-nums">
                            @ {hit.timestampLabel}
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] font-semibold text-[#A85314] truncate">
                        {hit.topic}
                      </div>

                      <p className="text-xs text-[#6B6358] leading-relaxed line-clamp-3">
                        {hit.content}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-[#EFE6D8] flex items-center justify-end gap-3">
                      {onAskAi && (
                        <button
                          type="button"
                          onClick={() => onAskAi(hit)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6B6358] hover:text-[#303030] cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3 text-[#C96B25]" />
                          <span>Ask AI about this</span>
                        </button>
                      )}

                      {hit.lectureId && onOpenLectureTimestamp ? (
                        <button
                          type="button"
                          onClick={() => onOpenLectureTimestamp(hit.lectureId!, hit.timestampSec)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B95A16] hover:text-[#9C4810] cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          <span>
                            {hit.timestampLabel
                              ? `Jump to ${hit.timestampLabel}`
                              : 'Watch Lecture'}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => navigate(target.route)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B95A16] hover:text-[#9C4810] cursor-pointer"
                        >
                          <span>{target.label}</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
