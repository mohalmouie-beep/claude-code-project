import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Room } from './src/room.js';
import { bank } from './src/bank.js';

const PORT = process.env.PORT || 3000;
const SPEED = Number(process.env.KALAK_SPEED) || 1; // لتسريع المؤقتات في الاختبارات فقط
const MAX_ROOMS = 2000;
const PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
const index = readFileSync(path.join(PUB, 'index.html'), 'utf8');

const server = http.createServer(async (req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (p === '/healthz') { res.end('ok'); return; }
  if (p === '/' || p === '/index.html') {
    // رابط الصورة في معاينة واتساب يجب أن يكون كاملًا
    const host = /^[\w.:-]+$/.test(req.headers.host ?? '') ? req.headers.host : 'localhost';
    const proto = String(req.headers['x-forwarded-proto']).startsWith('https') ? 'https' : 'http';
    res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-cache' });
    res.end(index.replaceAll('{{ORIGIN}}', `${proto}://${host}`));
    return;
  }
  if (p === '/topics.json') { res.writeHead(200, { 'content-type': TYPES['.json'], 'cache-control': 'no-cache' }); res.end(JSON.stringify(bank.topics)); return; }
  const file = path.normalize(path.join(PUB, p));
  if (!file.startsWith(PUB + path.sep)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    const ext = path.extname(file);
    res.writeHead(200, { 'content-type': TYPES[ext] ?? 'application/octet-stream',
      'cache-control': ext === '.woff2' ? 'public, max-age=31536000' : 'no-cache' });
    res.end(body);
  } catch { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('الصفحة غير موجودة'); }
});

const rooms = new Map();
function newRoom() {
  if (rooms.size >= MAX_ROOMS) return null;
  let code;
  do code = String(randomInt(10000, 100000)); while (rooms.has(code));
  const r = new Room(code, bank, SPEED);
  rooms.set(code, r);
  return r;
}

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
wss.on('connection', ws => {
  let room, player, budget = 40;
  const refill = setInterval(() => { budget = 40; }, 5000);
  const send = o => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('message', data => {
    if (--budget < 0) return;
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') return send({ t: 'pong' });
    if (m.t === 'create' || m.t === 'join') {
      if (player) return;
      if (typeof m.token !== 'string' || m.token.length < 16 || m.token.length > 64) return;
      const r = m.t === 'create' ? newRoom() : rooms.get(String(m.code));
      if (!r) return send({ t: 'noroom', m: m.t === 'create' ? 'الخادم مزدحم، جرّب بعد قليل' : 'لم نجد هذه الغرفة، تأكد من الرمز' });
      const out = r.join(m, send);
      if (out.error) {
        if (m.t === 'create') rooms.delete(r.code);
        return send({ t: 'noroom', m: out.error });
      }
      room = r; player = out.player;
      return;
    }
    if (player && player.send === send) {
      room.handle(player, m);
      if (m.t === 'leave') { room = player = undefined; }
    }
  });
  ws.on('close', () => { clearInterval(refill); if (player) room.drop(player, send); });
});

setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
  for (const [code, r] of rooms) {
    if (!r.online.length && Date.now() - r.touched > 10 * 60e3) { r.close(); rooms.delete(code); }
  }
}, 25000).unref();

server.listen(PORT, () => console.log(`كلك تعمل على http://localhost:${PORT}`));
