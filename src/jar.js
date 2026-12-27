// Looks inside an uploaded jar to fill in the version, the server types and the oldest Minecraft it runs on.
import { inflateRawSync } from 'node:zlib';
import { modRange } from './games.js';

/** Reads the named small files of a zip. Returns {} when it is not a zip. */
export function readZip(buf, wanted) {
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) return null;
  const out = {};
  let at = buf.readUInt32LE(end + 16);
  for (let n = buf.readUInt16LE(end + 10); n > 0 && at + 46 <= buf.length; n--) {
    if (buf.readUInt32LE(at) !== 0x02014b50) break;
    const method = buf.readUInt16LE(at + 10), size = buf.readUInt32LE(at + 20), name = buf.toString('utf8', at + 46, at + 46 + buf.readUInt16LE(at + 28));
    if (wanted.includes(name)) {
      const local = buf.readUInt32LE(at + 42), start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const part = buf.subarray(start, start + size);
      out[name] = (method === 8 ? inflateRawSync(part, { maxOutputLength: 1 << 20 }) : part.subarray(0, 1 << 20)).toString('utf8');
    }
    at += 46 + buf.readUInt16LE(at + 28) + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return out;
}

const yaml = (text, key) => new RegExp(`^${key}:\\s*['"]?([^'"#\\r\\n]+?)['"]?\\s*(?:#.*)?$`, 'm').exec(text)?.[1];
const json = text => { try { return JSON.parse(text); } catch { return {}; } };

export function inspectJar(buf) {
  const info = { name: null, version: null, loaders: [], oldest: null, games: [] };
  let z;
  try {
    z = readZip(buf, ['plugin.yml', 'paper-plugin.yml', 'velocity-plugin.json', 'fabric.mod.json', 'META-INF/neoforge.mods.toml', 'META-INF/mods.toml', 'pack.mcmeta']);
  } catch { return info; }
  if (!z) return info;
  const take = (name, version, loaders, oldest) => {
    info.name ??= name ?? null; info.version ??= version && !version.includes('$') ? version : null;
    info.loaders.push(...loaders); info.oldest ??= oldest ?? null;
  };
  const paper = z['paper-plugin.yml'] ?? z['plugin.yml'];
  if (paper) take(yaml(paper, 'name'), yaml(paper, 'version'), ['paper', 'purpur', ...(yaml(paper, 'folia-supported') === 'true' ? ['folia'] : [])], yaml(paper, 'api-version'));
  if (z['velocity-plugin.json']) { const v = json(z['velocity-plugin.json']); take(v.name ?? v.id, v.version, ['velocity']); }
  if (z['fabric.mod.json']) {
    const f = json(z['fabric.mod.json']), mc = [f.depends?.minecraft].flat()[0];
    take(f.name ?? f.id, f.version, ['fabric'], /\d+\.\d+(\.\d+)?/.exec(mc ?? '')?.[0]);
    info.games = modRange(f.depends?.minecraft);
  }
  const toml = z['META-INF/neoforge.mods.toml'] ?? z['META-INF/mods.toml'];
  if (toml) {
    const get = k => new RegExp(`^\\s*${k}\\s*=\\s*"([^"]+)"`, 'm').exec(toml)?.[1];
    take(get('displayName'), get('version'), [z['META-INF/neoforge.mods.toml'] ? 'neoforge' : 'forge']);
    const mc = toml.split(/^\s*\[\[/m).find(part => /^\s*modId\s*=\s*"minecraft"/m.test(part));
    info.games = modRange(/^\s*versionRange\s*=\s*"([^"]+)"/m.exec(mc ?? '')?.[1]);
  }
  if (!info.loaders.length && z['pack.mcmeta']) info.loaders.push('minecraft');
  return info;
}
