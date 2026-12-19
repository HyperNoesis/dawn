'use strict';
const http = require('node:http');
const { createImageHandler } = require('./ai-image');
const PORT = Number(process.env.PORT || 8787);
const image = createImageHandler();
const server = http.createServer((req, res) => {
  if (image(req, res)) return;
  if ((req.url === '/healthz' || req.url === '/health') && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ ok: true, service: 'genesis-image-api' }));
    return;
  }
  res.writeHead(404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify({ ok: false, error: 'Not found.' }));
});
server.listen(PORT, '0.0.0.0', () => {
  process.stdout.write('Genesis image gateway listening on port ' + PORT + '\n');
});
