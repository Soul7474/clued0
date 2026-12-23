// Motor de reglas. Sin interfaz ni red: recibe acciones y devuelve sucesos.
import { CHARS, WEAPONS, ROOMS, STARTS, byId, isHall, key } from './data.js';

export const rng = () => { const a = new Uint32Array(1); globalThis.crypto.getRandomValues(a); return a[0] / 2 ** 32; };
const pick = (a, r) => a[Math.floor(r() * a.length)];
const shuffle = (a, r) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** seats: [{name,char,kind:'human'|'bot',owner}] */
export function newGame(seats, r = rng) {
  if (seats.length < 2 || seats.length > 6) throw Error('Hacen falta entre 2 y 6 detectives');
  if (new Set(seats.map(s => s.char)).size !== seats.length) throw Error('Hay personajes repetidos');
  const solution = { char: pick(CHARS, r).id, weapon: pick(WEAPONS, r).id, room: pick(ROOMS, r).id };
  const sol = Object.values(solution);
  const deck = shuffle([...CHARS, ...WEAPONS, ...ROOMS].map(c => c.id).filter(c => !sol.includes(c)), r);
  // El orden de juego sigue el orden de los personajes alrededor del tablero.
  const order = CHARS.map(c => c.id);
  const S = [...seats].sort((a, b) => order.indexOf(a.char) - order.indexOf(b.char)).map(s => ({ ...s, hand: [], out: false }));
  const first = Math.floor(r() * S.length);
  deck.forEach((c, i) => S[(first + i) % S.length].hand.push(c));
  const rooms = shuffle(ROOMS.map(x => x.id), r);
  return {
    phase: 'play', seats: S, solution, tokens: Object.fromEntries(CHARS.map(c => [c.id, { cell: [...STARTS[c.id]] }])),
    weapons: Object.fromEntries(WEAPONS.map((w, i) => [w.id, rooms[i]])), turn: first, step: 'start', dice: null,
    summoned: {}, suggestion: null, history: [], round: 1, winner: null,
  };
}

const occupied = (S, except) => new Set(Object.entries(S.tokens).filter(([c, t]) => c !== except && t.cell).map(([, t]) => key(...t.cell)));

/** Destinos alcanzables: Map destino -> camino (lista de casillas [x,y] y, si acaba en estancia, su id). */
export function reach(S, char, n) {
  const occ = occupied(S, char), t = S.tokens[char], out = new Map(), seen = new Map(), q = [];
  const push = (x, y, path) => { const k = key(x, y); if (seen.has(k) || occ.has(k) || !isHall(x, y) || path.length > n) return; seen.set(k, path); q.push([x, y, path]); };
  if (t.room) for (const [x, y] of byId[t.room].doors) push(x, y, [[x, y]]);
  else { seen.set(key(...t.cell), []); q.push([...t.cell, []]); }
  while (q.length) {
    const [x, y, path] = q.shift();
    if (path.length) out.set(key(x, y), { path });
    if (path.length < n) {
      for (const r of ROOMS) if (r.id !== t.room && !out.has(r.id)) for (const [dx, dy, ix, iy] of r.doors)
        if (dx === x && dy === y && !out.has(r.id)) out.set(r.id, { path: [...path, [ix, iy]], room: r.id });
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) push(x + a, y + b, [...path, [x + a, y + b]]);
    }
  }
  return out;
}

export const myOptions = (S, i = S.turn) => {
  if (S.phase !== 'play') return [];
  if (S.step === 'refute') return S.suggestion.asking === i ? ['show'] : [];
  if (i !== S.turn) return [];
  const t = S.tokens[S.seats[i].char], o = [];
  if (S.step === 'start') { o.push('roll'); if (t.room && byId[t.room].passage) o.push('passage'); if (t.room && S.summoned[S.seats[i].char]) o.push('suggest'); }
  if (S.step === 'move') o.push('move', 'end');
  if (S.step === 'suggest') o.push('suggest', 'end');
  if (S.step === 'end') o.push('end');
  o.push('accuse'); return o;
};
export const matching = (S, i) => { const g = S.suggestion; return S.seats[i].hand.filter(c => c === g.char || c === g.weapon || c === g.room); };

