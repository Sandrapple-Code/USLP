import assert from 'node:assert/strict';
import test from 'node:test';
import { mapAiProviderError } from '../server/config/groq.ts';

test('maps Groq rate limits to a retryable response', () => {
  assert.deepEqual(mapAiProviderError({ status: 429, message: 'Too many requests' }), {
    status: 429,
    message: 'Groq API rate limit reached. Please retry shortly or review the project quota.',
  });
});

test('maps invalid Groq credentials to a configuration response', () => {
  const result = mapAiProviderError({ status: 401, message: 'Unauthorized' });

  assert.equal(result.status, 403);
  assert.match(result.message, /GROQ_API_KEY/);
});
