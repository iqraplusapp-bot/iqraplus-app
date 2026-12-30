import http from 'node:http';
import { createApp } from '../server/app.js';
import { attachNabrProxy } from '../server/nabrProxy.js';

// Vercel serves the default-exported Node http.Server as one function that handles
// every /api/* route (see vercel.json rewrites) and the /api/nabr/ws WebSocket upgrade.
const app = createApp();
const server = http.createServer(app);
attachNabrProxy(server);

export default server;
