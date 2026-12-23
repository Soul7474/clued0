// Conexión entre dispositivos. El anfitrión ejecuta la partida; los demás reciben solo lo que pueden ver.
// 1) Si la página la sirve server.mjs, usa su retransmisor WebSocket. 2) Si es una web estática, usa WebRTC (PeerJS).
const PRE = 'villa-umbria-2612-', ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => ABC[b % ABC.length]).join('');
let kind; async function detect() { if (kind) return kind; try { const r = await fetch('api/relay', { cache: 'no-store' }); kind = r.ok && (await r.text()).trim() === 'relay' ? 'ws' : 'p2p'; } catch { kind = 'p2p'; } return kind; }
const script = src => new Promise((ok, no) => { if (window.Peer) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(Error('No se pudo cargar la conexión')); document.head.append(s); });
const wsUrl = q => { const u = new URL('api/ws', location.href); u.protocol = u.protocol.replace('http', 'ws'); u.search = q; u.hash = ''; return u; };
const peerOpts = () => window.PEER_OPTIONS || {};
const timeout = (p, ms, m) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Error(m)), ms))]);

/** on: {join(id), leave(id), msg(id, data), state(ok)} -> {send(id, data), close()} */
export async function host(code, on) {
  if (await detect() === 'ws') {
    let ws, dead = false, was = false; const open = () => new Promise((ok, no) => { ws = new WebSocket(wsUrl(`host=${code}`)); let up = false; ws.onerror = () => no(Error('Sin conexión con el servidor')); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.t === 'ok') { up = was = true; on.state(true); ok(); return; } m.t === 'join' ? on.join(m.id) : m.t === 'leave' ? on.leave(m.id) : on.msg(m.id, m.d); }; ws.onclose = e => { if (dead) return; on.state(false); if (!up) no(Object.assign(Error('Ese código ya está en uso'), { code: 'taken' })); if (was) setTimeout(() => open().catch(() => { }), 1500); }; });
    await timeout(open(), 9000, 'El servidor no responde'); return { send: (id, d) => ws.readyState === 1 && ws.send(JSON.stringify({ id, d })), close() { dead = true; ws.close(); } };
  }
  await script('vendor/peerjs.min.js'); const conns = new Map(); let peer, n = 0, dead = false;
  const make = () => new Promise((ok, no) => { peer = new Peer(PRE + code, peerOpts()); peer.on('open', () => { on.state(true); ok(); }); peer.on('error', e => { if (e.type === 'unavailable-id') no(Object.assign(Error('Ese código ya está en uso'), { code: 'taken' })); else if (['network', 'server-error', 'socket-error', 'browser-incompatible', 'ssl-unavailable'].includes(e.type)) no(Error('No hay conexión con el servicio de salas')); }); peer.on('disconnected', () => { if (!dead) { setTimeout(() => { try { peer.reconnect(); } catch { } }, 1500); } });
    peer.on('connection', c => { const id = 'p' + ++n; c.on('open', () => { conns.set(id, c); on.join(id); }); c.on('data', d => on.msg(id, d)); const bye = () => { if (conns.delete(id)) on.leave(id); }; c.on('close', bye); c.on('error', bye); c.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') bye(); }); }); });
  await timeout(make(), 15000, 'No hay conexión con el servicio de salas'); return { send: (id, d) => { const c = conns.get(id); if (c?.open) c.send(d); }, close() { dead = true; peer.destroy(); } };
}
/** on: {open(), msg(data), close()} */
export async function join(code, on) {
  let dead = false, tries = 0; const again = f => { if (dead) return; on.close(); setTimeout(() => !dead && f().catch(() => again(f)), Math.min(6000, 1000 + tries++ * 700)); };
  if (await detect() === 'ws') {
    let ws; const open = () => new Promise((ok, no) => { ws = new WebSocket(wsUrl(`join=${code}`)); let up = false; ws.onmessage = e => { if (!up) { up = true; tries = 0; ok(); on.open(); return; } on.msg(JSON.parse(e.data)); }; ws.onclose = e => { if (up) { up = false; again(open); } else no(Error(e.code === 4004 ? 'No existe ninguna sala con ese código' : 'No se pudo entrar en la sala')); }; });
    await timeout(open(), 9000, 'El servidor no responde'); return { send: d => ws.readyState === 1 && ws.send(JSON.stringify(d)), close() { dead = true; ws.close(); } };
  }
  await script('vendor/peerjs.min.js'); let peer, c; const open = () => new Promise((ok, no) => { peer?.destroy(); peer = new Peer(peerOpts()); let up = false; peer.on('error', e => { if (!up) no(Error(e.type === 'peer-unavailable' ? 'No existe ninguna sala con ese código' : 'No se pudo conectar. Prueba con la misma wifi que el anfitrión')); }); peer.on('open', () => { c = peer.connect(PRE + code, { reliable: true }); c.on('open', () => { up = true; tries = 0; ok(); on.open(); }); c.on('data', d => on.msg(d)); const bye = () => { if (up) { up = false; again(() => timeout(open(), 12000, '')); } }; c.on('close', bye); c.on('iceStateChanged', s => { if (s === 'failed' || s === 'disconnected') bye(); }); }); });
  await timeout(open(), 18000, 'La sala no responde. Prueba con la misma wifi que el anfitrión'); return { send: d => c?.open && c.send(d), close() { dead = true; peer.destroy(); } };
}
