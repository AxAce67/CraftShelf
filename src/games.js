// Minecraft versions, server types and how both are shown.
const KNOWN = ('1.18.2 1.19 1.19.1 1.19.2 1.19.3 1.19.4 1.20 1.20.1 1.20.2 1.20.3 1.20.4 1.20.5 1.20.6 ' +
  '1.21 1.21.1 1.21.2 1.21.3 1.21.4 1.21.5 1.21.6 1.21.7 1.21.8 1.21.9 1.21.10 1.21.11 26.1 26.1.1 26.1.2 26.2 26.3 26.4 26.4.1').split(' ');

export const LOADERS = {
  paper: 'Paper', purpur: 'Purpur', folia: 'Folia', spigot: 'Spigot', velocity: 'Velocity',
  fabric: 'Fabric', neoforge: 'NeoForge', forge: 'Forge', minecraft: 'Minecraft',
};
export const TYPES = {
  plugin: ['プラグイン', 'Plugin'], mod: ['Mod', 'Mod'], datapack: ['データパック', 'Data pack'],
  resourcepack: ['リソースパック', 'Resource pack'], world: ['ワールド', 'World'], tool: ['ツール', 'Tool'],
};
export const CHANNELS = { release: ['正式版', 'Release'], beta: ['ベータ', 'Beta'], alpha: ['アルファ', 'Alpha'] };
export const CATEGORIES = {
  management: ['管理', 'Management'], utility: ['便利', 'Utility'], economy: ['経済', 'Economy'],
  minigame: ['ミニゲーム', 'Minigame'], storage: ['収納', 'Storage'], transportation: ['移動', 'Transport'],
  'game-mechanics': ['ゲームの仕組み', 'Game mechanics'], optimization: ['負荷と性能', 'Performance'],
  map: ['マップ', 'Map'], chat: ['チャット', 'Chat'], decoration: ['見た目', 'Decoration'],
};

export function compareVersions(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
export const isGameVersion = v => /^\d{1,3}\.\d{1,3}(\.\d{1,3})?$/.test(v);

/** Every version we know of, oldest first, with any extra ones found in the data. */
export function allVersions(extra = []) {
  return [...new Set([...KNOWN, ...extra])].sort(compareVersions);
}

/** Where the versions are in `all`, as runs without gaps: [[first, last], …]. */
export function runsOf(versions, all) {
  const at = [...new Set(versions)].map(v => all.indexOf(v)).filter(i => i >= 0).sort((a, b) => a - b);
  const runs = [];
  for (const i of at) {
    const last = runs.at(-1);
    if (last && last[1] === i - 1) last[1] = i; else runs.push([i, i]);
  }
  return runs;
}
const runText = ([a, b], all) => a === b ? all[a] : `${all[a]}–${all[b]}`;

/** "1.21.8–26.3" for a run without gaps; runs are joined with a comma. */
export function formatRange(versions, all = allVersions(versions)) {
  return runsOf(versions, all).map(r => runText(r, all)).join(', ');
}

/**
 * The versions a mod says it runs on, out of `all`: Fabric's "1.21.8", "~26.4" or ">=1.21.6 <=1.21.8" (a list: any of
 * them) and NeoForge's "[1.21.6,1.21.8]". Empty when there is no upper end, since nobody has tried what comes later.
 */
export function modRange(says, all = allVersions()) {
  const ends = text => {
    const m = /^([[(])\s*([\d.]*)\s*(,?)\s*([\d.]*)\s*([\])])$/.exec(text);
    if (m) return m[3] ? [[m[1] === '[' ? '>=' : '>', m[2]], [m[5] === ']' ? '<=' : '<', m[4]]].filter(([, v]) => v) : [['=', m[2]]];
    return text.split(/\s+/).flatMap(part => {
      const [, how, v] = /^(>=|<=|>|<|=|~|)(\d+(?:\.\d+)+)$/.exec(part) ?? [];
      if (!v) return [['?', '']];
      if (how !== '~') return [[how || '=', v]];
      const [a, b] = v.split('.').map(Number);
      return [['>=', v], ['<', `${a}.${b + 1}`]];
    });
  };
  const fits = { '=': d => d === 0, '>=': d => d >= 0, '<=': d => d <= 0, '>': d => d > 0, '<': d => d < 0 };
  const any = [says ?? []].flat().map(t => ends(String(t).trim()));
  if (any.some(l => l.some(([how]) => !fits[how]) || !l.some(([how]) => '=<='.includes(how)))) return [];
  return all.filter(v => any.some(l => l.every(([how, end]) => fits[how](compareVersions(v, end)))));
}

/** Reads "1.21.8-26.3, 1.20.6" into a list. Throws on anything it does not know. */
export function parseRange(text, all = allVersions()) {
  const out = new Set();
  for (const part of String(text).split(',').map(s => s.trim()).filter(Boolean)) {
    const ends = part.split(/\s*[-–]\s*/);
    if (ends.length > 2 || !ends.every(isGameVersion)) throw new RangeError(`unknown Minecraft version: ${part}`);
    if (ends.length === 1) { out.add(ends[0]); continue; }
    const [a, b] = ends.map(v => all.indexOf(v));
    if (a < 0 || b < 0 || a > b) throw new RangeError(`unknown range: ${part}`);
    for (let i = a; i <= b; i++) out.add(all[i]);
  }
  return [...out].sort(compareVersions);
}
