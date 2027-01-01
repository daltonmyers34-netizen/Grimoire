// Spells you can see from the sofa. Every kind of damage looks and moves like itself: fire rolls,
// ice stands up out of the floor, lightning forks, poison hangs around.
//   fly(W, kind, from, to, secs, done)   something thrown at one creature
//   touch(W, kind, f)                    what it does to them
//   blast(W, kind, p, R)                 everything within R of a spot
//   sweep(W, kind, a, end, line)         a cone, or a line, out of the caster
//   Zones                                spells that stay on the ground while someone concentrates
import { T, CELL, clamp, lerp, smooth, rng, canvasTex, softDot, colorMesh, noise } from './kit.js';
import { TINT } from './effects.js';
import { SpellWall } from './spellwalls.js';
const UP = new T.Vector3(0, 1, 0), r = rng(23), rnd = (a, b) => a + r() * (b - a), turn = () => r() * Math.PI * 2;
const share = g => { g.userData.shared = true; return g; };
const ROCK = share(new T.IcosahedronGeometry(1, 1)), SPIKE = share(new T.ConeGeometry(0.5, 1, 5).translate(0, 0.5, 0)), LINK = share(new T.CylinderGeometry(0.84, 1, 1, 7).translate(0, 0.5, 0)), DISC = share(new T.CircleGeometry(1, 40).rotateX(-Math.PI / 2)), RING = share(new T.TorusGeometry(1, 0.026, 6, 56).rotateX(Math.PI / 2));
const basic = (color, o) => new T.MeshBasicMaterial(Object.assign({ color, fog: false }, o)), light = (color, o) => basic(color, Object.assign({ transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }, o));
const solid = (color, glow = 0) => new T.MeshStandardMaterial({ color, roughness: 0.4, flatShading: true, emissive: color, emissiveIntensity: glow });

// What a spell is made of: its name when that says more than the damage type does
const NAMES = [[/\bweb\b/i, 'web'], [/entangle|vine|thorn|spike growth|grasping|plant growth|ensnaring/i, 'vines'], [/tentacle|hunger of/i, 'tendrils'], [/^darkness$|maddening/i, 'dark'], [/fog cloud|sleet|obscur/i, 'fog'], [/cloudkill|stinking|gas/i, 'poison'], [/ice storm|ice knife|blizzard/i, 'cold'], [/grease|mud/i, 'mud'], [/earthquake|erupting|tremor|shatter/i, 'thunder'], [/faerie fire|sleep|hypnotic|color spray|confusion|fear|enemies abound|slow/i, 'psychic'], [/wall of force|globe of|resilient sphere|forcecage|telekin/i, 'force'], [/moonbeam|sunbeam|sunburst|dawn|daylight|flame strike/i, 'radiant'], [/insect|swarm/i, 'swarm']];
export const lookOf = (name, type) => { const n = NAMES.find(x => x[0].test(name || '')); return n ? n[1] : TINT[String(type || '').toLowerCase()] && type ? String(type).toLowerCase() : ''; };
const COLOR = Object.assign({}, TINT, { web: 0xe8e4dc, vines: 0x6fa03c, tendrils: 0x6a3fa0, dark: 0x2a2438, fog: 0xb9c0c6, mud: 0x5a4630, swarm: 0x4a4030, '': 0xd8c79a });

const add = (W, o, life, f, done) => { W.scene.add(o); W.fx.items.push({ t: 0, life, o, f, done: () => { o.traverse(m => { if (m.material) m.material.dispose(); }); if (done) done(); } }); return o; };
const ground = (W, x, z) => { const g = { y: 0, n: new T.Vector3() }; W.surface(x, z, g); return g.y; };
const at = (W, x, z, up = 0) => new T.Vector3(x, ground(W, x, z) + up, z);
const inside = (p, R) => { const a = turn(), d = Math.sqrt(r()) * R; return [p.x + Math.cos(a) * d, p.z + Math.sin(a) * d]; };
const cloud = (W, p, R, n, col, a = 0.5, life = 2.6, big = 1) => { const c = new T.Color(col); for (let i = 0; i < n; i++) { const [x, z] = inside(p, R * 0.9), q = rnd(0.75, 1.15); W.fx.dust.add({ x, y: ground(W, x, z) + rnd(0.3, 1.8), z, vx: rnd(-0.4, 0.4), vy: rnd(0.05, 0.4), vz: rnd(-0.4, 0.4), drag: 0.5, life: life * rnd(0.6, 1.3), s0: rnd(1.1, 2) * big, s1: rnd(2.8, 4.4) * big, a, r: c.r * q, gr: c.g * q, b: c.b * q, fadeIn: 0.2 }); } };

