import test from 'node:test'; import assert from 'node:assert/strict';
import { newGame, act, view, redact, reach, myOptions, botMove, deduce, matching } from '../js/engine.js';
import { CHARS, WEAPONS, ROOMS, STARTS, W, H, isHall, roomAt, byId } from '../js/data.js';
const seeded = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const seats = n => CHARS.slice(0, n).map(c => ({ name: c.short, char: c.id, kind: 'bot' }));

test('el plano es coherente', () => {
  for (const r of ROOMS) for (const [x, y, a, b] of r.doors) { assert.ok(isHall(x, y), r.id); assert.equal(roomAt(a, b)?.id, r.id); assert.equal(Math.abs(x - a) + Math.abs(y - b), 1); }
  for (const r of ROOMS) if (r.passage) assert.equal(byId[r.passage].passage, r.id);
  for (const s of Object.values(STARTS)) assert.ok(isHall(...s));
  const S = newGame(seats(2), seeded(1)); assert.equal([...reach(S, 'noriega', 99).keys()].filter(k => byId[k]).length, 9);
});
test('reparto: 21 cartas, 3 en el sobre, sin repetir', () => { for (let n = 2; n <= 6; n++) { const S = newGame(seats(n), seeded(n)); const h = S.seats.flatMap(s => s.hand); assert.equal(h.length, 18); assert.equal(new Set([...h, ...Object.values(S.solution)]).size, 21); const c = S.seats.map(s => s.hand.length); assert.ok(Math.max(...c) - Math.min(...c) <= 1); } });
test('movimiento: distancia, ocupación y no volver a la misma estancia', () => {
  const S = newGame(seats(2), seeded(3)); S.tokens.noriega = { room: 'bodega' }; S.tokens.sol = { cell: [4, 14] };
  assert.equal(reach(S, 'noriega', 12).size, 0, 'la única puerta está bloqueada');
  S.tokens.sol = { cell: [0, 7] }; const R = reach(S, 'noriega', 12); assert.ok(!R.has('bodega')); assert.ok(R.has('cocina')); assert.equal(R.get('cocina').path.length, 7);
  for (const [k, d] of R) { assert.ok(d.path.length <= 12); let p = [4, 15]; for (const q of d.path) { assert.equal(Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]), 1, k); p = q; } }
});
test('bloqueado: el turno se puede terminar', () => { const S = newGame(seats(2), seeded(3)); S.turn = 0; S.tokens.noriega = { room: 'bodega' }; S.tokens.sol = { cell: [4, 14] }; const e = act(S, 0, { t: 'roll' }); assert.ok(e.some(x => x.t === 'blocked')); assert.ok(myOptions(S, 0).includes('end')); });
test('sugerencia: mueve ficha y arma, pregunta en orden y la carta es privada', () => {
  const S = newGame(seats(4), seeded(9)); S.turn = 1; S.step = 'suggest'; S.tokens.salvatierra = { room: 'cocina' };
  S.seats[0].hand = ['rey']; S.seats[1].hand = []; S.seats[2].hand = ['sol']; S.seats[3].hand = ['cocina', 'veneno'];
  const e = act(S, 1, { t: 'suggest', char: 'rey', weapon: 'veneno' });
  assert.deepEqual(S.tokens.rey, { room: 'cocina' }); assert.equal(S.weapons.veneno, 'cocina'); assert.ok(S.summoned.rey);
  assert.deepEqual(e.map(x => x.t), ['suggest', 'cannot', 'asked']); assert.equal(S.suggestion.asking, 3); assert.deepEqual(matching(S, 3).sort(), ['cocina', 'veneno']);
  assert.throws(() => act(S, 0, { t: 'show', card: 'rey' })); assert.throws(() => act(S, 3, { t: 'show', card: 'rey' }));
  const f = act(S, 3, { t: 'show', card: 'veneno' });
  assert.equal(redact(f, [0])[0].card, null); assert.equal(redact(f, [1])[0].card, 'veneno');
  assert.equal(view(S, [0]).history[0].card, null); assert.equal(view(S, [1]).history[0].card, 'veneno');
});
test('citado por otro: puede quedarse y sugerir', () => { const S = newGame(seats(3), seeded(2)); S.turn = 0; S.tokens.noriega = { room: 'archivo' }; assert.ok(!myOptions(S, 0).includes('suggest')); S.summoned.noriega = true; assert.ok(myOptions(S, 0).includes('suggest')); });
test('acusación fallida: eliminado, pero sigue desmintiendo', () => {
  const S = newGame(seats(3), seeded(5)); const i = S.turn, s = S.solution, bad = ROOMS.find(r => r.id !== s.room).id;
  const e = act(S, i, { t: 'accuse', ...s, room: bad }); assert.ok(S.seats[i].out); assert.notEqual(S.turn, i); assert.ok(!JSON.stringify(e).includes('solution'));
  const j = S.turn; S.tokens[S.seats[j].char] = { room: 'cocina' }; S.step = 'suggest'; S.seats.forEach((q, k) => q.hand = k === i ? ['veneno'] : []); act(S, j, { t: 'suggest', char: 'sol', weapon: 'veneno' }); assert.equal(S.suggestion.asking, i);
});
test('acusación correcta gana', () => { const S = newGame(seats(3), seeded(5)); act(S, S.turn, { t: 'accuse', ...S.solution }); assert.equal(S.phase, 'over'); assert.ok(S.winner !== null); });
test('la vista no filtra secretos', () => { const S = newGame(seats(3), seeded(8)); const v = view(S, [1]); assert.equal(v.solution, undefined); assert.equal(v.seats[0].hand, undefined); assert.ok(v.seats[1].hand); });
test('400 partidas automáticas: terminan, legales y deducción sin errores', () => {
  let rounds = 0; for (let g = 0; g < 400; g++) {
    const r = seeded(g + 100), S = newGame(seats(2 + g % 5), r); let n = 0;
    while (S.phase === 'play' && n++ < 6000) { const i = S.step === 'refute' ? S.suggestion.asking : S.turn, v = view(S, [i]); act(S, i, botMove(v, i, 1, r), r);
      if (n % 25 === 0) { const d = deduce(view(S, [i]), i); for (const c of Object.keys(d.sol)) { const real = Object.values(S.solution).includes(c); if (d.sol[c] !== -1) assert.equal(d.sol[c] === 1, real); } } }
    assert.equal(S.phase, 'over', 'partida ' + g); assert.notEqual(S.winner, null); rounds += S.round; }
  console.log('rondas de media:', (rounds / 400).toFixed(1));
});
test('los niveles de los rivales se notan: el implacable gana mucho más que el despistado', () => {
  const w = [0, 0, 0]; for (let g = 0; g < 60; g++) { const r = seeded(g + 900), S = newGame(seats(4), r), L = i => (i + g) % 2 ? 2 : 0; let n = 0; while (S.phase === 'play' && n++ < 6000) { const i = S.step === 'refute' ? S.suggestion.asking : S.turn; act(S, i, botMove(view(S, [i]), i, L(i), r), r); } assert.equal(S.phase, 'over'); if (S.winner !== null) w[L(S.winner)]++; }
  assert.ok(w[2] > w[0] * 2, `implacable ${w[2]}, despistado ${w[0]}`);
});
