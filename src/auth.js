// The owner's password: only a salted hash of it is stored.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const file = () => path.join(config.data, 'password');
const cost = { N: 1 << 15, r: 8, p: 1, maxmem: 64 << 20 };

export const hasPassword = () => fs.existsSync(file());
export function setPassword(password) {
  if (password.length < 10) throw new Error('10 文字以上にしてください');
  const salt = randomBytes(16);
  fs.mkdirSync(config.data, { recursive: true });
  fs.writeFileSync(file(), `${salt.toString('hex')}:${scryptSync(password, salt, 32, cost).toString('hex')}\n`, { mode: 0o600 });
}
export function checkPassword(password) {
  if (!hasPassword()) return false;
  const [salt, hash] = fs.readFileSync(file(), 'utf8').trim().split(':').map(h => Buffer.from(h, 'hex'));
  return timingSafeEqual(scryptSync(String(password).slice(0, 500), salt, 32, cost), hash);
}

/** Counts tries per address and stops them for a while after too many. */
export function limiter(max, windowMs) {
  const seen = new Map();
  return {
    blocked(key) { const e = seen.get(key); return !!e && e.until > Date.now() && e.n >= max; },
    hit(key) {
      if (seen.size > 5000) for (const [k, e] of seen) if (e.until < Date.now()) seen.delete(k);
      const e = seen.get(key);
      if (!e || e.until < Date.now()) seen.set(key, { n: 1, until: Date.now() + windowMs }); else e.n++;
    },
    clear: key => seen.delete(key),
  };
}
