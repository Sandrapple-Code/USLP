import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Bot, ClipboardCheck, FileText, UploadCloud } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/apiClient';
import type { TestHistoryRecord } from '../types/platform';
import { Button, Card, PageHeader, StatusText } from '../components/ui/Primitives';

interface StudyDocumentSummary {
  id: string;
  title: string;
  source_filename: string;
  processing_status: string;
  chunk_count: number;
  created_at: string;
}

export function StudentStudyDashboardPage() {
  const { user, navigate, showToast } = useAuth();
  const [documents, setDocuments] = useState<StudyDocumentSummary[]>([]);
  const [tests, setTests] = useState<TestHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadWorkspace = useCallback(async () => {
    try {
      const [documentResponse, testResponse] = await Promise.all([
        apiRequest<{ documents: StudyDocumentSummary[] }>('/api/study/documents'),
        apiRequest<{ tests: TestHistoryRecord[] }>('/api/ai/tests'),
      ]);
      setDocuments(documentResponse.documents);
      setTests(testResponse.tests);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not load your study workspace.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const indexedCount = documents.filter(
    (document) => document.processing_status === 'Indexed successfully'
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="MIT Manipal · RAG-SLCM"
        title={`Welcome, ${user?.fullName ?? 'Student'}`}
        subtitle="Your private AI study workspace. Upload your own course materials, ask grounded questions, and create practice exams from your indexed documents."
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#6B6358]">
            <FileText className="w-4 h-4 text-[#C96B25]" />
            My documents
          </div>
          <p className="mt-2 text-2xl font-bold text-[#303030]">{loading ? '—' : documents.length}</p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#6B6358]">
            <BookOpen className="w-4 h-4 text-[#C96B25]" />
            Indexed for insights
          </div>
          <p className="mt-2 text-2xl font-bold text-[#2B6B41]">{loading ? '—' : indexedCount}</p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#6B6358]">
            <ClipboardCheck className="w-4 h-4 text-[#C96B25]" />
            Practice tests
          </div>
          <p className="mt-2 text-2xl font-bold text-[#303030]">{loading ? '—' : tests.length}</p>
        </Card>
      </div>

      <Card className="p-5 sm:p-6">
        <h2 className="text-sm font-bold text-[#303030]">What would you like to do?</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button onClick={() => navigate('my-study')}>
            <UploadCloud className="w-4 h-4" />
            <span>Upload study materials</span>
          </Button>
          <Button variant="secondary" onClick={() => navigate('ai-assistant')}>
            <Bot className="w-4 h-4" />
            <span>Ask the AI tutor</span>
          </Button>
          <Button variant="secondary" onClick={() => navigate('test-generator')}>
            <ClipboardCheck className="w-4 h-4" />
            <span>Generate a practice exam</span>
          </Button>
        </div>
      </Card>

      <Card className="p-5 sm:p-6">
        <h2 className="text-sm font-bold text-[#303030]">Recent study materials</h2>
        {loading ? (
          <p className="mt-3 text-xs text-[#6B6358]">Loading your workspace...</p>
        ) : documents.length === 0 ? (
          <p className="mt-3 text-xs text-[#6B6358]">
            Your library is empty. Upload notes or lecture slides to start getting AI insights.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[#EFE6D8]">
            {documents.slice(0, 5).map((document) => (
              <button
                key={document.id}
                type="button"
                onClick={() => navigate('my-study')}
                className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-[#303030] truncate">
                    {document.title || document.source_filename}
                  </span>
                  <span className="block mt-0.5 text-[11px] text-[#6B6358]">
                    {document.chunk_count} indexed sections
                  </span>
                </span>
                <StatusText
                  tone={document.processing_status === 'Indexed successfully' ? 'success' : 'warning'}
                  label={document.processing_status}
                />
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
