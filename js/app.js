import { CHARS, WEAPONS, ROOMS, byId, kindOf, VICTIM } from './data.js';
import { newGame, act, view, redact, reach, myOptions, matching, botMove } from './engine.js';
import * as net from './net.js';
import { initAudio, setSound, soundOn, sound } from './audio.js';
import { Plan2D } from './plan2d.js';

const $ = s => document.querySelector(s), wait = ms => new Promise(r => setTimeout(r, ms)), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const LS = { get(k, d = null) { try { return JSON.parse(localStorage.getItem('umbria.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { v === null ? localStorage.removeItem('umbria.' + k) : localStorage.setItem('umbria.' + k, JSON.stringify(v)); } catch { } } };
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(36)).join('');
const cfg = Object.assign({ quality: 'auto', fast: false, sound: true, notes: true, name: '' }, LS.get('cfg', {})), save = () => LS.set('cfg', cfg);
const me = LS.get('token') || (t => (LS.set('token', t), t))(uid());
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
const ic = n => `<svg class="ic" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const KIND = { char: 'Sospechoso', weapon: 'Arma', room: 'Lugar' };
const card = (id, tag = 'div', extra = '') => `<${tag} class="card k-${kindOf(id)}" data-id="${id}" ${extra}><img src="assets/cards/${id}.webp" alt="" loading="lazy"><b>${esc(byId[id].short || byId[id].name)}</b><i>${KIND[kindOf(id)]}</i></${tag}>`;
const back = () => '<div class="card back" aria-hidden="true"><svg viewBox="0 0 60 60"><use href="#i-clock"/></svg></div>';

// ================= Escenario =================
let stage, stageReady;
async function bootStage() {
  const flat = cfg.quality === 'plano' || !(() => { try { return document.createElement('canvas').getContext('webgl2'); } catch { return 0; } })(); document.body.classList.toggle('flat', flat);
  const bar = p => { $('#load i').style.width = p * 100 + '%'; $('#load').hidden = p >= 1; };
  if (!flat) try { const { Stage } = await import('./stage.js'); const low = cfg.quality === 'baja' || (cfg.quality === 'auto' && phone); stage = new Stage($('#c'), { low, sound, still: calm }); await stage.load(bar); }
    catch (e) { console.error(e); document.body.classList.add('flat'); stage = null; toast('Este dispositivo no puede con el 3D: uso el plano'); }
  if (!stage) { stage = new Plan2D($('#flat')); await stage.load(bar); }
  stage.speed = cfg.fast ? 1.8 : 1; window.stage = stage; bar(1); stage.start(); if (!G.v && stage.shot) idleShot(); inset();
}
const idleShot = () => { if (!stage?.shot) return; import('three').then(T => { if (!G.v) { stage.shot(new T.Vector3(7, 5.2, 12.5), new T.Vector3(innerWidth > 900 ? -2.6 : 0, innerWidth > 900 ? .4 : -1.2, .5), { k: .9, drift: .22 }); } }); };

// ================= Anfitrión =================
// Abierta como localhost, los móviles necesitan la dirección de la red de casa.
let lan = ''; const base = () => (lan || location.origin) + location.pathname; const findLan = async () => { if (/^(localhost|127\.)/.test(location.hostname)) try { const r = await fetch('api/lan'), t = r.ok ? (await r.text()).trim() : ''; if (/^http:\/\/[\d.:]+$/.test(t)) lan = t; } catch { } };
let H = null; // {code, lobby, S, net, on}
const emptyLobby = () => ({ seats: {}, level: 1 });
const pubLobby = () => ({ level: H.lobby.level, code: H.code, seats: Object.fromEntries(Object.entries(H.lobby.seats).map(([c, s]) => [c, { name: s.name, kind: s.kind, away: s.away, owner: s.owner }])) });
const mineOf = owner => H.S ? H.S.seats.map((s, i) => s.kind0 === 'human' && s.owner === owner ? i : -1).filter(i => i >= 0) : [];
function hSave() { LS.set('host', H && { code: H.code, lobby: H.lobby, S: H.S, gid: H.gid, at: Date.now() }); }
function hPeers(fn) { for (const [id, tok] of H.peers) fn(id, tok); }
function hLobby() { if (!H) return; hSave(); const l = pubLobby(); const strip = tok => ({ ...l, seats: Object.fromEntries(Object.entries(l.seats).map(([c, s]) => [c, { ...s, owner: undefined, you: s.owner === tok }])) }); hPeers((id, tok) => H.net.send(id, { m: 'lobby', l: strip(tok) })); if (!H.S) showLobby({ ...strip(me), host: true }); }
function hBroadcast(ev) { hSave(); hPeers((id, tok) => { const q = mineOf(tok); H.net.send(id, { m: 'up', ev: redact(ev, q), v: view(H.S, q), gid: H.gid }); }); const q = mineOf(me); push({ m: 'up', ev: redact(ev, q), v: view(H.S, q), gid: H.gid }); }
function hAct(tok, i, a) { const s = H?.S?.seats[i]; if (!s || (tok !== '*' && (s.owner !== tok || s.kind !== 'human'))) throw Error('Ese turno no es tuyo'); const ev = act(H.S, i, a); hBroadcast(ev); chatter(ev); H.n = (H.n || 0) + 1; }
function hStart() {
  const seats = Object.entries(H.lobby.seats).map(([char, s]) => ({ char, name: s.name, kind: s.kind, kind0: s.kind, owner: s.owner, away: s.away })); if (seats.length < 2) return toast('Hacen falta al menos 2 detectives. Añade un rival automático');
  H.S = newGame(seats); H.gid = uid(); hSave(); hPeers((id, tok) => H.net.send(id, { m: 'start', v: view(H.S, mineOf(tok)), gid: H.gid })); push({ m: 'start', v: view(H.S, mineOf(me)), gid: H.gid });
}
function hMsg(id, d) {
  if (!d || typeof d !== 'object') return; const tok = H.peers.get(id);
  if (d.m === 'hello') { const t = String(d.token || '').slice(0, 40); if (!t || t === me) return; H.peers.set(id, t); for (const s of Object.values(H.lobby.seats)) if (s.owner === t) s.away = false; if (H.S) { let ch = 0; for (const s of H.S.seats) if (s.owner === t && s.away) { s.away = false; s.kind = 'human'; ch = 1; } H.net.send(id, { m: 'sync', v: view(H.S, mineOf(t)), gid: H.gid }); if (ch) hAway(); } hLobby(); return; }
  if (!tok) return;
  if (d.m === 'pick' && !H.S) { const c = byId[d.char], cur = H.lobby.seats[d.char]; if (!c || kindOf(d.char) !== 'char' || (cur && cur.owner !== tok && cur.kind === 'human')) return; for (const k in H.lobby.seats) if (H.lobby.seats[k].owner === tok) delete H.lobby.seats[k]; H.lobby.seats[d.char] = { name: String(d.name || c.short).slice(0, 16), kind: 'human', owner: tok }; sound('bell'); hLobby(); }
  if (d.m === 'drop' && !H.S) { for (const k in H.lobby.seats) if (H.lobby.seats[k].owner === tok) delete H.lobby.seats[k]; hLobby(); }
  if (d.m === 'say') return hSay(tok, d.i, d.k);
  if (d.m === 'act') try { hAct(tok, d.i, d.a); } catch (e) { H.net.send(id, { m: 'err', e: e.message, v: H.S && view(H.S, mineOf(tok)) }); }
}
function hAway() { hPeers((id, tok) => H.net.send(id, { m: 'sync', v: view(H.S, mineOf(tok)), gid: H.gid })); push({ m: 'sync', v: view(H.S, mineOf(me)), gid: H.gid }); }
function hLeave(id) { const tok = H.peers.get(id); H.peers.delete(id); if (!tok || [...H.peers.values()].includes(tok)) return; for (const s of Object.values(H.lobby.seats)) if (s.owner === tok) s.away = true; if (H.S && H.S.phase === 'play') { for (const s of H.S.seats) if (s.owner === tok) s.away = true; hAway(); } else hLobby(); }
async function openRoom(old) {
  H = old ? { ...old, peers: new Map() } : { code: net.newCode(), lobby: emptyLobby(), S: null, peers: new Map() }; busy('Abriendo la sala…');
  for (let k = 0; ; k++) try { H.net = await net.host(H.code, { join() { }, leave: hLeave, msg: hMsg, state: ok => { $('#net').hidden = ok; } }); break; } catch (e) { if (e.code === 'taken' && k < 4) { if (old) await wait(1500); else H.code = net.newCode(); continue; } H = null; busy(); return dlg('No se ha podido abrir la sala', `<p>${esc(e.message)}. Puedes jugar en este mismo dispositivo, pasándolo de mano en mano o contra rivales automáticos.</p>`, [['Jugar en este dispositivo', 'primary', () => openLocal()], ['Cerrar', '']]); }
  await findLan(); busy(); hLobby(); if (H.S) push({ m: 'sync', v: view(H.S, mineOf(me)), gid: H.gid });
}
function openLocal(old) { H = old ? { ...old, peers: new Map(), net: { send() { }, close() { } } } : { code: null, lobby: emptyLobby(), S: null, peers: new Map(), net: { send() { }, close() { } } }; if (!old) { H.lobby.seats.candil = { name: cfg.name || byId.candil.short, kind: 'human', owner: me }; H.lobby.seats.salvatierra = { name: byId.salvatierra.short, kind: 'bot' }; H.lobby.seats.rey = { name: byId.rey.short, kind: 'bot' }; } hLobby(); if (H.S) push({ m: 'sync', v: view(H.S, mineOf(me)), gid: H.gid }); }
// Rivales automáticos: juegan cuando la animación en esta pantalla ha terminado.
let botBusy = false; async function bots() {
  if (botBusy || !H?.S || H.S.phase !== 'play') return; const S = H.S, i = S.step === 'refute' ? S.suggestion.asking : S.turn; if (S.seats[i].kind !== 'bot') return; botBusy = true; const n = H.n; await wait((S.step === 'refute' ? 700 : S.step === 'start' ? 500 : 900) / (cfg.fast ? 1.8 : 1)); botBusy = false; if (H?.S !== S || H.n !== n || S.phase !== 'play') return bots(); try { hAct('*', i, botMove(view(S, [i]), i, H.lobby.level)); } catch (e) { console.error(e); try { hAct('*', i, { t: 'end' }); } catch { } }
}

// Frases: van aparte de la partida, no la frenan.
const LINES = { ojo: 'Te estoy mirando', yono: '¡Yo no fui!', farol: 'Eso huele a farol', casi: 'Lo tengo casi', prisa: 'El reloj corre…', bien: 'Bien jugado', ay: 'Uy, qué mala pata', mmm: 'Interesante…' };
const lastSay = new Map(); function hSay(tok, i, k) { const s = H?.S?.seats[i]; if (!s || !Object.hasOwn(LINES, k) || (tok !== '*' && s.owner !== tok)) return; const n = Date.now(); if (n - (lastSay.get(i) || 0) < 1200) return; lastSay.set(i, n); hPeers(id => H.net.send(id, { m: 'say', i, k })); heard(i, k); }
function heard(i, k) { const s = G.v?.seats[i]; if (s && LINES[k]) { stage?.say?.(s.char, LINES[k]); sound('card'); } }
function chatter(ev) { const S = H.S, bot = f => S.seats.map((s, i) => i).filter(i => S.seats[i].kind0 === 'bot' && f(S.seats[i], i)), later = (i, k, ms) => i !== undefined && setTimeout(() => H?.S === S && hSay('*', i, k), ms / (cfg.fast ? 1.8 : 1)), any = a => a[Math.floor(Math.random() * a.length)];
  for (const e of ev) { if (e.t === 'suggest' && Math.random() < .5) later(bot((s, i) => s.char === e.char && i !== e.seat)[0], 'yono', 4200); if (e.t === 'unrefuted' && Math.random() < .7) later(any(bot((s, i) => i !== e.seat)), 'mmm', 6500); if (e.t === 'accuse' && !e.ok) later(any(bot((s, i) => i !== e.seat)), 'ay', 7500); } }
function talk() { const p = $('#lines'); if (!p.hidden) { p.hidden = true; return; } p.innerHTML = Object.entries(LINES).map(([k, t]) => `<button data-k="${k}">${t}</button>`).join(''); p.hidden = false; }
$('#lines').onclick = e => { const k = e.target.dataset.k; if (!k) return; $('#lines').hidden = true; const i = G.v.mine.length === 1 ? G.v.mine[0] : G.cur ?? G.v.mine[0]; if (H) hSay(me, i, k); else C?.send({ m: 'say', i, k }); };

// ================= Cliente =================
let C = null; async function joinRoom(code) {
  code = code.toUpperCase().trim(); if (!/^[A-Z]{4}$/.test(code)) return toast('El código son 4 letras'); busy('Entrando en la sala…');
  try { C = await net.join(code, { open: () => { $('#net').hidden = true; setTimeout(() => C?.send({ m: 'hello', token: me }), 0); }, msg: cMsg, close: () => { $('#net').hidden = false; } }); C.code = code; C.send({ m: 'hello', token: me }); history.replaceState(null, '', '#' + code); LS.set('join', { code, at: Date.now() }); } catch (e) { busy(); C = null; dlg('No se ha podido entrar', `<p>${esc(e.message)}.</p>`, [['Volver', 'primary']]); }
}
function cMsg(d) { busy(); if (d.m === 'say') return heard(d.i, d.k); if (d.m === 'lobby') { G.lobby = d.l; if (!G.v) showLobby(d.l); } else if (d.m === 'err') { toast(d.e); if (d.v) push({ m: 'sync', v: d.v, gid: G.gid }); } else if (d.m === 'home') { resetGame(); showLobby(G.lobby || { seats: {} }); } else push(d); }
const doAct = (i, a) => { sound('click'); clearActs(); if (H) try { hAct(me, i, a); } catch (e) { toast(e.message); actions(); } else C.send({ m: 'act', i, a }); };

// ================= Partida =================
const G = { v: null, q: [], cur: null, notes: {} };
function push(m) { G.q.push(m); pump(); }
let pumping = false; async function pump() {
  if (pumping) return; pumping = true; await stageReady;
  while (G.q.length) { const m = G.q.shift(); try {
    if (m.m === 'start') await begin(m); else if (m.m === 'sync') { if (G.gid !== m.gid) { enter(m); } else { G.v = m.v; stage.sync(m.v); } render(); if (m.v.phase === 'over') await over(m.v, true); }
    else if (m.m === 'up') { if (G.gid !== m.gid) enter(m); clearActs(); offerRush(); for (const e of m.ev) { await narrate(e, m.v); } G.v = m.v; stage.sync(m.v.phase === 'over' ? { ...m.v, tokens: G.tok || m.v.tokens } : m.v); if (m.v.phase !== 'over') G.tok = m.v.tokens; render(); if (m.v.phase === 'over') await over(m.v); }
  } catch (e) { console.error(e); if (m.v) { G.v = m.v; render(); } } }
  pumping = false; rush(false); if (G.v) { actions(); bots(); }
}
function enter(m) { G.gid = m.gid; G.v = m.v; G.tok = m.v.tokens; G.cur = m.v.mine.length === 1 ? m.v.mine[0] : null; G.notes = LS.get('notes.' + m.gid, {}); G.over = false; screen('game'); stage.endShot?.(); stage.sync(m.v); stage.arrowOn(m.v.seats[m.v.turn].char); stage.overview(); buildNotes(); }
async function begin(m) { enter(m); render(); if (stage.intro && !document.body.classList.contains('flat') && !calm) { document.body.classList.add('cine'); caption(`<b>La noche del crimen</b><span>${VICTIM.name} convocó a seis invitados a medianoche. Uno de ellos lo esperaba junto al reloj.</span>`); $('#skip').textContent = 'Saltar'; $('#skip').hidden = false; await stage.intro(); $('#skip').hidden = true; document.body.classList.remove('cine'); caption(); } stage.sync(m.v); stage.arrowOn(m.v.seats[m.v.turn].char); await say(you(m.v, m.v.turn, 'Empiezas tú', `Empieza ${esc(m.v.seats[m.v.turn].name)}`), 'Tres cartas están en el sobre. El resto se ha repartido.', 1600); }
const nm = (v, i) => v.mine.length === 1 && v.mine[0] === i ? 'Tú' : esc(v.seats[i].name), you = (v, i, a, b) => v.mine.length === 1 && v.mine[0] === i ? a : b;
async function narrate(e, v) {
  const S = v.seats; const anim = () => stage.play(e, v);
  switch (e.t) {
    case 'turn': G.v = { ...v }; chip(v); say(you(v, e.seat, 'Es tu turno', `Turno de ${nm(v, e.seat)}`), byId[S[e.seat].char].name, 1300); if (v.mine.includes(e.seat)) { sound('bell'); navigator.vibrate?.(60); } await anim(); break;
    case 'roll': say(`${nm(v, e.seat)} ${you(v, e.seat, 'sacas', 'saca')} un ${e.dice[0] + e.dice[1]}`, '', 2600); await anim(); break;
    case 'blocked': await say('Todas las salidas están bloqueadas', 'Este turno no hay movimiento.', 1600); break;
    case 'move': if (e.room) say(`${nm(v, e.seat)} ${you(v, e.seat, 'entras', 'entra')} en ${byId[e.room].in}`, '', 2400); await anim(); break;
    case 'passage': say(`${nm(v, e.seat)} ${you(v, e.seat, 'usas', 'usa')} el pasadizo secreto`, `De ${byId[e.from].in} a ${byId[e.to].in}`, 3600); await anim(); break;
    case 'suggest': caption(`<b>${nm(v, e.seat)} ${you(v, e.seat, 'sugieres', 'sugiere')}</b><span>${byId[e.char].name}, con ${byId[e.weapon].the}, en ${byId[e.room].in}</span><div class="trio">${[e.char, e.weapon, e.room].map(c => card(c)).join('')}</div>`); document.body.classList.add('cine'); await anim(); document.body.classList.remove('cine'); caption(); break;
    case 'cannot': await say(`${nm(v, e.seat)} no ${you(v, e.seat, 'puedes', 'puede')} desmentirlo`, 'No tiene ninguna de esas cartas.'.replace('No tiene', you(v, e.seat, 'No tienes', 'No tiene')), 1200); break;
    case 'asked': await say(`${nm(v, e.seat)} ${you(v, e.seat, 'tienes', 'tiene')} algo que enseñar`, '', 900); break;
    case 'unrefuted': sound('sting'); await say('Nadie puede desmentirlo', you(v, e.seat, 'O tienes tú alguna de esas cartas, o has acertado.', 'Apúntalo en la libreta.'), 2300); break;
    case 'shown': { anim(); if (e.card && v.mine.includes(e.to)) { if (v.mine.length > 1) { G.v = v; await curtain(e.to); } await reveal(e, v); } else await say(`${nm(v, e.from)} ${you(v, e.from, 'enseñas', 'enseña')} una carta a ${v.mine.length === 1 && v.mine[0] === e.to ? 'ti' : esc(S[e.to].name)}`, e.card ? byId[e.card].name : 'Solo la ve quien ha preguntado.', 1900); break; }
    case 'accuse': document.body.classList.add('cine'); caption(`<b>${nm(v, e.seat)} ${you(v, e.seat, 'acusas', 'acusa')}</b><span>Fue ${byId[e.char].name}, con ${byId[e.weapon].the}, en ${byId[e.room].in}</span>`); await anim(); if (!e.ok) { document.body.classList.remove('cine'); await say('La acusación es falsa', `${nm(v, e.seat)} ${you(v, e.seat, 'quedas', 'queda')} fuera del caso, pero ${you(v, e.seat, 'seguirás', 'seguirá')} enseñando cartas.`, 2800); } break;
    default: await anim();
  }
}
async function reveal(e, v) { sound('card'); const d = $('#d-reveal'); d.innerHTML = `<h2>${esc(v.seats[e.from].name)} te enseña</h2><div class="flip"><div>${back()}${card(e.card)}</div></div><button class="b primary" autofocus>Apuntado</button>`; d.showModal(); await wait(350); d.querySelector('.flip').classList.add('on'); await new Promise(r => { d.querySelector('button').onclick = () => d.close(); d.onclose = r; const t = setTimeout(() => d.open && G.q.length > 3 && d.close(), 20000); d.addEventListener('close', () => clearTimeout(t), { once: true }); }); }
async function curtain(i) { if (G.v.mine.length < 2 || G.cur === i) return; G.cur = null; render(); const s = G.v.seats[i], d = $('#d-curtain'); d.innerHTML = `<img src="assets/cards/${s.char}.webp" alt=""><h2>Pásale el dispositivo a ${esc(s.name)}</h2><p>Que nadie más mire la pantalla.</p><button class="b primary" autofocus>Soy ${esc(s.name)}</button>`; d.showModal(); d.oncancel = e => e.preventDefault(); await new Promise(r => d.querySelector('button').onclick = () => { d.close(); r(); }); G.cur = i; render(); }

// ---------- HUD ----------
const doer = v => v.phase !== 'play' ? -1 : v.step === 'refute' ? v.suggestion.asking : v.turn;
function chip(v) {
  const i = doer(v), k = i < 0 ? null : v.seats[i], T = { start: you(v, i, 'Decide tu jugada', 'Decide su jugada'), move: 'Elige destino', suggest: you(v, i, 'Puedes sugerir', 'Está en la estancia'), refute: 'Elige qué carta enseñar', end: you(v, i, 'Termina tu turno', 'Termina su turno') };
  $('#turn').innerHTML = k ? `<img src="assets/cards/${k.char}.webp" alt="" style="--c:${byId[k.char].color}"><div><b>${you(v, i, 'Te toca', esc(k.name))}</b><span>${k.away && k.kind === 'human' ? 'Se ha desconectado' : T[v.step] || ''}</span></div>` : '<div><b>Caso cerrado</b></div>';
  $('#seats').innerHTML = v.seats.map((s, j) => `<li class="${j === v.turn ? 'on' : ''} ${s.out ? 'out' : ''} ${s.away ? 'away' : ''}" style="--c:${byId[s.char].color}" title="${esc(byId[s.char].name)}"><img src="assets/cards/${s.char}.webp" alt=""><div><b>${esc(s.name)}</b><span>${s.out ? 'Fuera del caso' : s.kind === 'bot' ? 'Automático' : s.away ? 'Desconectado' : s.count + ' cartas'}</span></div></li>`).join('');
}
function render() {
  const v = G.v; if (!v) return; chip(v); const h = G.cur !== null ? v.seats[G.cur].hand : null; $('#hand').style.setProperty('--n', h?.length || 1); $('#hand').innerHTML = h ? h.map(c => card(c)).join('') : `<p>${v.mine.length ? 'Cartas ocultas hasta que te toque.' : 'Esta pantalla es el tablero. Cada cual ve sus cartas en su móvil.'}</p>`; document.body.classList.toggle('watch', !v.mine.length); paintNotes(); $('#log').innerHTML = [...v.history].reverse().slice(0, 30).map(x => `<li><b style="color:${byId[v.seats[x.by].char].color}">${esc(v.seats[x.by].name)}</b> ${byId[x.char].short} · ${byId[x.weapon].name} · ${byId[x.room].name}<br><span>${x.shownBy === null ? 'Nadie lo desmintió' : 'Desmiente ' + esc(v.seats[x.shownBy].name) + (x.card && G.cur !== null && (x.by === G.cur || x.shownBy === G.cur) ? ': ' + byId[x.card].name : '')}</span></li>`).join('') || '<li><span>Aún no hay sugerencias.</span></li>'; inset();
}
function clearActs() { $('#acts').innerHTML = ''; stage?.clearTargets(); }
const btn = (t, c, f, i) => { const b = document.createElement('button'); b.className = 'b ' + c; b.innerHTML = (i ? ic(i) : '') + `<span>${t}</span>`; b.onclick = f; $('#acts').append(b); return b; }, hint = t => $('#acts').insertAdjacentHTML('beforeend', `<p>${t}</p>`);
async function actions() {
  if (pumping || !G.v) return; const v = G.v, i = doer(v); title(); clearActs(); if (v.phase !== 'play') return; const s = v.seats[i];
  if (!v.mine.includes(i) || s.kind !== 'human') { hint(s.kind === 'bot' ? `${esc(s.name)} está pensando…` : `Esperando a ${esc(s.name)}`); if (H && s.away) btn('Que siga el automático', '', () => { H.S.seats[i].kind = 'bot'; H.S.seats[i].away = true; hAway(); }); inset(); return; }
  if (v.mine.length > 1 && G.cur !== i) { pumping = true; await curtain(i); pumping = false; if (G.q.length) return pump(); }
  const o = myOptions(v, i), ch = s.char, t = v.tokens[ch]; clearActs();
  if (o.includes('show')) { const g = v.suggestion; hint(`<b>${esc(v.seats[g.by].name)}</b> sugiere ${byId[g.char].short}, ${byId[g.weapon].the}, ${byId[g.room].in}. Elige qué carta le enseñas:`); const w = document.createElement('div'); w.className = 'pickrow'; w.innerHTML = matching(v, i).map(c => card(c, 'button')).join(''); w.onclick = e => { const b = e.target.closest('.card'); if (b) doAct(i, { t: 'show', card: b.dataset.id }); }; $('#acts').append(w); inset(); return; }
  const tip = (k, t) => { const n = LS.get('tips', {}); if ((n[k] || 0) < 3) { if (G.tipAt !== k + v.round) { G.tipAt = k + v.round; n[k] = (n[k] || 0) + 1; LS.set('tips', n); } hint(t); } };
  if (v.step === 'start' && !(o.includes('suggest'))) tip('s', 'Entra en una estancia para poder sugerir.'); if (v.step === 'suggest') tip('g', 'Nombra a un sospechoso y un arma. El lugar es donde estás.'); if (v.step === 'end') tip('e', 'Mira la libreta. Acusa solo si estás seguro de las tres cartas.');
  if (v.step === 'start') { if (o.includes('suggest')) { hint(`Te han traído hasta ${byId[t.room].in}: puedes sugerir sin moverte.`); btn('Sugerir aquí', 'primary', () => ask(i, false), 'eye'); } btn('Tirar los dados', o.includes('suggest') ? '' : 'primary', () => doAct(i, { t: 'roll' }), 'dice'); if (o.includes('passage')) btn(`Pasadizo a ${byId[byId[t.room].passage].name}`, '', () => doAct(i, { t: 'passage' }), 'trap'); }
  if (v.step === 'move') { const n = v.dice[0] + v.dice[1], R = reach(v, ch, n), go = k => doAct(i, { t: 'move', to: k }); stage.showTargets([...R.keys()], go); stage.overview(); const rs = [...R.keys()].filter(k => byId[k]); hint(rs.length ? `Tienes ${n} pasos. Entra en una estancia o toca una losa iluminada:` : `Tienes ${n} pasos. No alcanzas ninguna estancia: toca una losa iluminada para acercarte.`); for (const k of rs) btn(byId[k].name, 'gold', () => go(k), 'door'); btn('Quedarme aquí', 'ghost', () => doAct(i, { t: 'end' })); }
  if (v.step === 'suggest') { btn('Hacer una sugerencia', 'primary', () => ask(i, false), 'eye'); btn('Terminar turno', '', () => doAct(i, { t: 'end' })); }
  if (v.step === 'end') btn('Terminar turno', 'primary', () => doAct(i, { t: 'end' }));
  if (v.step !== 'move') btn('Acusar', 'danger', () => ask(i, true), 'gavel'); inset();
}
function ask(i, final) {
  const v = G.v, room = v.tokens[v.seats[i].char].room, d = $('#d-ask'), sel = { char: null, weapon: null, room: final ? null : room }; const row = (k, l, t) => `<fieldset><legend>${t}</legend><div class="pickrow" data-k="${k}">${l.map(c => card(c.id, 'button', 'type="button" aria-pressed="false"')).join('')}</div></fieldset>`;
  d.innerHTML = `<header><h2>${final ? 'Acusación final' : `Sugerencia en ${byId[room].in}`}</h2><p>${final ? 'Si fallas, quedas fuera del caso. Solo tienes una.' : 'Los demás intentarán desmentirla enseñándote una carta. Las apagadas ya sabes quién las tiene.'}</p></header>${row('char', CHARS, '¿Quién?')}${row('weapon', WEAPONS, '¿Con qué?')}${final ? row('room', ROOMS, '¿Dónde?') : ''}<footer><button class="b" data-x>Volver</button><button class="b ${final ? 'danger' : 'primary'}" data-ok disabled>${final ? 'Acusar' : 'Sugerir'}</button></footer>`;
  const mk = markFor(i); d.querySelectorAll('.card').forEach(b => { const j = mk(b.dataset.id); if (j >= 0) { b.classList.add('known'); b.insertAdjacentHTML('beforeend', `<em>${j === i ? 'Tuya' : esc(v.seats[j].name)}</em>`); } });
  d.onclick = e => { const b = e.target.closest('.card'); if (b) { const k = b.parentNode.dataset.k; sel[k] = b.dataset.id; b.parentNode.querySelectorAll('.card').forEach(x => x.setAttribute('aria-pressed', x === b)); sound('click'); const ok = sel.char && sel.weapon && sel.room, B = d.querySelector('[data-ok]'); B.disabled = !ok; } if (e.target.closest('[data-x]')) d.close(); if (e.target.closest('[data-ok]')) { d.close(); doAct(i, { t: final ? 'accuse' : 'suggest', char: sel.char, weapon: sel.weapon, ...(final ? { room: sel.room } : {}) }); } }; d.showModal(); d.scrollTop = 0;
}

// ---------- Libreta ----------
const facts = (v, i) => { const f = {}, put = (c, j, x) => { (f[c] ||= {})[j] = x; }; if (i === null || !v.seats[i].hand) return f; for (const c of [...CHARS, ...WEAPONS, ...ROOMS]) put(c.id, i, v.seats[i].hand.includes(c.id) ? 'y' : 'n'); for (const h of v.history) { for (const p of h.passed) for (const c of [h.char, h.weapon, h.room]) put(c, p, 'n'); if (h.card && (h.by === i || h.shownBy === i)) put(h.card, h.shownBy, 'y'); } for (const c in f) if (Object.values(f[c]).includes('y')) v.seats.forEach((_, j) => f[c][j] !== 'y' && put(c, j, 'n')); return f; };
const markOf = (i, c, j) => (cfg.notes && G.f?.[c]?.[j]) || G.notes[i]?.[c + j] || ''; const markFor = i => { G.f = facts(G.v, i); return c => G.v.seats.findIndex((_, j) => markOf(i, c, j) === 'y'); };
function buildNotes() { const v = G.v; $('#notes').innerHTML = `<table><thead><tr><th scope="col"><span class="sr">Carta</span></th>${v.seats.map(s => `<th scope="col" style="--c:${byId[s.char].color}" title="${esc(s.name)}"><img src="assets/cards/${s.char}.webp" alt="${esc(s.name)}"></th>`).join('')}</tr></thead>${[['Sospechosos', CHARS], ['Armas', WEAPONS], ['Lugares', ROOMS]].map(([t, l]) => `<tbody><tr class="h"><th colspan="${v.seats.length + 1}">${t}</th></tr>${l.map(c => `<tr data-c="${c.id}"><th scope="row">${c.short || c.name}</th>${v.seats.map((s, j) => `<td><button data-c="${c.id}" data-j="${j}"></button></td>`).join('')}</tr>`).join('')}</tbody>`).join('')}</table>`; }
$('#notes').onclick = e => { const b = e.target.closest('button'); if (!b || G.cur === null) return; const n = G.notes[G.cur] ||= {}, k = b.dataset.c + b.dataset.j, o = ['', 'n', 'y', 'q']; if (cfg.notes && G.f?.[b.dataset.c]?.[b.dataset.j]) return toast('Esto lo ha apuntado la libreta porque es seguro'); n[k] = o[(o.indexOf(n[k] || '') + 1) % 4]; LS.set('notes.' + G.gid, G.notes); sound('click'); paintNotes(); };
function paintNotes() { const v = G.v; G.f = facts(v, G.cur); const T = { y: 'La tiene', n: 'No la tiene', q: 'Duda', '': 'Sin anotar' }; document.querySelectorAll('#notes tr[data-c]').forEach(r => { let yes = 0, no = 0; r.querySelectorAll('button').forEach(b => { const m = G.cur === null ? '' : markOf(G.cur, b.dataset.c, +b.dataset.j); b.className = 'm' + m; b.textContent = { y: '✓', n: '×', q: '?' }[m] || ''; b.setAttribute('aria-label', `${byId[b.dataset.c].name}, ${v.seats[b.dataset.j].name}: ${T[m]}`); yes += m === 'y'; no += m === 'n'; }); r.className = yes ? 'cleared' : no === v.seats.length ? 'guilty' : ''; }); }

// ---------- Final ----------
function recap(v) { const sol = Object.values(v.solution), n = v.history.length; return `<p>${v.round === 1 ? 'Una ronda' : v.round + ' rondas'} y ${n === 1 ? 'una sugerencia' : n + ' sugerencias'}.</p><details><summary>Qué escondía cada uno</summary><ul class="recap">${v.seats.map((s, i) => { const h = v.history.filter(x => x.by === i), b = Math.max(0, ...h.map(x => [x.char, x.weapon, x.room].filter(c => sol.includes(c)).length)); return `<li><img src="assets/cards/${s.char}.webp" alt="" style="--c:${byId[s.char].color}"><div><b>${esc(s.name)}</b><span>${s.hand.map(c => byId[c].short || byId[c].name).join(', ')}</span><i>${s.out ? 'Acusó mal y quedó fuera.' : h.length ? `Su mejor sugerencia acertó ${b} de 3.` : 'No llegó a sugerir.'}</i></div></li>`; }).join('')}</ul></details>`; }
async function over(v, quick) {
  if (G.over) return; G.over = true; clearActs(); if (!quick && stage.finale) { document.body.classList.add('cine'); caption(`<b>Así ocurrió</b><span>${byId[v.solution.char].name}, con ${byId[v.solution.weapon].the}, en ${byId[v.solution.room].in}</span>`); if (!document.body.classList.contains('flat')) await stage.finale(v); await wait(1500); caption(); document.body.classList.remove('cine'); }
  const w = v.winner, d = $('#d-over'); d.innerHTML = `<h2>${w === null ? 'El asesino escapa' : v.mine.length === 1 && v.mine[0] === w ? 'Has resuelto el caso' : `${esc(v.seats[w].name)} resuelve el caso`}</h2><p>Fue <b>${byId[v.solution.char].name}</b>, con ${byId[v.solution.weapon].the}, en ${byId[v.solution.room].in}.</p><div class="trio">${Object.values(v.solution).map(c => card(c)).join('')}</div>${recap(v)}<footer>${H ? '<button class="b primary" data-a>Jugar otra vez</button>' : '<p>El anfitrión puede empezar otra partida.</p>'}<button class="b" data-b>Mirar la villa</button></footer>`; d.onclick = e => { if (e.target.closest('[data-a]')) { d.close(); again(); } if (e.target.closest('[data-b]')) { d.close(); $('#acts').innerHTML = ''; if (H) btn('Jugar otra vez', 'primary', again); stage.endShot?.(); stage.overview(); inset(); } }; if (!d.open) d.showModal();
}
function resetGame() { G.v = null; G.gid = null; G.q = []; G.over = false; $('#d-over').close(); clearActs(); caption(); if (stage?.corpse) { stage.arrowOn(null); stage.corpse(); } idleShot(); }
function again() { H.S = null; H.gid = null; for (const s of Object.values(H.lobby.seats)) if (s.kind === 'human' && s.away) s.away = true; resetGame(); hPeers(id => H.net.send(id, { m: 'home' })); hLobby(); }
function leave() { H?.net?.close(); C?.close(); H = C = null; LS.set('host', null); LS.set('join', null); history.replaceState(null, '', location.pathname + location.search); G.go = 1; location.reload(); }

// ================= Pantallas =================
function screen(n) { document.body.dataset.s = n; if (n === 'game') { panel(innerWidth >= 1100 ? 'notes' : null); } awake(); inset(); }
function inset() { requestAnimationFrame(() => { if (!stage) return; if (document.body.dataset.s !== 'game') return stage.setInset(0, 0, 0, 0); const wide = innerWidth >= 1100, side = $('#side').classList.contains('open') && wide ? $('#side').offsetWidth + 16 : 0; stage.setInset($('#top').offsetHeight, side, $('#dock').offsetHeight, 0); document.body.style.setProperty('--dock', $('#dock').offsetHeight + 'px'); }); }
addEventListener('resize', inset);
// Pantalla encendida: si el móvil del anfitrión se duerme, se corta la sala.
let lock; async function awake() { if (document.hidden || document.body.dataset.s === 'home' || (lock && !lock.released)) return; try { lock = await navigator.wakeLock.request('screen'); } catch { } }
document.addEventListener('visibilitychange', () => { awake(); title(); }); const NAME = document.title; function title() { const v = G.v, i = v ? doer(v) : -1; document.title = document.hidden && i >= 0 && v.mine.includes(i) && v.seats[i].kind === 'human' ? '● Te toca · Villa Umbría' : NAME; }
let lobbyL; function showLobby(l) {
  lobbyL = l; if (G.v) return; busy(); screen('lobby'); const host = l.host, local = host && !H.code, mine = Object.entries(l.seats).filter(([, s]) => s.you), n = Object.keys(l.seats).length;
  const url = l.code && `${base()}#${l.code}`; let qr = ''; if (host && l.code) { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); qr = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
  $('#lobby').innerHTML = `<header><h1>${local ? 'En este dispositivo' : host ? 'Tu sala' : 'Elige sospechoso'}</h1><p>${local ? 'Elige quién juega. Si sois varios, la pantalla avisará cuando haya que pasarla.' : host ? 'Que los demás escaneen el código o entren en la web y escriban las letras.' : mine.length ? 'Listo. La partida empieza cuando el anfitrión quiera.' : 'Escribe tu nombre y elige a quién encarnas.'}</p></header>
  ${qr ? `<section class="invite"><div class="qr">${qr}</div><div><span>Código</span><strong>${l.code}</strong><button class="b" id="copy">${navigator.share ? 'Enviar enlace' : 'Copiar enlace'}</button></div></section>` : ''}
  <label class="name">Tu nombre<input id="nm" maxlength="16" autocomplete="off" value="${esc(cfg.name)}" placeholder="Detective"></label>
  <ul class="cast">${CHARS.map(c => { const s = l.seats[c.id]; return `<li class="${s ? 'taken' : ''} ${s?.you ? 'mine' : ''}" style="--c:${c.color}"><img src="assets/cards/${c.id}.webp" alt=""><div><h3>${c.name}</h3><p>${c.bio}</p>${s ? `<div class="who"><b>${s.you && !local ? 'Tú: ' : ''}${esc(s.name)}</b><span>${s.kind === 'bot' ? 'Automático' : s.away ? 'Desconectado' : 'Dentro'}</span>${host || s.you ? `<button class="b sm" data-drop="${c.id}">Quitar</button>` : ''}</div>` : `<div class="who"><button class="b sm" data-pick="${c.id}">${local ? 'Añadir persona' : mine.length ? 'Cambiar a este' : 'Lo juego yo'}</button>${host ? `<button class="b sm ghost" data-bot="${c.id}">Automático</button>` : ''}</div>`}</div></li>`; }).join('')}</ul>
  <footer>${host ? `<label class="lvl">Rivales automáticos<select id="lvl">${['Despistados', 'Normales', 'Implacables'].map((t, i) => `<option value="${i}" ${i === l.level ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}<button class="b ghost" id="out">Salir</button>${host ? `<button class="b primary big" id="go" ${n < 2 ? 'disabled' : ''}>Empezar con ${n}</button>` : ''}</footer>${host && !local && !mine.length ? '<p class="tip">Si no eliges personaje aquí, esta pantalla hará solo de tablero. Ideal para la tele.</p>' : ''}`;
}
$('#lobby').addEventListener('change', e => { if (e.target.id === 'nm') { cfg.name = e.target.value.trim(); save(); if (H?.code) { const s = Object.values(H.lobby.seats).find(s => s.owner === me); if (s && cfg.name) { s.name = cfg.name; hLobby(); } } else if (C) { const c = Object.entries(lobbyL.seats).find(([, s]) => s.you); if (c && cfg.name) C.send({ m: 'pick', char: c[0], name: cfg.name }); } } if (e.target.id === 'lvl') { H.lobby.level = +e.target.value; hSave(); } });
$('#lobby').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; sound('click'); const inp = $('#nm'); cfg.name = inp.value.trim(); save(); const p = b.dataset.pick;
  if (p) { if (C) C.send({ m: 'pick', char: p, name: cfg.name }); else { const S = H.lobby.seats; if (H.code) { for (const k in S) if (S[k].owner === me) delete S[k]; S[p] = { name: cfg.name || byId[p].short, kind: 'human', owner: me }; } else { const used = Object.values(S).map(s => s.name), nme = cfg.name && !used.includes(cfg.name) ? cfg.name : byId[p].short; S[p] = { name: nme, kind: 'human', owner: me }; inp.value = cfg.name = ''; } hLobby(); } }
  if (b.dataset.bot) { H.lobby.seats[b.dataset.bot] = { name: byId[b.dataset.bot].short, kind: 'bot' }; hLobby(); } if (b.dataset.drop) { if (C) C.send({ m: 'drop' }); else { delete H.lobby.seats[b.dataset.drop]; hLobby(); } }
  if (b.id === 'copy') { const u = `${base()}#${H.code}`; if (navigator.share) try { await navigator.share({ title: NAME, text: `Te espero en Villa Umbría. Código ${H.code}`, url: u }); return; } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(u); toast('Enlace copiado'); } catch { dlg('Enlace de la sala', `<p style="overflow-wrap:anywhere">${esc(u)}</p>`, [['Cerrar', 'primary']]); } } if (b.id === 'go') hStart(); if (b.id === 'out') leave();
});
// ---------- Avisos ----------
let capT; function caption(h) { clearTimeout(capT); const c = $('#cap'); if (!h) { c.classList.remove('on'); return; } c.innerHTML = h; c.classList.add('on'); }
async function say(t, s, ms = 1500) { caption(`<b>${t}</b>${s ? `<span>${s}</span>` : ''}`); ms /= cfg.fast ? 1.6 : 1; if (G.rush) ms = Math.min(ms, 380); capT = setTimeout(() => caption(), ms); for (let t0 = performance.now(); !document.hidden && performance.now() - t0 < (G.rush ? Math.min(ms, 380) : ms) * .92;) await wait(50); }
// Acelerar: lo que queda en cola se ve a toda prisa. Lo que exige respuesta sigue esperando.
function rush(v) { G.rush = v; if (stage) stage.speed = v ? 7 : cfg.fast ? 1.8 : 1; if (!v || !stage?.onSkip) $('#skip').hidden = true; }
function offerRush() { if (G.rush) return; const b = $('#skip'); b.textContent = 'Acelerar'; b.hidden = false; }
let toT; function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toT); toT = setTimeout(() => e.classList.remove('on'), 2800); }
function busy(t) { $('#busy').hidden = !t; $('#busy p').textContent = t || ''; }
function dlg(t, h, bs) { const d = $('#d-info'); d.innerHTML = `<h2>${t}</h2>${h}<footer>${bs.map((b, i) => `<button class="b ${b[1]}" data-i="${i}">${b[0]}</button>`).join('')}</footer>`; d.onclick = e => { const b = e.target.closest('[data-i]'); if (b) { d.close(); bs[b.dataset.i][2]?.(); } }; if (!d.open) d.showModal(); }
const RULES = `<div class="rules"><h3>El caso</h3><p>Hay 21 cartas: 6 sospechosos, 6 armas y 9 lugares. Una de cada tipo está en el sobre: es la verdad. Las demás se reparten. Gana quien deduzca las tres del sobre.</p><h3>Tu turno</h3><ol><li><b>Muévete.</b> Tira los dados y avanza hasta esa cifra por el pasillo, sin diagonales ni pasar por encima de nadie. Entrar en una estancia termina el movimiento. No puedes volver en el mismo turno a la que acabas de dejar.</li><li><b>O usa un pasadizo.</b> El Observatorio y la Capilla están unidos bajo tierra; el Dormitorio y la Bodega, también.</li><li><b>Sugiere.</b> Dentro de una estancia, nombra a un sospechoso y un arma. Los dos aparecen allí. Vale nombrar cartas tuyas para despistar.</li></ol><h3>Desmentir</h3><p>Por orden, cada detective mira si tiene alguna de las tres cartas. El primero que tenga enseña una, solo a quien preguntó. Si nadie puede, es una pista enorme.</p><h3>Te han arrastrado</h3><p>Si otra persona te llevó a una estancia con su sugerencia, en tu turno puedes sugerir allí sin moverte.</p><h3>Acusar</h3><p>En tu turno, desde cualquier sitio, puedes acusar. Si aciertas, ganas. Si fallas, dejas de jugar, pero sigues enseñando cartas.</p></div>`;
const help = () => dlg('Cómo se juega', RULES, [['Entendido', 'primary']]);
function settings() { const d = $('#d-info'); d.onclick = null; d.innerHTML = `<h2>Ajustes</h2><label class="set">Imagen<select id="s-q">${[['auto', 'Automática'], ['alta', 'Máxima'], ['baja', 'Ligera'], ['plano', 'Plano 2D (modo mando)']].map(([k, t]) => `<option value="${k}" ${cfg.quality === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label class="set">Animaciones rápidas<input type="checkbox" id="s-f" ${cfg.fast ? 'checked' : ''}></label><label class="set">La libreta apunta lo seguro<input type="checkbox" id="s-n" ${cfg.notes ? 'checked' : ''}></label><p>Si cambias la imagen, la página se recarga y vuelves a tu partida.</p><footer>${document.body.dataset.s !== 'home' ? '<button class="b danger" data-l>Abandonar la partida</button>' : ''}<button class="b primary" data-c>Listo</button></footer>`; d.onclick = e => { if (e.target.closest('[data-l]')) leave(); if (e.target.closest('[data-c]')) { const q = $('#s-q').value, ch = q !== cfg.quality; Object.assign(cfg, { quality: q, fast: $('#s-f').checked, notes: $('#s-n').checked }); save(); if (stage) stage.speed = cfg.fast ? 1.8 : 1; d.close(); if (ch) { G.go = 1; location.reload(); } else if (G.v) paintNotes(); } }; d.showModal(); }
function panel(n) { const s = $('#side'), same = s.classList.contains('open') && s.dataset.p === n; if (!n || same) s.classList.remove('open'); else { s.classList.add('open'); s.dataset.p = n; } document.querySelectorAll('[data-panel]').forEach(b => b.setAttribute('aria-expanded', s.classList.contains('open') && s.dataset.p === b.dataset.panel)); inset(); }
const mute = () => { $('#mute').innerHTML = ic(cfg.sound ? 'on' : 'off'); $('#mute').setAttribute('aria-label', cfg.sound ? 'Quitar sonido' : 'Poner sonido'); };
document.addEventListener('click', e => { const p = e.target.closest('[data-panel]'); if (p) { sound('click'); panel(p.dataset.panel); } const a = e.target.closest('[data-do]')?.dataset.do; if (!a) return; initAudio(); sound('click'); ({ host: () => openRoom(), local: () => openLocal(), help, settings, close: () => panel(null), view: () => { stage.endShot?.(); stage.auto = stage.mode === 'follow' ? false : stage.auto === false; stage.auto === false ? stage.overview() : stage.follow(G.v.seats[G.v.turn].char); toast(stage.auto === false ? 'Vista general' : 'La cámara sigue al turno'); }, mute: () => { cfg.sound = !cfg.sound; save(); setSound(cfg.sound); mute(); }, skip: () => { if (stage.onSkip) stage.skipIntro?.(); else rush(true); }, talk: () => talk() })[a]?.(); });
$('#join').onsubmit = e => { e.preventDefault(); initAudio(); joinRoom($('#code').value); };
addEventListener('pointerdown', () => initAudio(), { once: true }); addEventListener('beforeunload', e => { if (H?.S || H?.code) hSave(); if (H?.peers.size && H.S?.phase === 'play' && !G.go) e.preventDefault(); });
if (location.protocol === 'http:' && /(^|\.)(saulmartin\.com|github\.io)$/.test(location.hostname)) location.protocol = 'https:';
setSound(cfg.sound); mute(); screen('home'); document.fonts.load('64px Federo').catch(() => { }).then(() => { stageReady = bootStage(); start(); });
function start() {
  const h = LS.get('host'), code = location.hash.slice(1).toUpperCase(), fresh = o => o && Date.now() - o.at < 6 * 36e5; if (/^[A-Z]{4}$/.test(code) && h?.code !== code) { $('#code').value = code; joinRoom(code); return; }
  if (fresh(h) && (h.S || Object.keys(h.lobby.seats).length) && (h.S?.phase !== 'over')) { if (h.S) dlg('Tienes una partida a medias', '<p>¿Seguimos donde lo dejaste?</p>', [['Seguir la partida', 'primary', () => h.code ? openRoom(h) : openLocal(h)], ['Descartarla', '', () => LS.set('host', null)]]); else LS.set('host', null); }
}
window.G = G; window.getH = () => H;
