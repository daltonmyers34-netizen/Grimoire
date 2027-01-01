// Particles, fog, weather, spells, and the thing under the bridge.
import { T, clamp, lerp, damp, smooth, noise, softDot, canvasTex, rng, colorMesh } from './kit.js';
const v = new T.Vector3(), w = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), SC = new T.Vector3(), UP = new T.Vector3(0, 1, 0);

class Pool {
  constructor(scene, max, additive) {
    this.max = max; this.n = 0; this.p = []; const g = this.geo = new T.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 4); this.size = new Float32Array(max);
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aCol', new T.BufferAttribute(this.col, 4).setUsage(T.DynamicDrawUsage)); g.setAttribute('aSize', new T.BufferAttribute(this.size, 1).setUsage(T.DynamicDrawUsage));
    this.mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending, uniforms: { map: { value: softDot() }, px: { value: 700 } },
      vertexShader: 'attribute vec4 aCol; attribute float aSize; varying vec4 c; uniform float px; void main(){ c=aCol; vec4 m=modelViewMatrix*vec4(position,1.); gl_PointSize=min(aSize*px/max(.5,-m.z),px*.6); gl_Position=projectionMatrix*m; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 c; void main(){ float a=texture2D(map,gl_PointCoord).a; gl_FragColor=vec4(c.rgb,c.a*a); }' });
    this.pts = new T.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 6; scene.add(this.pts);
  }
  add(o) { if (this.p.length < this.max) this.p.push(Object.assign({ t: 0, life: 1, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, s0: 0.2, s1: 0.2, a: 1, r: 1, gr: 1, b: 1 }, o)); }
  update(dt) {
    let n = 0; const P = this.p;
    for (let i = 0; i < P.length; i++) { const o = P[i]; o.t += dt; if (o.t >= o.life) continue; if (o.follow) { } const k = Math.exp(-o.drag * dt); o.vx *= k; o.vy = o.vy * k - o.g * dt; o.vz *= k; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.floor !== undefined && o.y < o.floor) { o.y = o.floor; o.vy *= -0.3; o.vx *= 0.6; o.vz *= 0.6; } P[n] = o; const f = o.t / o.life; this.pos[n * 3] = o.x; this.pos[n * 3 + 1] = o.y; this.pos[n * 3 + 2] = o.z; const a = o.a * (o.fadeIn ? Math.min(1, f / o.fadeIn) : 1) * (1 - f * f); this.col[n * 4] = o.r; this.col[n * 4 + 1] = o.gr; this.col[n * 4 + 2] = o.b; this.col[n * 4 + 3] = a; this.size[n] = lerp(o.s0, o.s1, f); n++; }
    P.length = n; this.geo.setDrawRange(0, n); for (const k of ['position', 'aCol', 'aSize']) this.geo.attributes[k].needsUpdate = true;
  }
}

