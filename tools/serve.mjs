// A tiny static server for working on the game locally: npm start, then open http://localhost:4173
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), port = +(process.env.PORT || 4173);
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
createServer(async (q, s) => {
  try {
    let p = join(root, normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, ''));
    if (!p.startsWith(root.replace(/[/\\]$/, ''))) throw 0;
    if ((await stat(p)).isDirectory()) p = join(p, 'index.html');
    const b = await readFile(p); s.writeHead(200, { 'content-type': TYPE[extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(b);
  } catch { s.writeHead(404, { 'content-type': 'text/plain' }); s.end('Not found'); }
}).listen(port, () => console.log(`Slingwing is at http://localhost:${port}`));
