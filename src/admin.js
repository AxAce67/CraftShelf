// The owner's pages. Japanese only: nobody else sees them.
import { config } from './config.js';
import { CATEGORIES, CHANNELS, LOADERS, TYPES, formatRange } from './games.js';
import { html, raw } from './html.js';
import { day, enc, icon, layout, script, size } from './views.js';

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

/** One line about the releases on GitHub. What a check added is said once, by admin.js; the table shows it from then on. */
const releaseBar = r => html`<section id="releases" class="releases" data-added="${r.added.join('、')}" data-waiting="${r.waiting.join('、')}" data-failed="${r.errors.length || ''}"><div><p><strong>GitHub のリリース</strong><span>${r.at ? `${stamp(r.at)} に確認` : 'まだ確認していません'}${config.releaseMinutes > 0 && `（${config.releaseMinutes} 分ごとに自動で確認）`}</span></p>
<form method="post" action="/admin/releases" data-check><button class="button plain">今すぐ確認</button></form></div>
${r.waiting.length > 0 && html`<p class="pending">${r.waiting.join('、')} は公開されたばかりです。ファイルがそろうのを待って、5 分ほどで自動で追加します。</p>`}
${r.errors.length > 0 && html`<div class="error" role="alert"><p>追加できなかったものがあります。次の確認でまた試します。</p><ul>${r.errors.map(e => html`<li>${e}</li>`)}</ul></div>`}</section>`;

export const homePage = (c, projects, recent, releases) => page(c, '管理', html`<div class="bar"><h1>管理</h1><div><a class="button plain" href="/admin/account">ログイン情報</a><a class="button plain" href="/admin/tokens">API の鍵</a><a class="button" href="/admin/new">作品を追加</a>
<form method="post" action="/admin/logout"><button class="button plain">ログアウト</button></form></div></div>
${releases && releaseBar(releases)}
<div class="scroll" id="works"><table class="grid"><thead><tr><th>作品</th><th>状態</th><th>最新版</th><th class="n">ダウンロード 7 日</th><th class="n">30 日</th><th class="n">合計</th></tr></thead><tbody>
${projects.map(p => html`<tr><td><a class="named" href="/admin/p/${p.slug}">${icon(p, 24)}${p.name}</a></td><td>${p.published ? '公開中' : html`<span class="badge draft">下書き</span>`}</td>
<td>${p.latest ? html`${p.latest.number}<small class="when">${day(p.latest.date)}</small>` : html`<small>なし</small>`}</td><td class="n">${recent(p.id, 7)}</td><td class="n">${recent(p.id, 30)}</td><td class="n">${p.downloads}</td></tr>`)}</tbody></table></div>`);

const editor = (name, label, value, rows) => html`<label class="edit">${label}<textarea name="${name}" rows="${rows}" data-preview>${value}</textarea></label>`;

export function projectForm(c, p) {
  const v = p ?? { slug: '', name: '', type: 'plugin', categories: [], license: 'MIT', source_url: '', modrinth_url: '', published: 0 };
  return page(c, p ? p.name : '作品を追加', html`<p class="crumb"><a href="/admin">管理</a></p>
<div class="bar"><h1>${p ? p.name : '作品を追加'}</h1>${p && html`<div><a class="button plain" href="/p/${p.slug}">ページを見る</a></div>`}</div>
${p && html`<section class="panel"><h2>バージョン</h2>
<div class="drop" data-drop="version" data-slug="${p.slug}"><strong>新しい版の jar をここに置く</strong><span>番号と対応サーバーを jar から読み取り、下書きを作ります。</span><button type="button" class="button plain">ファイルを選ぶ</button><input type="file" accept=".jar,.zip,.mrpack" multiple hidden></div>
${p.versions.length > 0 && html`<div class="scroll"><table class="grid"><thead><tr><th>番号</th><th>状態</th><th>種類</th><th>対応</th><th>日付</th><th class="n">ファイル</th></tr></thead><tbody>${p.versions.map(x => html`<tr><td><a href="/admin/p/${p.slug}/v/${enc(x.number)}">${x.number}</a></td>
<td>${x.published ? '公開中' : html`<span class="badge draft">下書き</span>`}</td><td>${CHANNELS[x.channel][0]}</td><td>${formatRange(x.files.flatMap(f => f.games)) || '-'}</td><td>${day(x.date)}</td><td class="n">${x.files.length}</td></tr>`)}</tbody></table></div>`}</section>
<section class="panel"><h2>アイコンと画像</h2><div class="media"><div>${icon(p, 72)}<button type="button" class="button plain" data-pick="icon" data-slug="${p.slug}">アイコンを変える</button></div>
<button type="button" class="button plain" data-pick="image" data-slug="${p.slug}">画像を追加</button></div>
${p.images.map(i => html`<form class="picture" method="post" action="/admin/p/${p.slug}/image"><img src="/media/${i.sha}" alt=""><input type="hidden" name="id" value="${i.id}">
<label>説明（日本語）<input name="caption_ja" value="${i.caption_ja}"></label><label>説明（英語）<input name="caption_en" value="${i.caption_en}"></label>
<button class="button plain">保存</button><button class="button plain danger" name="delete" value="1" data-confirm="この画像を消しますか？">消す</button></form>`)}</section>`}
<form class="panel form" method="post"><h2>作品の情報</h2>
<div class="two"><label>名前<input name="name" value="${v.name}" required maxlength="80"></label>
<label>アドレスの名前（/p/ のあと）<input name="slug" value="${v.slug}" required pattern="[a-z0-9][a-z0-9\\-]+" maxlength="49"></label>
<label>種類<select name="type">${Object.entries(TYPES).map(([k, l]) => html`<option value="${k}"${on(k === v.type, 'selected')}>${l[0]}</option>`)}</select></label>
<label>ライセンス<input name="license" value="${v.license}"></label>
<label>ソースコードの URL<input type="url" name="source_url" value="${v.source_url}"></label>
<label>Modrinth の URL<input type="url" name="modrinth_url" value="${v.modrinth_url}"></label></div>
<fieldset><legend>分類</legend>${Object.entries(CATEGORIES).map(([k, l]) => html`<label class="check"><input type="checkbox" name="categories" value="${k}"${on(v.categories.includes(k), 'checked')}>${l[0]}</label>`)}</fieldset>
<div class="two"><label>一行の説明（日本語）<input name="summary_ja" value="${v.summary_ja}" maxlength="300"></label><label>一行の説明（英語）<input name="summary_en" value="${v.summary_en}" maxlength="300"></label>
${editor('body_ja', '説明（日本語、Markdown）', v.body_ja, 18)}${editor('body_en', '説明（英語、Markdown）', v.body_en, 18)}</div>
<label class="check"><input type="checkbox" name="published" value="1"${on(v.published, 'checked')}>公開する</label>
<div class="actions"><button class="button">保存</button></div></form>
${p && html`<form class="panel" method="post" action="/admin/p/${p.slug}/delete"><h2>作品を消す</h2><p>ファイルとダウンロード数もすべて消え、元に戻せません。隠すだけなら「公開する」を外してください。</p><button class="button plain danger" data-confirm="${p.name} を完全に消しますか？ 元に戻せません。">作品を消す</button></form>`}`);
}

