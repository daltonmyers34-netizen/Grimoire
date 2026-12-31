// The rope bridge: planks held by joints, real weight on real ropes.
// Corners are named from the DM's map: nw, sw (left bank) and ne, se (right bank).
import { T, clamp, lerp, rng, hash } from './kit.js';
let RAPIER = null; // 4 MB, so it's only fetched for the rope bridge

export const STEP = 1 / 60;
const G = 15, UP = new T.Vector3(0, 1, 0);
const v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), q1 = new T.Quaternion(), m1 = new T.Matrix4();
export async function initPhysics() { if (!RAPIER) { const R = (await import('../../vendor/rapier.bundle.js')).default; await R.init(); RAPIER = R; } }

export class Physics {
  constructor() {
    this.world = new RAPIER.World({ x: 0, y: -G, z: 0 });
    this.world.timestep = STEP;
    this.world.numSolverIterations = 14;
    this.fixed = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  }
  box(x, y, z, hx, hy, hz) {
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(0.9), this.fixed);
  }
  capsule(pos, vel, spin, r, h, mass) {
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z)
      .setLinvel(vel.x, vel.y, vel.z).setAngvel(spin).setLinearDamping(0.05).setAngularDamping(0.35).setCcdEnabled(true));
    this.world.createCollider(RAPIER.ColliderDesc.capsule(h, r).setMass(mass).setFriction(0.8).setRestitution(0.18).setCollisionGroups(0x00020001), b);
    return b;
  }
  free() { this.world.free(); }
}

export class Bridge {
  constructor(phys, { half, width, zc, seed = 5, depth }) {
    Object.assign(this, { phys, half, width, zc, depth });
    this.group = new T.Group();
    this.post = half + 0.55;              // where the ropes tie off
    this.cut = { nw: false, sw: false, ne: false, se: false };
    this.broken = null; this.tension = { nw: 1, sw: 1, ne: 1, se: 1 };
    this.time = 0; this.tremble = 0;
    const r = rng(seed), n = Math.round(this.post * 2 / 0.66);
    this.n = n; this.gap = (this.post * 2 + 0.34) / (n + 1);
    this.dim = [];
    for (let i = 0; i < n; i++) this.dim.push({ w: width - 0.25 + (r() - 0.5) * 0.35, d: 0.44 + r() * 0.1, h: 0.12 + r() * 0.03, z: (r() - 0.5) * 0.18, yaw: (r() - 0.5) * 0.05, missing: false });
    this.buildBodies(); this.buildMeshes(r);
    for (let i = 0; i < 260; i++) this.substep([]);
    this.sync(0);
  }
  corner(k) { return { x: (k[1] === 'w' ? -1 : 1) * this.post, z: this.zc + (k[0] === 'n' ? -1 : 1) * this.width / 2 }; }

