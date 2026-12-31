// The owner's pages. Japanese only: nobody else sees them.
import { config } from './config.js';
import { CATEGORIES, CHANNELS, LOADERS, TYPES, formatRange } from './games.js';
import { html, raw } from './html.js';
import { imagesFor } from './images.js';
import { markdown } from './markdown.js';
import { repository, identifiers } from './statistics.js';
import { support } from './support.js';
import { cover, day, enc, icon, layout, script, size } from './views.js';

const stamp = iso => new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(0, 16).replaceAll('-', '/').replace('T', ' ');
const on = (yes, word) => yes ? raw(` ${word}`) : '';
const page = (c, title, body) => layout(c, { title, body: html`${body}<p id="toast" role="status" hidden></p>${script('admin.js')}` });

export const loginPage = (c, error, withEmail, email = '') => layout(c, {
  title: 'ログイン', body: html`<form class="login" method="post" action="/admin/login"><h1>ログイン</h1>
${error && html`<p class="error" role="alert">${error}</p>`}
${withEmail && html`<label>メールアドレス<input type="email" name="email" value="${email}" autocomplete="username" required maxlength="254"></label>`}
<label>パスワード<input type="password" name="password" autocomplete="current-password" required></label><button class="button">ログイン</button></form>`,
});
export const accountPage = (c, email, { error, saved } = {}) => page(c, 'ログイン情報', html`<p class="crumb"><a href="/admin">管理</a></p>
<form class="login" method="post" action="/admin/account"><h1>ログイン情報</h1>
${error && html`<p class="error" role="alert">${error}</p>`}${saved && html`<p role="status">保存しました。ほかの端末はログアウトしました。</p>`}
<label>メールアドレス<input type="email" name="email" value="${email}" autocomplete="username" required maxlength="254"></label>
<label>新しいパスワード（変えないときは空のまま）<input type="password" name="next" autocomplete="new-password" minlength="10" maxlength="500"></label>
<label>新しいパスワードをもう一度<input type="password" name="again" autocomplete="new-password" maxlength="500"></label>
<label>今のパスワード<input type="password" name="password" autocomplete="current-password" required></label>
<button class="button">保存</button></form>`);

/** One line about GitHub. What a check brought is said once, by admin.js; the tables show it from then on. */
const releaseBar = r => html`<section id="releases" class="releases" data-added="${r.added.join('、')}" data-texts="${r.texts.join('、')}" data-waiting="${r.waiting.join('、')}" data-failed="${r.errors.length || ''}"><div><p><strong>GitHub</strong><span>リリースと説明文: ${r.at ? `${stamp(r.at)} に確認` : 'まだ確認していません'}${config.releaseMinutes > 0 && `（${config.releaseMinutes} 分ごとに自動で確認）`}</span></p>
<form method="post" action="/admin/releases" data-check><button class="button plain">今すぐ確認</button></form></div>
${r.waiting.length > 0 && html`<p class="pending">${r.waiting.join('、')} は公開されたばかりです。ファイルがそろうのを待って、5 分ほどで自動で追加します。</p>`}
${r.held.length > 0 && html`<p class="pending">${r.held.join('、')} は次の版の準備中です。説明文は、その版が載ってから取り込みます。</p>`}
${r.projects.filter(row => row.failures || row.held).map(row => html`<p class="pending">${row.name}　一覧取得 ${row.read ? stamp(row.read) : '未取得'}　最終保存 ${row.saved ? stamp(row.saved) : 'なし'}　連続失敗 ${row.failures} 回　連続保留 ${row.held} 回</p>`)}
${r.errors.length > 0 && html`<div class="error" role="alert"><p>取り込めなかったものがあります。次の確認でまた試します。</p><ul>${r.errors.map(e => html`<li>${e}</li>`)}</ul></div>`}</section>`;

