import { choose, fileUrl, filterProjects, matchingText, supportsFile } from './catalog.js';
export { choose, fileUrl, search } from './catalog.js';
import { imagesFor } from './images.js';
// The public pages.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { SECTIONS, UPDATED } from './about.js';
import { about as aboutSite, pitch, projectCard } from './cards.js';
import { config } from './config.js';
import { CATEGORIES, CHANNELS, LOADERS, TYPES, formatRange } from './games.js';
import { html, raw } from './html.js';
import { markdown } from './markdown.js';

/** Address of a file in public/, changing with its content so browsers never keep an old one. */
const stamps = new Map();
const asset = name => {
  if (!stamps.has(name)) stamps.set(name, createHash('sha256').update(fs.readFileSync(new URL(`../public/${name}`, import.meta.url))).digest('hex').slice(0, 10));
  return `/assets/${name}?v=${stamps.get(name)}`;
};
export const script = name => html`<script src="${asset(name)}" defer></script>`;

export const size = n => n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`;
const local = iso => new Date(Date.parse(iso) + 9 * 3600e3);
export const day = iso => local(iso).toISOString().slice(0, 10).replaceAll('-', '/');
export const enc = encodeURIComponent;
const num = n => n.toLocaleString('en-US');

const GLYPHS = {
  search: '<circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3.5 3.5"/>',
  download: '<path d="M8 2v8M4.5 7 8 10.5 11.5 7M2.5 13.5h11"/>',
  code: '<path d="M5.5 4 1.5 8l4 4M10.5 4l4 4-4 4"/>',
  issue: '<circle cx="8" cy="8" r="6"/><path d="M8 4.8v3.8M8 11v.2"/>',
  out: '<path d="M6 3.5h6.5V10M12 4 4 12"/>',
  close: '<path d="m4 4 8 8M12 4l-8 8"/>',
  filter: '<path d="M2 4h12M4.5 8h7M7 12h2"/>',
  theme: '<circle cx="8" cy="8" r="6"/><path fill="currentColor" stroke="none" d="M8 2a6 6 0 0 1 0 12z"/>',
  auto: '<rect x="1.8" y="2.8" width="12.4" height="8.4" rx="1.2"/><path d="M5.5 14h5"/>',
  light: '<circle cx="8" cy="8" r="2.8"/><path d="M8 1.2v1.6M8 13.2v1.6M1.2 8h1.6M13.2 8h1.6M3.2 3.2l1.1 1.1M11.7 11.7l1.1 1.1M12.8 3.2l-1.1 1.1M4.3 11.7l-1.1 1.1"/>',
  dark: '<path d="M13.6 9.6A6 6 0 1 1 6.4 2.4a4.8 4.8 0 0 0 7.2 7.2z"/>',
  clock: '<circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.4 1.6"/>',
  cube: '<path d="M8 1.8 13.5 5v6L8 14.2 2.5 11V5zM2.7 5.1 8 8.2l5.3-3.1M8 8.2v5.8"/>',
  server: '<rect x="2" y="2.5" width="12" height="4.6" rx="1.2"/><rect x="2" y="8.9" width="12" height="4.6" rx="1.2"/><path d="M4.8 4.8h.1M4.8 11.2h.1"/>',
  feed: '<path d="M3 7.5A5.5 5.5 0 0 1 8.5 13M3 3a10 10 0 0 1 10 10M3.6 12.4h.1"/>',
  site: '<circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2c2 1.8 2.6 3.8 2.6 6S10 12.2 8 14C6 12.2 5.4 10.2 5.4 8S6 3.800 8 2z"/>',
  book: '<path d="M3 2.500h8.500a1 1 0 0 1 1 1v10H4.200A1.200 1.200 0 0 1 3 12.300zM3 12.300a1.200 1.200 0 0 1 1.200-1.200h8.300M6 5.500h3.500"/>',
  file: '<path d="M4 1.8h5L12.5 5v9.2H4zM9 1.8V5h3.5"/>',
};
const glyph = name => raw(`<svg class="glyph" viewBox="0 0 16 16" aria-hidden="true">${GLYPHS[name]}</svg>`);

/** What a page needs to know about the visitor: language, whether it is the owner, and the address. */
export function context({ lang, admin, url, theme = '', mid = h => h, card = () => null, works = () => [] }) {
  const base = lang === 'en' ? '/en' : '';
  return {
    lang, admin, url, base, theme, mid, card, works, t: (ja, en) => lang === 'en' ? en : ja, of: pair => pair[lang === 'en' ? 1 : 0],
    // Text in the visitor's language, or in the other one when it is missing.
    text: (o, key) => (lang === 'en' ? o[`${key}_en`] || o[`${key}_ja`] : o[`${key}_ja`] || o[`${key}_en`]) || '',
  };
}
/** The part of a picture that the list shows. */
export const cover = i => {
  const [x, y, zoom] = (i.focus || '50 50 100').split(' ').map(Number);
  return html`<img src="/media/${i.small}" alt="" loading="lazy" style="object-position:${x}% ${y}%;transform-origin:${x}% ${y}%;transform:scale(${zoom / 100})">`;
};
/** "3 日前" for recent dates, the date itself after a month. The exact date is always in the tooltip. */
function ago(c, iso) {
  const days = Math.floor((local(new Date().toISOString()).setUTCHours(0, 0, 0, 0) - local(iso).setUTCHours(0, 0, 0, 0)) / 864e5);
  const text = days <= 0 ? c.t('今日', 'today') : days === 1 ? c.t('昨日', 'yesterday') : days <= 30 ? c.t(`${days} 日前`, `${days} days ago`) : day(iso);
  return html`<time datetime="${iso}" title="${day(iso)}">${text}</time>`;
}

export const icon = (p, px) => html`<span class="icon" style="--s:${px}px" aria-hidden="true">${p.icon ? html`<img src="/media/${p.icon}" alt="">` : p.name[0]}</span>`;
const channel = (c, v) => v.channel === 'release' ? '' : html`<span class="badge">${c.of(CHANNELS[v.channel])}</span>`;
const draft = c => html`<span class="badge draft">${c.t('下書き', 'Draft')}</span>`;
/** What a file runs on: a server, or for a mod in the game itself its loader. */
const runs = (c, p) => p.type === 'mod' ? c.t('ローダー', 'Loader') : c.t('サーバー', 'Servers');
const names = list => list.map(l => LOADERS[l]).join(', ');

export function layout(c, { title, share = title, description, body, nav = '', hidden = {}, image = '', wide = false, data = null, feeds = [] }) {
  const other = c.lang === 'en' ? (c.url.pathname.replace(/^\/en(?=\/|$)/, '') || '/') : `/en${c.url.pathname === '/' ? '' : c.url.pathname}`;
  const here = config.url + c.url.pathname, card = image ? null : c.card(), shown = image || (card && `/media/${card}`) || asset('icon.png');
  wide ||= !!card;
  const [ja, en] = c.lang === 'en' ? [other, c.url.pathname] : [c.url.pathname, other];
  const tab = (id, href, label) => html`<a href="${href}"${nav === id ? raw(' aria-current="page"') : ''}>${label}</a>`;
  return html`<!doctype html>