export const TINT = { fire: 0xff7a2a, cold: 0x8fdcff, lightning: 0x9fb8ff, thunder: 0xc9d0ff, acid: 0xa6e34a, poison: 0x7fc93a, necrotic: 0x9a5cff, radiant: 0xffe08a, force: 0xd08bff, psychic: 0xff7ad9, heal: 0x86ffb0, '': 0xbfd8ff };
export class Effects {
  constructor(world) {
    this.world = world; const s = this.scene = world.scene; this.glow = new Pool(s, 1400, true); this.dust = new Pool(s, 900, false); this.items = []; this.r = rng(9);
    this.lights = [0, 1].map(() => { const l = new T.PointLight(0xffaa66, 0, 22, 1.8); s.add(l); return { l, t: 0, life: 1, i: 0 }; });
  }
  setPx(h) { const k = h / (2 * Math.tan(T.MathUtils.degToRad(this.world.camera.fov / 2))); this.glow.mat.uniforms.px.value = k; this.dust.mat.uniforms.px.value = k; }
  flash(p, color, power = 60, life = 0.5) { const o = this.lights.reduce((a, b) => a.t / a.life > b.t / b.life ? a : b); o.l.color.set(color); o.l.position.copy(p); o.t = 0; o.life = life; o.i = power * 0.32; }
  burst(p, color, n = 24, sp = 5, size = 0.22, o = {}) { const c = new T.Color(color); for (let i = 0; i < n; i++) { const a = this.r() * 6.28, u = this.r() * 2 - 1, k = sp * (0.35 + this.r() * 0.75), q = Math.sqrt(1 - u * u); this.glow.add(Object.assign({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * q * k, vy: u * k + sp * 0.25, vz: Math.sin(a) * q * k, g: 6, drag: 1.8, life: 0.35 + this.r() * 0.6, s0: size * (0.6 + this.r()), s1: 0.02, r: c.r * 1.6, gr: c.g * 1.6, b: c.b * 1.6 }, o)); } }
  puff(p, n = 14, sp = 2.4, size = 1.2, col = 0x8d8278, a = 0.4) { const c = new T.Color(col); for (let i = 0; i < n; i++) { const g = this.r() * 6.28, k = sp * (0.3 + this.r()); this.dust.add({ x: p.x + Math.cos(g) * 0.3, y: p.y + this.r() * 0.3, z: p.z + Math.sin(g) * 0.3, vx: Math.cos(g) * k, vy: 0.4 + this.r() * sp * 0.4, vz: Math.sin(g) * k, drag: 2.2, life: 1 + this.r() * 1.4, s0: size * 0.5, s1: size * (1.6 + this.r()), a, r: c.r, gr: c.g, b: c.b, fadeIn: 0.08 }); } }
  splinter(p, n = 18) { for (let i = 0; i < n; i++) { const g = this.r() * 6.28, k = 2 + this.r() * 5; this.dust.add({ x: p.x, y: p.y, z: p.z, vx: Math.cos(g) * k, vy: 2 + this.r() * 5, vz: Math.sin(g) * k, g: 13, life: 0.8 + this.r(), s0: 0.13, s1: 0.09, a: 1, r: 0.75, gr: 0.55, b: 0.3 }); } }
  shock(p, color, R = 4, life = 0.7) { const m = new T.Mesh(new T.RingGeometry(0.86, 1, 56), new T.MeshBasicMaterial({ color, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); m.rotation.x = -Math.PI / 2; m.position.copy(p); this.scene.add(m); this.items.push({ t: 0, life, o: m, f: (k) => { m.scale.setScalar(0.2 + smooth(k) * R); m.material.opacity = (1 - k) * 0.9; } }); }
  // A ring of runes on the ground that turns while something comes through
  circle(p, R, color, life) { const m = new T.Mesh(conc(), new T.MeshBasicMaterial({ map: runes(), color, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); m.position.copy(p); m.rotation.x = -Math.PI / 2; this.scene.add(m); this.items.push({ t: 0, life, o: m, f: k => { m.rotation.z = k * 2.6; m.scale.setScalar(R * lerp(0.5, 1, smooth(Math.min(1, k * 4)))); m.material.opacity = Math.min(1, k * 6) * (1 - smooth(clamp((k - 0.6) / 0.4, 0, 1))); } }); }
  column(p, R, color, n) { const c = new T.Color(color); for (let i = 0; i < n; i++) { const a = this.r() * 6.28; this.glow.add({ x: p.x + Math.cos(a) * R, y: p.y, z: p.z + Math.sin(a) * R, vy: 2.6 + this.r() * 3, life: 0.6 + this.r() * 0.5, s0: 0.2, s1: 0.02, r: c.r * 1.6, gr: c.g * 1.6, b: c.b * 1.6 }); } }
  slash(p, yaw, color = 0xfff1d0) { const g = new T.RingGeometry(0.75, 1.35, 32, 1, 0, 2.3), a = g.attributes.position, m = new T.Mesh(g, new T.MeshBasicMaterial({ color, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); void a; m.position.copy(p); m.rotation.set(-0.5, yaw, 0.6); this.scene.add(m); this.items.push({ t: 0, life: 0.24, o: m, f: k => { m.rotation.z = 0.9 - k * 2.4; m.material.opacity = (1 - k) * 0.85; m.scale.setScalar(1 + k * 0.35); } }); }
  bolt(a, b, color, time, done) { const from = a.clone(), to = b.clone(), d = from.distanceTo(to), c = new T.Color(color), core = new T.Sprite(new T.SpriteMaterial({ map: softDot(), color, blending: T.AdditiveBlending, depthWrite: false, fog: false })); core.scale.setScalar(1.1); this.scene.add(core); this.items.push({ t: 0, life: time, o: core, done, f: k => { v.lerpVectors(from, to, k); v.y += Math.sin(k * Math.PI) * d * 0.07; core.position.copy(v); for (let i = 0; i < 2; i++) this.glow.add({ x: v.x + (this.r() - 0.5) * 0.2, y: v.y + (this.r() - 0.5) * 0.2, z: v.z + (this.r() - 0.5) * 0.2, life: 0.45, s0: 0.42, s1: 0.03, r: c.r, gr: c.g, b: c.b, a: 0.7 }); } }); }
  // Dragon breath: a roaring cone that follows the mouth
  breath(from, to, kind, secs = 0.95) { const c = new T.Color(TINT[kind] || TINT.fire), end = to.clone(), o = new T.Object3D(), smoky = kind === 'poison' || kind === 'steam' || kind === 'necrotic' || kind === 'cold'; if (kind === 'cold') c.multiplyScalar(0.5); if (kind === 'steam') c.set(0xdfe8ee); this.scene.add(o); this.items.push({ t: 0, life: secs, o, f: k => { from(v); const d = v.distanceTo(end), n = kind === 'lightning' ? 9 : kind === 'acid' ? 22 : 7; w.subVectors(end, v).normalize(); for (let i = 0; i < n; i++) { if (kind === 'lightning' || kind === 'acid') { const q = this.r(), j = kind === 'acid' ? 0.4 : 0.7 * Math.sin(q * 3.14); this.glow.add({ x: v.x + w.x * d * q + (this.r() - 0.5) * j, y: v.y + w.y * d * q + (this.r() - 0.5) * j, z: v.z + w.z * d * q + (this.r() - 0.5) * j, life: 0.16 + this.r() * 0.2, s0: 0.7, s1: 0.1, r: c.r * 1.7, gr: c.g * 1.7, b: c.b * 1.7 }); continue; } const sp = 13 + this.r() * 7, s = 0.24; const mist = smoky && i % 2, m2 = mist && kind === 'cold' ? 1.9 : 1.5; (mist ? this.dust : this.glow).add({ x: v.x, y: v.y, z: v.z, vx: (w.x + (this.r() - 0.5) * s) * sp, vy: (w.y + (this.r() - 0.5) * s) * sp, vz: (w.z + (this.r() - 0.5) * s) * sp, drag: 0.7, life: d / 14 * (0.8 + this.r() * 0.5), s0: 0.35, s1: 1.9 + this.r(), a: smoky ? 0.45 : 0.6, r: c.r * m2, gr: c.g * (kind === 'cold' ? m2 : 0.8 + this.r() * 0.8), b: c.b * (kind === 'cold' ? m2 : 1.3) }); } if (k > 0.05) { v.lerp(end, Math.min(0.6, k * 1.1)); this.flash(v, TINT[kind] || TINT.fire, 110, 0.3); } } }); }
  arrow(a, b, time, done) { const m = new T.Mesh(new T.CylinderGeometry(0.025, 0.025, 1, 5), new T.MeshStandardMaterial({ color: 0xd9c8a0 })); m.quaternion.setFromUnitVectors(UP, w.subVectors(b, a).normalize()); const f0 = a.clone(), t0 = b.clone(); this.scene.add(m); this.items.push({ t: 0, life: time, o: m, done, f: k => m.position.lerpVectors(f0, t0, k) }); }
  heal(f) { f.center(v); for (let i = 0; i < 22; i++) { const a = this.r() * 6.28, R = f.radius * (0.7 + this.r() * 0.7); this.glow.add({ x: v.x + Math.cos(a) * R, y: f.root.position.y + this.r() * 0.6, z: v.z + Math.sin(a) * R, vy: 1.4 + this.r() * 1.6, life: 0.9 + this.r() * 0.7, s0: 0.24, s1: 0.03, r: 0.45, gr: 1.3, b: 0.65 }); } this.flash(v, 0x86ffb0, 26, 0.9); }

  // Conditions you can see from the sofa
  conditions(f, dt, t) {
    if (!f.model || !f.root.visible) return; const p = f.root.position, h = f.isDown() ? 0.5 : f.height, R = f.radius, r = this.r, chance = k => r() < k * dt, has = n => f.has(n);
    const mote = (o) => this.glow.add(Object.assign({ x: p.x + (r() - 0.5) * R * 2, y: p.y + r() * h, z: p.z + (r() - 0.5) * R * 2, life: 1, s0: 0.14, s1: 0.03 }, o));
    if (has('Burning')) { for (let n = 120 * Math.min(dt, 0.1) + r(); n > 1; n--) { const a = r() * 6.28, up = r(), wide = Math.max(R, h * 0.36), q = wide * (0.95 - up * 0.35 + r() * 0.25), big = 0.2 + wide * 0.24; this.glow.add({ x: p.x + Math.cos(a) * q, y: p.y + h * up * 0.8, z: p.z + Math.sin(a) * q, vy: 1.5 + r() * 1.6, life: 0.5 + r() * 0.4, s0: big, s1: 0.04, r: 1.8, gr: 0.38 + r() * 0.32, b: 0.08 }); } if (chance(5)) this.dust.add({ x: p.x, y: p.y + h, z: p.z, vy: 1.3, life: 1.4, s0: 0.2, s1: 0.6, a: 0.35, r: 0.12, gr: 0.11, b: 0.1 }); }
    const lit = f.seen('flames'); if (lit && !f.isDown()) for (let n = 60 * Math.min(dt, 0.1) + r(); n > 1; n--) { const a = r() * 6.28, q = R * 1.25 + r() * 0.12, ice = lit === 'cold'; this.glow.add({ x: p.x + Math.cos(a) * q, y: p.y + h * r() * 0.7, z: p.z + Math.sin(a) * q, vx: -Math.sin(a) * 1.4, vz: Math.cos(a) * 1.4, vy: 0.9 + r(), life: 0.45 + r() * 0.3, s0: 0.24 + R * 0.16, s1: 0.02, r: ice ? 0.35 : 1.7, gr: ice ? 0.8 : 0.55, b: ice ? 1.7 : 0.1 }); }
    const lamp = f.seen('glow'); if (lamp && !f.isDown() && f.hand) { // a torch, a lantern, or a Light spell
      const hot = lamp === 'fire', q = f.hand(v); q.y += 0.25; if (chance(hot ? 26 : 12)) this.glow.add({ x: q.x + (r() - 0.5) * 0.12, y: q.y, z: q.z + (r() - 0.5) * 0.12, vy: hot ? 1.1 + r() * 0.6 : 0.25, life: hot ? 0.45 : 0.9, s0: hot ? 0.3 : 0.22, s1: 0.03, r: hot ? 1.7 : 1.2, gr: hot ? 0.75 : 1.2, b: hot ? 0.16 : 1.4 });
      if (chance(6)) this.glow.add({ x: q.x, y: q.y, z: q.z, life: 0.8, s0: 3.2, s1: 3.6, a: 0.1, fadeIn: 0.4, r: hot ? 1.3 : 0.9, gr: hot ? 0.75 : 0.95, b: hot ? 0.3 : 1.1 });
    }
    if (f.lift > 0.3 && chance(14)) this.dust.add({ x: p.x + (r() - 0.5) * R * 2, y: p.y + 0.1, z: p.z + (r() - 0.5) * R * 2, vy: -0.9, life: 0.7, s0: 0.12, s1: 0.4, a: 0.2, r: 0.85, gr: 0.9, b: 1 });
    this.shell(f, dt);
    if (has('Poisoned') && chance(9)) this.dust.add({ x: p.x + (r() - 0.5) * R * 1.6, y: p.y + h * (0.5 + r() * 0.5), z: p.z + (r() - 0.5) * R * 1.6, vy: 0.7, life: 1.3, s0: 0.12, s1: 0.3, a: 0.75, r: 0.42, gr: 0.85, b: 0.2 });
    if (has('Raging') && chance(26)) mote({ vy: 1.6 + r(), r: 1.6, gr: 0.35, b: 0.12, s0: 0.2 });
    if ((has('Blessed') || has('Hastened') || has('Helped')) && chance(8)) mote({ vy: 0.7, r: 1.4, gr: 1.1, b: has('Hastened') ? 1.6 : 0.5 });
    if (has('Frightened') && chance(5)) this.dust.add({ x: p.x, y: p.y + h, z: p.z, vx: (r() - 0.5) * 2, vy: 1.4, vz: (r() - 0.5) * 2, g: 5, life: 0.6, s0: 0.1, s1: 0.06, a: 0.9, r: 0.75, gr: 0.88, b: 1 });
    if (has('Paralyzed') && chance(12)) mote({ life: 0.2, r: 0.9, gr: 1.1, b: 2, s0: 0.26 });
    if (f.limp > 0.3 && !f.isDown() && chance(1.6 * f.limp)) this.dust.add({ x: p.x + (r() - 0.5) * 0.4, y: p.y + h * 0.5, z: p.z + (r() - 0.5) * 0.4, vy: -0.2, g: 7, life: 0.7, s0: 0.1, s1: 0.08, a: 1, r: 0.55, gr: 0.03, b: 0.03 });
    if (!f.isDown()) { const em = f.look.aura || (f.rig && f.rig.emits); if (em === 'fire' && chance(16)) this.glow.add({ x: p.x + (r() - 0.5) * R * 1.4, y: p.y + h * (0.25 + r() * 0.65), z: p.z + (r() - 0.5) * R * 1.4, vy: 1.4 + r() * 1.4, life: 0.8, s0: 0.3 * Math.sqrt(f.look.scale), s1: 0.03, r: 1.8, gr: 0.6, b: 0.12 }); if (em === 'greenfire' && chance(24)) this.glow.add({ x: p.x + (r() - 0.5) * 0.7, y: p.y + h * 0.7 + r() * 0.4, z: p.z + (r() - 0.5) * 0.7, vy: 1.5, life: 0.7, s0: 0.5, s1: 0.04, r: 0.5, gr: 1.4, b: 0.35, a: 0.7 }); if ((em === 'cold' || em === 'necrotic') && chance(5)) this.dust.add({ x: p.x + (r() - 0.5) * R * 2, y: p.y + r() * 0.5, z: p.z + (r() - 0.5) * R * 2, vy: 0.3, life: 1.8, s0: 0.5, s1: 1.2, a: 0.22, fadeIn: 0.3, r: em === 'cold' ? 0.7 : 0.1, gr: em === 'cold' ? 0.9 : 0.07, b: em === 'cold' ? 1 : 0.14 }); if (em === 'air' && chance(14)) this.dust.add({ x: p.x + (r() - 0.5) * R * 2.4, y: p.y + 0.1, z: p.z + (r() - 0.5) * R * 2.4, vy: 2.4, life: 1, s0: 0.12, s1: 0.2, a: 0.5, r: 0.8, gr: 0.78, b: 0.7 }); }
    const spin = (key, make, place) => { let o = f.fx[key]; if (has(key)) { if (!o) { o = f.fx[key] = make(); this.scene.add(o); } o.visible = f.mode !== 'fall'; place(o); } else if (o) { this.scene.remove(o); o.traverse(m => m.geometry && m.geometry.dispose()); delete f.fx[key]; } };
    const stars = () => { const g = new T.Group(); for (let i = 0; i < 4; i++) { const s = new T.Mesh(new T.OctahedronGeometry(0.1), new T.MeshBasicMaterial({ color: 0xffe27a, fog: false })); const a = i / 4 * 6.28; s.position.set(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5); g.add(s); } return g; };
    spin('Confused', stars, o => { o.position.set(p.x, p.y + h * 1.06, p.z); o.scale.setScalar(R * 1.8); o.rotation.y = -t * 1.5; });
    spin('Stunned', stars, o => { o.position.set(p.x, p.y + h * 1.06, p.z); o.scale.setScalar(R * 1.8); o.rotation.y = t * 3.4; });
    const coils = (col, n) => () => { const g = new T.Group(), m = new T.MeshStandardMaterial({ color: col, roughness: 1 }); for (let i = 0; i < n; i++) { const c = colorMesh(new T.TorusGeometry(1, 0.085, 6, 22), m); c.rotation.set(Math.PI / 2 + (i - 1) * 0.16, 0, i); c.position.y = 0.32 + i * 0.27; g.add(c); } return g; };
    spin('Restrained', coils(0x6c8a3c, 4), o => { o.position.copy(p); o.scale.set(R * 1.05, f.height * 0.52, R * 1.05); });
    spin('Grappled', coils(0x9a7446, 2), o => { o.position.copy(p); o.scale.set(R * 1.05, f.height * 0.55, R * 1.05); });
    spin('Blinded', () => { const m = colorMesh(new T.TorusGeometry(1, 0.3, 6, 20), new T.MeshStandardMaterial({ color: 0x101018, roughness: 1 })); m.rotation.x = Math.PI / 2; const g = new T.Group(); g.add(m); return g; }, o => { const b = f.bones && f.bones.head; if (b) { b.getWorldPosition(o.position); o.position.y += 0.42 * f.look.scale; } else o.position.set(p.x, p.y + h * 0.85, p.z); o.scale.setScalar(0.5 * f.look.scale); });
    // Concentration: a slow ring of runes at the feet
    let c = f.fx.conc; if (f.c.concentrating && !f.isDown()) { if (!c) { c = f.fx.conc = new T.Mesh(conc(), new T.MeshBasicMaterial({ map: runes(), color: 0xb89cff, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); c.rotation.x = -Math.PI / 2; this.scene.add(c); } c.position.set(p.x, p.y + 0.12, p.z); c.scale.setScalar(R * 1.8); c.rotation.z = t * 0.5; } else if (c) { this.scene.remove(c); delete f.fx.conc; }
  }
  // Shield of Faith, Sanctuary: a skin of light that only shows at its edge
  shell(f, dt) {
    let s = f.fx.shell; const on = f.seen('shell') && !f.isDown() && f.mode !== 'fall'; if (!on && !s) return;
    if (!s) { s = f.fx.shell = new T.Mesh(new T.SphereGeometry(1, 28, 20), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying float e; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*normal); e=1.-abs(dot(n,normalize(-m.xyz))); gl_Position=projectionMatrix*m; }', fragmentShader: 'varying float e; uniform float k; void main(){ gl_FragColor=vec4(vec3(1.,.82,.45)*pow(e,3.2)*k,1.); }' })); this.scene.add(s); }
    const u = s.material.uniforms.k; u.value = damp(u.value, on ? 0.5 : 0, 5, dt); s.position.copy(f.root.position).y += f.height * 0.52; s.scale.set(Math.max(f.radius * 1.7, f.height * 0.5), f.height * 0.68, Math.max(f.radius * 1.7, f.height * 0.5));
    if (!on && u.value < 0.01) { this.scene.remove(s); s.geometry.dispose(); s.material.dispose(); delete f.fx.shell; }
  }
  drop(f) { Object.values(f.fx).forEach(o => this.scene.remove(o)); f.fx = {}; }
  update(dt) {
    this.glow.update(dt); this.dust.update(dt);
    for (const o of this.lights) { o.t += dt; o.l.intensity = o.i * Math.max(0, 1 - o.t / o.life) ** 2; }
    // Effects may start others while they run or end, so work through the list with a fresh one to add to
    const run = this.items; this.items = []; const keep = run.filter(i => { i.t += dt; const k = Math.min(1, i.t / i.life); i.f(k); if (k < 1) return true; this.scene.remove(i.o); if (i.o.geometry && !i.o.geometry.userData.shared) i.o.geometry.dispose(); if (i.done) i.done(); return false; }); this.items = keep.concat(this.items);
  }
}
let _ring; function conc() { if (_ring) return _ring; const g = _ring = new T.RingGeometry(0.9, 1.25, 40), uv = g.attributes.uv, ps = g.attributes.position; g.userData.shared = true; for (let i = 0; i < uv.count; i++) uv.setXY(i, Math.atan2(ps.getY(i), ps.getX(i)) / 6.283 * 4, Math.hypot(ps.getX(i), ps.getY(i)) > 1.05 ? 1 : 0); return g; }
let _runes; function runes() { if (_runes) return _runes; _runes = canvasTex(256, (g, s) => { g.fillStyle = '#fff'; g.font = '150px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; ['ᚱ', 'ᛟ', 'ᚦ'].forEach((c, i) => g.fillText(c, s * (i + 0.5) / 3, s * 0.5)); g.fillRect(0, 0, s, 8); g.fillRect(0, s - 8, s, 8); }); _runes.wrapS = T.RepeatWrapping; return _runes; }

const PALE = new T.Color(0xcfc6c0);
// ── Fog you can see: sheets drifting through the gorge, wisps on the banks ──
export class Mist {
  constructor(scene, place, depth) {
    const tex = canvasTex(256, (g, s) => { const id = g.createImageData(s, s); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const wrap = (fx, fy, k) => { const X = x / s * k, Y = y / s * k, a = smooth(x / s), b = smooth(y / s); return lerp(lerp(noise(X + fx, Y + fy), noise(X - k + fx, Y + fy), a), lerp(noise(X + fx, Y - k + fy), noise(X - k + fx, Y - k + fy), a), b); }; const n = wrap(3, 9, 5) * 0.62 + wrap(20, 4, 11) * 0.38; const i = (y * s + x) * 4; id.data[i] = id.data[i + 1] = id.data[i + 2] = 255; id.data[i + 3] = clamp(n * 0.75 + 0.45, 0, 1) * 255; } g.putImageData(id, 0, 0); });
    tex.wrapS = tex.wrapT = T.RepeatWrapping; this.tex = tex; this.sheets = []; this.group = new T.Group(); scene.add(this.group);
    const ys = place.gorge ? [-2.6, -3.9, -5.4, -7.2, -9.4, -12] : [0.5];
    ys.forEach((y, k) => { const m = new T.Mesh(new T.PlaneGeometry(place.gorge ? place.half * 2 + 5 : 70, 92), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { map: { value: tex }, t: { value: 0 }, col: { value: new T.Color() }, a: { value: 0 }, k: { value: k }, hole: { value: new T.Vector3(0, 0, 0) } }, vertexShader: 'varying vec2 u; varying vec3 W; void main(){ u=uv; vec4 w=modelMatrix*vec4(position,1.); W=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform sampler2D map; uniform float t,a,k; uniform vec3 col,hole; varying vec2 u; varying vec3 W; void main(){ vec2 p=W.xz*.03; float n=texture2D(map,p*vec2(1.,.8)+vec2(t*.006+k*.37,t*(.011+k*.002))).a*texture2D(map,p*2.3-vec2(t*.009,t*.005+k*.21)).a; float e=smoothstep(0.,.1,u.x)*smoothstep(1.,.9,u.x)*smoothstep(0.,.12,u.y)*smoothstep(1.,.88,u.y); float d=length(cameraPosition-W); float near=smoothstep(1.5,7.,d)*smoothstep(.02,.16,abs(cameraPosition.y-W.y)/d); float h=1.-hole.z*(1.-smoothstep(2.,8.,length(W.xz-hole.xy))); gl_FragColor=vec4(col*(1.06-k*.09),smoothstep(.1,.62,n)*a*e*near*h); }' })); m.rotation.x = -Math.PI / 2; m.position.set(0, y, place.zc || 0); m.renderOrder = 4 - k * 0.1; this.sheets.push(m); this.group.add(m); });
    this.wisps = []; const r = rng(4); for (let i = 0; i < 16; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: softDot(), transparent: true, depthWrite: false, opacity: 0, fog: false })); const far = i % 3 !== 0; s.userData = { x: (r() - 0.5) * 60, z: far ? -9 - r() * 22 : (place.zc || 0) - 3 + r() * 6, y: far ? 0.5 + r() * 3 : -2.4 - r(), v: 0.35 + r() * 0.6, o: 0.5 + r() * 0.5 }; s.scale.set(13 + r() * 12, 3.4 + r() * 2.6, 1); s.renderOrder = 5; this.wisps.push(s); this.group.add(s); }
    this.amount = 0.5; this.shown = 0.5; this.hole = 0; this.holeTo = 0; this.holeAt = new T.Vector2();
  }
  update(dt, t, color) {
    this.shown = damp(this.shown, this.amount, 1.2, dt); this.hole = damp(this.hole, this.holeTo, 1.6, dt);
    this.sheets.forEach((m, k) => { const u = m.material.uniforms; u.t.value = t; u.col.value.copy(color).lerp(PALE, 0.3).multiplyScalar(1.12); u.a.value = clamp(this.shown * (0.75 + k * 0.12) + (k > 2 ? 0.12 : 0), 0, 0.92) * (1 - 0.82 * (this.deep || 0)); u.hole.value.set(this.holeAt.x, this.holeAt.y, this.hole); });
    this.wisps.forEach(s => { const d = s.userData; d.x += d.v * dt; if (d.x > 34) d.x = -34; s.position.set(d.x, d.y + Math.sin(t * 0.3 + d.z) * 0.3, d.z); s.material.color.copy(color).lerp(PALE, 0.3).multiplyScalar(1.1); s.material.opacity = Math.max(0, this.shown - 0.12) * 0.42 * d.o * smooth((34 - Math.abs(d.x)) / 9); });
  }
}

export class Weather {
  constructor(scene, kind) { this.kind = kind; const n = kind === 'snow' ? 1400 : 1100; this.n = n; const r = rng(2), seg = kind === 'snow' ? 1 : 2; this.p = new Float32Array(n * 3 * seg); this.s = Array.from({ length: n }, () => [(r() - 0.5) * 44, r() * 26, (r() - 0.5) * 36, 0.7 + r() * 0.6]); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.p, 3)); this.o = kind === 'snow' ? new T.Points(g, new T.PointsMaterial({ map: softDot(), size: 0.16, transparent: true, depthWrite: false, opacity: 0.85, color: 0xeef4ff })) : new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xa9c0d4, transparent: true, opacity: 0.28 })); this.o.frustumCulled = false; scene.add(this.o); }
  update(dt, t, c) { const snow = this.kind === 'snow', sp = snow ? 2.2 : 26; this.s.forEach((s, i) => { s[1] -= sp * s[3] * dt; if (s[1] < -8) s[1] += 26; const x = c.x + s[0] + (snow ? Math.sin(t + i) * 0.5 : s[1] * 0.12), y = c.y + s[1] - 6, z = c.z + s[2]; if (snow) this.p.set([x, y, z], i * 3); else this.p.set([x, y, z, x + 0.09, y + 0.75, z], i * 6); }); this.o.geometry.attributes.position.needsUpdate = true; }
  dispose(scene) { scene.remove(this.o); this.o.geometry.dispose(); }
}

