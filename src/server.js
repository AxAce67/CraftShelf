import http from 'node:http';
import { createApp } from './app.js';
import { config } from './config.js';
import { openStore } from './store.js';

const store = openStore();
const server = http.createServer(createApp(store));
server.requestTimeout = 10 * 60e3; // room for large uploads
server.listen(config.port, config.host, () => console.log(`${config.name}: http://${config.host}:${config.port}`));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { server.close(() => { store.close(); process.exit(0); }); server.closeIdleConnections(); setTimeout(() => process.exit(0), 5000).unref(); });
