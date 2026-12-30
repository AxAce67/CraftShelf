// Puts the database back to one of the daily copies. Stop the site first.
// Usage: npm run restore [-- <YYYY-MM-DD>]   without a day: lists the copies
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../src/config.js';

const copies = path.join(config.data, 'backups'), live = path.join(config.data, 'shelf.db'), day = process.argv[2];
const rollback = /^before-restore-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z\.db$/.test(day ?? '');
const from = path.join(copies, rollback ? day : `shelf-${day}.db`);
if ((!rollback && !/^\d{4}-\d\d-\d\d$/.test(day ?? '')) || !fs.existsSync(from)) {
  const days = fs.existsSync(copies) ? fs.readdirSync(copies).map(f => /^shelf-(\d{4}-\d\d-\d\d)\.db$/.exec(f)?.[1]).filter(Boolean).sort() : [];
  console.log(days.length ? `戻せる日: ${days.join('、')}\n使い方: npm run restore -- ${days.at(-1)}` : '控えがまだありません。');
  process.exit(day ? 1 : 0);
}

// Validate a staged copy on the same filesystem. Never move the live DB out of the way.
async function validate(file) {
  const db = new DatabaseSync(file);
  try {
    if (db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok' ||
        db.prepare('PRAGMA foreign_key_check').get()) throw new Error('控えの整合性を確認できません');
    db.prepare(`SELECT p.slug, p.body_ja, p.body_en, v.number, v.published, f.sha256, i.sha
      FROM projects p JOIN versions v ON v.project_id=p.id JOIN files f ON f.version_id=v.id
      JOIN images i ON i.project_id=p.id LIMIT 0`).all();
    const hashes = db.prepare('SELECT sha256 h FROM files UNION SELECT icon FROM projects WHERE icon IS NOT NULL UNION SELECT sha FROM images').all();
    for (const { h } of hashes) {
      if (!/^[0-9a-f]{64}$/.test(h)) throw new Error('控えのファイル名が不正です');
      const digest = createHash('sha256');
      for await (const chunk of fs.createReadStream(path.join(config.data, 'files', h))) digest.update(chunk);
      if (digest.digest('hex') !== h) throw new Error(`ファイルの内容が一致しません: ${h}`);
    }
    // Derived files are not retained for backups. Fall back to originals until regenerated.
    const exists = hash => fs.existsSync(path.join(config.data, 'files', hash));
    const drop = db.prepare('DELETE FROM thumbs WHERE sha=?');
    for (const row of db.prepare('SELECT * FROM thumbs').all())
      if (!exists(row.small) || (row.mid && !exists(row.mid))) drop.run(row.sha);
    db.exec('PRAGMA journal_mode=DELETE');
    return hashes.length;
  } finally { db.close(); }
}

const stage = fs.mkdtempSync(path.join(config.data, 'restore-'));
const candidate = path.join(stage, 'shelf.db');
try {
  fs.copyFileSync(from, candidate);
  const count = await validate(candidate);
  if (fs.existsSync(live)) {
    const db = new DatabaseSync(live);
    try {
      // Checkpoint WAL before copying. An active server prevents the mode change.
      if (db.prepare('PRAGMA journal_mode=DELETE').get().journal_mode !== 'delete') throw new Error('busy');
    } catch (e) {
      throw new Error('サイトが動いています。止めてからもう一度実行してください。', { cause: e });
    } finally { db.close(); }
    const kept = path.join(copies, `before-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
    const previous = path.join(stage, 'previous.db');
    fs.copyFileSync(live, previous);
    fs.renameSync(previous, kept);
    console.log(`今のデータは ${kept} に残しました。`);
  }
  fs.renameSync(candidate, live);
  console.log(`${day} の状態に戻しました。ファイルも ${count} 個すべてあります。`);
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
