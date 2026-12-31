import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { after, before, test } from 'node:test';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shelf-'));
process.env.DATA_DIR = dir;
const { createApp, isRobot } = await import('../src/app.js');
const { projectCard } = await import('../src/cards.js');
const { checkLogin, setLogin } = await import('../src/auth.js');
const { formatRange, modRange, parseRange } = await import('../src/games.js');
const { inspectJar } = await import('../src/jar.js');
const { markdown } = await import('../src/markdown.js');
const { groups, support } = await import('../src/support.js');
const { report, statusPage, statusSource } = await import('../src/status.js');
const { context } = await import('../src/views.js');
const { openStore } = await import('../src/store.js');
const { changelogOf, releaseWatcher, splitNotes, supports } = await import('../src/releases.js');

/** A one-file zip, enough to look like a plugin. */
function zip(name, text) {
  const n = Buffer.from(name), raw = Buffer.from(text), d = deflateRawSync(raw), local = Buffer.alloc(30), mid = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50); local.writeUInt16LE(8, 8); local.writeUInt32LE(d.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(n.length, 26);
  mid.writeUInt32LE(0x02014b50); mid.writeUInt16LE(8, 10); mid.writeUInt32LE(d.length, 20); mid.writeUInt32LE(raw.length, 24); mid.writeUInt16LE(n.length, 28);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + n.length, 12); end.writeUInt32LE(30 + n.length + d.length, 16);
  return Buffer.concat([local, n, d, mid, n, end]);
}
const jar = v => zip('plugin.yml', `name: Demo\nversion: '${v}'\napi-version: '1.21.8'\n`);

let store, server, base, token;
const browserHeaders = { 'user-agent': 'Mozilla/5.0', 'sec-fetch-user': '?1', 'sec-fetch-dest': 'document' };
const browserGet = url => fetch(url, { headers: browserHeaders });
const call = (method, at, body, headers = {}) => fetch(base + at, { method, body, headers, redirect: 'manual' });
const api = (method, at, body) => call(method, `/api/v1/projects/${at}`, body, { authorization: `Bearer ${token}` });

before(async () => {
  store = openStore(dir);
  setLogin({ password: 'test-password' });
  token = store.newToken('test');
  for (const slug of ['demo', 'hidden']) store.saveProject(null, { slug, name: slug, type: 'plugin', categories: ['economy'], published: slug === 'demo', summary_ja: 'お店' });
  server = http.createServer(createApp(store));
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); server.closeAllConnections(); store.close(); fs.rmSync(dir, { recursive: true }); });

test('Minecraft versions read and write as ranges', () => {
  assert.equal(formatRange(parseRange('1.21.8-26.3')), '1.21.8–26.3');
  assert.equal(formatRange(['1.20.6', '26.3', '26.2']), '1.20.6, 26.2–26.3');
  assert.throws(() => parseRange('1.21.8-9.9'), RangeError);
  assert.throws(() => parseRange('<script>'), RangeError);
});

test('A mod says which Minecraft versions it runs on', () => {
  const all = ['1.21.5', '1.21.6', '1.21.7', '1.21.8', '1.21.11', '26.3', '26.4', '26.4.1'];
  for (const [says, games] of [['1.21.8', ['1.21.8']], ['~26.4', ['26.4', '26.4.1']], ['>=1.21.6 <=1.21.8', ['1.21.6', '1.21.7', '1.21.8']], [['1.21.5', '26.3'], ['1.21.5', '26.3']],
    ['[1.21.6,1.21.8]', ['1.21.6', '1.21.7', '1.21.8']], ['[26.4,26.4.1)', ['26.4']], ['[26.3]', ['26.3']], ['>=1.21', []], ['[26.1,)', []], ['*', []], [undefined, []]]) assert.deepEqual(modRange(says, all), games, String(says));
  assert.deepEqual(inspectJar(zip('fabric.mod.json', '{"name":"Demo","version":"1.0+1.21.8","depends":{"minecraft":">=1.21.6 <=1.21.8"}}')).games, ['1.21.6', '1.21.7', '1.21.8']);
  assert.deepEqual(inspectJar(zip('META-INF/neoforge.mods.toml', '[[mods]]\ndisplayName="Demo"\nversion="1.0"\n[[dependencies.demo]]\nmodId="neoforge"\nversionRange="[21.8,)"\n[[dependencies.demo]]\nmodId="minecraft"\nversionRange="[1.21.8,1.21.9)"\n')).games, ['1.21.8']);
});

test('Works show what their newest version runs on, one row for each group of servers', () => {
  const file = (loaders, ...games) => ({ loaders, games });
  assert.deepEqual(groups([file(['paper', 'purpur'], '1.21.1', '26.3'), file(['fabric'], '1.21.1'), file(['fabric'], '26.3'), file(['neoforge'], '26.3')]),
    [[['paper', 'purpur', 'fabric'], ['1.21.1', '26.3']], [['neoforge'], ['26.3']]]);
  const games = ['1.20.6', '1.21', '1.21.1', '26.3', '26.4'], work = (name, ...files) => ({ name, slug: name, latest: { number: '1.0', files } });
  const page = String(support([work('a', file(['paper'], '1.21', '1.21.1', '26.4')), { name: 'none', slug: 'none', latest: null }], games));
  assert.ok(!page.includes('1.20.6') && !page.includes('none'));
  assert.match(page, /colspan="2" class="first"><a href="\/admin\/p\/a\/v\/1\.0" title="a 1\.0: 1\.21–1\.21\.1"/);
  assert.match(String(support([work('a', file(['paper'], '26.3'))], games)), /最新の 26\.4 [^]*まだ<\/td><\/tr>/);
  assert.match(page, /対応<\/td><\/tr>/);
  assert.ok(!page.includes("class=\"more\""));
});

test('Markdown never lets HTML or script links through', () => {
  assert.equal(markdown('<img src=x onerror=alert(1)>'), '<p>&lt;img src=x onerror=alert(1)&gt;</p>');
  assert.ok(!markdown('[a](javascript:alert(1))').includes('href'));
  assert.ok(!markdown('[a](//evil.example)').includes('href'));
  assert.match(markdown('[a](https://x.example/"onclick="x)'), /href="https:\/\/x\.example\/&quot;onclick=&quot;x"/);
  assert.equal(markdown('**a** `b|<c>`'), '<p><strong>a</strong> <code>b|&lt;c&gt;</code></p>');
  assert.equal(markdown('- a\n  - b\n- c'), '<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>');
  assert.match(markdown('| a | b |\n|---|---|\n| `x\\|y` | 2 |'), /<td><code>x\|y<\/code><\/td><td>2<\/td>/);
  assert.equal(markdown('日本語の\n文章'), '<p>日本語の文章</p>');
});

test('A jar tells its version and server', () => {
  assert.deepEqual(inspectJar(jar('1.2.3')), { name: 'Demo', version: '1.2.3', loaders: ['paper', 'purpur'], oldest: '1.21.8', games: [] });
  assert.deepEqual(inspectJar(Buffer.from('not a zip')).loaders, []);
});

test('A release goes from upload to download, and counts once per visitor', async () => {
  assert.equal((await call('PUT', '/api/v1/projects/demo/versions/1.0.0/files/Demo-1.0.0.jar', jar('1.0.0'))).status, 401);
  const up = await api('PUT', 'demo/versions/1.0.0/files/Demo-1.0.0.jar?mc=1.21.8-26.3', jar('1.0.0'));
  assert.equal(up.status, 201);
  assert.deepEqual((await up.json()).loaders, ['paper', 'purpur']);
  const file = '/files/demo/1.0.0/Demo-1.0.0.jar';
  assert.equal((await call('GET', file)).status, 404, 'a draft is not served');
  assert.equal((await api('PATCH', 'demo/versions/1.0.0', JSON.stringify({ published: true, changelog_ja: '最初の版' }))).status, 200);
  for (let i = 0; i < 2; i++) {
    const r = await browserGet(base + file);
    assert.match(r.headers.get('content-disposition'), /^attachment/);
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), jar('1.0.0'));
  }
  const p = await (await call('GET', '/api/v1/projects/demo')).json();
  assert.equal(p.downloads, 1);
  assert.equal((await api('PUT', 'demo/versions/1.0.0/files/Demo-1.0.0.jar', jar('9'))).status, 409, 'a published file cannot be swapped');
  assert.equal((await call('GET', '/api/v1/projects/demo/latest?mc=26.3&on=paper')).status, 200);
  assert.equal((await call('GET', '/api/v1/projects/demo/latest?mc=1.20.6&on=paper')).status, 404);
});

test('A version without files cannot be published', async () => {
  assert.throws(() => store.saveVersion(store.project('demo'), '2.0.0', { published: true }), /add a file/);
});

test('Drafts stay hidden from visitors', async () => {
  for (const at of ['/p/hidden', '/en/p/hidden', '/api/v1/projects/hidden']) assert.equal((await call('GET', at)).status, 404);
  assert.ok(!(await (await call('GET', '/')).text()).includes('/p/hidden'));
  assert.ok((await (await call('GET', '/?q=%E3%81%8A%E5%BA%97&mc=26.3&on=paper')).text()).split('<footer')[0].includes('/p/demo'));
  assert.ok(!(await (await call('GET', '/?mc=1.20.6')).text()).split('<footer')[0].includes('/p/demo'));
  assert.ok(!(await (await call('GET', '/?cat=chat')).text()).split('<footer')[0].includes('/p/demo'));
});

