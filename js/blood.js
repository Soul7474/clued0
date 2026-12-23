// Sangre: película de fluido viscoso sobre un relieve (ecuación de capa fina), más gotas con gravedad.
import * as T from 'three';
export class Blood {
  /** terrain(x,z) -> altura del suelo en metros. w,d: tamaño de la zona simulada. */
  constructor(terrain, w, d, cell = .045) {
    this.w = w; this.d = d; this.c = cell; const nx = this.nx = Math.round(w / cell), nz = this.nz = Math.round(d / cell), N = nx * nz;
    this.h = new Float32Array(N); this.b = new Float32Array(N); this.f = new Float32Array(N); this.src = []; this.group = new T.Group();
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) this.b[j * nx + i] = terrain((i + .5) * cell - w / 2, (j + .5) * cell - d / 2);
    const g = this.g = new T.BufferGeometry(), p = this.p = new Float32Array(N * 3), n = this.n = new Float32Array(N * 3).fill(0), a = this.a = new Float32Array(N), ix = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; p[k * 3] = (i + .5) * cell - w / 2; p[k * 3 + 1] = this.b[k]; p[k * 3 + 2] = (j + .5) * cell - d / 2; n[k * 3 + 1] = 1; if (i < nx - 1 && j < nz - 1) ix.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1); }
    g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(n, 3)); g.setAttribute('wet', new T.BufferAttribute(a, 1)); g.setIndex(ix);
    const m = this.mat = new T.MeshPhysicalMaterial({ color: '#7d0308', roughness: .13, clearcoat: 1, clearcoatRoughness: .03, transparent: true, depthWrite: false, envMapIntensity: 1.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float wet;varying float vWet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet=wet;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWet;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat wa=smoothstep(.13,.21,vWet);if(wa<.01)discard;diffuseColor.a*=wa*(.9+.1*smoothstep(.2,.8,vWet));diffuseColor.rgb*=mix(1.0,.36,smoothstep(.2,1.1,vWet));'); };
    this.mesh = new T.Mesh(g, m); this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.group.add(this.mesh);
    this.max = 90; this.drops = []; this.im = new T.InstancedMesh(new T.SphereGeometry(1, 10, 8), new T.MeshPhysicalMaterial({ color: '#8a0509', roughness: .1, clearcoat: 1 }), this.max); this.im.frustumCulled = false; this.im.count = 0; this.group.add(this.im); this.t = 0; this.acc = 0; this.on = false;
  }
  idx(x, z) { const i = Math.floor((x + this.w / 2) / this.c), j = Math.floor((z + this.d / 2) / this.c); return i > 0 && j > 0 && i < this.nx - 1 && j < this.nz - 1 ? j * this.nx + i : -1; }
  pour(x, z, v) { const k = this.idx(x, z); if (k >= 0) this.h[k] += v; }
  reset() { this.h.fill(0); this.src = []; this.drops = []; this.t = 0; this.dirty = 2; }
  /** v en metros de altura por segundo en la celda de origen */
  source(x, z, v, seconds, rest = 0) { this.src.push({ x, z, v, end: this.t + seconds, rest }); this.on = true; }
  splash(x, y, z, n, dir = [0, 1, 0], sp = 1.6) { for (let i = 0; i < n && this.drops.length < this.max; i++) this.drops.push({ p: [x, y, z], v: [dir[0] * sp + (Math.random() - .5) * sp * 1.3, dir[1] * sp * (.4 + Math.random()), dir[2] * sp + (Math.random() - .5) * sp * 1.3], r: .006 + Math.random() ** 2 * .017 }); this.on = true; }
  step(dt) {
    const { h, b, f, nx, nz } = this, K = 5200 * dt; f.fill(0);
    for (const s of this.src) { const on = this.t < s.end, beat = .35 + .65 * Math.pow(Math.abs(Math.sin(this.t * 2.7)), 3); this.pour(s.x + Math.sin(this.t * .9) * .02, s.z, (on ? s.v * beat : s.rest * (Math.sin(this.t * 1.7) > .2 ? 1 : .2)) * dt); }
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i, hk = h[k]; if (hk < .00012) continue; const H = hk + b[k];
      for (let q = 0; q < 4; q++) {
        const m = q === 0 ? k + 1 : q === 1 ? k - 1 : q === 2 ? k + nx : k - nx, dH = H - h[m] - b[m]; if (dH <= 0) continue;
        const drop = b[k] - b[m]; // tensión superficial: una celda seca solo se moja si la película la empuja
        if (h[m] < .0004 && hk < .0042 && drop < .004) continue;
        let fl = K * hk * hk * Math.min(dH, .03) * (drop > .02 ? 60 : 9); const lim = Math.min(hk * .2, dH * .22); if (fl > lim) fl = lim; f[k] -= fl; f[m] += fl;
      }
    }
    for (let k = 0; k < h.length; k++) { let v = h[k] + f[k]; if (v > .0002 && b[k] < .02) v -= v * dt * .012; h[k] = v > 0 ? v : 0; }
  }
  update(dt) {
    if (!this.on) return; dt = Math.min(dt, .05); this.t += dt; this.acc += dt; let n = 0; while (this.acc > 1 / 60 && n++ < 3) { this.step(1 / 60); this.acc -= 1 / 60; } if (n >= 3) this.acc = 0;
    const o = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), v = new T.Vector3(); let c = 0;
    this.drops = this.drops.filter(d => { d.v[1] -= 9.8 * dt; for (let i = 0; i < 3; i++) d.p[i] += d.v[i] * dt; const k = this.idx(d.p[0], d.p[2]), fl = k < 0 ? 0 : this.b[k] + this.h[k]; if (d.p[1] < fl) { if (k >= 0) { const s = d.r * .55; this.h[k] += s; this.h[k + 1] += s * .5; this.h[k + this.nx] += s * .5; } return false; }
      v.set(...d.v); const l = v.length(); q.setFromUnitVectors(up, v.normalize()); o.compose(new T.Vector3(...d.p), q, new T.Vector3(d.r * .8, d.r * (1 + l * .35), d.r * .8)); this.im.setMatrixAt(c++, o); return true; });
    this.im.count = c; this.im.instanceMatrix.needsUpdate = true;
    // Malla: altura suavizada (menisco) y normales del propio fluido
    const { h, b, p, n: N, a, nx, nz } = this, G = 5.5; for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i, s = (h[k] * 4 + (h[k - 1] + h[k + 1] + h[k - nx] + h[k + nx]) * 2 + h[k - nx - 1] + h[k - nx + 1] + h[k + nx - 1] + h[k + nx + 1]) / 16; this.f[k] = s; }
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i, s = this.f[k]; a[k] = s / .008; const y = Math.max(b[k], s > .0006 ? (b[k - 1] + b[k + 1] + b[k - nx] + b[k + nx] + b[k]) / 5 : 0) + s * 1.7; p[k * 3 + 1] = y + .002; const w = Math.sin(p[k * 3] * 19 + this.t * 1.6) * Math.sin(p[k * 3 + 2] * 23 - this.t * 1.3) * .035, dx = (this.f[k - 1] + b[k - 1] - this.f[k + 1] - b[k + 1]) / (2 * this.c) * G + w, dz = (this.f[k - nx] + b[k - nx] - this.f[k + nx] - b[k + nx]) / (2 * this.c) * G + w, l = Math.hypot(dx, 1, dz); N[k * 3] = dx / l; N[k * 3 + 1] = 1 / l; N[k * 3 + 2] = dz / l; }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = this.g.attributes.wet.needsUpdate = true;
  }
}