<html lang="${c.lang}"${c.theme && html` data-theme="${c.theme}"`}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title ? `${title} - ${config.name}` : `${config.name} - ${aboutSite(c.lang)}`}</title>
${description && html`<meta name="description" content="${description}"><meta property="og:description" content="${description}">`}
<meta property="og:title" content="${share || config.name}"><meta property="og:site_name" content="${config.name}"><meta property="og:type" content="website">
<meta property="og:url" content="${here}"><meta property="og:image" content="${config.url}${shown}"><meta property="og:locale" content="${c.t('ja_JP', 'en_US')}">
<meta name="twitter:card" content="${wide ? 'summary_large_image' : 'summary'}"><meta name="theme-color" content="#1f5fe0">
<link rel="canonical" href="${here}"><link rel="alternate" hreflang="ja" href="${config.url}${ja}"><link rel="alternate" hreflang="en" href="${config.url}${en}"><link rel="alternate" hreflang="x-default" href="${config.url}${en}">
<link rel="alternate" type="application/atom+xml" title="${config.name}" href="${c.base}/feed.xml">${feeds.map(([name, href]) => html`<link rel="alternate" type="application/atom+xml" title="${name}" href="${href}">`)}
${data && raw(`<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`)}
<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" href="${asset('mark.svg')}" type="image/svg+xml"><link rel="apple-touch-icon" href="${asset('icon.png')}"><link rel="stylesheet" href="${asset('style.css')}">${script('site.js')}${c.admin && script('card.js')}</head>
<body><header class="top"><div class="wrap">
<a class="brand" href="${c.base || '/'}"><img src="${asset('mark.svg')}" width="30" height="30" alt=""><span style="--word:url(${asset('wordmark.svg')})">${config.name}</span></a>
<form class="find" role="search" action="${c.base || '/'}">${glyph('search')}<input type="search" name="q" value="${c.url.searchParams.get('q') ?? ''}" placeholder="${c.t('プラグインを検索', 'Search plugins')}" aria-label="${c.t('検索', 'Search')}" autocomplete="off"><kbd>/</kbd>${Object.entries(hidden).filter(([, v]) => v).map(([k, v]) => html`<input type="hidden" name="${k}" value="${v}">`)}</form>
<nav>${tab('list', c.base || '/', c.t('一覧', 'Browse'))}${tab('updates', `${c.base}/updates`, c.t('更新情報', 'Updates'))}${c.admin && tab('admin', '/admin', '管理')}</nav>
<a class="lang" href="${other}${c.url.search}" lang="${c.lang === 'en' ? 'ja' : 'en'}">${c.lang === 'en' ? '日本語' : 'English'}</a>
<details class="theme"><summary aria-label="${c.t('テーマ', 'Theme')}" title="${c.t('テーマ', 'Theme')}">${glyph('theme')}</summary><div>${[['', 'auto', c.t('端末に合わせる', 'Match device')], ['light', 'light', c.t('ライト', 'Light')], ['dark', 'dark', c.t('ダーク', 'Dark')]].map(([v, g, l]) => html`<button type="button" data-set-theme="${v}" aria-pressed="${v === c.theme ? 'true' : 'false'}">${glyph(g)}${l}</button>`)}</div></details>
</div></header>
<main class="wrap">${body}</main>
${footer(c)}</body></html>`;
}

function footer(c) {
  const works = c.works().filter(p => p.published && p.latest).sort((a, b) => b.latest.date.localeCompare(a.latest.date)), home = c.base || '/';
  const servers = Object.keys(LOADERS).filter(k => works.some(p => p.loaders.includes(k)));
  const column = (title, links) => links.length > 0 && html`<section><h2>${title}</h2><ul>${links.map(([href, label]) => html`<li><a href="${href}">${label}</a></li>`)}</ul></section>`;
  return html`<footer><div class="wrap"><nav aria-label="${c.t('フッター', 'Footer')}">
