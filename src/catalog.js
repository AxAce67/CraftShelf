import { CATEGORIES } from './games.js';

// Only share public records. Admin reads, tokens and download authorization always use the store.
// Any change except a known counter increment invalidates the entire snapshot.
export function publicCatalog(store) {
  let revision, list, games;
  const bySlug = new Map();
  function refresh() {
    const next = store.revision();
    if (revision === next) return;
    revision = next;
    list = games = undefined;
    bySlug.clear();
  }
  return {
    projects() {
      refresh();
      if (!list) {
        list = store.projects();
        for (const project of list) bySlug.set(project.slug, project);
      }
      return list;
    },
    project(slug) {
      refresh();
      if (list || bySlug.has(slug)) return bySlug.get(slug) ?? null;
      const project = store.project(slug);
      if (project) bySlug.set(slug, project);
      return project;
    },
    countDownload(file, day, source) {
      const change = store.countDownload(file, day, source);
      // Both revisions were sampled under the same write lock. Never skip an intervening edit.
      if (!change) return false;
      if (change.before !== revision) return true;
      if (!change.counted) { revision = change.after; return true; }
      const project = bySlug.get(file.slug);
      const version = project?.versions.find(v => v.id === file.version_id);
      const cached = version?.files.find(f => f.id === file.id);
      if (!cached) return true; // A rename during transfer requires a fresh read.
      cached.downloads++;
      project.downloads++;
      revision = change.after;
      return true;
    },
    games() {
      refresh();
      return games ??= store.allGames();
    },
  };
}

/** A search term can match either language. Filter text just once before counting facets. */
export function matchingText(projects, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return projects;
  return projects.filter(p => {
    const text = [p.name, p.slug, p.summary_ja, p.summary_en, p.body_ja, p.body_en,
      ...p.categories.flatMap(k => CATEGORIES[k])].join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  });
}

export function supportsFile(file, mc, on) {
  return (!mc || file.games.includes(mc)) && (!on || file.loaders.includes(on));
}

export function filterProjects(projects, { mc, on, cat, type }) {
  return projects.filter(p => (!type || p.type === type) && (!cat || p.categories.includes(cat)) &&
    ((!mc && !on) || p.versions.some(v => v.files.some(f => supportsFile(f, mc, on)))));
}

export function search(projects, filters) {
  return filterProjects(matchingText(projects, filters.q ?? ''), filters);
}

/** The newest file for a Minecraft version and a server type. */
export function choose(p, mc, on) {
  for (const v of p.versions) if (v.published) for (const f of v.files) if (supportsFile(f, mc, on)) return { v, f };
  return null;
}
export const fileUrl = (p, v, f) => `/files/${p.slug}/${encodeURIComponent(v.number)}/${encodeURIComponent(f.name)}`;