// ── Marks on the ground ──
let _burn, _rays, _web; const burn = () => _burn || (_burn = canvasTex(128, (g, s) => { const id = g.createImageData(s, s); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const u = x / s * 2 - 1, w = y / s * 2 - 1, ang = Math.hypot(u, w), d = ang + (noise(u * 6 + 9, w * 6 + 3) - 0.5) * 0.3 + (noise(u * 17 + 2, w * 17) - 0.5) * 0.16, o = (y * s + x) * 4; id.data[o] = id.data[o + 1] = id.data[o + 2] = 255; id.data[o + 3] = 255 * smooth((0.86 - d) / 0.5) * smooth((1 - ang) / 0.16); } g.putImageData(id, 0, 0); }));
const web = () => _web || (_web = canvasTex(512, (g, s) => { g.translate(s / 2, s / 2); g.strokeStyle = '#fff'; g.lineCap = 'round'; const q = rng(5), N = 15, an = Array.from({ length: N }, (_, i) => (i + q() * 0.5) / N * 6.283); g.lineWidth = 2.6; an.forEach(a => { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * s * 0.49, Math.sin(a) * s * 0.49); g.stroke(); }); g.lineWidth = 1.7; for (let k = 1; k < 10; k++) an.forEach((a, i) => { const b = an[(i + 1) % N] + (i === N - 1 ? 6.283 : 0), R = s * 0.05 * k * (0.94 + q() * 0.12), m = (a + b) / 2; g.beginPath(); g.moveTo(Math.cos(a) * R, Math.sin(a) * R); g.quadraticCurveTo(Math.cos(m) * R * 0.8, Math.sin(m) * R * 0.8, Math.cos(b) * R, Math.sin(b) * R); g.stroke(); }); }));
const rays = () => _rays || (_rays = canvasTex(128, (g, s) => { const l = g.createLinearGradient(0, s, 0, 0); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(0.07, 'rgba(255,255,255,.9)'); l.addColorStop(0.45, 'rgba(255,255,255,.4)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, s, s); g.globalCompositeOperation = 'destination-in'; g.fillStyle = '#fff'; const q = rng(8); g.globalAlpha = 1; for (let x = 0; x < s; x += 4) { g.globalAlpha = 0.35 + q() * 0.65; } }));
function mark(W, p, R, color, secs, a = 0.8, tex = burn()) {
  const m = new T.Mesh(DISC, basic(color, { map: tex, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4 })); m.position.copy(at(W, p.x, p.z, 0.07)); m.rotation.y = turn(); m.scale.setScalar(R); m.renderOrder = 1; if (W.place && W.place.gorge && Math.abs(p.x) < W.place.half + R) return; // nothing to scorch in mid-air
  add(W, m, secs, k => { m.material.opacity = a * Math.min(1, k * secs * 6) * (1 - smooth((k - 0.65) / 0.35)); });
}

// ── Lightning: a ribbon that finds a new way down every few frames ──
function zap(W, from, to, secs = 0.4, wide = 0.16, forks = 2, color = 0xbfd0ff) {
  const N = Math.round(clamp(from.distanceTo(to) * 1.3, 6, 34)), g = new T.BufferGeometry(), pos = new Float32Array((N + 1) * 6), idx = []; for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new T.Mesh(g, light(color)); m.frustumCulled = false; m.renderOrder = 7; const a = from.clone(), b = to.clone(), d = new T.Vector3().subVectors(b, a), L = d.length(), s1 = new T.Vector3().crossVectors(d, Math.abs(d.y) > L * 0.9 ? new T.Vector3(1, 0, 0) : UP).normalize(), s2 = new T.Vector3().crossVectors(d, s1).normalize(), c = new T.Vector3(), side = new T.Vector3(), pts = []; let next = 0;
  add(W, m, secs, k => {
    const t = k * secs; if (t >= next) { next = t + 0.045; for (let i = 0; i <= N; i++) { const e = Math.sin(i / N * Math.PI), j = clamp(L * 0.045, 0.12, 0.62) * (i && i < N ? 0.5 + e * 0.5 : 0); pts[i] = c.copy(a).addScaledVector(d, i / N).addScaledVector(s1, rnd(-j, j)).addScaledVector(s2, rnd(-j, j)).clone(); } if (forks && r() < 0.8) { const p = pts[Math.floor(rnd(1, N - 1))], b2 = Math.min(5, L * 0.3); zap(W, p, p.clone().addScaledVector(d, b2 / L * 0.8).addScaledVector(s1, rnd(-0.8, 0.8) * b2).addScaledVector(s2, rnd(-0.8, 0.8) * b2), 0.09, wide * 0.5, 0, color); } }
    side.subVectors(W.camera.position, a).cross(d).normalize(); pts.forEach((p, i) => { const q = wide * (0.75 + 0.5 * Math.sin(i * 7.3 + t * 90)); pos.set([p.x + side.x * q, p.y + side.y * q, p.z + side.z * q, p.x - side.x * q, p.y - side.y * q, p.z - side.z * q], i * 6); }); g.attributes.position.needsUpdate = true; m.material.opacity = (r() < 0.12 ? 0.35 : 1) * (1 - smooth((k - 0.6) / 0.4));
  }, () => g.dispose());
  if (forks) { const h = new T.Vector3(); for (let i = 0; i < 12; i++) { h.lerpVectors(a, b, i / 11); W.fx.glow.add({ x: h.x, y: h.y, z: h.z, life: secs * 0.8, s0: wide * 9, s1: 0.4, a: 0.28, r: 0.7, gr: 0.85, b: 1.7 }); } W.fx.flash(b, 0xb8c8ff, 190, 0.3); }
}

// ── Things that stand up out of the ground and go again ──
function spikes(W, p, R, n, color, tall, secs = 2.4) {
  const mat = solid(color, 0.22), clumps = Math.max(1, Math.round(n / 3)); for (let j = 0; j < clumps; j++) {
    const [cx, cz] = inside(p, R * 0.9), edge = Math.hypot(cx - p.x, cz - p.z) / R, H = tall * rnd(0.75, 1.25) * (1.2 - edge * 0.55), late = edge * 0.22;
    for (let i = 0; i < 3; i++) {
      const g = turn(), h = i ? H * rnd(0.4, 0.65) : H, x = cx + (i ? Math.cos(g) * H * 0.13 : 0), z = cz + (i ? Math.sin(g) * H * 0.13 : 0), m = colorMesh(SPIKE, mat); m.position.copy(at(W, x, z, -0.1)); m.rotation.set((z - p.z) / R * 0.35 + (i ? Math.sin(g) * 0.35 : 0), turn(), -(x - p.x) / R * 0.35 - (i ? Math.cos(g) * 0.35 : 0)); const wd = h * rnd(0.19, 0.26);
      add(W, m, secs + late, k => { const t = k * (secs + late) - late - i * 0.03; m.visible = t > 0; const up = t < 0.16 ? 1.12 * smooth(t / 0.16) : lerp(1.12, 1, clamp((t - 0.16) / 0.1, 0, 1)), out = smooth((k - 0.8) / 0.2); m.scale.set(wd * (1 - out * 0.4), Math.max(0.001, h * up * (1 - out)), wd * (1 - out * 0.4)); });
    }
  }
}
// Vines, tentacles, dark hands: a chain of links that reaches up, sways and lets go
function arm(mat, h) {
  const g = new T.Group(), ph = turn(), L = 10, links = [], fat = h * 0.075, curl = rnd(0.12, 0.26); let q = g; g.rotation.y = turn();
  for (let j = 0; j < L; j++) { const o = new T.Group(), m = colorMesh(LINK, mat), w = fat * Math.pow(0.84, j); o.position.y = j ? h / L : 0; m.scale.set(w, h / L * 1.12, w); o.add(m); q.add(o); links.push(o); q = o; }
  return { g, pose(t, up) { g.scale.setScalar(Math.max(0.001, up)); links.forEach((o, j) => { o.rotation.x = curl * (j / L) * 2.4 * up + 0.13 * Math.sin(t * 3 + ph + j * 0.6); o.rotation.z = 0.1 * Math.cos(t * 2.3 + ph + j * 0.8); }); } };
}
const plant = color => new T.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true });
function tendrils(W, p, R, n, color, tall, secs = 2.6) {
  const mat = plant(color); for (let i = 0; i < n; i++) { const [x, z] = inside(p, R * 0.88), A = arm(mat, tall * rnd(0.65, 1.2)), late = rnd(0, 0.35); A.g.position.copy(at(W, x, z, -0.05)); add(W, A.g, secs + late, k => { const t = k * (secs + late) - late; A.g.visible = t > 0; A.pose(t, smooth(t / 0.45) * (1 - smooth((k - 0.8) / 0.2))); }); }
}
const ring = (W, p, R, color, secs, from = 0.1, rise = 0, late = 0) => { const m = new T.Mesh(RING, light(color)); m.position.copy(p); add(W, m, secs + late, k => { const q = clamp((k * (secs + late) - late) / secs, 0, 1); m.visible = q > 0; m.scale.setScalar(Math.max(0.01, lerp(from, R, 1 - (1 - q) * (1 - q)))); m.position.y = p.y + rise * q; m.material.opacity = Math.sin(Math.min(1, q * 1.4 + 0.25) * Math.PI) * 0.75; }); };
function shafts(W, p, R, n, color, secs) {
  const geo = new T.CylinderGeometry(1, 1, 1, 12, 1, true).translate(0, 0.5, 0); geo.userData.shared = true;
  for (let i = 0; i < n; i++) { const [x, z] = i ? inside(p, R * 0.9) : [p.x, p.z], m = new T.Mesh(geo, light(color, { map: rays() })), w = i ? rnd(0.2, 0.75) : R * 0.32, late = rnd(0, 0.35), o0 = rnd(0.14, 0.32); m.position.copy(at(W, x, z)); add(W, m, secs + late, k => { const t = clamp((k * (secs + late) - late) / secs, 0, 1); m.scale.set(w * (1 - t * 0.5), 14, w * (1 - t * 0.5)); m.material.opacity = o0 * smooth(t / 0.1) * (1 - smooth((t - 0.45) / 0.55)); }, i === n - 1 ? () => W.after(1, () => geo.dispose()) : null); }
  const g = new T.Mesh(DISC, light(color, { map: softDot() })); g.position.copy(at(W, p.x, p.z, 0.1)); g.scale.setScalar(R * 1.15); add(W, g, secs, k => { g.material.opacity = 0.4 * smooth(k / 0.12) * (1 - smooth((k - 0.4) / 0.6)); });
  const c = new T.Color(color); for (let i = 0; i < 60; i++) { const [x, z] = inside(p, R); W.fx.glow.add({ x, y: ground(W, x, z) + rnd(1, 8), z, vy: -rnd(1, 3), life: rnd(0.8, 2), s0: 0.22, s1: 0.03, r: c.r * 1.6, gr: c.g * 1.6, b: c.b * 1.6 }); }
}
function column(W, p, R, color, secs = 1.5) {
  const m = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0), light(color, { map: rays() })), core = new T.Mesh(m.geometry, light(0xffffff, { map: rays() })), g = new T.Group(); g.add(m, core); g.position.copy(at(W, p.x, p.z));
  add(W, g, secs, k => { const o = smooth(k / 0.12) * (1 - smooth((k - 0.55) / 0.45)); m.scale.set(R * lerp(0.6, 1, smooth(k * 5)), 15, R * lerp(0.6, 1, smooth(k * 5))); core.scale.set(R * 0.45, 15, R * 0.45); m.material.opacity = o * 0.3; core.material.opacity = o * 0.4; }, () => m.geometry.dispose());
  const c = new T.Color(color); for (let i = 0; i < 40; i++) { const [x, z] = inside(p, R); W.fx.glow.add({ x, y: g.position.y + rnd(2, 8), z, vy: -rnd(1.5, 4), life: rnd(0.7, 1.6), s0: 0.24, s1: 0.04, r: c.r * 1.6, gr: c.g * 1.6, b: c.b * 1.6 }); }
}
// Balls of flame, white in the middle and soot at the end, thrown out and rolling upward
const HEAT = [[0, 0xfff0c0], [0.16, 0xffc04a], [0.36, 0xff6a1c], [0.6, 0x6a2a14], [0.8, 0x1c1512], [1, 0x141010]].map(x => [x[0], new T.Color(x[1])]);
const heat = (k, out) => { let i = 1; while (i < HEAT.length - 1 && HEAT[i][0] < k) i++; const a = HEAT[i - 1], b = HEAT[i]; return out.copy(a[1]).lerp(b[1], clamp((k - a[0]) / (b[0] - a[0]), 0, 1)); };
const flame = () => new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, emissiveIntensity: 0.85 }), burnAt = (m, k) => { heat(clamp(k, 0, 1), m.color); m.emissive.copy(m.color); m.emissiveIntensity = 0.95 * (1 - smooth((k - 0.4) / 0.3)); };
function fireball(W, p, R) {
  const n = 46, s = clamp(R / 8, 0.5, 1.3); for (let i = 0; i < n; i++) {
    const m = new T.Mesh(ROCK, flame()), a = turn(), d = Math.sqrt(r()) * R * 0.82, x = Math.cos(a) * d, z = Math.sin(a) * d, big = rnd(0.55, 1.6) * s * (1.25 - d / R * 0.55), hi = rnd(0.3, 3.4) * s * (1.25 - d / R), life = rnd(0.7, 1.35), y0 = ground(W, p.x + x, p.z + z), lag = rnd(-0.06, 0.16), sx = rnd(0.8, 1.2), sy = rnd(0.8, 1.25), sp = rnd(-3, 3); m.rotation.set(turn(), turn(), 0);
    add(W, m, life, k => { const o = 1 - Math.pow(1 - k, 3); m.position.set(p.x + x * o, Math.max(p.y * (1 - o), y0) + hi * o + k * k * 1.9, p.z + z * o); m.rotation.y = sp * o; const q = Math.max(0.001, big * smooth(k / 0.16) * (1 - smooth((k - 0.42) / 0.58))); m.scale.set(q * sx, q * sy, q); burnAt(m.material, k * 0.95 + lag); });
  }
  W.fx.burst(p, 0xffa040, 80, R * 1.5, 0.26, { life: 1.1 }); W.after(0.3, () => cloud(W, p, R * 0.8, 34, 0x2c2624, 0.42, 2.6, 1.2)); W.fx.flash(p.clone().setY(p.y + 1.5), 0xff8030, 260, 1); mark(W, p, R * 0.9, 0x0a0706, 14, 0.75);
}