test('Only the owner gets into the admin pages, and only from our own site', async () => {
  const f = (origin, password) => call('POST', '/admin/login', new URLSearchParams({ password }), origin ? { origin } : {});
  assert.equal((await call('GET', '/admin')).headers.get('location'), '/admin/login');
  assert.equal((await f('https://evil.example', 'test-password')).status, 403);
  assert.equal((await f('', 'test-password')).status, 403);
  assert.equal((await f(base, 'wrong')).status, 401);
  const ok = await f(base, 'test-password'), cookie = ok.headers.get('set-cookie').split(';')[0];
  assert.equal(ok.status, 303);
  assert.equal((await call('GET', '/admin', undefined, { cookie })).status, 200);
  assert.equal((await call('GET', '/p/hidden', undefined, { cookie })).status, 200);
  assert.equal((await call('POST', '/admin/p/demo/delete', '', { cookie, origin: 'https://evil.example' })).status, 403);
  const image = await call('PUT', '/admin/p/demo/icon', '<svg onload=alert(1)>', { cookie, origin: base });
  assert.equal(image.status, 400);

  // The email and password change only with the current password, and that signs out every other browser.
  const set = fields => call('POST', '/admin/account', new URLSearchParams({ email: 'Me@Example.com ', password: 'test-password', next: '', again: '', ...fields }), { cookie, origin: base });
  assert.equal((await call('POST', '/admin/account', '', { origin: base })).headers.get('location'), '/admin/login');
  assert.equal((await set({ password: 'wrong' })).status, 401);
  assert.equal((await set({ next: 'another-password', again: 'other' })).status, 400);
  assert.equal((await set({ next: 'short', again: 'short' })).status, 400);
  assert.equal((await set({ email: 'nobody' })).status, 400);
  assert.ok(checkLogin('', 'test-password'));
  const changed = await set({ next: 'another-password', again: 'another-password' });
  assert.equal(changed.headers.get('location'), '/admin/account?saved');
  assert.equal((await call('GET', '/admin', undefined, { cookie })).status, 303);
  assert.equal((await call('GET', '/admin', undefined, { cookie: changed.headers.get('set-cookie').split(';')[0] })).status, 200);
  assert.ok(checkLogin('me@example.com', 'another-password'));
  assert.ok(!checkLogin('', 'another-password') && !checkLogin('me@example.com', 'test-password'));
  setLogin({ password: 'test-password' }); // the email stays
  assert.ok(checkLogin('ME@example.com', 'test-password') && !checkLogin('you@example.com', 'test-password'));
  for (let i = 0; i < 8; i++) await f(base, 'wrong');
  assert.equal((await f(base, 'test-password')).status, 429);
});

test('A daily copy brings back what was deleted, files included', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'shelf-copy-')), s = openStore(at);
  s.saveProject(null, { slug: 'kept', name: 'kept', type: 'plugin' });
  const k = await s.keep((await import('node:stream')).Readable.from([jar('1.0')])), p = s.project('kept', { drafts: true });
  s.addFile(s.saveVersion(p, '1.0', {}), { name: 'kept.jar', ...k, loaders: ['paper'], games: ['1.21.8'] });
  assert.ok(s.backup('2026-01-01'));
  assert.equal(s.backup('2026-01-01'), null);
  s.deleteProject('kept');
  s.sweep(-1);
  assert.ok(fs.existsSync(s.blobPath(k.hash)), 'still needed by the copy');
  const run = () => execFileSync(process.execPath, [path.join(import.meta.dirname, '..', 'scripts', 'restore.js'), '2026-01-01'], { env: { ...process.env, DATA_DIR: at }, encoding: 'utf8', stdio: 'pipe' });
  assert.throws(run, /サイトが動いています/);
  s.close();
  run();
  const back = openStore(at);
  assert.equal(back.project('kept', { drafts: true }).versions[0].files[0].sha256, k.hash);
  for (let d = 2; d <= 9; d++) back.backup(`2026-01-0${d}`);
  assert.deepEqual([back.backups().length, back.backups().at(-1)], [7, '2026-01-03']);
  back.close();
  fs.rmSync(at, { recursive: true });
});