/** What a work still lacks, each with the page that mends it. */
export function gaps(p, isImage) {
  const at = `/admin/p/${p.slug}`, out = [], need = (missing, text, where = '') => { if (missing) out.push([text, at + where]); };
  need(!p.icon, 'アイコンがない', '/images');
  need(!p.images.length, '画像がない', '/images');
  need(p.images.some(i => !i.caption_ja || !i.caption_en), '説明のない画像がある', '/images');
  for (const [k, l] of [['ja', '日本語'], ['en', '英語']]) {
    need(!p[`summary_${k}`], `一行の説明（${l}）がない`, '/text');
    need(!p[`body_${k}`], `説明（${l}）がない`, '/text');
    need([...p[`body_${k}`].matchAll(/\]\(\/media\/(\w+)\)/g)].some(m => !isImage(m[1])), `説明（${l}）に、もうない画像がある`, '/text');
    need(p.latest && !p.latest[`changelog_${k}`], `${p.latest?.number} の変更点（${l}）がない`, p.latest ? `/v/${enc(p.latest.number)}` : '');
  }
  need(!p.categories.length, '分類がない', '/settings');
  need(!p.versions.length, '版がない', '/versions');
  for (const v of p.versions.filter(v => !v.published)) need(true, `${v.number} が下書きのまま`, `/v/${enc(v.number)}`);
  return out;
}

/** Downloads a day as bars. The day and the number show on hover; the sums are in the text beside it. */
function chart(days) {
  const most = Math.max(...days.map(d => d.n)), top = Math.max(4, most), sum = days.reduce((n, d) => n + d.n, 0);
  const short = d => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;
  return html`<figure class="chart" role="img" aria-label="この 30 日のダウンロードは ${sum} 回。いちばん多い日は ${most} 回。"><div class="plot"><span class="peak">${top}</span>${days.map(d => html`<i data-tip="${short(d.day)}　${d.n} 回"><b style="height:${(d.n / top * 100).toFixed(1)}%"></b></i>`)}</div>
<figcaption>${[0, 10, 20, 29].map(i => html`<span>${short(days[i].day)}</span>`)}</figcaption></figure>`;
}
const total = (days, n) => days.slice(-n).reduce((s, d) => s + d.n, 0);
const figures = list => html`<dl class="figures">${list.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>`;

export const homePage = (c, projects, games, recent, releases, days, isImage) => {
  const todo = projects.filter(p => p.published).map(p => [p, gaps(p, isImage)]).filter(([, g]) => g.length);
  return page(c, '管理', html`<div class="bar"><h1>管理</h1><div><a class="button plain" href="/admin/stats">配布統計</a><a class="button plain" href="/admin/account">ログイン情報</a><a class="button plain" href="/admin/tokens">API の鍵</a>
<form method="post" action="/admin/logout"><button class="button plain">ログアウト</button></form><a class="button" href="/admin/new">作品を追加</a></div></div>
${releases && releaseBar(releases)}
<div class="split"><section class="panel"><h2><a href="/admin/stats">CraftShelf のダウンロード ↗</a></h2>${figures([['7 日', total(days, 7)], ['30 日', total(days, 30)], ['合計', projects.reduce((n, p) => n + p.downloads, 0)]])}${chart(days)}</section>
<section class="panel" id="todo"><h2>直すところ</h2>${todo.length ? html`<ul class="todo">${todo.map(([p, g]) => html`<li>${icon(p, 24)}<div><strong>${p.name}</strong>${g.map(([text, to]) => html`<a href="${to}">${text}</a>`)}</div></li>`)}</ul>` : html`<p>公開中の作品に、足りないものはありません。</p>`}</section></div>
<div class="bar list-bar"><h2>作品 <span class="n">${projects.length}</span></h2><input type="search" data-find placeholder="作品を絞り込む" aria-label="作品を絞り込む"></div>
<div class="scroll" id="works"><table class="grid"><thead><tr><th>作品</th><th>状態</th><th>最新版</th><th>説明文</th><th class="n">7 日</th><th class="n">30 日</th><th class="n">合計</th></tr></thead><tbody>
${projects.map(p => html`<tr data-name="${p.name} ${p.slug}"><td><a class="named" href="/admin/p/${p.slug}">${icon(p, 24)}${p.name}</a></td><td>${p.published ? '公開中' : html`<span class="badge draft">下書き</span>`}</td>
<td>${p.latest ? html`${p.latest.number}<small class="when">${day(p.latest.date)}</small>` : html`<small>なし</small>`}</td><td>${fromGithub(p) ? 'GitHub から' : 'ここで書く'}</td><td class="n">${recent(p.id, 7)}</td><td class="n">${recent(p.id, 30)}</td><td class="n">${p.downloads}</td></tr>`)}</tbody></table></div>
${support(projects, games)}`);
};

