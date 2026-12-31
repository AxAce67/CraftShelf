import http from 'node:http';
import { createApp } from './app.js';
import { config } from './config.js';
import { releaseWatcher } from './releases.js';
import { openStore } from './store.js';

const store = openStore();
const releases = releaseWatcher(store);
const server = http.createServer(createApp(store, releases));
server.requestTimeout = 10 * 60e3; // room for large uploads
server.listen(config.port, config.host, () => console.log(`${config.name}: http://${config.host}:${config.port}`));
const backup = () => { try { store.backup(); } catch (e) { console.error(new Date().toISOString(), 'backup failed', e); } };
backup();
setInterval(() => {
  try { store.downloadLog.prune(); } catch { console.error('Download history cleanup failed'); }
}, 60000).unref();
async function verify() {
  let delay = 600e3;
  try {
    const failed = await store.verifyFiles();
    if (failed.length) console.error(new Date().toISOString(), 'damaged downloads', failed);
    else delay = 24 * 3600e3;
  } catch (e) { console.error(new Date().toISOString(), 'verification failed', e); }
  setTimeout(verify, delay).unref();
}
void verify();
setInterval(backup, 600e3).unref(); // makes a copy only when the day has none yet
if (config.releaseMinutes > 0) {
  const check = () => releases.check().catch(e => console.error(new Date().toISOString(), 'release check failed', e));
  setTimeout(check, 20e3).unref();
  setInterval(check, config.releaseMinutes * 60e3).unref();
}
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { server.close(() => { store.close(); process.exit(0); }); server.closeIdleConnections(); setTimeout(() => process.exit(0), 5000).unref(); });
