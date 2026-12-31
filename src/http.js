import { gzip } from 'node:zlib';
import { Bad } from './store.js';

export async function body(req, max = 1 << 20) {
  const parts = []; let n = 0;
  for await (const c of req) { if ((n += c.length) > max) throw new Bad('too big', 413); parts.push(c); }
  return Buffer.concat(parts).toString('utf8');
}
/** A form's fields. A checkbox that is off is missing, so callers name the fields they expect. */
export async function form(req) {
  const f = new URLSearchParams(await body(req, 2 << 20));
  return { get: k => f.get(k) ?? '', all: k => f.getAll(k), has: k => f.has(k), ...Object.fromEntries(f) };
}

export const send = (res, status, type, data, headers = {}) => {
  if (/^text|json|xml|javascript/.test(type) && data.length > 1400) {
    headers = { ...headers, vary: 'accept-encoding' };
    if (/\bgzip\b/.test(res.req.headers['accept-encoding'] ?? '')) {
      return gzip(data, (err, bytes) => {
        if (res.destroyed) return;
        if (!err) headers['content-encoding'] = 'gzip';
        res.writeHead(status, { 'content-type': type, ...headers });
        res.end(err ? data : bytes);
      });
    }
  }
  res.writeHead(status, { 'content-type': type, ...headers }); res.end(data);
};
export const page = (res, h, status = 200) => send(res, status, 'text/html; charset=utf-8', String(h), { 'cache-control': res.hasHeader('cache-control') ? 'private, no-store, no-transform' : 'no-cache, no-transform' }); // no-transform: a proxy must not add scripts (Cloudflare's analytics)
export const json = (res, o, status = 200) => send(res, status, 'application/json; charset=utf-8', JSON.stringify(o), { 'cache-control': 'no-cache' });
export const go = (res, to) => { res.writeHead(303, { location: to }); res.end(); };
