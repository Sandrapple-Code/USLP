import { getGeminiClient, GEMINI_CHAT_MODEL } from '../config/gemini.ts';
import type { AuthenticatedUser } from '../middleware/auth.ts';
import { semanticSearchChunks, type SemanticChunkHit } from './semanticSearchService.ts';

export interface RagCitation {
  documentId: string;
  sourceFilename: string;
  documentType: string;
  topic: string;
  lectureId?: string | null;
  lectureTitle?: string | null;
  timestampSec?: number | null;
  timestampLabel?: string | null;
  similarity: number;
  snippet: string;
}

function formatRetrievedSources(chunks: SemanticChunkHit[]): string {
  return chunks
    .map(
      (chunk, index) =>
        `[SOURCE ${index + 1}] File: ${chunk.sourceFilename} | Topic: ${chunk.topic} | Similarity: ${(chunk.similarity * 100).toFixed(0)}%\n${chunk.content}`
    )
    .join('\n\n---\n\n');
}

export async function runHybridRagQuery(params: {
  user: AuthenticatedUser;
  question: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  subjectId?: string | null;
  documentCategory?: string | null;
}): Promise<{
  answer: string;
  intent: string;
  citations: RagCitation[];
  usedDbContext: boolean;
}> {
  const ai = getGeminiClient();
  if (!ai) throw new Error('GEMINI_API_KEY is not configured on the server.');

  const requestedTypes =
    params.documentCategory && params.documentCategory !== 'all'
      ? [params.documentCategory]
      : null;
  const { hits } = await semanticSearchChunks({
    user: params.user,
    query: params.question,
    documentTypes: requestedTypes,
    matchThreshold: 0.24,
    matchCount: 8,
  });

  const citations: RagCitation[] = hits.map((hit) => ({
    documentId: hit.documentId,
    sourceFilename: hit.sourceFilename,
    documentType: hit.documentType,
    topic: hit.topic,
    similarity: hit.similarity,
    snippet: hit.snippet,
  }));
  const sourceContext = formatRetrievedSources(hits);
  const systemInstruction = [
    'You are a helpful AI study tutor for the student’s personal study library.',
    'Answer questions about study content using only the supplied excerpts from documents uploaded by this same student.',
    'Cite the exact source filename for claims grounded in an excerpt.',
    'If no relevant excerpts were found, say so plainly and suggest uploading or indexing relevant material. Do not invent citations or claim access to institutional academic records.',
    '',
    sourceContext ? `=== STUDENT-UPLOADED SOURCE EXCERPTS ===\n${sourceContext}` : 'No indexed student-uploaded documents matched this question.',
  ].join('\n');
  const history = params.history.slice(-8).map((message) => ({
    role: message.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: message.content.slice(0, 3000) }],
  }));

  const response = await ai.models.generateContent({
    model: GEMINI_CHAT_MODEL,
    contents: [...history, { role: 'user', parts: [{ text: params.question.slice(0, 4000) }] }],
    config: { systemInstruction },
  });
  const answer = (response.text ?? '').trim();
  if (!answer) throw new Error('Gemini returned an empty response.');

  return {
    answer,
    intent: 'vector_rag',
    citations,
    usedDbContext: hits.length > 0,
  };
}
