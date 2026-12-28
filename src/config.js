// Settings. The site's name lives here only, so renaming the site is a change in one place.
import path from 'node:path';

const env = process.env;
const url = (env.SITE_URL ?? 'http://localhost:8200').replace(/\/$/, '');
export const config = {
  name: env.SITE_NAME ?? 'CraftShelf',
  url,
  // Written on the link pictures. While trying things out locally, the real address.
  address: url.startsWith('http://localhost') ? 'shelf.aki.sh' : new URL(url).host,
  author: env.SITE_AUTHOR ?? 'AKi',
  home: (env.SITE_HOME ?? 'https://aki.sh').replace(/\/$/, ''), // the author's own site
  status: (env.STATUS_URL ?? 'https://status.aki.sh').replace(/\/$/, ''), // the Kener that checks this site. Empty: no status page
  github: env.SITE_GITHUB ?? 'AxAce67',
  port: Number(env.PORT ?? 8200),
  host: env.HOST ?? '127.0.0.1',
  data: path.resolve(env.DATA_DIR ?? path.join(import.meta.dirname, '..', 'data')),
  // Header holding the visitor's address when behind a proxy (e.g. cf-connecting-ip). Empty: use the socket.
  ipHeader: (env.CLIENT_IP_HEADER ?? '').toLowerCase(),
  // How often to look for new GitHub releases. 0: never.
  releaseMinutes: Number(env.RELEASE_CHECK_MINUTES ?? 30),
  maxUpload: Number(env.MAX_UPLOAD_MB ?? 200) * 1024 * 1024,
};
