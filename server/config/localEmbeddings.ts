import { pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';

export const LOCAL_EMBEDDING_MODEL = 'Xenova/all-MiniLM-L6-v2';
export const LOCAL_EMBEDDING_DIMENSION = 384;
export const EMBEDDING_DIMENSION = 768;

const EMBEDDING_BATCH_SIZE = 16;
let extractorPromise: Promise<FeatureExtractionPipeline> | null = null;

function normalizeVector(values: number[]): number[] {
  let normSq = 0;
  for (const value of values) normSq += value * value;
  const norm = Math.sqrt(normSq);
  if (norm === 0 || !Number.isFinite(norm)) {
    throw new Error('Local embedding model returned a zero or invalid vector.');
  }
  return values.map((value) => value / norm);
}

export function toStoredEmbedding(values: number[]): number[] {
  if (
    values.length !== LOCAL_EMBEDDING_DIMENSION ||
    values.some((value) => !Number.isFinite(value))
  ) {
    throw new Error(`Expected a finite ${LOCAL_EMBEDDING_DIMENSION}-dimension local embedding.`);
  }

  const normalized = normalizeVector(values);
  return [...normalized, ...new Array(EMBEDDING_DIMENSION - LOCAL_EMBEDDING_DIMENSION).fill(0)];
}

async function getExtractor(): Promise<FeatureExtractionPipeline> {
  if (!extractorPromise) {
    extractorPromise = pipeline('feature-extraction', LOCAL_EMBEDDING_MODEL, {
      dtype: 'q8',
    }).catch((error: unknown) => {
      extractorPromise = null;
      throw error;
    });
  }
  return extractorPromise;
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const extractor = await getExtractor();
  const vectors: number[][] = [];

  for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBEDDING_BATCH_SIZE);
    const output = await extractor(batch, { pooling: 'mean', normalize: true });
    const rows = output.tolist();
    if (rows.length !== batch.length) {
      throw new Error('Local embedding response count did not match the input batch size.');
    }

    for (const row of rows) {
      if (
        !Array.isArray(row) ||
        row.length !== LOCAL_EMBEDDING_DIMENSION ||
        row.some((value) => typeof value !== 'number' || !Number.isFinite(value))
      ) {
        throw new Error(
          `Expected a finite ${LOCAL_EMBEDDING_DIMENSION}-dimension vector from ${LOCAL_EMBEDDING_MODEL}.`
        );
      }
      vectors.push(toStoredEmbedding(row));
    }
  }
  return vectors;
}

export async function embedSingleQuery(query: string): Promise<number[]> {
  const [vector] = await embedTexts([query]);
  return vector;
}
