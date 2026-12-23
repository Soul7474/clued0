// Escenario 3D: cámara, luces, animación de sucesos y cinemáticas.
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Person, wait } from './people.js';
import { buildVilla, placeWeapon, wx, wz, spot, evidence, center, PLINTH } from './villa.js';
import { Blood } from './blood.js';
import { CHARS, WEAPONS, ROOMS, W, H, byId, isHall, roomAt, key } from './data.js';
const V = (x, y, z) => new T.Vector3(x, y, z), ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t), hypot = Math.hypot;

export class Stage {
  constructor(canvas, { low = false, sound = () => { }, still = false } = {}) {
    this.low = low; this.sound = sound; this.still = still; const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = low ? T.PCFShadowMap : T.PCFSoftShadowMap; r.autoClear = true;
    this.maxDpr = Math.min(devicePixelRatio || 1, low ? 1.5 : 2); this.dpr = this.maxDpr;
    const s = this.s = new T.Scene(); this.bg = new T.Color('#0a1318'); s.background = this.bg; s.fog = new T.Fog('#0a1318', 62, 130); s.environment = new T.PMREMGenerator(r).fromScene(new RoomEnvironment(), .04).texture; s.environmentIntensity = low ? .5 : .3;
    this.cam = new T.PerspectiveCamera(38, 1, .15, 140); this.tw = new Set(); this.people = {}; this.slots = {}; this.clock = new T.Clock(); this.ray = new T.Raycaster();
    this.view = { t: V(0, 0, .6), d: 34, az: 0, pol: .72 }; this.cur = { p: V(0, 22, 24), t: V(0, 0, 0) }; this.mode = 'over'; this.cine = null; this.speed = 1; this.inset = [0, 0, 0, 0]; this.fps = []; this.t = 0; this.flash = 0; this.nextBolt = 14;
    this.controls(canvas); addEventListener('resize', () => this.resize());
  }
  async load(progress = () => { }) {
    const { s, low } = this; progress(.05); await wait(20); this.v = buildVilla(low); s.add(this.v.g); progress(.35);
    const m = this.moon = new T.DirectionalLight('#a9c6ea', low ? 2 : 1.7); m.position.set(-9, 18, 10); m.castShadow = true; Object.assign(m.shadow.camera, { left: -17, right: 17, top: 15, bottom: -15, near: 1, far: 48 }); m.shadow.mapSize.setScalar(low ? 1536 : 4096); m.shadow.bias = -.0004; m.shadow.normalBias = .03; s.add(m); this.hemi = new T.HemisphereLight('#8fb0d8', '#5a3c22', low ? .9 : .28); s.add(this.hemi);
    this.key = new T.SpotLight('#ffdfb0', 0, 14, .62, .7, 1.4); this.key.position.set(0, 6, 4); s.add(this.key, this.key.target); const pl = this.patioL = new T.SpotLight('#cfe0f2', low ? 16 : 20, 13, .5, .6, 1.5); pl.position.set(-1.5, 7.5, 3.6); pl.target.position.set(...[this.v.patio[0], 0, this.v.patio[1]]); s.add(pl, pl.target);
    if (low) { this.near = [0, 1, 2].map(() => { const l = new T.PointLight('#ffbe78', 14, 8.5, 1.8); s.add(l); return l; }); }
    const [px, pz] = this.v.patio, b = this.blood = new Blood(this.v.terrain, 6.6, 4.7, low ? .062 : .045); b.group.position.set(px, 0, pz); s.add(b.group);
    this.makeUI3D(); this.makeDice(); let n = 0; await Promise.all([...CHARS.map(c => c.id), 'umbria'].map(async id => { const p = await Person.load(id); this.people[id] = p; s.add(p.root); progress(.35 + .6 * ++n / 7); }));
    this.victim = this.people.umbria; this.corpse(); this.resize(); progress(1);
  }
  corpse(flow = true) { const v = this.victim, [x, z] = this.v.patio; v.root.position.set(x + .1, PLINTH.h, z + .1); v.root.rotation.y = v.faceTo = .62; v.play('dead'); v.poseT = 9; if (flow) { this.blood.reset(); this.blood.source(-.42, .02, .55, 26, .09); this.blood.source(-.1, -.42, .3, 18, .03); } }
  resize() {
    const c = this.r.domElement, w = innerWidth, h = innerHeight; this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false); c.style.width = '100%'; c.style.height = '100%'; this.portrait = w - this.inset[1] - this.inset[3] < (h - this.inset[0] - this.inset[2]) * .95; this.offset();
    if (!this.low && !this.noPost) { this.comp?.dispose(); const rt = new T.WebGLRenderTarget(w * this.dpr, h * this.dpr, { type: T.HalfFloatType, samples: 4 }), k = this.comp = new EffectComposer(this.r, rt); k.setPixelRatio(this.dpr); k.setSize(w, h); k.addPass(new RenderPass(this.s, this.cam)); if (!this.noAO) { const ao = new GTAOPass(this.s, this.cam, w, h); ao.updateGtaoMaterial({ radius: .45, distanceExponent: 1.6, thickness: 1, scale: 1.25, samples: 12, screenSpaceRadius: false }); ao.blendIntensity = .85; k.addPass(ao); } k.addPass(new UnrealBloomPass(new T.Vector2(w / 2, h / 2), .32, .6, .86)); k.addPass(new OutputPass()); } else this.comp = null;
    if (this.dcam) { this.dcam.aspect = w / h; this.dcam.updateProjectionMatrix(); } if (this.mode === 'over') this.overview();
  }
  /** Zona tapada por la interfaz: arriba, derecha, abajo, izquierda (px). */
  setInset(t, r, b, l) { if (this.inset.join() === [t, r, b, l].join()) return; this.inset = [t, r, b, l]; const w = innerWidth, h = innerHeight; this.portrait = w - r - l < (h - t - b) * .95; this.offset(); if (this.mode === 'over') this.overview(); }
  offset() { const w = innerWidth, h = innerHeight, [t, r, b, l] = this.inset; this.cam.aspect = w / h; this.cam.setViewOffset(w, h, (r - l) / 2, (b - t) / 2, w, h); this.cam.updateProjectionMatrix(); }
  overview() {
    this.mode = 'over'; const [t, r, b, l] = this.inset, w = Math.max(200, innerWidth - r - l), h = Math.max(200, innerHeight - t - b), f = Math.tan(this.cam.fov * Math.PI / 360) / innerHeight * 2, p = this.portrait; const A = p ? H + 1.6 : W + 2, B = p ? W * .93 : H * .9; this.view = { t: p ? V(.5, 0, 0) : V(0, 0, .7), az: p ? Math.PI / 2 : 0, pol: p ? .5 : .68, d: Math.max(A / (w * f), B / (h * f)) + (p ? 3 : 2.5) };
  }
  follow(id) { this.mode = 'follow'; this.fid = id; this.view.d = this.portrait ? 15 : 13; this.view.pol = .86; }
  controls(c) {
    const P = new Map(); let moved = 0, pinch = 0; c.style.touchAction = 'none';
    c.addEventListener('pointerdown', e => { P.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; pinch = 0; c.setPointerCapture?.(e.pointerId); });
    c.addEventListener('pointermove', e => { const o = P.get(e.pointerId); if (!o) { this.hover(e.clientX, e.clientY); return; } const dx = e.clientX - o[0], dy = e.clientY - o[1]; moved += Math.abs(dx) + Math.abs(dy); if (this.cine) { P.set(e.pointerId, [e.clientX, e.clientY]); return; }
      if (P.size === 2) { const [a, b] = [...P.entries()].map(([id, p]) => id === e.pointerId ? [e.clientX, e.clientY] : p), d = hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.zoom(pinch / d); pinch = d; this.pan(dx / 2, dy / 2); }
      else if (moved > 6) { if (e.buttons === 2 || e.shiftKey || e.pointerType === 'touch') this.pan(dx, dy); else { this.free(); this.view.az -= dx * .005; this.view.pol = T.MathUtils.clamp(this.view.pol - dy * .004, .12, 1.32); } } P.set(e.pointerId, [e.clientX, e.clientY]); });
    const up = e => { if (P.delete(e.pointerId) && moved < 9 && e.type === 'pointerup') this.tap(e.clientX, e.clientY); }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', e => { e.preventDefault(); if (!this.cine) this.zoom(1 + Math.sign(e.deltaY) * .1); }, { passive: false }); c.addEventListener('contextmenu', e => e.preventDefault());
  }
  free() { if (this.mode === 'follow') this.view.t.copy(this.people[this.fid].root.position); this.mode = 'free'; }
  zoom(k) { if (this.mode === 'over') this.mode = 'free'; this.view.d = T.MathUtils.clamp(this.view.d * k, 5, 60); }
  pan(dx, dy) { this.free(); const k = this.view.d * .0011, a = this.view.az; this.view.t.x -= (dx * Math.cos(a) + dy * Math.sin(a)) * k; this.view.t.z -= (-dx * Math.sin(a) + dy * Math.cos(a)) * k; this.view.t.x = T.MathUtils.clamp(this.view.t.x, -14, 14); this.view.t.z = T.MathUtils.clamp(this.view.t.z, -11, 11); }
  pick(x, y) { const p = V(0, 0, 0); this.ray.setFromCamera(new T.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.cam); const L = this.targets && this.ray.intersectObjects(Object.values(this.labels), false)[0]; if (L && this.targets.has(L.object.userData.id)) return L.object.userData.id; if (!this.ray.ray.intersectPlane(new T.Plane(V(0, 1, 0), 0), p)) return null; const i = Math.floor(p.x + W / 2), j = Math.floor(p.z + H / 2); return roomAt(i, j)?.id || (isHall(i, j) ? key(i, j) : null); }
  hover(x, y) { if (!this.targets || this.cine) return; const k = this.pick(x, y), ok = this.targets.has(k); this.r.domElement.style.cursor = ok ? 'pointer' : ''; this.hot = ok ? k : null; }
  tap(x, y) { if (this.cine) { this.onSkip?.(); return; } if (!this.targets) return; let k = this.pick(x, y); if (!this.targets.has(k) && k && !byId[k]) { const [a, b] = k.split(',').map(Number); k = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(d => key(a + d[0], b + d[1])).find(q => this.targets.has(q)); } if (this.targets.has(k)) this.onPick?.(k); }

  makeUI3D() {
    this.ov = new T.Scene();
    const g = new T.PlaneGeometry(.9, .9); g.rotateX(-Math.PI / 2); this.cells = new T.InstancedMesh(g, new T.MeshBasicMaterial({ color: '#ffcf6b', transparent: true, opacity: .4, depthWrite: false, toneMapped: false }), 400); this.cells.count = 0; this.cells.frustumCulled = false; this.s.add(this.cells);
    this.labels = {}; this.frames = {}; for (const r of ROOMS) { const c = document.createElement('canvas'); c.width = 768; c.height = 128; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const m = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })), [x, z] = center(r); m.position.set(x, 1.9, z); m.scale.set(4.8, .8, 1); m.renderOrder = 20; m.userData = { id: r.id, c, t }; this.labels[r.id] = m; this.ov.add(m); this.drawLabel(r.id, false);
      const f = new T.PlaneGeometry(r.w - .35, r.h - .35); f.rotateX(-Math.PI / 2); const q = new T.Mesh(f, new T.MeshBasicMaterial({ color: '#ffcf6b', transparent: true, opacity: .2, depthWrite: false, toneMapped: false })); q.position.set(x, .03, z); q.visible = false; this.frames[r.id] = q; this.s.add(q); }
    const rg = new T.RingGeometry(.36, .43, 48); rg.rotateX(-Math.PI / 2); this.rings = {}; for (const c of CHARS) { const m = new T.Mesh(rg, new T.MeshBasicMaterial({ color: c.color, transparent: true, opacity: .95, depthWrite: false, toneMapped: false })); this.rings[c.id] = m; this.s.add(m); } const cg = new T.ConeGeometry(.13, .24, 4); cg.rotateX(Math.PI); this.arrow = new T.Mesh(cg, new T.MeshBasicMaterial({ color: '#fff', toneMapped: false })); this.arrow.visible = false; this.s.add(this.arrow);
    const pc = document.createElement('canvas'); pc.width = pc.height = 128; const x = pc.getContext('2d'), gr = x.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(230,225,215,.75)'); gr.addColorStop(1, 'rgba(230,225,215,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); this.puffT = new T.CanvasTexture(pc);
  }
  drawLabel(id, on) { const { c, t } = this.labels[id].userData, g = c.getContext('2d'); g.clearRect(0, 0, 768, 128); g.font = '64px Federo, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(byId[id].name).width + 70; g.fillStyle = on ? '#ffcf6b' : 'rgba(10,19,24,.72)'; g.beginPath(); g.roundRect(384 - w / 2, 14, w, 100, 50); g.fill(); g.fillStyle = on ? '#1a120a' : '#efe6d2'; g.fillText(byId[id].name, 384, 68); t.needsUpdate = true; }
  relabel() { for (const id in this.labels) this.drawLabel(id, this.targets?.has(id)); }
  /** Muestra destinos posibles; keys: claves de casilla o estancia. */
  showTargets(keys, onPick) { this.targets = new Set(keys); this.onPick = onPick; let n = 0; const o = new T.Object3D(); for (const k of keys) if (!byId[k]) { const [x, y] = k.split(',').map(Number); o.position.set(wx(x), .02, wz(y)); o.updateMatrix(); this.cells.setMatrixAt(n++, o.matrix); } this.cells.count = n; this.cells.instanceMatrix.needsUpdate = true; for (const id in this.frames) this.frames[id].visible = this.targets.has(id); this.relabel(); }
  clearTargets() { if (!this.targets) return; this.targets = null; this.hot = null; this.cells.count = 0; for (const id in this.frames) this.frames[id].visible = false; this.relabel(); this.r.domElement.style.cursor = ''; }

  makeDice() {
    const s = this.ds = new T.Scene(); s.environment = this.s.environment; s.environmentIntensity = .7; const l = new T.DirectionalLight('#fff2dc', 2.6); l.position.set(-2, 6, 3); s.add(l); this.dcam = new T.PerspectiveCamera(30, 1, .1, 60); this.dcam.position.set(0, 10, 5.5); this.dcam.lookAt(0, 0, 0);
    const face = n => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#efe5cc'; g.fillRect(0, 0, 256, 256); const p = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [0, 2], [2, 0], [2, 2]], 5: [[0, 0], [0, 2], [2, 0], [2, 2], [1, 1]], 6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]] }[n]; for (const [a, b] of p) { const x = 64 + a * 64, y = 64 + b * 64, r = n === 1 ? 34 : 23, q = g.createRadialGradient(x, y - 6, 2, x, y, r); q.addColorStop(0, n === 1 ? '#6d0a12' : '#0c0a09'); q.addColorStop(1, n === 1 ? '#b3151f' : '#2a2420'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.MeshPhysicalMaterial({ map: t, roughness: .22, clearcoat: .8 }); };
    const mats = [3, 4, 1, 6, 2, 5].map(face); this.dice = [0, 1].map(() => { const m = new T.Mesh(new RoundedBoxGeometry(1, 1, 1, 5, .13), mats); s.add(m); return m; }); this.shs = this.dice.map(() => { const m = new T.Mesh(new T.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: this.puffT, color: '#000', transparent: true, opacity: .55, depthWrite: false })); s.add(m); return m; }); this.dv = false;
  }
  async rollDice(d) {
    this.dv = true; this.dice.forEach(m => m.scale.setScalar(1)); const N = { 3: V(1, 0, 0), 4: V(-1, 0, 0), 1: V(0, 1, 0), 6: V(0, -1, 0), 2: V(0, 0, 1), 5: V(0, 0, -1) }; const fin = d.map((n, i) => { const q = new T.Quaternion().setFromUnitVectors(N[n], V(0, 1, 0)); return new T.Quaternion().setFromAxisAngle(V(0, 1, 0), .35 + i * .8 + Math.random() * .3).multiply(q); }), ax = d.map(() => V(Math.random() - .5, .3, -1).normalize()); let last = 0; this.sound('dice');
    await this.tween(1500, t => { const e = 1 - (1 - t) ** 2.4; this.dice.forEach((m, i) => { const h = Math.abs(Math.cos(t * Math.PI * 2.5)) * (1 - t) ** 1.6 * 3.2, b = Math.floor(t * 2.5 + .5); if (i === 0 && b !== last && b < 4) { last = b; this.sound('dicehit'); } m.position.set((i ? .95 : -.85) + (1 - e) * (-7 - i), h * (t < .98 ? 1 : 0), (i ? .1 : -.25) + (1 - e) * 2.4); m.quaternion.setFromAxisAngle(ax[i], (1 - e) * 13).multiply(fin[i]); this.shs[i].position.set(m.position.x + h * .2, -.5, m.position.z); this.shs[i].material.opacity = .55 / (1 + h); }); });
    await this.sleep(850); this.tween(260, t => { this.dice.forEach(m => m.scale.setScalar(1 - t)); this.shs.forEach(m => m.material.opacity = .55 * (1 - t)); }).then(() => this.dv = false);
  }
  // --- utilidades de tiempo (con reloj propio: siguen aunque no se pinte)
  tween(ms, fn) { return new Promise(res => { const t0 = performance.now(), o = { fn: () => { const t = Math.min(1, (performance.now() - t0) * this.speed / ms); fn(t); if (t >= 1) { this.tw.delete(o); res(); } } }; this.tw.add(o); if (document.hidden) { fn(1); this.tw.delete(o); res(); } }); }
  sleep(ms) { let left = ms, t = performance.now(); return new Promise(r => { const go = () => { const n = performance.now(); left -= (n - t) * this.speed; t = n; if (left <= 0 || document.hidden) r(); else setTimeout(go, Math.min(60, left / this.speed)); }; go(); }); }
  /** Bocadillo sobre la cabeza de un personaje. */
  say(id, text) {
    const p = this.people[id]; if (!p) return; this.hush?.(id); const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 144; g.font = '46px "Alegreya Sans", sans-serif'; const w = Math.min(500, g.measureText(text).width + 56), x = 256 - w / 2; g.fillStyle = '#efe6d2'; g.beginPath(); g.roundRect(x, 8, w, 88, 26); g.fill(); g.beginPath(); g.moveTo(236, 94); g.lineTo(256, 134); g.lineTo(280, 94); g.fill(); g.fillStyle = '#1a1410'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 54, 460);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const m = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); m.center.set(.5, 0); m.renderOrder = 30; this.ov.add(m); const o = { m, p, t0: this.t, end: () => { this.ov.remove(m); t.dispose(); m.material.dispose(); (this.says ||= new Map()).delete(id); if (p.pose === 'talk') p.play('idle'); } }; (this.says ||= new Map()).set(id, o); this.hush = i => this.says.get(i)?.end(); if (!this.cine && p.pose !== 'defeat') p.play('talk');
  }
  shot(p, t, o = {}) { this.cine = { p, t, k: o.k ?? 3, drift: o.drift ?? .25, t0: this.t }; if (o.cut) { this.cur.p.copy(p); this.cur.t.copy(t); } }
  endShot() { this.cine = null; this.key.intensity = 0; this.keyT = 0; }
  light(x, z, i = 90) { this.key.position.set(x + 1.2, 5.4, z + 3); this.key.target.position.set(x, .8, z); this.keyT = i * .34; }
  puff(x, y, z, n = 9, c = '#cfc8ba') { for (let i = 0; i < n; i++) { const m = new T.Sprite(new T.SpriteMaterial({ map: this.puffT, color: c, transparent: true, depthWrite: false, depthTest: false, opacity: .6 })), a = Math.random() * 6.3, r = Math.random() * .4; this.ov.add(m); this.tween(900 + Math.random() * 500, t => { m.position.set(x + Math.cos(a) * r * (1 + t * 1.6), y + t * .9 + i * .1, z + Math.sin(a) * r * (1 + t * 1.6)); m.scale.setScalar(.5 + t * 1.3); m.material.opacity = .5 * (1 - t); }).then(() => { this.ov.remove(m); m.material.dispose(); }); } }
  bolt(d = 0) { this.flash = 1; this.sound('thunder', d); }

  slot(room, id) { const S = this.slots[room] ||= {}; if (S[id] === undefined) { const u = Object.values(S); let i = 0; while (u.includes(i)) i++; S[id] = i; } return spot(room, S[id]); }
  leave(id) { for (const r in this.slots) delete this.slots[r][id]; }
  /** Coloca todo según el estado, sin animar. */
  sync(v) {
    this.state = v; for (const c of CHARS) { const p = this.people[c.id], t = v.tokens[c.id]; if (!p) continue; let x, z; if (t.room) { if (this.slots[t.room]?.[c.id] === undefined) this.leave(c.id); [x, z] = this.slot(t.room, c.id); } else { this.leave(c.id); x = wx(t.cell[0]); z = wz(t.cell[1]); } p.root.visible = true; if (hypot(p.root.position.x - x, p.root.position.z - z) > .05) { p.root.position.set(x, 0, z); } p.root.position.y = 0; p.moving = false; if (p.faceTo === undefined) p.face(0, z + 3); const s = v.seats?.findIndex(q => q.char === c.id); p.play(s >= 0 && v.seats[s].out ? 'defeat' : ['idle', 'think', 'idle', 'crossed', 'idle', 'idle'][CHARS.indexOf(c)]); }
    this.syncWeapons(v);
  }
  syncWeapons(v) { const n = {}; for (const w of WEAPONS) { const r = v.weapons[w.id], h = this.v.weapons[w.id]; if (h.parent !== this.v.g) this.v.g.add(h); h.visible = true; n[r] = (n[r] ?? -1) + 1; placeWeapon(h, w.id, r, n[r]); } }
  async walk(id, pts, sp = 2.7) { const p = this.people[id]; p.play('idle'); p.moving = true; let st = 0; for (const [x, z] of pts) { const a = p.root.position.clone(), b = V(x, 0, z), d = a.distanceTo(b); if (d < .02) continue; p.face(x, z); await this.tween(d / sp * 1000, t => { p.root.position.lerpVectors(a, b, t); st += .016; }); this.sound('step'); } p.moving = false; }
  doorPath(fromRoom, first) { const d = byId[fromRoom].doors.find(d => d[0] === first[0] && d[1] === first[1]); return d ? [[wx(d[2]), wz(d[3])]] : []; }

  /** Representa un suceso. v: vista posterior al suceso. */
  async play(e, v) {
    const S = v.seats, who = e.seat !== undefined ? S[e.seat]?.char : null, P = this.people;
    switch (e.t) {
      case 'turn': this.arrowOn(who); if (this.auto !== false) this.follow(who); await this.sleep(500); break;
      case 'roll': await this.rollDice(e.dice); break;
      case 'move': { const pts = [...(e.from.room ? this.doorPath(e.from.room, e.path[0]) : []), ...e.path.map(([x, y]) => [wx(x), wz(y)])]; this.leave(e.char); if (this.auto !== false) this.follow(e.char); if (e.room) pts.push(this.slot(e.room, e.char)); await this.walk(e.char, pts); if (e.room) { this.sound('door'); P[e.char].face(...center(byId[e.room])); } break; }
      case 'aside': this.leave(e.char); await this.walk(e.char, [this.slot(e.room, e.char)]); break;
      case 'passage': { const p = P[e.char], a = this.v.traps[e.from], b = this.v.traps[e.to]; this.follow(e.char); await this.walk(e.char, [a]); this.sound('trap'); this.puff(a[0], .1, a[1]); await this.tween(650, t => p.root.position.y = -t * 2.1); p.root.position.set(b[0], -2.1, b[1]); await this.sleep(500); this.puff(b[0], .1, b[1]); this.sound('trap'); await this.tween(650, t => p.root.position.y = -2.1 * (1 - t)); this.leave(e.char); await this.walk(e.char, [this.slot(e.to, e.char)]); break; }
      case 'suggest': await this.suggest(e, v); break;
      case 'accuse': await this.accuse(e, v); break;
      case 'shown': this.sound('card'); P[S[e.from].char].play('talk'); await this.sleep(500); P[S[e.from].char].play('idle'); break;
    }
  }
  arrowOn(id) { this.act = id; }
  roomShot(room, side = 1, close = false) { const r = byId[room], [x, z] = center(r); return close ? [V(x + side * 1.1, 2.15, z + 4.1), V(x + side * .15, 1.12, z + .7)] : [V(x + side * 2.2, 3.1, z + r.h / 2 + 3), V(x, .85, z + .3)]; }
  async suggest(e, v) {
    const me = v.seats[e.seat].char, a = this.people[me], b = this.people[e.char], [cx, cz] = center(byId[e.room]); this.light(cx, cz + 1); this.shot(...this.roomShot(e.room, e.seat % 2 ? 1 : -1)); this.sound('sting'); await this.sleep(700);
    if (this.slots[e.room]?.[e.char] === undefined) { const o = b.root.position; this.puff(o.x, .3, o.z); this.leave(e.char); const [x, z] = this.slot(e.room, e.char); b.root.position.set(x, 0, z); this.puff(x, .4, z, 14); this.sound('puff'); }
    if (a !== b) { a.face(b.root.position.x, b.root.position.z); b.face(a.root.position.x, a.root.position.z); } else a.face(cx, cz + 6); await this.sleep(450); a.play('point'); await this.sleep(350); if (a !== b) b.play('shock');
    const h = this.v.weapons[e.weapon], s = h.position.clone(), r0 = h.rotation.y; this.syncWeapons(v); const d = h.position.clone(), r1 = h.rotation.y; if (s.distanceTo(d) > .5) { this.sound('whoosh'); await this.tween(850, t => { const k = ease(t); h.position.lerpVectors(V(d.x, 5.5, d.z), d, k); h.rotation.y = r1 + (1 - k) * 9; }); this.sound('thud'); }
    const [ex, ez] = evidence(e.room); this.shot(V(ex + .75, 1.75, ez + 1.55), V(ex, .78, ez), { k: 4.5 }); await this.sleep(1250); this.shot(...this.roomShot(e.room, e.seat % 2 ? -1 : 1, true), { k: 3.2 }); await this.sleep(1300); a.play('idle'); b.play(a === b ? 'idle' : 'crossed'); this.endShot();
  }
  lineup() { const [x, z] = this.v.patio; CHARS.forEach((c, i) => { const a = -2.35 + i * .312, p = this.people[c.id]; p.root.position.set(x + Math.cos(a) * 1.0 * (i - 2.5) * 0 + (i - 2.5) * .82, PLINTH.h * (Math.abs(i - 2.5) < 2 ? 1 : 1), z - 1.15 + Math.abs(i - 2.5) * .12); p.moving = false; p.play('crossed'); p.face(x, z + 5); }); this.leaveAll = true; this.slots = {}; }
  async accuse(e, v) {
    const [x, z] = this.v.patio, me = v.seats[e.seat].char, A = this.people[me]; this.sound('sting'); this.bolt(.2); this.lineup(); A.root.position.set(x - 1.5, PLINTH.h, z + .95); A.face(x + .3, z - 1.2); this.light(x, z, 120); this.shot(V(x + 4.6, 3.4, z + 6.4), V(x, 1, z - .4), { cut: true, k: 1.2 }); await this.sleep(900);
    const C = this.people[e.char]; if (C !== A) A.face(C.root.position.x, C.root.position.z); A.play('point'); await this.sleep(700); const cp = C.root.position; this.shot(V(cp.x + .5, 1.95, cp.z + 2.2), V(cp.x, 1.6, cp.z), { k: 3 }); C.play('shock'); this.sound('heart'); await this.sleep(1900);
    if (!e.ok) { this.shot(V(x - 2.4, 1.9, z + 3.7), V(x - 1.5, 1.45, z + .9), { k: 3.5 }); C.play('crossed'); await this.sleep(500); this.bolt(); A.play('defeat'); this.sound('fail'); await this.sleep(2200); this.endShot(); this.sync(v); }
  }
  /** Reconstrucción del crimen: solo cuando la solución ya es pública. */
  async murder(sol, short = false) {
    const [x, z] = this.v.patio, K = this.people[sol.char], D = this.victim, h = this.v.weapons[sol.weapon], far = ['ballesta', 'veneno'].includes(sol.weapon); this.slots = {}; for (const c of CHARS) this.people[c.id].root.visible = c.id === sol.char; this.arrowOn(null); this.blood.reset(); this.keyT = 40; this.red = true; this.sound('drone');
    D.play('idle'); D.root.position.set(x + .15, PLINTH.h, z + .1); D.root.rotation.y = D.faceTo = .62; const o = D.root.position, back = far ? 1.75 : .95, dir = V(Math.sin(.62), 0, Math.cos(.62)); K.root.position.copy(o).addScaledVector(dir, back + 1.3); K.face(o.x, o.z); K.root.rotation.y = K.faceTo; K.play('idle');
    const m = h.userData.model; h.position.set(0, 0, 0); h.rotation.set(0, 0, 0); m.position.set(0, 0, 0); m.scale.setScalar(sol.weapon === 'abrecartas' || sol.weapon === 'veneno' ? 1.25 : 1); m.rotation.set(far ? Math.PI / 2 : .5, 0, 0); if (sol.weapon === 'veneno') m.rotation.set(0, 0, 0); K.grip.add(h);
    this.light(x, z, 70); this.shot(V(x + 3.4, 1.9, z - 1.6), V(x + .5, 1.35, z + .5), { cut: true, k: 1.4 }); await this.sleep(500); K.moving = true; const a = K.root.position.clone(), b = o.clone().addScaledVector(dir, back); await this.tween(1300, t => { K.root.position.lerpVectors(a, b, t); K.root.position.y = 0; const dd = hypot(K.root.position.x - x, K.root.position.z - z); K.root.position.y = dd < PLINTH.r ? PLINTH.h : 0; }); K.moving = false; K.play(far ? 'point' : 'raise'); await this.sleep(750); this.bolt(); this.shot(V(x - 2.6, 1.7, z + 2.6), V(x + .2, 1.25, z + .3), { cut: true, k: 2 }); await this.sleep(250); if (!far) K.play('strike'); this.sound('stab'); await this.sleep(120);
    D.play('die'); if (sol.weapon !== 'veneno') this.blood.splash(o.x - x + dir.x * .15, 1.42, o.z - z + dir.z * .15, 46, [dir.x * .4, .7, dir.z * .4], 1.7); await this.sleep(1750); this.sound('body'); this.shot(V(x + 2.3, 2.6, z + 3), V(x, .3, z), { k: 1.6 }); this.corpse(true); this.blood.src.forEach(s => s.v *= 1.8); this.blood.splash(-.4, .4, 0, 20, [0, .6, 0], 1.2); await this.sleep(1700); this.red = false; K.play('defeat'); this.s.attach(h); 
  }
  async finale(v) { await this.murder(v.solution); const [x, z] = this.v.patio; this.syncWeapons(v); this.lineup(); CHARS.forEach(c => this.people[c.id].root.visible = true); if (v.winner !== null) { const id = v.seats[v.winner].char, p = this.people[id]; p.root.position.set(x + 1.55, PLINTH.h, z + 1.0); p.face(x + 2.4, z + 6); p.play(id === v.solution.char ? 'defeat' : 'cheer'); this.people[v.solution.char].play('defeat'); this.sound('win'); this.arrowOn(id); this.light(x + 1, z + .6, 130); this.shot(V(x + 2.4, 1.9, z + 5.4), V(x + .5, 1.15, z), { k: 1.6, drift: .6 }); } else { CHARS.forEach(c => this.people[c.id].play(c.id === v.solution.char ? 'cheer' : 'defeat')); this.sound('fail'); this.light(x, z - 1, 110); this.shot(V(x, 2.2, z + 6.2), V(x, 1.1, z - .6), { k: 1.6, drift: .6 }); } }
  async intro() {
    const [x, z] = this.v.patio, D = this.victim; let skip = false; const S = async ms => { if (!skip) await Promise.race([this.sleep(ms), new Promise(r => { const t = setInterval(() => { if (skip) { clearInterval(t); r(); } }, 60); setTimeout(() => clearInterval(t), ms + 100); })]); }; this.onSkip = () => skip = true; this.skipIntro = () => skip = true;
    for (const c of CHARS) this.people[c.id].root.visible = false; this.blood.reset(); D.play('think'); D.root.position.set(x + .1, PLINTH.h, z + .1); D.root.rotation.y = D.faceTo = .62; this.shot(V(17, 13, 24), V(0, 0, 0), { cut: true }); this.shot(V(x + 5, 3.4, z + 7), V(x, 1, z), { k: .75 }); await S(2600); this.light(x, z, 70); this.sound('chime'); this.shot(V(x + 1.5, 2.05, z + 2.3), V(x, 1.6, z), { k: 1.5 }); await S(2100); D.play('shock'); this.sound('scream'); this.bolt(); await S(480); if (!skip) { this.sound('stab'); D.play('die'); this.blood.splash(.25, 1.4, .3, 50, [.35, .7, .5], 1.7); this.shot(V(x - 2.3, 1.5, z + 2.9), V(x, .8, z), { cut: true, k: 1.6 }); } await S(1750); if (!skip) this.sound('body'); this.corpse(true); this.shot(V(x + .9, 2.9, z + 2.4), V(x - .1, .1, z - .1), { k: 1 }); await S(4200); this.onSkip = null; this.endShot(); for (const c of CHARS) this.people[c.id].root.visible = true; this.overview();
  }

  start() { const loop = () => { this.raf = requestAnimationFrame(loop); this.frame(); }; loop(); }
  frame(dtf) {
    const raw = this.clock.getDelta(), dt = dtf ?? Math.min(raw, .06); this.t += dt; for (const o of [...this.tw]) o.fn();
    for (const p of Object.values(this.people)) if (p.root.visible) p.update(dt); this.blood.update(dt * (this.still ? .3 : 1)); if (!this.still) this.v.tick(dt);
    for (const c of CHARS) { const p = this.people[c.id], r = this.rings[c.id]; r.visible = p.root.visible && !this.red && !this.cine; r.position.set(p.root.position.x, p.root.position.y + .035, p.root.position.z); r.scale.setScalar(c.id === this.act ? 1.12 + .06 * Math.sin(this.t * 4) : .85); }
    this.arrow.visible = !!this.act && !this.cine; if (this.act) { const p = this.people[this.act]; this.arrow.position.copy(p.root.position); this.arrow.position.y += p.height + .5 + .07 * Math.sin(this.t * 3.5); this.arrow.rotation.y = this.t * 1.5; this.arrow.material.color.set(byId[this.act].color); }
    this.cells.material.opacity = .32 + .13 * Math.sin(this.t * 3.4); for (const id in this.frames) this.frames[id].material.opacity = (this.hot === id ? .34 : .16) + .05 * Math.sin(this.t * 3.4); const lo = this.cine ? 0 : 1; for (const id in this.labels) { const l = this.labels[id]; l.material.opacity += (lo - l.material.opacity) * .12; const k = Math.min(1.25, this.cur.p.distanceTo(l.position) / 30) * (this.portrait ? 1.25 : 1); l.scale.set(4.8 * k, .8 * k, 1); }
    if (this.says) for (const o of [...this.says.values()]) { const a = this.t - o.t0, d = Math.max(3.2, this.cur.p.distanceTo(o.p.root.position)) * (this.portrait ? .15 : .115), k = Math.min(1, a * 7); if (a > 3.2 || !o.p.root.visible) { o.end(); continue; } o.m.position.copy(o.p.root.position); o.m.position.y += o.p.height + .12; o.m.scale.set(d * 2 * k, d * .5625 * k, 1); o.m.material.opacity = Math.min(1, (3.2 - a) * 4); }
    // Cámara
    let p, t, k = 4; if (this.cine) { const c = this.cine, e = (this.t - c.t0) * c.drift * .16, q = c.p.clone().sub(c.t).applyAxisAngle(V(0, 1, 0), e); p = c.t.clone().add(q); t = c.t; k = c.k; } else { const v = this.view; if (this.mode === 'follow') { const f = this.people[this.fid]?.root.position; if (f) v.t.lerp(V(f.x, .4, f.z), Math.min(1, dt * 5)); if (this.portrait !== undefined && !this.touched) v.az += ((0) - v.az) * Math.min(1, dt * 3); } t = v.t; p = V(Math.sin(v.az) * Math.sin(v.pol), Math.cos(v.pol), Math.cos(v.az) * Math.sin(v.pol)).multiplyScalar(v.d).add(t); }
    const a = 1 - Math.exp(-k * dt); this.cur.p.lerp(p, a); this.cur.t.lerp(t, a); this.cam.position.copy(this.cur.p); this.cam.lookAt(this.cur.t);
    // Luces
    this.key.intensity += ((this.keyT || 0) - this.key.intensity) * Math.min(1, dt * 4); this.key.color.set(this.red ? '#ff5a48' : '#ffdfb0'); if (!this.still && !this.cine) { this.nextBolt -= dt; if (this.nextBolt < 0) { this.nextBolt = 25 + Math.random() * 40; this.bolt(1.4); } } this.flash *= Math.exp(-dt * 3.2); const fl = this.still ? 0 : this.flash * (Math.sin(this.t * 60) > -.3 ? 1 : .35), dim = this.red ? .25 : 1; this.moon.intensity = (this.low ? 2 : 1.7) * dim + fl * 5; this.bg.setRGB(.012 + fl * .16, .019 + fl * .2, .024 + fl * .27); this.s.fog.color.copy(this.bg);
    this.v.lamps.forEach((l, i) => l.intensity = l.userData.i * dim * (.94 + .06 * Math.sin(this.t * 7 + i * 5) * Math.sin(this.t * 3.1 + i))); if (this.near) { const q = this.cur.t, s = [...ROOMS].sort((a, b) => { const A = center(a), B = center(b); return hypot(A[0] - q.x, A[1] - q.z) - hypot(B[0] - q.x, B[1] - q.z); }); this.near.forEach((l, i) => { const [x, z] = center(s[i]); l.position.set(x, 2.5, z); l.color.set(this.v.GLOW[s[i].id]); l.intensity = 14 * dim; }); }
    if (this.comp) this.comp.render(dt); else this.r.render(this.s, this.cam); this.r.autoClear = false; this.r.render(this.ov, this.cam); if (this.dv) { this.r.clearDepth(); this.r.render(this.ds, this.dcam); } this.r.autoClear = true;
    if (raw < .5) { this.fps.push(raw); if (this.fps.length > 70) { const m = this.fps.slice(10).reduce((a, b) => a + b) / 60; this.fps = []; this.adapt(m); } }
  }
  /** Si el dispositivo va justo, recorta efectos en lugar de ir a tirones. */
  adapt(m) { if (this.lock || m < 1 / 38) return; if (this.comp && !this.noAO) this.noAO = true; else if (this.dpr > 1.25) this.dpr = Math.max(1, this.dpr * .75); else if (this.comp) this.noPost = true; else if (this.dpr > .75) this.dpr = Math.max(.75, this.dpr * .85); else if (this.moon.castShadow && !this.shOff) { this.shOff = true; this.r.shadowMap.autoUpdate = false; } else return; this.resize(); }
}