test('Shared links carry a picture, and search engines get a list of pages', async () => {
  const text = await (await call('GET', '/en/p/demo?mc=1.21.8')).text();
  assert.match(text, /property="og:image" content="http:/);
  assert.match(text, /rel="canonical" href="[^"?]+\/en\/p\/demo"/);
  const map = await (await call('GET', '/sitemap.xml')).text();
  assert.ok(map.includes('/p/demo<') && !map.includes('hidden'));
  assert.match(await (await call('GET', '/robots.txt')).text(), /Disallow: \/admin/);
  assert.equal((await call('GET', '/favicon.ico')).headers.get('content-type'), 'image/x-icon');
});

test('Search engines get what a work does, runs on and costs, and each work has its own feed', async () => {
  store.saveProject(null, { slug: 'found', name: 'Found', type: 'plugin', categories: ['economy'], published: true, summary_ja: 'お店</script>を開く', summary_en: 'Opens shops' });
  const bytes = jar('1.0.0');
  assert.equal((await api('PUT', 'found/versions/1.0.0/files/Found-1.0.0.jar?loaders=paper&mc=1.21.8', bytes)).status, 201);
  await api('PATCH', 'found/versions/1.0.0', JSON.stringify({ published: true }));
  const ja = await (await call('GET', '/p/found')).text(), en = await (await call('GET', '/en/p/found')).text();
  assert.match(en, /<title>Found - Opens shops - /);
  assert.match(en, /name="description" content="Opens shops\. A free plugin for Paper on Minecraft 1\.21\.8\."/);
  assert.match(en, /property="og:title" content="Found"/);
  for (const text of [ja, en]) for (const lang of ['ja', 'en', 'x-default']) assert.equal(text.split(`hreflang="${lang}"`).length, 2);
  const data = JSON.parse(ja.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.deepEqual([data['@type'], data.description, data.softwareVersion, data.offers.price], ['SoftwareApplication', 'お店</script>を開く', '1.0.0', '0']);
  assert.match(await (await call('GET', '/en/p/found/versions')).text(), /<title>Found versions - /);
  const own = await (await call('GET', '/en/p/found/feed.xml')).text();
  assert.ok(own.includes('/en/p/found/v/1.0.0') && own.includes('<title>Found - ') && !own.includes('demo'));
  assert.equal((await call('GET', '/p/hidden/feed.xml')).status, 404);
  assert.match(await (await call('GET', '/sitemap.xml')).text(), /<loc>[^<]*\/p\/found<\/loc><lastmod>20[^<]*<\/lastmod><xhtml:link rel="alternate" hreflang="ja"/);
  store.deleteProject?.('found');
});

test('A link picture is shown until the work changes', async () => {
  const cookie = `shelf=${store.newSession()}`, h = { cookie, origin: base };
  assert.equal((await call('GET', '/admin/cards')).status, 303);
  const list = async () => (await (await call('GET', '/admin/cards', undefined, h)).json()).cards;
  const card = (await list()).find(c => c.title === 'demo' && c.lang === 'ja');
  const png = (w, hgt) => { const b = Buffer.alloc(40); b.writeUInt32BE(0x89504e47); b.writeUInt32BE(w, 16); b.writeUInt32BE(hgt, 20); return b; };
  assert.equal((await call('PUT', `/admin/cards/${card.key}`, png(600, 600), h)).status, 400);
  assert.equal((await call('PUT', '/admin/cards/other', png(1200, 630), h)).status, 404);
  assert.equal((await call('PUT', `/admin/cards/${card.key}`, png(1200, 630), h)).status, 200);
  const page = async () => (await call('GET', '/p/demo')).text();
  const src = /og:image" content="[^"]*(\/media\/\w+)"/.exec(await page())[1];
  assert.equal((await call('GET', src)).headers.get('content-type'), 'image/png');
  assert.match(await page(), /summary_large_image/);
  store.saveProject('demo', { ...store.project('demo'), summary_ja: '別の説明' });
  assert.doesNotMatch(await page(), /summary_large_image/);
  assert.ok((await list()).some(c => c.text === '別の説明'));
});

test('A link picture is drawn on the first screenshot, as the lists cut it', () => {
  const work = { name: 'demo', summary_ja: '説明', summary_en: '', icon: 'i', images: [] }, plain = projectCard(work, 'ja');
  const shot = focus => projectCard({ ...work, images: [{ sha: 'a', focus }, { sha: 'b', focus: '' }] }, 'ja');
  assert.equal(plain.picture, undefined);
  assert.deepEqual([shot('0 90 170').picture, shot('0 90 170').focus], ['a', '0 90 170']);
  assert.equal(new Set([plain.key, shot('').key, shot('0 90 170').key]).size, 3);
});
test('The chosen theme is in the page from the start', async () => {
  const html = async cookie => (await (await call('GET', '/', undefined, { cookie })).text()).match(/<html[^>]*>/)[0];
  assert.match(await html('a=1; theme=dark'), /data-theme="dark"/);
  assert.doesNotMatch(await html('theme=x"onload'), /data-theme|onload/);
});

test('The about page is there in both languages and linked from every page', async () => {
  for (const [at, word] of [['/about', 'プライバシー'], ['/en/about', 'Privacy']]) {
    const r = await call('GET', at), text = await r.text();
    assert.equal(r.status, 200);
    assert.match(text, new RegExp(`<section id="privacy"><h2>${word}`));
    assert.ok(text.includes(`href="${at}#privacy"`));
  }
});

test('Crawlers are not counted as downloads', () => {
  const chrome = 'Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36';
  for (const h of [{}, { 'user-agent': 'Googlebot/2.1' }, { 'user-agent': chrome }]) assert.equal(isRobot(h), true);
  for (const h of [{ 'user-agent': 'curl/8.7' }, { 'user-agent': 'Wget/1.21' }, { 'user-agent': chrome, 'sec-fetch-mode': 'navigate' }]) assert.equal(isRobot(h), false);
});

test('A new GitHub release is added once, and never comes back after it is deleted', async () => {
  assert.equal(changelogOf('# C\n\n## 1.1.0 - 2026\n\n- b\n\n## 1.0.0\n\n- a\n', '1.0.0'), '- a');
  assert.deepEqual(splitNotes('- b\n\n---\n\n### 日本語\n\n- い'), { en: '- b', ja: '- い' });
  assert.deepEqual(supports('Mod-2.0+26.3.jar', { loaders: ['fabric'], oldest: null }, []), { loaders: ['fabric'], games: ['26.3'] });

  store.saveProject(null, { slug: 'watched', name: 'Watched', type: 'plugin', published: true, source_url: 'https://github.com/AxAce67/Watched' });
  const old = store.saveVersion(store.project('watched'), '1.0.0', {});
  store.addFile(old, { name: 'Watched-1.0.0.jar', size: 1, hash: '0'.repeat(64), loaders: ['paper', 'purpur'], games: ['1.21.8', '26.3'] });
  store.saveVersion(store.project('watched'), '1.0.0', { published: true, date: '2026-01-01' });
  const file = jar('1.1.0'), at = 'https://github.com/AxAce67/Watched/releases/download/v1.1.0/Watched-1.1.0.jar';
  let digest = 'sha256:' + 'f'.repeat(64);
  const release = tag => ({ tag_name: tag, draft: false, prerelease: true, published_at: '2026-01-02T00:00:00Z', body: '', assets: [{ name: 'Watched-1.1.0.jar', size: file.length, digest, browser_download_url: at }] });
  const get = async url => url.includes('api.github.com') ? Response.json([release('v1.1.0'), { ...release('v1.0.0'), assets: [{ name: 'Watched-1.0.0.jar', size: 1, digest: 'sha256:' + '0'.repeat(64) }] }])
    : url === at ? new Response(file) : new Response('## 1.1.0\n\n- New', { status: 200 });
  const early = releaseWatcher(store, { get, settle: Date.now() - Date.parse('2026-01-02') + 60e3 });
  await early.check();
  assert.deepEqual([early.status.waiting, early.status.added], [['Watched 1.1.0'], []], 'a release just out waits for its files');
  const watcher = releaseWatcher(store, { get });
  assert.equal((await watcher.check()).errors.length, 1, 'a file that differs from the one GitHub names is refused');
  assert.equal(store.project('watched', { drafts: true }).versions.length, 1);
  digest = `sha256:${createHash('sha256').update(file).digest('hex')}`;
  assert.deepEqual((await watcher.check()).errors, []);
  assert.deepEqual(watcher.status.added, ['Watched 1.1.0']);
  const v = store.project('watched').versions.find(x => x.number === '1.1.0');
  assert.deepEqual([v.channel, v.changelog_en, v.files[0].games], ['beta', '- New', ['1.21.8', '26.3']]);
  store.deleteVersion(v.id);
  await watcher.check();
  assert.deepEqual(watcher.status.added, [], 'only what the latest check added');
  assert.equal(store.project('watched', { drafts: true }).versions.length, 1);
});

test('Texts and pictures come from the repository, and wait while a version is being made', async () => {
  store.saveProject(null, { slug: 'texts', name: 'Texts', type: 'plugin', published: true, source_url: 'https://github.com/AxAce67/Texts', summary_ja: '前の説明', body_ja: '前の本文' });
  const v = store.saveVersion(store.project('texts'), '1.0.0', {});
  store.addFile(v, { name: 'Texts-1.0.0.jar', size: 1, hash: '1'.repeat(64), loaders: ['paper'], games: ['26.3'] });
  store.saveVersion(store.project('texts'), '1.0.0', { published: true });
  const png = n => { const b = Buffer.alloc(40, n); b.writeUInt32BE(0x89504e47); b.writeUInt32BE(1920, 16); b.writeUInt32BE(1080, 20); return b; };
  const files = {
    'CHANGELOG.md': '# Changelog\n\n## Unreleased\n\n- a\n\n## 1.0.0\n', 'README.ja.md': '# Texts\n\n文章を出す（Minecraft プラグイン、Paper / Purpur）\n', 'README.md': '# Texts\n\nShows texts (Minecraft plugin, Paper / Purpur)\n',
    'docs/description/ja.md': '本文\n\n![絵](../images/a.png)', 'docs/description/en.md': 'Text\n\n![Picture](../images/a.png) ![no](../../../etc/x.png)', 'docs/images/a.png': png(1),
  };
  const get = async url => {
    if (url.includes('api.github.com')) return Response.json([]);
    const [, repo, file] = /com\/AxAce67\/(\w+)\/HEAD\/(.+)$/.exec(url) ?? [];
    return repo === 'Texts' && files[file] ? new Response(files[file]) : new Response('', { status: 404 });
  };
  const watcher = releaseWatcher(store, { get }), now = () => store.project('texts');
  await watcher.check();
  assert.deepEqual([watcher.status.held, now().body_ja], [['Texts'], '前の本文']);
  files['CHANGELOG.md'] = '## 1.0.0\n';
  await watcher.check();
  assert.deepEqual([watcher.status.errors, watcher.status.texts], [[], ['Texts']]);
  const [i] = now().images;
  assert.deepEqual([now().summary_ja, now().summary_en, i.caption_ja, i.caption_en, i.size], ['文章を出す', 'Shows texts', '絵', 'Picture', [1920, 1080]]);
  assert.equal(now().body_ja, `本文\n\n![絵](/media/${i.sha})`);
  await watcher.check();
  assert.deepEqual([watcher.status.texts, now().images.length], [[], 1], 'nothing changed');
  files['docs/images/a.png'] = png(2);
  await watcher.check();
  assert.ok(now().images.length === 1 && now().images[0].sha !== i.sha, 'a new drawing takes the place of the old one');
  store.saveProject('texts', { ...now(), body_ja: '手で書いた', sync: false });
  await watcher.check();
  assert.equal(now().body_ja, '手で書いた');
});

test('Every tab of the admin page works, and pictures keep the order they are given', async () => {
  const h = { cookie: `shelf=${store.newSession()}`, origin: base }, at = '/admin/p/texts', post = (where, fields) => call('POST', at + where, new URLSearchParams(fields), h);
  for (const t of ['', '/text', '/images', '/versions', '/settings', '/v/1.0.0']) assert.equal((await call('GET', at + t, undefined, h)).status, 200, t);
  assert.equal((await call('GET', '/admin/new', undefined, h)).status, 200);
  const p = () => store.project('texts', { drafts: true });
  await post('/text', { summary_ja: '短い', summary_en: 'Short', body_ja: 'あ', body_en: 'a' });
  await post('/settings', { name: 'Texts 2', slug: 'texts', type: 'mod', license: 'MIT', source_url: '', categories: 'chat' });
  assert.deepEqual([p().name, p().type, p().body_ja, p().published, p().sync], ['Texts 2', 'mod', 'あ', 1, 0], 'one tab leaves the others alone');
  await post('/publish', { on: 0 });
  assert.equal(p().published, 0);
  await post('/publish', { on: 1 });
  store.addImage(p().id, 'a'.repeat(64)); store.addImage(p().id, 'b'.repeat(64));
  const ids = p().images.map(i => i.id);
  await post('/image', { id: ids[2], move: 0 });
  await post('/image', { id: ids[1], move: -1 });
  assert.deepEqual(p().images.map(i => i.id), [ids[2], ids[1], ids[0]]);
  assert.match(await (await call('GET', '/p/texts')).text(), /<dt>ローダー</);
});

test('The part of a picture shown in the list can be chosen', async () => {
  const h = { cookie: `shelf=${store.newSession()}`, origin: base }, p = () => store.project('texts'), set = f => call('POST', '/admin/p/texts/image', new URLSearchParams({ id: p().images[0].id, ...f }), h);
  assert.equal((await set({ x: 20, y: 80, zoom: 200 })).status, 303);
  assert.match(await (await call('GET', '/?q=texts')).text(), /object-position:20% 80%;transform-origin:20% 80%;transform:scale\(2\)/);
  for (const bad of [{ x: 20, y: 80, zoom: 900 }, { x: '1%;color:red', y: 1, zoom: 100 }]) assert.equal((await set(bad)).status, 400);
});

test('A description is laid out for reading, and links lead to the work\'s own site', async () => {
  const { dress } = await import('../src/views.js'), c = { mid: h => h === 'b'.repeat(64) ? 'c'.repeat(64) : h }, pic = x => `![x](/media/${x.repeat(64)})`;
  const out = dress(c, markdown(`Intro\n\n${pic('a')}\n\n## One\n\n### A\n\n${pic('b')}\n\ntext\n\n## Two\n\n### B\n\n- b\n\n### C\n\n- c\n  - d\n\n## Three\n\nend`), 'a'.repeat(64));
  assert.ok(!out.includes('a'.repeat(64)), 'the picture at the top is not repeated');
  assert.match(out, /<section class="feat"><div><h3 id="a">A<\/h3><p>text<\/p><\/div><p><img src="\/media\/c{64}" data-full="\/media\/b{64}"/);
  assert.match(out, /<div class="groups"><section><h3 id="b">B.*<\/ul><\/section><section><h3 id="c">C.*<\/section><\/div><h2 id="three">/);
  assert.deepEqual((await import('../src/views.js')).points('- one\n  more\n  - inner\n- 二\n  つ'), ['one more', '二つ']);
  assert.deepEqual((await import('../src/views.js')).points('### 追加\n\n- a\n\n### 修正\n\n- b\n  c\n- d', 2), ['a', '修正: b c']);
  assert.deepEqual((await import('../src/views.js')).points('### Fixed\n\n- b\n\n### Known\n\n- c'), ['Fixed: b', 'c']);
  const p = store.project('texts');
  store.saveProject('texts', { ...p, links: [{ ja: '公式サイト', en: 'Website', url: 'https://texts.example/docs/' }, { url: '' }] });
  const page = await (await call('GET', '/en/p/texts')).text();
  assert.match(page, /<a href="https:\/\/texts\.example\/docs\/">.*Website<small>texts\.example\/docs<\/small>/);
  assert.throws(() => store.saveProject('texts', { ...p, links: [{ ja: 'x', url: 'javascript:alert(1)' }] }), /https/);
});

test('The status page shows the checks, and says so when there are none', async () => {
  const bar = { currentStatus: 'UP', uptime: '99.5', uptimeData: [{ ts: 1798297200, countOfUp: 1430, countOfDown: 10, countOfDegraded: 0, countOfMaintenance: 0 }] };
  let calls = 0, answer = () => ({ ok: true, json: async () => ({ data: { 'shelf-site': bar, 'shelf-files': { ...bar, currentStatus: 'DOWN' } } }) });
  const read = statusSource(async url => { calls++; assert.match(url, /tags=shelf-site,shelf-files,shelf-releases$/); return answer(); });
  const [now] = await Promise.all([read(), read()]);
  assert.equal(calls, 1);
  assert.deepEqual(now.parts.map(p => p.state), ['up', 'down', 'unknown']);
  assert.deepEqual([now.overall, now.parts[0].uptime, now.parts[0].days[0].down], ['down', 99.5, 10]);
  assert.equal(report({}).overall, 'unknown');
  answer = () => { throw new Error('no answer'); };
  assert.equal((await statusSource(async () => answer())()).at, null);
  const c = lang => context({ lang, url: new URL('http://x/status'), works: () => [], mid: h => h, card: () => null });
  assert.match(String(statusPage(c('ja'), now)), /一部が止まっています[\s\S]*99\.5%[\s\S]*正常 99\.3%/);
  assert.match(String(statusPage(c('en'), { ...report({}), at: null })), /The current state is not known/);
});

test('The checks learn of a missing file and of releases that are no longer read', async () => {
  assert.equal((await call('GET', '/health')).status, 200);
  for (const p of store.projects()) if (p.versions.some(v => v.files.some(f => /^(.)\1+$/.test(f.sha256)))) store.deleteProject(p.slug); // made-up files of the tests above
  assert.deepEqual(await (await call('GET', '/health/files')).json(), { ok: true });
  const file = store.projects().find(p => p.latest).latest.files[0], at = store.blobPath(file.sha256);
  fs.renameSync(at, `${at}.away`);
  assert.equal((await call('GET', '/health/files')).status, 503);
  fs.renameSync(`${at}.away`, at);
  assert.equal((await call('GET', '/health/files')).status, 200);
  assert.equal(releaseWatcher(store).working(), true);
});

test('Gallery pairs retain order and use a shared or single image if a translation is missing', async () => {
  const { imagesFor } = await import('../src/images.js');
  const pictures = ['demo.gif', 'other.webp', 'demo-en.gif', 'demo-ja.gif', 'map-ja.png'].map(path => ({ path, sha: path }));
  const selected = lang => imagesFor(pictures, lang).map(p => p.sha);
  assert.deepEqual(selected('en'), ['demo-en.gif', 'other.webp', 'map-ja.png']);
  assert.deepEqual(selected('ja'), ['demo-ja.gif', 'other.webp', 'map-ja.png']);
  assert.equal(projectCard({ name: 'pair', images: pictures }, 'ja').picture, 'demo-ja.gif');
  pictures.pop();
  pictures.pop();
  assert.deepEqual(selected('ja'), ['demo.gif', 'other.webp']);
  assert.equal(pictures[0].sha, 'demo.gif');
});

test('Gallery language applies to the list, main picture and full gallery, but not the editor', async () => {
  const h = { cookie: 'shelf=' + store.newSession(), origin: base };
  store.saveProject(null, { slug: 'localized', name: 'Localized', type: 'plugin', published: true });
  for (const c of ['f', 'e']) store.addImage(store.project('localized').id, c.repeat(64));
  const p = store.project('localized'), [first, second] = p.images;
  const set = (id, locale) => call('POST', '/admin/p/localized/image', new URLSearchParams({ id, locale, caption_ja: '日本語', caption_en: 'English' }), h);
  assert.equal((await set(first.id, 'other')).status, 400);
  await set(first.id, 'ja'); await set(second.id, 'en');
  for (const suffix of ['/', '/p/localized', '/p/localized/images']) {
    const ja = await (await call('GET', suffix)).text(), en = await (await call('GET', '/en' + suffix)).text();
    assert.ok(ja.includes(first.sha) && !ja.includes(second.sha), suffix);
    assert.ok(en.includes(second.sha) && !en.includes(first.sha), suffix);
  }
  const edit = await (await call('GET', '/admin/p/localized/images', undefined, h)).text();
  assert.ok(edit.includes(first.sha) && edit.includes(second.sha));
  const ids = html => [...html.matchAll(/class="focus"[^>]*><input type="hidden" name="id" value="(\d+)"/g)].map(m => Number(m[1]));
  assert.deepEqual(ids(edit), [first.id, second.id]);
  await call('POST', '/admin/p/localized/image', new URLSearchParams({ id: second.id, x: 12, y: 42, zoom: 150 }), h);
  assert.equal(projectCard(store.project('localized'), 'en').focus, '12 42 150');
  assert.notEqual(projectCard(store.project('localized'), 'ja').focus, '12 42 150');
  await set(first.id, 'hidden'); await set(second.id, 'both');
  assert.deepEqual(ids(await (await call('GET', '/admin/p/localized/images', undefined, h)).text()), [second.id]);
});

function sandbox(t) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'shelf-sync-'));
  const s = openStore(at);
  t.after(() => { if (s.db.isOpen) s.close(); fs.rmSync(at, { recursive: true, force: true }); });
  s.saveProject(null, { slug: 'demo', name: 'Demo', type: 'plugin', published: true, source_url: 'https://github.com/AxAce67/Demo' });
  const current = () => s.project('demo', { drafts: true });
  const run = (day = '2026-01-01') => execFileSync(process.execPath, [path.resolve(import.meta.dirname, '../scripts/restore.js'), day],
    { env: { ...process.env, DATA_DIR: at }, stdio: 'pipe' });
  const keep = bytes => s.keep((async function* () { yield bytes; })());
  return { s, current, at, run, keep };
}