const editor = (name, label, value, rows, locked) => html`<label class="edit">${label}<textarea name="${name}" rows="${rows}" data-preview${on(locked, 'readonly')}>${value}</textarea></label>`;
const mine = p => p.source_url.toLowerCase().startsWith(`https://github.com/${config.github.toLowerCase()}/`);
const fromGithub = p => !!p.sync && mine(p);

/** A work's pages: the name, then tabs. */
const work = (c, p, tab, body) => page(c, p.name, html`<p class="crumb"><a href="/admin">管理</a></p>
<div class="bar work">${icon(p, 40)}<h1>${p.name}${!p.published && html`<span class="badge draft">下書き</span>`}</h1><div><a class="button plain" href="/p/${p.slug}">ページを見る</a></div></div>
<nav class="tabs">${[['', '概要'], ['text', '説明'], ['images', '画像', p.images.length], ['versions', '版', p.versions.length], ['settings', '設定']].map(([id, label, n]) => html`<a href="/admin/p/${p.slug}${id && `/${id}`}"${on(id === tab, 'aria-current=page')}>${label}${n > 0 && html`<span class="n">${n}</span>`}</a>`)}</nav>${body}`);

export function overviewPage(c, p, days, isImage) {
  const todo = gaps(p, isImage), names = [...new Set(p.versions.flatMap(v => v.files.flatMap(f => f.games)))];
  return work(c, p, '', html`<div class="split"><section class="panel"><h2><a href="/admin/stats">CraftShelf のダウンロード ↗</a></h2>${figures([['7 日', total(days, 7)], ['30 日', total(days, 30)], ['合計', p.downloads]])}${chart(days)}</section>
<section class="panel"><h2>直すところ</h2>${todo.length ? html`<ul class="todo plain">${todo.map(([text, to]) => html`<li><a href="${to}">${text}</a></li>`)}</ul>` : html`<p>足りないものはありません。</p>`}</section></div>
<section class="panel"><h2>今の状態</h2><dl class="state"><dt>公開</dt><dd><span>${p.published ? '公開中' : '下書き。自分にだけ見えています'}</span><form method="post" action="/admin/p/${p.slug}/publish"><input type="hidden" name="on" value="${p.published ? 0 : 1}"><button class="button plain">${p.published ? '下書きに戻す' : '公開する'}</button></form></dd>
<dt>最新版</dt><dd>${p.latest ? html`<a href="/admin/p/${p.slug}/v/${enc(p.latest.number)}">${p.latest.number}</a><small>${day(p.latest.date)}</small>` : 'なし'}</dd>
<dt>対応</dt><dd>${names.length ? `Minecraft ${formatRange(names)}、${p.loaders.map(l => LOADERS[l]).join('、')}` : '-'}</dd>
<dt>説明文</dt><dd>${fromGithub(p) ? 'GitHub から自動で取り込む' : 'この画面で書く'}</dd>
<dt>GitHub</dt><dd>${p.source_url ? html`<a href="${p.source_url}">${p.source_url.replace('https://github.com/', '')}</a>` : 'なし'}</dd></dl></section>`);
}

