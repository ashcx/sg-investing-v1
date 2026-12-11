import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

// Usage: node tools/generate-legacy-map.mjs <legacy-catalog.json> <output.json> <source-commit>
// Reads the legacy `main` catalog (frontend/data/catalog.json at the given
// commit) and writes the security_id -> ticker map the redesign resolver
// bundles. Refuses to write when one security_id names two tickers.
const [inputPath, outputPath, sourceCommit] = process.argv.slice(2);
if (!inputPath || !outputPath || !sourceCommit) {
  throw new Error('usage: generate-legacy-map.mjs <legacy-catalog.json> <output.json> <source-commit>');
}

const raw = readFileSync(inputPath, 'utf8');
const catalog = JSON.parse(raw);
if (!Array.isArray(catalog.securities)) throw new Error('legacy catalog has no securities array');

const tickerBySecurityId = {};
let duplicateRows = 0;
for (const entry of catalog.securities) {
  const { security_id: securityId, ticker } = entry?.security ?? {};
  if (typeof securityId !== 'string' || !securityId || typeof ticker !== 'string' || !ticker) {
    throw new Error(`legacy catalog row lacks security_id or ticker: ${JSON.stringify(entry).slice(0, 120)}`);
  }
  if (securityId in tickerBySecurityId) {
    if (tickerBySecurityId[securityId] !== ticker) {
      throw new Error(`security_id ${securityId} names two tickers`);
    }
    duplicateRows += 1;
  } else {
    tickerBySecurityId[securityId] = ticker;
  }
}

const excluded = Array.isArray(catalog.excluded_security_ids) ? catalog.excluded_security_ids : [];
const output = {
  source: {
    file: 'frontend/data/catalog.json',
    commit: sourceCommit,
    sha256: createHash('sha256').update(raw).digest('hex'),
    generated_by: 'tools/generate-legacy-map.mjs',
    catalog_rows: catalog.securities.length,
    duplicate_rows: duplicateRows,
    excluded_security_ids: excluded,
    mapped_security_ids: Object.keys(tickerBySecurityId).length,
  },
  ticker_by_security_id: tickerBySecurityId,
};

const sorted = Object.keys(tickerBySecurityId).sort();
const lines = sorted.map((id) => `    ${JSON.stringify(id)}: ${JSON.stringify(tickerBySecurityId[id])}`);
const body = `{\n  "source": ${JSON.stringify(output.source, null, 2).replaceAll('\n', '\n  ')},\n  "ticker_by_security_id": {\n${lines.join(',\n')}\n  }\n}\n`;
writeFileSync(outputPath, body);
console.log(`wrote ${outputPath}: ${sorted.length} security_ids, ${duplicateRows} duplicate rows, `
  + `${excluded.length} excluded ids`);
