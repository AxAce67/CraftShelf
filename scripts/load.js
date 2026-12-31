// Run with npm run load. Both the database and the loopback server are disposable.
import { fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { openStore } from '../src/store.js';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const picture = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(64 * 1024)]);
const jar = Buffer.alloc(1024 * 1024, 31);

const distinct = process.argv.includes('--distinct');

async function serve() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shelf-load-'));
  const store = openStore(dir);
  const keep = bytes => store.keep((async function* () { yield bytes; })());
  const file = await keep(jar), icon = await keep(picture);
  // 12 projects, 110 releases and 364 file records, with shared synthetic bytes.
  store.tx(() => {
    for (let i = 0; i < 12; i++) {
      const slug = 'demo-' + i;
      store.saveProject(null, { slug, name: 'Demo ' + i, type: 'plugin', published: true, categories: ['economy'],
        summary_en: 'Example project', body_en: '## Installation\n\n1. Copy the file.\n2. Start the server.\n\n'.repeat(12) });
      const project = store.project(slug);
      store.addImage(project.id, icon.hash);
      for (let n = i; n < 110; n += 12) {
        const v = store.saveVersion(project, String(n), { changelog_en: '- A release note\n'.repeat(30) });
        for (let j = n; j < 364; j += 110) store.addFile(v, { ...file, name: 'file-' + j + '.jar',
          games: ['1.21.8', '1.21.9', '1.21.10'], loaders: ['paper', 'purpur'] });
        store.saveVersion(project, v.number, { published: true, date: new Date(1700000000000 + n * 864e5).toISOString() });
      }
    }
  });
  const server = http.createServer(createApp(store));
  server.listen(0, '127.0.0.1', () => process.send(server.address().port));
  process.on('message', () => {
    const total = store.db.prepare('SELECT sum(downloads) AS total FROM files').get().total;
    process.send(total);
  });
  process.on('disconnect', () => {
    server.close(() => { store.close(); fs.rmSync(dir, { recursive: true, force: true }); });
    server.closeAllConnections();
  });
}

function request(i) {
  const slug = 'demo-' + (Math.floor(i / 10) % 12);
  switch (i % 10) {
    case 0: return ['list', '/', 'id="browse"'];
    case 1: return ['list', '/en?on=paper&mc=1.21.8&q=demo', 'Demo 0'];
    case 2: case 3: return ['detail', '/en/p/' + slug, 'id="download"'];
    case 4: return ['versions', '/p/' + slug + '/versions', 'file-'];
    case 5: return ['api', '/api/v1/projects', '"demo-11"'];
    case 6: case 7: return ['latest', '/api/v1/projects/' + slug + '/latest?mc=1.21.8&on=paper', '"published":true'];
    case 8: return ['image', '/media/' + pictureHash, pictureHash];
    default: return ['file', '/files/demo-0/108/file-108.jar', jarHash];
  }
}
const pictureHash = digest(picture), jarHash = digest(jar);
const percentile = (values, p) => +values.toSorted((a,b) => a-b)[Math.ceil(values.length * p) - 1].toFixed(2);

async function run(port, clients, count) {
  const samples = [], groups = {};
  let next = 0, errors = 0;
  const start = performance.now();
  async function client() {
    while (next < count) {
      const index = next++;
      const [kind, route, expected] = request(index);
      const at = performance.now();
      try {
        const r = await fetch('http://127.0.0.1:' + port + route, { signal: AbortSignal.timeout(15000),
          headers: { 'user-agent': 'Mozilla/5.0 (CraftShelf load test)', 'sec-fetch-user': '?1', 'sec-fetch-dest': 'document', 'accept-encoding': 'gzip', 'x-load-client': distinct ? `2001:db8:${clients}::${index.toString(16)}` : '192.0.2.1' } });
        const data = Buffer.from(await r.arrayBuffer());
        const elapsed = performance.now() - at;
        const valid = kind === 'image' || kind === 'file' ? digest(data) === expected : data.includes(expected);
        if (r.status !== 200 || !valid) throw new Error(route + ' invalid response ' + r.status);
        samples.push(elapsed);
        (groups[kind] ??= []).push(elapsed);
      } catch (error) { if (!errors++) console.error(error.message, error.cause?.code ?? ''); }
    }
  }
  await Promise.all(Array.from({ length: clients }, client));
  const seconds = (performance.now() - start) / 1000;
  if (errors) throw new Error(errors + ' failed requests');
  return { distinct, clients, count, rps: Math.round(count / seconds), medianMs: percentile(samples, .5), p95Ms: percentile(samples, .95),
    p99Ms: percentile(samples, .99), p95ByRoute: Object.fromEntries(Object.entries(groups).map(([k,v]) => [k, percentile(v, .95)])) };
}

if (process.argv.includes('--server') && process.send) await serve();
else {
  const child = fork(import.meta.filename, ['--server'], { env: { ...process.env, SITE_URL: 'http://localhost:8200', STATUS_URL: '', MAX_UPLOAD_MB: '4', CLIENT_IP_HEADER: 'x-load-client' } });
  try {
    const port = await new Promise((resolve, reject) => {
      child.once('message', resolve);
      child.once('error', reject);
      child.once('exit', () => reject(new Error('Server failed to start')));
    });
    await run(port, 8, 600);
    const levels = process.argv.includes('--stress') ? [256] : [1, 16, 64, 128];
    const count = levels.length === 1 ? 12000 : 1200;
    for (const clients of levels) console.log(JSON.stringify(await run(port, clients, count)));
    const expected = distinct ? (600 + count * levels.length) / 10 : 1;
    const actual = await new Promise(resolve => { child.once('message', resolve); child.send('totals'); });
    if (actual !== expected) throw new Error(`Expected ${expected} downloads, counted ${actual}`);
  } finally { if (child.connected) child.disconnect(); }
}
