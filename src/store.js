import { openDownloadLog } from './download-log.js';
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
    CREATE TABLE IF NOT EXISTS download_sources(
      file_id INTEGER NOT NULL REFERENCES files ON DELETE CASCADE, day TEXT NOT NULL,
      source TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(file_id,day,source));
    CREATE TABLE IF NOT EXISTS download_adjustments(
      day TEXT PRIMARY KEY, manifest TEXT NOT NULL, applied TEXT NOT NULL, undone TEXT);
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
  const today = (daysAgo = 0, time = Date.now()) => new Date(time + 9 * 3600e3 - daysAgo * 864e5).toISOString().slice(0, 10);
  const sha = s => createHash('sha256').update(s).digest('hex');
  const blobPath = hash => { if (!/^[0-9a-f]{64}$/.test(hash)) throw new Bad('not found', 404); return path.join(blobs, hash); };
  const tx = fn => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };

  function iso(value) {
    if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) throw new Bad('date: not a date');
    return new Date(value).toISOString();
  }
  function refreshDate(id) {
    q(`UPDATE projects SET updated=coalesce(
      (SELECT max(date) FROM versions WHERE project_id=projects.id AND published=1), created)
      WHERE id=?`).run(id);
  }
  // Earlier versions stored offsets as supplied. TEXT ordering needs a single time zone.
  tx(() => {
    for (const row of q('SELECT id,date FROM versions').all()) {
      const normalized = iso(row.date);
      if (row.date !== normalized) q('UPDATE versions SET date=? WHERE id=?').run(normalized, row.id);
    }
    q('UPDATE versions SET published=0 WHERE published=1 AND NOT EXISTS (SELECT 1 FROM files WHERE version_id=versions.id)').run();
    for (const { id } of q('SELECT id FROM projects').all()) refreshDate(id);
  });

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
  // Fetch one set per table, regardless of the number of releases.
  function hydrate(list, drafts, single = false) {
    if (!list.length) return [];
    const restrict = single ? ' AND p.id=?' : '';
    const args = single ? [list[0].id] : [];
    const visible = drafts ? '1' : 'p.published=1';
    const versions = `FROM versions v JOIN projects p ON p.id=v.project_id
      WHERE ${visible}${drafts ? '' : ' AND v.published=1'}${restrict}`;
    const byProject = new Map(list.map(p => [p.id, { versions: [], images: [] }]));
    const byVersion = new Map();
    for (const v of q(`SELECT v.* ${versions} ORDER BY v.date DESC, v.id DESC`).all(...args)) {
      const version = { ...v, files: [] };
      byVersion.set(v.id, version);
      byProject.get(v.project_id).versions.push(version);
    }
    for (const f of q(`SELECT * FROM files WHERE version_id IN (SELECT v.id ${versions}) ORDER BY id`).all(...args))
      byVersion.get(f.version_id).files.push(readFile(f));
    for (const i of q(`SELECT i.*, coalesce(t.small, i.sha) small, coalesce(t.mid, i.sha) mid
        FROM images i JOIN projects p ON p.id=i.project_id LEFT JOIN thumbs t ON t.sha=i.sha
        WHERE ${visible}${restrict} ORDER BY i.pos, i.id`).all(...args))
      byProject.get(i.project_id).images.push({ ...i, size: sizeOf(i.sha) });
    return list.map(p => {
      const { versions, images } = byProject.get(p.id);
      const files = versions.flatMap(v => v.files);
      return {
        ...p, categories: JSON.parse(p.categories), links: JSON.parse(p.links), versions, images,
        latest: versions.find(v => v.published && v.files.length) ?? null,
        games: [...new Set(files.flatMap(f => f.games))].sort(compareVersions),
        loaders: Object.keys(LOADERS).filter(l => files.some(f => f.loaders.includes(l))),
        downloads: files.reduce((n, f) => n + f.downloads, 0),
      };
    });
  }
  let integrity = true;
  const downloadLog = openDownloadLog(dir);
  const S = {
    downloadLog,
    db, tx, blobPath, now, today,
    revision() {
      return q('SELECT total_changes() AS n').get().n + ':' + q('PRAGMA data_version').get().data_version;
    },
    close: () => { cache.clear(); downloadLog.close(); db.close(); },

    // Projects
    projects({ drafts = false } = {}) {
      const list = q(`SELECT * FROM projects ${drafts ? '' : 'WHERE published=1'} ORDER BY updated DESC`).all();
      return hydrate(list, drafts);
    },
    project(slug, { drafts = false } = {}) {
      const p = q('SELECT * FROM projects WHERE slug=?').get(String(slug));
      return p && (drafts || p.published) ? hydrate([p], drafts, true)[0] : null;
    },
    // Revalidate the target after waiting for a request body or a remote download.
    currentProject(project) {
      const live = S.project(project.slug, { drafts: true });
      if (!live || live.id !== project.id || live.created !== project.created || live.source_url !== project.source_url)
        throw new Bad('取得中に作品が変更されました', 409);
      return live;
    },
    downloadFile(slug, number, name, drafts = false) {
      return q(`SELECT p.id project_id, p.slug, v.number, f.version_id, f.id, f.name, f.size, f.sha256 FROM projects p
        JOIN versions v ON v.project_id=p.id JOIN files f ON f.version_id=v.id
        WHERE p.slug=? AND v.number=? AND f.name=? AND (? OR (p.published=1 AND v.published=1))`)
        .get(slug, number, name, Number(drafts));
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
    addImage(id, hash, { path: from = '', ja = '', en = '', locale = 'auto' } = {}) {
      q('INSERT INTO images(project_id, sha, caption_ja, caption_en, path, locale, pos) SELECT ?,?,?,?,?,?, coalesce(max(pos),0)+1 FROM images WHERE project_id=?').run(id, hash, text(ja, 200, 'caption'), text(en, 200, 'caption'), from, locale, id);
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
      if (published && q(`SELECT 1 FROM files WHERE version_id=? AND
          (json_array_length(loaders)=0 OR json_array_length(games)=0)`).get(old.id))
        throw new Bad('対応サーバーと Minecraft のバージョンを確認してください', 409);
      const date = d.date === undefined ? (published && !v.published ? now() : v.date) : iso(d.date);
      const ja = d.changelog_ja === undefined ? v.changelog_ja : text(d.changelog_ja, 100000, 'changelog');
      const en = d.changelog_en === undefined ? v.changelog_en : text(d.changelog_en, 100000, 'changelog');
      if (old) q('UPDATE versions SET channel=?, changelog_ja=?, changelog_en=?, published=?, date=? WHERE id=?').run(channel, ja, en, published, date, old.id);
      else q('INSERT INTO versions(project_id, number, channel, changelog_ja, changelog_en, published, date) VALUES(?,?,?,?,?,?,?)').run(project.id, number, channel, ja, en, 0, date);
      if (published || old?.published) refreshDate(project.id);
      return q('SELECT * FROM versions WHERE project_id=? AND number=?').get(project.id, number);
    },
    /** GitHub releases already dealt with, so a version deleted here does not come back. */
    releaseSeen: (id, tag) => !!q('SELECT 1 FROM releases WHERE project_id=? AND tag=?').get(id, tag),
    markRelease(id, tag) { q('INSERT OR IGNORE INTO releases VALUES(?,?)').run(id, tag); },
    deleteVersion(id) {
      tx(() => {
        const row = q('DELETE FROM versions WHERE id=? RETURNING project_id').get(id);
        if (row) refreshDate(row.project_id);
      });
      S.sweep();
    },

    // Files
    addFile(version, { name, size, hash, loaders, games }, { allowUnknown = false } = {}) {
      if (!/^[0-9A-Za-z][0-9A-Za-z.+_ -]{0,150}\.(jar|zip|mrpack)$/i.test(name)) throw new Bad('file name: letters and digits, ending in .jar, .zip or .mrpack');
      const l = pick(loaders, LOADERS, 'server type');
      const g = [...new Set(games)].sort(compareVersions);
      if (!g.every(isGameVersion)) throw new Bad('unknown Minecraft version');
      if ((!l.length || !g.length) && (!allowUnknown || q('SELECT published FROM versions WHERE id=?').get(version.id)?.published)) throw new Bad('the server type and the Minecraft versions are needed');
      const old = q('SELECT * FROM files WHERE version_id=? AND name=?').get(version.id, name);
      if (old && old.sha256 !== hash) throw new Bad('a different file with this name is already in this version', 409);
      if (old) q('UPDATE files SET loaders=?, games=? WHERE id=?').run(JSON.stringify(l), JSON.stringify(g), old.id);
      else q('INSERT INTO files(version_id, name, size, sha256, loaders, games) VALUES(?,?,?,?,?,?)').run(version.id, name, size, hash, JSON.stringify(l), JSON.stringify(g));
      return readFile(q('SELECT * FROM files WHERE version_id=? AND name=?').get(version.id, name));
    },
    deleteFile(id) {
      tx(() => {
        const row = q(`SELECT v.published, (SELECT count(*) FROM files WHERE version_id=v.id) AS n
          FROM files f JOIN versions v ON v.id=f.version_id WHERE f.id=?`).get(id);
        if (row?.published && row.n === 1) throw new Bad('最後のファイルを削除する前に、この版を下書きに戻してください', 409);
        q('DELETE FROM files WHERE id=?').run(id);
      });
      S.sweep();
    },
    countDownload(file, day, source = 'browser') {
      const counted = source === 'site' || source === 'browser';
      return tx(() => {
        const before = S.revision();
        const saved = q(`INSERT INTO download_sources(file_id,day,source,count)
          SELECT f.id,?,?,1 FROM files f JOIN versions v ON v.id=f.version_id
          WHERE f.id=? AND f.sha256=? AND f.version_id=? AND v.project_id=?
          ON CONFLICT(file_id,day,source) DO UPDATE SET count=count+1`)
          .run(day, source, file.id, file.sha256, file.version_id, file.project_id);
        if (!saved.changes) return null;
        if (counted) {
          q('UPDATE files SET downloads=downloads+1 WHERE id=?').run(file.id);
          q('INSERT INTO daily VALUES(?,?,1) ON CONFLICT DO UPDATE SET count=count+1').run(file.project_id, day);
        }
        return { before, after: S.revision(), counted };
      });
    },
    downloadReport() {
      const sources = q(`SELECT v.project_id, d.source, sum(d.count) n FROM download_sources d
        JOIN files f ON f.id=d.file_id JOIN versions v ON v.id=f.version_id GROUP BY v.project_id,d.source`).all();
      const batches = q(`SELECT day,manifest FROM download_adjustments WHERE undone IS NULL ORDER BY day DESC`).all();
      return { sources, batches: batches.map(row => ({ day: row.day, entries: JSON.parse(row.manifest) })) };
    },
    recentDownloads(id, days) {
      const from = today(days - 1);
      return q('SELECT coalesce(sum(count),0) n FROM daily WHERE project_id=? AND day>=?').get(id, from).n;
    },
    /** Downloads of one work, or of all, for each of the last days. */
    dailyDownloads(id, days) {
      const day = today;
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
    // The frequent probe checks the latest release. A background pass checks all public bytes.
    filesOk() {
      const rows = q(`SELECT f.sha256, f.size FROM projects p JOIN versions v ON v.id=(
        SELECT id FROM versions WHERE project_id=p.id AND published=1 ORDER BY date DESC,id DESC LIMIT 1)
        LEFT JOIN files f ON f.version_id=v.id WHERE p.published=1`).all();
      return integrity && rows.every(f => {
        if (!f.sha256) return false;
        const stat = fs.statSync(blobPath(f.sha256), { throwIfNoEntry: false });
        return stat?.isFile() && stat.size === f.size;
      });
    },
    async verifyFiles() {
      const failed = [];
      for (const { sha256 } of q(`SELECT DISTINCT f.sha256 FROM files f JOIN versions v ON v.id=f.version_id
          JOIN projects p ON p.id=v.project_id WHERE p.published=1 AND v.published=1`).all()) {
        try {
          const hash = createHash('sha256');
          for await (const chunk of fs.createReadStream(blobPath(sha256))) hash.update(chunk);
          if (hash.digest('hex') === sha256) continue;
        } catch { /* missing or unreadable */ }
        failed.push(sha256);
      }
      integrity = !failed.length;
      return failed;
    },
    /** Days with a copy, newest first. */
    backups: () => fs.existsSync(copies) ? fs.readdirSync(copies).map(f => /^shelf-(\d{4}-\d\d-\d\d)\.db$/.exec(f)?.[1]).filter(Boolean).sort().reverse() : [],
    /** Removes stored files nothing points to, not even a copy. Recent ones stay: they may be about to be used. */
    sweep(age = 3600e3) {
      const inUse = d => d.prepare('SELECT sha256 h FROM files UNION SELECT icon FROM projects WHERE icon IS NOT NULL UNION SELECT sha FROM images').all().map(r => r.h);
      q('DELETE FROM thumbs WHERE sha NOT IN (SELECT sha FROM images)').run();
      const used = new Set([...inUse(db), ...q('SELECT sha FROM cards UNION SELECT small FROM thumbs UNION SELECT mid FROM thumbs WHERE mid IS NOT NULL').all().map(r => r.sha)]); // cards and small copies can be made again, so copies do not hold them
      // Manual rollback copies live until their owner removes them.
      const saved = fs.existsSync(copies) ? fs.readdirSync(copies).filter(f => /^(shelf-\d{4}-\d\d-\d\d|before-restore-.+)\.db$/.test(f)) : [];
      for (const name of saved) {
        const copy = new DatabaseSync(path.join(copies, name), { readOnly: true });
        try { for (const h of inUse(copy)) used.add(h); } finally { copy.close(); }
      }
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
