// Everything that is kept: the database and the uploaded files. Pages and the API both go through here.
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { config } from './config.js';
import { imageSize } from './images.js';
import { CATEGORIES, CHANNELS, LOADERS, TYPES, allVersions, compareVersions, isGameVersion } from './games.js';

/** A mistake in what was sent, shown to the sender with its status. */
export class Bad extends Error { constructor(message, status = 400) { super(message); this.status = status; } }

export function openStore(dir = config.data) {
  const blobs = path.join(dir, 'files'), tmp = path.join(dir, 'tmp'), copies = path.join(dir, 'backups');
  for (const d of [blobs, tmp]) fs.mkdirSync(d, { recursive: true });
  const db = new DatabaseSync(path.join(dir, 'shelf.db'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS projects(
      id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, type TEXT NOT NULL,
      categories TEXT NOT NULL DEFAULT '[]', license TEXT NOT NULL DEFAULT '', source_url TEXT NOT NULL DEFAULT '',
      modrinth_url TEXT NOT NULL DEFAULT '', summary_ja TEXT NOT NULL DEFAULT '', summary_en TEXT NOT NULL DEFAULT '',
      body_ja TEXT NOT NULL DEFAULT '', body_en TEXT NOT NULL DEFAULT '', icon TEXT, published INTEGER NOT NULL DEFAULT 0,
      created TEXT NOT NULL, updated TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS versions(
      id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects ON DELETE CASCADE, number TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'release', changelog_ja TEXT NOT NULL DEFAULT '', changelog_en TEXT NOT NULL DEFAULT '',
      published INTEGER NOT NULL DEFAULT 0, date TEXT NOT NULL, UNIQUE(project_id, number));
    CREATE TABLE IF NOT EXISTS files(
      id INTEGER PRIMARY KEY, version_id INTEGER NOT NULL REFERENCES versions ON DELETE CASCADE, name TEXT NOT NULL,
      size INTEGER NOT NULL, sha256 TEXT NOT NULL, loaders TEXT NOT NULL, games TEXT NOT NULL,
      downloads INTEGER NOT NULL DEFAULT 0, UNIQUE(version_id, name));
    CREATE TABLE IF NOT EXISTS images(
      id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects ON DELETE CASCADE, sha TEXT NOT NULL,
      caption_ja TEXT NOT NULL DEFAULT '', caption_en TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS daily(project_id INTEGER NOT NULL REFERENCES projects ON DELETE CASCADE, day TEXT NOT NULL,
      count INTEGER NOT NULL, PRIMARY KEY(project_id, day));
    CREATE TABLE IF NOT EXISTS releases(project_id INTEGER NOT NULL REFERENCES projects ON DELETE CASCADE, tag TEXT NOT NULL, PRIMARY KEY(project_id, tag));
    CREATE TABLE IF NOT EXISTS cards(key TEXT PRIMARY KEY, sha TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS thumbs(sha TEXT PRIMARY KEY, small TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS tokens(id INTEGER PRIMARY KEY, name TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, created TEXT NOT NULL, used TEXT);`);

  // Columns that came later. sync: take the texts from the GitHub repository. pos: order of the pictures. path: where in the repository one came from.
  const has = (table, column) => db.prepare(`SELECT 1 FROM pragma_table_info('${table}') WHERE name=?`).get(column);
  if (!has('projects', 'sync')) db.exec('ALTER TABLE projects ADD COLUMN sync INTEGER NOT NULL DEFAULT 1');
  if (!has('images', 'pos')) db.exec("ALTER TABLE images ADD COLUMN pos INTEGER NOT NULL DEFAULT 0; ALTER TABLE images ADD COLUMN path TEXT NOT NULL DEFAULT ''; UPDATE images SET pos=id");
  if (!has('images', 'locale')) db.exec("ALTER TABLE images ADD COLUMN locale TEXT NOT NULL DEFAULT 'auto'");
  if (!has('images', 'focus')) db.exec("ALTER TABLE images ADD COLUMN focus TEXT NOT NULL DEFAULT ''"); // part shown in the list: x% y% zoom%

  if (!has('projects', 'links')) db.exec("ALTER TABLE projects ADD COLUMN links TEXT NOT NULL DEFAULT '[]'"); // [{ ja, en, url }]
  if (!has('thumbs', 'mid')) db.exec('ALTER TABLE thumbs ADD COLUMN mid TEXT'); // the size used inside a page

  const cache = new Map(), sizes = new Map();
  const q = sql => { let s = cache.get(sql); if (!s) cache.set(sql, s = db.prepare(sql)); return s; };
  const now = () => new Date().toISOString();
  const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const sha = s => createHash('sha256').update(s).digest('hex');
  const blobPath = hash => { if (!/^[0-9a-f]{64}$/.test(hash)) throw new Bad('not found', 404); return path.join(blobs, hash); };
  const tx = fn => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };

  const text = (v, max, label) => { const s = String(v ?? '').replace(/\r\n/g, '\n').trim(); if (s.length > max) throw new Bad(`${label}: too long`); return s; };
  const link = (v, label) => { const s = text(v, 300, label); if (s && !/^https:\/\/[^\s"<>]+$/.test(s)) throw new Bad(`${label}: must start with https://`); return s; };
  const links = list => (list ?? []).filter(l => l.url).slice(0, 6).map(l => {
    const url = link(l.url, 'link');
    if (!l.ja && !l.en) throw new Bad('リンクの名前を入れてください');
    return { ja: text(l.ja, 40, 'link'), en: text(l.en, 40, 'link'), url };
  });
  const pick = (list, known, label) => { const l = [...new Set([list ?? []].flat())]; for (const x of l) if (!Object.hasOwn(known, x)) throw new Bad(`${label}: ${x}`); return l; };
  const slugOk = s => { if (!/^[a-z0-9][a-z0-9-]{1,48}$/.test(s)) throw new Bad('slug: use a-z, 0-9 and -'); return s; };

  /** Width and height of a stored picture. */
  const sizeOf = hash => {
    if (!sizes.has(hash)) {
      let size = null;
      try { const fd = fs.openSync(blobPath(hash)), b = Buffer.alloc(1 << 16); try { size = imageSize(b.subarray(0, fs.readSync(fd, b, 0, b.length, 0))); } finally { fs.closeSync(fd); } } catch { /* lost file */ }
      sizes.set(hash, size);
    }
    return sizes.get(hash);
  };
  const readFile = f => ({ ...f, loaders: JSON.parse(f.loaders), games: JSON.parse(f.games) });
  const S = {
    db, tx, blobPath, now,
    close: () => { cache.clear(); db.close(); },

    // Projects
    projects({ drafts = false } = {}) {
      const list = q(`SELECT * FROM projects ${drafts ? '' : 'WHERE published=1'} ORDER BY updated DESC`).all();
      return list.map(p => S.fill(p, drafts));
    },
    project(slug, { drafts = false } = {}) {
      const p = q('SELECT * FROM projects WHERE slug=?').get(String(slug));
      return p && (drafts || p.published) ? S.fill(p, drafts) : null;
    },
    /** Adds what every page needs: versions, files, supported games and server types. */
    fill(p, drafts) {
      const versions = q(`SELECT * FROM versions WHERE project_id=? ${drafts ? '' : 'AND published=1'} ORDER BY date DESC, id DESC`).all(p.id)
        .map(v => ({ ...v, files: q('SELECT * FROM files WHERE version_id=? ORDER BY id').all(v.id).map(readFile) }));
      const files = versions.flatMap(v => v.files);
      return {
        ...p, categories: JSON.parse(p.categories), links: JSON.parse(p.links), versions, latest: versions.find(v => v.published && v.files.length) ?? null,
        games: [...new Set(files.flatMap(f => f.games))].sort(compareVersions),
        loaders: Object.keys(LOADERS).filter(l => files.some(f => f.loaders.includes(l))),
        downloads: files.reduce((n, f) => n + f.downloads, 0),
        images: q('SELECT i.*, coalesce(t.small, i.sha) small, coalesce(t.mid, i.sha) mid FROM images i LEFT JOIN thumbs t ON t.sha=i.sha WHERE project_id=? ORDER BY pos, id').all(p.id).map(i => ({ ...i, size: sizeOf(i.sha) })),
      };
    },
    saveProject(slug, d) {
      const v = {
        slug: slugOk(text(d.slug, 50, 'slug')), name: text(d.name, 80, 'name'), type: d.type,
        categories: JSON.stringify(pick(d.categories, CATEGORIES, 'categories')), license: text(d.license, 40, 'license'),
        source_url: link(d.source_url, 'source'), modrinth_url: link(d.modrinth_url, 'modrinth'),
        summary_ja: text(d.summary_ja, 300, 'summary'), summary_en: text(d.summary_en, 300, 'summary'),
        body_ja: text(d.body_ja, 200000, 'body'), body_en: text(d.body_en, 200000, 'body'), published: d.published ? 1 : 0, sync: d.sync ?? true ? 1 : 0, links: JSON.stringify(links(d.links)), updated: now(),
      };
      if (!v.name) throw new Bad('name: required');
      if (!Object.hasOwn(TYPES, v.type)) throw new Bad('type: unknown');
      const other = q('SELECT id FROM projects WHERE slug=?').get(v.slug), old = slug ? q('SELECT id, updated FROM projects WHERE slug=?').get(slug) : null;
      if (slug && !old) throw new Bad('not found', 404);
      if (other && other.id !== old?.id) throw new Bad('slug: already used', 409);
      if (old) {
        v.updated = old.updated; // only a new version moves a project up the list
        const keys = Object.keys(v);
        q(`UPDATE projects SET ${keys.map(k => `${k}=?`).join(',')} WHERE id=?`).run(...Object.values(v), old.id);
      } else {
        v.created = v.updated;
        q(`INSERT INTO projects(${Object.keys(v).join(',')}) VALUES(${Object.keys(v).map(() => '?').join(',')})`).run(...Object.values(v));
      }
      return v.slug;
    },
    deleteProject(slug) { const n = q('DELETE FROM projects WHERE slug=?').run(slug).changes; S.sweep(); return n; },
    setIcon(id, hash) { q('UPDATE projects SET icon=? WHERE id=?').run(hash, id); S.sweep(); },
    addImage(id, hash, { path: from = '', ja = '', en = '' } = {}) {
      q('INSERT INTO images(project_id, sha, caption_ja, caption_en, path, pos) SELECT ?,?,?,?,?, coalesce(max(pos),0)+1 FROM images WHERE project_id=?').run(id, hash, text(ja, 200, 'caption'), text(en, 200, 'caption'), from, id);
    },
    focusImage(id, x, y, zoom) {
      const n = [x, y, zoom].map(v => Math.round(Number(v)));
      if (n.some(v => !Number.isFinite(v)) || n[0] < 0 || n[0] > 100 || n[1] < 0 || n[1] > 100 || n[2] < 100 || n[2] > 400) throw new Bad('focus: out of range');
      q('UPDATE images SET focus=? WHERE id=?').run(n.join(' '), id);
    },
    swapImage(id, hash) { q('UPDATE images SET sha=? WHERE id=?').run(hash, id); },
    /** Moves a picture one step (-1, 1) or to the front (0). */
    moveImage(p, id, step) {
      const order = p.images.map(i => i.id), at = order.indexOf(id), to = step ? Math.min(order.length - 1, Math.max(0, at + step)) : 0;
      order.splice(to, 0, ...order.splice(at, 1));
      S.tx(() => order.forEach((x, n) => q('UPDATE images SET pos=? WHERE id=?').run(n, x)));
    },
    /** Pictures that have no small copy yet, and keeping one. The owner's browser makes them (public/card.js). */
    wantThumbs: () => q('SELECT DISTINCT sha FROM images WHERE sha NOT IN (SELECT sha FROM thumbs WHERE mid IS NOT NULL)').all().map(r => r.sha),
    setThumb(hash, small, mid) { q('INSERT OR REPLACE INTO thumbs(sha, small, mid) VALUES(?,?,?)').run(hash, small, mid); },
    /** The page-sized copy of a picture, or the picture itself. */
    mid: hash => q('SELECT mid FROM thumbs WHERE sha=?').get(hash)?.mid ?? hash,
    captionImage(id, ja, en, locale = null) {
      if (locale !== null && !['auto', 'ja', 'en', 'both', 'hidden'].includes(locale)) throw new Bad('invalid image locale');
      q('UPDATE images SET caption_ja=?, caption_en=?, locale=coalesce(?, locale) WHERE id=?')
        .run(text(ja, 200, 'caption'), text(en, 200, 'caption'), locale, id);
    },
    deleteImage(id) { q('DELETE FROM images WHERE id=?').run(id); S.sweep(); },
    isImage: hash => !!q('SELECT 1 FROM projects WHERE icon=? UNION SELECT 1 FROM images WHERE sha=? UNION SELECT 1 FROM cards WHERE sha=? UNION SELECT 1 FROM thumbs WHERE small=? OR mid=?').get(hash, hash, hash, hash, hash),
    /** The stored link picture with this key, if it was drawn. */
    card(key) { const h = q('SELECT sha FROM cards WHERE key=?').get(key)?.sha; return h && fs.existsSync(blobPath(h)) ? h : null; },
    /** Keeps a link picture and drops the ones no longer wanted. */
    setCard(key, hash, wanted) {
      S.tx(() => {
        q('INSERT OR REPLACE INTO cards VALUES(?,?)').run(key, hash);
        q('DELETE FROM cards WHERE key NOT IN (SELECT value FROM json_each(?))').run(JSON.stringify(wanted));
      });
      S.sweep();
    },

    // Versions
    /** Creates the version or changes the fields given. Publishing it moves the project to the top. */
    saveVersion(project, number, d, { create = true } = {}) {
      if (!/^[0-9A-Za-z][0-9A-Za-z.+_-]{0,63}$/.test(number)) throw new Bad('version: use letters, digits and . + _ -');
      const old = q('SELECT * FROM versions WHERE project_id=? AND number=?').get(project.id, number);
      if (!old && !create) throw new Bad('not found', 404);
      const v = old ?? { channel: 'release', changelog_ja: '', changelog_en: '', published: 0, date: now() };
      const channel = d.channel ?? v.channel;
      if (!Object.hasOwn(CHANNELS, channel)) throw new Bad('channel: release, beta or alpha');
      const published = d.published === undefined ? v.published : d.published ? 1 : 0;
      if (published && !old?.published && !(old && q('SELECT 1 FROM files WHERE version_id=?').get(old.id)))
        throw new Bad('add a file before publishing the version', 409);
      const date = d.date ?? (published && !v.published ? now() : v.date);
      if (Number.isNaN(Date.parse(date))) throw new Bad('date: not a date');
      const ja = d.changelog_ja === undefined ? v.changelog_ja : text(d.changelog_ja, 100000, 'changelog');
      const en = d.changelog_en === undefined ? v.changelog_en : text(d.changelog_en, 100000, 'changelog');
      if (old) q('UPDATE versions SET channel=?, changelog_ja=?, changelog_en=?, published=?, date=? WHERE id=?').run(channel, ja, en, published, date, old.id);
      else q('INSERT INTO versions(project_id, number, channel, changelog_ja, changelog_en, published, date) VALUES(?,?,?,?,?,?,?)').run(project.id, number, channel, ja, en, 0, date);
      if (published && !old.published) q('UPDATE projects SET updated=max(updated, ?) WHERE id=?').run(date, project.id);
      return q('SELECT * FROM versions WHERE project_id=? AND number=?').get(project.id, number);
    },
    /** GitHub releases already dealt with, so a version deleted here does not come back. */
    releaseSeen: (id, tag) => !!q('SELECT 1 FROM releases WHERE project_id=? AND tag=?').get(id, tag),
    markRelease(id, tag) { q('INSERT OR IGNORE INTO releases VALUES(?,?)').run(id, tag); },
    deleteVersion(id) { q('DELETE FROM versions WHERE id=?').run(id); S.sweep(); },

    // Files
    addFile(version, { name, size, hash, loaders, games }) {
      if (!/^[0-9A-Za-z][0-9A-Za-z.+_ -]{0,150}\.(jar|zip|mrpack)$/i.test(name)) throw new Bad('file name: letters and digits, ending in .jar, .zip or .mrpack');
      const l = pick(loaders, LOADERS, 'server type');
      const g = [...new Set(games)].sort(compareVersions);
      if (!g.every(isGameVersion)) throw new Bad('unknown Minecraft version');
      if (!l.length || !g.length) throw new Bad('the server type and the Minecraft versions are needed');
      const old = q('SELECT * FROM files WHERE version_id=? AND name=?').get(version.id, name);
      if (old && old.sha256 !== hash) throw new Bad('a different file with this name is already in this version', 409);
      if (old) q('UPDATE files SET loaders=?, games=? WHERE id=?').run(JSON.stringify(l), JSON.stringify(g), old.id);
      else q('INSERT INTO files(version_id, name, size, sha256, loaders, games) VALUES(?,?,?,?,?,?)').run(version.id, name, size, hash, JSON.stringify(l), JSON.stringify(g));
      return readFile(q('SELECT * FROM files WHERE version_id=? AND name=?').get(version.id, name));
    },
    deleteFile(id) { q('DELETE FROM files WHERE id=?').run(id); S.sweep(); },
    countDownload(project, file) {
      q('UPDATE files SET downloads=downloads+1 WHERE id=?').run(file.id);
      q('INSERT INTO daily VALUES(?,?,1) ON CONFLICT DO UPDATE SET count=count+1').run(project.id, today());
    },
    recentDownloads(id, days) {
      const from = new Date(Date.now() + 9 * 3600e3 - (days - 1) * 864e5).toISOString().slice(0, 10);
      return q('SELECT coalesce(sum(count),0) n FROM daily WHERE project_id=? AND day>=?').get(id, from).n;
    },
    /** Downloads of one work, or of all, for each of the last days. */
    dailyDownloads(id, days) {
      const day = n => new Date(Date.now() + 9 * 3600e3 - n * 864e5).toISOString().slice(0, 10);
      const found = new Map(q('SELECT day, sum(count) n FROM daily WHERE (? IS NULL OR project_id=?) AND day>=? GROUP BY day').all(id, id, day(days - 1)).map(r => [r.day, r.n]));
      return Array.from({ length: days }, (_, i) => day(days - 1 - i)).map(d => ({ day: d, n: found.get(d) ?? 0 }));
    },
    /** Every Minecraft version, with any newer one that a file already names. */
    allGames() { return allVersions(q('SELECT DISTINCT value v FROM files, json_each(files.games)').all().map(r => r.v)); },

    /** Streams an upload to disk while hashing it. The file is named after its content. */
    async keep(stream, limit = config.maxUpload) {
      const at = path.join(tmp, randomBytes(12).toString('hex')), hash = createHash('sha256');
      let size = 0;
      const meter = new Transform({ transform(c, _e, done) { size += c.length; if (size > limit) return done(new Bad('the file is too big', 413)); hash.update(c); done(null, c); } });
      try {
        await pipeline(stream, meter, fs.createWriteStream(at));
        if (!size) throw new Bad('the file is empty');
        const id = hash.digest('hex');
        fs.renameSync(at, blobPath(id));
        return { hash: id, size };
      } catch (e) { fs.rmSync(at, { force: true }); throw e; }
    },
    /** One consistent copy of the database a day, the last seven kept. Files never change, so they need no copy. */
    backup(name = today()) {
      const at = path.join(copies, `shelf-${name}.db`);
      if (fs.existsSync(at)) return null;
      fs.mkdirSync(copies, { recursive: true });
      fs.rmSync(`${at}.part`, { force: true });
      q('VACUUM INTO ?').run(`${at}.part`);
      const copy = new DatabaseSync(`${at}.part`, { readOnly: true });
      const ok = copy.prepare('PRAGMA integrity_check').get().integrity_check === 'ok';
      copy.close();
      if (!ok) { fs.rmSync(`${at}.part`); throw new Error('the backup is damaged'); }
      fs.renameSync(`${at}.part`, at);
      for (const old of S.backups().slice(7)) fs.rmSync(path.join(copies, `shelf-${old}.db`));
      S.sweep();
      return at;
    },
    /** Whether the file of every newest version is in place. */
    filesOk: () => S.projects().every(p => !p.latest || p.latest.files.every(f => fs.statSync(blobPath(f.sha256), { throwIfNoEntry: false })?.size === f.size)),
    /** Days with a copy, newest first. */
    backups: () => fs.existsSync(copies) ? fs.readdirSync(copies).map(f => /^shelf-(\d{4}-\d\d-\d\d)\.db$/.exec(f)?.[1]).filter(Boolean).sort().reverse() : [],
    /** Removes stored files nothing points to, not even a copy. Recent ones stay: they may be about to be used. */
    sweep(age = 3600e3) {
      const inUse = d => d.prepare('SELECT sha256 h FROM files UNION SELECT icon FROM projects WHERE icon IS NOT NULL UNION SELECT sha FROM images').all().map(r => r.h);
      q('DELETE FROM thumbs WHERE sha NOT IN (SELECT sha FROM images)').run();
      const used = new Set([...inUse(db), ...q('SELECT sha FROM cards UNION SELECT small FROM thumbs UNION SELECT mid FROM thumbs WHERE mid IS NOT NULL').all().map(r => r.sha)]); // cards and small copies can be made again, so copies do not hold them
      for (const day of S.backups()) { const copy = new DatabaseSync(path.join(copies, `shelf-${day}.db`), { readOnly: true }); try { for (const h of inUse(copy)) used.add(h); } finally { copy.close(); } }
      for (const f of fs.readdirSync(blobs)) if (!used.has(f) && Date.now() - fs.statSync(path.join(blobs, f)).mtimeMs > age) fs.rmSync(path.join(blobs, f));
    },

    // Signing in
    newSession() {
      const t = randomBytes(32).toString('base64url');
      q('DELETE FROM sessions WHERE expires<?').run(Date.now());
      q('INSERT INTO sessions VALUES(?,?)').run(sha(t), Date.now() + 30 * 864e5);
      return t;
    },
    hasSession: t => !!t && !!q('SELECT 1 FROM sessions WHERE hash=? AND expires>?').get(sha(t), Date.now()),
    endSession: t => q('DELETE FROM sessions WHERE hash=?').run(sha(t ?? '')),
    endAllSessions: () => q('DELETE FROM sessions').run(),
    newToken(name) {
      const t = `shelf_${randomBytes(32).toString('base64url')}`;
      q('INSERT INTO tokens(name, hash, created) VALUES(?,?,?)').run(text(name, 60, 'name') || 'token', sha(t), now());
      return t;
    },
    tokens: () => q('SELECT id, name, created, used FROM tokens ORDER BY id DESC').all(),
    deleteToken: id => q('DELETE FROM tokens WHERE id=?').run(id),
    useToken: t => q('UPDATE tokens SET used=? WHERE hash=?').run(now(), sha(t)).changes > 0,
  };
  return S;
}
