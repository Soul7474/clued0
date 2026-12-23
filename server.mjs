// Servidor opcional: sirve la web y retransmite los mensajes entre dispositivos. No guarda nada.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url'; import { WebSocketServer } from 'ws';
const ROOT = path.dirname(fileURLToPath(import.meta.url)), PORT = +process.env.PORT || 8080, PUBLIC = /^\/(index\.html|manifest\.webmanifest|css\/|js\/|vendor\/|assets\/)/;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.json': 'application/json' };
const LAN = () => Object.values(os.networkInterfaces()).flat().filter(l => l.family === 'IPv4' && !l.internal).map(l => l.address).sort((a, b) => b.startsWith('192.168.') - a.startsWith('192.168.'));
const srv = http.createServer((q, r) => {
  let p; try { p = path.posix.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch { r.writeHead(400).end(); return; } if (p === '/') p = '/index.html';
  if (p === '/api/relay') { r.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }).end('relay'); return; }
  if (p === '/api/lan') { r.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }).end(LAN()[0] ? `http://${LAN()[0]}:${PORT}` : ''); return; }
  const f = path.join(ROOT, p); if (!PUBLIC.test(p) || !f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404).end('No encontrado'); return; }
  const ext = path.extname(f), h = { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': /assets|vendor/.test(p) ? 'public, max-age=86400' : 'no-cache' }; const s = fs.createReadStream(f);
  if (/\.(js|css|html|glb)$/.test(ext) && /gzip/.test(q.headers['accept-encoding'] || '')) { h['content-encoding'] = 'gzip'; r.writeHead(200, h); s.pipe(zlib.createGzip()).pipe(r); } else { r.writeHead(200, h); s.pipe(r); }
});
const rooms = new Map(), wss = new WebSocketServer({ server: srv, path: '/api/ws', maxPayload: 256 * 1024 }); let n = 0;
wss.on('connection', (ws, q) => {
  const u = new URL(q.url, 'http://x').searchParams, H = u.get('host'), J = u.get('join'); ws.alive = true; ws.on('pong', () => ws.alive = true); ws.on('error', () => { });
  if (/^[A-Z]{4}$/.test(H || '')) {
    const old = rooms.get(H); if (old?.host.readyState === 1) { ws.close(4001, 'en uso'); return; } if (rooms.size > 2000) { ws.close(1013); return; } const R = { host: ws, c: new Map() }; rooms.set(H, R); ws.send('{"t":"ok"}');
    ws.on('message', m => { try { const { id, d } = JSON.parse(m); const c = R.c.get(id); if (c?.readyState === 1) c.send(JSON.stringify(d)); } catch { } }); ws.on('close', () => { if (rooms.get(H) === R) rooms.delete(H); for (const c of R.c.values()) c.close(4000); });
  } else if (/^[A-Z]{4}$/.test(J || '')) {
    const R = rooms.get(J); if (!R || R.c.size >= 16) { ws.close(4004, 'no existe'); return; } const id = 'w' + ++n; R.c.set(id, ws); ws.send('{"t":"ok"}'); const up = o => R.host.readyState === 1 && R.host.send(JSON.stringify(o)); up({ t: 'join', id }); ws.on('message', m => { try { up({ t: 'msg', id, d: JSON.parse(m) }); } catch { } }); ws.on('close', () => { R.c.delete(id); up({ t: 'leave', id }); });
  } else ws.close(1008);
});
setInterval(() => wss.clients.forEach(c => { if (!c.alive) return c.terminate(); c.alive = false; c.ping(); }), 20000).unref();
srv.listen(PORT, () => { console.log(`\n  Medianoche en Villa Umbría\n  En este ordenador: http://localhost:${PORT}`); for (const a of LAN()) console.log(`  Desde los móviles (misma wifi): http://${a}:${PORT}`); console.log(''); });