function mockSync(s, { list = [], files = {}, during = () => {} }) {
  return releaseWatcher(s, { settle: 0, get: async url => {
    if (url.includes('api.github.com')) return Response.json(list);
    const key = url.split('/').at(-1);
    during(key);
    return files[key] ? new Response(files[key]) : new Response('', { status: 404 });
  } });
}

const image = Buffer.from('GIF89a12345678');
const artifact = jar('2.0');
const tag = { tag_name: 'v2.0', published_at: '2026-02-01T00:00:00Z', assets: [{
  name: 'Demo-2.0.jar', size: artifact.length, browser_download_url: 'https://github.com/AxAce67/Demo/releases/download/v2.0/Demo-2.0.jar',
}] };

test('Turning off sync and publication during image fetch wins', async t => {
  const { s, current } = sandbox(t);
  await mockSync(s, { files: { 'en.md': '![a](a.gif)', 'a.gif': image }, during(key) {
    if (key === 'a.gif') s.saveProject('demo', { ...current(), published: false, sync: false, body_en: 'manual' });
  } }).check();
  const p = current();
  assert.deepEqual([p.published, p.sync, p.body_en, p.images.length], [0, 0, 'manual', 0]);
});

test('A draft created during the download is not merged with a release', async t => {
  const { s, current } = sandbox(t);
  await mockSync(s, { list: [tag], files: { 'Demo-2.0.jar': artifact }, during(key) {
    if (key.endsWith('.jar')) s.saveVersion(current(), '2.0', { changelog_en: 'draft' });
  } }).check();
  const [v] = current().versions;
  assert.deepEqual([v.published, v.changelog_en, v.files.length], [0, 'draft', 0]);
});

