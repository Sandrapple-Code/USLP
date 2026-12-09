import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileText, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { apiRequest, uploadFormDataWithProgress } from '../services/apiClient';
import {
  Button,
  Card,
  EmptyState,
  PageHeader,
  SectionHeader,
  StatusText,
} from '../components/ui/Primitives';

interface StudyDocument {
  id: string;
  title: string;
  source_filename: string;
  mime_type: string;
  file_size_bytes: number;
  processing_status: string;
  error_message: string | null;
  chunk_count: number;
  created_at: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function statusTone(status: string): 'success' | 'warning' | 'error' | 'neutral' {
  if (status === 'Indexed successfully') return 'success';
  if (status === 'Failed') return 'error';
  if (status === 'Uploaded') return 'warning';
  return 'neutral';
}

export function StudentStudyLibraryPage() {
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadDocuments = useCallback(async () => {
    try {
      const response = await apiRequest<{ documents: StudyDocument[] }>('/api/study/documents');
      setDocuments(response.documents);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your study materials.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    if (!documents.some((doc) => !['Indexed successfully', 'Failed'].includes(doc.processing_status))) {
      return;
    }
    const timer = window.setInterval(() => void loadDocuments(), 4000);
    return () => window.clearInterval(timer);
  }, [documents, loadDocuments]);

  const handleUpload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedFile) {
      setError('Choose a study document to upload.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setError(null);
    const formData = new FormData();
    formData.append('file', selectedFile);
    if (title.trim()) formData.append('title', title.trim());

    try {
      const response = await uploadFormDataWithProgress<{ document: StudyDocument }>(
        '/api/study/documents',
        formData,
        setUploadProgress
      );
      setDocuments((current) => [response.document, ...current]);
      setSelectedFile(null);
      setTitle('');
      const fileInput = document.getElementById('study-file') as HTMLInputElement | null;
      if (fileInput) fileInput.value = '';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const downloadDocument = async (documentId: string) => {
    try {
      const response = await apiRequest<{ signedUrl: string }>(
        `/api/study/documents/${documentId}/download`
      );
      const link = document.createElement('a');
      link.href = response.signedUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not download this document.');
    }
  };

  const removeDocument = async (studyDocument: StudyDocument) => {
    if (!window.confirm(`Remove "${studyDocument.title}" and its indexed content from your library?`)) {
      return;
    }
    try {
      await apiRequest(`/api/study/documents/${studyDocument.id}`, { method: 'DELETE' });
      setDocuments((current) => current.filter((doc) => doc.id !== studyDocument.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove this document.');
    }
  };

  const indexedCount = documents.filter(
    (doc) => doc.processing_status === 'Indexed successfully'
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="RAG-SLCM · Your private workspace"
        title="My Study Library"
        subtitle="Upload lecture slides and notes. Once indexed, your AI tutor and practice-paper generator can answer from your own materials."
        actions={
          <Button variant="secondary" onClick={() => void loadDocuments()} disabled={loading}>
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#6B6358]">Your documents</p>
          <p className="mt-1 text-2xl font-bold text-[#303030]">{documents.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold text-[#6B6358]">Ready for AI insights</p>
          <p className="mt-1 text-2xl font-bold text-[#2B6B41]">{indexedCount}</p>
        </Card>
      </div>

      <Card className="p-5 sm:p-6">
        <SectionHeader
          title="Upload study material"
          subtitle="PDF, Word, Markdown, or text files up to 25 MB. Only your account can search these uploads."
          right={<UploadCloud className="w-5 h-5 text-[#C96B25]" />}
        />
        <form
          onSubmit={handleUpload}
          className="mt-4 grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3 items-end"
        >
          <label className="block text-xs font-semibold text-[#303030]">
            Document
            <input
              id="study-file"
              type="file"
              accept=".pdf,.doc,.docx,.md,.txt"
              onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
              className="mt-1.5 block w-full min-h-[44px] rounded-xl bg-[#FDF9F2] border border-[#DDD1BE] p-2 text-xs"
            />
          </label>
          <label className="block text-xs font-semibold text-[#303030]">
            Display title (optional)
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              placeholder="e.g. Operating Systems — Deadlocks"
              className="mt-1.5 w-full min-h-[44px] rounded-xl bg-[#FDF9F2] border border-[#DDD1BE] px-3 text-sm"
            />
          </label>
          <Button type="submit" disabled={uploading || !selectedFile}>
            <UploadCloud className="w-4 h-4" />
            <span>{uploading ? `Uploading ${uploadProgress}%` : 'Upload & Index'}</span>
          </Button>
        </form>
        {error && (
          <p role="alert" className="mt-3 text-xs font-medium text-[#A6352B]">
            {error}
          </p>
        )}
      </Card>

      <Card className="p-5 sm:p-6">
        <SectionHeader
          title="Uploaded documents"
          subtitle="Indexing runs in the background. Failed files can be removed and uploaded again."
        />
        {loading ? (
          <p className="mt-4 text-xs text-[#6B6358]">Loading your library...</p>
        ) : documents.length === 0 ? (
          <EmptyState
            title="Your library is empty"
            description="Upload lecture slides, class notes, or other study materials to start asking grounded questions."
          />
        ) : (
          <div className="mt-4 space-y-2">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E8DFCF] bg-[#FDF9F2] p-3.5"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <FileText className="mt-0.5 w-4 h-4 text-[#C96B25] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#303030] truncate">{doc.title}</p>
                    <p className="text-[11px] text-[#6B6358] truncate">
                      {doc.source_filename} · {formatFileSize(doc.file_size_bytes)} · {doc.chunk_count} chunks
                    </p>
                    {doc.error_message && (
                      <p className="mt-1 text-[11px] text-[#A6352B]">{doc.error_message}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <StatusText tone={statusTone(doc.processing_status)} label={doc.processing_status} />
                  <button
                    type="button"
                    onClick={() => void downloadDocument(doc.id)}
                    aria-label={`Download ${doc.title}`}
                    className="p-2 text-[#6B6358] hover:text-[#A85314] cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeDocument(doc)}
                    aria-label={`Remove ${doc.title}`}
                    className="p-2 text-[#6B6358] hover:text-[#A6352B] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
