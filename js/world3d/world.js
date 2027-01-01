// The living table: takes a snapshot of the tracker, keeps a 3D world in step with it.
import { T, CELL, clamp, lerp, damp, smooth, hash, load, disposeTree, SUN_DIR } from './kit.js';
import { Sky, buildGorge, buildBoard, DEPTH } from './gorge.js';
import { buildPlace } from './places.js';
import { Bridge, Physics, initPhysics, STEP } from './bridge.js';
import { Figure, loadClips } from './figures.js';
import { Effects, Mist, Weather, Lurker, TINT } from './effects.js';
import { Director } from './camera.js';
import { Hud } from './hud.js';
import { voyage, warmWorld } from './voyage.js';
import { fly, touch, blast, sweep, bless, lookOf, beam, rayOf, Zones } from './spells.js';
// Firestore gives objects back with their keys in another order: compare what they say, not how they are written
const same = o => JSON.stringify(o || null, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort((a, b) => (a[0] < b[0] ? -1 : 1))) : v);

const v = new T.Vector3(), w = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
const LANE = 0.62;

export class World {
  constructor(canvas, hudRoot, opt = {}) {
    this.opt = opt; this.canvas = canvas;
    const r = this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.manual });
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.info.autoReset = false;
    this.scene = new T.Scene(); this.camera = new T.PerspectiveCamera(34, 16 / 9, 0.3, 420);
    this.sky = new Sky(this.scene); this.fx = new Effects(this); this.dir = new Director(this); this.zones = new Zones(this); this.hud = new Hud(hudRoot); this.hud.camera = this.camera;
    this.figures = new Map(); this.time = 0; this.scale = 1; this.scaleTo = 1; this.jobs = []; this.torches = []; this.feedId = null; this.acc = 0;
    this.phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900; if (this.phone) this.sky.sun.shadow.mapSize.set(1024, 1024);
    this.q = { dpr: Math.min(window.devicePixelRatio || 1, 1.5), bloom: true, ms: 16, n: 0, t: 0, level: 3 };
    this.post(); this.resize(); addEventListener('resize', () => this.resize());
    this.bindInput();
  }
  async init() { await loadClips(); if (!this.opt.manual) this.loop(); }

  // ── Look ───────────────────────────────────────────────────
  post() {
    const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }); this.comp = new T.EffectComposer(this.renderer, rt); this.comp.addPass(new T.RenderPass(this.scene, this.camera));
    this.bloom = new T.UnrealBloomPass(new T.Vector2(4, 4), 0.42, 0.7, 0.92); this.comp.addPass(this.bloom);
    this.grade = new T.ShaderPass({ uniforms: { tDiffuse: { value: null }, exp: { value: 1 }, t: { value: 0 }, pain: { value: 0 }, focus: { value: 0 }, tint: { value: new T.Color(1, 1, 1) } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `uniform sampler2D tDiffuse; uniform float exp,t,pain,focus; uniform vec3 tint; varying vec2 u;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec3 c=texture2D(tDiffuse,u).rgb*exp*.78; c=aces(c); c=pow(c,vec3(1./2.2)); float l=dot(c,vec3(.3,.59,.11));
        c=mix(c, c*vec3(.93,.98,1.09)+vec3(.0,.006,.018), (1.-smoothstep(.0,.45,l))*.8); c=mix(c,c*vec3(1.05,1.01,.93),smoothstep(.5,1.,l)*.7); c=mix(vec3(l),c,1.12-focus*.42); c=mix(c,c*c*(3.-2.*c),.38);
        vec2 p=(u-.5)*vec2(1.05,1.); float d=dot(p,p); c*=1.-smoothstep(.12,.62,d)*(.55+focus*.55); c+=(fract(sin(dot(u*(t+1.),vec2(12.9898,78.233)))*43758.5453)-.5)*.018; gl_FragColor=vec4(c,1.); }` });
    this.comp.addPass(this.grade);
  }
  resize() { const W = this.canvas.clientWidth || innerWidth, H = this.canvas.clientHeight || innerHeight; this.renderer.setPixelRatio(this.q.dpr); this.renderer.setSize(W, H, false); this.comp.setPixelRatio(this.q.dpr); this.comp.setSize(W, H); this.camera.aspect = W / H; this.camera.updateProjectionMatrix(); this.hud.w = W; this.hud.h = H; this.fx.setPx(H * this.q.dpr); }
  // Slow laptop? Give up sharpness first, then glow, then shadows. Never smoothness.
  tune(ms) {
    const q = this.q; q.t += ms; q.n++; if (q.t < 2500) return; const avg = q.t / q.n; q.ms = avg; q.t = q.n = 0; if (document.hidden) return;
    const max = Math.min(devicePixelRatio || 1, 1.5);
    if (avg > 24) { q.good = 0; if (q.dpr > 0.62) q.dpr = Math.max(0.6, q.dpr * (avg > 40 ? 0.72 : 0.86)); else if (q.level > 2) { q.level = 2; this.bloom.enabled = false; } else if (q.level > 1) { q.level = 1; this.sky.sun.shadow.mapSize.set(1024, 1024); if (this.sky.sun.shadow.map) { this.sky.sun.shadow.map.dispose(); this.sky.sun.shadow.map = null; } } else if (q.level > 0) { q.level = 0; this.sky.sun.castShadow = false; } else return; this.resize(); }
    else if (avg < 17.6 && q.dpr < max) { q.good = (q.good || 0) + 1; if (q.good > 3 && !q.stuck) { q.dpr = Math.min(max, q.dpr * 1.12); q.good = 0; this.resize(); } }
  }

  // ── Snapshot in ────────────────────────────────────────────
  apply(snap) { this.travel(snap); this.next = snap; if (!this.busy) this.busy = this.drain().catch(e => { console.error(e); if (this.onError) this.onError(e); }).finally(() => { this.busy = null; if (this.next) this.apply(this.next); }); return this.busy; }
  // On the way somewhere: over everything, and before the next place is built behind it
  travel(s) {
    const t = s.trip, up = this.hud.root.querySelector('.w-voyage'); if (up && up.next === undefined && (t ? t.id : 0) !== up.trip) { up.next = t && t.leg === 2 ? t : null; if (up.next) this.went = t.id; }
    if (!this.snap) { this.went = t ? t.id : 0; return warmWorld(s.world); } if (!t) return warmWorld(s.world); if (this.went === t.id || !s.world || s.active) return; this.went = t.id; voyage(this.hud.root, s.world, t);
  }
  async drain() {
    while (this.next) {
      const s = this.next; this.next = null; const sc = s.scene || null, map = s.map, solid = map && (map.props || []).filter(p => p.kind !== 'aoe'); // a spell on the ground is not a new map
      const key = same(sc && sc.template === 'rope-bridge' && map && map.gorge ? ['gorge', sc.id, map.gorge, map.seed, sc.weather === 'snow', sc.torches !== false] : map && map.place && window.PLACES && PLACES[map.place.k] ? ['place', sc && sc.id, map.place, map.walls, solid, map.buildings, !!sc && sc.weather === 'snow'] : map ? ['board', map.cols, map.rows, map.ground, map.seed, map.buildings, map.roads, map.bgImage && map.bgImage.length] : ['none']);
      const fresh = key !== this.key; if (fresh) { this.key = key; await this.build(sc, map); }
      if (this.place.sync && map) { const k2 = same([map.walls, solid, map.fog]); if (k2 !== this.key2 && !fresh) await this.place.sync(map); this.key2 = k2; }
      this.snap = s; this.map = map; this.mood(sc, fresh);
      if (this.bridge) this.syncBridge(sc, fresh); if (this.place.setStep && fresh) { this.step3 = (sc && sc.step) || 0; this.place.setStep(this.step3, false); }
      await this.syncFigures(s, fresh); this.hud.sync(s, this.figures); if (fresh) await this.warm();
      if (this.place.setStep && !fresh) this.syncStep(sc); this.syncFeed(s, fresh); this.zones.sync(map, fresh); if (s.camera && s.camera !== this.dir.mode) { this.dir.mode = s.camera; this.dir.reset(); }
      const sign = (sc && sc.name) || s.place; if (fresh && sign && !this.quiet) { this.dir.az = -0.8; this.dir.el = 0.2; this.dir.dist = 48; this.dir.cue('arrive', 6.5); this.hud.title(sign, '', 4.2, 'scene'); }
      const us = s.creatures.filter(c => c.hero), lost = !!s.active && us.length > 0 && us.every(c => c.hp <= 0); if (lost && !this.lost && !fresh) this.after(us.some(c => c.isDead) ? 7.8 : 3.4, () => { this.hud.grief(true); this.hud.title('Nobody is left standing', '', 6, 'gone wide'); }); this.lost = lost;
      const day = s.day && s.day.n + s.day.part; if (day && this.day && day !== this.day && !fresh && !s.active) this.hud.title(s.day.part[0].toUpperCase() + s.day.part.slice(1), 'Day ' + s.day.n, 3.6, 'scene'); this.day = day;
      this.hud.tell(s.tell); this.meet(s.tell); this.hud.rolls(s.rolls); this.syncEnter(s, fresh); this.turnChange(s, fresh); if (this.onReady) { this.onReady(); this.onReady = null; }
    }
  }
  async build(sc, map) {
    this.figures.forEach(f => { this.fx.drop(f); f.dispose(); }); this.figures.clear(); this.zones.clear(); this.jobs = []; this.sky.sea = false; this.dir.roll = 0; this.moodKey = ''; this.dir.shot = null; this.hud.letterbox(false);
    if (this.place) { this.scene.remove(this.place.group); disposeTree(this.place.group); } if (this.bridge) { this.scene.remove(this.bridge.group); disposeTree(this.bridge.group); this.bridge = null; } if (this.mist) { this.scene.remove(this.mist.group); this.mist.tex.dispose(); disposeTree(this.mist.group); } if (this.lurker) { this.scene.remove(this.lurker.g); disposeTree(this.lurker.g); } this.lurker = null; if (this.phys) this.phys.free(); this.phys = null; this.torches.forEach(t => { this.scene.remove(t.g, t.l); disposeTree(t.g); }); this.torches = [];
    const gorge = sc && sc.template === 'rope-bridge' && map && map.gorge;
    if (gorge) {
      const [place] = await Promise.all([buildGorge(this.scene, map, sc), initPhysics()]); this.place = place; this.place.gorge = true; this.newBridge(); this.lurker = new Lurker(this.scene, this.place);
      if (sc.torches !== false) for (const s of [-1, 1]) await this.torch(s * (this.place.half + 1.6), this.place.zc - this.place.width / 2 - 1.0);
    } else if (map && map.place && window.PLACES && PLACES[map.place.k]) { this.sky.sea = map.place.k === 'ship'; this.moodKey = ''; this.place = await buildPlace(this.scene, map, sc, this); }
    else { this.place = await buildBoard(this.scene, map || { cols: 22, rows: 14, ground: 'grass', seed: 3 }); }
    this.mist = new Mist(this.scene, this.place, DEPTH);
  }
  newBridge() {
    this.figures.forEach(f => { f.body = null; }); if (this.bridge) { this.scene.remove(this.bridge.group); disposeTree(this.bridge.group); } if (this.phys) this.phys.free();
    const p = this.place, ph = this.phys = new Physics(); for (const s of [-1, 1]) ph.box(s * (p.half + 10.25), -DEPTH / 2 - 0.1, p.zc, 10, DEPTH / 2, 40); ph.box(0, -DEPTH - 1, p.zc, 30, 1, 40);
    this.bridge = new Bridge(ph, { half: p.half, width: p.width, zc: p.zc, seed: this.map ? this.map.seed : 5, depth: DEPTH }); this.scene.add(this.bridge.group);
  }
  async torch(x, z) {
    const g = new T.Group(), pole = new T.Mesh(new T.CylinderGeometry(0.07, 0.1, 2.5, 6), new T.MeshStandardMaterial({ color: 0x4a3524, roughness: 1 })); pole.position.y = 1.2; pole.castShadow = true; const cup = new T.Mesh(new T.CylinderGeometry(0.24, 0.12, 0.3, 8), new T.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.6, flatShading: true })); cup.position.y = 2.5; g.add(pole, cup); g.position.set(x, 0, z); const l = new T.PointLight(0xff9440, 30, 16, 1.7); l.position.set(x, 3.0, z + 0.2); this.scene.add(g, l); this.torches.push({ g, l, x, z });
  }
  mood(sc, fresh) {
    sc = sc || { fog: 0.1, time: 'day' }; const fog = clamp(sc.fog === undefined ? 0.5 : sc.fog, 0, 1), time = (this.place && this.place.mood) || (sc.weather === 'storm' ? 'storm' : sc.time || 'dusk'), k = time + fog;
    if (k !== this.moodKey) { this.moodKey = k; this.sky.apply(time, fog); if (fresh) this.scene.fog.density = this.sky.density; }
    this.mist.amount = fog; if (fresh) this.mist.shown = fog;
    const wk = this.place && this.place.mood ? '' : sc.weather === 'snow' ? 'snow' : sc.weather === 'rain' || sc.weather === 'storm' ? 'rain' : ''; if ((this.weather ? this.weather.kind : '') !== wk) { if (this.weather) this.weather.dispose(this.scene); this.weather = wk ? new Weather(this.scene, wk) : null; } this.storm = sc.weather === 'storm' && !(this.place && this.place.mood);
    if (this.lurker) { this.lurker.on = !!sc.lurker; if (!fresh && sc.stirs && sc.stirs !== this.stirs) this.stir(); this.stirs = sc.stirs; }
  }
  // ── The big moment of a ready-made place ──
  syncStep(sc) {
    const n = (sc && sc.step) || 0, was = this.step3 || 0; if (n === was) return; this.step3 = n; if (n < was) { this.place.setStep(n, false); this.hud.letterbox(false); return; }
    const P = this.place.P, st = P.steps[n - 1]; this.place.setStep(n, true); if (!st) return; let x = 0, z = 0, k = 0, m = this.map; for (let i = 0; i < m.cols; i++) for (let j = 0; j < m.rows; j++) if (P.area(i, j, n)) { x += (i + 0.5) * CELL - m.cols; z += (j + 0.5) * CELL - m.rows; k++; }
    const at = new T.Vector3(x / (k || 1), 1.2, z / (k || 1)); this.hud.letterbox(true); this.dir.cue('look', 6.2, { at, el: 0.3, dist: 25, az: 0.24 }); this.dir.bump(0.6); this.slow(0.45, 0.9, 1.1); this.after(0.7, () => this.hud.title(st.title, '', 3.2)); this.after(6.2, () => this.hud.letterbox(false));
    this.inArea(n).forEach((f, i) => this.after(1 + i * 0.07, () => { f.route = []; f.brace = 1.5; f.play('Block_Hit', 0.9); }, f));
  }
  inArea(n) { const m = this.map, P = this.place && this.place.P; return P ? [...this.figures.values()].filter(f => !f.isDown() && P.area(Math.floor((f.pos.x + m.cols) / CELL), Math.floor((f.pos.z + m.rows) / CELL), n)) : []; }
  stir() { this.lurker.stir(); this.dir.cue('look', 6.8, { at: new T.Vector3(0, -3.2, this.place.zc), el: 0.42, dist: 25, az: 0.16 }); this.after(3.0, () => { this.dir.bump(0.5); if (this.bridge) { this.bridge.shove(0, 1.1, 0.7); this.bridge.tremble = Math.max(this.bridge.tremble, 0.55); } this.onBridge().forEach(f => { f.brace = 0.9; }); }); }

  // ── The bridge ─────────────────────────────────────────────
  syncBridge(sc, fresh) {
    const cuts = (sc.bridge && sc.bridge.cuts) || [], have = this.cutList || [];
    if (fresh) { this.cutList = cuts.slice(); if (cuts.length) this.bridge.restore({ cuts }); return; }
    if (cuts.length < have.length || have.some((k, i) => cuts[i] !== k)) { this.newBridge(); this.cutList = cuts.slice(); if (cuts.length) this.bridge.restore({ cuts }); this.hud.letterbox(false); this.dir.shot = null; this.figures.forEach(f => { if (f.mode !== 'stand') { f.mode = 'stand'; f.root.quaternion.identity(); f.goTo(this.cell(f.id, w), true); } }); return; }
    cuts.slice(have.length).forEach(k => this.cut(k)); this.cutList = cuts.slice();
  }
  // Someone goes over the edge on their own: start them above the drop, not inside the bank
  // Shoved off the cliff: slide past the lip, hang there for a blink, and go
  pushedOff(f, at) {
    const from = f.pos.clone(), n = 7; f.route = []; f.mode = 'shoved'; f.play('Block_Hit', 0.9); this.hud.letterbox(true); this.mist.holeAt.set(at.x, at.z); this.mist.holeTo = 0.85; this.dir.bump(0.5);
    this.dir.cue('look', 2.6, { at: at.clone().setY(-1.5), el: 0.5, dist: 20, az: 0.3 }); this.hud.title(f.c.name + ' goes over', '', 2.6, f.c.type === 'ally' ? 'grim' : '');
    for (let i = 1; i <= n; i++) this.after(i * 0.035, () => { if (f.mode === 'shoved') { f.pos.lerpVectors(from, at, i / n); f.root.position.copy(f.pos); } }, f);
    this.after(0.3, () => { this.slow(0.3, 0.9); this.jump(f, at); }, f); this.after(2.6, () => this.dir.cue('aftermath', 4.5, { who: [f] })); this.after(7, () => { this.hud.letterbox(false); this.mist.holeTo = 0; });
  }
  // Someone alive at the bottom while the rest fight on above: keep the mist open between them and the camera
  seeBelow() {
    const low = [...this.figures.values()].filter(f => f.mode === 'floor' && !f.isDown()), m = this.mist; if (!low.length || this.held) { if (m.low) { m.low = false; m.holeTo = 0; } return; }
    if (m.holeTo && !m.low) return; const c = v.set(0, 0, 0); low.forEach(f => c.add(f.root.position)); c.divideScalar(low.length); const p = this.camera.position, k = clamp((-6 - c.y) / (p.y - c.y || 1), 0, 1); m.low = true; m.holeTo = 0.8; m.holeAt.set(lerp(c.x, p.x, k), lerp(c.z, p.z, k));
  }
  jump(f, at) { f.pos.set(at.x, 0.4, at.z); f.root.position.copy(f.pos); this.drop(f); }
  onBridge() { if (!this.bridge) return []; return [...this.figures.values()].filter(f => f.mode === 'stand' && Math.abs(f.pos.x) < this.place.half + 0.05 && Math.abs(f.pos.z - this.place.zc) < this.place.width / 2 + 0.6); }
  cut(k) {
    if (!this.bridge || this.bridge.cut[k]) return; const c = this.bridge.corner(k), who = this.onBridge(), kind = this.bridge.cutRope(k); v.set(c.x, 1.2, c.z); this.fx.splinter(v, 26); this.fx.burst(v, 0xffe2a8, 20, 4, 0.16); this.fx.flash(v, 0xffd9a0, 46, 0.35);
    if (kind === 'lurch') {
      this.dir.bump(0.95); this.slow(0.3, 1.0); this.hud.letterbox(true); this.held = true; this.dir.cue('held', 9, { x: c.x }); this.mist.holeAt.set(0, this.place.zc); this.mist.holeTo = 0.85; who.forEach((f, i) => this.after(0.05 + i * 0.04, () => { f.route = []; f.brace = 1.6; f.play('Block_Hit', 0.9); }));
      this.after(1.5, () => this.hud.title('It holds.', '', 3)); this.after(9, () => { if (!this.bridge || !this.bridge.broken) this.hud.letterbox(false); this.held = false; this.mist.holeTo = 0; });
      for (const s of [0.5, 1.4, 2.6, 4.2, 6]) this.after(s, () => { if (this.bridge && !this.bridge.broken) { const i = 3 + Math.floor(hash(s + this.time) * (this.bridge.n - 6)), p = this.bridge.planks[i].translation(); for (let q = 0; q < 6; q++) this.fx.dust.add({ x: p.x, y: p.y - 0.1, z: p.z + (hash(q + s) - 0.5) * 3, vy: -0.3, g: 6, life: 1.4, s0: 0.09, s1: 0.05, a: 0.9, r: 0.6, gr: 0.48, b: 0.32 }); this.bridge.shove(0, -0.12, 0.1); } });
    } else if (kind === 'break') this.collapse(c.x, who);
  }
  collapse(x, who) {
    this.hud.card.classList.remove('on');
    this.dir.bump(1.3); this.slow(0.2, 1.35); this.hud.letterbox(true); this.mist.holeTo = 0.9; this.held = false; const falling = [];
    const n = this.bridge.n; for (const f of [0.18, 0.36, 0.4]) { const i = this.bridge.broken === 'w' ? Math.round(n * f) : n - 1 - Math.round(n * f), p = this.bridge.planks[clamp(i, 0, n - 1)].translation(); this.fx.splinter(v.set(p.x, p.y, p.z), 16); }
    who.forEach((f, i) => { const fate = this.fate(f.id); if (fate === 'cling') this.after(0.35 + i * 0.05, () => this.cling(f), f); else if (fate === 'hover') f.hover = 1; else this.after(0.1 + hash(i + f.id % 91) * 0.12, () => { this.drop(f); }, f); if (fate !== 'cling' && fate !== 'hover') falling.push(f); });
    this.dir.cue('break', 4.6, { x: -x, who: who }); this.after(4.6, () => { if (falling.length) this.dir.cue('aftermath', 5.5, { who: falling }); }); this.after(falling.length ? 9 : 6, () => { this.hud.letterbox(false); this.mist.holeTo = 0; });
    this.after(2.1, () => { const p = this.bridge.planks[this.bridge.broken === 'w' ? n - 4 : 3].translation(); this.dir.bump(0.6); this.fx.puff(v.set(this.bridge.broken === 'w' ? this.place.half : -this.place.half, p.y - 4, this.place.zc), 20, 3, 2); });
  }
  fate(id) { const f = this.snap && this.snap.scene && this.snap.scene.fates; return (this.nextFates && this.nextFates[id]) || (f && f[id]) || 'floor'; }
  drop(f) {
    if (!this.phys || f.mode === 'fall') return; f.route = []; f.center(w); const b = f.body = this.phys.capsule(w, { x: (hash(f.id % 83) - 0.5) * 2.2, y: 0.5, z: (hash(f.id % 47) - 0.5) * 2.2 }, { x: (hash(f.id % 31) - 0.5) * 5, y: (hash(f.id % 29) - 0.5) * 3, z: (hash(f.id % 23) - 0.5) * 5 }, 0.42 * f.look.scale, Math.max(0.05, f.height * 0.5 - 0.42 * f.look.scale), f.mass); f.mode = 'fall'; f.fallT = 0; f.hit = false; void b;
  }
  cling(f) { if (!this.bridge.broken) return; const used = [...this.figures.values()].filter(o => o !== f && o.mode === 'cling').map(o => o.slot); let s = 0; while (used.includes(s)) s++; f.slot = s; f.hangFrom = f.root.position.clone(); f.hangT = 0; f.mode = 'cling'; f.route = []; }
  land(f) { const p = f.body.translation(); this.phys.world.removeRigidBody(f.body); f.body = null; f.mode = 'floor'; f.pos.set(p.x, -DEPTH, p.z); f.root.quaternion.identity(); const c = this.cell(f.id, w); f.goTo(c, false); f.pos.x = lerp(p.x, c.x, 0.7); f.pos.z = lerp(p.z, c.z, 0.7); f.downT = 2.6; }

  // ── Figures ────────────────────────────────────────────────
  cell(id, out) { const m = this.map, p = m && m.tokens && m.tokens[id]; if (!p) return out.set(0, 0, 0); return out.set((p.x + 0.5) * CELL - m.cols, 0, (p.y + 0.5) * CELL - m.rows); }
  inGorge(x, z) { return this.place && this.place.gorge && Math.abs(x) < this.place.half; }
  surface(x, z, out, mode) {
    out.n.copy(UP); if (mode === 'floor') { const e = smooth((Math.abs(x) - this.place.half + 2.5) / 3) * 1.4; out.y = -DEPTH + 0.02 + e; return out; }
    if (this.bridge && !this.bridge.broken && Math.abs(x) < this.place.half + 0.15) return this.bridge.surface(x, clamp(z, this.place.zc - this.place.width / 2, this.place.zc + this.place.width / 2), out);
    out.y = this.place ? this.place.ground(Math.sign(x) || 1, x, z) : 0; if (this.place && this.place.gorge && Math.abs(x) < this.place.half + 0.15) out.y = 0; return out;
  }
  path(a, b) {
    const out = [], p = this.place; if (p && p.gorge && this.bridge && !this.bridge.broken) { const side = x => Math.abs(x) < p.half ? 0 : Math.sign(x), sa = side(a.x), sb = side(b.x), lane = z => clamp(z, p.zc - p.width / 2 * LANE, p.zc + p.width / 2 * LANE); const mouth = (s, z) => new T.Vector3(s * (p.half + 0.8), 0, lane(z)); if (sa !== sb) { if (sa) out.push(mouth(sa, sb ? b.z : b.z)); if (sb && sb !== sa) out.push(mouth(sb, b.z)); } }
    const m = this.map; if (m && ((m.walls || []).length || window.shutDoors(m).length) && !m.gorge) { // around the walls, not through them
      const sq = q => ({ x: clamp(Math.floor((q.x + m.cols) / CELL), 0, m.cols - 1), y: clamp(Math.floor((q.z + m.rows) / CELL), 0, m.rows - 1) }), A = sq(a), B = sq(b), way = window.wallBetween(m, A, B) && window.walkSteps(m, A, B);
      if (way) way.slice(0, -1).forEach((q, i) => { const o = way[i - 1] || A, n = way[i + 1]; if (n.x - q.x !== q.x - o.x || n.y - q.y !== q.y - o.y) out.push(new T.Vector3((q.x + 0.5) * CELL - m.cols, 0, (q.y + 0.5) * CELL - m.rows)); });
    }
    out.push(b.clone()); return out;
  }
  async syncFigures(s, fresh) {
    const seen = new Set(), wait = [];
    for (const c of s.creatures || []) {
      if (!s.map || !s.map.tokens || !s.map.tokens[c.id]) continue; seen.add(c.id); let f = this.figures.get(c.id), born = false;
      if (f && (f.c.name !== c.name || f.c.cls !== c.cls || f.c.weapon !== c.weapon || f.c.race !== c.race || f.c.look !== c.look || same(f.c.avatar) !== same(c.avatar) || (f.c.creatureType !== c.creatureType && f.look.kind !== 'person'))) { if (!fresh && f.c.look !== c.look && f.c.name === c.name) this.morph(f, c); if (!fresh && s.enter && s.enter.mask && s.enter.id === c.id) this.unmask(f); this.fx.drop(f); f.dispose(); f = null; this.figures.delete(c.id); }
      if (!f) { f = new Figure(this, c); this.figures.set(c.id, f); this.scene.add(f.root); born = true; wait.push(f.ready.then(() => this.portrait(f))); }
      const was = f.c; f.c = c; f.active = s.active && s.turnId === c.id; this.cell(c.id, w); const over = this.inGorge(w.x, w.z), broken = this.bridge && this.bridge.broken, g = s.map.gorge, tk = s.map.tokens[c.id], edge = over && !broken && g && (tk.y < g.y0 || tk.y > g.y1), inG = over && (broken || edge), moved = born || Math.abs(f.target.x - w.x) + Math.abs(f.target.z - w.z) > 0.01;
      if (born) { f.goTo(w, true); f.yaw = f.yawTo = w.x > 0 ? -Math.PI / 2 : Math.PI / 2; if (!this.place.gorge) f.yaw = f.yawTo = c.type === 'enemy' || !s.creatures.some(x => x.type === 'enemy') ? 0 : Math.PI; f.mode = inG ? (this.fate(c.id) === 'cling' ? 'stand' : this.fate(c.id) === 'hover' ? 'stand' : 'floor') : 'stand'; if (inG && broken && this.fate(c.id) === 'cling') { this.cling(f); f.hangT = 0.98; } if (!fresh) { wait[wait.length - 1].then(() => { if (f.seen('called')) this.arrive(f); else this.fx.puff(f.root.position, 10, 1.6, 0.9); }); } }
      else {
        if (inG && f.mode !== 'fall') { const want = this.fate(c.id) === 'cling' ? 'cling' : this.fate(c.id) === 'hover' ? 'stand' : 'floor'; if (want !== f.mode && !this.jobs.some(j => j.f === f)) { if (want === 'cling') this.cling(f); else if (want === 'floor') { if (edge && f.mode === 'stand') this.pushedOff(f, w.clone()); else if (f.mode === 'stand') this.jump(f, w); else this.drop(f); } } }
        if (moved && f.mode !== 'fall') { if (f.mode !== 'stand' && !inG) { this.fx.puff(f.root.position, 10, 1.4, 1); f.mode = 'stand'; f.root.quaternion.identity(); f.goTo(w, true); this.fx.puff(w, 10, 1.4, 1); } else if (c.blinked && c.blinked !== was.blinked) { this.blink(f, w); } else if (c.flung && c.flung !== was.flung && f.mode === 'stand') f.fling(w); else f.goTo(w); }
        this.changes(f, was, c);
      }
    }
    this.figures.forEach((f, id) => { if (!seen.has(id)) { if (f.seen('called')) this.leave(f); else this.fx.puff(f.center(v), 12, 1.6, 1); this.fx.drop(f); f.dispose(); this.figures.delete(id); } });
    if (fresh) await Promise.all(wait);
  }
  // Misty Step: gone in a puff of silver, back in another
  blink(f, to) {
    const out = at => { this.fx.flash(at, 0xbcd4ff, 40, 0.5); this.fx.burst(at, 0xcfe0ff, 30, 3.2, 0.18, { g: -1 }); };
    out(f.center(new T.Vector3())); this.fx.puff(f.root.position, 12, 1.5, 1); f.goTo(to, true); this.fx.puff(to, 12, 1.5, 1); out(f.center(new T.Vector3()));
  }
  // Called from somewhere else: a circle of light on the ground, and there they stand. Sent home the same way
  arrive(f) {
    const p = f.root.position.clone(), R = Math.max(1, f.radius * 2.2), col = 0xa9c8ff; p.y += 0.12; f.lean.visible = false; this.fx.circle(p, R, col, 1.9);
    for (let i = 0; i < 6; i++) this.after(0.12 * i, () => this.fx.column(p, R, col, 10));
    this.after(0.75, () => { f.lean.visible = true; this.fx.flash(f.center(v), col, 60, 0.6); this.fx.burst(f.center(v), 0xdfe9ff, 26, 3.4, 0.17, { g: -1.4 }); }, f);
  }
  leave(f) { const p = f.root.position.clone(), R = Math.max(1, f.radius * 2.2); this.fx.burst(f.center(v), 0xdfe9ff, 30, 2.6, 0.18, { g: -2.5 }); p.y += 0.12; this.fx.circle(p, R, 0xa9c8ff, 1.1); }
  // A druid drops to all fours, an ogre turns into a frog: a flash of light where they stood
  morph(f, c) {
    const at = f.center(new T.Vector3()), wild = c.look && c.type === 'ally'; if (/mist/i.test(c.look || f.c.look || '')) { this.fx.puff(at, 40, 1.8, 2.2, 0xb8c0cc, 0.6); this.fx.puff(f.root.position, 26, 2.6, 1.8, 0x98a2b0, 0.5); if (c.look) { this.hud.title('Mist', c.name, 2.8, 'spell'); this.dir.bump(0.3); } return; } this.fx.flash(at, 0xc8ffb0, 60, 0.7); this.fx.burst(at, 0xb8f08a, 34, 5, 0.2, { g: -1.5 }); this.fx.shock(v.copy(f.root.position).setY(f.root.position.y + 0.15), 0xb8f08a, f.radius * 6);
    if (c.look) { this.hud.title(c.look, c.name, 2.8, 'spell'); this.dir.bump(wild ? 0.5 : 0.3); this.after(0.5, () => { const g = this.figures.get(c.id); if (g && g.rig && g.attack) g.attack('breath'); }); }
  }
  changes(f, a, b) {
    // A hero is gone: the colour goes out of the world for a moment. Or somebody brought them back
    if (b.hero && b.isDead && !a.isDead) this.after(1.4, () => { this.hud.grief(true); this.hud.title(b.name, b.slain ? 'Killed by ' + b.slain : 'Dead', 6, 'gone'); });
    else if (b.hero && a.isDead && !b.isDead) { this.hud.grief(false); this.after(0.4, () => { f.center(v); this.fx.burst(v, 0xffd98a, 46, 5, 0.22); this.hud.title(b.name, 'Alive again', 3.6, 'back'); }); }
    const n = (a.seen || {}).copies || 0, left = (b.seen || {}).copies || 0; if (left < n) this.after(0.5, () => { for (let i = left; i < n; i++) if (f.ghostAt(i, v)) this.fx.burst(v, 0xbfd6ff, 22, 3, 0.16); });
    if (b.hp < a.hp) { const lost = a.hp - b.hp, big = lost / (a.maxHp || 1) > 0.25, feed = this.snap.feed, mine = feed && String(feed.id) !== String(this.feedId) && (feed.target === b.name || (feed.targets || []).some(t => t.name === b.name));
      if (!mine) { f.hurt(big); f.center(v); this.fx.burst(v, 0xff4a30, 14, 3.4, 0.15); if (b.type === 'ally') this.hud.float(f, '−' + lost, 'dmg'); } if (b.type === 'ally' && b.hp <= 0 && a.hp > 0) this.after(mine ? 1.1 : 0.2, () => { this.dir.bump(0.6); this.slow(0.35, 0.9); this.hud.title(b.name + ' falls', '', 2.6, 'grim'); }); }
    else if (b.hp > a.hp) { this.fx.heal(f); if (b.type === 'ally') this.hud.float(f, '+' + (b.hp - a.hp), 'heal'); }
    const fresh = (b.conditions || []).filter(c => !(a.conditions || []).includes(c) && !['Unconscious', 'Dodging', 'Disengaged'].includes(c)); if (fresh.length) this.after(0.2, () => this.hud.float(f, fresh.join(' · '), 'cond')); fresh.slice(0, 1).forEach((c, i) => this.after(0.2 + i * 0.25, () => {  this.fx.shock(v.copy(f.root.position).setY(f.root.position.y + 0.15), 0xffc27a, f.radius * 3.4); }));
  }
  active() { return this.snap && this.snap.active ? this.figures.get(this.snap.turnId) : null; }
  turnChange(s, fresh) { const k = s.active ? s.turnId + ':' + s.round : ''; if (k === this.turnKey) return; this.turnKey = k; if (fresh) return; const f = this.active(); if (this.dir.shot && this.dir.shot.type === 'arrive') this.dir.shot = null; if (f && f.model) this.fx.shock(v.copy(f.root.position).setY(f.root.position.y + 0.12), f.c.type === 'enemy' ? 0xff6a4d : 0x8fdcff, f.radius * 4.5, 0.9); }

  // ── A boss steps out, or takes a turn for the worse ──
  syncEnter(s, fresh) {
    const e = s.enter, f = e && this.figures.get(e.id); if (!e || this.entered === e.n) return; if (fresh) { this.entered = e.n; return; } if (!f) return; this.entered = e.n;
    f.ready.then(() => { if (this.figures.get(e.id) !== f || !f.model || f.isDown()) return; if (e.roar) this.after(1.4, () => this.roar(f), f); else this.enter(f, e.as); });
  }
  others(f) { return [...this.figures.values()].filter(o => o !== f && !o.isDown() && o.mode === 'stand'); }
  // The old woman by the fire isn't one
  unmask(f) { const at = f.center(new T.Vector3()); this.fx.puff(at, 46, 1.9, 2.4, 0x3a3040, 0.7); this.fx.puff(f.root.position, 30, 2.8, 2, 0x5a4a58, 0.5); this.fx.flash(at, 0xff9a5a, 50, 0.8); }
  enter(f, as) {
    const foes = this.others(f).filter(o => (o.c.type === 'enemy') !== (f.c.type === 'enemy')), at = foes.reduce((n, o) => n.add(o.pos), new T.Vector3()).divideScalar(foes.length || 1), az = foes.length ? clamp(Math.atan2(at.x - f.pos.x, at.z - f.pos.z), -0.8, 0.8) : 0.2;
    f.route = []; f.yaw = f.yawTo = az + (az > 0 ? -0.42 : 0.42); this.hud.letterbox(true, true); this.held = true; this.fx.flash(v.set(f.pos.x + Math.sin(az + 0.5) * f.radius * 4, f.root.position.y + f.height * 1.3, f.pos.z + Math.cos(az + 0.5) * f.radius * 4), 0xffe0bc, 150 * Math.max(1, f.radius), 8); this.dir.cue('boss', 5, { who: f, az });
    this.after(0.9, () => this.roar(f), f); this.after(1.5, () => this.hud.title(f.c.name, as || '', 3.1, 'boss'), f);
    this.after(5, () => { this.hud.letterbox(false); this.held = false; if (foes.length) f.face(at); });
  }
  roar(f) {
    const wait = f.rig ? f.attack('breath') : 0.35, big = f.height > 3; if (!f.rig) f.play(/staff|wand/.test(f.look.weapon) ? 'Spellcast_Raise' : 'Cheer', f.big ? 0.8 : 1);
    this.after(wait, () => { const p = f.root.position.clone(); p.y += 0.15; this.dir.bump(big ? 1.15 : 0.8); this.slow(0.5, 0.7); this.fx.puff(p, big ? 34 : 18, big ? 7 : 4, big ? 2 : 1.3); this.fx.shock(p, 0xffc9a0, f.radius * 8, 0.9);
      if (this.bridge && !this.bridge.broken && big) this.bridge.shove(0, -0.6); this.others(f).forEach((o, i) => this.after(0.08 + o.pos.distanceTo(f.pos) / 60 + i * 0.02, () => { o.brace = 1.2; if (o.c.type !== f.c.type) o.face(f.pos); o.play('Block_Hit', 0.9); }, o)); }, f);
  }

  // ── Attacks, spells, heals: the DM's last result, acted out ──
  syncFeed(s, fresh) {
    const r = s.feed; if (!r || String(r.id) === String(this.feedId)) return; this.feedId = r.id; if (fresh || (r.ts && Date.now() - new Date(r.ts).getTime() > 15000)) return; const by = n => [...this.figures.values()].find(f => f.c.name === n), a = by(r.attacker || r.caster);
    if (r.kind === 'attack') { const t = by(r.target); if (!t) return; this.strike(a, t, r); }
    else if (r.kind === 'heal') { const t = by(r.target); if (a && a !== t) { a.face(t ? t.pos : a.pos); a.play('Spellcast_Raise'); } if (t) this.after(0.5, () => this.fx.heal(t)); }
    else if (r.kind === 'spell') this.cast(a, r, by);
  }
  // Counterspell: a thread of violet, and the other one's magic comes apart in their hands
  unmake(a, b, r) {
    a.face(b ? b.pos : a.pos); if (a.rig) a.attack('breath'); else a.play('Spellcast_Shoot'); this.hud.title('Counterspell', a.c.name, 2.6, 'spell'); if (!b) return; this.dir.cue('attack', 2.8, { a, b });
    const col = 0xb07aff, from = a.hand(new T.Vector3()), to = b.hand(new T.Vector3()); for (let i = 0; i < 5; i++) this.after(0.05 * i, () => this.fx.burst(b.hand(v), 0xffc27a, 6, 1.6, 0.14));
    this.after(0.45, () => this.fx.bolt(from, to, col, 0.28, () => { if (r.worked) { this.fx.flash(to, col, 70, 0.6); this.fx.burst(to, col, 44, 5.5, 0.2, { g: 6 }); this.fx.shock(v.copy(b.root.position).setY(b.root.position.y + 0.15), col, b.radius * 5); b.hurt(false); this.dir.bump(0.5); } else this.fx.burst(to, col, 12, 2, 0.12); this.hud.float(b, r.worked ? 'Fizzles out' : 'Too strong', 'cond'); }));
  }
  // What the caster does, how it gets there, and what it does to each of them. A blast the DM is still
  // waiting on saves for lands first (`at`); the results follow on their own (`after`).
  cast(a, r, by) {
    if (r.stopped && a) return this.unmake(a, by(r.stopped), r);
    const name = r.spellName || r.actionName || '', kind = lookOf(name, r.damageType), ts = (r.targets || []).map(t => [by(t.name), t]).filter(x => x[0]), m = this.map, area = r.aim && m;
    const show = (f, t) => {
      if (t.healed !== undefined) { this.fx.heal(f); return; }
      if (t.taken > 0) { f.hurt(t.taken > (f.c.maxHp || 40) * 0.2); this.hud.float(f, '−' + t.taken, 'dmg'); this.dir.bump(0.45); }
      else if (t.buffed || r.buff) bless(this, f);
      else if (t.save ? t.save.saved : t.hit === false) { f.dodge(); this.hud.float(f, t.save ? 'Saved' : 'Miss', 'miss'); }
    };
    if (r.after) { ts.forEach(([f, t], i) => this.after(0.15 + i * 0.12, () => { if (t.taken > 0) this.fx.burst(f.center(v), TINT[kind] || TINT[''], 18, 4, 0.18); show(f, t); })); return; }
    const spot = area ? new T.Vector3((r.aim.x + 0.5) * CELL - m.cols, 0.8, (r.aim.y + 0.5) * CELL - m.rows) : null, R = (r.radius || r.aoeFt || 20) / 5 * CELL, first = spot || (ts[0] && ts[0][0].pos) || ((by((r.at || [])[0]) || {}).pos);
    if (a && first && !(ts[0] && ts[0][0] === a && !area) && !r.self) a.face(first);
    const out = area && a && (r.shape === 'cone' || r.shape === 'line' || r.shape === 'cube'), breath = /breath/i.test(name), wall = r.shape === 'wall' || r.shape === 'ring'; let hits = 0.5;
    if (a) { if (a.rig) hits = a.attack(out || breath ? 'breath' : undefined); else a.play(r.buff || r.self ? 'Spellcast_Raise' : 'Spellcast_Shoot'); }
    const ray = rayOf(name); if ((r.spell || ray) && name) this.hud.title(name, a ? a.c.name : '', 2.6, 'spell');
    if (area) {
      const at = a ? a.pos.clone().lerp(spot, out ? 0.6 : 0.75) : spot.clone(); at.y = 1; this.dir.cue('look', 3.6, { at, el: 0.26, dist: clamp((a && !r.self ? a.pos.distanceTo(spot) : 0) + R * 1.5, 13, 34), az: 0.25 });
      if (out) { const end = spot.clone().sub(a.pos).setY(0); if (!end.lengthSq()) end.set(0, 0, 1); end.normalize().multiplyScalar(R).add(a.pos).setY(0.7); this.after(hits, () => sweep(this, kind, a, end, r.shape === 'line')); hits += kind === 'lightning' ? 0.1 : clamp(R / 26, 0.25, 0.9); }
      else if (wall) hits += 0.3; // the wall comes up by itself (spellwalls.js)
      else if (r.self || !a || kind === 'lightning' || kind === 'radiant' || kind === 'psychic' || kind === 'vines' || kind === 'tendrils' || kind === 'fog' || kind === 'dark') this.after(hits, () => blast(this, kind, spot, R));
      else { const secs = clamp(a.pos.distanceTo(spot) / 30, 0.2, 0.6); this.after(hits, () => fly(this, kind, a.hand(new T.Vector3()), spot, secs, () => blast(this, kind, spot, R))); hits += secs; }
    } else (r.at || []).map(by).filter(Boolean).forEach(f => this.after(hits, () => ray && a ? beam(this, a, f, ray, () => touch(this, kind, f, ray)) : touch(this, kind, f)));
    // Everyone caught in it ducks while the dice are out
    (r.at || []).map(by).filter(f => f && !f.isDown()).forEach((f, i) => this.after(hits + 0.05 + i * 0.05, () => f.play('Block_Hit', 0.9)));
    ts.forEach(([f, t], i) => {
      if (area) { this.after(hits + 0.12 + i * 0.07, () => show(f, t)); return; }
      const land = () => { if (t.healed === undefined && !t.buffed && !r.buff && t.hit !== false) touch(this, kind, f, ray); show(f, t); };
      this.after((a ? hits : 0.1) + i * 0.14, () => { if (!a || a === f || t.healed !== undefined || t.buffed || r.buff) land(); else if (ray) beam(this, a, f, ray, land); else fly(this, kind, a.hand(new T.Vector3()), f.center(new T.Vector3()), clamp(a.pos.distanceTo(f.pos) / 26, 0.18, 0.7), land); });
    });
    if (r.buff && !ts.length && a) this.after(0.5, () => bless(this, a));
  }
  breathe(a, to, type) { const kind = String(type || '').toLowerCase() || (a.rig && a.rig.breath) || 'fire'; a.face(to); const wait = a.rig ? a.attack('breath') : 0.3; this.after(wait, () => { this.fx.breath(o => a.hand(o), to, kind); this.dir.bump(0.8); }); }
  strike(a, t, r) {
    const ranged = a && a.pos.distanceTo(t.pos) > 6.5, big = r.crit; if (a) { a.face(t.pos); if (!a.isDown()) t.face(a.pos); this.dir.cue('attack', big ? 3.4 : 2.5, { a, b: t, close: big }); if (big) this.slow(0.32, 0.9, 0.25); }
    if (a && a.rig && /breath/i.test(r.actionName || '')) { this.breathe(a, t.center(new T.Vector3()), r.damageType); this.after(1.0, () => { t.center(v); if (r.hit) { t.hurt(true); this.fx.burst(v, TINT[String(r.damageType || '').toLowerCase()] || TINT.fire, 40, 6, 0.3); if (r.amount) this.hud.float(t, '−' + r.amount, 'dmg crit'); } else { t.dodge(); this.hud.float(t, 'Miss', 'miss'); } }); return; }
    const kind = r.spell ? lookOf(r.actionName, r.damageType) : String(r.damageType || '').toLowerCase(); if (r.spell && r.actionName) this.hud.title(r.actionName, a ? a.c.name : '', 2.2, 'spell'); const magic = a && (r.spell || /staff|wand/.test(a.look.weapon) || (a.rig && a.rig.ray)), spell = /bolt|ray|blast|missile|fire|flame|orb|spark|frost|chill|beam/i.test(r.actionName || ''), col = TINT[String(r.damageType || '').toLowerCase()] || TINT['']; const wait = a ? a.attack(ranged && !magic && !a.big && !a.rig && a.look.weapon !== 'bow' ? 'bow' : undefined) : 0.1;
    const hit = () => {
      t.center(v); if (r.hit) { const heavy = a && a.big; t.hurt(big || heavy); if (!ranged && a) this.fx.slash(v, a.yaw, big ? 0xffd070 : 0xfff1d0); if (magic || spell) touch(this, kind, t); else this.fx.burst(v, 0xffb27a, big ? 46 : 20, big ? 7 : 4.4, big ? 0.3 : 0.18); if (!magic && !spell) this.fx.flash(v, 0xffc890, big ? 90 : 34, 0.4); this.dir.bump(big ? 1 : heavy ? 0.75 : 0.35); if (heavy && this.bridge && this.inGorge(t.pos.x, t.pos.z)) this.bridge.shove(0, -0.5); if (big) this.hud.title('Critical hit', '', 1.7, 'crit'); if (r.amount) this.hud.float(t, '−' + r.amount, big ? 'dmg crit' : 'dmg'); }
      else { t.dodge(); this.hud.float(t, 'Miss', 'miss'); }
    };
    this.after(wait, () => { if (!ranged || !a) return hit(); const time = clamp(a.pos.distanceTo(t.pos) / 34, 0.12, 0.6), from = a.hand(new T.Vector3()), to = t.center(new T.Vector3()); if (!r.hit) to.add(w.set(0.8, 0.9, -0.6)); if (magic || spell) fly(this, kind, from, to, time, hit); else this.fx.arrow(from, to, time, hit); });
  }

  // Compile every look the fight might need before it starts, so the first hit never stutters
  async warm() {
    const g = new T.Group(), geo = new T.BoxGeometry(0.01, 0.01, 0.01), B = o => new T.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false, fog: false }, o)), add = m => { const x = new T.Mesh(geo, m); x.frustumCulled = false; g.add(x); return x; };
    add(B({ blending: T.AdditiveBlending, side: T.DoubleSide })); add(B({ transparent: false, depthWrite: true })); add(new T.MeshStandardMaterial({ color: 1 })).castShadow = add(new T.MeshStandardMaterial({ color: 1, flatShading: true })).receiveShadow = true; const both = add(new T.MeshStandardMaterial({ color: 1, roughness: 1 })); both.castShadow = both.receiveShadow = true;
    g.add(new T.Sprite(new T.SpriteMaterial({ map: this.lurker ? this.lurker.eyes[0].material.map : null, blending: T.AdditiveBlending, depthWrite: false, fog: false, transparent: true })));
    g.position.copy(this.dir.focus); this.scene.add(g); if (this.lurker) { this.lurker.g.visible = this.lurker.body.visible = this.lurker.fins.visible = true; }
    const figs = [...this.figures.values()]; figs.forEach(f => { f.ring.visible = true; }); try { await this.renderer.compileAsync(this.scene, this.camera); this.comp.render(); } catch (e) { console.warn(e); } this.scene.remove(g); if (this.kept) geo.dispose(); else this.kept = g;
  }

  // ── Time ───────────────────────────────────────────────────
  after(s, fn, f) { this.jobs.push({ at: this.real + s, fn, f }); }
  slow(k, secs, delay = 0) { this.jobs.push({ at: this.real + delay, fn: () => { this.scaleTo = k; this.scale = k * 1.3; } }, { at: this.real + delay + secs, fn: () => { this.scaleTo = 1; } }); }
  get real() { return this._real || 0; }
  step(raw) {
    raw = Math.min(raw, 0.1); this._real = this.real + raw; const due = this.jobs.filter(j => j.at <= this._real); if (due.length) { this.jobs = this.jobs.filter(j => j.at > this._real); due.forEach(j => { try { j.fn(); } catch (e) { console.error(e); } }); }
    this.scale = damp(this.scale, this.scaleTo, this.scaleTo < 1 ? 14 : 4, raw); const dt = raw * this.scale; this.time += dt; const t = this.time; if (!this.place) return;
    if (this.phys) { this.acc = Math.min(this.acc + dt, 0.1); const loads = this.bridge && !this.bridge.broken ? this.onBridge().map(f => ({ x: f.pos.x, z: f.pos.z, mass: f.mass * (f.moving > 0.3 ? 1 + 0.45 * Math.sin(t * 9 + f.id) : 1) })) : []; while (this.acc >= STEP) { this.acc -= STEP; if (this.bridge) this.bridge.substep(loads); else if (this.anyFalling) this.phys.world.step(); } if (this.bridge) this.bridge.sync(); }
    for (const f of this.figures.values()) {
      f.update(dt, t); f.root.visible = !f.has('Swallowed') && !f.has('Away'); this.fx.conditions(f, dt, t);
      if (f.downT > 0) { if (!this.snap.scene || this.snap.scene.settled !== false || f.downT > 1) f.downT -= dt; if (f.mode === 'floor' && !f.isDown() && !f.has('Prone')) { f.setBase('Lie_Idle', 0.1); if (f.downT <= 0) f.play('Lie_StandUp'); } }
      if (f.mode === 'fall' && f.body) { f.fallT += dt; const p = f.body.translation(), lv = f.body.linvel(); if (!f.hit && p.y < -DEPTH + 1.3 * f.look.scale) { f.hit = true; f.flashT = 1; v.set(p.x, -DEPTH + 0.2, p.z); this.fx.puff(v, 22, 4.5 * f.look.scale, 1.8, 0x97907f, 0.55); this.fx.splinter(v, 10); this.dir.bump(f.big ? 1.2 : 0.7); if (Math.abs(p.x) < 3) this.fx.burst(v, 0xa8dcee, 30, 6, 0.24, { g: 12 }); } if ((f.hit && (f.fallT > 3.4 || Math.hypot(lv.x, lv.y, lv.z) < 0.5)) || f.fallT > 7) this.land(f); }
    }
    this.deep = damp(this.deep || 0, this.place.gorge ? smooth((-4 - this.dir.focus.y) / 6) : 0, 2.6, raw); this.mist.deep = this.sky.deep = this.deep; if (this.place.gorge) this.seeBelow(); this.sky.update(dt, t, this.dir.focus, this.dir.dist); this.place.update(t, dt, this.fx); if (this.place.peek) this.place.peek(this.camera, this.figures, raw); this.mist.update(dt, t, this.scene.fog.color); if (this.weather) this.weather.update(dt, t, this.dir.focus); if (this.lurker) this.lurker.update(dt, t);
    if (this.storm && Math.random() < dt * 0.12) { this.sky.flash = 1; if (Math.random() < 0.5) this.after(0.13, () => { this.sky.flash = 0.7; }); }
    for (const o of this.torches) { const fl = 0.8 + Math.sin(t * 11 + o.x) * 0.07 + Math.sin(t * 23.7 + o.x) * 0.08; o.l.intensity = 34 * fl * this.sky.mood.torch; for (let i = 0; i < 2; i++) if (Math.random() < dt * 34) this.fx.glow.add({ x: o.x + (Math.random() - 0.5) * 0.22, y: 2.65, z: o.z + (Math.random() - 0.5) * 0.22, vx: (Math.random() - 0.3) * 0.5, vy: 1.5 + Math.random(), life: 0.5 + Math.random() * 0.35, s0: 0.62, s1: 0.08, r: 1.7, gr: 0.62, b: 0.14, a: 0.7 }); if (Math.random() < dt * 5) this.fx.glow.add({ x: o.x, y: 2.8, z: o.z, vx: Math.random() * 1.6, vy: 1.5 + Math.random() * 1.6, vz: (Math.random() - 0.5), life: 2.4, s0: 0.08, s1: 0.02, r: 2, gr: 0.8, b: 0.2, drag: 0.4 }); }
    this.fx.update(dt); this.zones.update(dt); this.dir.update(dt, raw); const g = this.grade.uniforms; g.t.value = t % 10; g.exp.value = damp(g.exp.value, this.sky.mood.exposure, 2, raw); g.focus.value = damp(g.focus.value, this.held ? 1 : 0, 2.5, raw);
  }
  // Somebody the party meets steps up to the glass, over whatever is on the table
  meet(t) {
    const on = t && t.who && t.avatar, M = this.met; if (M) M.want = on && M.id === t.id ? 1 : 0; if (!on || M && M.id === t.id) return; if (M) this.unmeet();
    const s = new T.Scene(), sun = new T.DirectionalLight(0xffe0ba, 3.4), rim = new T.DirectionalLight(0x86a8ff, 2.4), c = new T.PerspectiveCamera(26, 1, 0.1, 40); sun.position.set(-3, 5, 6); rim.position.set(4, 4, -5); s.add(sun, rim, new T.HemisphereLight(0xcfdcff, 0x5a4636, 1.5)); s.fog = new T.FogExp2(0, 0);
    // Drawn apart with smooth edges, then laid over the darkened picture
    const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }), veil = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { k: { value: 0 }, m: { value: rt.texture } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'uniform float k;uniform sampler2D m;varying vec2 u;void main(){vec4 f=texture2D(m,u);gl_FragColor=vec4(f.rgb/max(f.a,.001),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\nfloat v=.8*k*(1.-f.a),a=f.a+v;gl_FragColor=vec4((gl_FragColor.rgb*f.a+vec3(.03,.022,.035)*v)/max(a,.001),a);}' })), over = new T.Scene(); veil.frustumCulled = false; over.add(veil);
    const up = new T.Vector3(0, 1, 0), W = { bridge: null, fx: {}, inGorge: () => false, path: (a, b) => [b.clone()], surface: (x, z, o) => { o.n.copy(up); o.y = 0; return o; } }, f = new Figure(W, { id: 7, name: t.name, type: 'ally', hero: true, cls: '', race: '', weapon: '', hp: 1, maxHp: 1, conditions: [], avatar: t.avatar });
    const m = this.met = { id: t.id, s, c, f, veil, over, rt, k: 0, want: 1, t: 0 }; f.ready.then(() => { if (this.met !== m) return; f.ring.visible = false; s.add(f.root); m.in = true; });
  }
  unmeet() { const M = this.met; this.met = null; if (M) { M.f.dispose(); M.veil.geometry.dispose(); M.veil.material.dispose(); M.rt.dispose(); } }
  drawMet() {
    const M = this.met; if (!M || !M.in) return; const now = performance.now(), dt = Math.min(0.05, (now - (M.last || now)) / 1000), R = this.renderer; M.last = now; M.t += dt; M.k = clamp(M.k + (M.want ? dt / 0.9 : -dt / 0.6), 0, 1); if (!M.want && !M.k) return this.unmeet();
    const e = 1 - Math.pow(1 - M.k, 3), w = this.hud.w || 1, h = this.hud.h || 1, tall = w < h, H = M.f.height; M.veil.material.uniforms.k.value = e;
    M.f.yaw = M.f.yawTo = (tall ? 0 : 0.28) - (1 - e) * 1.1 + Math.sin(M.t * 0.5) * 0.05; M.f.update(dt, M.t); M.c.aspect = w / h; M.c.position.set(0, H * 0.66, (tall ? 9.5 : 6.4) - M.t * 0.03); M.c.lookAt(0, H * (tall ? 0.42 : 0.6), 0); M.c.setViewOffset(w, h, tall ? 0 : w * (0.24 + (1 - e) * 0.5), tall ? (1 - e) * h * 0.6 : 0, w, h); M.c.updateProjectionMatrix();
    const a = R.autoClear, tm = R.toneMapping, ex = R.toneMappingExposure; R.autoClear = false; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; const W = Math.round(w * this.q.dpr), G = Math.round(h * this.q.dpr); if (M.rt.width !== W || M.rt.height !== G) M.rt.setSize(W, G); const cc = R.getClearColor(new T.Color()), ca = R.getClearAlpha(); R.setClearColor(0, 0); R.setRenderTarget(M.rt); R.clear(); R.render(M.s, M.c); R.setRenderTarget(null); R.setClearColor(cc, ca); R.render(M.over, M.c); R.autoClear = a; R.toneMapping = tm; R.toneMappingExposure = ex;
  }
  render() { if (!this.place) return; this.renderer.info.reset(); this.comp.render(); this.drawMet(); this.hud.far = this.dir.dist; this.hud.place(this.figures); }
  loop() { let last = performance.now(); const tick = now => { requestAnimationFrame(tick); const ms = now - last; last = now; this.step(ms / 1000); this.render(); if (ms < 500) this.tune(ms); }; requestAnimationFrame(tick); }

  // ── Little portraits for the turn order, photographed from the models ──
  portrait(f) {
    if (f.c.portrait || !f.model) return; const S = 144; if (!this.booth) { const s = new T.Scene(), k = new T.DirectionalLight(0xffe2c0, 3.4), h = new T.HemisphereLight(0xbcd0ff, 0x4a3a3a, 1.6); k.position.set(-2, 3, 4); s.add(k, h); this.booth = { s, c: new T.PerspectiveCamera(24, 1, 0.1, 30), rt: new T.WebGLRenderTarget(S, S, { samples: 4 }), cv: Object.assign(document.createElement('canvas'), { width: S, height: S }) }; }
    const b = this.booth, r = this.renderer, parent = f.lean, m = f.model, py = m.position.y; b.s.background = new T.Color(f.c.type === 'enemy' ? 0x4a1f1a : 0x1e3444); parent.remove(m); m.position.y = 0; const holder = new T.Group(); holder.rotation.y = -0.35; holder.add(m); b.s.add(holder); if (f.mixer) f.mixer.update(0); b.c.far = 90; b.c.updateProjectionMatrix(); holder.updateMatrixWorld(true);
    const rh = f.rig && f.rig.head, head = rh ? rh.getWorldPosition(new T.Vector3()) : f.bones && f.bones.head ? f.bones.head.getWorldPosition(new T.Vector3()) : new T.Vector3(0, f.height * 0.62, 0); const sc = f.look.scale * (f.rig ? f.rig.faceR : 1); if (!rh) head.y += (f.look.head ? 0.42 : 0.3) * sc; b.c.position.set(head.x, head.y + 0.1 * sc, head.z + (rh ? 5.2 : f.look.head || f.look.horns ? 4.6 : 3.7) * sc); b.c.lookAt(head);
    r.setRenderTarget(b.rt); r.clear(); r.render(b.s, b.c); const px = new Uint8Array(S * S * 4); r.readRenderTargetPixels(b.rt, 0, 0, S, S, px); r.setRenderTarget(null); b.s.remove(holder); holder.remove(m); m.position.y = py; parent.add(m);
    const g = b.cv.getContext('2d'), id = g.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = (y * S + x) * 4, o = ((S - 1 - y) * S + x) * 4; for (let k = 0; k < 3; k++) { const c = px[o + k] / 255; id.data[a + k] = 255 * Math.min(1, Math.pow(c, 1 / 2.2)); } id.data[a + 3] = 255; } g.putImageData(id, 0, 0); this.hud.face(f.id, b.cv.toDataURL('image/jpeg', 0.85)); if (this.snap) this.hud.sync(this.snap, this.figures);
  }
  // ── Pointer: drag to look around, tap a rope post to cut ──
  bindInput() {
    const c = this.canvas; let down = null; const ray = new T.Raycaster(), p = new T.Vector2(); const pick = e => { if (!this.bridge || this.bridge.broken) return null; const r = c.getBoundingClientRect(); p.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(p, this.camera); const h = ray.intersectObjects(Object.values(this.bridge.posts), true)[0]; let o = h && h.object; while (o && !o.userData.rope) o = o.parent; return o ? o.userData.rope : null; };
    // One finger or the mouse looks around, two fingers zoom, a clean tap touches
    const touch = new Map(); let pinch = 0; const span = () => { const [a, b] = [...touch.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    c.addEventListener('pointerdown', e => { touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touch.size === 2) { pinch = span(); down = null; } else if (touch.size === 1) down = { x: e.clientX, y: e.clientY, m: 0 }; });
    const lift = e => { touch.delete(e.pointerId); if (e.type === 'pointerup' && down && down.m < 10 && e.target === c) { const k = pick(e); if (k && !this.bridge.cut[k] && this.onRope) this.onRope(k); } down = null; }; addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
    addEventListener('pointermove', e => { const t = touch.get(e.pointerId); if (t) { t.x = e.clientX; t.y = e.clientY; } if (touch.size === 2) { const n = span(); if (pinch > 0 && n > 0) this.dir.zoom(pinch / n - 1); pinch = n; return; } if (!down) { if (e.pointerType === 'mouse' && e.target === c && this.onRope) c.style.cursor = pick(e) ? 'pointer' : ''; return; } const dx = e.clientX - down.x, dy = e.clientY - down.y; down.m += Math.abs(dx) + Math.abs(dy); down.x = e.clientX; down.y = e.clientY; if (down.m > 10) this.dir.drag(dx * (this.phone ? 1.7 : 1), dy * (this.phone ? 1.5 : 1)); });
    c.addEventListener('wheel', e => { e.preventDefault(); this.dir.zoom(Math.sign(e.deltaY) * 0.08); }, { passive: false }); c.addEventListener('dblclick', () => this.dir.reset());
  }
}
export { DEPTH, SUN_DIR };
