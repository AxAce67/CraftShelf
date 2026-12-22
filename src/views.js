// The public pages.
import { config } from './config.js';
import { CATEGORIES, CHANNELS, LOADERS, TYPES, formatRange } from './games.js';
import { html, raw } from './html.js';
import { markdown } from './markdown.js';

export const size = n => n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`;
export const day = iso => new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(0, 10).replaceAll('-', '/');
export const enc = encodeURIComponent;
const num = n => n.toLocaleString('en-US');

/** What a page needs to know about the visitor: language, whether it is the owner, and the address. */
export function context({ lang, admin, url }) {
  const base = lang === 'en' ? '/en' : '';
  return {
    lang, admin, url, base, t: (ja, en) => lang === 'en' ? en : ja, of: pair => pair[lang === 'en' ? 1 : 0],
    // Text in the visitor's language, or in the other one when it is missing.
    text: (o, key) => (lang === 'en' ? o[`${key}_en`] || o[`${key}_ja`] : o[`${key}_ja`] || o[`${key}_en`]) || '',
  };
}

export const icon = (p, px) => p.icon
  ? html`<img class="icon" src="/media/${p.icon}" width="${px}" height="${px}" alt="">`
  : html`<span class="icon none" style="width:${px}px;height:${px}px;font-size:${Math.round(px * .42)}px" aria-hidden="true">${p.name[0]}</span>`;
const channel = (c, v) => v.channel === 'release' ? '' : html` <span class="chan">${c.of(CHANNELS[v.channel])}</span>`;
const loaders = list => list.map(l => LOADERS[l]).join(' / ');

export function layout(c, { title, description, body, nav = '', wide = false }) {
  const other = c.lang === 'en' ? (c.url.pathname.replace(/^\/en(?=\/|$)/, '') || '/') : `/en${c.url.pathname === '/' ? '' : c.url.pathname}`;
  const q = c.url.search, tab = (id, href, label) => html`<a href="${href}"${nav === id ? raw(' aria-current="page"') : ''}>${label}</a>`;
  return html`<!doctype html>
<html lang="${c.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title ? `${title} - ${config.name}` : config.name}</title>
${description && html`<meta name="description" content="${description}"><meta property="og:description" content="${description}">`}
<meta property="og:title" content="${title || config.name}"><meta property="og:site_name" content="${config.name}">
<link rel="alternate" hreflang="${c.lang === 'en' ? 'ja' : 'en'}" href="${config.url}${other}">
<link rel="alternate" type="application/atom+xml" title="${config.name}" href="${c.base}/feed.xml">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/style.css"><script src="/assets/site.js" defer></script></head>
<body><header class="top"><div class="wrap">
<a class="brand" href="${c.base || '/'}">${config.name}</a>
<nav>${tab('list', c.base || '/', c.t('一覧', 'Browse'))}${tab('updates', `${c.base}/updates`, c.t('更新', 'Updates'))}</nav>
<div class="right"><a href="${other}${q}" lang="${c.lang === 'en' ? 'ja' : 'en'}">${c.lang === 'en' ? '日本語' : 'English'}</a>${c.admin && html`<a href="/admin">管理</a>`}</div>
</div></header>
<main class="wrap${wide ? ' wide' : ''}">${body}</main>
<footer><div class="wrap"><span>${c.t(`${config.owner} が作った Minecraft 用のファイルを配っています。`, `Minecraft files made by ${config.owner}.`)}</span>
<span class="links"><a href="https://github.com/${config.owner}">GitHub</a><a href="${c.base}/feed.xml">${c.t('更新のフィード', 'Update feed')}</a></span>
<small>${c.t('Mojang や Microsoft とは関係がなく、承認も受けていません。', 'Not approved by or associated with Mojang or Microsoft.')}</small></div></footer></body></html>`;
}

const options = (list, now, any) => html`<option value="">${any}</option>${list.map(([v, l]) => html`<option value="${v}"${v === now ? raw(' selected') : ''}>${l}</option>`)}`;

/** Filters by the words, the Minecraft version, the server type and the kind of file. */
export function search(projects, { q = '', mc = '', on = '', type = '' }) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return projects.filter(p => {
    const hay = [p.name, p.slug, p.summary_ja, p.summary_en, ...p.categories.flatMap(k => CATEGORIES[k])].join(' ').toLowerCase();
    return words.every(w => hay.includes(w)) && (!type || p.type === type) &&
      ((!mc && !on) || p.versions.some(v => v.files.some(f => (!mc || f.games.includes(mc)) && (!on || f.loaders.includes(on)))));
  });
}

export function listPage(c, projects, games) {
  const g = k => c.url.searchParams.get(k) ?? '';
  const f = { q: g('q'), mc: g('mc'), on: g('on'), type: g('type'), sort: g('sort') };
  const found = search(projects, f);
  if (f.sort === 'downloads') found.sort((a, b) => b.downloads - a.downloads);
  if (f.sort === 'name') found.sort((a, b) => a.name.localeCompare(b.name));
  const used = new Set(projects.flatMap(p => p.games)), on = new Set(projects.flatMap(p => p.loaders)), types = new Set(projects.map(p => p.type));
  const keep = new URLSearchParams(Object.entries({ mc: f.mc, on: f.on }).filter(([, v]) => v)).toString();
  const body = html`<h1>${c.t('Minecraft のプラグインと Mod', 'Minecraft plugins and mods')}</h1>