export function textPage(c, p) {
  const auto = fromGithub(p), lang = (k, l) => html`<div class="write" data-lang="${k}"><h2>${l}</h2><label>一行の説明<input name="summary_${k}" value="${p[`summary_${k}`]}" maxlength="300"${on(auto, 'readonly')}></label>
<div class="pair"><label>説明（Markdown）<textarea name="body_${k}" rows="24" data-live-preview${on(auto, 'readonly')}>${p[`body_${k}`]}</textarea></label><div><span class="label">見え方</span><div class="md preview" tabindex="0">${raw(markdown(p[`body_${k}`]))}</div></div></div></div>`;
  return work(c, p, 'text', html`${mine(p) && html`<form class="source" method="post" action="/admin/p/${p.slug}/sync"><input type="hidden" name="on" value="${auto ? 0 : 1}"><p>${auto
    ? html`GitHub の <code>docs/description</code> と README から自動で取り込んでいます。直すときは GitHub のファイルを直してください。` : html`ここで書いた説明を使っています。GitHub から取り込むと、ここの説明は置き換わります。`}</p><button class="button plain">${auto ? 'ここで書くように変える' : 'GitHub から取り込む'}</button></form>`}
<form class="texts" method="post" data-guard><div class="tools"><div class="seg" hidden><button type="button" data-show="ja">日本語</button><button type="button" data-show="en">英語</button></div>${!auto && p.images.length > 0 && html`<details class="insert" hidden><summary class="button plain">画像を入れる</summary><div>${p.images.map(i => html`<button type="button" data-insert="${i.sha}" data-ja="${i.caption_ja}" data-en="${i.caption_en}"><img src="/media/${i.small}" alt="${i.caption_ja}" loading="lazy"></button>`)}</div></details>`}</div>
${lang('ja', '日本語')}${lang('en', '英語')}${!auto && saveBar}</form>`);
}
const saveBar = html`<div class="save"><span></span><button class="button">保存</button></div>`;

function covers(p) {
  const ja = imagesFor(p.images, 'ja')[0], en = imagesFor(p.images, 'en')[0];
  return ja === en ? (ja ? [[ja, '日本語・英語']] : []) : [[ja, '日本語'], [en, '英語']].filter(([image]) => image);
}

export const imagesPage = (c, p) => work(c, p, 'images', html`<section class="panel"><h2>アイコン</h2><div class="media">${icon(p, 72)}<button type="button" class="button plain" data-pick="icon" data-slug="${p.slug}">アイコンを変える</button></div></section>
<section class="panel"><h2>画像</h2><div class="drop" data-drop="image" data-slug="${p.slug}"><strong>画像をここに置く</strong><span>各言語で最初の画像を一覧にも表示します。GitHub の画像は -ja と -en を拡張子の前に付けると自動で切り替わります。</span><button type="button" class="button plain">ファイルを選ぶ</button><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden></div>
${covers(p).map(([image, language]) => html`<form class="focus" method="post" action="/admin/p/${p.slug}/image" data-guard><input type="hidden" name="id" value="${image.id}"><span class="cover">${cover(image)}</span>
<div><h3>一覧に出す部分（${language}）</h3>${[['zoom', '拡大', 100, 400], ['x', '横の位置', 0, 100], ['y', '縦の位置', 0, 100]].map(([name, label, min, max], n) => html`<label>${label}<input type="range" name="${name}" min="${min}" max="${max}" value="${(image.focus || '50 50 100').split(' ')[[2, 0, 1][n]]}"></label>`)}</div>${saveBar}</form>`)}
${p.images.map((i, n) => html`<form class="picture" method="post" action="/admin/p/${p.slug}/image"><a href="/media/${i.sha}" target="_blank"><img src="/media/${i.small}" alt="" loading="lazy"></a><input type="hidden" name="id" value="${i.id}">
<div><label>ギャラリーの表示<select name="locale">${[['auto','自動'],['both','両方'],['ja','日本語のみ'],['en','英語のみ'],['hidden','一覧に出さない']].map(([value,label]) => html`<option value="${value}"${on(value === i.locale,'selected')}>${label}</option>`)}</select></label><label>説明（日本語）<input name="caption_ja"' value="${i.caption_ja}" maxlength="200"></label><label>説明（英語）<input name="caption_en" value="${i.caption_en}" maxlength="200"></label></div>
<div class="acts"><button class="button plain">保存</button><button class="button plain" name="move" value="-1" aria-label="前へ" title="前へ"${on(n === 0, 'disabled')}>↑</button><button class="button plain" name="move" value="1" aria-label="後ろへ" title="後ろへ"${on(n === p.images.length - 1, 'disabled')}>↓</button><button class="button plain" name="move" value="0"${on(n === 0, 'disabled')}>先頭へ</button><button class="button plain danger" name="delete" value="1" data-confirm="この画像を消しますか？">消す</button></div></form>`)}</section>`);

