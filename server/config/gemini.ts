import { GoogleGenAI } from '@google/genai';
import { getEnvConfig, getEnvStatus } from './env.ts';

export const GEMINI_CHAT_MODEL = 'gemini-4-hydrogen';
export const GEMINI_EMBEDDING_MODEL = 'gemini-embedding-2';
export const GEMINI_TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
export const EMBEDDING_DIMENSION = 768;

let cachedAi: GoogleGenAI | null = null;

export function getGeminiClient(): GoogleGenAI | null {
  if (!getEnvStatus().geminiConfigured) return null;
  if (!cachedAi) {
    const cfg = getEnvConfig();
    cachedAi = new GoogleGenAI({
      apiKey: cfg.geminiApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAi;
}

export type EmbeddingTaskType = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

/**
 * L2-normalize vectors when truncating Matryoshka (MRL) embeddings to 768 dims
 * so pgvector cosine distance (<=>) and similarity scores remain accurate.
 */
function normalizeVector(values: number[]): number[] {
  let normSq = 0;
  for (let i = 0; i < values.length; i++) {
    normSq += values[i] * values[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm === 0 || !Number.isFinite(norm)) return values;
  return values.map((v) => v / norm);
}

export async function embedTexts(
  texts: string[],
  taskType: EmbeddingTaskType = 'RETRIEVAL_DOCUMENT'
): Promise<number[][]> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (texts.length === 0) return [];

  const vectors: number[][] = [];
  // Process in safe batches of 16 chunks
  const batchSize = 16;
  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const result = await ai.models.embedContent({
      model: GEMINI_EMBEDDING_MODEL,
      contents: batch,
      config: {
        taskType,
        outputDimensionality: EMBEDDING_DIMENSION,
      },
    });

    const embeddings = result.embeddings ?? [];
    if (embeddings.length !== batch.length) {
      throw new Error('Embedding response count did not match input chunk batch size.');
    }

    for (const emb of embeddings) {
      if (!emb.values || emb.values.length !== EMBEDDING_DIMENSION) {
        throw new Error(`Expected ${EMBEDDING_DIMENSION}-dim embedding vector from ${GEMINI_EMBEDDING_MODEL}.`);
      }
      vectors.push(normalizeVector(emb.values));
    }
  }
  return vectors;
}

export async function embedSingleQuery(query: string): Promise<number[]> {
  const [vec] = await embedTexts([query], 'RETRIEVAL_QUERY');
  return vec;
}

export function mapGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'The Gemini API key is invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please retry in a few seconds.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: `Requested Gemini model was not found (${raw}).`,
    };
  }
  return {
    status: 502,
    message: raw || 'Unable to reach Gemini AI service.',
  };
}
