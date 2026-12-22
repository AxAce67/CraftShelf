// Settings. The site's name lives here only, so renaming the site is a change in one place.
import path from 'node:path';

const env = process.env;
export const config = {
  name: env.SITE_NAME ?? 'CraftShelf',
  url: (env.SITE_URL ?? 'http://localhost:8200').replace(/\/$/, ''),
  author: env.SITE_AUTHOR ?? 'AKi',
  github: env.SITE_GITHUB ?? 'AxAce67',
  port: Number(env.PORT ?? 8200),
  host: env.HOST ?? '127.0.0.1',
  data: path.resolve(env.DATA_DIR ?? path.join(import.meta.dirname, '..', 'data')),
  // Header holding the visitor's address when behind a proxy (e.g. cf-connecting-ip). Empty: use the socket.
  ipHeader: (env.CLIENT_IP_HEADER ?? '').toLowerCase(),
  maxUpload: Number(env.MAX_UPLOAD_MB ?? 200) * 1024 * 1024,
};