// ── One creature ──
export function fly(W, kind, from, to, secs, done) {
  const c = new T.Color(COLOR[kind] || COLOR['']), G = W.fx.glow, v = new T.Vector3();
  if (kind === 'lightning') { zap(W, from, to, 0.42, 0.14, 2); W.after(0.05, done); return; }
  if (kind === 'radiant' || kind === 'psychic') { done(); return; } // comes from above, or from inside their own head
  if (kind === 'force') { for (let i = 0; i < 3; i++) { const m = new T.Mesh(SPIKE, light(0xd9a8ff)), bend = new T.Vector3((i - 1) * 2.2, 1.4 + (i % 2) * 0.9, (i - 1) * 0.8), a = from.clone(), b = to.clone(), life = secs * 1.25 + i * 0.09, last = a.clone(); add(W, m, life, k => { v.lerpVectors(a, b, k).addScaledVector(bend, Math.sin(k * Math.PI)); m.quaternion.setFromUnitVectors(UP, last.sub(v).negate().normalize()); if (!last.lengthSq()) m.visible = false; else m.visible = true; last.copy(v); m.position.copy(v); m.scale.set(0.22, 0.8, 0.22); G.add({ x: v.x, y: v.y, z: v.z, life: 0.4, s0: 0.5, s1: 0.05, r: 1.3, gr: 0.75, b: 1.8, a: 0.7 }); }, i ? null : done); } return; }
  const solidOne = kind === 'cold' ? new T.Mesh(SPIKE, solid(0xc6ecff, 0.5)) : kind === 'fire' ? new T.Mesh(ROCK, basic(0xffd070)) : kind === 'necrotic' ? new T.Mesh(ROCK, basic(0x1a1026)) : new T.Mesh(ROCK, light(COLOR[kind] || COLOR['']));
  const size = kind === 'cold' ? 1 : kind === 'fire' ? 0.24 : 0.2, d = from.distanceTo(to), arc = kind === 'acid' || kind === 'poison' ? 0.16 : 0.04, a = from.clone(), b = to.clone(); if (kind === 'cold') solidOne.quaternion.setFromUnitVectors(UP, v.subVectors(b, a).normalize());
  add(W, solidOne, secs, k => { v.lerpVectors(a, b, k); v.y += Math.sin(k * Math.PI) * d * arc; solidOne.position.copy(v); if (kind === 'cold') solidOne.scale.set(0.3, 1.3, 0.3); else solidOne.scale.setScalar(size); for (let i = 0; i < 3; i++) G.add({ x: v.x + rnd(-0.1, 0.1), y: v.y + rnd(-0.1, 0.1), z: v.z + rnd(-0.1, 0.1), vy: kind === 'fire' ? rnd(0, 0.9) : 0, life: rnd(0.25, 0.55), s0: 0.5, s1: 0.04, r: c.r * 1.3, gr: c.g * 1.3, b: c.b * 1.3, a: 0.6 }); if (kind === 'necrotic') W.fx.dust.add({ x: v.x, y: v.y, z: v.z, life: 0.6, s0: 0.5, s1: 0.9, a: 0.6, r: 0.06, gr: 0.03, b: 0.1 }); }, done);
}
// A ray: thin, straight, there at once, out of whichever eye it comes from
const RAYS = { charm: 0xff8fc8, paralyzing: 0xffe14a, fear: 0xff7a30, slowing: 0x6fa8ff, enervation: 0x9a5cff, telekinetic: 0xbfe6ff, sleep: 0x6a74ff, petrification: 0xc4bba8, disintegration: 0x7dff4a, disintegrate: 0x7dff4a, death: 0xff2a3c, confusion: 0xff7ad9, wounding: 0xe0303a, dazing: 0xffd36a, frost: 0x9fe4ff, shove: 0xd08bff };
export const rayOf = name => { const m = /^(\w+) ray$|^(disintegrate)$/i.exec(name || ''); return m && RAYS[(m[1] || m[2]).toLowerCase()] || 0; };
export function beam(W, a, f, color, done) {
  const eyes = a.rig && a.rig.stalks, tip = eyes && eyes[Object.values(RAYS).indexOf(color) % eyes.length].tip, from = new T.Vector3(), to = new T.Vector3(), dir = new T.Vector3(), g = new T.Group(), geo = new T.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, 0.5, 0);
  const core = new T.Mesh(geo, light(0xffffff)), glow = new T.Mesh(geo, light(color)), halo = new T.Mesh(geo, light(color)), end = new T.Sprite(new T.SpriteMaterial({ map: softDot(), color, blending: T.AdditiveBlending, depthWrite: false, fog: false })), eye = new T.Sprite(end.material); g.add(core, glow, halo); W.scene.add(g);
  const c = new T.Color(color); add(W, new T.Group().add(end, eye), 0.85, k => {
    if (tip) tip.getWorldPosition(from); else a.hand(from); f.center(to); dir.subVectors(to, from); const d = dir.length(), on = smooth(k / 0.1) * (1 - smooth((k - 0.68) / 0.32)), hum = 1 + 0.18 * Math.sin(k * 90);
    g.position.copy(from); g.quaternion.setFromUnitVectors(UP, dir.normalize()); const L = d * smooth(k / 0.12); core.scale.set(0.035 * on, L, 0.035 * on); glow.scale.set(0.1 * on * hum, L, 0.1 * on * hum); halo.scale.set(0.24 * on, L, 0.24 * on); core.material.opacity = on; glow.material.opacity = on * 0.6; halo.material.opacity = on * 0.16;
    end.position.copy(from).addScaledVector(dir, L); end.scale.setScalar(1.9 * on * hum); eye.position.copy(from); eye.scale.setScalar(1.3 * on); end.material.opacity = on;
    if (on > 0.5) W.fx.glow.add({ x: end.position.x, y: end.position.y, z: end.position.z, vx: rnd(-3, 3), vy: rnd(0, 3.5), vz: rnd(-3, 3), g: 7, life: rnd(0.25, 0.6), s0: 0.16, s1: 0.02, r: c.r * 1.7, gr: c.g * 1.7, b: c.b * 1.7 });
  }, () => { W.scene.remove(g); geo.dispose(); [core, glow, halo].forEach(m => m.material.dispose()); });
  W.fx.flash(f.center(to), color, 70, 0.8); if (done) W.after(0.14, done);
}
export function touch(W, kind, f, tint) {
  const p = f.center(new T.Vector3()), foot = at(W, f.root.position.x, f.root.position.z), c = tint || COLOR[kind] || COLOR[''], R = f.radius; foot.y = f.root.position.y;
  if (kind === 'fire') { for (let i = 0; i < 9; i++) { const m = new T.Mesh(ROCK, flame()), x = rnd(-1, 1) * R * 0.7, z = rnd(-1, 1) * R * 0.7, big = rnd(0.35, 0.7) * Math.max(1, R), life = rnd(0.45, 0.8); add(W, m, life, k => { m.position.set(p.x + x, p.y - 0.5 + k * 1.8, p.z + z); m.scale.setScalar(Math.max(0.001, big * smooth(k / 0.2) * (1 - smooth((k - 0.4) / 0.6)))); burnAt(m.material, k + 0.08); }); } W.fx.burst(p, c, 22, 4.5, 0.2); }
  else if (kind === 'cold') { spikes(W, foot, R * 1.5, 7, 0xb9e6fb, f.height * 0.5, 1.7); W.fx.puff(p, 8, 1.2, 0.9, 0xdff2fb, 0.35); }
  else if (kind === 'lightning') { for (let i = 0; i < 4; i++) W.after(i * 0.09, () => zap(W, new T.Vector3(p.x + rnd(-1, 1) * R, foot.y + f.height * 1.05, p.z + rnd(-1, 1) * R), new T.Vector3(p.x + rnd(-1, 1) * R, foot.y + 0.1, p.z + rnd(-1, 1) * R), 0.14, 0.05, 0)); W.fx.burst(p, c, 20, 6, 0.14); }
  else if (kind === 'thunder') { for (let i = 0; i < 3; i++) ring(W, p, R * 3.2, c, 0.45, 0.2, 0, i * 0.1); W.fx.puff(foot, 14, 3.4, 1.1); }
  else if (kind === 'acid') { W.fx.burst(p, c, 34, 3.6, 0.24, { g: 13 }); mark(W, foot, R * 1.4, 0x5d8a1c, 5, 0.7); W.fx.puff(p, 6, 0.8, 0.8, 0x9ec24a, 0.35); }
  else if (kind === 'poison') cloud(W, p, R * 1.1, 14, 0x6f7f2c, 0.5, 1.8);
  else if (kind === 'necrotic' || kind === 'tendrils') { tendrils(W, foot, R * 1.3, 6, 0x2a1838, f.height * 0.85, 1.7); cloud(W, p, R, 6, 0x120a1a, 0.55, 1.3); }
  else if (kind === 'vines') tendrils(W, foot, R * 1.2, 7, 0x4d7a2c, f.height * 0.6, 2.2);
  else if (kind === 'radiant') column(W, foot, R * 1.1, 0xffe6a0, 1.1);
  else if (kind === 'psychic') { const top = foot.clone().setY(foot.y + f.height * 0.86); for (let i = 0; i < 4; i++) ring(W, top, R * 0.35, c, 0.7, R * 1.7, 0.25, i * 0.14); }
  else if (kind === 'force') { W.fx.burst(p, c, 26, 6.5, 0.2); ring(W, p, R * 2.2, c, 0.4); }
  else { W.fx.burst(p, c, 20, 4.5, 0.18); ring(W, foot.clone().setY(foot.y + 0.15), R * 2.4, c, 0.6); }
  if (kind !== 'necrotic' && kind !== 'tendrils' && kind !== 'vines') W.fx.flash(p, c, 60, 0.5);
}
// Help from a friend: a ring that climbs them
export function bless(W, f, color = 0xffd98a) { const foot = f.root.position.clone(); for (let i = 0; i < 3; i++) ring(W, foot, f.radius * 1.25, color, 0.9, f.radius * 0.9, f.height, i * 0.18); W.fx.flash(f.center(new T.Vector3()), color, 26, 0.9); }

