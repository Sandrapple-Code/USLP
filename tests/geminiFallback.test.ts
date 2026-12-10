import assert from 'node:assert/strict';
import test from 'node:test';
import { runWithGeminiChatModel } from '../server/config/gemini.ts';

test('retries chat generation with the fallback model after temporary unavailability', async () => {
  const attemptedModels: string[] = [];

  const result = await runWithGeminiChatModel(async (model) => {
    attemptedModels.push(model);
    if (attemptedModels.length === 1) {
      throw new Error('503 UNAVAILABLE');
    }
    return 'response';
  });

  assert.equal(result, 'response');
  assert.equal(attemptedModels.length, 2);
  assert.notEqual(attemptedModels[0], attemptedModels[1]);
});

test('does not retry chat generation for non-transient errors', async () => {
  let attempts = 0;

  await assert.rejects(
    runWithGeminiChatModel(async () => {
      attempts++;
      throw new Error('Permission denied');
    }),
    /Permission denied/
  );

  assert.equal(attempts, 1);
});