${column(c.t('プラグインと Mod', 'Plugins & mods'), works.slice(0, 6).map(p => [`${c.base}/p/${p.slug}`, p.name]))}
${column(c.t('動かす環境', 'Runs on'), servers.map(k => [`${home}?on=${k}`, LOADERS[k]]))}
${column(c.t('サイト', 'Site'), [[home, c.t('一覧', 'Browse')], [`${c.base}/updates`, c.t('更新情報', 'Updates')], [`${c.base}/feed.xml`, 'RSS'], [`${c.base}/about`, c.t('このサイトについて', 'About')], ...(config.status ? [[`${c.base}/status`, c.t('稼働状況', 'Status')]] : []), [`${c.base}/about#privacy`, c.t('プライバシー', 'Privacy')]])}
${column(c.t('リンク', 'Links'), [[config.home, new URL(config.home).host], [`https://github.com/${config.github}`, 'GitHub']])}
</nav><div class="legal"><a href="${config.home}">© ${config.author}</a><small>${c.t('Minecraft の公式サービスではありません。Mojang や Microsoft の承認も受けていません。', 'Not an official Minecraft service. Not approved by or associated with Mojang or Microsoft.')}</small></div>
<div class="giant" aria-hidden="true"><img src="${asset('mark.svg')}" alt=""><span style="--word:url(${asset('wordmark.svg')})"></span></div></div></footer>`;
}

/** Matches in the name come before matches in the text. */
const rank = (p, q) => q && !p.name.toLowerCase().includes(q.toLowerCase()) ? 1 : 0;

export function listPage(c, projects, games) {
  projects = projects.map(p => ({ ...p, images: imagesFor(p.images, c.lang) }));
  const g = k => c.url.searchParams.get(k) ?? '';
  const f = { q: g('q'), mc: g('mc'), on: g('on'), cat: g('cat'), type: g('type') }, sort = g('sort');
  const matching = matchingText(projects, f.q);
  const found = filterProjects(matching, f).sort((a, b) => sort === 'downloads' ? b.downloads - a.downloads : sort === 'name' ? a.name.localeCompare(b.name) : rank(a, f.q) - rank(b, f.q));
  const link = change => { const s = new URLSearchParams(Object.entries({ ...f, sort, ...change }).filter(([, v]) => v)).toString(); return `${c.base || '/'}${s && `?${s}`}`; };

  const facet = (key, title, all) => {
    const rows = Object.entries(all).map(([k, label]) => [k, label, filterProjects(matching, { ...f, [key]: k }).length]).filter(([k, , n]) => n || k === f[key]);
    return rows.length > 1 || f[key] ? html`<section><h2>${title}</h2><ul>${rows.map(([k, label, n]) => html`<li><a data-live href="${link({ [key]: f[key] === k ? '' : k })}"${f[key] === k ? raw(' aria-current="true"') : ''}><span class="tick"></span>${label}<span class="n">${n}</span></a></li>`)}</ul></section>` : '';
  };
  const pairs = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, c.of(v)]));
  const used = new Set(projects.flatMap(p => p.games));
  const chosen = [f.q && ['q', `「${f.q}」`], f.cat && CATEGORIES[f.cat] && ['cat', c.of(CATEGORIES[f.cat])], f.on && LOADERS[f.on] && ['on', LOADERS[f.on]], f.mc && ['mc', `Minecraft ${f.mc}`], f.type && TYPES[f.type] && ['type', c.of(TYPES[f.type])]].filter(Boolean);

  const params = setupQuery(f.mc, f.on);
  const get = (p, hit) => {
    if (!hit) return '';
    const direct = hit.v === p.latest && hit.v.files.length === 1 && !requirements(c, p, hit.f.loaders[0]);
    const href = direct ? fileUrl(p, hit.v, hit.f) : `${c.base}/p/${p.slug}${params}#download`;
    return html`<a class="button plain get" href="${href}" aria-label="${c.t(`${p.name} をダウンロード`, `Download ${p.name}`)}">${glyph('download')}<span>${c.t('ダウンロード', 'Download')}</span></a>`;
  };
  const row = p => {
    const hit = p.latest && choose(p, f.mc, f.on);
    const loaders = f.on && p.loaders.includes(f.on) ? [f.on, ...p.loaders.filter(l => l !== f.on)] : p.loaders;
    const shown = hit?.v ?? p.latest;
    return html`<li><span class="cover${p.images[0] ? '' : ' none'}">${p.images[0] ? cover(p.images[0]) : icon(p, 48)}</span><div class="what"><h3>${p.images[0] && icon(p, 26)}<a href="${c.base}/p/${p.slug}${params}">${p.name}</a>${p.latest && channel(c, shown)}${!p.published && draft(c)}</h3>
<p>${c.text(p, 'summary')}</p>
<p class="tags">${p.categories.map(k => CATEGORIES[k] && html`<span>${c.of(CATEGORIES[k])}</span>`)}${p.downloads > 0 && html`<small title="${c.t('CraftShelf でのダウンロード数', 'CraftShelf downloads')}">${glyph('download')}${num(p.downloads)}</small>`}</p></div>
${p.latest && html`<ul class="facts"><li title="${c.t('対応する Minecraft', 'Minecraft versions')}">${glyph('cube')}${f.mc || formatRange(p.games, games)}</li><li title="${runs(c, p)}: ${names(loaders)}">${glyph('server')}${p.loaders.length > 3 ? html`${names(loaders.slice(0, 2))}<span class="n">+${p.loaders.length - 2}</span>` : names(loaders)}</li><li title="${c.t('更新', 'Updated')}">${glyph('clock')}${shown === p.latest ? ago(c, shown.date) : c.t('対応する旧版', 'Older match')}<span class="n">v${shown.number}</span></li></ul>`}${get(p, hit)}</li>`;
  };

  const body = html`<div id="browse" class="browse"><aside id="facets">
${facet('cat', c.t('カテゴリ', 'Category'), pairs(CATEGORIES))}${facet('on', c.t('動かす環境', 'Runs on'), LOADERS)}${new Set(projects.map(p => p.type)).size > 1 && facet('type', c.t('種類', 'Kind'), pairs(TYPES))}
<section><h2><label for="mc">Minecraft</label></h2><select id="mc" data-param="mc"><option value="">${c.t('すべてのバージョン', 'Any version')}</option>${games.filter(v => used.has(v)).reverse().map(v => html`<option${v === f.mc ? raw(' selected') : ''}>${v}</option>`)}</select></section></aside>
<div class="results"><div class="bar"><h1>${c.t('プラグインと Mod', 'Plugins & mods')} <span class="n">${found.length}</span></h1><p class="hello">${c.t('Minecraft のバージョンと動作環境から探せます。', 'Find a download for your Minecraft version and platform.')}</p><div>
<button type="button" class="button plain more" data-toggle="facets" aria-expanded="false">${glyph('filter')}${c.t('絞り込み', 'Filter')}</button>
<select data-param="sort" aria-label="${c.t('並び順', 'Sort')}">${[['', c.t('更新が新しい順', 'Recently updated')], ['downloads', c.t('ダウンロードが多い順', 'Most downloaded')], ['name', c.t('名前順', 'Name')]].map(([v, l]) => html`<option value="${v}"${v === sort ? raw(' selected') : ''}>${l}</option>`)}</select></div></div>
${chosen.length > 0 && html`<p class="chosen">${chosen.map(([k, l]) => html`<a data-live href="${link({ [k]: '' })}" aria-label="${c.t(`${l} を外す`, `Remove ${l}`)}">${l}${glyph('close')}</a>`)}${chosen.length > 1 && html`<a data-live class="clear" href="${c.base || '/'}">${c.t('すべて外す', 'Clear all')}</a>`}</p>`}
${found.length ? html`<ul class="list">${found.map(row)}</ul>` : html`<div class="empty"><h2>${c.t('見つかりませんでした', 'No results')}</h2><p>${c.t('別の言葉で探すか、絞り込みを外してください。', 'Try other words or remove a filter.')}</p><a data-live class="button plain" href="${c.base || '/'}">${c.t('すべて表示', 'Show all')}</a></div>`}</div></div>`;
  return layout(c, { body, nav: 'list', hidden: { ...f, q: '', sort }, description: pitch(c.lang), data: {
    '@context': 'https://schema.org', '@type': 'WebSite', name: config.name, url: `${config.url}${c.base}/`, inLanguage: c.lang,
  } });
}

