// Small static server for Railway: clean URLs, long caching for fingerprinted files, compression, security headers.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'dist');
const PORT = process.env.PORT || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.json': 'application/json' };
const COMPRESS = new Set(['.html', '.js', '.css', '.svg', '.txt', '.xml', '.json']);
const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'X-Frame-Options': 'SAMEORIGIN',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
};
const memo = new Map();

function resolve(urlPath) {
  let p = decodeURIComponent(urlPath.split('?')[0]);
  if (p.includes('\0')) return null;
  let f = path.join(DIST, path.normalize(p));
  if (!f.startsWith(DIST)) return null;
  try { const st = fs.statSync(f); if (st.isDirectory()) f = path.join(f, 'index.html'); } catch { if (!path.extname(f)) f = f + '/index.html'; }
  return fs.existsSync(f) ? f : null;
}

http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, HEADERS); return res.end(); }
  const u = req.url || '/';
  // drop trailing slashes on pages: /privacy/ -> /privacy
  if (u.length > 1 && u.endsWith('/') && !u.startsWith('//')) { res.writeHead(301, { ...HEADERS, Location: u.slice(0, -1) }); return res.end(); }
  if (u === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }
  let file = resolve(u), status = 200;
  if (!file) { file = path.join(DIST, '404.html'); status = 404; if (!fs.existsSync(file)) { res.writeHead(404, HEADERS); return res.end('Not found'); } }
  const ext = path.extname(file);
  const fingerprinted = /^\/(js|css)\//.test(u) || /^\/(assets|fonts)\//.test(u);
  const head = { ...HEADERS, 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'public, max-age=0, must-revalidate' : fingerprinted ? 'public, max-age=31536000, immutable' : 'public, max-age=3600', Vary: 'Accept-Encoding' };
  const accept = String(req.headers['accept-encoding'] || '');
  const enc = COMPRESS.has(ext) ? (accept.includes('br') ? 'br' : accept.includes('gzip') ? 'gzip' : null) : null;
  const key = file + '|' + enc;
  let body = memo.get(key);
  if (!body) {
    const raw = fs.readFileSync(file);
    body = enc === 'br' ? zlib.brotliCompressSync(raw) : enc === 'gzip' ? zlib.gzipSync(raw) : raw;
    memo.set(key, body);
  }
  if (enc) head['Content-Encoding'] = enc;
  head['Content-Length'] = body.length;
  res.writeHead(status, head);
  res.end(req.method === 'HEAD' ? undefined : body);
}).listen(PORT, () => console.log('Levity site on :' + PORT));