export function versionForm(c, p, v, games) {
  const range = f => formatRange(f.games, games);
  return page(c, `${p.name} ${v.number}`, html`<p class="crumb"><a href="/admin">管理</a> / <a href="/admin/p/${p.slug}">${p.name}</a></p>
<div class="bar"><h1>${p.name} ${v.number} ${!v.published && html`<span class="badge draft">下書き</span>`}</h1></div>
<section class="panel"><h2>ファイル</h2>${v.files.map(f => html`<form class="file" method="post" action="/admin/p/${p.slug}/v/${enc(v.number)}/file"><input type="hidden" name="id" value="${f.id}">
<div><strong>${f.name}</strong> <small>${size(f.size)}・${f.downloads} 回</small></div>
<fieldset><legend>対応サーバー</legend>${Object.entries(LOADERS).map(([k, l]) => html`<label class="check"><input type="checkbox" name="loaders" value="${k}"${on(f.loaders.includes(k), 'checked')}>${l}</label>`)}</fieldset>
<label>対応する Minecraft（例: 1.21.8-26.3, 1.20.6）<input name="games" value="${range(f)}" required></label>
<div class="actions"><button class="button plain">保存</button><button class="button plain danger" name="delete" value="1" formnovalidate data-confirm="${f.name} を消しますか？">消す</button></div></form>`)}
<div class="drop" data-drop="file" data-slug="${p.slug}" data-number="${v.number}"><strong>この版にファイルを追加</strong><button type="button" class="button plain">ファイルを選ぶ</button><input type="file" accept=".jar,.zip,.mrpack" multiple hidden></div></section>
<form class="panel form" method="post"><h2>この版の情報</h2>
<label class="short">種類<select name="channel">${Object.entries(CHANNELS).map(([k, l]) => html`<option value="${k}"${on(k === v.channel, 'selected')}>${l[0]}</option>`)}</select></label>
<div class="two">${editor('changelog_ja', '変わったこと（日本語）', v.changelog_ja, 10)}${editor('changelog_en', '変わったこと（英語）', v.changelog_en, 10)}</div>
<label class="check"><input type="checkbox" name="published" value="1"${on(v.published, 'checked')}>公開する</label>
<div class="actions"><button class="button">保存</button></div></form>
<form class="panel" method="post" action="/admin/p/${p.slug}/v/${enc(v.number)}/delete"><h2>この版を消す</h2><button class="button plain danger" data-confirm="${v.number} を完全に消しますか？ 元に戻せません。">この版を消す</button></form>`);
}

export const tokensPage = (c, tokens, fresh) => page(c, 'API の鍵', html`<p class="crumb"><a href="/admin">管理</a></p><h1>API の鍵</h1>
<p>GitHub のリリースから自動で公開するときに使います。使い方は <code>docs/releases.ja.md</code> にあります。</p>
${fresh && html`<div class="notice">新しい鍵です。この画面を閉じると、もう見られません。<br><code class="hash">${fresh}</code></div>`}
<form class="panel inline" method="post" action="/admin/tokens"><label>名前<input name="name" required maxlength="60" placeholder="例: BoundPack のリリース"></label><button class="button">鍵を作る</button></form>
${tokens.length > 0 && html`<div class="scroll"><table class="grid"><thead><tr><th>名前</th><th>作った日</th><th>最後に使った日</th><th></th></tr></thead><tbody>${tokens.map(t => html`<tr><td>${t.name}</td><td>${day(t.created)}</td><td>${t.used ? day(t.used) : '-'}</td>
<td class="n"><form method="post" action="/admin/tokens"><input type="hidden" name="delete" value="${t.id}"><button class="button plain danger" data-confirm="この鍵を使えなくしますか？">消す</button></form></td></tr>`)}</tbody></table></div>`}`);
