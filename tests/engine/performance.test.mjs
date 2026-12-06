import assert from 'node:assert/strict';
import { it } from 'node:test';
import { benchmark } from '../../tools/bench-engine.mjs';

it('simulates 25 years of daily data for one security in under 100 ms, cold', () => {
  const { cold, warm } = benchmark(5);
  assert.ok(cold.median < 100, `cold median ${cold.median} ms`);
  assert.ok(warm.median < 100, `warm median ${warm.median} ms`);
});
