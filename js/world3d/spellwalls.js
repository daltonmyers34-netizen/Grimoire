// Walls made of magic, square by square: stone and ice that push up out of the floor, a pane of force, a curtain of
// fire, thorns, whirling blades, wind. One SpellWall per mark on the map; Zones (spells.js) keeps them.
import { T, CELL, clamp, smooth, rng } from './kit.js';
const r = rng(61), rnd = (a, b) => a + r() * (b - a), box = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), shard = new T.CylinderGeometry(0.3, 0.5, 1, 5).translate(0, 0.5, 0), blade = new T.OctahedronGeometry(0.5), O = new T.Object3D();
// A loop of bramble with its thorns on
const bramble = (() => { const parts = [new T.TorusGeometry(0.5, 0.045, 5, 14, 4.4)]; for (let i = 0; i < 9; i++) { const a = i / 9 * 4.4, g = new T.ConeGeometry(0.035, 0.2, 4); g.translate(0, 0.12, 0); g.rotateX((i % 3 - 1) * 0.9); g.rotateZ(a - Math.PI / 2 + (i % 2 ? 0 : Math.PI)); g.translate(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0); parts.push(g); } return T.mergeGeometries(parts); })();
const RAINBOW = [0xff4a3a, 0xff9a3a, 0xffe05a, 0x5fd06a, 0x4a8aff, 0x5a4ad0, 0xb05ae0];
// A sheet of flame: noise that climbs, thick at the bottom and torn at the top
const FLAME = { uniforms: () => ({ t: { value: 0 }, o: { value: 0 } }), vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform float t, o; varying vec2 u;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1.)), f.x), f.y); }
void main(){ float a = n(vec2(u.x * 1.6, u.y * 2.2 - t * 1.9)) * .6 + n(vec2(u.x * 3.7 + 9., u.y * 5. - t * 3.4)) * .4, k = smoothstep(u.y * .95, u.y * .95 + .3, a + .12) * smoothstep(0., .05, u.y + .03);
vec3 c = mix(vec3(.75, .1, .01), vec3(1., .5, .1), clamp(k * 1.2 - u.y * 1.1, 0., 1.)); gl_FragColor = vec4(c * k * o, 1.); }` };
const kindOf = p => p.solid || (/fire/i.test(p.spell) ? 'fire' : /thorn/i.test(p.spell) ? 'thorns' : /blade/i.test(p.spell) ? 'blades' : /prism/i.test(p.spell) ? 'prism' : 'wind');

export class SpellWall {
  constructor(W, p, map, sudden) {
    this.W = W; this.kind = kindOf(p); this.t = sudden ? 9 : -0.45; this.g = new T.Group(); this.key = p.squares.join(' '); this.light = 0; W.scene.add(this.g);
    const y = { y: 0, n: new T.Vector3() }, C = [(p.x + 0.5) * CELL - map.cols, (p.y + 0.5) * CELL - map.rows], is = new Set(p.squares);
    this.cells = p.squares.map(k => { const [cx, cy] = k.split(',').map(Number), x = (cx + 0.5) * CELL - map.cols, z = (cy + 0.5) * CELL - map.rows; W.surface(x, z, y); return { x, z, y: y.y, cx, cy, late: Math.hypot(x - C[0], z - C[1]) * 0.035 }; });
    this.bits = []; const bit = (c, o) => this.bits.push(Object.assign({ x: c.x, y: c.y, z: c.z, rx: 0, ry: 0, rz: 0, late: c.late }, o)), H = CELL / 2; let geo = box, mat;
    if (this.kind === 'stone') { mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }); this.cells.forEach(c => { for (let i = 0; i < 4; i++) bit(c, { x: c.x + (i % 2 - 0.5) * H, z: c.z + (i > 1 ? 0.5 : -0.5) * H, sx: H * 1.06, sz: H * 1.06, sy: rnd(1.9, 2.5), ry: rnd(-0.05, 0.05), late: c.late + rnd(0, 0.12), tint: rnd(0.8, 1.1), base: 0x7f7b73 }); }); }
    else if (this.kind === 'ice') { geo = shard; mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.86, emissive: 0x3a7fa8, emissiveIntensity: 0.35 }); this.cells.forEach(c => { for (let i = 0; i < 5; i++) { const q = i ? 0.55 : 0; bit(c, { x: c.x + (i % 2 ? q : -q) * (i ? 1 : 0), z: c.z + (i > 2 ? q : -q) * (i ? 1 : 0), sx: rnd(0.95, 1.35), sz: rnd(0.95, 1.35), sy: rnd(1.7, 3), ry: r() * 6, rx: rnd(-0.08, 0.08), rz: rnd(-0.08, 0.08), late: c.late + rnd(0, 0.15), tint: rnd(0.85, 1.1), base: 0xb4e2f6 }); } }); }
    else if (this.kind === 'thorns') { geo = bramble; mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }); this.cells.forEach(c => { for (let i = 0; i < 15; i++) { const w = rnd(1.1, 1.9); bit(c, { x: c.x + rnd(-H, H) * 0.75, z: c.z + rnd(-H, H) * 0.75, y: c.y + rnd(0, 1.5), sx: w, sz: w, sy: w, rx: rnd(-1, 1), rz: r() * 6, ry: r() * 6, late: c.late + rnd(0, 0.35), tint: rnd(0.7, 1.25), base: i % 3 ? 0x57422a : 0x4d6a2c }); } }); }
    else if (this.kind === 'blades') { geo = blade; mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.7, flatShading: true, emissive: 0xa9b6d8, emissiveIntensity: 0.55 }); this.cells.forEach(c => { for (let i = 0; i < 5; i++) bit(c, { x: c.x, z: c.z, y: c.y + 0.35 + i * 0.48, sx: 0.14, sy: 0.3, sz: rnd(1.3, 1.8), ry: r() * 6, spin: rnd(6, 11) * (i % 2 ? 1 : -1), off: rnd(0.15, 0.5), tint: 1, base: 0xd6dcec }); }); }
    if (mat) { const m = this.mesh = new T.InstancedMesh(geo, mat, this.bits.length), c = new T.Color(); m.castShadow = this.kind !== 'ice'; m.receiveShadow = true; m.frustumCulled = false; this.bits.forEach((b, i) => m.setColorAt(i, c.set(b.base).multiplyScalar(b.tint))); this.g.add(m); }
    if (this.kind === 'force' || this.kind === 'prism' || this.kind === 'fire') { // only the outside, so it reads as one pane
      const tall = 2.7, side = [], edge = []; this.cells.forEach(c => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => { if (is.has((c.cx + dx) + ',' + (c.cy + dz))) return; const F = this.kind === 'fire' ? H * 0.35 : H, a = [c.x + dx * F - dz * H, c.z + dz * F - dx * H], b = [c.x + dx * F + dz * H, c.z + dz * F + dx * H]; side.push([a, b, c.y]); edge.push(a[0], c.y + tall, a[1], b[0], c.y + tall, b[1], a[0], c.y + 0.04, a[1], b[0], c.y + 0.04, b[1]); }));
      const pane = (from, to, color, a) => { const pos = []; side.forEach(([p0, p1, y0]) => pos.push(p0[0], y0 + from, p0[1], p1[0], y0 + from, p1[1], p1[0], y0 + to, p1[1], p0[0], y0 + from, p0[1], p1[0], y0 + to, p1[1], p0[0], y0 + to, p0[1])); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); m.userData.a = a; m.renderOrder = 5; this.g.add(m); return m; };
      if (this.kind === 'fire') {
        const pos = [], uv = [], q = (p, y0, u, v) => { pos.push(p[0], y0 + v * 3.4, p[1]); uv.push(u, v); }; side.forEach(([a, b, y0]) => { const ua = a[0] + a[1] * 1.7, ub = b[0] + b[1] * 1.7; q(a, y0, ua, 0); q(b, y0, ub, 0); q(b, y0, ub, 1); q(a, y0, ua, 0); q(b, y0, ub, 1); q(a, y0, ua, 1); });
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); const m = this.flame = new T.Mesh(g, new T.ShaderMaterial({ uniforms: FLAME.uniforms(), vertexShader: FLAME.vertexShader, fragmentShader: FLAME.fragmentShader, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); m.renderOrder = 5; m.frustumCulled = false; this.g.add(m); this.pose(); return;
      }
      this.panes = this.kind === 'force' ? [pane(0, tall, 0x9a86ff, 0.17)] : RAINBOW.map((c, i) => pane(tall * i / 7, tall * (i + 1) / 7, c, 0.42));
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(edge, 3)); const l = new T.LineSegments(g, new T.LineBasicMaterial({ color: this.kind === 'force' ? 0xcfc4ff : 0xffffff, transparent: true, opacity: 0, fog: false })); l.userData.a = 0.75; this.g.add(l); this.panes.push(l);
    }
    this.pose();
  }
  // Every piece comes up in its own time, the middle first
  pose(sink = 0) {
    if (!this.mesh) return; this.bits.forEach((b, i) => {
      const t = clamp((this.t - b.late) / 0.32, 0, 1), up = smooth(t) * (t < 1 ? 1 + Math.sin(t * Math.PI) * 0.12 : 1) * (1 - sink); O.position.set(b.x, b.y, b.z); O.rotation.set(b.rx, b.ry, b.rz); O.scale.set(b.sx, Math.max(0.001, b.sy * up), b.sz);
      if (b.spin) { const a = b.ry + this.t * b.spin; O.position.x += Math.cos(a) * b.off; O.position.z += Math.sin(a) * b.off; O.rotation.set(0, -a, 0); O.scale.set(b.sx * up, b.sy * up, b.sz * up); }
      O.updateMatrix(); this.mesh.setMatrixAt(i, O.matrix);
    }); this.mesh.instanceMatrix.needsUpdate = true;
  }
  update(dt) {
    const was = this.t, W = this.W, k = this.kind; this.t += dt; const grown = this.t > 2.5; if (!grown || k === 'blades') this.pose();
    if (was < 0 && this.t >= 0) { W.dir.bump(k === 'stone' || k === 'ice' ? 0.9 : 0.4); }
    if (k === 'stone' && !grown) this.cells.forEach(c => { if (was < c.late && this.t >= c.late) W.fx.puff(new T.Vector3(c.x, c.y + 0.1, c.z), 7, 1.8, 0.9); });
    if (this.t < 0) return; const n = this.cells.length, any = (rate, f) => { for (let q = n * rate * Math.min(dt, 0.1) + r(); q > 1; q--) { const c = this.cells[Math.floor(r() * n)]; if (this.t > c.late) f(c, c.x + rnd(-1, 1) * CELL * 0.45, c.z + rnd(-1, 1) * CELL * 0.45); } };
    if (k === 'fire') {
      const F = this.flame.material.uniforms; F.t.value = this.t; F.o.value = smooth(this.t / 0.5) * 0.85;
      any(12, (c, x, z) => W.fx.glow.add({ x, y: c.y + rnd(0, 0.5), z, vx: rnd(-0.2, 0.2), vy: rnd(2.2, 4.4), vz: rnd(-0.2, 0.2), life: rnd(0.45, 0.85), s0: rnd(0.6, 1.05), s1: 0.06, r: 1.7, gr: rnd(0.35, 0.7), b: 0.08, a: 0.75 })); any(1.2, (c, x, z) => W.fx.dust.add({ x, y: c.y + 2.6, z, vy: 1.3, life: 1.8, s0: 0.6, s1: 1.8, a: 0.22, r: 0.1, gr: 0.09, b: 0.09 }));
      this.light -= dt; if (this.light < 0) { this.light = 0.3; const c = this.cells[Math.floor(r() * n)]; W.fx.flash(new T.Vector3(c.x, c.y + 1.6, c.z), 0xff8a3a, 60, 0.75); }
    } else if (k === 'wind') any(16, (c, x, z) => W.fx.dust.add({ x, y: c.y + rnd(0, 0.6), z, vx: Math.sin(this.t * 5 + c.cx) * 1.6, vy: rnd(3, 5.5), vz: Math.cos(this.t * 5 + c.cy) * 1.6, life: rnd(0.5, 0.9), s0: 0.3, s1: 1.2, a: 0.24, r: 0.84, gr: 0.9, b: 0.96 }));
    else if (k === 'ice') any(0.9, (c, x, z) => W.fx.dust.add({ x, y: c.y + 0.3, z, vx: rnd(-0.4, 0.4), vy: 0.1, vz: rnd(-0.4, 0.4), life: 2.2, s0: 0.7, s1: 2, a: 0.16, r: 0.8, gr: 0.92, b: 1 }));
    else if (this.panes) { any(k === 'prism' ? 2.5 : 0.6, (c, x, z) => W.fx.glow.add({ x, y: c.y + rnd(0.2, 2.4), z, vy: 0.4, life: 1.2, s0: 0.14, s1: 0.02, r: 1, gr: 0.9, b: 1.7 })); const o = smooth(this.t / 0.6); this.panes.forEach((m, i) => { m.material.opacity = m.userData.a * o * (0.85 + Math.sin(this.t * 1.7 + i) * 0.15); }); }
  }
  // It falls back into the ground, or thins out
  leave() {
    const W = this.W, from = (this.panes || []).map(m => m.material.opacity); if (this.kind === 'stone' || this.kind === 'ice') this.cells.forEach(c => W.fx.puff(new T.Vector3(c.x, c.y + 0.4, c.z), 5, 1.6, 1, this.kind === 'ice' ? 0xcfe8f5 : 0x8d8278));
    this.t = Math.max(this.t, 3); W.fx.items.push({ t: 0, life: 0.7, o: this.g, f: k => { this.pose(smooth(k)); (this.panes || []).forEach((m, i) => { m.material.opacity = from[i] * (1 - k); }); if (this.flame) this.flame.material.uniforms.o.value = 0.85 * (1 - k); }, done: () => this.free() });
  }
  free() { this.W.scene.remove(this.g); this.g.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
}
