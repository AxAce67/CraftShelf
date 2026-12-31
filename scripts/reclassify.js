// Move one suspected download per reviewed file out of the public count, or undo that batch.
// A batch key can only be applied once. This never guesses from a spike in traffic.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const [action, day, input] = process.argv.slice(2);
if (!process.env.DATA_DIR || !['check', 'apply', 'undo'].includes(action) || !/^\d{4}-\d\d-\d\d$/.test(day))
  throw new Error('DATA_DIR=... node scripts/reclassify.js check|apply|undo YYYY-MM-DD [manifest.json]');
const file = path.join(process.env.DATA_DIR, 'shelf.db');
if (!fs.existsSync(file)) throw new Error('Missing database');
const db = new DatabaseSync(file);
db.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE');
try {
  db.exec(`CREATE TABLE IF NOT EXISTS download_adjustments(
    day TEXT PRIMARY KEY, manifest TEXT NOT NULL, applied TEXT NOT NULL, undone TEXT)`);
  const prior = db.prepare('SELECT * FROM download_adjustments WHERE day=?').get(day);
  const undo = action === 'undo';
  if (undo ? !prior || prior.undone : prior) throw new Error('Batch state does not permit this operation');
  const entries = JSON.parse(undo ? prior.manifest : fs.readFileSync(input, 'utf8'));
  if (!Array.isArray(entries) || !entries.length) throw new Error('Empty manifest');
  const match = db.prepare(`SELECT f.id,f.downloads,p.id project_id FROM files f JOIN versions v ON v.id=f.version_id
    JOIN projects p ON p.id=v.project_id WHERE p.slug=? AND v.number=? AND f.name=? AND f.sha256=?`);
  const ids = new Set(), totals = new Map(), change = undo ? 1 : -1;
  const update = db.prepare('UPDATE files SET downloads=downloads+? WHERE id=?');
  for (const item of entries) {
    const row = match.get(item.slug, item.number, item.name, item.sha256);
    if (!row || item.delta !== 1 || ids.has(row.id) || row.downloads + change < 0 ||
        (undo && (item.id !== row.id || item.project_id !== row.project_id))) throw new Error('File mismatch or duplicate');
    // Preserve source totals alongside the file and day. Older manifests predate source tracking.
    if (item.source !== undefined) {
      if (!['site', 'browser'].includes(item.source)) throw new Error('Invalid source');
      const result = db.prepare('UPDATE download_sources SET count=count+? WHERE day=? AND file_id=? AND source=? AND count+?>=0')
        .run(change, day, row.id, item.source, change);
      if (!result.changes) throw new Error('Source mismatch');
    } else if (!undo && db.prepare("SELECT 1 FROM download_sources WHERE file_id=? AND day=? AND source IN ('site','browser')").get(row.id, day)) {
      throw new Error('Specify the reviewed source');
    }
    ids.add(row.id);
    item.id = row.id;
    item.project_id = row.project_id;
    totals.set(row.project_id, (totals.get(row.project_id) ?? 0) + 1);
    update.run(change, row.id);
  }
  for (const [id, count] of totals) {
    const result = db.prepare('UPDATE daily SET count=count+? WHERE day=? AND project_id=? AND count+?>=0')
      .run(change * count, day, id, change * count);
    if (!result.changes) throw new Error('Daily total mismatch');
  }
  const now = new Date().toISOString();
  if (undo) db.prepare('UPDATE download_adjustments SET undone=? WHERE day=?').run(now, day);
  else db.prepare('INSERT INTO download_adjustments VALUES(?,?,?,NULL)').run(day, JSON.stringify(entries), now);
  const total = db.prepare('SELECT sum(downloads) AS n FROM files').get().n;
  db.exec(action === 'check' ? 'ROLLBACK' : 'COMMIT');
  console.log(JSON.stringify({ action, day, files: ids.size, projects: totals.size, total }));
} finally { db.close(); }