// ── Everyone near a spot ──
export function blast(W, kind, p, R) {
  p = at(W, p.x, p.z, 0.3); const c = COLOR[kind] || COLOR[''], foot = p.clone().setY(p.y - 0.15); let kick = 0.9;
  if (kind === 'fire') { fireball(W, p, R); kick = 1.15; }
  else if (kind === 'cold') { spikes(W, p, R, Math.round(clamp(R * 4.5, 12, 46)), 0xbfe8fb, clamp(R * 0.42, 1.2, 3)); cloud(W, p, R, 16, 0xe2f3fb, 0.35, 1.6); mark(W, p, R * 1.1, 0xdcefff, 9, 0.5); W.fx.burst(p, c, 40, R, 0.16); W.fx.flash(p, c, 150, 0.7); }
  else if (kind === 'lightning') { const n = Math.round(clamp(R, 4, 9)); for (let i = 0; i < n; i++) W.after(i * 0.07, () => { const [x, z] = i ? inside(p, R * 0.85) : [p.x, p.z], q = at(W, x, z); zap(W, new T.Vector3(x + rnd(-2, 2), q.y + 13, z + rnd(-2, 2)), q, 0.28, 0.17, 1); W.fx.burst(q, 0xc8d4ff, 10, 5, 0.12); }); mark(W, p, R * 0.5, 0x0c0a10, 10, 0.6); }
  else if (kind === 'thunder') { for (let i = 0; i < 4; i++) ring(W, p, R, c, 0.55, 0.3, 0.3, i * 0.11); const d = 46; for (let i = 0; i < d; i++) { const a = i / d * 6.283, k = R * rnd(1.8, 2.6); W.fx.dust.add({ x: p.x + Math.cos(a), y: p.y, z: p.z + Math.sin(a), vx: Math.cos(a) * k, vy: rnd(0.3, 1.4), vz: Math.sin(a) * k, drag: 2.2, life: rnd(0.8, 1.6), s0: 0.7, s1: 2.4, a: 0.5, r: 0.55, gr: 0.5, b: 0.45 }); } W.fx.splinter(p, 26); kick = 1.35; }
  else if (kind === 'acid') { W.fx.burst(p, c, 90, R * 1.1, 0.3, { g: 12 }); mark(W, p, R * 0.9, 0x5d8a1c, 8, 0.75); cloud(W, p, R * 0.8, 14, 0x9ec24a, 0.35, 2); W.fx.flash(p, c, 110, 0.7); }
  else if (kind === 'poison') { cloud(W, p, R, Math.round(clamp(R * 8, 24, 80)), 0x6f7f2c, 0.42, 3.6, 1.5); W.fx.flash(p, c, 60, 0.9); kick = 0.3; }
  else if (kind === 'fog' || kind === 'dark') { cloud(W, p, R, Math.round(clamp(R * 9, 28, 90)), kind === 'dark' ? 0x0a0812 : c, kind === 'dark' ? 0.8 : 0.45, 3.8, 1.6); kick = 0.1; }
  else if (kind === 'swarm') { cloud(W, p, R, 90, 0x2a2418, 0.9, 1.6); kick = 0.2; }
  else if (kind === 'necrotic' || kind === 'tendrils') { tendrils(W, p, R, Math.round(clamp(R * 2.6, 9, 26)), 0x2a1838, clamp(R * 0.5, 1.8, 3.6)); cloud(W, p, R, 20, 0x120a1a, 0.5, 2); mark(W, p, R, 0x0c0612, 6, 0.75); W.fx.flash(p, 0x8a50e0, 70, 1.2); }
  else if (kind === 'vines') { tendrils(W, p, R, Math.round(clamp(R * 3, 10, 30)), 0x4d7a2c, 1.7, 3); mark(W, p, R, 0x26380f, 6, 0.6); kick = 0.4; }
  else if (kind === 'web') { mark(W, p, R, 0xf2efe6, 7, 0.95, web()); W.fx.puff(p, 12, 2, 1.4, 0xe8e4dc, 0.3); kick = 0.15; }
  else if (kind === 'mud') { mark(W, p, R, 0x2c2014, 7, 0.9); W.fx.burst(p, 0x5a4630, 20, 4, 0.2, { g: 14 }); kick = 0.2; }
  else if (kind === 'radiant') { shafts(W, p, R, Math.round(clamp(R * 2.2, 8, 22)), 0xffe0a0, 1.7); ring(W, foot, R, 0xffe6a0, 0.8); W.fx.flash(p.clone().setY(p.y + 2.5), 0xffe6a0, 90, 1.2); }
  else if (kind === 'psychic') { for (let i = 0; i < 5; i++) ring(W, foot, i % 2 ? R : R * 0.55, i % 2 ? c : 0xa7b6ff, 0.9, i % 2 ? 0.2 : R, 0.6, i * 0.13); const q = new T.Color(c); for (let i = 0; i < 46; i++) { const [x, z] = inside(p, R); W.fx.glow.add({ x, y: ground(W, x, z) + rnd(0.2, 2), z, vy: rnd(0.2, 1), life: rnd(0.8, 1.8), s0: 0.2, s1: 0.03, r: q.r * 1.5, gr: q.g * (1 + r()), b: q.b * 1.6 }); } kick = 0.25; }
  else { for (let i = 0; i < 2; i++) ring(W, foot, R, c, 0.7, 0.2, 0.2, i * 0.14); W.fx.burst(p, c, 50, R * 1.1, 0.22); W.fx.flash(p, c, 120, 0.7); }
  W.dir.bump(kick); if (kick > 0.8 && W.bridge && Math.abs(p.x) < W.place.half) W.bridge.shove(0, -0.6, 0.5);
}

