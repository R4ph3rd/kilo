/* global URL */
// A proxy that refuses everything and notes the host. The browser of the self-check goes through
// it, so any request that gets past the mocks is counted instead of leaving the machine.
import { createServer } from 'node:http';

export async function escapeTrap() {
  const hosts = [];
  const server = createServer((req, res) => {
    hosts.push(new URL(req.url, 'http://unknown').host);
    res.writeHead(403).end();
  });
  server.on('connect', (req, socket) => {
    hosts.push(req.url);
    socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  return {
    hosts,
    proxy: { server: `http://127.0.0.1:${server.address().port}`, bypass: 'localhost,127.0.0.1' },
    stop: () =>
      new Promise((ok) => {
        server.closeAllConnections();
        server.close(ok);
      }),
  };
}
