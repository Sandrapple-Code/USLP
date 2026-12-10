import Groq from 'groq-sdk';
import { getEnvConfig, getEnvStatus } from './env.ts';

export const GROQ_CHAT_MODEL =
  (process.env.GROQ_CHAT_MODEL ?? '').trim() || 'openai/gpt-oss-20b';
export const GROQ_TRANSCRIBE_MODEL =
  (process.env.GROQ_TRANSCRIBE_MODEL ?? '').trim() || 'whisper-large-v3-turbo';

let cachedGroq: Groq | null = null;

export function getGroqClient(): Groq | null {
  if (!getEnvStatus().groqConfigured) return null;
  if (!cachedGroq) {
    const cfg = getEnvConfig();
    cachedGroq = new Groq({ apiKey: cfg.groqApiKey });
  }
  return cachedGroq;
}

export function mapAiProviderError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const status =
    typeof error === 'object' && error !== null && 'status' in error &&
    typeof error.status === 'number'
      ? error.status
      : undefined;
  const lower = raw.toLowerCase();

  if (status === 401 || status === 403 || lower.includes('invalid_api_key')) {
    return {
      status: 403,
      message: 'The Groq API key is invalid or lacks permission. Check GROQ_API_KEY in your server environment.',
    };
  }
  if (status === 429 || lower.includes('rate limit') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'Groq API rate limit reached. Please retry shortly or review the project quota.',
    };
  }
  if (status === 503 || lower.includes('unavailable') || lower.includes('overloaded')) {
    return {
      status: 503,
      message: 'Groq is temporarily unavailable. Please retry shortly.',
    };
  }
  if (status === 404 || lower.includes('not_found')) {
    return {
      status: 404,
      message: `Requested Groq model was not found (${raw}).`,
    };
  }
  if (lower.includes('groq_api_key is not configured')) {
    return {
      status: 503,
      message: 'GROQ_API_KEY is not configured on the server.',
    };
  }
  return {
    status: 502,
    message: raw || 'Unable to reach the AI service.',
  };
}
