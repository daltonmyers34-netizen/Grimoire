// The camera operator. House rule: every hero and every foe the table may see stays
// in the picture. `to.all` lists who must fit; fit() works out the closest shot that
// holds them. Only the bridge fall, a boss's entrance, and the DM's "Close-ups" camera, may leave people out.
import { T, clamp, damp, lerp, smooth, noise } from './kit.js';
const v = new T.Vector3(), w = new T.Vector3();
export class Director {
  constructor(world) {
    this.world = world; this.cam = world.camera; this.focus = new T.Vector3(0, 0.5, 0); this.az = 0.25; this.el = 0.34; this.dist = 30; this.fov = 34;
    this.to = { f: new T.Vector3(0, 0.5, 0), az: 0, el: 0.3, dist: 20, fov: 34, k: 1.9 }; this.mode = 'auto'; this.shake = 0; this.shot = null; this.manual = null; this.t = 0;
  }
  cue(type, secs, data = {}) { this.shot = Object.assign({ type, t: 0, secs }, data); }
  bump(a) { this.shake = Math.min(1.4, Math.max(this.shake, a)); }
  drag(dx, dy) { const m = this.manual || (this.manual = { az: 0, el: 0, zoom: 1, idle: 0 }); m.az = clamp(m.az - dx * 0.005, -1.5, 1.5); m.el = clamp(m.el + dy * 0.004, -0.35, 0.9); m.idle = 0; }
  zoom(d) { const m = this.manual || (this.manual = { az: 0, el: 0, zoom: 1, idle: 0 }); m.zoom = clamp(m.zoom * (1 + d), 0.45, 2.4); m.idle = 0; }
  reset() { this.manual = null; }
  group(list, pad) { v.set(0, 0, 0); let n = 0; list.forEach(f => { v.add(f.center(w)); n++; }); if (!n) return null; v.divideScalar(n); let r = 0; list.forEach(f => { r = Math.max(r, f.center(w).distanceTo(v)); }); return { c: v.clone(), r: r + pad }; }
  // Closest camera, looking along az/el, that keeps every point inside the picture and clear of the HUD
  fit(pts, az, el, fov) {
    const up = this.cam.aspect < 0.9, ty = Math.tan(fov * Math.PI / 360), tx = ty * this.cam.aspect, M = up ? { l: 0.86, r: 0.86, t: 0.72, b: 0.46 } : { l: 0.9, r: 0.88, t: this.world && this.world.active() ? 0.6 : 0.72, b: 0.66 }; // in a fight the turn order is up there
    const sa = Math.sin(az), ca = Math.cos(az), se = Math.sin(el), ce = Math.cos(el); let A = -1e9, B = -1e9, C = -1e9, D = -1e9, sum = 0;
    const tr = tx * M.r, tl = tx * M.l, tt = ty * M.t, tb = ty * M.b;
    for (let i = 0; i < pts.length; i += 3) { const px = pts[i], py = pts[i + 1], pz = pts[i + 2], x = px * ca - pz * sa, y = -px * sa * se + py * ce - pz * ca * se, z = -(px * sa * ce + py * se + pz * ca * ce); A = Math.max(A, x - tr * z); B = Math.max(B, -x - tl * z); C = Math.max(C, y - tt * z); D = Math.max(D, -y - tb * z); sum += z; }
    const mid = sum / (pts.length / 3), cz = Math.min(-(A + B) / (tr + tl), -(C + D) / (tt + tb), mid - this.to.min), cx = (A + tr * cz - B - tl * cz) / 2, cy = (C + tt * cz - D - tb * cz) / 2, dist = mid - cz;
    return { x: cx * ca - cy * sa * se - mid * sa * ce, y: cy * ce - mid * se, z: -cx * sa - cy * ca * se - mid * ca * ce, dist };
  }
  // Is anyone about to leave the picture right now? Then the camera hurries
  slipping(pts) { for (let i = 0; i < pts.length; i += 3) { v.set(pts[i], pts[i + 1], pts[i + 2]).project(this.cam); if (v.z > 1 || Math.abs(v.x) > 0.96 || Math.abs(v.y) > 0.9) return true; } return false; }
  points(figs, out = []) { figs.forEach(f => { const r = Math.max(f.radius || 0.6, 0.6) * (f.rig ? 1.35 : 1) + 0.25, h = (f.isDown() ? 0.7 : f.height * 1.1) + 0.5; [f.root.position, f.mode === 'stand' ? f.target : null].forEach(p => { if (!p) return; const y = p === f.target ? f.root.position.y : p.y; out.push(p.x - r, y, p.z, p.x + r, y, p.z, p.x, y, p.z + r, p.x - r * 0.6, y + h, p.z, p.x + r * 0.6, y + h, p.z); }); }); return out; }
  frame(dt) {
    this.to.all = null; this.to.min = 11; this.to.out = 1; if (this.mode === 'close' || this.mode === 'hold') return this.closeups(dt);
    const W = this.world, to = this.to, pl = W.place, gorge = pl && pl.gorge, figs = [...W.figures.values()].filter(f => f.model && f.root.visible && !f.leaving), s = this.shot;
    if (s && (s.type === 'held' || s.type === 'break' || s.type === 'aftermath' || s.type === 'boss') || !figs.length) return this.closeups(dt);
    if (s) { s.t += dt; if (s.t > s.secs) this.shot = null; }
    // Fallen foes stop pulling the camera back; fallen heroes never do
    let who = figs.filter(f => !(f.c.type === 'enemy' && f.c.hp <= 0) || (s && (f === s.b || f === s.a))); if (!who.length) who = figs;
    const up = this.cam.aspect < 0.9, act = W.active(), drift = Math.sin(this.t * 0.09); to.k = 1.9; to.fov = 34; to.all = this.points(who);
    const mid = side => { let x = 0, z = 0, n = 0; who.forEach(f => { if ((f.c.type === 'enemy') === side) { x += f.root.position.x; z += f.root.position.z; n++; } }); return n ? { x: x / n, z: z / n } : null; };
    const us = mid(false), them = mid(true), deep = gorge && who.some(f => f.root.position.y < -6), high = who.some(f => f.root.position.y > -6);
    let r = 0; const g = this.group(who, 0); who.forEach(f => { r = Math.max(r, Math.hypot(f.root.position.x - g.c.x, f.root.position.z - g.c.z)); });
    to.el = clamp(0.25 + r * 0.013, 0.27, 0.56) + Math.sin(this.t * 0.11) * 0.02;
    if (us && them) to.az = up ? clamp(Math.atan2(us.x - them.x, us.z - them.z), -1, 1) : clamp((us.x - them.x) * 0.02, -0.4, 0.4) + drift * 0.12; else to.az = drift * 0.3;
    if (act && !up) to.az += clamp((act.root.position.x - g.c.x) * 0.015, -0.2, 0.2);
    if (up) to.el = Math.max(to.el, 0.42);
    if (s && s.type === 'attack' && s.a && s.a.model && s.b.model) { s.a.center(v); s.b.center(w); let az = Math.atan2(w.x - v.x, w.z - v.z) + Math.PI * (up ? 0.86 : 0.62); az = Math.atan2(Math.sin(az), Math.cos(az)); if (Math.cos(az) < 0.2) az = Math.atan2(Math.sin(az), 0.35); to.az = clamp(az, -0.8, 0.8); to.el = Math.max(0.24, to.el - 0.08); to.min = 9; to.k = 3; }
    else if (s && s.type === 'look') { const q = (s.dist || 20) * 0.2; to.az = s.az || 0.1; to.el = Math.max(to.el, s.el || 0.3); to.all.push(s.at.x - q, s.at.y, s.at.z, s.at.x + q, s.at.y, s.at.z, s.at.x, s.at.y + q, s.at.z); to.k = 1.8; }
    else if (s && s.type === 'arrive') { const p = s.t / s.secs; to.az = lerp(-0.75, 0.12, smooth(p)); to.out = lerp(1.5, 1, smooth(p)); to.k = 2.5; }
    if (this.mode === 'wide' && W.map) { const c = W.map.cols, d = W.map.rows; to.all.push(-c, 0, -d, c, 0, -d, -c, 0, d, c, 0, d); to.el = Math.max(to.el, 0.5); if (!s) to.az = drift * 0.25; }
    if (pl && pl.steep) to.el = Math.max(to.el, pl.steep); // look over the walls
    if (this.mode === 'low') to.el = pl && pl.steep ? 0.5 : 0.12;
    if (this.mode === 'top') { to.el = 1.25; to.az = 0; }
    if (deep) { to.az = clamp(to.az, -0.22, 0.22); if (high) to.el = Math.max(to.el, 0.74); else to.el = Math.max(to.el, 0.4); }
  }
  closeups(dt) {
    const W = this.world, to = this.to, pl = W.place, gorge = pl && pl.gorge; to.k = 1.9; to.fov = 34;
    const figs = [...W.figures.values()].filter(f => f.model && f.root.visible), act = W.active(), drift = Math.sin(this.t * 0.09), up = this.cam.aspect < 0.9; // a phone held upright
    const wide = () => { to.f.set(0, gorge ? -1.2 : 0, gorge ? pl.zc : 0); to.az = drift * 0.3; to.el = 0.3 + Math.sin(this.t * 0.06) * 0.05; to.dist = gorge ? 34 : clamp((W.map ? Math.max(W.map.cols, W.map.rows * 1.5) : 22) * 1.5, 18, 58); };
    if (this.shot) { this.shot.t += dt; if (this.shot.t > this.shot.secs) this.shot = null; }
    const s = this.shot;
    if (s) {
      const p = s.t / s.secs;
      if (s.type === 'held') { const g = this.group(W.onBridge(), 1.6) || { c: new T.Vector3(0, -0.6, pl.zc), r: 4 }; to.f.copy(g.c); to.f.y -= 0.1; to.f.x = lerp(g.c.x, s.x, 0.22); to.az = -Math.sign(s.x || 1) * 0.5; to.el = 0.07 + p * 0.03; to.dist = clamp(g.r * 2.3, 9, 14) - p * 1.6; to.fov = 33; to.k = 2.4; }
      else if (s.type === 'break') { const g = this.group(s.who.filter(f => f.root.position.y > -40), 2); to.f.set(g ? g.c.x * 0.35 : 0, g ? lerp(-1, g.c.y, smooth(p * 2.4)) : -5, pl.zc); to.az = Math.sign(s.x || 1) * 0.1; to.el = lerp(0.1, 0.46, smooth(p * 1.7)); to.dist = 21; to.fov = 40; to.k = 3; }
      else if (s.type === 'aftermath') { const g = this.group(s.who, 2.4); if (g) { to.f.copy(g.c); to.f.y += 0.3; to.el = 0.4; to.dist = clamp(g.r * 2.4, 10, 18); const x = g.c.x * 0.95 / (to.dist * 0.92); to.az = Math.abs(x) > 0.25 ? -Math.asin(clamp(x, -0.85, 0.85)) : drift * 0.2 + 0.12; to.k = 1.6; } }
      else if (s.type === 'boss') { const f = s.who, h = f.height * (f.rig && f.rig.wings && f.rig.wings.length ? 1.2 : f.rig ? 1.12 : 1); to.f.copy(f.root.position); to.f.y += h * lerp(0.42, 0.56, smooth(p)); to.az = s.az; to.el = lerp(0.03, 0.1, smooth(p)); to.dist = Math.max(h * 2.7, f.radius * 5.6, 6) * lerp(1.18, 0.96, smooth(p)); to.fov = 36; to.k = 2.6; if (!s.cut) { s.cut = true; this.focus.copy(to.f); this.az = to.az; this.el = to.el; this.dist = to.dist; } }
      else if (s.type === 'attack' && s.a.model && s.b.model) { s.a.center(v); s.b.center(w); const d = v.distanceTo(w); to.f.lerpVectors(v, w, 0.56); const dir = Math.atan2(w.x - v.x, w.z - v.z); let az = dir + Math.PI * (up ? 0.86 : 0.62); az = Math.atan2(Math.sin(az), Math.cos(az)); if (Math.cos(az) < 0.2) az = Math.atan2(Math.sin(az), 0.35); to.az = clamp(az, -1.05, 1.05); to.el = 0.19; to.dist = clamp(d * 1.45 + 5.2, 7.5, 22) * (s.close ? 0.82 : 1); to.k = 3.2; }
      else if (s.type === 'look') { to.f.copy(s.at); to.az = s.az || 0.1; to.el = s.el || 0.5; to.dist = (s.dist || 20) * (up ? 1.6 : 1); to.k = 1.7; }
      else if (s.type === 'arrive') { to.f.set(0, -0.6, gorge ? pl.zc : 0); to.az = lerp(-0.75, 0.12, smooth(p)); to.el = lerp(0.2, 0.3, smooth(p)); to.dist = lerp(46, 30, smooth(p)) * (up ? 1.3 : 1); to.k = 2.5; }
      else wide();
    } else if (this.mode === 'wide' || (!act && !W.snap?.active)) {
      if (figs.length && this.mode !== 'wide') { const g = this.group(figs, 3); to.f.copy(g.c); if (gorge) to.f.lerp(v.set(0, g.c.y - 0.6, pl.zc), 0.55); to.az = drift * 0.34; to.el = 0.27; to.dist = clamp(g.r * 1.75, 15, 36); } else wide();
    } else if (this.mode !== 'hold' && act) {
      act.center(v); to.f.copy(v); const foes = figs.filter(f => f !== act && !f.isDown() && (f.c.type === 'enemy') !== (act.c.type === 'enemy') && Math.abs(f.root.position.y - act.root.position.y) < 8);
      let near = null, bd = 1e9; foes.forEach(f => { const d = f.root.position.distanceTo(act.root.position); if (d < bd) { bd = d; near = f; } });
      if (near) { near.center(w); const k = bd < 16 ? 0.38 : 0.2; to.f.lerp(w, k); to.az = clamp((v.x - w.x) * 0.045, -0.55, 0.55) + drift * 0.12; to.dist = clamp(bd * 1.05 + 8, 11.5, 25); if (up) { /* stand behind them, so both fit a tall screen */ to.az = clamp(Math.atan2(v.x - w.x, v.z - w.z), -1, 1); to.f.copy(v).lerp(w, bd < 16 ? 0.34 : 0.22); to.dist = clamp(bd * 0.7 + 8, 11, 20); } } else { to.az = drift * 0.25; to.dist = 13; }
      to.el = 0.27 + Math.sin(this.t * 0.11) * 0.025; to.f.y += 0.2;
    }
    if (pl && pl.steep && !(s && s.type === 'boss')) to.el = Math.max(to.el, 0.6);
    if (this.mode === 'low') { to.el = 0.08; to.dist *= 0.8; }
    if (this.mode === 'top') { to.el = 1.25; to.az = 0; to.dist = Math.max(26, to.dist * 1.4); }
    if (gorge && to.f.y < -6) { to.az = clamp(to.az, -0.3, 0.3); to.f.x *= 0.75; to.dist = Math.min(to.dist, 19); to.el = Math.max(to.el, 0.3); }
  }
  update(dt, raw) {
    this.t += dt; this.frame(dt); const o = this.to, k = o.k; const m = this.manual; if (m) { m.idle += raw; if (m.idle > 14) { this.manual = null; } }
    if (!o.all) { this.focus.x = damp(this.focus.x, o.f.x, k, raw); this.focus.y = damp(this.focus.y, o.f.y, k, raw); this.focus.z = damp(this.focus.z, o.f.z, k, raw); }
    const az = o.az + (m ? m.az : 0), el = clamp(o.el + (m ? m.el : 0), -0.1, 1.45), tall = clamp(1.25 / (this.cam.aspect || 1.78), 1, 2.6), d = o.dist * (m ? m.zoom : 1) * (1 + (tall - 1) * 0.2);
    const kk = m ? 9 : k * 0.72; this.az = damp(this.az, az, kk, raw); this.el = damp(this.el, el, kk, raw);
    if (o.all) { const slip = this.slipping(o.all) ? 4 : 1, q = this.fit(o.all, this.az, this.el, o.fov + (tall - 1) * 11), want = q.dist * o.out * (m ? m.zoom : 1), quick = Math.max(kk, k * 1.3) * slip; this.focus.x = damp(this.focus.x, q.x, quick, raw); this.focus.y = damp(this.focus.y, q.y, quick, raw); this.focus.z = damp(this.focus.z, q.z, quick, raw); this.dist = damp(this.dist, want, want > this.dist ? Math.max(kk, 4) * slip : kk, raw); } // step back fast, lean in slowly
    else this.dist = damp(this.dist, d, kk, raw);
    this.fov = damp(this.fov, o.fov + (tall - 1) * 11, 2, raw);
    this.apply(raw);
  }
  apply(raw = 0) {
    this.shake = Math.max(0, this.shake - raw * 1.25); const t = this.t, s = this.shake * this.shake * 0.55, ce = Math.cos(this.el); const c = this.cam;
    c.position.set(this.focus.x + Math.sin(this.az) * ce * this.dist, this.focus.y + Math.sin(this.el) * this.dist, this.focus.z + Math.cos(this.az) * ce * this.dist);
    c.position.x += noise(t * 0.23, 1) * 0.12 + noise(t * 19, 3) * s; c.position.y += noise(t * 0.19, 5) * 0.09 + noise(t * 21, 7) * s;
    const g = this.world.place && this.world.place.gorge; if (g) { const inside = Math.abs(c.position.x) < this.world.place.half - 1.5; if (!inside || this.focus.y > -4) c.position.y = Math.max(c.position.y, this.focus.y < -3 && inside ? -14 : Math.abs(c.position.x) > this.world.place.half - 1 ? 1.1 : -1.4); } else c.position.y = Math.max(c.position.y, 0.8);
    v.copy(this.focus); v.x += noise(t * 17, 9) * s; v.y += noise(t * 23, 11) * s; c.lookAt(v); c.rotation.z += noise(t * 15, 13) * s * 0.05 + (this.roll || 0);
    if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
}