<form class="filters" data-live="results" action="${c.base || '/'}">
<input type="search" name="q" value="${f.q}" placeholder="${c.t('名前や内容で探す', 'Search')}" aria-label="${c.t('検索', 'Search')}">
<select name="mc" aria-label="${c.t('Minecraft のバージョン', 'Minecraft version')}">${options(games.filter(v => used.has(v)).reverse().map(v => [v, v]), f.mc, c.t('Minecraft: すべて', 'Minecraft: any'))}</select>
<select name="on" aria-label="${c.t('サーバーの種類', 'Server type')}">${options(Object.entries(LOADERS).filter(([l]) => on.has(l)), f.on, c.t('サーバー: すべて', 'Server: any'))}</select>
${types.size > 1 && html`<select name="type" aria-label="${c.t('種類', 'Kind')}">${options(Object.entries(TYPES).filter(([k]) => types.has(k)).map(([k, v]) => [k, c.of(v)]), f.type, c.t('種類: すべて', 'Kind: any'))}</select>`}
<select name="sort" aria-label="${c.t('並び順', 'Sort')}">${[['', c.t('新しい順', 'Newest')], ['downloads', c.t('ダウンロード順', 'Most downloaded')], ['name', c.t('名前順', 'Name')]].map(([v, l]) => html`<option value="${v}"${v === f.sort ? raw(' selected') : ''}>${l}</option>`)}</select>
<noscript><button>${c.t('絞り込む', 'Apply')}</button></noscript></form>
<div id="results"><p class="count">${c.t(`${found.length} 件`, `${found.length} found`)}</p>
${found.length ? html`<ul class="list">${found.map(p => html`<li>${icon(p, 48)}
<div class="what"><h2><a href="${c.base}/p/${p.slug}${keep && `?${keep}`}">${p.name}</a>${!p.published && html` <span class="draft">${c.t('下書き', 'Draft')}</span>`}</h2><p>${c.text(p, 'summary')}</p></div>
<div class="runs"><span>${p.games.length ? formatRange(p.games, games) : '-'}</span><small>${loaders(p.loaders)}</small></div>
<div class="ver">${p.latest ? html`<span>${p.latest.number}${channel(c, p.latest)}</span><small>${day(p.latest.date)}</small>` : '-'}</div>
<div class="dl"><span>${num(p.downloads)}</span><small>${c.t('ダウンロード', 'downloads')}</small></div></li>`)}</ul>`
    : html`<p class="empty">${c.t('当てはまるものがありません。条件を減らしてみてください。', 'Nothing matches. Try fewer filters.')}</p>`}</div>`;
  return layout(c, { body, nav: 'list', description: c.t(`${config.owner} が作った Minecraft のプラグインと Mod の配布ページ`, `Minecraft plugins and mods made by ${config.owner}`) });
}

/** The newest file for a Minecraft version and a server type. */
export function choose(p, mc, on) {
  for (const v of p.versions) if (v.published) for (const f of v.files) if ((!mc || f.games.includes(mc)) && (!on || f.loaders.includes(on))) return { v, f };
  return null;
}
export const fileUrl = (p, v, f) => `/files/${p.slug}/${enc(v.number)}/${enc(f.name)}`;

function downloadBox(c, p, games) {
  const mc = p.games.includes(c.url.searchParams.get('mc')) ? c.url.searchParams.get('mc') : p.games.at(-1);
  const on = p.loaders.includes(c.url.searchParams.get('on')) ? c.url.searchParams.get('on') : p.loaders.find(l => p.latest?.files.some(f => f.games.includes(mc) && f.loaders.includes(l))) ?? p.loaders[0];
  const hit = p.latest && choose(p, mc, on);
  return html`<section class="box" id="download"><h2>${c.t('ダウンロード', 'Download')}</h2>
