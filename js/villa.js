// La villa: suelos, muros, puertas, patio del reloj, jardín, lluvia y luces.
import * as T from 'three';
import { makeMaterials, rand as R } from './materials.js';
import { Builder, F, room, box, cyl, sph, tor, lathe, weapon } from './props.js';
import { ROOMS, PATIO, W, H, WEAPONS, byId } from './data.js';
export const wx = x => x + .5 - W / 2, wz = y => y + .5 - H / 2;
export const center = r => [r.x + r.w / 2 - W / 2, r.y + r.h / 2 - H / 2];
export const PLINTH = { r: 2.25, h: .17 };
const FLOOR = { observatorio: 'f_obs', musica: 'f_mus', dormitorio: 'f_dor', archivo: 'f_arc', taller: 'f_tal', bodega: 'f_bod', cocina: 'f_coc', termas: 'f_ter', capilla: 'f_cap' };
const GLOW = { observatorio: '#ffbe78', musica: '#ffb066', dormitorio: '#ffc98a', archivo: '#ffb870', taller: '#ffc27a', bodega: '#ff9a4a', cocina: '#ffb469', termas: '#a8f0e4', capilla: '#ffb87e' };
/** Seis sitios de pie por estancia, en la mitad delantera despejada. */
export const spot = (id, i) => { const r = byId[id], [cx, cz] = center(r); return [cx + [-.55, .75, -1.6, 1.75, .1, 1.2][i % 6] * (r.w > 6 ? 1 : .82), cz + (r.h > 5 ? [1.0, 1.15, 1.35, 1.75, 2.15, 2.2] : [.95, 1.05, 1.45, 1.35, 1.75, 1.8])[i % 6]]; };
export const evidence = id => { const r = byId[id], [cx, cz] = center(r); return [cx + .1, cz - .12]; };

