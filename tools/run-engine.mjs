// Differential harness entry point: `node tools/run-engine.mjs [dataset-dir] < scenarios.json`.
// Each scenario is { kind: 'replay', trades, options } or { kind: 'simulate', plan, options };
// the output is a JSON array of engine results in the same order. The dataset defaults to
// $DATASET, then tests/fixtures/synthetic.
import { readFileSync } from 'node:fs';
import { replay, simulate } from '../frontend/engine/index.js';
import { datasetDir, readDataset } from './lib/dataset.mjs';

function symbolsOf(scenarios) {
  const symbols = new Set();
  for (const scenario of scenarios) {
    const items = scenario.kind === 'simulate' ? [scenario.plan] : scenario.trades;
    for (const item of Array.isArray(items) ? items : []) {
      if (typeof item?.symbol === 'string') symbols.add(item.symbol);
    }
  }
  return symbols;
}

function run(market, scenario) {
  if (scenario.kind === 'simulate') return simulate(market, scenario.plan, scenario.options);
  return replay(market, scenario.trades, scenario.options);
}

const scenarios = JSON.parse(readFileSync(0, 'utf8'));
const { parsed } = readDataset(datasetDir(process.argv[2]), symbolsOf(scenarios));
if (!parsed.ok) {
  console.error(`dataset: ${parsed.message}`);
  process.exit(2);
}
process.stdout.write(JSON.stringify(scenarios.map((scenario) => run(parsed.market, scenario))));
