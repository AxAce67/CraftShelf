// The owner's email and password: of the password, only a salted hash is stored.
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { Bad } from './store.js';

const file = () => path.join(config.data, 'password');
const cost = { N: 1 << 15, r: 8, p: 1, maxmem: 64 << 20 };

const hashOf = (password, salt) => scryptSync(String(password).slice(0, 500), salt, 32, cost);
/** The file holds "salt:hash", and the owner's email on a second line once there is one. */
function read() {
  if (!hasPassword()) return null;
  const [line, email = ''] = fs.readFileSync(file(), 'utf8').trim().split('\n'), [salt, hash] = line.split(':').map(h => Buffer.from(h, 'hex'));
  return { line, salt, hash, email };
}
const tidy = email => String(email).trim().toLowerCase();

export const hasPassword = () => fs.existsSync(file());
export const ownerEmail = () => read()?.email ?? '';
/** Sets the email, the password or both. What is left out stays as it is. */
export function setLogin({ email, password }) {
  const old = read(), mail = email === undefined ? old?.email ?? '' : tidy(email);
  if (email !== undefined && (mail.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(mail))) throw new Bad('メールアドレスの形が正しくありません');
  if (password === undefined && !old) throw new Bad('パスワードを決めてください');
  if (password !== undefined && (password.length < 10 || password.length > 500)) throw new Bad('パスワードは 10 文字以上、500 文字以下にしてください');
  const salt = randomBytes(16), line = password === undefined ? old.line : `${salt.toString('hex')}:${hashOf(password, salt).toString('hex')}`;
  fs.mkdirSync(config.data, { recursive: true });
  fs.writeFileSync(`${file()}.new`, `${line}\n${mail && `${mail}\n`}`, { mode: 0o600 });
  fs.renameSync(`${file()}.new`, file());
}
export function checkPassword(password) {
  const own = read();
  return !!own && timingSafeEqual(hashOf(password, own.salt), own.hash);
}
/** Until an email is set, the password alone is enough. */
export function checkLogin(email, password) {
  const right = checkPassword(password), own = ownerEmail(); // always both, so the time taken does not tell which was wrong
  return right && (!own || tidy(email) === own);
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
