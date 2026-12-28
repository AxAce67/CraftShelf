// The status page. The checks run on another server (Kener), so they go on while this site is down.
import { config } from './config.js';
import { html, raw } from './html.js';
import { layout } from './views.js';

const PARTS = [
  ['shelf-site', ['サイト', 'Site'], ['ページの表示', 'Showing the pages']],
  ['shelf-files', ['ダウンロード', 'Downloads'], ['データベースと配布ファイル', 'Database and files']],
  ['shelf-releases', ['新しい版の取り込み', 'New versions'], ['GitHub で公開した版を自動で載せる仕組み', 'Adding versions released on GitHub']],
];
const STATES = { up: ['正常', 'Working'], maintenance: ['メンテナンス', 'Maintenance'], unknown: ['記録なし', 'No data'], degraded: ['不安定', 'Unstable'], down: ['停止', 'Down'] }; // from best to worst
const OVERALL = {
  up: ['すべて正常に動いています', 'Everything is working'], maintenance: ['メンテナンス中です', 'Under maintenance'], unknown: ['今の状態を確認できません', 'The current state is not known'],
  degraded: ['一部が不安定です', 'Some parts are unstable'], down: ['一部が止まっています', 'Some parts are down'],
};
const COUNTS = { up: 'countOfUp', maintenance: 'countOfMaintenance', degraded: 'countOfDegraded', down: 'countOfDown' };
const DAYS = 30, DAY = 86400e3, JST = 9 * 3600e3, order = Object.keys(STATES);

/** The state now and day by day of every part, from what Kener answers. */
export function report(bars) {
  const parts = PARTS.map(([id, name, about]) => {
    const b = bars[id], now = String(b?.currentStatus).toLowerCase(), uptime = Number.parseFloat(b?.uptime);
    return {
      id, name, about, state: order.includes(now) ? now : 'unknown', uptime: Number.isFinite(uptime) ? uptime : null,
      days: (b?.uptimeData ?? []).map(d => ({ at: d.ts * 1000, ...Object.fromEntries(Object.entries(COUNTS).map(([k, from]) => [k, Number(d[from]) || 0])) })),
    };
  });
  return { parts, overall: order[Math.max(...parts.map(p => order.indexOf(p.state)))] };
}
/** Reads the checks, at most once a minute. The last answer is kept while they cannot be read, for ten minutes. */
export function statusSource(ask = fetch) {
  let kept = null, asked = 0, running = null;
  async function load() {
    asked = Date.now();
    const end = (Math.floor((asked + JST) / DAY + 1) * DAY - JST) / 1000; // the next midnight in Japan: a bar is a day there
    try {
      const res = await ask(`${config.status}/dashboard-apis/monitor-bars?days=${DAYS}&endOfDayTodayAtTz=${end}&tags=${PARTS.map(p => p[0])}`, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      kept = { ...report((await res.json()).data ?? {}), at: asked };
    } catch (e) { console.error(new Date().toISOString(), 'status checks:', e.message); }
  }
  return async () => {
    if (Date.now() - asked > 60e3) running ??= load().finally(() => { running = null; });
    await running;
    return kept && Date.now() - kept.at < 600e3 ? kept : { ...report({}), at: null };
  };
}

export function statusPage(c, { parts, overall, at }) {
  const time = (ms, how) => new Intl.DateTimeFormat(c.t('ja-JP', 'en-GB'), { timeZone: 'Asia/Tokyo', ...how }).format(ms);
  const share = d => { const all = order.reduce((n, k) => n + (d[k] ?? 0), 0); return all ? Math.floor((d.up + d.maintenance) / all * 1e4) / 100 : null; };
  const bar = d => {
    const kinds = ['down', 'degraded', 'maintenance', 'up'].filter(k => d[k]), pct = share(d);
    const tip = `${time(d.at, { month: 'short', day: 'numeric' })}: ${pct === null ? c.of(STATES.unknown) : `${c.t('正常', 'working')} ${pct}%`}`;
    return html`<i data-tip="${tip}">${kinds.map(k => html`<b class="${k}" style="flex-grow:${d[k]}"></b>`)}</i>`;
  };
  const mark = state => html`<span class="cond ${state}">${c.of(STATES[state])}</span>`;
  const home = html`<a href="${config.status}">${new URL(config.status).host}</a>`;
  return layout(c, {
    title: c.t('稼働状況', 'Status'), description: c.t(`${config.name} の今の状態と、過去 ${DAYS} 日間の記録`, `How ${config.name} is working now, and the last ${DAYS} days`),
    body: html`<div class="narrow status"><div class="bar"><h1>${c.t('稼働状況', 'Status')}</h1></div>
<p class="overall"><strong class="cond ${overall}">${c.of(OVERALL[overall])}</strong>${at && html`<small>${c.t(`${time(at, { hour: '2-digit', minute: '2-digit' })} に確認（日本時間）`, `Checked at ${time(at, { hour: '2-digit', minute: '2-digit' })} (Japan)`)}</small>`}</p>
<ul>${parts.map(p => html`<li><div><h2>${c.of(p.name)}</h2><small>${c.of(p.about)}</small></div><div class="now">${p.uptime !== null && html`<span>${p.uptime}%</span>`}${mark(p.state)}</div>
${p.days.length > 0 && html`<div class="days" role="img" aria-label="${c.t(`過去 ${p.days.length} 日間のうち、正常だった割合は ${p.uptime ?? 0}%`, `Working ${p.uptime ?? 0}% of the last ${p.days.length} days`)}">${p.days.map(bar)}</div><p class="ends"><span>${c.t(`${p.days.length - 1} 日前`, `${p.days.length - 1} days ago`)}</span><span>${c.t('今日', 'Today')}</span></p>`}</li>`)}</ul>
<p class="legend">${['up', 'maintenance', 'degraded', 'down', 'unknown'].map(k => mark(k))}</p>
<p class="foot">${c.t(raw(`別のサーバーから 1 分ごとに確認しています。このサイトが開けないときは、${home} で見られます。`), raw(`Checked every minute from another server. When this site does not open, see ${home}.`))}</p></div>`,
  });
}
