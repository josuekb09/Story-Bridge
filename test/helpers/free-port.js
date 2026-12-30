import http from 'node:http';

// A port nobody uses right now. A fixed one can still be held by an earlier run, or by a server in use.
export const freePort = () => new Promise((resolve, reject) => {
  const probe = http.createServer().once('error', reject).listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
});
