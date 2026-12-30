// Takes each request to the right page, file or API call.
import { createHash, randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { gzip } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import * as admin from './admin.js';
import { allCards, siteCard } from './cards.js';
import { checkLogin, checkPassword, hasPassword, limiter, ownerEmail, setLogin } from './auth.js';
import { parseRange } from './games.js';
import { imageSize, imageType } from './images.js';
import { inspectJar } from './jar.js';
import { markdown } from './markdown.js';
import { Bad } from './store.js';
import { statusPage, statusSource } from './status.js';
import * as views from './views.js';

const ASSETS = path.join(import.meta.dirname, '..', 'public');
const MIME = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";

const head = (file, n = 16) => { const fd = fs.openSync(file); try { const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, 0); return b; } finally { fs.closeSync(fd); } };

async function body(req, max = 1 << 20) {
  const parts = []; let n = 0;
  for await (const c of req) { if ((n += c.length) > max) throw new Bad('too big', 413); parts.push(c); }
  return Buffer.concat(parts).toString('utf8');
}
/** A form's fields. A checkbox that is off is missing, so callers name the fields they expect. */
async function form(req) {
  const f = new URLSearchParams(await body(req, 2 << 20));
  return { get: k => f.get(k) ?? '', all: k => f.getAll(k), has: k => f.has(k), ...Object.fromEntries(f) };
}

/** Crawlers fetch every link. They say so, or claim to be a browser without the headers that every browser sends. */
export const isRobot = h => {
  const agent = h['user-agent'] ?? '';
  return !agent || /bot|crawl|spider|scan|preview|headless|monitor/i.test(agent) || (/^Mozilla/.test(agent) && !h['sec-fetch-mode']);
};