test('A missing picture rolls back all gallery changes, and untranslated pages keep their media', async t => {
  const { s, current, keep } = sandbox(t);
  const { hash } = await keep(Buffer.from('GIF89aoriginal'));
  s.addImage(current().id, hash, { path: 'docs/description/a.gif' });
  s.saveProject('demo', { ...current(), body_ja: '![old](/media/' + hash + ')' });
  const before = current(), files = { 'en.md': '![a](a.gif) ![b](b.gif)', 'a.gif': image };
  const watcher = mockSync(s, { files });
  assert.equal((await watcher.check()).errors.length, 1);
  assert.deepEqual(current(), before);
  files['b.gif'] = image;
  assert.deepEqual((await watcher.check()).errors, []);
  assert.equal(current().body_ja, before.body_ja);
  assert.ok(s.isImage(hash));
  assert.match(current().body_en, /media/);
});

test('A failed tag does not block the next tag or lend it unverified compatibility', async t => {
  const { s, current, keep } = sandbox(t);
  const v = s.saveVersion(current(), '1.0', {});
  s.addFile(v, { name: 'Demo-1.0.jar', ...await keep(jar('1.0')), loaders: ['paper'], games: ['1.21.8'] });
  s.saveVersion(current(), '1.0', { published: true });
  const watcher = mockSync(s, { list: [tag, { ...tag, tag_name: 'v1.5', assets: [] }], files: { 'Demo-2.0.jar': artifact } });
  const r = await watcher.check();
  assert.equal(r.errors.length, 1);
  assert.equal(r.added.length, 1);
  assert.equal(current().versions.find(x => x.number === '2.0').published, 0);
  assert.equal((await watcher.check()).added.length, 0);
});

test('The pre-restore copy keeps its own files through cleanup', async t => {
  const { s, current, at, run, keep } = sandbox(t);
  const original = await keep(Buffer.from('GIF8original'));
  const thumb = await keep(Buffer.from('GIF8thumb'));
  s.addImage(current().id, original.hash);
  s.setThumb(original.hash, original.hash, thumb.hash);
  s.backup('2026-01-01');
  fs.unlinkSync(s.blobPath(thumb.hash));
  const { hash } = await keep(image);
  s.setIcon(current().id, hash);
  s.close();
  run();
  const back = openStore(at);
  try {
    assert.deepEqual(back.wantThumbs(), [original.hash]);
    const restored = () => back.project('demo').images[0];
    assert.equal(restored().mid, original.hash);
    assert.equal(restored().small, original.hash);
    const fresh = await back.keep((async function* () { yield Buffer.from('GIF8fresh'); })());
    back.setThumb(original.hash, fresh.hash, fresh.hash);
    assert.deepEqual(back.wantThumbs(), []);
    assert.equal(restored().mid, fresh.hash);
    back.sweep(-1);
    assert.ok(fs.existsSync(back.blobPath(hash)));
  } finally { back.close(); }
  const saved = fs.readdirSync(path.join(at, 'backups')).find(f => f.startsWith('before-restore-'));
  assert.ok(saved);
  run(saved);
  const restored = openStore(at);
  try { assert.equal(restored.project('demo').icon, hash); } finally { restored.close(); }
});

test('Missing files or a damaged copy leave the current database in place', async t => {
  const { s, current, at, run, keep } = sandbox(t);
  const { hash } = await keep(image);
  s.setIcon(current().id, hash);
  const copy = s.backup('2026-01-01');
  s.setIcon(current().id, null);
  s.close();
  fs.unlinkSync(s.blobPath(hash));
  for (const problem of ['missing', 'same size', 'bad database']) {
    if (problem === 'same size') fs.writeFileSync(s.blobPath(hash), Buffer.alloc(image.length));
    if (problem === 'bad database') fs.writeFileSync(copy, 'broken');
    assert.throws(run);
    const back = openStore(at);
    try { assert.equal(back.project('demo').icon, null); } finally { back.close(); }
  }
});

test('A rejected caption rolls back earlier image inserts in the same transaction', async t => {
  const { s, current } = sandbox(t);
  const files = { 'en.md': `![ok](a.gif) ![${'x'.repeat(201)}](b.gif)`, 'a.gif': image, 'b.gif': image };
  const r = await mockSync(s, { files }).check();
  assert.match(r.errors[0], /caption/);
  assert.equal(current().images.length, 0);
  assert.equal(current().body_en, '');
});

test('A self-contained release after a failed tag can still be published', async t => {
  const { s, current } = sandbox(t);
  const mod = zip('fabric.mod.json', JSON.stringify({ id: 'demo', version: '2.0', depends: { minecraft: '1.21.8' } }));
  const release = { ...tag, assets: [{ ...tag.assets[0], size: mod.length }] };
  await mockSync(s, { list: [release, { ...tag, tag_name: 'v1.5', assets: [] }], files: { 'Demo-2.0.jar': mod } }).check();
  assert.equal(current().latest.number, '2.0');
  assert.deepEqual(current().latest.files[0].games, ['1.21.8']);
});

test('The current manifest decides Folia support in both directions', () => {
  for (const folia of [true, false]) {
    const list = enabled => ['paper', 'purpur', ...(enabled ? ['folia'] : [])];
    const old = { name: 'Demo-1.0.jar', loaders: list(!folia), games: ['1.21.8'] };
    const info = inspectJar(zip('plugin.yml', `name: Demo\nfolia-supported: ${folia}\n`));
    assert.deepEqual(supports('Demo-2.0.jar', info, [old]).loaders, list(folia));
  }
});

function publishAt(s, p, number, date) {
  const v = s.saveVersion(p, number, {});
  const file = s.addFile(v, { name: 'Demo.jar', hash: 'a'.repeat(64), size: 12, loaders: ['paper'], games: ['1.21.8'] });
  s.saveVersion(p, number, { date, published: true });
  return { v, file };
}

test('Offsets sort by instant and old dates are migrated when reopening', t => {
  const { s, current, at } = sandbox(t);
  const first = publishAt(s, current(), '1', '2025-01-01T09:00:00+09:00');
  publishAt(s, current(), '2', '2025-01-01T01:00:00Z');
  assert.equal(current().latest.number, '2');
  s.db.prepare('UPDATE versions SET date=? WHERE id=?').run('2025-01-01T09:00:00+09:00', first.v.id);
  s.close();
  const reopened = openStore(at);
  try { assert.equal(reopened.project('demo').versions[1].date, '2025-01-01T00:00:00.000Z'); }
  finally { reopened.close(); }
});

test('The last file of a published version cannot be deleted', t => {
  const { s, current } = sandbox(t);
  const { file } = publishAt(s, current(), '1', '2025-01-01');
  assert.throws(() => s.deleteFile(file.id), { status: 409 });
  assert.equal(current().latest.files.length, 1);
  s.saveVersion(current(), '1', { published: false });
  s.deleteFile(file.id);
  assert.equal(current().versions[0].files.length, 0);
});

test('List date follows edits, unpublishing, and deleting the newest version', t => {
  const { s, current } = sandbox(t);
  const { v } = publishAt(s, current(), '1', '2025-01-01');
  publishAt(s, current(), '2', '2025-02-01');
  s.saveVersion(current(), '1', { date: '2025-03-01' });
  assert.equal(current().updated, current().latest.date);
  s.saveVersion(current(), '1', { published: false });
  assert.equal(current().updated, current().latest.date);
  s.saveVersion(current(), '1', { published: true });
  s.deleteVersion(v.id);
  assert.equal(current().updated, current().latest.date);
});

test('Unknown uploads need explicit compatibility before publishing', async () => {
  const at = 'demo/versions/unknown', file = at + '/files/Unknown.jar';
  const put = await api('PUT', file, Buffer.from('unknown'));
  assert.equal(put.status, 201);
  assert.deepEqual((await put.json()).loaders, []);
  assert.equal((await api('PATCH', at, '{"published":true}')).status, 409);
  assert.equal((await api('PUT', file + '?loaders=paper&mc=1.21.8', Buffer.from('unknown'))).status, 201);
  assert.equal((await api('PATCH', at, '{"published":true}')).status, 200);
  const retry = await api('PUT', file, Buffer.from('unknown'));
  assert.equal(retry.status, 201);
  assert.deepEqual((await retry.json()).loaders, ['paper']);
});

test('Bad PATCH field types are rejected before changing a release', async () => {
  for (const value of [[], { published: 'false' }, { published: 1 }, { date: null }, { changelog_en: [] }])
    assert.equal((await api('PATCH', 'demo/versions/1.0.0', JSON.stringify(value))).status, 400);
});

test('The watcher follows the next page and keeps deletion markers', async t => {
  const { s, current } = sandbox(t);
  const url = 'https://api.github.com/repos/AxAce67/Demo/releases?page=2';
  const get = async at => at === url ? Response.json([tag]) : at.includes('api.github.com')
    ? Response.json([], { headers: { link: `<${url}>; rel="next"` } })
    : at.endsWith('.jar') ? new Response(artifact) : new Response('', { status: 404 });
  const w = releaseWatcher(s, { get });
  await w.check();
  assert.equal(current().versions.length, 1);
  s.deleteVersion(current().versions[0].id);
  assert.deepEqual((await w.check()).added, []);
});

test('An extra release asset or a replaced digest is reported without modifying stored files', async t => {
  const { s, current } = sandbox(t);
  const list = [tag], w = mockSync(s, { list, files: { 'Demo-2.0.jar': artifact } });
  await w.check();
  const original = current().versions;
  for (const assets of [[...tag.assets, { ...tag.assets[0], name: 'Extra.jar' }],
    [{ ...tag.assets[0], digest: 'sha256:' + '1'.repeat(64) }]]) {
    list[0] = { ...tag, assets };
    assert.equal((await w.check()).errors.length, 1);
    assert.deepEqual(current().versions, original);
  }
});

