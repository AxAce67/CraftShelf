// Brings new GitHub releases onto the shelf. The site asks GitHub now and then, so the plugins' repositories need no key.
// Looks only at public repositories of the site's own GitHub account that a work names as its source.
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { config } from './config.js';
import { compareVersions } from './games.js';
import { imageType } from './images.js';
import { inspectJar } from './jar.js';
import { Bad } from './store.js';

const SETTLE = 5 * 60e3; // a release may still be getting its files

/** The name without its numbers, so BoundPack-0.2.0.jar follows BoundPack-0.1.0.jar. */
const stem = name => name.replace(/[-_ ]?v?\d+(\.\d+)+.*$/, '').toLowerCase();

/** The part of CHANGELOG.md about one version. */
export function changelogOf(text, number) {
  const part = text.split(/^(?=## )/m).find(s => new RegExp(`^## \\[?v?${number.replace(/[.+]/g, '\\$&')}\\]?(\\s|$)`).test(s));
  return part ? part.replace(/^.*\n?/, '').trim() : '';
}
/** Release notes hold English first, then Japanese under its own heading. */
export function splitNotes(body) {
  const [en, ja = ''] = String(body ?? '').replace(/\r\n/g, '\n').split(/^#{1,6}\s*日本語\s*$/m);
  return { en: en.replace(/\n-{3,}\s*$/, '').trim(), ja: ja.trim() };
}
/** The one-line description in a README: the first line that ends in "(Minecraft plugin, Paper / Purpur)". */
export const summaryOf = readme => /^(.+?)\s*[（(]Minecraft (?:プラグイン|plugin|mod)[^()（）]*[)）]\s*$/im.exec(readme ?? '')?.[1] ?? '';
/** The newest version a changelog names. "Unreleased" while the next one is being made. */
export const newestIn = log => /^## \[?v?([^\s\]]+)/m.exec(log ?? '')?.[1] ?? '';

/** Server types and Minecraft versions of a new file: what the jar says, checked against the same file of the version before. */
export function supports(name, info, files) {
  const before = files.find(f => stem(f.name) === stem(name)) ?? files.find(f => f.loaders.some(l => info.loaders.includes(l)));
  const loaders = info.loaders;
  const only = /\+(?:mc)?(\d+\.\d+(?:\.\d+)?)\.jar$/.exec(name)?.[1]; // built for a single Minecraft version
  const games = info.games?.length ? info.games : only ? [only] : before ? before.games.filter(g => !info.oldest || compareVersions(g, info.oldest) >= 0) : [];
  return { loaders, games };
}

export function releaseWatcher(store, { get = fetch, settle = SETTLE } = {}) {
  const status = { at: null, projects: [], added: [], waiting: [], errors: [], texts: [], held: [] }; // of the latest check
  let running = null, again = null, lastRound = Date.now();

  async function ask(url, headers = {}) {
    const r = await get(url, { headers: { 'user-agent': 'CraftShelf', ...headers }, signal: AbortSignal.timeout(120e3) });
    if (!r.ok) { await r.body?.cancel(); throw Object.assign(new Error(`GitHub: ${r.status}`), { status: r.status }); }
    return r;
  }
  function current(p) {
    const live = store.project(p.slug, { drafts: true });
    if (!live || live.id !== p.id || live.created !== p.created || live.source_url !== p.source_url)
      throw new Bad('取得中に作品が変更されました');
    return live;
  }

  async function allReleases(repo) {
    let url = `https://api.github.com/repos/${repo}/releases?per_page=100`;
    const seen = new Set(), releases = [];
    while (url) {
      if (new URL(url).origin !== 'https://api.github.com' || seen.has(url)) throw new Bad('GitHub のページ送りが不正です');
      seen.add(url);
      const response = await ask(url, { accept: 'application/vnd.github+json' });
      releases.push(...await response.json());
      url = /<([^>]+)>;\s*rel="next"/.exec(response.headers.get('link') ?? '')?.[1];
    }
    return releases;
  }
  function artifacts(release) {
    return release.assets.filter(a => /\.(jar|mrpack)$/i.test(a.name) && !/-(sources|javadoc|dev)\.jar$/i.test(a.name));
  }
  function changedFiles(version, release) {
    const local = new Map(version.files.map(f => [f.name, f]));
    const changed = [];
    for (const asset of artifacts(release)) {
      const f = local.get(asset.name);
      if (!f || f.size !== asset.size || (asset.digest && asset.digest !== 'sha256:' + f.sha256)) changed.push(asset.name);
      local.delete(asset.name);
    }
    return changed.concat([...local.keys()]);
  }
  async function take(p, repo, release, gap) {
    const number = release.tag_name.replace(/^v/, ''), jars = artifacts(release);
    if (!jars.length) throw new Bad('jar がありません');
    const before = p.versions.filter(v => v.published && Date.parse(v.date) < Date.parse(release.published_at)).flatMap(v => v.files), files = [];
    for (const a of jars) {
      if (!a.browser_download_url.startsWith(`https://github.com/${repo}/releases/download/`)) throw new Bad(`${a.name}: 思わぬ場所のファイルです`);
      const kept = await store.keep(Readable.fromWeb((await ask(a.browser_download_url)).body));
      if (kept.size !== a.size || (a.digest && a.digest !== `sha256:${kept.hash}`)) throw new Bad(`${a.name}: 受け取ったファイルが GitHub のものと違います`);
      const info = inspectJar(fs.readFileSync(store.blobPath(kept.hash)));
      const support = supports(a.name, info, before);
      const inferred = !supports(a.name, info, []).games.length;
      files.push({ name: a.name, ...kept, ...support, inferred });
    }
    // A failed earlier tag makes guesses based on previous files unreliable.
    const inferred = files.some(f => f.inferred);
    const log = await ask(`https://raw.githubusercontent.com/${repo}/${encodeURIComponent(release.tag_name)}/CHANGELOG.md`).then(r => r.text(), e => { if (e.status === 404) return ''; throw e; });
    const notes = splitNotes(release.body), sure = !(gap && inferred) && files.every(f => f.games.length && f.loaders.length);
    // With nothing to go by (a first version), the owner checks the Minecraft versions before it goes out.
    store.tx(() => {
      const live = current(p);
      if (store.releaseSeen(p.id, release.tag_name) || live.versions.some(v => v.number === number))
        throw new Bad('取得中に同じ番号の版が作成されました');
      const channel = /alpha/i.test(number) ? 'alpha' : release.prerelease ? 'beta' : 'release';
      const v = store.saveVersion(p, number, { channel, changelog_en: changelogOf(log, number) || notes.en, changelog_ja: notes.ja, date: release.published_at });
      for (const f of files) store.addFile(v, f, { allowUnknown: true });
      if (sure) store.saveVersion(p, number, { published: true, date: release.published_at });
      store.markRelease(p.id, release.tag_name);
    });
    return `${p.name} ${number}${sure ? '' : '（下書き。対応バージョンを確かめてください）'}`;
  }
  /**
   * Takes the descriptions from docs/description/{ja,en}.md, the one-liners from the READMEs, and the pictures they show.
   * While the changelog names a version that is not here yet, the texts may be about things nobody can download: they wait.
   */
  async function texts(p, repo) {
    const file = where => ask(`https://raw.githubusercontent.com/${repo}/HEAD/${where.split('/').map(encodeURIComponent).join('/')}`).catch(e => { if (e.status === 404) return null; throw e; });
    const read = async where => (await file(where))?.text() ?? '';
    const [log, ja, en, topJa, topEn] = await Promise.all(['CHANGELOG.md', 'docs/description/ja.md', 'docs/description/en.md', 'README.ja.md', 'README.md'].map(read));
    if (!ja && !en) return '';
    if ((p.body_ja || p.body_en) && log && newestIn(log) !== p.latest?.number) return 'held';
    const problems = [], pending = new Map();
    async function pictures(text, lang) {
      let out = '', at = 0;
      for (const m of text.matchAll(/(!\[([^\]]*)\]\()([^)\s]+)\)/g)) {
        let to = m[3];
        const here = /^(?:https:\/\/[^/]+)?\/media\/([0-9a-f]{64})$/.exec(to)?.[1];
        const own = /^https:\/\/(?:raw\.githubusercontent\.com\/([^/]+\/[^/]+)\/(?:refs\/heads\/)?(?:main|HEAD)|github\.com\/([^/]+\/[^/]+)\/(?:raw|blob)\/main)\/([^?#]+)/.exec(to);
        const where = !/^(https?:|\/)/.test(to) ? path.posix.join('docs/description', to) : own && (own[1] ?? own[2]) === repo ? own[3] : '';
        if (here) { to = `/media/${here}`; if (!store.isImage(here)) problems.push(`画像がこのサイトにありません（${m[2] || here.slice(0, 8)}）`); }
        else if (where && !where.startsWith('..')) {
          if (!pending.has(where)) {
            const r = await file(where);
            if (!r) problems.push(`${where} がありません`);
            else {
              const { hash } = await store.keep(Readable.fromWeb(r.body), 10 << 20);
              if (!imageType(fs.readFileSync(store.blobPath(hash)))) problems.push(`${where} は画像ではありません`);
              else pending.set(where, { hash });
            }
          }
          const picture = pending.get(where);
          if (picture) {
            picture[lang] ||= m[2];
            to = `/media/${picture.hash}`;
          }
        }
        out += text.slice(at, m.index) + m[1] + to + ')'; at = m.index + m[0].length;
      }
      return out + text.slice(at);
    }
    const next = { body_ja: await pictures(ja, 'ja'), body_en: await pictures(en, 'en'), summary_ja: summaryOf(topJa), summary_en: summaryOf(topEn) };
    if (problems.length) throw new Bad([...new Set(problems)].join('、'));
    return store.tx(() => {
      const live = current(p);
      if (!live.sync || live.published !== p.published || live.latest?.number !== p.latest?.number ||
          Object.keys(next).some(k => live[k] !== p[k]) || JSON.stringify(live.images) !== JSON.stringify(p.images)) return 'held';
      const changed = Object.entries(next).filter(([k, v]) => v.trim() && v.replace(/\r\n/g, '\n').trim() !== live[k]);
      const updated = { ...live, ...Object.fromEntries(changed) };
      for (const [where, { hash, ja, en }] of pending) {
        const old = live.images.find(i => i.path === where);
        if (!old) store.addImage(p.id, hash, { path: where, ja, en });
        else {
          if (old.sha !== hash) {
            // A language missing from HEAD can still refer to its previous picture.
            if ([updated.body_ja, updated.body_en].some(body => body.includes('/media/' + old.sha)))
              store.addImage(p.id, old.sha, { locale: 'hidden' });
            store.swapImage(old.id, hash);
          }
          if ((!old.caption_ja && ja) || (!old.caption_en && en))
            store.captionImage(old.id, old.caption_ja || ja, old.caption_en || en);
        }
      }
      if (!changed.length) return '';
      store.saveProject(p.slug, updated);
      return 'changed';
    });
  }
  async function look() {
    const added = [], waiting = [], errors = [], changed = [], held = [];
    let ready = 0;
    const projects = [];
    for (const { slug } of store.projects({ drafts: true })) {
      let p = store.project(slug, { drafts: true });
      const repo = /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(p?.source_url ?? '')?.[1];
      if (!repo || repo.split('/')[0].toLowerCase() !== config.github.toLowerCase()) continue;
      const prev = status.projects.find(row => row.id === p.id);
      const row = { id: p.id, name: p.name, read: prev?.read, saved: prev?.saved };
      const failures = errors.length, saved = added.length + changed.length, pending = held.length;
      try {
        const list = await allReleases(repo);
        p = current(p);
        row.read = store.now();
        let gap = false;
        for (const r of list.reverse()) { // oldest first
          if (r.draft) continue;
          const existing = p.versions.find(v => v.number === r.tag_name.replace(/^v/, ''));
          const seen = store.releaseSeen(p.id, r.tag_name);
          if (seen || existing) {
            if (!seen) store.markRelease(p.id, r.tag_name);
            if (existing) {
              const changes = changedFiles(existing, r);
              if (changes.length) errors.push(`${p.name} ${r.tag_name}: GitHub と配布ファイルが異なります（${changes.join('、')}）。管理画面で確認してください`);
            }
            continue;
          }
          const left = settle - (Date.now() - Date.parse(r.published_at));
          if (left > 0) { waiting.push(`${p.name} ${r.tag_name.replace(/^v/, '')}`); ready = Math.max(ready, left); continue; }
          try { added.push(await take(p, repo, r, gap)); p = store.project(slug, { drafts: true }); }
          catch (e) { errors.push(`${p.name} ${r.tag_name}: ${e.message}`); gap = true; } // retry this tag next time
        }
      } catch (e) { errors.push(`${p.name}: ${e.message}`); }
      if (p.sync) try { const r = await texts(p, repo); if (r) (r === 'held' ? held : changed).push(p.name); } catch (e) { errors.push(`${p.name} の説明: ${e.message}`); }
      if (added.length + changed.length > saved) row.saved = store.now();
      row.failures = errors.length > failures ? (prev?.failures ?? 0) + 1 : 0;
      row.held = held.length > pending ? (prev?.held ?? 0) + 1 : 0;
      projects.push(row);
    }
    for (const a of added) console.log(new Date().toISOString(), 'release added:', a);
    for (const t of changed) console.log(new Date().toISOString(), 'description updated:', t);
    for (const e of errors) console.error(new Date().toISOString(), 'release check:', e);
    Object.assign(status, { projects, at: new Date().toISOString(), added, waiting, errors, texts: changed, held });
    lastRound = Date.now();
    clearTimeout(again);
    if (ready) again = setTimeout(() => check().catch(e => console.error(new Date().toISOString(), 'release check failed', e)), ready + 2e3).unref();
    return status;
  }
  // A readable listing is not proof that the release was saved.
  const working = () => !config.releaseMinutes || (Date.now() - lastRound < config.releaseMinutes * 180e3
    && status.projects.every(row => row.failures < 3 && row.held < 3));
  const check = () => running ??= look().finally(() => { running = null; });
  return { status, check, working };
}
