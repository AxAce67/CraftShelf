// Fills the shelf from the plugin folders next to this one. Only jars identical to the published ones are taken.
// Run again to add versions that are missing; what is already there stays as it is.
// Usage: npm run import -- <folder with mr-projects.json and mr-v-<id>.json from the Modrinth API, and releases/ with older jars>
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CATEGORIES } from '../src/games.js';
import { changelogOf } from '../src/releases.js';
import { openStore } from '../src/store.js';

const root = path.resolve(import.meta.dirname, '..', '..'), from = process.argv[2];
if (!from) { console.error('使い方: npm run import -- <Modrinth の JSON があるフォルダ>'); process.exit(1); }
const store = openStore();

function jars(dir, out = new Map(), any = false) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && !['node_modules', '.git', 'run'].includes(e.name)) jars(p, out, any);
    else if (e.name.endsWith('.jar') && (any || p.includes(`build${path.sep}libs`))) out.set(createHash('sha512').update(fs.readFileSync(p)).digest('hex'), p);
  }
  return out;
}
/** The texts for this site. The site is where they are edited afterwards; these only fill an empty one. */
const words = (slug, file) => { const at = path.join(import.meta.dirname, '..', 'texts', slug, file); return fs.existsSync(at) ? fs.readFileSync(at, 'utf8').trim() : ''; };
const changes = (dir, number) => {
  const at = path.join(root, dir, 'CHANGELOG.md');
  if (!fs.existsSync(at)) return '';
  return changelogOf(fs.readFileSync(at, 'utf8'), number);
};
// Every page here is about Minecraft servers, so these say only what each one does.
const SHORT = {
  'ballast-economy': ['経済、仕事、取引、土地をひとつに。物価のバランスは自動で保つ', 'Economy, jobs, trading and land in one plugin that keeps itself in balance'],
  craftmcp: ['AI に話しかけて、サーバーの構築や管理を安全に任せる', 'Let AI assistants build and manage your server safely'],
  tickcapacity: ['サーバーの性能を測り、快適に遊べる人数を見積もる', 'Measures your server and estimates how many players it can hold'],
  boundgrave: ['死んだ場所にお墓を立て、アイテムと経験値を残す', 'A grave keeps your items and experience where you died'],
  boundpack: ['プレイヤーのデータと一緒に保存される、増殖しないバックパック', 'A backpack saved with each player\'s own data, so items never duplicate'],
  servertransfer: ['メニューから別のサーバーへ移動。プロキシは不要', 'Move players to other servers from a menu, no proxy needed'],
  japanesechat: ['ローマ字のチャットに、日本語（漢字）の読みを添える', 'Adds the Japanese reading, with kanji, to chat typed in romaji'],
  'lucky-casino': ['スロットからルーレットまで、カジノのゲーム 10 種', 'Ten casino games, from slots to roulette, on tables and in menus'],
};
// Versions before a rewrite, with faults serious enough not to offer them again.
const SKIP = new Set(['japanesechat 1.0', 'servertransfer 1.0']);
const older = jars(path.join(from, 'releases'), new Map(), true);
const put = f => store.keep(fs.createReadStream(f));

for (const m of JSON.parse(fs.readFileSync(path.join(from, 'mr-projects.json'), 'utf8'))) {
  const dir = m.source_url.split('/').pop(), slug = m.slug.replace(/-plugin$/, '');
  const old = store.project(slug, { drafts: true }), have = jars(path.join(root, dir), new Map(older));
  const versions = new Map();
  for (const v of JSON.parse(fs.readFileSync(path.join(from, `mr-v-${m.id}.json`), 'utf8'))) {
    const n = v.version_number.replace(/\+.*/, '');
    if (SKIP.has(`${slug} ${n}`) || v.status !== 'listed') continue;
    if (!versions.has(n)) versions.set(n, []);
    versions.get(n).push(v);
  }
  if (!old) store.saveProject(null, {
    slug, name: m.title, type: m.project_type === 'mod' ? 'mod' : 'plugin', categories: (m.categories ?? []).filter(k => Object.hasOwn(CATEGORIES, k)), license: m.license.id, source_url: m.source_url,
    modrinth_url: m.status === 'approved' ? `https://modrinth.com/plugin/${m.slug}` : '', summary_ja: SHORT[slug]?.[0], summary_en: SHORT[slug]?.[1] ?? m.description, body_ja: words(slug, 'ja.md'), body_en: words(slug, 'en.md') || m.body,
  });
  const p = store.project(slug, { drafts: true });
  const icon = ['.github/icon.png', 'branding/upload/modrinth-icon-512.png'].map(f => path.join(root, dir, f)).find(fs.existsSync);
  if (icon && !p.icon) store.setIcon(p.id, (await put(icon)).hash);
  let added = 0;
  for (const [number, list] of versions) {
    const files = list.flatMap(v => v.files.map(f => ({ ...f, v, at: have.get(f.hashes.sha512) })));
    const previous = p.versions.find(v => v.number === number);
    if (previous) {
      const names = new Set(previous.files.map(f => f.name));
      const missing = files.filter(f => !names.has(f.filename)).map(f => f.filename);
      if (missing.length) console.log(`${slug} ${number}: 既存の版に不足しているファイル: ${missing.join('、')}`);
      continue;
    }
    if (!files.length || !files.every(f => f.at)) { console.log(`${slug} ${number}: 公開済みと同じ jar が手元にそろわないので飛ばします`); continue; }
    const date = list.map(x => new Date(x.date_published).toISOString()).sort()[0];
    const pending = [];
    for (const f of files.sort((a, b) => a.filename.localeCompare(b.filename))) {
      const kept = await put(f.at);
      const digest = createHash('sha512').update(fs.readFileSync(store.blobPath(kept.hash))).digest('hex');
      if (digest !== f.hashes.sha512) throw new Error(`${f.filename}: 取り込み中に内容が変わりました`);
      pending.push({ name: f.filename, ...kept, loaders: f.v.loaders, games: f.v.game_versions });
    }
    store.tx(() => {
      const live = store.project(slug, { drafts: true });
      if (live?.id !== p.id || live.created !== p.created || live.versions.some(v => v.number === number))
        throw new Error(`${slug} ${number}: 取り込み中に作品または版が変更されました`);
      const v = store.saveVersion(p, number, { channel: list[0].version_type, changelog_ja: words(slug, `${number}.ja.md`), changelog_en: words(slug, `${number}.en.md`) || changes(dir, number) || list[0].changelog, date });
      for (const file of pending) store.addFile(v, file);
      store.saveVersion(p, number, { published: true, date });
    });
    added++;
  }
  console.log(`${slug}: ${added ? `${added} 版を追加` : "追加なし"}`);
}
// Not released anywhere yet, so these stay drafts.
const drafts = [
  { slug: 'feathermap', name: 'FeatherMap', categories: ['map'], summary_ja: 'ブラウザで見る、軽い 3D マップ', summary_en: 'A light 3D map of your world in the browser' },
  { slug: 'lucky-arcade', name: 'Lucky Arcade', categories: ['minigame'], summary_ja: '腕前で遊ぶゲームセンターの台', summary_en: 'Arcade machines that reward skill' },
];
for (const d of drafts) if (!store.project(d.slug, { drafts: true })) { store.saveProject(null, { type: 'plugin', license: 'MIT', ...d }); console.log(`${d.slug}: 下書き`); }
store.close();