export function createApp(store, releases) {
  const tries = limiter(8, 15 * 60e3), counted = new Map();
  const salt = randomBytes(16), small = new Map(), checks = statusSource();

  const ipOf = req => (config.ipHeader && String(req.headers[config.ipHeader] ?? '').split(',')[0].trim()) || req.socket.remoteAddress || '';
  const cookie = req => /(?:^|;\s*)shelf=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
  const secure = config.url.startsWith('https:') ? '; Secure' : '';

  const send = (res, status, type, data, headers = {}) => {
    if (/^text|json|xml|javascript/.test(type) && data.length > 1400) {
      headers = { ...headers, vary: 'accept-encoding' };
      if (/\bgzip\b/.test(res.req.headers['accept-encoding'] ?? '')) {
        return gzip(data, (err, bytes) => {
          if (res.destroyed) return;
          if (!err) headers['content-encoding'] = 'gzip';
          res.writeHead(status, { 'content-type': type, ...headers });
          res.end(err ? data : bytes);
        });
      }
    }
    res.writeHead(status, { 'content-type': type, ...headers }); res.end(data);
  };
  const page = (res, h, status = 200) => send(res, status, 'text/html; charset=utf-8', String(h), { 'cache-control': 'no-cache, no-transform' }); // no-transform: a proxy must not add scripts (Cloudflare's analytics)
  const json = (res, o, status = 200) => send(res, status, 'application/json; charset=utf-8', JSON.stringify(o), { 'cache-control': 'no-cache' });
  const go = (res, to) => { res.writeHead(303, { location: to }); res.end(); };

  /** One visitor counts once a day for each file, so repeated clicks do not raise the number. */
  function record(key, file) {
    const today = store.today();
    if (!counted.has(today)) { counted.clear(); counted.set(today, new Set()); }
    const seen = counted.get(today);
    if (seen.has(key) || seen.size >= 1e6) return;
    store.countDownload(file, today);
    seen.add(key);
  }

  async function streamBlob(req, res, hash, file = null, isAdmin = false) {
    const handle = await fs.promises.open(store.blobPath(hash), 'r').catch(() => {
      throw new Bad('File unavailable', 503);
    });
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || !stat.size || (file && stat.size !== file.size)) throw new Bad('File unavailable', 503);
      const etag = `"${hash}"`;
      if (req.headers['if-none-match'] === etag) { res.writeHead(304, { etag }); res.end(); return; }
      const headers = { 'content-length': stat.size, etag };
      if (file) {
        headers['content-disposition'] = `attachment; filename="${file.name}"`;
        headers['content-type'] = file.name.endsWith('.jar') ? 'application/java-archive' : 'application/zip';
        headers['cache-control'] = 'private, no-cache';
      } else {
        const head = Buffer.alloc(16);
        await handle.read(head, 0, head.length, 0);
        headers['content-type'] = imageType(head) ?? 'application/octet-stream';
        headers['cache-control'] = 'public, max-age=31536000, immutable';
      }
      res.writeHead(200, headers);
      if (req.method === 'HEAD') { res.end(); return; }
      const key = file && !isAdmin && !isRobot(req.headers) && createHash('sha256').update(salt).update(`${ipOf(req)} ${file.id}`).digest('base64').slice(0, 16);
      const source = handle.createReadStream({ start: 0, end: stat.size - 1 });
      if (key) res.once('finish', () => {
        if (source.bytesRead !== file.size) return;
        try { record(key, file); }
        catch (e) { console.error('download count failed', e); }
      });
      try { await pipeline(source, res); }
      catch (e) { if (e.code === 'ERR_STREAM_PREMATURE_CLOSE' || e.code === 'ECONNRESET') return; throw e; }
    } finally { await handle.close(); }
  }

  /** Keeps an uploaded jar and adds it to a version, filling in what the sender left out. */
  async function takeFile(req, p, { number, name, loaders, games, channel }) {
    const kept = await store.keep(req);
    const info = kept.size < 64 << 20 ? inspectJar(fs.readFileSync(store.blobPath(kept.hash))) : { loaders: [] };
    number ||= info.version;
    if (!number) throw new Bad('ファイルから番号を読み取れませんでした（the version number is needed）');
    const l = loaders?.length ? loaders : info.loaders;
    const all = store.allGames();
    // Unknown compatibility stays blank until an editor or an explicit API request fills it in.
    const g = games ? parseRange(games, all) : info.games ?? [];
    return store.tx(() => {
      const existing = store.project(p.slug, { drafts: true })?.versions.find(v => v.number === number);
      const prior = existing?.files.find(f => f.name === name);
      const same = prior?.sha256 === kept.hash;
      if (existing?.published && prior && !same) throw new Bad('この版にはもう同じ名前のファイルがあります', 409);
      const v = store.saveVersion(p, number, existing ? {} : { channel: channel ?? (/^0\.|beta/i.test(number) ? 'beta' : /alpha/i.test(number) ? 'alpha' : 'release') });
      return { version: v, file: store.addFile(v, { name, ...kept, loaders: same && !loaders?.length && prior.loaders.length ? prior.loaders : l,
        games: same && !games && prior.games.length ? prior.games : g }, { allowUnknown: true }) };
    });
  }

  const shape = p => ({
    slug: p.slug, name: p.name, type: p.type, categories: p.categories, summary: { ja: p.summary_ja, en: p.summary_en }, license: p.license,
    url: `${config.url}/p/${p.slug}`, icon: p.icon && `${config.url}/media/${p.icon}`, source: p.source_url || null, links: p.links, downloads: p.downloads,
    loaders: p.loaders, game_versions: p.games, updated: p.updated, latest: p.latest && shapeVersion(p, p.latest),
  });
  const shapeVersion = (p, v) => ({
    number: v.number, channel: v.channel, published: !!v.published, date: v.date, changelog: { ja: v.changelog_ja, en: v.changelog_en }, url: `${config.url}/p/${p.slug}/v/${encodeURIComponent(v.number)}`,
    files: v.files.map(f => ({ name: f.name, size: f.size, sha256: f.sha256, loaders: f.loaders, game_versions: f.games, downloads: f.downloads, url: config.url + views.fileUrl(p, v, f) })),
  });

  async function api(req, res, parts, url) {
    const auth = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
    const reading = req.method === 'GET' || req.method === 'HEAD';
    if (!reading || auth) {
      const ip = `api ${ipOf(req)}`;
      if (tries.blocked(ip)) throw new Bad('too many tries', 429);
      if (!auth || !store.useToken(auth)) { tries.hit(ip); throw new Bad('a valid token is needed', 401); }
    }
    const [what, slug, versions, number, files] = parts;
    if (what !== 'projects') throw new Bad('not found', 404);
    if (!slug) { if (!reading) throw new Bad('method not allowed', 405); return json(res, { projects: store.projects().map(p => shape(p)) }); }
    const p = store.project(slug, { drafts: !!auth });
    if (!p) throw new Bad('not found', 404);
    if (reading) {
      if (!versions) return json(res, shape(p));
      if (versions === 'latest') {
        const hit = views.choose(p, url.searchParams.get('mc'), url.searchParams.get('on'));
        if (!hit) throw new Bad('not found', 404);
        return json(res, { ...shapeVersion(p, { ...hit.v, files: [hit.f] }) });
      }
      if (versions !== 'versions') throw new Bad('not found', 404);
      if (!number) return json(res, { versions: p.versions.map(v => shapeVersion(p, v)) });
      const v = p.versions.find(v => v.number === number);
      if (!v) throw new Bad('not found', 404);
      return json(res, shapeVersion(p, v));
    }
    if (versions !== 'versions' || !number) throw new Bad('not found', 404);
    if (req.method === 'PUT' && files === 'files' && parts[5]) {
      const g = k => url.searchParams.get(k);
      const { file } = await takeFile(req, p, { number, name: parts[5], loaders: g('loaders')?.split(',').filter(Boolean), games: g('mc'), channel: g('channel') ?? undefined });
      return json(res, { name: file.name, sha256: file.sha256, loaders: file.loaders, game_versions: file.games }, 201);
    }
    if (req.method === 'PATCH' && !files) {
      let d; try { d = JSON.parse(await body(req)); } catch (e) { if (e instanceof Bad) throw e; throw new Bad('not JSON'); }
      if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Bad('expected a JSON object');
      if ('published' in d && typeof d.published !== 'boolean') throw new Bad('published: expected a boolean');
      for (const key of ['channel', 'date', 'changelog_ja', 'changelog_en'])
        if (key in d && typeof d[key] !== 'string') throw new Bad(key + ': expected a string');
      store.tx(() => store.saveVersion(p, number, { channel: d.channel, changelog_ja: d.changelog_ja, changelog_en: d.changelog_en, published: d.published, date: d.date }, { create: false }));
      const now = store.project(slug, { drafts: true });
      return json(res, shapeVersion(now, now.versions.find(v => v.number === number)));
    }
    throw new Bad('method not allowed', 405);
  }

  const signIn = res => res.setHeader('set-cookie', `shelf=${store.newSession()}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000${secure}`);

  async function adminPages(req, res, parts, url, c) {
    const post = req.method === 'POST' || req.method === 'PUT';
    if (parts[0] === 'login') {
      if (!post) return c.admin ? go(res, '/admin') : page(res, admin.loginPage(c, !hasPassword() && 'パスワードがまだありません。npm run password で決めてください。', !!ownerEmail()));
      const ip = ipOf(req), own = !!ownerEmail();
      if (tries.blocked(ip)) return page(res, admin.loginPage(c, '間違いが続いたので、15 分ほど待ってください。', own), 429);
      const f = await form(req);
      if (!checkLogin(f.get('email'), f.get('password'))) { tries.hit(ip); return page(res, admin.loginPage(c, own ? 'メールアドレスかパスワードが違います。' : 'パスワードが違います。', own, f.get('email')), 401); }
      tries.clear(ip);
      signIn(res);
      return go(res, '/admin');
    }
    if (!c.admin) { if (req.method === 'PUT') throw new Bad('ログインし直してください', 401); return go(res, '/admin/login'); }
    if (!parts.length) return page(res, admin.homePage(c, store.projects({ drafts: true }), store.allGames(), store.recentDownloads, releases?.status, store.dailyDownloads(null, 30), store.isImage));
    if (parts[0] === 'logout' && post) { store.endSession(cookie(req)); res.setHeader('set-cookie', 'shelf=; Path=/; Max-Age=0'); return go(res, '/'); }
    if (parts[0] === 'account') {
      if (!post) return page(res, admin.accountPage(c, ownerEmail(), { saved: url.searchParams.has('saved') }));
      const f = await form(req), ip = ipOf(req), no = (error, status = 400) => page(res, admin.accountPage(c, f.get('email'), { error }), status);
      if (tries.blocked(ip)) return no('間違いが続いたので、15 分ほど待ってください。', 429);
      if (!checkPassword(f.get('password'))) { tries.hit(ip); return no('今のパスワードが違います。', 401); }
      if (f.get('next') !== f.get('again')) return no('新しいパスワードが 2 つで違います。');
      try { setLogin({ email: f.get('email'), password: f.get('next') || undefined }); } catch (e) { if (e instanceof Bad) return no(e.message); throw e; }
      tries.clear(ip); store.endAllSessions(); signIn(res);
      return go(res, '/admin/account?saved');
    }
    if (parts[0] === 'releases' && post && releases) { await releases.check(); return go(res, '/admin'); }
    if (parts[0] === 'preview' && post) return send(res, 200, 'text/html; charset=utf-8', markdown(await body(req)));
    if (parts[0] === 'tokens') {
      let fresh;
      if (post) { const f = await form(req); if (f.has('delete')) store.deleteToken(Number(f.get('delete'))); else fresh = store.newToken(f.get('name')); }
      return page(res, admin.tokensPage(c, store.tokens(), fresh));
    }
    if (parts[0] === 'cards') { // link pictures, drawn by card.js
      const cards = allCards(store.projects({ drafts: true }));
      if (!post) return json(res, { cards: cards.filter(x => !store.card(x.key)), thumbs: store.wantThumbs() });
      if (!cards.some(x => x.key === parts[1])) throw new Bad('not found', 404);
      const { hash } = await store.keep(req, 4 << 20);
      if (String(imageSize(fs.readFileSync(store.blobPath(hash)))) !== '1200,630') throw new Bad('a 1200x630 PNG or JPEG is needed');
      store.setCard(parts[1], hash, cards.map(x => x.key));
      return json(res, { ok: true });
    }
    if (parts[0] === 'thumbs' && req.method === 'PUT') { // small copies of the pictures, made by card.js
      if (!store.wantThumbs().includes(parts[1])) throw new Bad('not found', 404);
      const own = store.blobPath(parts[1]), full = fs.statSync(own).size, still = imageType(head(own)) !== 'image/gif'; // a copy of a GIF would not move
      const { hash, size } = await store.keep(req, 4 << 20);
      if (!imageType(head(store.blobPath(hash)))) throw new Bad('a picture is needed');
      const copy = size < full && still ? hash : parts[1];
      if (parts[2] === 'small') small.set(parts[1], copy); // kept once both have come
      else if (small.has(parts[1])) { store.setThumb(parts[1], small.get(parts[1]), copy); small.delete(parts[1]); }
      else throw new Bad('send the small one first');
      return json(res, { ok: true });
    }
    const settings = f => ({ name: f.get('name'), slug: f.get('slug'), type: f.get('type'), license: f.get('license'), source_url: f.get('source_url'), categories: f.all('categories'), links: f.all('link_url').map((url, i) => ({ url, ja: f.all('link_ja')[i], en: f.all('link_en')[i] })) });
    if (parts[0] === 'new') return post ? go(res, `/admin/p/${store.saveProject(null, settings(await form(req)))}`) : page(res, admin.newPage(c));
    if (parts[0] !== 'p') return notFound(res, c);
    const p = store.project(parts[1], { drafts: true });
    if (!p) return notFound(res, c);
    const at = `/admin/p/${p.slug}`, [, , what, number, act] = parts;

    if (req.method === 'PUT') { // uploads sent by admin.js: the body is the file
      let name;
      try { name = decodeURIComponent(String(req.headers['x-name'] ?? '')); } catch { throw new Bad('the file name is not readable'); }
      if (what === 'icon' || what === 'image') {
        const { hash } = await store.keep(req, 10 << 20);
        if (!imageType(head(store.blobPath(hash)))) throw new Bad('PNG、JPEG、WebP、GIF の画像を選んでください');
        if (what === 'icon') store.setIcon(p.id, hash); else store.addImage(p.id, hash);
        return json(res, { to: `${at}/images` });
      }
      if (what === 'file') { const { version } = await takeFile(req, p, { number: url.searchParams.get('number') || undefined, name }); return json(res, { to: `${at}/v/${encodeURIComponent(version.number)}` }); }
      throw new Bad('not found', 404);
    }
    if (!what && !post) return page(res, admin.overviewPage(c, p, store.dailyDownloads(p.id, 30), store.isImage));
    if (!number && ['text', 'images', 'versions', 'settings'].includes(what) && !post) return page(res, admin[`${what}Page`](c, p));
    if (what === 'text' && post) { const f = await form(req); store.saveProject(p.slug, { ...p, summary_ja: f.get('summary_ja'), summary_en: f.get('summary_en'), body_ja: f.get('body_ja'), body_en: f.get('body_en') }); return go(res, `${at}/text?saved`); }
    if (what === 'settings' && post) { const slug = store.saveProject(p.slug, { ...p, ...settings(await form(req)) }); return go(res, `/admin/p/${slug}/settings?saved`); }
    if (what === 'publish' && post) { store.saveProject(p.slug, { ...p, published: (await form(req)).get('on') === '1' }); return go(res, `${at}?saved`); }
    if (what === 'sync' && post) {
      const on = (await form(req)).get('on') === '1';
      store.saveProject(p.slug, { ...p, sync: on });
      if (on && releases) await releases.check();
      return go(res, `${at}/text`);
    }
    if (what === 'delete' && post) { store.deleteProject(p.slug); return go(res, '/admin'); }
    if (what === 'image' && post) {
      const f = await form(req), id = Number(f.get('id'));
      if (!p.images.some(i => i.id === id)) throw new Bad('not found', 404);
      if (f.has('delete')) store.deleteImage(id); else if (f.has('zoom')) store.focusImage(id, f.get('x'), f.get('y'), f.get('zoom')); else if (f.has('move')) store.moveImage(p, id, Number(f.get('move'))); else store.captionImage(id, f.get('caption_ja'), f.get('caption_en'), f.get('locale'));
      return go(res, `${at}/images${f.has('move') || f.has('delete') ? '' : '?saved'}`);
    }
    const v = what === 'v' && p.versions.find(v => v.number === number);
    if (!v) return notFound(res, c);
    const here = `${at}/v/${encodeURIComponent(v.number)}`;
    if (!act) {
      if (!post) return page(res, admin.versionForm(c, p, v, store.allGames()));
      const f = await form(req);
      store.tx(() => store.saveVersion(p, v.number, { channel: f.get('channel'), changelog_ja: f.get('changelog_ja'), changelog_en: f.get('changelog_en'), published: f.has('published') }));
      return go(res, `${here}?saved`);
    }
    if (act === 'delete' && post) { store.deleteVersion(v.id); return go(res, `${at}/versions`); }
    if (act === 'file' && post) {
      const f = await form(req), file = v.files.find(x => x.id === Number(f.get('id')));
      if (!file) throw new Bad('not found', 404);
      if (f.has('delete')) store.deleteFile(file.id);
      else store.addFile(v, { name: file.name, size: file.size, hash: file.sha256, loaders: f.all('loaders'), games: parseRange(f.get('games').replace(/–/g, '-'), store.allGames()) });
      return go(res, here);
    }
    return notFound(res, c);
  }

  const notFound = (res, c) => page(res, views.messagePage(c, c.t('ページがありません', 'Page not found'), c.t('アドレスが変わったか、公開が終わったのかもしれません。', 'It may have moved or been taken down.')), 404);

  function publicPages(req, res, parts, url, c) {
    const [a, slug, tab, number] = parts, drafts = c.admin;
    if (!a) return page(res, views.listPage(c, drafts ? store.projects({ drafts }) : c.works(), store.allGames()));
    if (a === 'about' && !slug) return page(res, views.aboutPage(c));
    if (a === 'updates' && !slug) return page(res, views.updatesPage(c, c.works()));
    if (a === 'feed.xml' && !slug) return send(res, 200, 'application/atom+xml; charset=utf-8', String(views.feed(c, store.projects())));
    if (a === 'p' && slug && parts.length <= 4) {
      const p = store.project(slug, { drafts });
      if (!p) return notFound(res, c);
      const games = store.allGames();
      if (!tab) return page(res, views.projectPage(c, p, games, 'about'));
      if (tab === 'feed.xml' && !number) return send(res, 200, 'application/atom+xml; charset=utf-8', String(views.feed(c, [], p)));
      if ((tab === 'versions' || tab === 'images') && !number) return page(res, views.projectPage(c, p, games, tab));
      const v = tab === 'v' && p.versions.find(v => v.number === number);
      if (v) return page(res, views.projectPage(c, p, games, 'versions', v));
    }
    return notFound(res, c);
  }

  return async (req, res) => {
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'strict-origin-when-cross-origin');
    res.setHeader('content-security-policy', CSP);
    let c, isApi = false;
    try {
      const url = new URL(req.url, 'http://x');
      let parts; try { parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent); } catch { throw new Bad('bad address'); }
      const isAdmin = store.hasSession(cookie(req)), lang = parts[0] === 'en' ? 'en' : 'ja';
      let catalog;
      const works = () => catalog ??= store.projects();
      c = views.context({ lang, admin: isAdmin, url, works, mid: store.mid, theme: /(?:^|;\s*)theme=(light|dark)(?:;|$)/.exec(req.headers.cookie ?? '')?.[1], card: (card = siteCard(works(), lang)) => store.card(card.key) });
      if (lang === 'en') parts.shift();
      const reading = req.method === 'GET' || req.method === 'HEAD';
      if (parts[0] === 'api' && parts[1] === 'v1') { isApi = true; return await api(req, res, parts.slice(2), url); }
      if (parts[0] === 'admin') {
        res.setHeader('cache-control', 'no-store');
        isApi = req.method === 'PUT';
        // Changes are only taken from our own pages.
        if (!reading && new URL(req.headers.origin ?? 'http://none').host !== req.headers.host) throw new Bad('別のサイトからの操作は受け付けません', 403);
        return await adminPages(req, res, parts.slice(1), url, c);
      }
      if (!reading) throw new Bad('method not allowed', 405);
      if (parts[0] === 'assets' && parts.length === 2 && /^[\w.-]+$/.test(parts[1])) {
        const file = path.join(ASSETS, parts[1]), type = MIME[path.extname(file)];
        if (type && fs.existsSync(file)) return send(res, 200, type, fs.readFileSync(file), { 'cache-control': 'public, max-age=300' });
      }
      if (parts[0] === 'media' && parts.length === 2 && store.isImage(parts[1])) {
        return await streamBlob(req, res, parts[1]);
      }
      if (parts[0] === 'files' && parts.length === 4) {
        const file = store.downloadFile(parts[1], parts[2], parts[3], isAdmin);
        if (file) return await streamBlob(req, res, file.sha256, file, isAdmin);
      }
      // Search engines ask for this address before they read any page.
      if (url.pathname === '/favicon.ico') return send(res, 200, 'image/x-icon', fs.readFileSync(path.join(ASSETS, 'favicon.ico')), { 'cache-control': 'public, max-age=86400' });
      if (url.pathname === '/robots.txt') return send(res, 200, 'text/plain; charset=utf-8', `User-agent: *\nDisallow: /admin\nDisallow: /files/\nDisallow: /api/\n\nSitemap: ${config.url}/sitemap.xml\n`);
      if (url.pathname === '/sitemap.xml') return send(res, 200, 'application/xml; charset=utf-8', String(views.sitemap(store.projects())));
      // Read by the checks behind the status page.
      if (url.pathname === '/health') return send(res, 200, 'text/plain', 'ok');
      if (url.pathname === '/health/files') { const ok = store.filesOk(); return json(res, { ok }, ok ? 200 : 503); }
      if (url.pathname === '/health/releases') { const ok = releases?.working() ?? true; return json(res, { ok }, ok ? 200 : 503); }
      if (parts[0] === 'status' && parts.length === 1 && config.status) return page(res, statusPage(c, await checks()));
      return publicPages(req, res, parts, url, c);
    } catch (e) {
      const known = e instanceof Bad || e instanceof RangeError, status = e.status ?? (known ? 400 : 500);
      if (!known) console.error(new Date().toISOString(), req.method, req.url, e);
      if (res.headersSent) return res.destroy();
      const message = known ? e.message : 'サーバーで問題が起きました';
      if (!req.complete) res.setHeader('connection', 'close');
      if (isApi || !c) return json(res, { error: message }, status);
      return page(res, views.messagePage(c, c.t('うまくいきませんでした', 'Something went wrong'), message), status);
    }
  };
}
