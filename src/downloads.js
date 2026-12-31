import { createHash, randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import fs from 'node:fs';
import { imageType } from './images.js';
import { config } from './config.js';
import { clientInfo } from './download-log.js';
import { Bad } from './store.js';

/** Crawlers fetch every link. They say so, or claim to be a browser without the headers that every browser sends. */
export const isRobot = h => {
  const agent = h['user-agent'] ?? '';
  return !agent || /bot|crawl|spider|scan|preview|headless|monitor/i.test(agent) || (/^Mozilla/.test(agent) && !h['sec-fetch-mode']);
};

// Classification is based on what the client reports.
export function downloadSource(h) {
  if (h['x-craftshelf-purpose'] === 'verify') return 'verify';
  if (isRobot(h) || /prefetch|prerender/i.test([h.purpose, h['sec-purpose']].join(' '))) return null;
  if (/^CraftMCP\//i.test(h['user-agent'])) return 'craftmcp';
  if (h['sec-fetch-mode'] !== 'navigate' && !(h['sec-fetch-user'] === '?1' && h['sec-fetch-dest'] === 'document')) return 'tool';
  try {
    if (h.referer && new URL(h.referer).origin === new URL(config.url).origin) return 'site';
  } catch { /* A missing or malformed referrer does not identify the site. */ }
  return 'browser';
}

export function createDownloadHandler(store, ipOf, countDownload) {
  const salt = randomBytes(16);
  let day;
  const seen = new Set();

  /** One visitor counts once a day for each file, so repeated clicks do not raise the number. */
  function record(key, file, source) {
    const today = store.today();
    if (today !== day) { day = today; seen.clear(); }
    if (seen.has(key)) return 'repeat';
    if (seen.size >= 1e6) return 'capacity';
    if (!countDownload(file, today, source)) return 'stale';
    seen.add(key);
    return source === 'site' || source === 'browser' ? 'counted' : 'separate';
  }

  return async function streamBlob(req, res, hash, file = null, isAdmin = false) {
    const info = file && req.method === 'GET' ? clientInfo(ipOf(req), req.headers) : null;
    const kind = info && !isAdmin && downloadSource(req.headers);
    const label = kind || (isAdmin ? 'admin' : isRobot(req.headers) ? 'robot' : 'prefetch');
    function log(result) {
      if (!info) return;
      try { store.downloadLog.record(file, info, label, result); }
      catch { console.error('Download history write failed'); }
    }
    const handle = await fs.promises.open(store.blobPath(hash), 'r').catch(() => {
      throw new Bad('File unavailable', 503);
    });
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || !stat.size || (file && stat.size !== file.size)) throw new Bad('File unavailable', 503);
      const etag = `"${hash}"`;
      if (req.headers['if-none-match'] === etag) { log('cached'); res.writeHead(304, { etag }); res.end(); return; }
      const headers = { 'content-length': stat.size, etag };
      if (file) {
        headers['content-disposition'] = `attachment; filename="${file.name}"`;
        headers['content-type'] = file.name.endsWith('.jar') ? 'application/java-archive' : 'application/zip';
        headers['cache-control'] = 'private, no-cache';
      } else {
        const head = Buffer.alloc(16);
        await handle.read(head, 0, head.length, 0);
        headers['content-type'] = imageType(head) ?? 'application/octet-stream';
        headers['cache-control'] = 'public, max-age=31536000, immutable';
      }
      res.writeHead(200, headers);
      if (req.method === 'HEAD') { res.end(); return; }
      const group = kind === 'site' ? 'browser' : kind;
      const key = kind && createHash('sha256').update(salt).update(`${ipOf(req)} ${file.id} ${file.sha256} ${group}`).digest('base64').slice(0, 16);
      const source = handle.createReadStream({ start: 0, end: stat.size - 1, highWaterMark: 256 * 1024 });
      if (info) {
        res.once('close', () => { if (!res.writableFinished) log('aborted'); });
        res.once('finish', () => {
          if (source.bytesRead !== file.size) return log('aborted');
          try { log(key ? record(key, file, kind) : 'excluded'); }
          catch { log('error'); console.error('Download count failed'); }
        });
      }
      try { await pipeline(source, res); }
      catch (e) { if (e.code === 'ERR_STREAM_PREMATURE_CLOSE' || e.code === 'ECONNRESET') return; throw e; }
    } finally { await handle.close(); }
  };
}