function setupQuery(mc, on) {
  const params = new URLSearchParams();
  if (mc) params.set('mc', mc);
  if (on) params.set('on', on);
  return params.size ? '?' + params : '';
}

// Use the newest supported combination when just one filter was specified.
function selection(c, p) {
  const q = c.url.searchParams;
  const mc = p.games.includes(q.get('mc')) ? q.get('mc') : '';
  const on = p.loaders.includes(q.get('on')) ? q.get('on') : '';
  const best = choose(p, mc, on);
  const game = mc || best?.f.games.at(-1) || p.games.at(-1);
  const loader = on || choose(p, game, '')?.f.loaders[0] || p.loaders[0];
  return { mc: game, on: loader, filterGame: mc, filterLoader: on, params: setupQuery(mc, on), hit: choose(p, game, loader) };
}

function requirements(c, p, on) {
  if (p.slug === 'sceneshot' || (p.slug === 'craftmcp' && on === 'fabric'))
    return html`<p class="hint">${c.t('必須', 'Required')} · <a class="rest" href="https://modrinth.com/mod/fabric-api">Fabric API</a></p>`;
  if (p.slug === 'lucky-casino' || p.slug === 'lucky-arcade')
    return html`<p class="hint">${c.t('プレイ料金の決済には Vault または VaultUnlocked と経済プラグインが必要です。', 'Payments require Vault or VaultUnlocked and an economy plugin.')} <a class="rest" href="${c.base}/p/ballast-economy">Ballast Economy</a></p>`;
  const optional = { freshworld: 'Chunky, ChunkyBorder, PlaceholderAPI', boundgrave: 'BoundPack, Vault, FeatherMap',
    feathermap: 'WorldGuard, GriefPrevention', 'ballast-economy': 'Vault, BlueMap, FeatherMap, PlaceholderAPI', craftmcp: 'CoreProtect, LuckPerms' };
  const names = Object.hasOwn(optional, p.slug) && optional[p.slug];
  return names && ['paper', 'purpur', 'folia'].includes(on) ? html`<p class="hint">${c.t('任意の連携', 'Optional integrations')} · ${names}</p>` : '';
}