// ── Something moving underneath ──────────────────────────────
export class Lurker {
  constructor(scene, place) {
    this.zc = place.zc; this.g = new T.Group(); scene.add(this.g); this.on = false; this.t = 0; this.pass = -1; this.eyesO = 0; const N = this.N = 64;
    const mat = new T.MeshStandardMaterial({ color: 0x17383d, roughness: 0.38, metalness: 0.15, flatShading: true });
    const s = new T.CylinderGeometry(0.92, 1, 1.15, 9, 1); s.rotateX(Math.PI / 2); { const p = s.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.75) p.setY(i, p.getY(i) * 1.18); s.computeVertexNormals(); }
    this.body = new T.InstancedMesh(s, mat, N); this.body.castShadow = true; this.body.frustumCulled = false; const f = new T.ConeGeometry(0.36, 1.5, 4); f.scale(0.35, 1, 1); f.translate(0, 1.35, 0); f.rotateX(-0.45); this.fins = new T.InstancedMesh(f, new T.MeshStandardMaterial({ color: 0x35505a, roughness: 0.5, flatShading: true }), N); this.fins.frustumCulled = false;
    this.head = new T.Group(); const skull = colorMesh(new T.IcosahedronGeometry(1.35, 1), mat); skull.scale.set(1.05, 0.72, 1.7); const jaw = colorMesh(new T.IcosahedronGeometry(1, 1), mat); jaw.scale.set(1, 0.32, 1.65); jaw.position.set(0, -0.72, 0.35); this.jaw = jaw; this.head.add(skull, jaw); this.eyes = [];
    for (const k of [-1, 1]) { const e = new T.Sprite(new T.SpriteMaterial({ map: softDot(), color: 0xbaff5a, blending: T.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); e.scale.set(1.15, 0.75, 1); e.position.set(k * 0.95, 0.42, 1.35); e.renderOrder = 7; this.eyes.push(e); this.head.add(e); const h = colorMesh(new T.ConeGeometry(0.2, 1.3, 5), mat); h.position.set(k * 0.7, 0.8, -0.7); h.rotation.set(-0.9, 0, -k * 0.35); this.head.add(h); }
    this.g.add(this.body, this.fins, this.head); this.g.visible = false;
  }
  stir() { this.pass = 0; }
  path(s, out) { const z = this.zc - 34 + s, near = Math.exp(-Math.pow((z - this.zc) / 11, 2)); out.set(Math.sin(z * 0.23 + 1) * 3.4 + (1 - near) * 1.2, -12.5 + near * 6.1 + Math.sin(z * 0.55) * 2.5 * (0.35 + near * 0.65), z); return out; }
  update(dt, t) {
    const T_PASS = 7.5; this.t += dt; if (this.pass >= 0) { this.pass += dt / T_PASS; if (this.pass > 1) this.pass = -1; }
    const swim = this.pass >= 0; this.g.visible = this.on || swim; if (!this.g.visible) return; this.body.visible = this.fins.visible = swim;
    if (swim) {
      const lead = this.pass * 104 - 6; let s = lead; for (let i = 0; i < this.N; i++) { this.path(s, v); this.path(s + 0.25, w); s -= 0.25 * 0.92 / v.distanceTo(w); const f = i / this.N, r = 1.35 * Math.min(1, 0.55 + i * 0.09) * (1 - f * f * 0.92); Q.setFromUnitVectors(SC.set(0, 0, 1), w.sub(v).normalize()); M.compose(v, Q, SC.set(r, r, 1)); this.body.setMatrixAt(i, M); M.compose(v, Q, SC.set(r * 0.9, i % 2 || i < 2 ? 0 : r, r * 0.9)); this.fins.setMatrixAt(i, M); } this.body.instanceMatrix.needsUpdate = this.fins.instanceMatrix.needsUpdate = true;
      this.path(lead + 1.2, this.head.position); this.path(lead + 2.4, w); this.head.lookAt(w); this.head.scale.setScalar(1.15); this.eyesO = 1; this.jaw.rotation.x = 0.12 + Math.sin(t * 2) * 0.06;
    } else { // waiting: just the eyes, drifting in the murk
      this.head.position.set(Math.sin(t * 0.21) * 2.6, -8.8 + Math.sin(t * 0.5) * 0.4, this.zc + 1.2 + Math.cos(t * 0.17) * 3); this.head.rotation.set(-0.75, Math.sin(t * 0.2) * 0.5, 0); this.head.scale.setScalar(1); const cyc = (t * 0.11) % 1; this.eyesO = damp(this.eyesO, cyc > 0.25 && cyc < 0.85 && (t % 4.3) > 0.16 ? 0.85 : 0, 9, dt);
    }
    this.head.children[0].visible = this.head.children[1].visible = swim; this.head.children.forEach((c, i) => { if (c.isMesh && i > 1) c.visible = swim; }); this.eyes.forEach(e => { e.material.opacity = this.eyesO; });
  }
}
