import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EMBEDDING_DIMENSION,
  LOCAL_EMBEDDING_DIMENSION,
  extractEmbeddingRows,
  toStoredEmbedding,
} from '../server/config/localEmbeddings.ts';

test('falls back to single-text inference when a batched response omits rows', async () => {
  const calls: number[] = [];
  const rows = await extractEmbeddingRows(['a', 'b', 'c'], async (texts) => {
    calls.push(texts.length);
    return texts.length === 3 ? [[1, 2]] : [[texts[0].length, 1]];
  });

  assert.deepEqual(calls, [3, 1, 1, 1]);
  assert.deepEqual(rows, [[1, 1], [1, 1], [1, 1]]);
});

test('stores normalized local embeddings in the database vector width', () => {
  const stored = toStoredEmbedding(new Array(LOCAL_EMBEDDING_DIMENSION).fill(2));

  assert.equal(stored.length, EMBEDDING_DIMENSION);
  assert.ok(Math.abs(Math.sqrt(stored.reduce((sum, value) => sum + value * value, 0)) - 1) < 1e-10);
  assert.ok(stored.slice(LOCAL_EMBEDDING_DIMENSION).every((value) => value === 0));
});

test('rejects embeddings with an unexpected dimension', () => {
  assert.throws(() => toStoredEmbedding([1, 2, 3]), /Expected a finite 384-dimension/);
});
