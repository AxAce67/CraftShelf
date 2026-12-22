// Fills an empty shelf from the plugin folders next to this one. Only jars identical to the published ones are taken.
// Usage: npm run import -- <folder with mr-projects.json and mr-v-<id>.json from the Modrinth API>
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { openStore } from '../src/store.js';

const root = path.resolve(import.meta.dirname, '..', '..'), from = process.argv[2];
if (!from) { console.error('使い方: npm run import -- <Modrinth の JSON があるフォルダ>'); process.exit(1); }
const store = openStore();

function jars(dir, out = new Map()) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && !['node_modules', '.git', 'run'].includes(e.name)) jars(p, out);
    else if (e.name.endsWith('.jar') && p.includes(`build${path.sep}libs`)) out.set(createHash('sha512').update(fs.readFileSync(p)).digest('hex'), p);
  }
  return out;
}
/** The README without its header, build notes and license, with links to files pointing at GitHub. */
function readme(dir, file, source) {
  const at = path.join(root, dir, file);
  if (!fs.existsSync(at)) return { summary: '', body: '' };
  const text = fs.readFileSync(at, 'utf8'), end = text.indexOf('</div>');
  const summary = text.slice(0, end).split('\n').map(l => l.trim()).find(l => l && !/^[#<[!*]/.test(l)) ?? '';
  const sections = text.slice(end < 0 ? 0 : end + 6).split(/^(?=## )/m).filter(s => !/^## (ビルド|ライセンス|開発|Build|Building|License|Development)/i.test(s));
  const body = sections.join('').trim().replace(/^(ダウンロード|Download)[:：].*\n+/, '') // the page has its own button
    .replace(/\]\((?!https?:|#|mailto:)([^)]+)\)/g, (_, u) => `](${source}/blob/main/${u.replace(/^\.\//, '')})`);
  return { summary, body };
}
const changes = (dir, number) => {
  const at = path.join(root, dir, 'CHANGELOG.md');
  if (!fs.existsSync(at)) return '';
  const part = fs.readFileSync(at, 'utf8').split(/^(?=## )/m).find(s => s.startsWith(`## ${number}`));
  return part ? part.replace(/^.*\n/, '').trim() : '';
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
const put = f => store.keep(fs.createReadStream(f));

for (const m of JSON.parse(fs.readFileSync(path.join(from, 'mr-projects.json'), 'utf8'))) {
  const dir = m.source_url.split('/').pop(), slug = m.slug.replace(/-plugin$/, '');
  if (store.project(slug, { drafts: true })) { console.log(`${slug}: もうあるので飛ばします`); continue; }
  const have = jars(path.join(root, dir)), ja = readme(dir, 'README.ja.md', m.source_url), en = readme(dir, 'README.md', m.source_url);
  const versions = new Map();
  for (const v of JSON.parse(fs.readFileSync(path.join(from, `mr-v-${m.id}.json`), 'utf8'))) {
    const n = v.version_number.replace(/\+.*/, '');
    if (!versions.has(n)) versions.set(n, []);
    versions.get(n).push(v);
  }
  store.saveProject(null, {
    slug, name: m.title, type: 'plugin', categories: m.categories, license: m.license.id, source_url: m.source_url,
    modrinth_url: m.status === 'approved' ? `https://modrinth.com/plugin/${m.slug}` : '', summary_ja: SHORT[slug]?.[0] ?? ja.summary, summary_en: SHORT[slug]?.[1] ?? (en.summary || m.description), body_ja: ja.body, body_en: en.body,
  });
  const p = store.project(slug, { drafts: true });
  const icon = ['.github/icon.png', 'branding/upload/modrinth-icon-512.png'].map(f => path.join(root, dir, f)).find(fs.existsSync);
  if (icon) store.setIcon(p.id, (await put(icon)).hash);
  let added = 0;
  for (const [number, list] of versions) {
    const files = list.flatMap(v => v.files.map(f => ({ ...f, v, at: have.get(f.hashes.sha512) })));
    if (!files.every(f => f.at)) { console.log(`${slug} ${number}: 公開済みと同じ jar が手元にそろわないので飛ばします`); continue; }
    const date = list.map(x => x.date_published).sort()[0];
    const v = store.saveVersion(p, number, { channel: list[0].version_type, changelog_en: changes(dir, number) || list[0].changelog, date });
    for (const f of files.sort((a, b) => a.filename.localeCompare(b.filename))) { const k = await put(f.at); store.addFile(v, { name: f.filename, ...k, loaders: f.v.loaders, games: f.v.game_versions }); }
    store.saveVersion(p, number, { published: true, date });
    added++;
  }
  if (added) store.saveProject(slug, { ...store.project(slug, { drafts: true }), published: true });
  store.db.prepare('UPDATE projects SET updated=coalesce((SELECT max(date) FROM versions WHERE project_id=projects.id), updated) WHERE id=?').run(p.id);
  console.log(`${slug}: ${added} 版、${added ? '公開' : '下書き'}`);
}
// Not released anywhere yet, so these stay drafts.
const drafts = [
  { slug: 'feathermap', name: 'FeatherMap', categories: ['map'], summary_ja: 'ブラウザで見る、軽い 3D マップ', summary_en: 'A light 3D map of your world in the browser' },
  { slug: 'lucky-arcade', name: 'Lucky Arcade', categories: ['minigame'], summary_ja: '腕前で遊ぶゲームセンターの台', summary_en: 'Arcade machines that reward skill' },
];
for (const d of drafts) if (!store.project(d.slug, { drafts: true })) { store.saveProject(null, { type: 'plugin', license: 'MIT', ...d }); console.log(`${d.slug}: 下書き`); }
store.close();
