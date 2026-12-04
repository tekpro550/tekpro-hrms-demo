// Demo HRMS server: JSON API under /api plus the web app (PWA) from web/dist.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApi, bootstrap, seedDemo } from '@hrms/core';
import { createSqliteStore } from './store-sqlite.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const DB = process.env.HRMS_DB || path.join(here, 'data', 'hrms.db');
const WEB = process.env.HRMS_WEB || path.join(here, '..', 'web', 'dist');
const ORIGINS = (process.env.CORS_ORIGINS || 'capacitor://localhost,http://localhost,https://localhost,null').split(',').map((s) => s.trim());
const MAX_BODY = 8 * 1024 * 1024;

fs.mkdirSync(path.dirname(DB), { recursive: true });
const store = createSqliteStore(DB);
if (!store.get('company', 'company')) {
  if (process.env.HRMS_DEMO === '1') { await seedDemo(store); console.log('Loaded demo data. Sign in as hr@sample.demo with Demo@1234'); }
  else if (process.env.HRMS_ADMIN_EMAIL && process.env.HRMS_ADMIN_PASSWORD) {
    await bootstrap(store, { companyName: process.env.HRMS_COMPANY || 'Sample Company Pvt Ltd', adminEmail: process.env.HRMS_ADMIN_EMAIL, adminPassword: process.env.HRMS_ADMIN_PASSWORD, city: 'Bengaluru', state: 'Karnataka' });
    console.log(`Created company and admin login ${process.env.HRMS_ADMIN_EMAIL}`);
  } else { console.error('New database: set HRMS_ADMIN_EMAIL and HRMS_ADMIN_PASSWORD for the first admin, or HRMS_DEMO=1 for demo data.'); process.exit(1); }
}
const api = createApi(store);

const loginHits = new Map();
const limited = (ip) => { const now = Date.now(); const h = (loginHits.get(ip) || []).filter((t) => now - t < 15 * 60e3); h.push(now); loginHits.set(ip, h); return h.length > 20; };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const security = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'geolocation=(self), camera=()' };

function cors(req, res) {
  const o = req.headers.origin;
  if (o && (ORIGINS.includes('*') || ORIGINS.includes(o))) { res.setHeader('Access-Control-Allow-Origin', o); res.setHeader('Vary', 'Origin'); res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type'); res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS'); }
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('Too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { if (!chunks.length) return resolve({}); try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(Object.assign(new Error('Bad JSON'), { status: 400 })); } });
    req.on('error', reject);
  });
}
function sendJson(res, status, body) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...security }); res.end(JSON.stringify(body)); }

function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname); if (p.includes('\0')) return sendJson(res, 400, { error: 'Bad path' });
  let f = path.join(WEB, path.normalize(p).replace(/^([/\\])+/, ''));
  if (!f.startsWith(WEB)) return sendJson(res, 403, { error: 'Forbidden' });
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(WEB, 'index.html');
  if (!fs.existsSync(f)) return sendJson(res, 404, { error: 'Web app not built. Run npm run build.' });
  const ext = path.extname(f); const hashed = /\/assets\//.test(f);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache', ...security });
  fs.createReadStream(f).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  cors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, url);
  try {
    const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;
    if (url.pathname === '/api/auth/login' && limited(ip)) return sendJson(res, 429, { error: 'Too many sign in attempts. Try again in 15 minutes.' });
    const body = ['POST', 'PUT'].includes(req.method) ? await readBody(req) : {};
    const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || null;
    const out = await api.dispatch({ method: req.method, path: url.pathname, body, query: Object.fromEntries(url.searchParams), token });
    if (out.file) {
      res.writeHead(200, { 'Content-Type': out.file.mime, 'Content-Disposition': `attachment; filename="${out.file.name.replace(/"/g, '')}"`, 'Cache-Control': 'no-store', ...security });
      return res.end(Buffer.from(out.file.bytes || []));
    }
    sendJson(res, out.status, out.body);
  } catch (e) { sendJson(res, e.status || 500, { error: e.status ? e.message : 'Server error' }); if (!e.status) console.error(e); }
});
server.listen(PORT, () => console.log(`Demo HRMS on http://localhost:${PORT}  (database ${DB})`));
const stop = () => { server.close(); store.close(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
