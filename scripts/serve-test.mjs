import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';

const PORT = Number(process.env.PORT || 4392);
const DIST_ROOT = resolve('dist');

const ROUTE_ALIASES = new Map([
  ['/', 'index.html'],
  ['/privacy', 'privacy-policy.html'],
  ['/terms', 'terms-and-conditions.html'],
  ['/refund', 'refund-policy.html'],
  ['/cancellation-policy', 'refund-policy.html'],
  ['/shipping', 'shipping-policy.html'],
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

const server = createServer((req, res) => {
  const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = decodeURIComponent(reqUrl.pathname);

  if (pathname === '/healthz' || pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ok');
    return;
  }

  if (pathname === '/api/delivery/quote') {
    res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end('{"error":"delivery_quotes_unavailable"}');
    return;
  }

  const aliased = ROUTE_ALIASES.get(pathname);
  const relativePath = aliased || pathname.replace(/^\/+/, '');
  let resolved = resolve(DIST_ROOT, relativePath);

  if (
    !aliased &&
    resolved.startsWith(DIST_ROOT) &&
    (!existsSync(resolved) || statSync(resolved).isDirectory())
  ) {
    const htmlCandidate = resolve(DIST_ROOT, `${relativePath}.html`);
    if (htmlCandidate.startsWith(DIST_ROOT) && existsSync(htmlCandidate)) {
      resolved = htmlCandidate;
    }
  }

  if (
    !resolved.startsWith(DIST_ROOT) ||
    !existsSync(resolved) ||
    statSync(resolved).isDirectory()
  ) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const ext = extname(resolved);
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl =
    ext === '.html' ? 'no-cache, must-revalidate' : 'public, max-age=86400, must-revalidate';
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
  });
  res.end(readFileSync(resolved));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Test server listening at http://127.0.0.1:${PORT}`);
});