// ── Out of the caster: a cone or a line ──
export function sweep(W, kind, a, end, line) {
  const from = a.hand(new T.Vector3()), dir = new T.Vector3().subVectors(end, from), L = dir.length(), q = new T.Vector3(); dir.normalize();
  if (kind === 'lightning') { for (let i = 0; i < (line ? 3 : 5); i++) W.after(i * 0.13, () => zap(W, a.hand(q).clone(), line ? end : end.clone().add(new T.Vector3(rnd(-1, 1) * L * 0.3, 0, rnd(-1, 1) * L * 0.3)), 0.34, line ? 0.17 : 0.12, 2)); W.dir.bump(0.9); return; }
  if (kind === 'thunder' || kind === 'psychic' || kind === 'force' || kind === '') { for (let i = 0; i < 6; i++) { const m = new T.Mesh(RING, light(COLOR[kind] || COLOR[''])), late = i * 0.09; m.quaternion.setFromUnitVectors(UP, dir); add(W, m, 0.55 + late, k => { const t = clamp((k * (0.55 + late) - late) / 0.55, 0, 1); m.visible = t > 0; m.position.copy(from).addScaledVector(dir, L * t); m.scale.setScalar(0.3 + (line ? 0.7 : L * 0.45 * t)); m.material.opacity = Math.sin(t * Math.PI) * 0.55; }); } W.dir.bump(kind === 'psychic' ? 0.2 : 0.8); return; }
  W.fx.breath(o => a.hand(o), end, kind === 'tendrils' ? 'necrotic' : kind, line ? 0.7 : 0.95); W.dir.bump(0.8);
  const steps = line ? 5 : 4; for (let i = 1; i <= steps; i++) W.after(0.15 + L * i / steps / 17, () => { q.copy(from).addScaledVector(dir, L * i / steps); const w = line ? 1.2 : L * 0.4 * i / steps + 0.6; if (kind === 'cold') { spikes(W, q, w, line ? 5 : 4 + i * 3, 0xbfe8fb, 1 + i * 0.25, 2); mark(W, q, w * 1.1, 0xe4f5ff, 8, 0.45); } else if (kind === 'fire') mark(W, q, w, 0x0a0706, 12, 0.6); else if (kind === 'acid') mark(W, q, w, 0x5d8a1c, 8, 0.6); else if (kind === 'poison') cloud(W, q, w, 4 + i * 2, 0x6f7f2c, 0.42, 2.6); });
}

