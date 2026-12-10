#!/usr/bin/env node
/**
 * Serve the production web build the way Cloudflare Pages does, to try it before deploying:
 * - applies the rules of dist/_headers (splat `*`, duplicate headers joined with ", ", `! Header` removes);
 * - SPA fallback: any path that is not a file gets index.html with status 200 (Pages does this when
 *   there is no 404.html, docs/03-design/web-deploy-cloudflare.md §5).
 *
 *   npm run build:web && npm run preview:web          → http://localhost:8092
 *   node scripts/serve-dist.mjs [distDir] [port]
 *
 * Listens on localhost only. Service workers and the camera need a secure origin, which localhost is.
 */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const root = resolve(process.argv[2] ?? 'dist');
const port = Number(process.argv[3] ?? process.env.PORT ?? 8092);

if (!existsSync(join(root, 'index.html'))) {
  console.error(`serve-dist: ${join(root, 'index.html')} not found – run "npm run build:web" first.`);
  process.exit(1);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.map': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

/** @type {{ re: RegExp; headers: [string, string | null][] }[]} */
const rules = [];
const headersFile = join(root, '_headers');
if (existsSync(headersFile)) {
  let current = null;
  for (const line of readFileSync(headersFile, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      const pattern = trimmed.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      current = { re: new RegExp(`^${pattern}$`), headers: [] };
      rules.push(current);
    } else if (current) {
      if (trimmed.startsWith('!')) current.headers.push([trimmed.slice(1).trim().toLowerCase(), null]);
      else {
        const i = trimmed.indexOf(':');
        current.headers.push([trimmed.slice(0, i).trim().toLowerCase(), trimmed.slice(i + 1).trim()]);
      }
    }
  }
}

createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  let file = join(root, pathname);
  if (file !== root && !file.startsWith(root + sep)) {
    res.writeHead(400).end();
    return;
  }
  if (pathname.endsWith('/')) file = join(file, 'index.html');
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html');

  const headers = {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'cache-control': 'public, max-age=0, must-revalidate',
  };
  const custom = {};
  for (const rule of rules) {
    if (!rule.re.test(pathname)) continue;
    for (const [name, value] of rule.headers) {
      if (value === null) delete custom[name];
      else custom[name] = custom[name] ? `${custom[name]}, ${value}` : value;
    }
  }
  Object.assign(headers, custom);
  res.writeHead(200, headers);
  if (req.method === 'HEAD') res.end();
  else createReadStream(file).pipe(res);
}).listen(port, 'localhost', () => {
  console.log(`serve-dist: ${root} on http://localhost:${port}`);
});