function migration(t) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'shelf-import-'));
  t.after(() => fs.rmSync(at, { recursive: true, force: true }));
  const data = path.join(at, 'data'), files = path.join(at, 'releases');
  fs.mkdirSync(files);
  const project = { title: 'Fixture', id: 'fixture', slug: 'fixture', source_url: 'https://github.com/AxAce67/Fixture', license: { id: 'MIT' }, status: 'approved' };
  fs.writeFileSync(path.join(at, 'mr-projects.json'), JSON.stringify([project]));
  const item = (number, status, name = 'Demo.jar') => {
    const bytes = jar(number);
    fs.writeFileSync(path.join(files, number + '.jar'), bytes);
    return { version_number: number, date_published: '2026-01-01T00:00:00Z', status, version_type: 'release',
      loaders: ['paper'], game_versions: ['1.21.8'], files: [{ filename: name, hashes: { sha512: createHash('sha512').update(bytes).digest('hex') } }] };
  };
  const run = versions => {
    fs.writeFileSync(path.join(at, 'mr-v-fixture.json'), JSON.stringify(versions));
    return execFileSync(process.execPath, [path.resolve(import.meta.dirname, '../scripts/import.js'), at],
      { env: { ...process.env, DATA_DIR: data }, encoding: 'utf8', stdio: 'pipe' });
  };
  const read = () => {
    const db = openStore(data);
    try { return db.project('fixture', { drafts: true }); } finally { db.close(); }
  };
  return { item, run, read };
}

test('Import ignores archived and draft releases and never publishes the project', t => {
  const { item, run, read } = migration(t);
  run([item('1', 'archived'), item('2', 'draft'), item('3', 'listed')]);
  assert.deepEqual(read().versions.map(v => v.number), ['3']);
  run([item('4', 'listed')]);
  assert.equal(read().published, 0);
});

test('A failed multi-file import is retryable and never leaves half a version', t => {
  const { item, run, read } = migration(t);
  const a = item('1+paper', 'listed', 'A.jar'), b = item('1+mod', 'listed', 'B.jar');
  assert.throws(() => run([a, { ...b, loaders: ['unsupported'] }]));
  assert.deepEqual(read().versions, []);
  run([a,b]);
  assert.equal(read().latest.files.length, 2);
  assert.match(run([a,b,item('1+extra','listed','C.jar')]), /C\.jar/);
  assert.equal(read().latest.files.length, 2);
});

async function distribution(t, bytes = artifact) {
  const { s, current, keep } = sandbox(t);
  const kept = await keep(bytes), v = s.saveVersion(current(), '1', {});
  s.addFile(v, { name: 'Demo.jar', ...kept, games: ['1.21.8'], loaders: ['paper'] });
  s.saveVersion(current(), '1', { published: true });
  const host = http.createServer(createApp(s));
  await new Promise(resolve => host.listen(0, '127.0.0.1', resolve));
  t.after(() => { host.close(); host.closeAllConnections(); });
  const origin = 'http://127.0.0.1:' + host.address().port;
  return { s, current, origin, url: origin + '/files/demo/1/Demo.jar', file: s.blobPath(kept.hash), kept };
}

test('A missing or truncated download fails before HEAD, GET and conditional requests', async t => {
  const { current, file, kept, url } = await distribution(t);
  fs.unlinkSync(file);
  assert.equal((await fetch(url, { method: 'HEAD' })).status, 503);
  assert.equal((await fetch(url)).status, 503);
  fs.writeFileSync(file, 'tiny');
  assert.equal((await fetch(url, { headers: { 'if-none-match': '"' + kept.hash + '"' } })).status, 503);
  assert.equal(current().downloads, 0);
  fs.writeFileSync(file, artifact);
  assert.equal((await fetch(url, { method: 'HEAD' })).status, 200);
  assert.equal(current().downloads, 0);
  assert.deepEqual(Buffer.from(await (await browserGet(url)).arrayBuffer()), artifact);
  assert.equal(current().downloads, 1);
});

test('An aborted download is not counted or deduplicated against the retry', async t => {
  const bytes = Buffer.alloc(12 << 20, 65);
  const { current, url } = await distribution(t, bytes);
  await new Promise((resolve, reject) => {
    http.get(url, { headers: { ...browserHeaders, 'sec-fetch-mode': 'navigate' } }, r => {
      r.once('data', () => r.destroy());
      r.once('close', resolve);
    }).on('error', reject);
  });
  assert.equal((await fetch(url, { method: 'HEAD' })).status, 200);
  assert.equal(current().downloads, 0);
  assert.equal((await (await browserGet(url)).arrayBuffer()).byteLength, bytes.length);
  assert.equal(current().downloads, 1);
});

test('Counting and duplicate suppression roll over together at midnight in Japan', async t => {
  const { s, current, url } = await distribution(t);
  const day = s.today;
  let clock;
  s.today = () => day(0, Date.parse(clock));
  for (clock of ['2026-01-01T23:59Z', '2026-01-02T00:01Z', '2026-01-02T14:59Z', '2026-01-02T15:00Z'])
    await (await browserGet(url)).arrayBuffer();
  assert.equal(current().downloads, 2);
  assert.deepEqual(s.db.prepare('SELECT day,count FROM daily ORDER BY day').all().map(r => [r.day, r.count]),
    [['2026-01-02', 1], ['2026-01-03', 1]]);
});

test('Background verification notices same-size corruption and the next clean pass recovers', async t => {
  const { s, file, origin, kept } = await distribution(t);
  assert.deepEqual(await s.verifyFiles(), []);
  fs.writeFileSync(file, Buffer.alloc(artifact.length));
  assert.equal(s.filesOk(), true);
  assert.deepEqual(await s.verifyFiles(), [kept.hash]);
  assert.equal((await fetch(origin + '/health/files')).status, 503);
  fs.writeFileSync(file, artifact);
  assert.deepEqual(await s.verifyFiles(), []);
  assert.equal(s.filesOk(), true);
  s.db.exec('DELETE FROM files');
  assert.equal(s.filesOk(), false);
});

test('Successful listing cannot hide three consecutive failed imports, then recovers', async t => {
  const { s } = sandbox(t), files = {};
  const watcher = mockSync(s, { list: [tag], files });
  for (let n = 1; n <= 3; n++) {
    const { projects: [row] } = await watcher.check();
    assert.ok(row.read && !row.saved);
    assert.equal(row.failures, n);
    assert.equal(watcher.working(), n < 3);
  }
  files['Demo-2.0.jar'] = artifact;
  const { projects: [row] } = await watcher.check();
  assert.ok(row.saved);
  assert.equal(row.failures, 0);
  assert.equal(watcher.working(), true);
});

test('Repeatedly held text is distinguished from errors and reported until released', async t => {
  const { s, current } = sandbox(t);
  s.saveProject('demo', { ...current(), body_en: 'Old' });
  const files = { 'en.md': 'New', 'CHANGELOG.md': '## 9.0' };
  const watcher = mockSync(s, { files });
  for (let i = 0; i < 3; i++) await watcher.check();
  assert.equal(watcher.status.projects[0].held, 3);
  assert.equal(watcher.status.projects[0].failures, 0);
  assert.equal(watcher.working(), false);
  delete files['CHANGELOG.md'];
  await watcher.check();
  assert.equal(watcher.working(), true);
  assert.equal(current().body_en, 'New');
});

test('Manual and automatic language variants occupy one slot in either order', async () => {
  const { imagesFor } = await import('../src/images.js');
  const ja = { path: 'a-ja.png', locale: 'ja' }, en = { path: 'a-en.png' }, other = { path: 'b.png' };
  for (const list of [[ja, other, en], [en, other, ja]]) {
    assert.deepEqual(imagesFor(list, 'ja'), [ja, other]);
    assert.deepEqual(imagesFor(list, 'en'), [en, other]);
  }
});

test('List and detail agree, streamed downloads and media bypass catalog hydration', async t => {
  const { s, current, origin, url } = await distribution(t);
  const { hash } = await s.keep((async function* () { yield image; })());
  s.addImage(current().id, hash);
  s.saveVersion(current(), 'draft', {});
  for (const drafts of [true, false]) assert.deepEqual(s.projects({ drafts })[0], s.project('demo', { drafts }));
  const response = await fetch(origin + '/', { headers: { 'accept-encoding': 'gzip' } });
  assert.equal(response.headers.get('content-encoding'), 'gzip');
  assert.match(await response.text(), /Demo/);
  s.project = s.projects = () => assert.fail('unexpected hydration');
  for (const [path, bytes] of [[url, artifact], [origin + '/media/' + hash, image]]) {
    const r = await fetch(path);
    assert.equal(Number(r.headers.get('content-length')), bytes.length);
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), bytes);
  }
});

