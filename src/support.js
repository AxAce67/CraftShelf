// Which Minecraft versions the newest version of each work runs on, as bars side by side.
import { LOADERS, formatRange, runsOf } from './games.js';
import { html, raw } from './html.js';
import { enc, icon } from './views.js';

/** One row for each group of servers that run on the same Minecraft versions: [[loaders, versions], …]. */
export function groups(files) {
  const out = new Map();
  for (const l of Object.keys(LOADERS)) {
    const games = [...new Set(files.filter(f => f.loaders.includes(l)).flatMap(f => f.games))], key = games.sort().join();
    if (games.length) out.set(key, [[...out.get(key)?.[0] ?? [], l], games]);
  }
  return [...out.values()];
}

/** "1.21" for 1.21.11, but "26.1" for 26.1.2: the heading over versions that belong together. */
const family = v => v.split('.').slice(0, 2).join('.');

export function support(projects, games) {
  const works = projects.filter(p => p.latest), used = new Set(works.flatMap(p => p.latest.files.flatMap(f => f.games)));
  if (!used.size) return html`<section id="support"></section>`;
  const all = games.slice(games.findIndex(v => used.has(v)), games.findLastIndex(v => used.has(v)) + 1), newest = all.at(-1);
  const heads = [];
  for (const v of all) if (heads.at(-1)?.[0] === family(v)) heads.at(-1)[1]++; else heads.push([family(v), 1]);
  const first = i => i === 0 || family(all[i]) !== family(all[i - 1]);

  const cells = (p, on, versions) => {
    const runs = runsOf(versions, all), out = [], to = `/admin/p/${p.slug}/v/${enc(p.latest.number)}`;
    for (let i = 0; i < all.length; i++) {
      const run = runs.find(r => r[0] === i);
      if (!run) { out.push(html`<td${first(i) && raw(' class="first"')}></td>`); continue; }
      const wide = run[1] - i + 1, range = formatRange(all.slice(i, run[1] + 1), all);
      out.push(html`<td colspan="${wide}"${first(i) && raw(' class="first"')}><a href="${to}" title="${p.name} ${p.latest.number}${on && `（${on}）`}: ${range}" aria-label="${p.name}${on && ` ${on}`} ${range}">${wide > 4 && range}</a></td>`);
      i = run[1];
    }
    return out;
  };
  const row = p => {
    const list = groups(p.latest.files);
    return list.map(([loaders, versions], n) => {
      const on = list.length > 1 ? loaders.map(l => LOADERS[l]).join('、') : '';
      return html`<tr data-name="${p.name} ${p.slug}"${n > 0 && raw(' class="again"')}><th scope="row">${n === 0 && html`<a class="named" href="/admin/p/${p.slug}">${icon(p, 20)}${p.name}</a>`}${on && html`<small>${on}</small>`}</th>${cells(p, on, versions)}<td class="n">${versions.includes(newest) ? '対応' : 'まだ'}</td></tr>`;
    });
  };
  return html`<section id="support"><h2>対応する Minecraft</h2><p>最新版のファイルが対応しているバージョンです。棒を押すと、直す画面が開きます。右端は、最新の ${newest} に対応しているかどうかです。</p>
<div class="scroll"><table><colgroup><col class="name">${all.map(() => html`<col>`)}<col class="last"></colgroup>
<thead><tr><th rowspan="2" scope="col">作品</th>${heads.map(([v, n]) => html`<th class="first${n === 1 && ' lone'}" colspan="${n}" scope="colgroup">${v}</th>`)}<th class="n" rowspan="2" scope="col">最新</th></tr>
<tr>${all.map((v, i) => html`<th scope="col"${first(i) && raw(' class="first"')} title="${v}">${v.slice(family(v).length) || raw('&nbsp;')}</th>`)}</tr></thead>
<tbody>${works.map(row)}</tbody></table></div></section>`;
}