export const versionsPage = (c, p) => work(c, p, 'versions', html`<div class="drop" data-drop="version" data-slug="${p.slug}"><strong>新しい版の jar をここに置く</strong><span>番号と対応サーバーを jar から読み取り、下書きを作ります。</span><button type="button" class="button plain">ファイルを選ぶ</button><input type="file" accept=".jar,.zip,.mrpack" multiple hidden></div>
${p.versions.length > 0 && html`<div class="scroll"><table class="grid"><thead><tr><th>番号</th><th>状態</th><th>種類</th><th>対応</th><th>日付</th><th class="n">ファイル</th><th class="n">ダウンロード</th></tr></thead><tbody>${p.versions.map(x => html`<tr><td><a class="named" href="/admin/p/${p.slug}/v/${enc(x.number)}">${x.number}</a></td>
<td>${x.published ? '公開中' : html`<span class="badge draft">下書き</span>`}</td><td>${CHANNELS[x.channel][0]}</td><td>${formatRange(x.files.flatMap(f => f.games)) || '-'}</td><td>${day(x.date)}</td><td class="n">${x.files.length}</td><td class="n">${x.files.reduce((n, f) => n + f.downloads, 0)}</td></tr>`)}</tbody></table></div>`}`);

const settingsForm = v => html`<div class="two"><label>名前<input name="name" value="${v.name}" required maxlength="80"></label>
<label>アドレスの名前（/p/ のあと）<input name="slug" value="${v.slug}" required pattern="[a-z0-9][a-z0-9\\-]+" maxlength="49"></label>
<label>種類<select name="type">${Object.entries(TYPES).map(([k, l]) => html`<option value="${k}"${on(k === v.type, 'selected')}>${l[0]}</option>`)}</select></label>
<label>ライセンス<input name="license" value="${v.license}"></label>
<label>ソースコードの URL<input type="url" name="source_url" value="${v.source_url}"></label></div>
<fieldset><legend>分類</legend>${Object.entries(CATEGORIES).map(([k, l]) => html`<label class="check"><input type="checkbox" name="categories" value="${k}"${on(v.categories.includes(k), 'checked')}>${l[0]}</label>`)}</fieldset>
<fieldset class="linkset"><legend>関連リンク（作品のページの横に出ます。使わない行は空のまま）</legend>${[...v.links ?? [], ...Array(6)].slice(0, Math.max(3, (v.links?.length ?? 0) + 1)).slice(0, 6).map(l => html`<div><input name="link_ja" value="${l?.ja}" maxlength="40" placeholder="公式サイト" aria-label="名前（日本語）"><input name="link_en" value="${l?.en}" maxlength="40" placeholder="Website" aria-label="名前（英語）"><input type="url" name="link_url" value="${l?.url}" placeholder="https://" aria-label="URL"></div>`)}</fieldset>`;

export const settingsPage = (c, p) => work(c, p, 'settings', html`<form class="panel form" method="post" data-guard>${settingsForm(p)}${saveBar}</form>
<form class="panel" method="post" action="/admin/p/${p.slug}/delete"><h2>作品を消す</h2><p>ファイルとダウンロード数もすべて消え、元に戻せません。隠すだけなら、概要の「下書きに戻す」を使ってください。</p><button class="button plain danger" data-confirm="${p.name} を完全に消しますか？ 元に戻せません。">作品を消す</button></form>`);