// ── Spells that stay: a web, a wall of thorns, a cloud somebody is keeping up ──
export class Zones {
  constructor(W) { this.W = W; this.on = new Map(); this.walls = new Map(); this.eyes = new Map(); this.t = 0; }
  sync(map, fresh) {
    const stand = new Map(); ((map && map.props) || []).forEach(p => { if (p.kind === 'aoe' && p.squares && p.squares.length && (p.hold || p.solid)) stand.set(String(p.id), p); });
    this.walls.forEach((w, id) => { const p = stand.get(id); if (p && p.squares.join(' ') === w.key) return; this.walls.delete(id); if (p) { w.free(); this.walls.set(id, new SpellWall(this.W, p, map, true)); } else w.leave(); });
    stand.forEach((p, id) => { if (!this.walls.has(id)) this.walls.set(id, new SpellWall(this.W, p, map, fresh)); });
    this.looks(map);
    const want = new Map(); ((map && map.props) || []).forEach(p => { if (p.kind === 'aoe' && p.hold && !p.shape) want.set(String(p.id), p); });
    this.on.forEach((z, id) => { if (!want.has(id)) { z.leave = 0; this.on.delete(id); this.fade(z); } });
    want.forEach((p, id) => { const old = this.on.get(id); if (old) { old.x = (p.x + 0.5) * CELL - map.cols; old.z = (p.y + 0.5) * CELL - map.rows; return; } const W = this.W, k = lookOf(p.spell, p.type), x = (p.x + 0.5) * CELL - map.cols, z = (p.y + 0.5) * CELL - map.rows, R = p.r * CELL, c = COLOR[k] || COLOR[''], g = new T.Group(), y = ground(W, x, z), rim = new T.Mesh(RING, light(k === 'dark' ? 0x7a5cc0 : c, { opacity: 0 })), disc = new T.Mesh(DISC, basic(k === 'web' ? 0xf2efe6 : k === 'vines' ? 0x26380f : k === 'dark' ? 0x08060e : c, { map: k === 'web' ? web() : burn(), transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4 })); disc.renderOrder = 1; rim.scale.set(R, R * 0.3, R); disc.scale.setScalar(R); disc.position.y = 0.06; rim.position.y = 0.12; g.add(rim, disc); g.position.set(x, y, z); W.scene.add(g); const arms = [], tall = k === 'vines' ? 1.5 : k === 'tendrils' ? 2.8 : 0; if (tall) { const mat = plant(k === 'vines' ? 0x4d7a2c : 0x2a1838); for (let i = 0; i < clamp(R * 2.4, 8, 24); i++) { const [ax, az] = inside({ x, z }, R * 0.92), A = arm(mat, tall * rnd(0.6, 1.2)); A.g.position.set(ax - x, ground(W, ax, az) - y - 0.05, az - z); g.add(A.g); arms.push(A); } } this.on.set(id, { arms, g, rim, disc, k, R, c: new T.Color(c), o: 0, x, y, z }); });
  }
  fade(z) { const o = z.disc.material.opacity, q = z.rim.material.opacity; this.W.fx.items.push({ t: 0, life: 0.8, o: z.g, f: k => { z.disc.material.opacity = o * (1 - k); z.rim.material.opacity = q * (1 - k); z.arms.forEach(A => A.pose(this.t * 0.5, 1 - k)); }, done: () => { z.disc.material.dispose(); z.rim.material.dispose(); } }); }
  // A beholder's look: a pale fan on the floor that turns when the eye does
  looks(map) {
    const now = ((map && map.props) || []).filter(p => p.eye), W = this.W, gone = id => { const e = this.eyes.get(id); this.eyes.delete(id); W.fx.items.push({ t: 0, life: 0.6, o: e.m, f: k => { e.m.material.opacity = e.a * (1 - k); }, done: () => { e.m.geometry.dispose(); e.m.material.dispose(); } }); };
    this.eyes.forEach((e, id) => { const p = now.find(x => String(x.id) === id); if (!p || e.key !== [p.x, p.y, p.tx, p.ty].join()) gone(id); });
    now.forEach(p => {
      const id = String(p.id); if (this.eyes.has(id)) return;
      const f = eyeFan(map, p), v = [], at = q => { const x = q[0] * CELL - map.cols, z = q[1] * CELL - map.rows; v.push(x, ground(W, x, z) + 0.08, z); };
      for (let i = 1; i < f.length - 1; i++) { at(f[0]); at(f[i + 1]); at(f[i]); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); const m = new T.Mesh(g, basic(p.spell === 'Dead Eye' ? 0x7fae6a : 0xb8a6ff, { transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -3, side: T.DoubleSide }));
      m.renderOrder = 1; W.scene.add(m); this.eyes.set(id, { m, a: 0, key: [p.x, p.y, p.tx, p.ty].join() });
    });
  }
  clear() { this.eyes.forEach(e => this.W.scene.remove(e.m)); this.eyes.clear(); this.on.forEach(z => this.W.scene.remove(z.g)); this.on.clear(); this.walls.forEach(w => w.free()); this.walls.clear(); }
  update(dt) {
    this.t += dt; const W = this.W; this.eyes.forEach(e => { e.a = Math.min(1, e.a + dt * 1.5); e.m.material.opacity = e.a * (0.15 + Math.sin(this.t * 1.3) * 0.03); e.a = Math.min(1, e.a); }); this.walls.forEach(w => w.update(dt)); this.on.forEach(z => {
      const P = z.g.position, near = Math.min(1, dt * 6); P.x += (z.x - P.x) * near; P.z += (z.z - P.z) * near; // some go where the caster goes
      z.o = Math.min(1, z.o + dt); z.rim.material.opacity = z.o * (0.5 + Math.sin(this.t * 1.6) * 0.12); z.disc.material.opacity = z.o * (z.k === 'web' ? 0.95 : z.k === 'dark' ? 0.85 : z.k === 'vines' || z.k === 'mud' ? 0.6 : 0.22); const n = z.R * z.R * dt;
      if (z.k === 'fog' || z.k === 'dark' || z.k === 'poison') { if (r() < n * 0.2) cloud(W, z, z.R, 1, z.k === 'poison' ? 0x6f7f2c : z.k === 'dark' ? 0x0a0812 : COLOR[z.k], z.k === 'dark' ? 0.8 : 0.42, 4.5, 1.6); }
      else if (!['web', 'mud', 'vines', 'tendrils'].includes(z.k) && r() < n * 0.35) { const [x, y] = inside(z, z.R); W.fx.glow.add({ x, y: z.y + 0.1, z: y, vy: rnd(0.4, 1.4), life: rnd(0.8, 1.8), s0: z.k === 'fire' ? 0.5 : 0.18, s1: 0.03, r: z.c.r * 1.5, gr: z.c.g * 1.5, b: z.c.b * 1.5, a: 0.8 }); }
      z.arms.forEach(A => A.pose(this.t * 0.5, smooth(z.o)));
    });
  }
}