${p.latest ? html`<form data-live="download" action="${c.base}/p/${p.slug}">
<label>Minecraft<select name="mc">${[...p.games].reverse().map(v => html`<option${v === mc ? raw(' selected') : ''}>${v}</option>`)}</select></label>
<label>${c.t('サーバー', 'Server')}<select name="on">${p.loaders.map(l => html`<option value="${l}"${l === on ? raw(' selected') : ''}>${LOADERS[l]}</option>`)}</select></label>
<noscript><button>${c.t('選ぶ', 'Select')}</button></noscript></form>
${hit ? html`<a class="button" href="${fileUrl(p, hit.v, hit.f)}">${c.t(`${hit.v.number} をダウンロード`, `Download ${hit.v.number}`)}</a>
<p class="note">${hit.f.name}<br>${size(hit.f.size)}・${c.of(CHANNELS[hit.v.channel])}・${day(hit.v.date)}</p>
<details><summary>${c.t('ファイルを確かめる（SHA-256）', 'Verify the file (SHA-256)')}</summary><code class="hash">${hit.f.sha256}</code></details>`
      : html`<p class="note">${c.t('この組み合わせのファイルはありません。', 'There is no file for this combination.')}</p>`}`
    : html`<p class="note">${c.t('まだファイルがありません。', 'No files yet.')}</p>`}</section>`;
}

export function projectPage(c, p, games, tab, only = null) {
  const at = `${c.base}/p/${p.slug}`, count = p.versions.length;
  const link = (id, href, label) => html`<a href="${href}"${tab === id ? raw(' aria-current="page"') : ''}>${label}</a>`;
  const shown = only ? [only] : p.versions;
  const versions = html`<div class="versions">${shown.map(v => html`<article id="v${v.number}"><header><h2><a href="${at}/v/${enc(v.number)}">${v.number}</a>${channel(c, v)}${!v.published && html` <span class="draft">${c.t('下書き', 'Draft')}</span>`}</h2><time>${day(v.date)}</time></header>
<div class="scroll"><table class="files"><tbody>${v.files.map(f => html`<tr><td><a href="${fileUrl(p, v, f)}">${f.name}</a></td><td>${loaders(f.loaders)}</td><td>${formatRange(f.games, games)}</td><td class="n">${size(f.size)}</td></tr>${only && html`<tr class="sum"><td colspan="4"><code class="hash">SHA-256 ${f.sha256}</code></td></tr>`}`)}</tbody></table></div>
${c.text(v, 'changelog') && html`<div class="md">${raw(markdown(c.text(v, 'changelog')))}</div>`}</article>`)}
${!shown.length && html`<p class="empty">${c.t('まだありません。', 'None yet.')}</p>`}</div>`;
  const pictures = html`<div class="pictures">${p.images.map(i => html`<figure><a href="/media/${i.sha}"><img src="/media/${i.sha}" alt="${c.text(i, 'caption')}" loading="lazy"></a>${c.text(i, 'caption') && html`<figcaption>${c.text(i, 'caption')}</figcaption>`}</figure>`)}</div>`;
  const body = html`${!p.published && html`<p class="notice">下書きです。自分にだけ見えています。</p>`}