export const newPage = c => page(c, '作品を追加', html`<p class="crumb"><a href="/admin">管理</a></p><h1>作品を追加</h1><p class="lead-in">下書きとして追加します。ソースコードに ${config.github} の GitHub リポジトリを入れると、版と説明文と画像を自動で取り込みます。</p>
<form class="panel form" method="post">${settingsForm({ slug: '', name: '', type: 'plugin', categories: [], license: 'MIT', source_url: '' })}<div class="actions"><button class="button">追加</button></div></form>`);

export function versionForm(c, p, v, games) {
  const range = f => formatRange(f.games, games);
  return page(c, `${p.name} ${v.number}`, html`<p class="crumb"><a href="/admin">管理</a> / <a href="/admin/p/${p.slug}/versions">${p.name}</a></p>
<div class="bar"><h1>${p.name} ${v.number} ${!v.published && html`<span class="badge draft">下書き</span>`}</h1></div>
<section class="panel"><h2>ファイル</h2>${v.files.map(f => html`<form class="file" method="post" action="/admin/p/${p.slug}/v/${enc(v.number)}/file"><input type="hidden" name="id" value="${f.id}">
<div><strong>${f.name}</strong> <small>${size(f.size)}・${f.downloads} 回</small></div>
${(!f.loaders.length || !f.games.length) && html`<p>公開する前に、対応サーバーと Minecraft のバージョンを指定して保存してください。</p>`}
<fieldset><legend>対応サーバー</legend>${Object.entries(LOADERS).map(([k, l]) => html`<label class="check"><input type="checkbox" name="loaders" value="${k}"${on(f.loaders.includes(k), 'checked')}>${l}</label>`)}</fieldset>
<label>対応する Minecraft（例: 1.21.8-26.3, 1.20.6）<input name="games" value="${range(f)}" required></label>
<div class="actions"><button class="button plain">保存</button><button class="button plain danger" name="delete" value="1" formnovalidate data-confirm="${f.name} を消しますか？">消す</button></div></form>`)}
<div class="drop" data-drop="file" data-slug="${p.slug}" data-number="${v.number}"><strong>この版にファイルを追加</strong><button type="button" class="button plain">ファイルを選ぶ</button><input type="file" accept=".jar,.zip,.mrpack" multiple hidden></div></section>
<form class="panel form" method="post" data-guard><h2>この版の情報</h2>
<label class="short">種類<select name="channel">${Object.entries(CHANNELS).map(([k, l]) => html`<option value="${k}"${on(k === v.channel, 'selected')}>${l[0]}</option>`)}</select></label>
<div class="two">${editor('changelog_ja', '変わったこと（日本語）', v.changelog_ja, 10)}${editor('changelog_en', '変わったこと（英語）', v.changelog_en, 10)}</div>
<label class="check"><input type="checkbox" name="published" value="1"${on(v.published, 'checked')}>公開する</label>
${saveBar}</form>
<form class="panel" method="post" action="/admin/p/${p.slug}/v/${enc(v.number)}/delete"><h2>この版を消す</h2><button class="button plain danger" data-confirm="${v.number} を完全に消しますか？ 元に戻せません。">この版を消す</button></form>`);
}

export const tokensPage = (c, tokens, fresh) => page(c, 'API の鍵', html`<p class="crumb"><a href="/admin">管理</a></p><h1>API の鍵</h1>
<p>GitHub のリリースから自動で公開するときに使います。使い方は <code>docs/releases.ja.md</code> にあります。</p>
${fresh && html`<div class="notice">新しい鍵です。この画面を閉じると、もう見られません。<br><code class="hash">${fresh}</code></div>`}
<form class="panel inline" method="post" action="/admin/tokens"><label>名前<input name="name" required maxlength="60" placeholder="例: BoundPack のリリース"></label><button class="button">鍵を作る</button></form>
${tokens.length > 0 && html`<div class="scroll"><table class="grid"><thead><tr><th>名前</th><th>作った日</th><th>最後に使った日</th><th></th></tr></thead><tbody>${tokens.map(t => html`<tr><td>${t.name}</td><td>${day(t.created)}</td><td>${t.used ? day(t.used) : '-'}</td>
<td class="n"><form method="post" action="/admin/tokens"><input type="hidden" name="delete" value="${t.id}"><button class="button plain danger" data-confirm="この鍵を使えなくしますか？">消す</button></form></td></tr>`)}</tbody></table></div>`}`);