/** The window behind the download button: pick the server, get the one right file. */
function downloadDialog(c, p, start) {
  const { mc, on, hit } = selection(c, p);
  const folder = ['fabric', 'neoforge', 'forge'].includes(on) ? 'mods' : on === 'minecraft' ? null : 'plugins';
  return html`<dialog id="get" aria-labelledby="get-title"><div class="dialog-head"><h2 id="get-title" tabindex="-1" autofocus>${c.t(`${p.name} をダウンロード`, `Download ${p.name}`)}</h2><button type="button" class="x" data-close aria-label="${c.t('閉じる', 'Close')}">${glyph('close')}</button></div>
<div id="download" aria-live="polite"><form data-pick action="${c.base}/p/${p.slug}">
<label>${c.t('Minecraft のバージョン', 'Minecraft version')}<select name="mc">${[...p.games].reverse().map(v => html`<option${v === mc ? raw(' selected') : ''}>${v}</option>`)}</select></label>
<label>${p.type === 'mod' ? runs(c, p) : c.t('サーバーの種類', 'Server type')}<select name="on">${p.loaders.map(l => html`<option value="${l}"${l === on ? raw(' selected') : ''}>${LOADERS[l]}</option>`)}</select></label></form>
${hit ? html`<div class="pick-status">${hit.v === p.latest ? c.t('最新版', 'Latest release') :
    c.t(`この環境で使える最新の版です。最新版 v${p.latest.number} は対象外です。`, `Newest compatible release. The latest release, v${p.latest.number}, does not support this setup.`)}</div>
<div class="file">${glyph('file')}<div><strong>${hit.f.name}</strong><small>v${hit.v.number}・${c.of(CHANNELS[hit.v.channel])}・${size(hit.f.size)}</small></div></div>
<a class="button" href="${fileUrl(p, hit.v, hit.f)}">${glyph('download')}${c.t('ダウンロード', 'Download')}</a>
${requirements(c, p, on)}
${folder && html`<p class="hint">${raw(p.type === 'mod' ? c.t('Minecraft の <code>mods</code> フォルダに入れて、ゲームを起動し直してください。', 'Put it in the <code>mods</code> folder of your Minecraft and start the game again.') : c.t(`サーバーの <code>${folder}</code> フォルダに入れて、再起動してください。`, `Put it in your server's <code>${folder}</code> folder and restart.`))}</p>`}
${start && html`<a class="rest" data-close href="${c.base}/p/${p.slug}${setupQuery(mc, on)}#${start}">${c.t('はじめ方を見る', 'How to start')}</a>`}
<details><summary>SHA-256</summary><code class="hash">${hit.f.sha256}</code></details>`
    : html`<p class="hint">${c.t('この組み合わせに対応したファイルはありません。別のバージョンかサーバーを選んでください。', 'No file supports this combination. Choose another version or server.')}</p><a class="rest" data-reset-pick href="${c.base}/p/${p.slug}#download">${c.t('推奨の組み合わせに戻す', 'Reset selection')}</a>`}</div></dialog>`;
}

/** "craftmcp.aki.sh/docs" for the address of a link. */
const hostOf = url => url.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '');

/** What search engines show under a project's name: what it does, what it runs on, and that it is free. */
function pitchOf(c, p, games) {
  const summary = c.text(p, 'summary').replace(/[。.]$/, ''), on = names(p.loaders), mc = formatRange(p.games, games);
  if (!p.latest) return summary;
  return c.t(`${summary}。Minecraft ${mc} の ${on} で動く${TYPES[p.type][0]}です。無料でダウンロードできます。`,
    `${summary}. A free ${TYPES[p.type][1].toLowerCase()} for ${on} on Minecraft ${mc}.`);
}
/** The same facts in the form search engines read (schema.org). */
const dataOf = (c, p, games, image) => p.latest && {
  '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: p.name, description: c.text(p, 'summary'),
  url: `${config.url}${c.base}/p/${p.slug}`, applicationCategory: 'GameApplication', operatingSystem: `Minecraft ${formatRange(p.games, games)} (${names(p.loaders)})`,
  softwareVersion: p.latest.number, dateModified: p.latest.date, inLanguage: c.lang, ...(image && { image: config.url + image }),
  author: { '@type': 'Person', name: config.author, url: config.home }, offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY' },
};

/**
 * Lays the description out for reading. A part (h3) with one picture becomes text beside its picture, parts that are only
 * lists stand in two columns, two pictures in a row stand side by side, and the picture at the top of the page is left out where it would only repeat. Pictures load in page size.
 */
export function dress(c, text, lead) {
  const PIC = /<p><img src="[^"]*"[^>]*><\/p>/g, out = [];
  let groups = [];
  const close = () => { if (groups.length) out.push(groups.length > 1 ? `<div class="groups">${groups.join('')}</div>` : groups[0]); groups = []; };
  for (const part of text.split(/(?=<h[23] id=)/)) {
    const pics = part.match(PIC) ?? [];
    if (!pics.length && /^<h3 [^>]*>[^\n]*?<\/h3><ul>.*<\/ul>$/s.test(part) && !/<\/ul>(?!<\/li>|$)/.test(part)) { groups.push(`<section>${part}</section>`); continue; }
    close();
    if (part.startsWith('<h3') && pics.length === 1 && !part.includes('<table')) out.push(`<section class="feat"><div>${part.replace(pics[0], '')}</div>${pics[0]}</section>`);
    else out.push(part.replace(PIC, m => lead && m.includes(`"/media/${lead}"`) ? '' : m));
  }
  close();
  return out.join('').replace(/(?:<p><img src="[^"]*"[^>]*><\/p>){2}/g, m => `<div class="pair">${m}</div>`).replace(/<img src="\/media\/([0-9a-f]{64})"/g, (_, h) => `<img src="/media/${c.mid(h)}" data-full="/media/${h}"`);
}

