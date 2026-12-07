'use strict';

// Dependency-free server for local development and for EC2 (behind Caddy).
//   node server.js        (Node 20+)
// On Vercel this file is not used: Vercel serves public/ and runs api/*.js directly.

const http = require('http');
const fs = require('fs');
const path = require('path');

function loadEnv() {
  try {
    const text = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  } catch { /* no .env file: that's fine */ }
}
loadEnv();

const { SECURITY_HEADERS } = require('./lib/headers');
const { translate, health } = require('./lib/handler');
const { getConfig } = require('./lib/config');

const PUBLIC = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function applyHeaders(req, res) {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
  const proto = req.headers['x-forwarded-proto'];
  if (getConfig().trustProxy && proto === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  }
}

function sendNotFound(req, res) {
  res.statusCode = 404;
  res.setHeader('Content-Type', MIME['.html']);
  res.setHeader('Cache-Control', 'no-store');
  fs.readFile(path.join(PUBLIC, '404.html'), (err, data) => {
    if (req.method === 'HEAD') return res.end();
    res.end(err ? 'Not found' : data);
  });
}

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    return res.end();
  }
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { res.statusCode = 400; return res.end('Bad request'); }
  if (rel.includes('\0')) { res.statusCode = 400; return res.end('Bad request'); }
  if (rel.endsWith('/')) rel += 'index.html';

  const file = path.normalize(path.join(PUBLIC, rel));
  if (file !== PUBLIC && !file.startsWith(PUBLIC + path.sep)) { res.statusCode = 403; return res.end('Forbidden'); }

  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) return sendNotFound(req, res);

    const ext = path.extname(file);
    const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    res.setHeader('ETag', etag);
    // Pages and scripts are always revalidated so a new deploy shows up straight away.
    res.setHeader('Cache-Control', ext === '.png' ? 'public, max-age=86400' : 'no-cache');

    if (req.headers['if-none-match'] === etag) { res.statusCode = 304; return res.end(); }
    res.setHeader('Content-Length', stat.size);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  });
}

async function route(req, res) {
  applyHeaders(req, res);
  const { pathname } = new URL(req.url, 'http://localhost');

  if (pathname === '/api/translate') return translate(req, res);
  if (pathname === '/api/health' || pathname === '/healthz') return health(req, res);
  if (pathname.startsWith('/api/')) return sendNotFound(req, res);
  return serveStatic(req, res, pathname);
}

function createServer() {
  const server = http.createServer((req, res) => {
    route(req, res).catch((err) => {
      console.error(JSON.stringify({ evt: 'server_error', message: err && err.message }));
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end('{"error":"Server error."}');
    });
  });
  server.requestTimeout = 15_000;
  server.headersTimeout = 10_000;
  server.keepAliveTimeout = 5_000;
  return server;
}

module.exports = { createServer };

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '127.0.0.1';
  const server = createServer();

  server.listen(port, host, () => {
    const cfg = getConfig();
    const usable = cfg.providers.filter((n) => n === 'mymemory' || (n === 'gemini' && cfg.geminiKey) || (n === 'anthropic' && cfg.anthropicKey));
    console.log(`Duet running at http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);
    console.log(`Translation providers in order: ${usable.join(' -> ') || 'none configured'}`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 8000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (err) => console.error(JSON.stringify({ evt: 'unhandled_rejection', message: String(err) })));
}
