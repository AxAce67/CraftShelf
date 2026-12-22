// Puts the database back to one of the daily copies. Stop the site first.
// Usage: npm run restore [-- <YYYY-MM-DD>]   without a day: lists the copies
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../src/config.js';

const copies = path.join(config.data, 'backups'), live = path.join(config.data, 'shelf.db'), day = process.argv[2];
const from = path.join(copies, `shelf-${day}.db`);
if (!/^\d{4}-\d\d-\d\d$/.test(day ?? '') || !fs.existsSync(from)) {
  const days = fs.existsSync(copies) ? fs.readdirSync(copies).map(f => /^shelf-(\d{4}-\d\d-\d\d)\.db$/.exec(f)?.[1]).filter(Boolean).sort() : [];
  console.log(days.length ? `戻せる日: ${days.join('、')}\n使い方: npm run restore -- ${days.at(-1)}` : '控えがまだありません。');
  process.exit(day ? 1 : 0);
}
if (fs.existsSync(live)) {
  const db = new DatabaseSync(live);
  try { db.exec('PRAGMA journal_mode=DELETE'); } // refused while the site has it open
  catch { console.error('サイトが動いています。止めてからもう一度実行してください。'); process.exit(1); }
  db.close();
  const kept = path.join(copies, `before-restore-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
  fs.renameSync(live, kept);
  console.log(`今のデータは ${kept} に残しました。`);
}
fs.copyFileSync(from, live);
const db = new DatabaseSync(live), hashes = db.prepare('SELECT sha256 h FROM files UNION SELECT icon FROM projects WHERE icon IS NOT NULL UNION SELECT sha FROM images').all();
const lost = hashes.filter(r => !fs.existsSync(path.join(config.data, 'files', r.h))).length;
db.close();
console.log(`${day} の状態に戻しました。${lost ? `ただし、ファイルが ${lost} 個見つかりません。` : `ファイルも ${hashes.length} 個すべてあります。`}`);
