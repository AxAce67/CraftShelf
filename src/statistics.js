// External totals have different definitions. Keep them out of local downloads and ranking.
import { allReleases, artifacts } from './releases.js';

// Repository name -> Modrinth project, bStats Bukkit plugin, optional Velocity plugin. Never guess from display names.
const services = {
  BallastEconomy: ['um5i7tLY', 36200, 36207], BoundGrave: ['S8HNjYxZ', 36197],
  BoundPack: ['IuWcmiQv', 36198], CraftMCP: ['eikySuDW', 36205, 36206],
  FeatherMap: ['zhLXXkSH', 36204], FreshWorld: ['p5TQt2eW', 36315],
  JapaneseChat: ['zezvtIkk', 36202], LuckyArcade: ['uJEOwCij', 36371],
  LuckyCasino: ['J5lVinjW', 36199], SceneShot: ['Zf97ipQd', null],
  ServerTransfer: ['42dlgzon', 36201], TickCapacity: ['bqNGLDna', 36203],
};
export const repository = p => /^https:\/\/github\.com\/AxAce67\/([\w.-]+?)(?:\.git)?\/?$/.exec(p.source_url)?.[1];
export const identifiers = p => Object.hasOwn(services, repository(p)) ? services[repository(p)] : [];

const number = n => {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Invalid count');
  return n;
};

export function externalStats(get = fetch, token = process.env.MODRINTH_READ_TOKEN) {
  const data = new Map();
  let running;
  async function ask(url, headers = {}) {
    const r = await get(url, { headers: { 'user-agent': 'AxAce67/CraftShelf (https://shelf.aki.sh)', ...headers },
      signal: AbortSignal.timeout(6000), redirect: 'error' });
    if (!r.ok) { await r.body?.cancel(); throw new Error('HTTP ' + r.status); }
    return r;
  }
  async function update(projects) {
    const jobs = [];
    for (const p of projects) {
      const repo = repository(p), [mod, stats, velocity] = identifiers(p);
      if (!mod) continue;
      if (!data.has(repo)) data.set(repo, {});
      const row = data.get(repo);
      function add(key, read) {
        const old = row[key];
        if (old && Date.now() - old.checked < (old.error ? 60000 : 1800000)) return;
        jobs.push(async () => {
          try {
            const result = await read();
            row[key] = { ...result, checked: Date.now(), at: result.at ?? Date.now() };
          } catch (e) {
            row[key] = { ...old, checked: Date.now(), error: /^HTTP \d+$/.test(e.message) ? e.message : '取得失敗' };
          }
        });
      }
      add('github', async () => {
        const list = await allReleases('AxAce67/' + repo, ask);
        const files = list.filter(r => !r.draft).flatMap(artifacts);
        return { value: files.reduce((sum, f) => sum + number(f.download_count), 0) };
      });
      add('modrinth', async () => {
        const project = await (await ask('https://api.modrinth.com/v2/project/' + mod, token ? { Authorization: token } : {})).json();
        if (project.id !== mod) throw new Error('Unexpected project');
        return { value: number(project.downloads) };
      });
      for (const [key, id] of [['bstats', stats], ['velocity', velocity]]) if (id) add(key, async () => {
        const samples = await (await ask(`https://bstats.org/api/v1/plugins/${id}/charts/servers/data`)).json();
        const [at, value] = samples.at(-1);
        if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime())) throw new Error('Bad date');
        return { at, value: number(value) };
      });
    }
    async function worker() { while (jobs.length) await jobs.shift()(); }
    await Promise.all(Array.from({ length: 4 }, worker));
  }
  return { data, refresh: projects => running ??= update(projects).finally(() => { running = null; }) };
}
