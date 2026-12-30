import { config } from './config.js';
import { body, json } from './http.js';
import { Bad } from './store.js';
import { choose, fileUrl } from './catalog.js';

const shape = p => ({
  slug: p.slug, name: p.name, type: p.type, categories: p.categories, summary: { ja: p.summary_ja, en: p.summary_en }, license: p.license,
  url: `${config.url}/p/${p.slug}`, icon: p.icon && `${config.url}/media/${p.icon}`, source: p.source_url || null, links: p.links, downloads: p.downloads,
  loaders: p.loaders, game_versions: p.games, updated: p.updated, latest: p.latest && shapeVersion(p, p.latest),
});
const shapeVersion = (p, v) => ({
  number: v.number, channel: v.channel, published: !!v.published, date: v.date, changelog: { ja: v.changelog_ja, en: v.changelog_en }, url: `${config.url}/p/${p.slug}/v/${encodeURIComponent(v.number)}`,
  files: v.files.map(f => ({ name: f.name, size: f.size, sha256: f.sha256, loaders: f.loaders, game_versions: f.games, downloads: f.downloads, url: config.url + fileUrl(p, v, f) })),
});

export function createApi({ store, catalog, tries, ipOf, takeFile }) {
  return async function api(req, res, parts, url) {
    const auth = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
    const reading = req.method === 'GET' || req.method === 'HEAD';
    if (!reading || auth) {
      const ip = `api ${ipOf(req)}`;
      if (tries.blocked(ip)) throw new Bad('too many tries', 429);
      if (!auth || !store.useToken(auth)) { tries.hit(ip); throw new Bad('a valid token is needed', 401); }
    }
    const [what, slug, versions, number, files] = parts;
    if (what !== 'projects') throw new Bad('not found', 404);
    if (!slug) { if (!reading) throw new Bad('method not allowed', 405); return json(res, { projects: catalog.projects().map(shape) }); }
    const p = auth ? store.project(slug, { drafts: true }) : catalog.project(slug);
    if (!p) throw new Bad('not found', 404);
    if (reading) {
      if (!versions) return json(res, shape(p));
      if (versions === 'latest') {
        const hit = choose(p, url.searchParams.get('mc'), url.searchParams.get('on'));
        if (!hit) throw new Bad('not found', 404);
        return json(res, shapeVersion(p, { ...hit.v, files: [hit.f] }));
      }
      if (versions !== 'versions') throw new Bad('not found', 404);
      if (!number) return json(res, { versions: p.versions.map(v => shapeVersion(p, v)) });
      const v = p.versions.find(v => v.number === number);
      if (!v) throw new Bad('not found', 404);
      return json(res, shapeVersion(p, v));
    }
    if (versions !== 'versions' || !number) throw new Bad('not found', 404);
    if (req.method === 'PUT' && files === 'files' && parts[5]) {
      const g = k => url.searchParams.get(k);
      const { file } = await takeFile(req, p, { number, name: parts[5], loaders: g('loaders')?.split(',').filter(Boolean), games: g('mc'), channel: g('channel') ?? undefined });
      return json(res, { name: file.name, sha256: file.sha256, loaders: file.loaders, game_versions: file.games }, 201);
    }
    if (req.method === 'PATCH' && !files) {
      let d; try { d = JSON.parse(await body(req)); } catch (e) { if (e instanceof Bad) throw e; throw new Bad('not JSON'); }
      if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Bad('expected a JSON object');
      if ('published' in d && typeof d.published !== 'boolean') throw new Bad('published: expected a boolean');
      for (const key of ['channel', 'date', 'changelog_ja', 'changelog_en'])
        if (key in d && typeof d[key] !== 'string') throw new Bad(key + ': expected a string');
      store.tx(() => store.saveVersion(store.currentProject(p), number, { channel: d.channel, changelog_ja: d.changelog_ja, changelog_en: d.changelog_en, published: d.published, date: d.date }, { create: false }));
      const now = store.project(slug, { drafts: true });
      return json(res, shapeVersion(now, now.versions.find(v => v.number === number)));
    }
    throw new Bad('method not allowed', 405);
  };
}