function nextTurn(S, ev) {
  const alive = S.seats.filter(s => !s.out);
  if (!alive.length) { S.phase = 'over'; S.winner = null; S.step = 'over'; ev.push({ t: 'over', winner: null, solution: S.solution }); return; }
  do { S.turn++; if (S.turn >= S.seats.length) { S.turn = 0; S.round++; } } while (S.seats[S.turn].out);
  S.step = 'start'; S.dice = null; S.suggestion = null; ev.push({ t: 'turn', seat: S.turn });
}
function askNext(S, ev) {
  const g = S.suggestion, n = S.seats.length;
  for (let k = g.passed.length + 1; k < n; k++) {
    const i = (S.turn + k) % n; g.asking = i;
    if (matching(S, i).length) { ev.push({ t: 'asked', seat: i }); return; }
    g.passed.push(i); ev.push({ t: 'cannot', seat: i });
  }
  g.asking = null; S.step = 'end'; S.history.push({ by: g.by, char: g.char, weapon: g.weapon, room: g.room, passed: g.passed, shownBy: null, card: null });
  ev.push({ t: 'unrefuted', seat: S.turn });
}

/** Aplica una acción del asiento i. Modifica S y devuelve sucesos. Lanza un error si es ilegal. */
export function act(S, i, a, r = rng) {
  const ev = [], me = S.seats[i];
  if (!me || !myOptions(S, i).includes(a.t)) throw Error('Ahora no puedes hacer eso');
  const tok = S.tokens[me.char];
  switch (a.t) {
    case 'roll': S.dice = [1 + Math.floor(r() * 6), 1 + Math.floor(r() * 6)]; S.step = 'move'; S.summoned[me.char] = false;
      ev.push({ t: 'roll', seat: i, dice: S.dice });
      if (!reach(S, me.char, S.dice[0] + S.dice[1]).size) { S.step = 'end'; ev.push({ t: 'blocked', seat: i }); }
      break;
    case 'passage': { const to = byId[tok.room].passage; ev.push({ t: 'passage', seat: i, char: me.char, from: tok.room, to }); S.tokens[me.char] = { room: to }; S.summoned[me.char] = false; S.step = 'suggest'; break; }
    case 'move': {
      const d = reach(S, me.char, S.dice[0] + S.dice[1]).get(a.to); if (!d) throw Error('No llegas hasta ahí');
      ev.push({ t: 'move', seat: i, char: me.char, from: tok, path: d.path, room: d.room || null });
      S.tokens[me.char] = d.room ? { room: d.room } : { cell: d.path.at(-1) }; S.step = d.room ? 'suggest' : 'end'; break;
    }
    case 'suggest': {
      if (!CHARS.some(c => c.id === a.char) || !WEAPONS.some(c => c.id === a.weapon)) throw Error('Sugerencia incompleta');
      const room = tok.room; S.summoned[me.char] = false;
      if (S.tokens[a.char].room !== room) { S.tokens[a.char] = { room }; if (a.char !== me.char) S.summoned[a.char] = true; }
      S.weapons[a.weapon] = room; S.step = 'refute';
      S.suggestion = { by: i, char: a.char, weapon: a.weapon, room, passed: [], asking: null };
      ev.push({ t: 'suggest', seat: i, char: a.char, weapon: a.weapon, room }); askNext(S, ev); break;
    }
    case 'show': {
      if (!matching(S, i).includes(a.card)) throw Error('Esa carta no sirve para desmentir');
      const g = S.suggestion; S.history.push({ by: g.by, char: g.char, weapon: g.weapon, room: g.room, passed: g.passed, shownBy: i, card: a.card });
      g.asking = null; S.step = 'end'; ev.push({ t: 'shown', from: i, to: S.turn, card: a.card }); break;
    }
    case 'accuse': {
      const s = S.solution; if (!byId[a.char] || !byId[a.weapon] || !byId[a.room]) throw Error('Acusación incompleta');
      const ok = a.char === s.char && a.weapon === s.weapon && a.room === s.room;
      ev.push({ t: 'accuse', seat: i, char: a.char, weapon: a.weapon, room: a.room, ok });
      if (ok) { S.phase = 'over'; S.step = 'over'; S.winner = i; ev.push({ t: 'over', winner: i, solution: s }); }
      else { me.out = true; const c = S.tokens[me.char].cell; // no debe bloquear una puerta
        if (c) for (const rm of ROOMS) if (rm.doors.some(d => d[0] === c[0] && d[1] === c[1])) { S.tokens[me.char] = { room: rm.id }; ev.push({ t: 'aside', char: me.char, room: rm.id }); }
        nextTurn(S, ev); }
      break;
    }
    case 'end': nextTurn(S, ev); break;
  }
  return ev;
}

/** Lo que puede ver quien controla los asientos `mine`. */
export function view(S, mine = []) {
  const over = S.phase === 'over', v = structuredClone(S);
  v.mine = [...mine]; if (!over) delete v.solution;
  v.seats = v.seats.map((s, i) => { const o = { name: s.name, char: s.char, kind: s.kind, out: s.out, count: s.hand.length, away: s.away }; if (mine.includes(i) || over) o.hand = s.hand; return o; });
  v.history = v.history.map(h => (over || mine.includes(h.by) || mine.includes(h.shownBy)) ? h : { ...h, card: null });
  return v;
}
/** Quien falló sabe que falló, pero nadie recibe la solución antes de tiempo. */
export const redact = (ev, mine) => ev.map(e => e.t === 'shown' && !mine.includes(e.from) && !mine.includes(e.to) ? { ...e, card: null } : e);