<div class="head">${icon(p, 72)}<div><h1>${p.name}</h1><p>${c.text(p, 'summary')}</p></div>${c.admin && html`<a class="button plain" href="/admin/p/${p.slug}">編集</a>`}</div>
<nav class="tabs">${link('about', at, c.t('説明', 'About'))}${link('versions', `${at}/versions`, html`${c.t('バージョン', 'Versions')} <span>${count}</span>`)}${p.images.length > 0 && link('images', `${at}/images`, html`${c.t('画像', 'Images')} <span>${p.images.length}</span>`)}</nav>
<div class="cols"><div class="main">${tab === 'versions' ? versions : tab === 'images' ? pictures : html`<div class="md">${raw(markdown(c.text(p, 'body')) || `<p>${c.t('説明はまだありません。', 'No description yet.')}</p>`)}</div>`}</div>
<aside>${downloadBox(c, p, games)}
<dl class="facts"><dt>${c.t('対応バージョン', 'Minecraft')}</dt><dd>${p.games.length ? formatRange(p.games, games) : '-'}</dd>
<dt>${c.t('対応サーバー', 'Servers')}</dt><dd>${loaders(p.loaders) || '-'}</dd>
<dt>${c.t('分類', 'Categories')}</dt><dd>${p.categories.map(k => c.of(CATEGORIES[k])).join(c.t('、', ', ')) || '-'}</dd>
${p.license && html`<dt>${c.t('ライセンス', 'License')}</dt><dd>${p.license}</dd>`}
<dt>${c.t('ダウンロード数', 'Downloads')}</dt><dd>${num(p.downloads)}</dd>
${(p.source_url || p.modrinth_url) && html`<dt>${c.t('リンク', 'Links')}</dt><dd class="links">${p.source_url && html`<a href="${p.source_url}">${c.t('ソースコード', 'Source code')}</a><a href="${p.source_url}/issues">${c.t('不具合の報告', 'Report a bug')}</a>`}${p.modrinth_url && html`<a href="${p.modrinth_url}">Modrinth</a>`}</dd>`}</dl></aside></div>`;
  return layout(c, { title: only ? `${p.name} ${only.number}` : p.name, description: c.text(p, 'summary'), body });
}

export const recent = (projects, n) => projects.flatMap(p => p.versions.filter(v => v.published && v.files.length).map(v => ({ p, v })))
  .sort((a, b) => b.v.date.localeCompare(a.v.date)).slice(0, n);

export function updatesPage(c, projects) {
  const body = html`<h1>${c.t('更新', 'Updates')}</h1><ul class="updates">${recent(projects, 50).map(({ p, v }) => html`<li><time>${day(v.date)}</time>${icon(p, 24)}
<a href="${c.base}/p/${p.slug}/v/${enc(v.number)}">${p.name} ${v.number}</a>${channel(c, v)}</li>`)}</ul>`;
  return layout(c, { title: c.t('更新', 'Updates'), body, nav: 'updates' });
}

export function feed(c, projects) {
  const list = recent(projects, 30);
  return html`<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${c.lang}"><title>${config.name}</title><id>${config.url}${c.base}/</id><link href="${config.url}${c.base}/"/><link rel="self" href="${config.url}${c.base}/feed.xml"/>
<updated>${list[0]?.v.date ?? '2026-01-01T00:00:00Z'}</updated><author><name>${config.owner}</name></author>
${list.map(({ p, v }) => { const u = `${config.url}${c.base}/p/${p.slug}/v/${enc(v.number)}`; return html`<entry><title>${p.name} ${v.number}</title><id>${u}</id><link href="${u}"/><updated>${v.date}</updated><content type="html">${markdown(c.text(v, 'changelog'))}</content></entry>`; })}</feed>`;
}
export const messagePage = (c, title, message) => layout(c, { title, body: html`<h1>${title}</h1><p>${message}</p><p><a href="${c.base || '/'}">${c.t('一覧に戻る', 'Back to the list')}</a></p>` });
