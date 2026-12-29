import { imagesFor } from './images.js';
// The 1200x630 picture shown where a link is shared. The owner's browser draws it (public/card.js), because the server
// has no fonts. A card is stored under a key made of everything on it, so an outdated one is never shown.
import { createHash } from 'node:crypto';
import { config } from './config.js';

const LOOK = 4; // raise when public/card.js draws differently
const make = card => ({ ...card, key: createHash('sha256').update(JSON.stringify([LOOK, card])).digest('hex').slice(0, 32) });

export const about = lang => lang === 'en' ? 'Plugins for Minecraft servers' : 'Minecraft サーバー用プラグイン';

/** The front page's description for search engines. */
export const pitch = lang => lang === 'en'
  ? 'Free plugins for Minecraft servers (Paper and more): graves, backpacks, economy, a web map, chat and others. Each page lists the Minecraft versions it works on, pictures and what changed.'
  : 'Paper などの Minecraft サーバーで使える無料プラグインの配布サイトです。お墓、バックパック、経済、Web マップ、チャットなど。対応バージョン、画像、変更内容を日本語で確かめてからダウンロードできます。';

/** A work's card: on its first screenshot, cut as in the lists, or plain when it has none. */
export function projectCard(p, lang) {
  const text = lang === 'en' ? p.summary_en || p.summary_ja : p.summary_ja || p.summary_en;
  const first = imagesFor(p.images, lang)[0];
  const shot = first && { picture: first.sha, focus: first.focus };
  return make({ lang, title: p.name, text, icons: p.icon ? [p.icon] : [], site: config.name, address: config.address, ...shot });
}
/** The front page's card shows the eight newest works. */
export function siteCard(projects, lang) {
  const icons = projects.filter(p => p.published && p.icon).sort((a, b) => b.id - a.id).slice(0, 8).map(p => p.icon);
  return make({ lang, title: config.name, text: about(lang), icons, site: '', address: config.address });
}
export const allCards = projects => ['ja', 'en'].flatMap(lang => [siteCard(projects, lang), ...projects.map(p => projectCard(p, lang))]);
