#!/usr/bin/env node
// Tiny static server for local runs and Playwright.
//   node tools/serve.mjs --root frontend --data tests/fixtures/dataset --port 4173 [--base /sg-investing-v1/]
// `--base` mounts the site under a sub-path, the way GitHub Pages serves it.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const { values } = parseArgs({
  options: {
    root: { type: 'string', default: 'frontend' },
    data: { type: 'string', default: 'tests/fixtures/dataset' },
    port: { type: 'string', default: '4173' },
    base: { type: 'string', default: '/' },
  },
});

const root = resolve(values.root);
const dataDir = resolve(values.data);
const base = values.base.endsWith('/') ? values.base : `${values.base}/`;

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

function resolveInside(dir, relative) {
  const full = normalize(join(dir, relative));
  return full === dir || full.startsWith(dir + sep) ? full : null;
}

async function fileFor(relative) {
  const [dir, rest] = relative.startsWith('data/') ? [dataDir, relative.slice(5)] : [root, relative];
  let full = resolveInside(dir, rest);
  if (!full) return null;
  const info = await stat(full).catch(() => null);
  if (info?.isDirectory()) full = join(full, 'index.html');
  return full;
}

const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (!pathname.startsWith(base)) return send(res, 404, 'Not found');
    const full = await fileFor(pathname.slice(base.length));
    if (!full) return send(res, 404, 'Not found');
    const body = await readFile(full);
    return send(res, 200, body, TYPES[extname(full)] ?? 'application/octet-stream');
  } catch {
    return send(res, 404, 'Not found');
  }
});

server.listen(Number(values.port), '127.0.0.1', () => {
  console.log(`Serving ${root} and /data/ from ${dataDir} at http://127.0.0.1:${values.port}${base}`);
});
