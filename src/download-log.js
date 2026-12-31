import { DatabaseSync } from 'node:sqlite';
import { isIP } from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const retention = 30 * 86400000;
const size = 50;
const agentNames = [
  [/Edg(A|iOS)?\//, 'Edge'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'],
  [/Safari/, 'Safari'], [/^curl\//, 'curl'], [/^CraftMCP\//, 'CraftMCP'],
];
const systems = [[/Android/, 'Android'], [/iPhone|iPad/, 'iOS'], [/Windows/, 'Windows'], [/Macintosh/, 'macOS'], [/Linux/, 'Linux']];

// Store only coarse client families. A raw user agent or referrer may contain credentials.
export function clientInfo(ip, headers) {
  const agent = headers['user-agent'] ?? '';
  const label = patterns => patterns.find(([pattern]) => pattern.test(agent))?.[1] ?? '';
  const cf = config.ipHeader === 'cf-connecting-ip' && isIP(ip) && headers['cf-connecting-ip'] === ip;
  const country = cf && /^[A-Z]{2}$/.test(headers['cf-ipcountry']) ? headers['cf-ipcountry'] : '';
  const asn = cf && /^\d{1,10}$/.test(headers['cf-asn']) ? headers['cf-asn'] : '';
  let host = '';
  try {
    const ref = new URL(headers.referer);
    if (['http:', 'https:'].includes(ref.protocol)) host = ref.hostname.slice(0, 253);
  } catch { /* No referrer. */ }
  return { ip: isIP(ip) ? ip : '', country, asn, client: [label(agentNames), label(systems)].filter(Boolean).join(' / '), host };
}

// A separate database keeps short-lived addresses out of shelf.db, its snapshots and restores.
export function openDownloadLog(dir) {
  // Restic --exclude-caches skips this directory without skipping the public database.
  const folder = path.join(dir, 'download-history');
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(folder, 'CACHEDIR.TAG'), 'Signature: 8a477f597d28d172789f06886806bc55\n# Private temporary download history. Exclude from backups.\n');
  const file = path.join(folder, 'download-log.db');
  fs.closeSync(fs.openSync(file, 'a', 0o600));
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=1000; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS events(
      id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, slug TEXT NOT NULL,
      version TEXT NOT NULL, name TEXT NOT NULL, ip TEXT NOT NULL, country TEXT NOT NULL,
      asn TEXT NOT NULL, client TEXT NOT NULL, host TEXT NOT NULL, source TEXT NOT NULL,
      result TEXT NOT NULL, flag TEXT NOT NULL DEFAULT '');
    CREATE INDEX IF NOT EXISTS expiry ON events(at);
    CREATE INDEX IF NOT EXISTS project_events ON events(slug,at) WHERE result='counted';
    CREATE INDEX IF NOT EXISTS ip_events ON events(ip,at) WHERE result='counted';
    CREATE INDEX IF NOT EXISTS flagged ON events(id) WHERE flag<>'';`);
  const insert = db.prepare('INSERT INTO events(at,slug,version,name,ip,country,asn,client,host,source,result) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
  const purge = db.prepare('DELETE FROM events WHERE at<=?');
  const prune = (now = Date.now()) => {
    if (purge.run(now - retention).changes) db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  };
  prune();
  // Review both the start and the end of a burst. A popular release alone is not a sweep.
  const rules = [
    { key: 'ip', span: 600000, flag: 'ip', threshold: 'count(DISTINCT slug || char(0) || version || char(0) || name)>=10' },
    { key: 'slug', span: 3600000, flag: 'versions', threshold: 'count(DISTINCT version)>=3 AND count(DISTINCT version || char(0) || name)>=12' },
  ].map(rule => {
    const where = rule.key + "=? AND at BETWEEN ? AND ? AND result='counted'";
    return { ...rule,
      match: db.prepare('SELECT 1 FROM events WHERE ' + where + ' GROUP BY ' + rule.key + ' HAVING ' + rule.threshold),
      mark: db.prepare("UPDATE events SET flag=? WHERE flag='' AND " + where) };
  });
  return {
    prune, close: () => db.close(),
    record(file, info, source, result, at = Date.now()) {
      db.exec('BEGIN IMMEDIATE');
      try {
        insert.run(at, file.slug, file.number, file.name, info.ip, info.country, info.asn, info.client, info.host, source, result);
        if (result === 'counted') for (const rule of rules) {
          const value = rule.key === 'ip' ? info.ip : file.slug;
          const args = [value, at - rule.span, at];
          if (value && rule.match.get(...args)) rule.mark.run(rule.flag, ...args);
        }
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    list(params, now = Date.now()) {
      const slug = params.get('project') || '', only = params.get('flag') === '1';
      const cursor = Number(params.get('before'));
      const before = Number.isSafeInteger(cursor) && cursor > 0 ? cursor : Number.MAX_SAFE_INTEGER;
      const from = now - retention;
      const where = "at>? AND (?='' OR slug=?)";
      const args = [from, slug, slug];
      const flagged = db.prepare("SELECT count(*) n FROM events WHERE flag<>'' AND " + where).get(...args).n;
      const rows = db.prepare('SELECT * FROM events WHERE ' + where + (only ? " AND flag<>''" : '') +
        ' AND id<? ORDER BY id DESC LIMIT ?').all(...args, before, size + 1);
      const next = rows.length > size ? rows[size - 1].id : null;
      return { slug, only, flagged, rows: rows.slice(0, size), next };
    },
  };
}
