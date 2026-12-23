// Personajes: carga, poses procedurales y animación sobre el esqueleto.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
// Texturas por <img>: funciona también donde la política de la página impide leer blob: con fetch.
const loader = new GLTFLoader().register(p => { p.textureLoader = new T.TextureLoader(p.options.manager); return { name: 'img' }; }), V = (x, y, z) => new T.Vector3(x, y, z), D = Math.PI / 180;
const e = new T.Euler(), q = new T.Quaternion(), q2 = new T.Quaternion(), v = V(0, 0, 0);
const S2 = ['L', 'R'], sgn = { L: 1, R: -1 };
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
export const wait = ms => new Promise(r => setTimeout(r, ms));

// Complementos propios (gorra, gafas, diadema, visor, chistera, colgante)
const M = (c, r = .6, m = 0, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o });
function extras(id, P) {
  const g = new T.Group(), top = P.top, eye = P.eyeY, z = P.eyeZ, add = (geo, mat, x = 0, y = 0, zz = 0, rx = 0, ry = 0, rz = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, zz); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m; };
  const cz = z - .085, brass = M('#c9a257', .28, 1);
  if (id === 'noriega') {
    const navy = M('#16254a', .8), wh = M('#ece7da', .75);
    const c = new T.Group(); c.position.set(0, top - .045, cz); c.rotation.x = -.1; g.add(c); const a = (geo, m, y, zz = 0, rx = 0) => { const k = new T.Mesh(geo, m); k.position.set(0, y, zz); k.rotation.x = rx; k.castShadow = true; c.add(k); return k; };
    a(new T.CylinderGeometry(.112, .108, .05, 40), navy, 0).scale.z = 1.18;
    a(new T.LatheGeometry([[0, .075], [.07, .078], [.128, .06], [.138, .045], [.112, .02]].reverse().map(p => new T.Vector2(...p)), 40), wh, 0).scale.z = 1.12;
    const vis = a(new T.CylinderGeometry(.115, .125, .008, 40, 1, false, -1.05, 2.1), M('#0b0b0d', .18), -.03, .045, .28); vis.scale.z = 1.15;
    a(new T.SphereGeometry(.016, 16, 12), brass, .012, .133).scale.set(1.2, 1.2, .5);
    a(new T.TorusGeometry(.111, .004, 8, 48), brass, -.018, 0, Math.PI / 2).scale.y = 1.18;
  }
  if (id === 'salvatierra') {
    for (const s of [1, -1]) { add(new T.TorusGeometry(.0225, .0022, 8, 32), brass, s * P.eyeX, eye - .003, z + .03); const gl = add(new T.CircleGeometry(.022, 24), new T.MeshPhysicalMaterial({ color: '#fff', transparent: true, opacity: .16, roughness: .02 }), s * P.eyeX, eye - .003, z + .031); gl.castShadow = false; add(new T.CylinderGeometry(.0016, .0016, .105, 6), brass, s * (P.eyeX + .034), eye, z - .022, Math.PI / 2, 0, s * .13); }
    add(new T.CylinderGeometry(.0018, .0018, P.eyeX * 2 - .044, 6), brass, 0, eye + .001, z + .032, 0, 0, Math.PI / 2);
  }
  if (id === 'candil') {
    const band = add(new T.TorusGeometry(.1, .006, 8, 48), brass, 0, top - .055, cz + .005, Math.PI / 2 - .18); band.scale.set(1.08, 1.27, 2.4);
    const f = new T.PlaneGeometry(.055, .2, 4, 14), p = f.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / .2 + .5; p.setX(i, p.getX(i) * Math.sin(Math.PI * Math.min(1, y * .92 + .08)) ** .6); p.setZ(i, -.07 * y * y + Math.abs(p.getX(i)) * .3); } f.computeVertexNormals();
    add(f, M('#f0c987', .9, 0, { side: T.DoubleSide }), .1, top + .035, cz + .06, 0, .7, -.18); add(new T.SphereGeometry(.013, 16, 12), M('#b3151f', .1, .1), .098, top - .05, cz + .075);
  }
  if (id === 'quiroga') {
    const le = M('#3a2416', .7); const b = add(new T.TorusGeometry(.098, .008, 8, 40), le, 0, top - .05, cz + .004, Math.PI / 2 - .32); b.scale.set(1, 1.18, 1.8);
    for (const s of [1, -1]) { add(new T.CylinderGeometry(.031, .034, .03, 28), brass, s * .036, top - .028, cz + .1, Math.PI / 2 - .55); add(new T.SphereGeometry(.026, 20, 14), new T.MeshPhysicalMaterial({ color: '#28545c', roughness: .05, metalness: .3, clearcoat: 1 }), s * .036, top - .021, cz + .111).scale.z = .5; }
  }
  if (id === 'rey') {
    const c = new T.Group(); c.position.set(0, top - .035, cz); c.rotation.set(-.1, 0, -.07); g.add(c); const silk = M('#15101c', .32), a = (geo, m, y, s = 1.15) => { const k = new T.Mesh(geo, m); k.position.y = y; k.scale.z = s; k.castShadow = true; c.add(k); };
    a(new T.LatheGeometry([[0, .19], [.1, .19], [.108, .184], [.098, .09], [.103, .012], [.16, .004], [.178, .016], [.18, .01], [.16, -.004], [.1, 0]].reverse().map(p => new T.Vector2(...p)), 48), silk, 0); a(new T.CylinderGeometry(.1015, .1045, .034, 48, 1, true), M('#6b3a9a', .45), .03, 1.155);
    for (const s of [1, -1]) for (const [dy, r] of [[0, .0036], [.0022, .003]]) { const cur = new T.QuadraticBezierCurve3(V(s * .001, dy, .001), V(s * .016, dy - .002, -.002), V(s * .031, .003 + dy, -.0145)); add(new T.TubeGeometry(cur, 10, r, 6), M('#1c120d', .9), 0, eye - .0665, z + .0385); }
  }
  if (id === 'sol') { for (const s of [1, -1]) { add(new T.SphereGeometry(.009, 12, 10), brass, s * .076, eye - .062, cz + .012); add(new T.ConeGeometry(.008, .03, 8), M('#2a8f86', .15, .2), s * .076, eye - .085, cz + .012, Math.PI); } }
  return g;
}