function dial() { // esfera del reloj del patio, dibujada a mano
  const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), o = n / 2; g.fillStyle = '#cfc6b2'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${R() < .5 ? '90,84,72' : '240,234,220'},${R() * .07})`; g.beginPath(); g.arc(R() * n, R() * n, R() * 26, 0, 7); g.fill(); }
  g.translate(o, o); g.strokeStyle = '#2b2620'; const ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }; ring(498, 14); ring(470, 4); ring(438, 3); ring(318, 5); ring(118, 4); ring(96, 2);
  for (let i = 0; i < 60; i++) { g.save(); g.rotate(i * Math.PI / 30); g.fillStyle = '#2b2620'; g.fillRect(-(i % 5 ? 2 : 6), -470, i % 5 ? 4 : 12, 32); g.restore(); }
  g.font = '700 92px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#231d17'; ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => { g.save(); g.rotate(i * Math.PI / 6); g.translate(0, -378); g.scale(.86, 1.12); g.fillText(t, 0, 4); g.restore(); });
  for (let i = 0; i < 16; i++) { g.save(); g.rotate(i * Math.PI / 8); g.fillStyle = i % 2 ? '#8a3b2a' : '#1f4a44'; g.beginPath(); g.moveTo(0, -304); g.lineTo(i % 2 ? 22 : 40, -130); g.lineTo(0, -108); g.lineTo(i % 2 ? -22 : -40, -130); g.fill(); g.restore(); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const d = g.getImageData(0, 0, n, n).data; return { t, dark: (u, v) => { const i = ((v * n | 0) * n + (u * n | 0)) * 4; return d[i] < 90 ? 1 : 0; } };
}

/** Jardín: paseo de grava, setos recortados y farolas encendidas. */
function garden(b, g, low) {
  const X = W / 2, Z = H / 2, y = -.7, G = b.at(0, y, 0), path = new T.Shape(); path.moveTo(-X - 2.5, -Z - 2.5); path.lineTo(X + 2.5, -Z - 2.5); path.lineTo(X + 2.5, Z + 2.5); path.lineTo(-X - 2.5, Z + 2.5); const p = new T.ShapeGeometry(path); p.rotateX(-Math.PI / 2); p.translate(0, .02, 0); G.add('stone', p, 0, 0, 0, '#8d8672');
  const hedge = (x, z, w, d) => { G.add('stone', box(w, .75, d, .12), x, .38, z, '#3b5630'); G.add('stone', box(w - .12, .14, d - .12, .06), x, .78, z, '#4c6a3b'); };
  for (const s of [-1, 1]) { for (const t of [-1, 1]) { hedge(t * (X / 2 + 1.6), s * (Z + 3), X - 1.4, .7); hedge(s * (X + 3), t * (Z / 2 + 1.6), .7, Z - 1.4); G.add('stone', sph(.62), s * (X + 3), .75, t * (Z + 3), '#4c6a3b'); } }
  const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'), r = q.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, 'rgba(255,190,110,.75)'); r.addColorStop(.35, 'rgba(255,160,80,.28)'); r.addColorStop(1, 'rgba(255,150,70,0)'); q.fillStyle = r; q.fillRect(0, 0, 128, 128); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const L = []; for (const x of [-1.05, -.36, .36, 1.05]) for (const s of [-1, 1]) L.push([x * (X + 1.4) / 1.05, s * (Z + 1.7)]); for (const s of [-1, 1]) L.push([s * (X + 1.7), 0]);
  const pool = new T.InstancedMesh(new T.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: .55 }), L.length), o = new T.Object3D();
  L.forEach(([x, z], i) => { G.add('iron', cyl(.035, .05, 1.25, 10), x, .62, z); G.add('iron', cyl(.12, .15, .1, 12), x, .05, z); G.add('glow', sph(.13), x, 1.38, z, '#ffc06a'); G.add('iron', new T.ConeGeometry(.19, .14, 8), x, 1.56, z); o.position.set(x, y + .05, z); o.updateMatrix(); pool.setMatrixAt(i, o.matrix); }); g.add(pool);
}

export function buildVilla(low) {
  const g = new T.Group(), M = makeMaterials(low), b = new Builder(M); b.uv = 1.4; const P = Math.PI;
  const floor = (k, x, y, w, h) => { const p = new T.PlaneGeometry(w, h); p.rotateX(-P / 2); b.at(x + w / 2 - W / 2, 0, y + h / 2 - H / 2).add(k, p); };
  // Pasillo: un único mármol ajedrezado con una losa por casilla
  { const p = new T.PlaneGeometry(W, H); p.rotateX(-P / 2); const u = p.attributes.uv, q = p.attributes.position; const m = new T.Mesh(p, M.f_hall); for (let i = 0; i < 4; i++) u.setXY(i, (q.getX(i) + W / 2) / 2, (q.getZ(i) + H / 2) / 2); m.position.y = -.004; m.receiveShadow = true; g.add(m); }
  for (const r of ROOMS) floor(FLOOR[r.id], r.x, r.y, r.w, r.h); floor('f_patio', PATIO.x, PATIO.y, PATIO.w, PATIO.h);
  // Muros
  const TH = .14, LO = 1.22, HI = 2.65; const wall = (r, k, side) => {
    const n = side < 2 ? r.w : r.h, outer = side === 0 && r.y === 0, h = outer ? HI : LO, D = (r.doors || []).filter(([, , ix, iy]) => side === 0 ? iy === r.y && !(r.doors.some(d => d[2] === ix && d[3] === iy && d[1] === iy)) : side === 1 ? iy === r.y + r.h - 1 : side === 2 ? ix === r.x : ix === r.x + r.w - 1).filter(([ox, oy, ix, iy]) => side === 0 ? oy < iy : side === 1 ? oy > iy : side === 2 ? ox < ix : ox > ix).map(d => side < 2 ? d[2] - r.x : d[3] - r.y);
    const [cx, cz] = center(r), base = side === 0 ? b.at(cx, 0, cz - r.h / 2 + TH / 2) : side === 1 ? b.at(cx, 0, cz + r.h / 2 - TH / 2, P) : side === 2 ? b.at(cx - r.w / 2 + TH / 2, 0, cz, P / 2) : b.at(cx + r.w / 2 - TH / 2, 0, cz, -P / 2);
    const flip = side === 1 || side === 2; const run = (a, z) => { if (z - a < .02) return; let x = (a + z) / 2 - n / 2; if (flip) x = -x; const w = z - a;
      base.add(k, new T.BoxGeometry(w, h, TH * .5), x, h / 2, TH * .22); base.add('w_out', new T.BoxGeometry(w, h, TH * .5), x, h / 2, -TH * .25); base.add('wood', box(w, .07, TH + .06, .015), x, h, 0, '#4a2c1a');
      if (!['w_bod', 'w_ter', 'w_cap', 'w_coc', 'w_tal'].includes(k)) { base.add('wood', box(w, .5, .03, .004), x, .25, TH / 2, '#5c3820'); base.add('wood', box(w, .035, .055, .01), x, .51, TH / 2, '#6b4226'); for (let i = .25; i < w - .1; i += .5) base.add('wood', box(.36, .3, .015, .006), x - w / 2 + i, .27, TH / 2 + .018, '#6b4226'); } else base.add('stone', box(w, .13, .04), x, .065, TH / 2, '#5b554b'); };
    let a = 0; for (const d of D.sort((p, q) => p - q)) { run(a, d + .06); a = d + .94; let x = d + .5 - n / 2; if (flip) x = -x; for (const s of [-1, 1]) base.add('wood', box(.1, 2.12, TH + .08, .015), x + s * .47, 1.06, 0, '#4a2c1a'); base.add('wood', box(1.12, .13, TH + .12, .02), x, 2.14, 0, '#4a2c1a'); base.add('brass', box(.8, .02, TH + .02, .004), x, .005, 0); base.add('wood', box(.045, 1.98, .84, .01), x + .43, 1.0, .5, '#7a4a2a', 0, -.12); base.add('brass', sph(.028), x + .37, 1.0, .84); }
    run(a, n);
  };
  for (const r of ROOMS) for (let s = 0; s < 4; s++) wall(r, 'w_' + r.id.slice(0, 3), s);
  // Ventanas altas en la fachada norte
  for (const [x, c] of [[1.6, '#3b5b86'], [12.0, '#3b5b86'], [15.4, '#3b5b86'], [21.0, '#3b5b86'], [25.7, '#3b5b86']]) { const w = b.at(x + .5 - W / 2, 1.62, -H / 2 + .155); w.add('glow', new T.BoxGeometry(.72, 1.25, .03), 0, 0, 0, c); w.add('wood', box(.86, .07, .09), 0, .66, .02, '#3a2416'); w.add('wood', box(.9, .06, .14), 0, -.66, .04, '#3a2416'); for (const s of [-.4, 0, .4]) w.add('wood', box(.05, 1.3, .07), s, 0, .02, '#3a2416'); w.add('wood', box(.8, .04, .06), 0, .15, .02, '#3a2416'); }
  for (const r of ROOMS) { const [cx, cz] = center(r), at = b.at(cx, 0, cz); room(r.id, at, r.w, r.h); const [ex, ez] = evidence(r.id), e = b.at(ex, 0, ez); // mesa de pruebas
    e.add('wood', lathe([[0, .69], [.42, .69], [.44, .7], [.44, .73], [0, .73]], 40), 0, 0, 0, '#4a2c1a', 0, 0, 0, [1.25, 1, .72]); e.add('fabric', lathe([[0, .735], [.4, .735], [.4, .73]], 40), 0, 0, 0, '#28302c', 0, 0, 0, [1.25, 1, .72]); e.add('wood', lathe([[.2, 0], [.2, .03], [.05, .08], [.035, .3], [.06, .42], [.04, .6], [.14, .69]], 22), 0, 0, 0, '#4a2c1a'); }
  // Pasadizos secretos: trampilla con anillo
  const traps = {}; for (const r of ROOMS) if (r.passage) { const x = r.x === 0 ? r.x + .75 : r.x + r.w - .75, y = r.y === 0 ? r.y + r.h - .75 : r.y + r.h - .75, t = b.at(x - W / 2, 0, y - H / 2); t.add('iron', box(.82, .03, .82), 0, .012, 0); t.add('wood', box(.72, .04, .72), 0, .02, 0, '#3a2416'); for (const s of [-.18, 0, .18]) t.add('iron', box(.02, .012, .72, .002), s, .042, 0); t.add('brass', tor(.06, .011, 8, 24), 0, .055, .2, '#fff', P / 2 - .3); traps[r.id] = [x - W / 2, y - H / 2]; }
  // Patio
  const [pc, pz] = center(PATIO), p = b.at(pc, 0, pz), D = dial(), pl = new T.Mesh(new T.CircleGeometry(PLINTH.r, 96), new T.MeshStandardMaterial({ map: D.t, color: '#b9b2a4', roughness: .3 })); pl.rotation.x = -P / 2; pl.position.set(pc, PLINTH.h, pz); pl.receiveShadow = true; g.add(pl);
  p.add('marble', lathe([[PLINTH.r - .02, PLINTH.h], [PLINTH.r + .02, PLINTH.h - .015], [PLINTH.r + .04, PLINTH.h - .05], [PLINTH.r + .02, .04], [PLINTH.r + .08, .02], [PLINTH.r + .08, 0]], 96)); 
  for (const [x, z] of [[-3.1, -2.1], [3.1, -2.1], [-3.1, 2.1], [3.1, 2.1]]) F.column(p.at(x, 0, z), 2.3, .15); for (const [x, z] of [[-1.2, -2.15], [1.2, -2.15], [-3.05, 0], [3.05, 0]]) F.plant(p.at(x, 0, z), .95);
  const E = [[-3.42, -2.42, 6.84, 0], [-3.42, 2.42, 6.84, 0], [-3.42, -2.42, 4.84, 1], [3.42, -2.42, 4.84, 1]]; for (const [x, z, l, v] of E) { const q = v ? p.at(x, 0, z + l / 2, P / 2) : p.at(x + l / 2, 0, z); q.add('stone', box(l + .1, .1, .16), 0, .05, 0, '#8b8475'); q.add('marble', box(l + .16, .06, .17), 0, .66, 0); for (let i = .15; i < l; i += .3) q.add('marble', lathe([[.03, .1], [.045, .14], [.02, .2], [.05, .36], [.022, .52], [.045, .58], [.03, .63]], 12), i - l / 2, 0, 0); }
  const hands = new T.Group(); hands.position.set(pc, PLINTH.h + .012, pz); for (const [l, w] of [[1.95, .05], [1.35, .075]]) { const s = new T.Shape(); s.moveTo(-w * .5, .25); s.lineTo(-w, 0); s.lineTo(-w * .4, -l * .8); s.lineTo(0, -l); s.lineTo(w * .4, -l * .8); s.lineTo(w, 0); s.lineTo(w * .5, .25); const e = new T.ExtrudeGeometry(s, { depth: .018, bevelEnabled: true, bevelSize: .006, bevelThickness: .006 }); e.rotateX(P / 2); const m = new T.Mesh(e, M.brass); m.castShadow = true; hands.add(m); } const hub = new T.Mesh(sph(.1), M.brass); hub.scale.y = .45; hands.add(hub); g.add(hands);
  // Zócalo de la maqueta y jardín
  b.add('w_out', new T.BoxGeometry(W + .5, .7, H + .5), 0, -.37, 0); b.add('stone', box(W + .7, .12, H + .7), 0, -.08, 0, '#6f695d');
  const gr = new T.Mesh(new T.CircleGeometry(80, 48), new T.MeshStandardMaterial({ color: '#2c3d2a', roughness: .9, normalMap: M.stone.normalMap })); { const u = gr.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 40, u.getY(i) * 40); } gr.rotation.x = -P / 2; gr.position.y = -.7; gr.receiveShadow = true; g.add(gr);
  garden(b, g, low);
  const tree = lathe([[0, 0], [.34, .12], [.66, .5], [.82, 1.1], [.84, 1.8], [.74, 2.6], [.6, 3.4], [.42, 4.2], [.2, 5], [0, 5.6]].flatMap(([r, y], i, a) => { const n = a[i + 1]; return n && !low ? [[r, y], [(r + n[0]) / 2 + .02, (y + n[1]) / 2]] : [[r, y]]; }), low ? 14 : 30);
  { const q = tree.attributes.position, col = new Float32Array(q.count * 3); for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), a = Math.atan2(z, x), n = Math.sin(a * 7 + y * 2.3) * .5 + Math.sin(a * 13 - y * 5.1) * .3 + Math.sin(a * 4 + y * 11) * .35, k = 1 + n * .13; q.setXYZ(i, x * k, y + n * .07, z * k); const c = .55 + n * .35; col.set([c * .8, c, c * .82], i * 3); } tree.setAttribute('color', new T.BufferAttribute(col, 3)); tree.computeVertexNormals(); }
  const cy = new T.InstancedMesh(tree, new T.MeshStandardMaterial({ color: '#4a6b48', roughness: .95, vertexColors: true }), 46), o = new T.Object3D(); for (let i = 0; i < 46; i++) { const a = i / 46 * 2 * P + R() * .1, k = 1.1 + R() * .5; o.position.set(Math.cos(a) * W * .72 * k, -.7, Math.sin(a) * H * .82 * k); if (o.position.z > H * .55) o.position.z += 7; o.scale.setScalar(.7 + R() * .7); o.rotation.y = R() * 6; o.updateMatrix(); cy.setMatrixAt(i, o.matrix); } cy.castShadow = !low; g.add(cy);
  b.build(g);
  // Lluvia (solo cae en el patio y en el jardín)
  const RN = low ? 500 : 1500, rg = new T.BufferGeometry(), rp = new Float32Array(RN * 6), rs = []; for (let i = 0; i < RN; i++) { const yard = i < RN * .22; let x, z; if (yard) { x = pc + (R() - .5) * PATIO.w; z = pz + (R() - .5) * PATIO.h; } else do { x = (R() - .5) * 52; z = (R() - .5) * 44; } while (Math.abs(x) < W / 2 + .3 && Math.abs(z) < H / 2 + .3); rs.push([x, R() * 12, z, 11 + R() * 5]); } rg.setAttribute('position', new T.BufferAttribute(rp, 3)); const rain = new T.LineSegments(rg, new T.LineBasicMaterial({ color: '#a9c4d6', transparent: true, opacity: .2, depthWrite: false })); rain.frustumCulled = false; g.add(rain);
  const tick = dt => { for (let i = 0; i < RN; i++) { const r = rs[i]; r[1] -= r[3] * dt; if (r[1] < 0) r[1] = 9 + R() * 3; rp.set([r[0], r[1], r[2], r[0] + .02, r[1] + .32, r[2]], i * 6); } rg.attributes.position.needsUpdate = true; };
  // Armas
  const weapons = {}; for (const w of WEAPONS) { const h = new T.Group(), m = weapon(w.id, M); h.add(m); h.userData.model = m; weapons[w.id] = h; g.add(h); }
  // Luces interiores
  const lamps = []; if (!low) for (const r of ROOMS) { const [x, z] = center(r), l = new T.PointLight(GLOW[r.id], 15, 8.5, 1.8); l.position.set(x, 2.5, z - .1); l.userData.i = 15; g.add(l); lamps.push(l); }
  const terrain = (x, z) => { const d = Math.hypot(x, z), e = Math.min(1, Math.max(0, (PLINTH.r - d) / .05 + .5)); const u = x / PLINTH.r / 2 + .5, v = z / PLINTH.r / 2 + .5; return PLINTH.h * e * e * (3 - 2 * e) - (d < PLINTH.r - .05 && D.dark(u, v) ? .0035 : 0); };
  return { g, M, tick, weapons, lamps, traps, terrain, patio: [pc, pz], hands, GLOW };
}
/** Coloca un arma en la mesa de pruebas de una estancia (k = hueco). */
export function placeWeapon(h, id, roomId, k) { const [x, z] = evidence(roomId), s = { abrecartas: 1.7, veneno: 1.8, atizador: .85, pendulo: 1, ballesta: .95, busto: 1.35 }[id]; h.position.set(x + [0, -.3, .3, -.15, .15, 0][k % 6], id === 'veneno' || id === 'busto' ? .735 + (id === 'busto' ? .1 : .05) * s : .775, z + [.06, -.05, -.05, .16, .16, -.18][k % 6]); const m = h.userData.model; m.scale.setScalar(s); m.rotation.set(id === 'veneno' || id === 'busto' ? 0 : -Math.PI / 2, 0, 0); h.rotation.set(0, id === 'busto' ? .3 : id === 'veneno' ? -.2 : 1.1 - k * .5, 0); if (m.rotation.x) m.position.set(0, 0, .3 * s * (id === 'abrecartas' ? .3 : .7)); else m.position.set(0, 0, 0); }