test('Public pages and API share one catalog until a write, never caching a draft', async t => {
  const { s, current, origin, url } = await distribution(t);
  const projects = s.projects;
  let reads = 0;
  s.projects = (...args) => { reads++; return projects(...args); };
  const browse = () => fetch(origin + '/api/v1/projects').then(r => r.json()).then(data => data.projects);
  const detail = () => fetch(origin + '/api/v1/projects/demo');
  const draft = s.saveVersion(current(), 'private', { changelog_en: 'Only visible when editing' });
  const token = s.newToken('editor');
  const privateUrl = origin + '/api/v1/projects/demo/versions/' + draft.number;
  assert.equal((await fetch(privateUrl, { headers: { authorization: 'Bearer ' + token } })).status, 200);
  assert.equal((await browse()).length, 1);
  assert.equal((await fetch(privateUrl)).status, 404);
  const results = await Promise.all(Array.from({ length: 32 }, (_, i) =>
    fetch(origin + ['/', '/en/p/demo', '/api/v1/projects', '/p/demo/versions'][i % 4]).then(r => r.text())));
  assert.ok(results.every(text => text.includes('Demo') && !text.includes('Only visible when editing')));
  assert.equal(reads, 1);
  await (await browserGet(url)).arrayBuffer();
  assert.equal((await (await detail()).json()).downloads, 1);
  assert.equal((await browse())[0].latest.files[0].downloads, 1);
  assert.equal(reads, 1, 'counter changes do not reload the whole catalog');
  s.saveProject('demo', { ...current(), published: false });
  assert.deepEqual(await browse(), []);
  for (const path of ['/p/demo', '/api/v1/projects/demo', '/files/demo/1/Demo.jar'])
    assert.equal((await fetch(origin + path)).status, 404);
  s.saveProject('demo', { ...current(), published: true });
  assert.equal((await detail()).status, 200);
});

test('Catalog sees changes committed from a second SQLite connection', async t => {
  const { publicCatalog } = await import('../src/catalog.js');
  const { s, at } = sandbox(t);
  const other = openStore(at);
  t.after(() => other.close());
  const catalog = publicCatalog(s);
  assert.equal(catalog.project('demo').name, 'Demo');
  assert.equal(catalog.projects().length, 1);
  const p = other.project('demo');
  other.saveProject('demo', { ...p, name: 'Renamed' });
  assert.equal(catalog.project('demo').name, 'Renamed');
  assert.equal(catalog.projects()[0].name, 'Renamed');
  other.saveProject('demo', { ...p, published: false });
  assert.equal(catalog.project('demo'), null);
  assert.deepEqual(catalog.projects(), []);
});

test('Catalog refreshes the game list and latest compatible files after edits', async t => {
  const { publicCatalog } = await import('../src/catalog.js');
  const { s, current } = sandbox(t);
  const catalog = publicCatalog(s);
  assert.ok(!catalog.games().includes('98.7.6'));
  const { v } = publishAt(s, current(), '1', '2026-01-01');
  assert.equal(catalog.project('demo').latest.number, '1');
  s.addFile(v, { name: 'Further.jar', hash: 'f'.repeat(64), size: 1, games: ['98.7.6'], loaders: ['paper'] });
  assert.ok(catalog.games().includes('98.7.6'));
  assert.equal(catalog.project('demo').latest.files.length, 2);
  s.saveVersion(current(), '1', { published: false });
  assert.equal(catalog.project('demo').latest, null);
});

test('Filters and download selection require the same file to support both choices', async () => {
  const { search, choose } = await import('../src/catalog.js');
  const p = { name: 'Example', body_ja: '日本語', body_en: 'description', categories: ['economy'],
    versions: [{ published: true, files: [
      { loaders: ['paper'], games: ['1.21.8'] }, { loaders: ['fabric'], games: ['1.21.9'] },
    ] }] };
  const filters = { q: '日本語 EXAMPLE', on: 'paper', mc: '1.21.9' };
  assert.deepEqual(search([p], filters), []);
  assert.equal(choose(p, filters.mc, filters.on), null);
  filters.mc = '1.21.8';
  assert.deepEqual(search([p], filters), [p]);
  assert.equal(choose(p, filters.mc, filters.on).f, p.versions[0].files[0]);
});

test('An in-flight upload cannot attach to a replacement project with the same slug', async t => {
  const { s, origin, current } = await distribution(t);
  const original = current();
  const keep = s.keep;
  s.keep = async stream => {
    const saved = await keep(stream);
    s.deleteProject(original.slug);
    s.saveProject(null, { slug: 'demo', name: 'Replacement', type: 'plugin', source_url: original.source_url });
    return saved;
  };
  const request = await fetch(origin + '/api/v1/projects/demo/versions/2/files/Demo.jar', {
    method: 'PUT', headers: { authorization: 'Bearer ' + s.newToken('race') }, body: artifact,
  });
  assert.equal(request.status, 409);
  assert.equal(current().name, 'Replacement');
  assert.deepEqual(current().versions, []);
});

test('A late download count cannot conceal a visibility change or update a replacement', async t => {
  const { publicCatalog } = await import('../src/catalog.js');
  const { s, current } = sandbox(t);
  const catalog = publicCatalog(s);
  const { v } = publishAt(s, current(), '1', '2026-01-01');
  const file = s.downloadFile('demo', '1', 'Demo.jar');
  assert.equal(catalog.projects()[0].downloads, 0);
  s.saveProject('demo', { ...current(), published: false });
  catalog.countDownload(file, s.today());
  assert.deepEqual(catalog.projects(), []);
  assert.equal(current().downloads, 1);
  s.deleteVersion(v.id);
  s.saveProject('demo', { ...current(), published: true });
  const next = s.saveVersion(current(), '2', {});
  s.addFile(next, { name: 'Demo.jar', hash: 'b'.repeat(64), size: 12, loaders: ['paper'], games: ['1.21.8'] });
  s.saveVersion(current(), '2', { published: true });
  assert.equal(catalog.project('demo').downloads, 0);
  catalog.countDownload(file, s.today());
  assert.equal(catalog.project('demo').downloads, 0);
  assert.equal(s.recentDownloads(current().id, 1), 1);
});

test('Renaming a work during a download refreshes totals under the new slug', async t => {
  const { publicCatalog } = await import('../src/catalog.js');
  const { s, current } = sandbox(t);
  publishAt(s, current(), '1', '2026-01-01');
  const file = s.downloadFile('demo', '1', 'Demo.jar');
  s.saveProject('demo', { ...current(), slug: 'renamed' });
  const catalog = publicCatalog(s);
  assert.equal(catalog.project('renamed').downloads, 0);
  catalog.countDownload(file, s.today());
  assert.equal(catalog.project('renamed').downloads, 1);
  assert.equal(catalog.project('demo'), null);
});

test('Only browser downloads reach public totals, with tools and checks in separate buckets', async t => {
  const { s, current, url } = await distribution(t);
  const { config } = await import('../src/config.js');
  const send = async headers => {
    const r = await fetch(url, { headers });
    assert.equal(r.status, 200);
    await r.arrayBuffer();
  };
  await send({ 'user-agent': 'python-requests/2' });
  await send({ 'user-agent': 'curl/8' });
  await send({ 'user-agent': 'CraftMCP/1.2' });
  await send({ ...browserHeaders, 'x-craftshelf-purpose': 'verify' });
  await send({ ...browserHeaders, 'sec-purpose': 'prefetch' });
  await send({ ...browserHeaders, cookie: 'shelf=' + s.newSession() });
  await send({ 'user-agent': 'Googlebot/2' });
  assert.equal(current().downloads, 0);
  await send({ ...browserHeaders, referer: config.url + '/p/demo' });
  await send(browserHeaders);
  assert.equal(current().downloads, 1);
  assert.equal(s.recentDownloads(current().id, 1), 1);
  assert.deepEqual(Object.fromEntries(s.downloadReport().sources.map(r => [r.source, r.n])),
    { site: 1, verify: 1, craftmcp: 1, tool: 1 });
});

test('A direct browser navigation is distinct from clients fetching a URL', async () => {
  const { downloadSource } = await import('../src/downloads.js');
  const nav = { 'user-agent': 'Mozilla/5.0', 'sec-fetch-mode': 'navigate' };
  assert.equal(downloadSource(nav), 'browser');
  assert.equal(downloadSource({ ...nav, referer: 'https://example.org/' }), 'browser');
  assert.equal(downloadSource({ 'user-agent': 'node' }), 'tool');
  assert.equal(downloadSource({ ...nav, 'sec-purpose': 'prefetch' }), null);
});

test('A reviewed correction is atomic, idempotency guarded and reversible after new downloads', async t => {
  const { s, current, at } = sandbox(t);
  publishAt(s, current(), '1', '2026-01-01');
  const file = s.downloadFile('demo', '1', 'Demo.jar');
  const row = { slug: 'demo', number: '1', name: file.name, sha256: file.sha256, delta: 1 };
  const manifest = path.join(at, 'manifest.json');
  const adjust = action => execFileSync(process.execPath, [path.resolve(import.meta.dirname, '../scripts/reclassify.js'), action, s.today(), manifest],
    { env: { ...process.env, DATA_DIR: at }, stdio: 'pipe' });
  s.db.prepare('update files set downloads=1').run();
  s.db.prepare('insert into daily values(?,?,1)').run(current().id, s.today());
  fs.writeFileSync(manifest, JSON.stringify([row, row]));
  assert.throws(() => adjust('apply'));
  assert.equal(current().downloads, 1);
  fs.writeFileSync(manifest, JSON.stringify([row]));
  adjust('check');
  assert.equal(current().downloads, 1);
  adjust('apply');
  assert.equal(s.downloadReport().batches[0].entries.length, 1);
  assert.equal(current().downloads, 0);
  assert.equal(s.recentDownloads(current().id, 1), 0);
  assert.throws(() => adjust('apply'));
  s.countDownload(file, s.today());
  adjust('undo');
  assert.equal(current().downloads, 2);
  assert.equal(s.recentDownloads(current().id, 1), 2);
  assert.equal(s.downloadReport().batches.length, 0);
  assert.throws(() => adjust('undo'));
});