// ---------- Deducción (la usan los rivales automáticos y la ayuda de la libreta) ----------
const CATS = [CHARS, WEAPONS, ROOMS].map(l => l.map(c => c.id));
/** v: vista. Devuelve has[carta][asiento] = 1/0/-1 y sol[carta] = 1/0/-1 (1 = es del crimen). */
export function deduce(v, me, full = true) {
  const n = v.seats.length, all = CATS.flat(), has = Object.fromEntries(all.map(c => [c, Array(n).fill(-1)])), sol = Object.fromEntries(all.map(c => [c, -1]));
  let ch = true; const set = (o, k, x) => { if (o[k] === -1) { o[k] = x; ch = true; } };
  for (const c of all) set(has[c], me, v.seats[me].hand.includes(c) ? 1 : 0);
  const clauses = [];
  for (const h of v.history) {
    const cs = [h.char, h.weapon, h.room]; for (const p of h.passed) for (const c of cs) set(has[c], p, 0);
    if (h.shownBy !== null) (h.card && (h.by === me || h.shownBy === me)) ? set(has[h.card], h.shownBy, 1) : full && clauses.push([h.shownBy, cs]);
  }
  while (ch) {
    ch = false;
    for (const c of all) {
      const o = has[c].indexOf(1);
      if (o >= 0) { for (let i = 0; i < n; i++) if (i !== o) set(has[c], i, 0); set(sol, c, 0); }
      else if (has[c].every(x => x === 0)) set(sol, c, 1);
      if (sol[c] === 1) for (let i = 0; i < n; i++) set(has[c], i, 0);
      if (sol[c] === 0) { const u = has[c].map((x, i) => x === -1 ? i : -1).filter(i => i >= 0); if (o < 0 && u.length === 1) set(has[c], u[0], 1); }
    }
    for (const cat of CATS) { const s = cat.find(c => sol[c] === 1); if (s) cat.forEach(c => c !== s && set(sol, c, 0)); else { const u = cat.filter(c => sol[c] === -1); if (u.length === 1) set(sol, u[0], 1); } }
    for (const [i, cs] of clauses) if (!cs.some(c => has[c][i] === 1)) { const u = cs.filter(c => has[c][i] === -1); if (u.length === 1) set(has[u[0]], i, 1); }
    if (full) for (let i = 0; i < n; i++) {
      const y = all.filter(c => has[c][i] === 1).length, u = all.filter(c => has[c][i] === -1);
      if (u.length && y === v.seats[i].count) u.forEach(c => set(has[c], i, 0)); else if (u.length && y + u.length === v.seats[i].count) u.forEach(c => set(has[c], i, 1));
    }
  }
  return { has, sol };
}

/** Memoria floja del nivel fácil: solo tacha sus cartas y las que le enseñan, y olvida una de cada cuatro. */
function vague(v, me) {
  const sol = Object.fromEntries(CATS.flat().map(c => [c, -1])); for (const c of v.seats[me].hand) sol[c] = 0;
  v.history.forEach((h, i) => { if (h.card && h.by === me && (i * 7 + h.card.length * 3 + me) % 4) sol[h.card] = 0; if (h.by === me && h.shownBy === null) for (const c of [h.char, h.weapon, h.room]) if (sol[c] === -1) for (const d of CATS.find(l => l.includes(c))) if (d !== c) sol[d] = 0; });
  return { sol, has: null };
}
/** Bits que se espera avanzar hacia la solución con una sugerencia, más un poco por lo que se aprende de los demás. */
function worth(v, me, D, cards) {
  const n = v.seats.length, left = v.seats.map((s, i) => Math.max(.2, s.count - CATS.flat().filter(c => D.has[c][i] === 1).length));
  const pr = cards.map(c => { const cat = CATS.find(l => l.includes(c)), ps = D.sol[c] === 1 ? 1 : D.sol[c] === 0 ? 0 : 1 / cat.filter(x => D.sol[x] === -1).length, u = D.has[c].map((x, i) => x === -1 ? left[i] : 0), t = u.reduce((a, b) => a + b, 0); return D.has[c].map((x, i) => x === 1 ? 1 : x === 0 || !t ? 0 : (1 - ps) * u[i] / t); });
  const open = cards.map(c => D.sol[c] === -1 ? CATS.find(l => l.includes(c)).filter(x => D.sol[x] === -1).length : 0);
  let pass = 1, H = 0; const add = (p, g) => { if (p > 1e-9) H += p * (g - .12 * Math.log2(p)); };
  for (let k = 1; k < n && pass > 1e-9; k++) { const i = (me + k) % n, q = pr.map(p => p[i]), none = q.reduce((a, x) => a * (1 - x), 1), t = q.reduce((a, b) => a + b, 0); if (t) q.forEach((x, j) => add(pass * (1 - none) * x / t, open[j] > 1 ? Math.log2(open[j] / (open[j] - 1)) : 0)); pass *= none; }
  add(pass, open.reduce((a, k) => a + (k ? Math.log2(k) : 0), 0)); return H;
}