  buildBodies() {
    const { world, fixed } = this.phys, hw = this.width / 2, g = this.gap;
    this.planks = this.dim.map((d, i) => {
      const x = -this.post + g * (i + 1), t = x / this.post;
      const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, -1.35 * (1 - t * t) - 0.05, this.zc)
        .setLinearDamping(0.35).setAngularDamping(1.1).setCanSleep(false));
      world.createCollider(RAPIER.ColliderDesc.cuboid(d.d / 2, 0.07, hw - 0.1).setMass(1.5).setFriction(1).setCollisionGroups(0x00010006), b);
      return b;
    });
    const J = RAPIER.JointData, P = this.planks;
    this.links = []; // links[i] joins plank i to i+1, north and south
    const sph = (a, b, pa, pb) => world.createImpulseJoint(J.spherical(pa, pb), a, b, true);
    for (let i = 0; i < P.length - 1; i++) {
      this.links.push([-1, 1].map(s => sph(P[i], P[i + 1], { x: g / 2, y: 0, z: s * hw }, { x: -g / 2, y: 0, z: s * hw })));
    }
    this.anchor = {};
    for (const k of ['nw', 'sw', 'ne', 'se']) {
      const west = k[1] === 'w', s = k[0] === 'n' ? -1 : 1, c = this.corner(k);
      const p = west ? P[0] : P[P.length - 1];
      this.anchor[k] = sph(fixed, p, { x: c.x, y: 0, z: c.z }, { x: west ? -g : g, y: 0, z: s * hw });
    }
  }

  buildMeshes(r) {
    const wood = new T.MeshStandardMaterial({ roughness: 0.92, color: 0xffffff });
    const geo = new T.BoxGeometry(1, 1, 1, 1, 1, 6);
    // Weathered planks: jitter the edges so no two look machined
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setX(i, p.getX(i) * (1 + 0.1 * Math.sin(z * 9))); p.setY(i, p.getY(i) + 0.06 * Math.sin(z * 14)); }
    geo.computeVertexNormals();
    this.deck = new T.InstancedMesh(geo, wood, this.n);
    this.deck.castShadow = this.deck.receiveShadow = true; this.deck.frustumCulled = false;
    const col = new T.Color();
    for (let i = 0; i < this.n; i++) { col.setHSL(0.075 + r() * 0.025, 0.34 + r() * 0.12, 0.24 + r() * 0.13); this.deck.setColorAt(i, col); }
    this.ropeMat = new T.MeshStandardMaterial({ color: 0xb08d58, roughness: 1 });
    const seg = new T.CylinderGeometry(1, 1, 1, 6, 1); seg.translate(0, 0.5, 0);
    this.ropes = new T.InstancedMesh(seg, this.ropeMat, 900);
    this.ropes.castShadow = true; this.ropes.frustumCulled = false;
    this.group.add(this.deck, this.ropes);
    const pm = new T.MeshStandardMaterial({ color: 0x5b3d24, roughness: 0.95 }), rm = new T.MeshStandardMaterial({ color: 0xa88450, roughness: 1 });
    this.posts = {};
    for (const k of ['nw', 'sw', 'ne', 'se']) {
      const c = this.corner(k), g = new T.Group(), out = k[1] === 'w' ? -1 : 1;
      const post = new T.Mesh(new T.CylinderGeometry(0.2, 0.27, 2.5, 7), pm); post.position.y = 0.75; post.rotation.z = -out * 0.1; post.rotation.y = r() * 3;
      const cap = new T.Mesh(new T.CylinderGeometry(0.1, 0.22, 0.2, 7), pm); cap.position.set(out * 0.13, 2.05, 0);
      g.add(post, cap);
      for (const y of [1.28, 1.4, 1.52, 0.12, 0.24]) { const t = new T.Mesh(new T.TorusGeometry(y < 0.5 ? 0.27 : 0.235, 0.055, 5, 10), rm); t.rotation.x = Math.PI / 2; t.position.set(out * (y - 0.75) * 0.1, y, 0); g.add(t); }
      g.traverse(o => { o.castShadow = o.receiveShadow = true; });
      g.position.set(c.x + out * 0.15, 0, c.z); g.userData.rope = k; this.posts[k] = g; this.group.add(g);
      const hit = new T.Mesh(new T.BoxGeometry(2.2, 2.8, 1.5), new T.MeshBasicMaterial({ visible: false })); hit.position.y = 1; hit.userData.rope = k; g.add(hit);
    }
  }

  // ── Cutting ────────────────────────────────────────────────
  cutRope(k, instant) {
    if (this.cut[k]) return null;
    const already = Object.values(this.cut).filter(Boolean).length;
    this.cut[k] = true;
    const w = this.phys.world, west = k[1] === 'w', p = west ? this.planks[0] : this.planks[this.n - 1], s = k[0] === 'n' ? -1 : 1, c = this.corner(k);
    w.removeImpulseJoint(this.anchor[k], true); this.anchor[k] = null;
    if (!already) {
      // One strand still holds: the corner drops, then catches
      this.strand = { k, j: w.createImpulseJoint(RAPIER.JointData.rope(1.15, { x: c.x, y: 0, z: c.z }, { x: west ? -this.gap : this.gap, y: 0, z: s * this.width / 2 }), this.phys.fixed, p, true) };
      if (!instant) for (let i = 0; i < 6; i++) { const q = this.planks[west ? i : this.n - 1 - i]; q.applyImpulse({ x: 0, y: -2.2 * (1 - i / 7), z: 0 }, true); q.applyTorqueImpulse({ x: s * 1.5, y: 0, z: 0 }, true); }
      this.tremble = 1;
      return 'lurch';
    }
    this.snap(west ? 'w' : 'e', instant);
    return 'break';
  }
  // The end that lost its second rope lets go completely
  snap(end, instant) {
    if (this.broken) return;
    this.broken = end;
    const w = this.phys.world, n = this.n;
    if (this.strand) { w.removeImpulseJoint(this.strand.j, true); this.strand = null; }
    for (const k of ['n' + end, 's' + end]) { if (this.anchor[k]) { w.removeImpulseJoint(this.anchor[k], true); this.anchor[k] = null; } this.cut[k] = true; }
    // ...and the far end holds, even if one of its ropes was the first to go
    const o = end === 'w' ? 'e' : 'w', west = o === 'w', p = west ? this.planks[0] : this.planks[n - 1];
    for (const k of ['n' + o, 's' + o]) if (!this.anchor[k]) {
      const c = this.corner(k), s = k[0] === 'n' ? -1 : 1;
      this.anchor[k] = w.createImpulseJoint(RAPIER.JointData.rope(this.cut[k] ? 1.3 : 0.2, { x: c.x, y: 0, z: c.z }, { x: west ? -this.gap : this.gap, y: 0, z: s * this.width / 2 }), this.phys.fixed, p, true);
    }
    // The deck tears a third of the way along: that piece falls, the rest swings into the cliff
    const idx = f => end === 'w' ? Math.round(n * f) : n - 1 - Math.round(n * f);
    this.tear = idx(0.36);
    for (const f of [0.18, 0.36, 0.40]) this.unlink(idx(f));
    if (!instant) this.planks.forEach((b, i) => { b.applyTorqueImpulse({ x: (hash(i) - 0.5) * 2, y: 0, z: (hash(i + 9) - 0.5) }, true); });
    this.tremble = 0;
  }
  unlink(i) {
    const L = this.links[i]; if (!L) return;
    L.forEach(j => this.phys.world.removeImpulseJoint(j, true)); this.links[i] = null;
  }
  // Rebuild the wreck exactly as it was left (after a reload)
  restore(state) {
    const cuts = state.cuts && state.cuts.length ? state.cuts : Object.keys(state.ropes || {}).filter(k => state.ropes[k] === false);
    cuts.forEach(k => this.cutRope(k, true));
    const steps = this.broken ? 720 : cuts.length ? 300 : 0;
    for (let i = 0; i < steps; i++) this.substep([]);
    this.tremble = cuts.length === 1 ? 0.25 : 0;
    this.sync(0);
  }

  // ── Simulation ─────────────────────────────────────────────
  substep(loads) {
    this.time += STEP;
    this.planks.forEach(p => { p.resetForces(false); p.resetTorques(false); });
    for (const l of loads) {
      const i = this.nearest(l.x); const b = this.planks[i]; if (!b) continue;
      const j = clamp(i + (l.x > b.translation().x ? 1 : -1), 0, this.n - 1);
      for (const [k, f] of [[i, 0.6], [j, 0.4]]) this.planks[k].addForceAtPoint({ x: 0, y: -G * l.mass * f, z: 0 }, { x: l.x, y: this.planks[k].translation().y, z: clamp(l.z, this.zc - this.width * 0.4, this.zc + this.width * 0.4) }, true);
    }
    if (!this.broken) {
      // Wind, and the shiver that never quite stops once a rope is gone
      const w = 0.25 + this.tremble * 0.9;
      for (let i = 2; i < this.n; i += 4) this.planks[i].addForce({ x: 0, y: Math.sin(this.time * 5.1 + i) * w * this.tremble * 2, z: Math.sin(this.time * 0.9 + i * 0.35) * w }, true);
      this.tremble = Math.max(Object.values(this.cut).some(Boolean) ? 0.3 : 0, this.tremble - STEP * 0.28);
    }
    this.phys.world.step();
  }
  shove(x, y, z = 0) { if (!this.broken) this.planks.forEach((b, i) => b.applyImpulse({ x: 0, y: y * Math.sin(i / this.n * Math.PI), z: z * Math.sin(i / this.n * Math.PI) }, true)); }
  nearest(x) {
    let best = 0, bd = 1e9;
    const g = clamp(Math.round((x + this.post) / this.gap) - 1, 0, this.n - 1);
    for (let i = Math.max(0, g - 4); i <= Math.min(this.n - 1, g + 4); i++) { const d = Math.abs(this.planks[i].translation().x - x); if (d < bd) { bd = d; best = i; } }
    return best;
  }
  // Where feet go at (x, z): height plus the lean of the planks there
  surface(x, z, out) {
    if (Math.abs(x) >= this.half + 0.15) { out.y = 0; out.n.copy(UP); return out; }
    const i = this.nearest(x), a = this.planks[i], ax = a.translation().x, j = clamp(i + (x > ax ? 1 : -1), 0, this.n - 1), b = this.planks[j];
    const yAt = p => { const t = p.translation(), r = p.rotation(); v1.set(0, 0.08, z - this.zc).applyQuaternion(q1.set(r.x, r.y, r.z, r.w)); return t.y + v1.y; };
    const bx = b.translation().x, f = i === j ? 0 : clamp((x - ax) / ((bx - ax) || 1), 0, 1);
    out.y = lerp(yAt(a), yAt(b), f);
    const r = a.rotation(); out.n.set(0, 1, 0).applyQuaternion(q1.set(r.x, r.y, r.z, r.w));
    const edge = clamp((this.half + 0.1 - Math.abs(x)) / 0.5, 0, 1); out.y = lerp(0, out.y, edge);
    return out;
  }
  hangPoint(slot, out, quat) {
    // Somewhere to cling: the dangling half, spread top to bottom
    const n = this.n, end = this.broken || 'w', from = end === 'w' ? n - 3 - slot * 3 : 2 + slot * 3, i = clamp(from, 0, n - 1);
    const t = this.planks[i].translation(), r = this.planks[i].rotation();
    quat.set(r.x, r.y, r.z, r.w); v1.set(0, 0, (slot % 2 ? 0.7 : -0.7)).applyQuaternion(quat);
    out.set(t.x + v1.x, t.y + v1.y, t.z + v1.z); return out;
  }

  // ── Drawing ────────────────────────────────────────────────
  sync() {
    const P = this.planks, hw = this.width / 2, pos = [], quat = [];
    for (let i = 0; i < this.n; i++) {
      const t = P[i].translation(), r = P[i].rotation(), d = this.dim[i];
      const q = new T.Quaternion(r.x, r.y, r.z, r.w), p = new T.Vector3(t.x, t.y, t.z); pos.push(p); quat.push(q);
      q1.setFromAxisAngle(UP, d.yaw).premultiply(q); v1.set(0, 0, d.z).applyQuaternion(q).add(p);
      m1.compose(v1, q1, v2.set(d.d, d.h, d.w)); this.deck.setMatrixAt(i, m1);
    }
    this.deck.instanceMatrix.needsUpdate = true;
    let c = 0; const R = this.ropes, max = R.instanceMatrix.count;
    const seg = (a, b, rad) => {
      if (c >= max) return; v1.subVectors(b, a); const l = v1.length(); if (l < 1e-3) return;
      q1.setFromUnitVectors(UP, v1.divideScalar(l)); m1.compose(a, q1, v2.set(rad, l, rad)); R.setMatrixAt(c++, m1);
    };
    const curve = (a, b, rad, slack, k = 5) => { let p = a; for (let i = 1; i <= k; i++) { const f = i / k, q = new T.Vector3().lerpVectors(a, b, f); q.y -= slack * 4 * f * (1 - f); seg(p, q, rad); p = q; } };
    for (const s of [-1, 1]) {
      const side = s < 0 ? 'n' : 's';
      const low = pos.map((p, i) => new T.Vector3(0, 0.03, s * hw).applyQuaternion(quat[i]).add(p));
      const high = pos.map((p, i) => {
        // Hand rope: held up by tension, hangs once the deck hangs
        const up = new T.Vector3(0, 1, 0).applyQuaternion(quat[i]); const flat = clamp(up.y, 0, 1), t = (i + 1) / (this.n + 1);
        const h = 1.12 + 0.35 * Math.pow(Math.abs(t * 2 - 1), 3);
        const loose = this.broken ? 0.35 : 1;
        return new T.Vector3(low[i].x + up.x * h * loose, low[i].y + (flat * h * loose) + (this.broken ? -0.05 : 0), low[i].z + up.z * h * loose + s * 0.06);
      });
      for (let i = 0; i < this.n - 1; i++) if (this.links[i]) { seg(low[i], low[i + 1], 0.062); seg(high[i], high[i + 1], 0.05); }
      for (let i = 1; i < this.n; i += 2) { seg(low[i], high[i], 0.022); if (high[i + 1] && this.links[i]) seg(low[i + 1], high[i], 0.016); }
      for (const e of ['w', 'e']) {
        const k = side + e, a = this.corner(k), i = e === 'w' ? 0 : this.n - 1, out = e === 'w' ? -1 : 1;
        const lowTie = new T.Vector3(a.x + out * 0.1, 0.18, a.z), highTie = new T.Vector3(a.x + out * 0.18, 1.4, a.z);
        const held = !this.cut[k] || (this.broken && this.broken !== e);
        if (held) { curve(lowTie, low[i], 0.062, 0, 1); curve(highTie, high[i], 0.05, 0.05, 3); }
        else {
          // Frayed ends hang where the blade went through
          const sway = Math.sin(this.time * 2.2 + a.z) * 0.08;
          curve(highTie, new T.Vector3(highTie.x - out * 0.35 + sway, 0.35, a.z + sway), 0.05, -0.05, 4);
          curve(lowTie, new T.Vector3(lowTie.x - out * 0.75, -0.75 + sway, a.z), 0.055, -0.1, 4);
          for (let q = 0; q < 4; q++) seg(new T.Vector3(highTie.x - out * 0.35 + sway, 0.36, a.z + sway), new T.Vector3(highTie.x - out * 0.35 + sway + (hash(q) - 0.5) * 0.25, 0.1 + hash(q + 5) * 0.1, a.z + sway + (hash(q + 3) - 0.5) * 0.25), 0.014);
          if (this.strand && this.strand.k === k) curve(lowTie, low[i], 0.022, 0.02, 2);
        }
      }
    }
    R.count = c; R.instanceMatrix.needsUpdate = true;
  }
}
