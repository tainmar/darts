// Serveur statique sans dépendance, plus une route qui garde les noms des joueurs
// dans un cookie du navigateur. Rien n'est stocké ni journalisé côté serveur.
//
// Pourquoi un cookie en plus de localStorage : Safari efface localStorage après
// 7 jours d'utilisation sans passage sur le site. Les cookies posés par le serveur
// ne font pas partie du stockage visé par cette règle.
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('./public/', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};
const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

// Tous les fichiers sont chargés au démarrage : seuls ceux-là sont servis.
const files = new Map();
for (const e of await readdir(ROOT, { recursive: true, withFileTypes: true })) {
  if (!e.isFile()) continue;
  const path = join(e.parentPath, e.name);
  const body = await readFile(path);
  files.set('/' + relative(ROOT, path).split(sep).join('/'), {
    body, type: TYPES[extname(path)] ?? 'application/octet-stream',
    etag: `"${createHash('sha1').update(body).digest('base64url')}"`,
  });
}
files.set('/', files.get('/index.html'));

const COOKIE = 'joueurs';
const MAX_BODY = 4000;

export function cleanNames(x) {
  if (!Array.isArray(x)) return null;
  return [...new Set(x.filter((n) => typeof n === 'string').map((n) => n.trim().slice(0, 16)).filter(Boolean))].slice(0, 40);
}

function readNames(req) {
  const raw = (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  try { return cleanNames(JSON.parse(decodeURIComponent(raw.slice(COOKIE.length + 1)))) ?? []; } catch { return []; }
}

function namesCookie(req, names) {
  let list = names;
  let value = encodeURIComponent(JSON.stringify(list));
  while (value.length > 3800) { list = list.slice(0, -1); value = encodeURIComponent(JSON.stringify(list)); }
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/; Max-Age=${list.length ? 400 * 86400 : 0}; HttpOnly; SameSite=Strict${secure}`;
}

async function api(req, res) {
  const json = (code, data, extra = {}) => {
    res.writeHead(code, { ...HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra });
    res.end(JSON.stringify(data));
  };
  if (req.method === 'GET') return json(200, readNames(req));
  if (req.method !== 'PUT') return json(405, { error: 'method' });
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) { json(413, { error: 'size' }, { Connection: 'close' }); return; }
    chunks.push(c);
  }
  let names = null;
  try { names = cleanNames(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { /* corps invalide */ }
  if (!names) return json(400, { error: 'body' });
  return json(200, names, { 'Set-Cookie': namesCookie(req, names) });
}

export const server = createServer(async (req, res) => {
  try {
    const path = req.url.split('?')[0];
    if (path === '/api/joueurs') return await api(req, res);
    if (path === '/sante') { res.writeHead(200, HEADERS); return res.end('ok'); }
    const f = files.get(path);
    if (!f || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(404, HEADERS); return res.end('Introuvable'); }
    const head = { ...HEADERS, 'Content-Type': f.type, ETag: f.etag, 'Cache-Control': path.startsWith('/fonts/') ? 'public, max-age=31536000, immutable' : 'no-cache' };
    if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, head); return res.end(); }
    res.writeHead(200, { ...head, 'Content-Length': f.body.length });
    res.end(req.method === 'HEAD' ? undefined : f.body);
  } catch {
    if (!res.headersSent) res.writeHead(500, HEADERS);
    res.end();
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(process.env.PORT ?? 3000, () => console.log('Prêt'));
  process.on('SIGTERM', () => server.close(() => process.exit(0)));
}