/** Decide la jugada de un rival automático usando solo su vista. level: 0 despistado, 1 normal, 2 implacable */
export function botMove(v, me, level = 1, r = rng) {
  const o = myOptions(v, me), hand = v.seats[me].hand;
  if (o.includes('show')) {
    const m = matching(v, me); if (level === 0) return { t: 'show', card: pick(m, r) };
    const n = c => v.history.filter(h => h.shownBy === me && h.card === c).length, seen = m.filter(c => v.history.some(h => h.shownBy === me && h.by === v.turn && h.card === c));
    if (seen.length) return { t: 'show', card: seen[0] }; const top = Math.max(...m.map(n)); return { t: 'show', card: pick(level === 2 ? m.filter(c => n(c) === top) : m, r) };
  }
  const D = level === 0 ? vague(v, me) : deduce(v, me, level === 2), { sol } = D, open = l => l.map(c => c.id).filter(c => sol[c] !== 0), [cs, ws, rs] = [open(CHARS), open(WEAPONS), open(ROOMS)];
  const sure = cs.length * ws.length * rs.length, char = v.seats[me].char, t = v.tokens[char];
  if (o.includes('accuse') && (sure === 1 || (level === 0 && sure === 2 && r() < .2))) return { t: 'accuse', char: pick(cs, r), weapon: pick(ws, r), room: pick(rs, r) };
  if (v.step === 'start') {
    if (o.includes('suggest') && (level === 2 ? best(t.room).h > .35 : rs.includes(t.room))) return { t: 'suggest', ...guess(t.room) };
    if (o.includes('passage') && (level === 2 ? best(byId[t.room].passage).h > .35 : rs.includes(byId[t.room].passage))) return { t: 'passage' };
    return { t: 'roll' };
  }
  if (v.step === 'move') {
    const d = reach(v, char, v.dice[0] + v.dice[1]), rooms = [...d.keys()].filter(k => byId[k]), good = rooms.filter(k => rs.includes(k));
    if (level === 2 && rooms.length) return { t: 'move', to: rooms.map(k => [best(k).h + r() * .01, k]).sort((a, b) => b[0] - a[0])[0][1] };
    if (level === 0 && rooms.length) return { t: 'move', to: pick(rooms, r) };
    if (good.length) return { t: 'move', to: pick(good, r) };
    if (rooms.length && (cs.length > 1 || ws.length > 1)) return { t: 'move', to: pick(rooms, r) };
    // Acercarse a la estancia dudosa más próxima.
    let near = null, bd = 1e9;
    for (const [k, p] of d) { if (byId[k]) continue; const [x, y] = p.path.at(-1); let m = 1e9; for (const id of (rs.length ? rs : ROOMS.map(q => q.id))) if (id !== t.room) for (const q of byId[id].doors) m = Math.min(m, Math.abs(q[0] - x) + Math.abs(q[1] - y)); if (m < bd) { bd = m; near = k; } }
    return near ? { t: 'move', to: near } : { t: 'end' };
  }
  if (v.step === 'suggest') return { t: 'suggest', ...guess(t.room) };
  return { t: 'end' };
  function best(room) { let b = { h: -1 }; for (const c of CHARS) for (const w of WEAPONS) { const h = worth(v, me, D, [c.id, w.id, room]) + r() * .01; if (h > b.h) b = { h, char: c.id, weapon: w.id }; } return b; }
  function guess(room) {
    if (level === 2) { const { char, weapon } = best(room); return { char, weapon }; }
    if (level === 0) return { char: r() < .3 ? pick(CHARS, r).id : pick(cs, r), weapon: r() < .3 ? pick(WEAPONS, r).id : pick(ws, r) };
    const mix = (u, all) => u.length === 1 ? pick(all.map(c => c.id).filter(c => hand.includes(c)).concat(u), r) : pick(u, r);
    return { char: mix(cs, CHARS), weapon: mix(ws, WEAPONS) };
  }
}