export function statsPage(c, projects, { sources, batches }, external) {
  const labels = ['サイト内','ブラウザ直リンク等','旧集計','CraftMCP','他のツール','検証','検証疑い'];
  const counts = projects.map(p => {
    const local = Object.fromEntries(sources.filter(s => s.project_id === p.id).map(s => [s.source, s.n]));
    const value = key => local[key] ?? 0;
    const pending = batches.reduce((n, b) => n + b.entries.filter(e => e.project_id === p.id).length, 0);
    return { p, value, pending, old: p.downloads - value('site') - value('browser') };
  });
  const sum = get => counts.reduce((n, row) => n + get(row), 0);
  const metric = (m, id, label) => html`<td class="n" data-label="${label}">${!id ? '対象外' : !m ? '未取得' :
    html`${m.value ?? '—'}${m.at && html`<small>${stamp(new Date(m.at).toISOString())}</small>`}${m.error && html`<small class="warn">${m.error === 'HTTP 404' ? '非公開・未取得' : m.error}${m.at ? '（前回値）' : ''}</small>`}`}</td>`;
  return page(c, '配布統計', html`<p class="crumb"><a href="/admin">管理</a> / 配布統計</p>
<div class="bar"><h1>配布統計</h1><a class="button plain" href="/admin/downloads">ダウンロード履歴</a><form method="post" action="/admin/stats"><button class="button">外部の統計を取得</button></form></div>
<section class="panel stats"><h2>配布先ごとの累計</h2>
<p class="hint">各サービスの数え方が異なるため、合算していません。Bukkit と Velocity は bStats の稼働サーバー数です。日時は日本時間です。</p>
<div class="scroll"><table class="grid"><thead><tr><th>作品</th><th class="n">CraftShelf</th><th class="n">GitHub</th><th class="n">Modrinth</th><th class="n">Bukkit</th><th class="n">Velocity</th></tr></thead><tbody>
${counts.map(({ p }) => {
    const [mod, stats, velocity] = identifiers(p), row = external.get(repository(p));
    return html`<tr><td><a class="named" href="#project-${p.id}">${icon(p, 24)}${p.name}</a></td><td class="n" data-label="CraftShelf">${p.downloads}</td>
    ${metric(row?.github, mod, 'GitHub')}${metric(row?.modrinth, mod, 'Modrinth')}${metric(row?.bstats, stats, 'Bukkit')}${metric(row?.velocity, velocity, 'Velocity')}</tr>`;
  })}</tbody></table></div><p class="hint">取得に成功した値は 30 分間再利用します。非公開の Modrinth 作品は閲覧用の鍵が必要です。</p></section>
<section class="panel stats"><h2>CraftShelf の取得経路</h2>
${figures([['公開カウント', sum(r => r.p.downloads)], ['ツール・検証', sum(r => r.value('tool') + r.value('verify') + r.value('craftmcp'))], ['検証疑い', sum(r => r.pending)]])}
<p class="hint">公開カウントはサイト内・その他のブラウザ・旧集計の合計です。経路はリクエストから推定します。旧集計には経路の記録がありません。</p>
<div class="scroll"><table class="grid"><thead><tr><th>作品</th>${labels.map(h => html`<th class="n">${h}</th>`)}</tr></thead>
<tbody>${counts.map(({ p, value, old, pending }) => html`<tr><td>${p.name}</td>${[value('site'),value('browser'),old,value('craftmcp'),value('tool'),value('verify'),pending].map((n, i) => html`<td class="n" data-label="${labels[i]}">${n}</td>`)}</tr>`)}</tbody></table></div>
${batches.map(b => html`<details><summary>${b.day} の検証疑い　${b.entries.length} 件</summary><ul>${b.entries.map(e => html`<li>${e.slug} · ${e.number} · ${e.name}</li>`)}</ul></details>`)}</section>
<section class="panel"><h2>版とファイル別の公開カウント</h2>
${counts.map(({ p }) => html`<details class="breakdown" id="project-${p.id}"><summary>${p.name}　${p.downloads} 件</summary>
${p.versions.map(v => html`<details><summary>v${v.number}　${v.files.reduce((n,f) => n + f.downloads, 0)} 件</summary>
${v.files.map(f => html`<div><span>${f.name}</span><strong>${f.downloads}</strong></div>`)}</details>`)}</details>`)}</section>`);
}

