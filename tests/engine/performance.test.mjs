import assert from 'node:assert/strict';
import { it } from 'node:test';
import { benchmark } from '../../tools/bench-engine.mjs';

// Measured ~30 ms median on an idle 4-core machine (tools/bench-engine.mjs).
// The limit is loose because test files run in parallel on shared CI runners;
// it catches order-of-magnitude regressions, not small drifts.
it('simulates 25 years of daily data for one security well under half a second', () => {
  const { cold, warm } = benchmark(5);
  assert.ok(cold.median < 400, `cold median ${cold.median} ms`);
  assert.ok(warm.median < 400, `warm median ${warm.median} ms`);
});