export function projectPage(c, p, games, tab, only = null) {
  p = { ...p, images: imagesFor(p.images, c.lang) };
  const at = `${c.base}/p/${p.slug}`;
  const { params, hit, filterGame: mc, filterLoader: on } = selection(c, p);
  const link = (id, href, label, n) => html`<a href="${href}${params}"${tab === id ? raw(' aria-current="page"') : ''}>${label}${n > 0 && html`<span class="n">${n}</span>`}</a>`;
  const about = dress(c, markdown(c.text(p, 'body')), p.images[0]?.sha), wide = p.images[0]?.size && p.images[0].size[0] / p.images[0].size[1] > 2.2, side = Math.min(3, p.images.length - 1);
  const parts = [...about.matchAll(/<h2 id="([^"]+)">(.*?)<\/h2>/g)].map(m => [raw(m[1]), raw(m[2].replace(/<[^>]+>/g, ''))]);

  const matchingFiles = v => only || !params ? v.files : v.files.filter(f => supportsFile(f, mc, on));
  const files = v => html`<ul class="files">${matchingFiles(v).map(f => html`<li${params && supportsFile(f, mc, on) ? raw(' class="compatible"') : ''}>${glyph('file')}<a href="${fileUrl(p, v, f)}">${f.name}</a><span>${names(f.loaders)}</span><span>${formatRange(f.games, games)}</span><span class="n">${size(f.size)}</span>${only && html`<code class="hash">SHA-256: ${f.sha256}</code>`}</li>`)}</ul>`;
  const release = v => html`<article class="release"><header><h2><a href="${at}/v/${enc(v.number)}${params}">v${v.number}</a></h2>${channel(c, v)}${!v.published && draft(c)}<p>${ago(c, v.date)}</p></header>
<div>${c.text(v, 'changelog') && html`<div class="md">${raw(markdown(c.text(v, 'changelog')))}</div>`}
${matchingFiles(v).length > 3 && !only ? html`<details class="assets"${params && hit?.v === v ? raw(' open') : ''}><summary>${c.t(`ファイル ${matchingFiles(v).length} 個`, `${matchingFiles(v).length} files`)}</summary>${files(v)}</details>` : files(v)}</div></article>`;
  const shown = only ? [only] : params ? p.versions.filter(v => matchingFiles(v).length) : p.versions, near = tab === 'about' ? related(p, c.works()) : [];
  const latest = p.latest && c.text(p.latest, 'changelog'), some = latest ? points(latest, 5) : [], rest = latest ? count(latest) - some.length : 0;
  const news = some.length > 0 && html`<section class="after" id="changes"><h2>${c.t(`v${p.latest.number} で変わったこと`, `New in v${p.latest.number}`)}<small>${ago(c, p.latest.date)}</small></h2>
<div class="md">${raw(markdown(some.map(l => `- ${l}`).join('\n')))}</div><a class="rest" href="${at}/v/${enc(p.latest.number)}${params}">${rest > 0 ? c.t(`ほか ${rest} 件の変更`, `${rest} more changes`) : c.t('この版を見る', 'See this version')}</a></section>`;
  // A picture that opens in the viewer (site.js); without scripts, the picture itself. "more" counts those not shown.
  // Never cut: the frame takes the picture's own shape when it is large, and small ones that would lose much are shown whole.
  const shot = (i, kind, more = 0) => html`<a class="shot ${kind}${i.size && Math.abs(Math.log(i.size[0] / i.size[1] / 1.6)) > 0.25 ? ' whole' : ''}" data-view href="/media/${i.sha}"${kind === 'rest' ? raw(' hidden') : ''}${kind === 'lead' && i.size && (wide || !side) && raw(` style="aspect-ratio:${i.size[0]}/${i.size[1]}"`)}><img src="/media/${kind === 'lead' ? i.mid : i.small}" alt="${c.text(i, 'caption') || c.t(`${p.name} の画像`, `Picture of ${p.name}`)}" data-caption="${c.text(i, 'caption')}"${kind === 'lead' ? '' : raw(' loading="lazy"')}>${more > 0 && html`<span class="more-shots">+${more}</span>`}</a>`;
  const refine = tab === 'versions' && !only && html`<form class="refine" method="get" action="${at}/versions">
<label>Minecraft<select name="mc"><option value="">${c.t('すべて', 'All versions')}</option>${[...p.games].reverse().map(g => html`<option${g === mc ? raw(' selected') : ''}>${g}</option>`)}</select></label>
<label>${runs(c, p)}<select name="on"><option value="">${c.t('すべて', 'All')}</option>${p.loaders.map(l => html`<option value="${l}"${l === on ? raw(' selected') : ''}>${LOADERS[l]}</option>`)}</select></label>
<button class="button plain">${c.t('絞り込む', 'Filter')}</button></form>`;
  const main = tab === 'versions' ? html`${refine}${params && html`<p class="match-note">${only ? c.t('対応ファイルを強調表示', 'Matching files highlighted') : c.t(`対応する版 ${shown.length} 件`, `${shown.length} matching releases`)} · ${[mc, LOADERS[on]].filter(Boolean).join(' / ')} <a class="rest" href="${only ? at + '/v/' + enc(only.number) : at + '/versions'}">${c.t('解除', 'Clear')}</a></p>`}${only && html`<p class="crumb"><a href="${at}/versions${params}">${c.t('すべてのバージョン', 'All versions')}</a> / v${only.number}</p>`}${shown.length ? shown.map(release) : html`<p class="empty">${params ? c.t('選んだ環境に対応するファイルがありません。', 'No files for this setup.') : c.t('まだ公開されていません。', 'Nothing has been released yet.')}</p>`}`
    : tab === 'images' ? html`<div class="pictures">${p.images.map(i => html`<figure>${shot(i, '')}${c.text(i, 'caption') && html`<figcaption>${c.text(i, 'caption')}</figcaption>`}</figure>`)}</div>`
      : html`${p.images[0] && html`<div class="shots${wide || !side ? '' : ' beside'}" style="--k:${side}"><div class="stand">${shot(p.images[0], 'lead')}${p.images.length > 1 && html`<div class="strip">${p.images.slice(1).map((i, n) => shot(i, n < 3 ? '' : 'rest', n === 2 ? p.images.length - 4 : 0))}</div>`}</div><div class="shot-label"><span>${c.text(p.images[0], 'caption')}</span>${p.images.length > 1 && html`<a href="${at}/images${params}">${c.t(`全 ${p.images.length} 枚を見る`, `View all ${p.images.length} images`)}</a>`}</div></div>`}<div class="md">${about ? raw(about) : html`<p class="empty">${c.t('説明はまだありません。', 'No description yet.')}</p>`}</div>${news}${near.length > 0 && html`<section class="after" id="related"><h2>${c.t('関連する作品', 'Related')}</h2><ul class="near">${near.map(o => html`<li>${icon(o, 44)}<div><a href="${c.base}/p/${o.slug}">${o.name}</a><p>${c.text(o, 'summary')}</p></div></li>`)}</ul></section>`}`;

  const body = html`${!p.published && html`<p class="notice">下書きです。自分にだけ見えています。</p>`}
<div class="head">${icon(p, 80)}<div class="title"><h1>${p.name}</h1><p>${c.text(p, 'summary')}</p>
${p.latest && html`<p class="meta"><span>${glyph('file')}v${p.latest.number}${channel(c, p.latest)}</span><span>${glyph('clock')}${ago(c, p.latest.date)}</span>${p.downloads > 0 && html`<span>${glyph('download')}${c.t(`${num(p.downloads)} 件のダウンロード（CraftShelf）`, `${num(p.downloads)} CraftShelf downloads`)}</span>`}${p.links[0] && html`<a href="${p.links[0].url}">${glyph('site')}${hostOf(p.links[0].url)}</a>`}</p>`}</div>
<div class="do">${c.admin && html`<a class="button plain" href="/admin/p/${p.slug}">編集</a>`}${p.latest && html`<a class="button big" href="${at}/versions${params}" data-open="get">${glyph('download')}${c.t('ダウンロード', 'Download')}</a>`}</div></div>
<nav class="tabs">${link('about', at, c.t('説明', 'Overview'))}${link('versions', `${at}/versions`, c.t('バージョン', 'Versions'), p.versions.length)}${p.images.length > 0 && link('images', `${at}/images`, c.t('画像', 'Images'), p.images.length)}</nav>
<div class="cols"><div class="main">${main}</div>
<aside><section><h2>${c.t('対応環境', 'Compatibility')}</h2><dl><dt>Minecraft</dt><dd>${p.games.length ? formatRange(p.games, games) : '-'}</dd><dt>${runs(c, p)}</dt><dd>${names(p.loaders) || '-'}</dd></dl></section>
${(p.source_url || p.links.length > 0) && html`<section><h2>${c.t('リンク', 'Links')}</h2><ul class="links">${p.links.map(l => html`<li><a href="${l.url}">${glyph('site')}<span>${(c.lang === 'en' ? l.en || l.ja : l.ja || l.en)}<small>${hostOf(l.url)}</small></span></a></li>`)}
${p.source_url && html`<li><a href="${p.source_url}${c.t('/blob/HEAD/README.ja.md', '#readme')}">${glyph('book')}${c.t('詳しい説明（README）', 'Full guide (README)')}</a></li><li><a href="${p.source_url}">${glyph('code')}${c.t('ソースコード', 'Source code')}</a></li><li><a href="${p.source_url}/issues">${glyph('issue')}${c.t('不具合を報告', 'Report an issue')}</a></li>`}<li><a href="${at}/feed.xml">${glyph('feed')}${c.t('更新を RSS で受け取る', 'Follow updates by RSS')}</a></li></ul></section>`}
<section><h2>${c.t('詳細', 'Details')}</h2><dl>${p.license && html`<dt>${c.t('ライセンス', 'License')}</dt><dd>${p.license}</dd>`}<dt>${c.t('カテゴリ', 'Category')}</dt><dd>${p.categories.map((k, i) => html`${i ? ', ' : ''}<a href="${c.base || '/'}?cat=${k}">${c.of(CATEGORIES[k])}</a>`)}</dd></dl></section>
${tab === 'about' && parts.length > 2 && html`<nav class="toc"><h2>${c.t('目次', 'On this page')}</h2><ul>${parts.map(([id, label]) => html`<li><a href="#${id}">${label}</a></li>`)}${news && html`<li><a href="#changes">${c.t('最新版で変わったこと', 'What is new')}</a></li>`}</ul></nav>`}</aside></div>${p.latest && downloadDialog(c, p, parts.find(([, l]) => /^(はじめ方|Getting started|How to start|Setup|Start)/i.test(String(l)))?.[0])}`;
  const first = p.images[0]?.sha, large = c.card(projectCard(p, c.lang)) ?? first, picture = large ?? p.icon;
  const image = picture && `/media/${picture}`, name = only ? `${p.name} ${only.number}` : p.name;
  const title = only ? name : tab === 'versions' ? c.t(`${name} のバージョン`, `${name} versions`) : tab === 'images' ? c.t(`${name} の画像`, `${name} pictures`) : [name, c.text(p, 'summary')].filter(Boolean).join(' - ');
  return layout(c, { title, share: name, description: pitchOf(c, p, games), body, image, wide: !!large, data: tab === 'about' && dataOf(c, p, games, first ? `/media/${first}` : image), feeds: [[p.name, `${at}/feed.xml`]] });
}