test('External metrics stay separate, cached and private credentials only go to Modrinth', async () => {
  const { externalStats } = await import('../src/statistics.js');
  let calls = 0;
  const stats = externalStats(async (url, options) => {
    calls++;
    if (url.includes('api.modrinth.com')) {
      assert.equal(options.headers.Authorization, 'fixture');
      return new Response('', { status: 404 });
    }
    assert.equal(options.headers.Authorization, undefined);
    if (url.includes('bstats.org')) return Response.json([[Date.now(), 0], [Date.now(), url.includes('/36206/') ? 2 : 4]]);
    return Response.json([{ assets: [{ name: 'server.jar', download_count: 3 }, { name: 'notes.txt', download_count: 77 }] }]);
  }, 'fixture');
  const projects = [{ source_url: 'https://github.com/AxAce67/CraftMCP' }, { source_url: 'https://example.org/CraftMCP' }];
  await Promise.all([stats.refresh(projects), stats.refresh(projects)]);
  await stats.refresh(projects);
  const row = stats.data.get('CraftMCP');
  assert.equal(calls, 4);
  assert.equal(row.github.value, 3);
  assert.equal(row.bstats.value, 4);
  assert.equal(row.velocity.value, 2);
  assert.equal(row.modrinth.error, 'HTTP 404');
  assert.equal(row.modrinth.value, undefined);
});

test('Statistics are owner only and public API exposes no private breakdown', async () => {
  assert.equal((await call('GET', '/admin/stats')).status, 303);
  const h = { cookie: 'shelf=' + store.newSession(), origin: base };
  const page = await call('GET', '/admin/stats', undefined, h);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /検証疑い/);
  assert.doesNotMatch(await (await call('GET', '/api/v1/projects')).text(), /download_sources|download_adjustments/);
});

test('List, details, history and dialog keep a compatible older Fabric selection', async t => {
  const { s, current, origin } = await distribution(t);
  const project = current();
  const v = s.saveVersion(project, 'old', {});
  s.addFile(v, { name: 'Old.jar', size: 1, hash: 'b'.repeat(64), loaders: ['fabric'], games: ['1.20.6'] });
  s.saveVersion(project, 'old', { date: '2020-01-01', published: true });
  const query = '?mc=1.20.6&on=fabric';
  const list = await (await fetch(origin + '/' + query)).text();
  assert.match(list, /href="\/p\/demo\?mc=1.20.6&amp;on=fabric"/);
  assert.match(list, /対応する旧版/);
  const detail = await (await fetch(origin + '/en/p/demo?on=fabric')).text();
  assert.match(detail, /Newest compatible release/);
  assert.match(detail, /href="\/files\/demo\/old\/Old.jar"/);
  assert.match(detail, /\/en\/p\/demo\/versions\?on=fabric/);
  const versions = await (await fetch(origin + '/p/demo/versions' + query)).text();
  assert.match(versions, /class="compatible"/);
  assert.match(versions, /対応する版 1 件/);
  assert.doesNotMatch(versions, /\/files\/demo\/1\/Demo.jar/);
  const mismatch = await (await fetch(origin + '/p/demo?mc=1.21.8&on=fabric')).text();
  assert.match(mismatch, /data-reset-pick/);
});

test('Download history is owner only, uncached, and omits raw headers and page paths', async t => {
  const { s, origin, url, current } = await distribution(t);
  const headers = { ...browserHeaders, 'user-agent': 'Mozilla/5.0 (Windows) Chrome/151 hidden-UA', referer: 'https://outside.example/private?id=secret' };
  for (const options of [{ headers }, { headers }, { headers: { ...headers, 'x-craftshelf-purpose': 'verify' } },
    { headers: { 'user-agent': 'Googlebot' } }, { headers, method: 'HEAD' }]) await (await fetch(url, options)).arrayBuffer();
  const history = origin + '/admin/downloads';
  assert.equal((await fetch(history, { redirect: 'manual' })).status, 303);
  const res = await fetch(history, { headers: { cookie: 'shelf=' + s.newSession() } });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('cache-control'), /no-store/);
  const text = await res.text();
  for (const value of ['127.0.0.1', 'outside.example', 'Chrome / Windows', '同日重複', '検証', '対象外', 'Demo.jar']) assert.ok(text.includes(value), value);
  assert.doesNotMatch(text, /hidden-UA|private\?id=secret/);
  assert.doesNotMatch(await (await fetch(origin + '/api/v1/projects')).text(), /outside.example|hidden-UA|downloadLog/);
  assert.equal(current().downloads, 1);
  assert.deepEqual(s.downloadLog.list(new URLSearchParams()).rows.map(r => r.result), ['excluded','separate','repeat','counted']);
});

test('Review bursts across addresses and midnight, ignore tools, expire on time, keep IPs out of backups', t => {
  const { s, at } = sandbox(t);
  const now = Date.parse('2026-12-31T15:01:00Z'), info = { client: '', host: '', country: '', asn: '' };
  const write = (slug, i, ip, result = 'counted') => s.downloadLog.record(
    { slug, number: String(i % 3), name: i + '.jar' }, { ...info, ip }, 'browser', result, now - (12 - i) * 30000);
  const list = (q = '') => s.downloadLog.list(new URLSearchParams(q), now);
  for (let i = 0; i < 11; i++) write('demo', i, '192.0.2.' + i);
  write('demo', 11, '192.0.2.11', 'separate');
  assert.equal(list().flagged, 0);
  write('demo', 11, '192.0.2.11');
  assert.equal(list('flag=1').rows.length, 12);
  for (let i = 0; i < 10; i++) write('other', i, '2001:db8::5');
  assert.equal(list('project=other').flagged, 10);
  assert.equal(list('flag=1').rows[0].flag, 'ip');
  for (let i = 0; i < 50; i++) write('popular', 0, '203.0.113.' + i);
  assert.equal(list('project=popular').flagged, 0);
  assert.equal(list('before=' + list().next).rows.length, 23);
  s.backup();
  assert.ok(!fs.readFileSync(path.join(at, 'backups', 'shelf-' + s.today() + '.db')).includes('2001:db8::5'));
  s.downloadLog.prune(now + 30 * 86400000);
  assert.equal(list().rows.length, 0);
});

test('Reviewed browser adjustments restore source totals without affecting later downloads', t => {
  const { s, current, at } = sandbox(t);
  publishAt(s, current(), '1', '2026-01-01');
  const file = s.downloadFile('demo', '1', 'Demo.jar');
  s.countDownload(file, s.today(), 'browser');
  const manifest = path.join(at, 'batch.json');
  const run = action => execFileSync(process.execPath, [path.resolve(import.meta.dirname, '../scripts/reclassify.js'), action, s.today(), manifest],
    { env: { ...process.env, DATA_DIR: at }, stdio: 'pipe' });
  for (const source of [undefined, 'site', 'browser']) {
    fs.writeFileSync(manifest, JSON.stringify([{ ...file, source, delta: 1 }]));
    if (source !== 'browser') assert.throws(() => run('apply'));
    else run('apply');
  }
  assert.equal(current().downloads, 0);
  assert.equal(s.downloadReport().sources[0].n, 0);
  s.countDownload(file, s.today(), 'browser');
  run('undo');
  assert.equal(s.downloadReport().sources[0].n, 2);
  assert.equal(current().downloads, 2);
});

test('Download metadata honors the configured proxy and keeps no full URL or raw agent', async t => {
  const { config } = await import('../src/config.js');
  const { clientInfo } = await import('../src/download-log.js');
  const before = config.ipHeader;
  t.after(() => { config.ipHeader = before; });
  const ip = '2001:db8::42';
  const h = { 'cf-connecting-ip': ip, 'cf-ipcountry': 'JP', 'cf-asn': '64496',
    'user-agent': 'Mozilla/5.0 (iPhone) Mobile Safari/604.1', referer: 'https://x:y@example.org:444/hidden?secret#private' };
  config.ipHeader = '';
  assert.equal(clientInfo(ip, h).country, '');
  config.ipHeader = 'cf-connecting-ip';
  assert.deepEqual(clientInfo(ip, h), { ip, country: 'JP', asn: '64496', client: 'Safari / iOS', host: 'example.org' });
  assert.equal(clientInfo('unknown', h).ip, '');
  assert.equal(clientInfo(ip, { referer: 'file:///Users/private' }).host, '');
});

test('Download history stays inside a private cache directory and ages out across restarts', async t => {
  const { at, s } = sandbox(t);
  const folder = path.join(at, 'download-history');
  assert.match(fs.readFileSync(path.join(folder, 'CACHEDIR.TAG'), 'utf8'), /^Signature: 8a477f597d28d172789f06886806bc55/);
  assert.equal(fs.statSync(path.join(folder, 'download-log.db')).mode & 0o077, 0);
  const info = { ip: '192.0.2.5', host: '', client: '', asn: '', country: '' };
  const file = { name: 'demo.jar', slug: 'demo', number: '1' };
  for (const age of [31, 1]) s.downloadLog.record(file, info, 'browser', 'counted', Date.now() - age * 86400000);
  s.close();
  const back = openStore(at);
  try { assert.equal(back.downloadLog.list(new URLSearchParams(), Date.now() - 2 * 86400000).rows.length, 1); }
  finally { back.close(); }
});