const sourceNames = { browser: '直リンク等', site: 'サイト内', admin: '管理者', robot: '自動取得等',
  prefetch: '先読み', craftmcp: 'CraftMCP', tool: 'ツール', verify: '検証' };
const outcomes = { counted: '公開 +1', separate: '別集計', repeat: '同日重複', cached: 'キャッシュ', aborted: '中断',
  excluded: '対象外', capacity: '重複判定上限', error: '集計失敗', stale: 'ファイル変更' };

export function downloadHistory(c, { slug, only, flagged, rows, next }, projects) {
  const base = '/admin/downloads';
  const url = (flag, before) => base + '?' + new URLSearchParams({ project: slug, flag: flag ? '1' : '0', ...(before && { before }) });
  const time = ms => new Date(ms + 9 * 3600e3).toISOString().slice(0, 19).replace('T', ' ');
  return page(c, 'ダウンロード履歴', html`<p class="crumb"><a href="/admin/stats">配布統計</a> / ダウンロード履歴</p>
<div class="bar"><h1>ダウンロード履歴</h1>
<form class="bar" method="get" action="${base}"><label>作品 <select name="project"><option value="">すべて</option>
${projects.map(p => html`<option value="${p.slug}"${on(p.slug === slug, 'selected')}>${p.name}</option>`)}</select></label>
<input type="hidden" name="flag" value="${only ? 1 : 0}"><button class="button plain">表示</button></form></div>
<section class="panel stats"><div class="bar"><h2>${only ? '要確認' : '取得履歴'} · 過去30日間</h2>
<a href="${url(!only)}">${only ? 'すべて表示' : '要確認のみ表示（' + flagged + '件）'}</a></div>
<p class="hint">日本時間・新しい順。取得時の判定です。同じ IP から10分で10種類以上、または同じ作品で1時間に3版以上かつ12種類以上のファイルが公開数に加算されると「要確認」と表示します。公開数は自動では減りません。</p>
<p class="hint">国とネットワーク番号（AS）は配信元から届いた場合のみ表示します。接続情報は本人や利用者数を示すものではありません。</p>
${rows.length ? html`<div class="scroll"><table class="grid history"><thead><tr><th>日時・作品</th><th>ファイル</th><th>接続元</th><th>環境・参照元</th><th>経路・判定</th></tr></thead><tbody>
${rows.map(r => html`<tr><td data-label="日時・作品">${time(r.at)}<small>${r.slug} · ${r.version}</small></td>
<td data-label="ファイル">${r.name}</td><td data-label="接続元">${r.ip || '不明'}<small>${r.country || '—'} ${r.asn && 'AS' + r.asn}</small></td>
<td data-label="環境・参照元">${r.client || '不明'}<small>${r.host || '参照元なし'}</small></td>
<td data-label="経路・判定">${sourceNames[r.source]}<small>${outcomes[r.result]}</small>
${r.flag && html`<strong class="warn">要確認 · ${r.flag === 'ip' ? '同一IP' : '複数版'}</strong>`}</td></tr>`)}</tbody></table></div>` : '該当する取得はありません。'}
${next && html`<p><a href="${url(only, next)}">さらに古い履歴 →</a></p>`}</section>`);
}
