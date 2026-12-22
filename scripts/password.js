// Sets the owner's password and signs out every open session. Also takes it from a pipe.
// The email stays as it is, or changes with: npm run password -- you@example.com
import fs from 'node:fs';
import readline from 'node:readline';
import { ownerEmail, setLogin } from '../src/auth.js';
import { openStore } from '../src/store.js';

function save(password) {
  try { setLogin({ email: process.argv[2], password: password.trim() }); const s = openStore(); s.endAllSessions(); s.close(); console.log(`設定しました。メールアドレス: ${ownerEmail() || 'なし（パスワードだけでログイン）'}`); }
  catch (e) { console.error(e.message); process.exitCode = 1; }
}
if (process.stdin.isTTY) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.question('新しいパスワード（10 文字以上、画面には出ません）: ', p => { rl.close(); console.log(); save(p); });
  rl._writeToOutput = () => {};
} else save(fs.readFileSync(0, 'utf8'));