export const recent = (projects, n) => projects.flatMap(p => p.versions.filter(v => v.published && v.files.length).map(v => ({ p, v })))
  .sort((a, b) => b.v.date.localeCompare(a.v.date)).slice(0, n);

/**
 * The first few points of a changelog, wrapped lines joined, and how many there are. Without the headings around them a fix
 * would read as if the fault were still there, so those say what they are.
 */
export const points = (text, n = 3) => text.replace(/([^\x00-\x7f])\n {2,}(?=[^\x00-\x7f])/g, '$1').replace(/\n {2,}(?![-*] |\d)/g, ' ').split('\n').reduce((s, l) => {
  if (/^#+ /.test(l)) s.fix = /^#+ (?:(修正)|Fixed)\s*$/.exec(l);
  else if (/^[-*] /.test(l)) s.all.push((s.fix ? (s.fix[1] ? '修正: ' : 'Fixed: ') : '') + l.slice(2));
  return s;
}, { all: [], fix: null }).all.slice(0, n);
const count = text => text.match(/^[-*] /gm)?.length ?? 0;

/** Works that name each other in their descriptions come first, then those that share a category. */
export function related(p, all, n = 3) {
  const names = (a, b) => `${a.body_ja}\n${a.body_en}`.includes(b.name);
  const score = o => (names(p, o) ? 20 : 0) + (names(o, p) ? 10 : 0) + o.categories.filter(k => p.categories.includes(k) && k !== 'utility' && k !== 'management').length; // those two say little
  return all.filter(o => o.id !== p.id && o.published && o.latest).map(o => [score(o), o]).filter(([s]) => s).sort((a, b) => b[0] - a[0]).slice(0, n).map(([, o]) => o);
}

export function updatesPage(c, projects) {
  const row = ({ p, v }) => {
    const text = c.text(v, 'changelog'), some = points(text), rest = count(text) - some.length, to = `${c.base}/p/${p.slug}/v/${enc(v.number)}`;
    return html`<li>${icon(p, 40)}<div><h2><a href="${to}">${p.name} v${v.number}</a>${channel(c, v)}${ago(c, v.date)}</h2>
<div class="md">${raw(markdown(some.length ? some.map(l => `- ${l}`).join('\n') : text.split('\n\n')[0]))}</div>
${rest > 0 && html`<a class="rest" href="${to}">${c.t(`ほか ${rest} 件の変更`, `${rest} more changes`)}</a>`}</div></li>`;
  };
  const body = html`<div class="narrow"><div class="bar"><h1>${c.t('更新情報', 'Updates')}</h1><a class="rest" href="${c.base}/feed.xml">RSS</a></div><ol class="updates">${recent(projects, 50).map(row)}</ol></div>`;
  return layout(c, { title: c.t('更新情報', 'Updates'), description: c.t('新しく公開した版と、変わったところ', 'New versions and what changed'), body, nav: 'updates' });
}

export const aboutPage = c => layout(c, {
  title: c.t('このサイトについて', 'About'), description: c.t('サイト情報、プライバシー、利用について', 'About the site, privacy and using the plugins'),
  body: html`<div class="narrow"><div class="bar"><h1>${c.t('このサイトについて', 'About this site')}</h1></div><div class="md about">${SECTIONS.map(s => html`<section id="${s.id}"><h2>${c.of(s.title)}</h2>${raw(markdown(s[c.lang]().trim()))}</section>`)}
<p class="when">${c.t('最終更新', 'Last updated')}: ${day(UPDATED)}</p></div></div>`,
});

/** New versions of every project, or of the one given. */
export function feed(c, projects, only = null) {
  const list = recent(only ? [only] : projects, 30), at = config.url + c.base + (only ? `/p/${only.slug}` : '');
  return html`<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${c.lang}"><title>${only ? `${only.name} - ${config.name}` : config.name}</title><id>${at}${only ? '' : '/'}</id><link href="${at}${only ? '' : '/'}"/><link rel="self" href="${at}/feed.xml"/>
<updated>${list[0]?.v.date ?? '2026-01-01T00:00:00Z'}</updated><author><name>${config.author}</name></author>
${list.map(({ p, v }) => { const u = `${config.url}${c.base}/p/${p.slug}/v/${enc(v.number)}`; return html`<entry><title>${p.name} ${v.number}</title><id>${u}</id><link href="${u}"/><updated>${v.date}</updated><content type="html">${markdown(c.text(v, 'changelog'))}</content></entry>`; })}</feed>`;
}
/** Every public page, for search engines. */
export function sitemap(projects) {
  const newest = recent(projects, 1)[0]?.v.date;
  const pages = [['/', newest], ['/updates', newest], ['/about', UPDATED], ...(config.status ? [['/status']] : []), ...projects.flatMap(p => [[`/p/${p.slug}`, p.updated], [`/p/${p.slug}/versions`, p.latest?.date]])];
  const url = (lang, u) => config.url + (lang === 'en' ? `/en${u === '/' ? '' : u}` : u);
  return html`<?xml version="1.0" encoding="utf-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${pages.flatMap(([u, date]) => ['ja', 'en'].map(lang => html`<url><loc>${url(lang, u)}</loc>${date && html`<lastmod>${date}</lastmod>`}${['ja', 'en'].map(l => html`<xhtml:link rel="alternate" hreflang="${l}" href="${url(l, u)}"/>`)}</url>`))}</urlset>`;
}
export const messagePage = (c, title, message) => layout(c, { title, body: html`<div class="empty"><h1>${title}</h1><p>${message}</p><a class="button plain" href="${c.base || '/'}">${c.t('一覧に戻る', 'Back to the list')}</a></div>` });