export class Person {
  static async load(id, base = 'assets/chars/') { return new Person(id, await loader.loadAsync(`${base}${id}.glb`)); }
  constructor(id, gltf) {
    this.id = id; this.root = new T.Group(); this.body = gltf.scene; this.root.add(this.body); this.b = {}; this.off = {}; this.rest = {};
    gltf.scene.traverse(o => {
      if (o.isBone) { this.b[o.name] = o; this.rest[o.name] = o.position.clone(); }
      if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; const m = o.material; m.envMapIntensity = .8;
        if (m.name === 'eyelashes' || m.name === 'eyebrows') { o.castShadow = false; m.depthWrite = false; } if (m.name === 'eyes') m.envMapIntensity = 1.6; if (m.name === 'hair') { m.alphaToCoverage = true; } }
      if (o.userData.top) this.info = o.userData;
    });
    const I = this.info, hp = V(0, 0, 0); for (let b = this.b.head; b && b.isBone; b = b.parent) hp.add(b.position);
    this.P = { top: I.top, eyeY: I.eyeL[1], eyeZ: I.eyeL[2], eyeX: Math.abs(I.eyeL[0]) }; this.height = I.top; this.headY = hp.y;
    const x = extras(id, this.P); x.position.copy(hp).negate(); this.b.head.add(x);
    this.dir = {}; for (const s of S2) { const g = (a, b) => { const r = V(0, 0, 0); let n = this.b[b + '_' + s]; while (n !== this.b[a + '_' + s]) { r.add(n.position); n = n.parent; } return r.normalize(); };
      this.dir['ua' + s] = g('upperarm01', 'lowerarm01'); this.dir['la' + s] = g('lowerarm01', 'wrist'); this.dir['th' + s] = g('upperleg01', 'lowerleg01'); this.dir['sh' + s] = g('lowerleg01', 'foot'); }
    this.hipY = this.rest.root.y; this.t = Math.random() * 50; this.walkT = 0; this.walk = 0; this.pose = 'idle'; this.poseW = 0; this.poseT = 0; this.blink = 2; this.look = V(0, 0, 0); this.robe = id === 'sol' || id === 'candil';
    this.grip = new T.Group(); this.grip.position.copy(V(...I.handR)).sub(this.worldRest('wrist_R')); this.b.wrist_R.add(this.grip); this.pose_();
  }
  worldRest(n) { const r = V(0, 0, 0); for (let b = this.b[n]; b && b.isBone; b = b.parent) r.add(this.rest[b.name]); return r; }
  rot(n, x, y = 0, z = 0) { this.b[n]?.quaternion.setFromEuler(e.set(x, y, z)); }
  limb(up, lo, ku, kl, s, du, dl) { // orienta dos huesos encadenados hacia direcciones dadas en el espacio del padre
    q.setFromUnitVectors(this.dir[ku + s], du.normalize()); this.b[up + '_' + s].quaternion.copy(q);
    q2.copy(q).invert(); v.copy(dl).normalize().applyQuaternion(q2); this.b[lo + '_' + s].quaternion.setFromUnitVectors(this.dir[kl + s], v);
  }
  play(pose) { if (this.pose !== pose) { this.prev = this.pose; this.pose = pose; this.poseT = 0; } }
  /** Calcula todos los huesos para el instante actual. */
  pose_() {
    const t = this.t, w = this.walk, ph = this.walkT, k = ease(this.poseT / .5), p = this.pose, br = Math.sin(t * 1.5), sway = Math.sin(t * .55);
    const st = (this.robe ? .55 : 1) * w; const arm = {}; let hx = .02 * br * .4, hy = this.look.y + .1 * Math.sin(t * .37) * (1 - w), hz = .02 * sway, sx = .02 + .012 * br, sy = 0, fall = 0, curl = .32;
    const f = Math.sin(ph); // brazos en reposo o al andar
    for (const s of S2) { const m = sgn[s], a = -f * m * .55 * st; arm[s] = [V(m * .15, -1, Math.sin(a) * .95 + .02), V(m * .05, -1, Math.sin(a) * .95 + .22 + .3 * w)]; }
    const to = (s, u, l, kk = k) => { arm[s][0].lerp(u.normalize(), kk); arm[s][1].lerp(l.normalize(), kk); };
    if (p === 'point') { to('R', V(-.22, .02 + .02 * br, 1), V(-.06, .06, 1)); sx += .06 * k; sy = .25 * k; curl = .9; }
    if (p === 'think') { to('R', V(-.1, -1, .42), V(.42, .72, .72)); to('L', V(.1, -1, .25), V(-.95, -.02, .5)); hx += .1 * k; hz += .08 * k; }
    if (p === 'talk') { const g = Math.sin(t * 3.1), h = Math.sin(t * 2.3 + 1); to('R', V(-.25, -1, .3 + .1 * h), V(-.3, .15 + .35 * g, 1)); to('L', V(.25, -1, .25), V(.35, .05 + .3 * h, 1)); hx += .05 * Math.sin(t * 4); }
    if (p === 'shock') { to('R', V(-.35, -.75, .7), V(.35, .85, .35)); to('L', V(.35, -.75, .7), V(-.35, .85, .35)); sx -= .14 * k; hx -= .1 * k; }
    if (p === 'crossed') { to('R', V(-.15, -1, .32), V(.95, .06, .42)); to('L', V(.15, -1, .3), V(-.95, .16, .5)); hz += .05; }
    if (p === 'raise') { const a = ease(this.poseT / .7); to('R', V(-.3, .75, -.15), V(-.05, 1, -.35), a); to('L', V(.3, -.7, .6), V(-.1, -.2, 1), a); sx -= .12 * a; sy = -.3 * a; curl = 1.25; }
    if (p === 'strike') { const a = ease(this.poseT / .16); to('R', V(-.3, .75, -.15).lerp(V(-.05, -.35, 1), a), V(-.05, 1, -.35).lerp(V(.1, -.75, .8), a), 1); to('L', V(.3, -.9, -.2), V(.1, -.7, .5), 1); sx += mix(-.12, .42, a); sy = mix(-.3, .35, a); curl = 1.25; }
    if (p === 'cheer') { const g = Math.abs(Math.sin(t * 5)) * .12; to('R', V(-.45, .9, .1), V(-.1, 1, .1 + g)); to('L', V(.45, .9, .1), V(.1, 1, .1 + g)); sx -= .08; hx -= .15; curl = 1.2; }
    if (p === 'defeat') { sx += .28 * k; hx += .5 * k; }
    // Muerte: sobresalto, rodillas y desplome de espaldas
    let kn = 0, lie = 0, stag = 0;
    if (p === 'die' || p === 'dead') { const u = p === 'dead' ? 9 : this.poseT; stag = ease(u / .5) * (1 - ease((u - 1.1) / .6)); kn = ease((u - .7) / .7) * (1 - .82 * ease((u - 1.5) / .6)); const x = Math.min(1, Math.max(0, (u - 1.15) / .75)); lie = x * x * (x > .999 ? 1 : 1.0); 
      const grab = ease(u / .35) * (1 - ease((u - 1.5) / .5)), lay = ease((u - 1.45) / .6);
      to('R', V(-.1, -.8, .6), V(.5, .6, .75), grab); to('L', V(.15, -.9, .45), V(-.45, .5, .8), grab); to('R', V(-1, -.22, -.08), V(-.62, .72, -.1), lay); to('L', V(1, -.75, -.06), V(.95, -.2, -.02), lay);
      sx += .3 * stag - .06 * lie; hx += .25 * stag - .12 * lie; hy = mix(hy, .75, lay); hz = mix(hz, .1, lay); curl = .55; fall = lie; }
    this.rot('spine05', sx * .4, sy * .3 + f * .05 * st, sway * .012); this.rot('spine03', sx * .35, sy * .35 - f * .06 * st, 0); this.rot('spine01', sx * .35, sy * .35 - f * .05 * st, -sway * .012);
    this.rot('neck01', hx * .4 - sx * .25 + this.look.x * .4, hy * .4, hz * .4); this.rot('head', hx * .6 - sx * .25 + this.look.x * .6, hy * .6, hz * .6);
    this.rot('jaw', p === 'talk' ? .05 + .06 * Math.abs(Math.sin(t * 7) * Math.sin(t * 2.3)) : (p === 'die' || p === 'dead') ? .16 * k : p === 'shock' ? .16 * k : 0);
    const bl = (p === 'dead') ? .35 : this.blinkA || 0; for (const s of S2) { this.rot('orbicularis03_' + s, bl * .62); this.b['eye_' + s]?.rotation.set(this.look.x * .2, this.look.y * .25 + (lie ? .3 : .06 * Math.sin(t * .8)), 0); }
    for (const s of S2) {
      const m = sgn[s]; this.limb('upperarm01', 'lowerarm01', 'ua', 'la', s, arm[s][0], arm[s][1]);
      const c = (s === 'L' && p !== 'cheer') ? Math.min(curl, .5) : curl; for (let i = 2; i < 6; i++) { const pt = p === 'point' && s === 'R' && i === 2 ? .1 : 1; this.rot(`finger${i}-1_${s}`, 0, 0, -m * c * pt * (.75 + i * .06)); this.rot(`finger${i}-2_${s}`, 0, 0, -m * c * 1.1 * pt); } this.rot(`finger1-1_${s}`, .15, -m * .2 * c, 0);
      const a = f * m * .5 * st, kb = Math.max(0, Math.cos(ph) * m) * .85 * st + .04; // paso: muslo y rodilla
      let th = V(m * .035, -1, Math.sin(a)), ka = kb - a * .9; if (kn || lie) { const L = s === 'L' ? .5 : .16; th = V(m * (.05 + .14 * lie), -1, kn * .9 + lie * L * .7); ka = kn * 1.5 + lie * L * 1.4; }
      const sh = V(th.x * .6, -Math.cos(ka - a * .1), -Math.sin(ka) + (kn || lie ? kn * .5 + lie * .2 : a * .25)); this.limb('upperleg01', 'lowerleg01', 'th', 'sh', s, th, sh);
      this.rot('foot_' + s, lie ? .55 * lie : Math.max(-.35, Math.min(.5, kb * .55 - a * .55)), 0, 0); if (lie) this.b['foot_' + s].rotation.z = -m * .35 * lie;
    }
    const r = this.b.root; r.position.copy(this.rest.root); r.position.y += -Math.abs(f) * .028 * st + .01 * st - kn * .36 * (1 - fall); r.position.x += sway * .012 * (1 - w); r.quaternion.identity();
    // Caída hacia atrás alrededor de los talones
    this.body.rotation.x = -fall * Math.PI / 2; this.body.position.y = fall * .115; this.body.position.z = fall * this.height * .45 - stag * .1;
  }
  update(dt) {
    this.t += dt; this.poseT += dt; this.walk += ((this.moving ? 1 : 0) - this.walk) * Math.min(1, dt * 8); this.walkT += dt * this.walk * 7.2;
    this.blink -= dt; this.blinkA = this.blink < .16 ? Math.sin(Math.max(0, this.blink) / .16 * Math.PI) : 0; if (this.blink <= 0) this.blink = 2 + Math.random() * 4;
    if (this.faceTo !== undefined) { let d = this.faceTo - this.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); this.root.rotation.y += d * Math.min(1, dt * 9); }
    this.pose_();
  }
  face(x, z) { this.faceTo = Math.atan2(x - this.root.position.x, z - this.root.position.z); }
}
