// Everyone on the table: who they look like, how they move, how badly hurt they are.
import { T, CELL, load, clamp, lerp, damp, smooth, strHash, hash, softDot, colorMesh } from './kit.js';

const UP = new T.Vector3(0, 1, 0), v = new T.Vector3(), v2 = new T.Vector3(), q = new T.Quaternion(), q2 = new T.Quaternion(), e = new T.Euler();
const S = { n: new T.Vector3(0, 1, 0), y: 0 };
let clips = null;
export async function loadClips() { if (!clips) { const g = await load('anims'); clips = {}; g.animations.forEach(a => { clips[a.name] = a; }); } return clips; }

// ── Casting: which model plays this creature ─────────────────
const SKINS = [['#f9cfae', '#f0a47c'], ['#e8b58d', '#c98258'], ['#b67a50', '#8a5233'], ['#7d4d33', '#55301f'], ['#f5d9c4', '#d9a489']];
const CLOTH = [208, 352, 268, 158, 32, 188, 312, 48, 95, 10];
function weaponKind(c, d) {
  const w = String(c.weapon || '').toLowerCase();
  if (/bow|crossbow|sling/.test(w)) return 'bow';
  if (/great|maul|halberd|glaive|pike|two-hand/.test(w)) return 'great';
  if (/dagger|knife|dart/.test(w)) return 'knife';
  if (/staff/.test(w)) return 'staff';
  if (/wand|rod|orb/.test(w)) return 'wand';
  if (w) return 'one';
  return d;
}
export function cast(c) {
  const n = String(c.name || '').toLowerCase(), cls = String(c.cls || '').toLowerCase(), race = String(c.race || '').toLowerCase(), h = strHash(c.name);
  const o = { model: 'knight', weapon: 'one', scale: 1, skin: SKINS[h % SKINS.length], cloth: CLOTH[(h >> 3) % CLOTH.length], bones: {}, kind: 'person' };
  if (c.hero || cls) {
    if (/barb/.test(cls)) Object.assign(o, { model: 'barbarian', weapon: 'great' });
    else if (/wiz|sorc|warl|druid/.test(cls)) Object.assign(o, { model: 'mage', weapon: 'staff' });
    else if (/rogue|bard|monk/.test(cls)) Object.assign(o, { model: 'rogue', weapon: 'knife' });
    else if (/ranger/.test(cls)) Object.assign(o, { model: 'rogue_hooded', weapon: 'bow' });
    else if (/cleric|paladin/.test(cls)) Object.assign(o, { model: 'knight', shield: 'Round_Shield' });
    else Object.assign(o, { model: 'knight', shield: 'Rectangle_Shield' });
    o.weapon = weaponKind(c, o.weapon);
    if (/dwarf/.test(race)) { o.scale = 0.84; o.wide = 1.16; } else if (/halfling|gnome|goblin|kobold/.test(race)) o.scale = 0.74;
    else if (/goliath|orc|dragonborn|firbolg|bugbear/.test(race)) o.scale = 1.1; else if (/elf/.test(race)) { o.scale = 1.02; o.wide = 0.93; }
    if (/half-?orc|orc/.test(race)) o.skin = ['#9cb07c', '#6d8455']; else if (/tiefling/.test(race)) o.skin = ['#d9786a', '#9c3b3b']; else if (/dragonborn/.test(race)) o.skin = ['#c9a14f', '#8a5a26'];
    return o;
  }
  const t = String(c.creatureType || '').toLowerCase();
  if (/skeleton|zombie|ghoul|wight|lich|mummy|wraith|specter|ghost|undead/.test(n) || t === 'undead') {
    o.kind = 'undead'; o.model = /mage|lich|wraith|specter|ghost/.test(n) ? 'skeleton_mage' : /archer|rogue|ghoul/.test(n) ? 'skeleton_rogue' : /knight|warrior|wight|captain/.test(n) ? 'skeleton_warrior' : 'skeleton_minion'; o.weapon = 'none'; return o;
  }
  if (/ogre|troll|giant|ettin|hill |cyclops|oni/.test(n) || t === 'giant') return Object.assign(o, { kind: 'giant', model: 'barbarian', weapon: 'club', scale: /giant|ettin|cyclops/.test(n) ? 2.35 : 1.95, skin: /troll/.test(n) ? ['#7f9a6d', '#4b6547'] : ['#a9a58a', '#6d7052'], cloth: 28, drab: 0.45, wide: 1.12, bones: { head: 0.74, chest: 1.14, upperarml: 1.18, upperarmr: 1.18, handl: 1.25, handr: 1.25 }, stoop: 0.16 });
  if (/goblin|kobold|imp|gremlin/.test(n)) return Object.assign(o, { model: 'rogue_hooded', weapon: 'knife', scale: /hob/.test(n) ? 1 : 0.68, skin: ['#9db35a', '#5f7a34'], cloth: 24, drab: 0.5, bones: { head: 1.12 } });
  if (/orc|gnoll|bugbear/.test(n)) return Object.assign(o, { model: 'barbarian', weapon: 'great', scale: 1.14, skin: ['#8fa274', '#5c7349'], cloth: 14, drab: 0.4, bones: { head: 0.92 } });
  if (/wolf|bear|boar|lion|tiger|panther|hound|dog|rat|horse|hyena|warg|worg|beast|dire|fox|badger/.test(n) || t === 'beast') return Object.assign(o, { kind: 'beast', scale: /bear|dire|horse|lion|tiger/.test(n) ? 1.35 : /rat|fox|badger/.test(n) ? 0.55 : 1, fur: /bear|boar/.test(n) ? 0x4a3527 : /lion|tiger|fox/.test(n) ? 0xb47a3c : 0x5d5a5c });
  if (/mage|wizard|warlock|cult|priest|acolyte|shaman|witch|druid/.test(n)) return Object.assign(o, { model: 'mage', weapon: 'staff', cloth: 350, drab: 0.3 });
  if (/guard|knight|soldier|veteran|captain|paladin/.test(n)) return Object.assign(o, { model: 'knight', shield: 'Badge_Shield', cloth: c.type === 'ally' ? 210 : 5 });
  if (/bandit|thug|assassin|spy|scout|pirate|raider|archer/.test(n) || t === 'humanoid' || c.type !== 'enemy') return Object.assign(o, { model: 'rogue_hooded', weapon: /archer|scout/.test(n) ? 'bow' : 'knife', cloth: 18, drab: 0.45 });
  return Object.assign(o, { kind: 'shade', model: 'rogue_hooded', weapon: 'none', scale: 1.25 }); // anything we have no model for: a hooded shape with burning eyes
}

const texCache = new Map();
function repaint(tex, o) {
  const key = [o.model, o.skin, o.cloth, o.drab, o.kind].join('|');
  if (texCache.has(key)) return texCache.get(key);
  const img = tex.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const cw = cv.width / 8, ch = cv.height / 8 * 2, col = new T.Color(), hsl = {};
  const id = g.getImageData(0, 0, cv.width, cv.height), d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    col.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255); col.getHSL(hsl); const px = (i / 4) % cv.width, py = Math.floor(i / 4 / cv.width), hue = hsl.h * 360;
    const accent = (hue > 85 && hue < 345 && hsl.s > 0.16 && hsl.l > 0.07) || (o.model === 'knight' && (hue > 345 || hue < 8) && hsl.s > 0.5) || (o.model === 'mage' && hue > 300);
    if (o.cloth !== undefined && accent && !(px > cw * 6 && py > ch * 2)) hsl.h = o.cloth / 360, hsl.s = Math.min(0.62, hsl.s * 1.15);
    if (o.drab) { hsl.s *= 1 - o.drab * 0.6; hsl.l *= 1 - o.drab * 0.35; }
    if (o.kind === 'shade') { hsl.s = 0.25; hsl.h = 0.7; hsl.l *= 0.16; }
    col.setHSL(hsl.h, hsl.s, hsl.l); d[i] = col.r * 255; d[i + 1] = col.g * 255; d[i + 2] = col.b * 255;
  }
  g.putImageData(id, 0, 0);
  if (o.kind !== 'shade' && o.kind !== 'undead') { const gr = g.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, o.skin[0]); gr.addColorStop(1, o.skin[1]); g.fillStyle = gr; g.fillRect(0, 0, cw, ch); }
  const t = new T.CanvasTexture(cv); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; texCache.set(key, t); return t;
}

function makeClub() {
  const pts = [[0, -0.25], [0.055, -0.22], [0.06, 0.3], [0.1, 0.75], [0.17, 1.15], [0.19, 1.4], [0.12, 1.55], [0, 1.58]].map(p => new T.Vector2(...p));
  const g = new T.Group(), wood = colorMesh(new T.LatheGeometry(pts, 8), new T.MeshStandardMaterial({ color: 0x6a4a2e, flatShading: true, roughness: 1 })), iron = new T.MeshStandardMaterial({ color: 0x8b8d92, roughness: 0.5, metalness: 0.4, flatShading: true });
  g.add(wood); for (let i = 0; i < 9; i++) { const a = i * 2.4, s = colorMesh(new T.ConeGeometry(0.045, 0.14, 5), iron); s.position.set(Math.cos(a) * 0.19, 1.0 + (i % 3) * 0.18, Math.sin(a) * 0.19); s.quaternion.setFromUnitVectors(UP, v.set(Math.cos(a), 0.15, Math.sin(a)).normalize()); g.add(s); }
  return g;
}

// A low-poly four-legged animal, animated by hand
function makeBeast(o) {
  const m = new T.MeshStandardMaterial({ color: o.fur, flatShading: true, roughness: 1 }), dark = new T.MeshStandardMaterial({ color: 0x1c1a1c, roughness: 0.7 }), g = new T.Group(), P = {};
  const box = (w, h, d, x, y, z, p, mat = m) => { const b = colorMesh(new T.BoxGeometry(w, h, d, 2, 2, 2), mat); const a = b.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const k = 1 - 0.18 * (Math.abs(v.x) / w + Math.abs(v.y) / h > 0.9 ? 1 : 0); a.setXYZ(i, v.x * k, v.y * k, v.z); } b.geometry.computeVertexNormals(); b.position.set(x, y, z); (p || g).add(b); return b; };
  P.body = new T.Group(); P.body.position.y = 1.05; g.add(P.body); box(0.72, 0.72, 1.25, 0, 0, 0.05, P.body); box(0.84, 0.86, 0.75, 0, 0.08, 0.55, P.body);
  P.head = new T.Group(); P.head.position.set(0, 0.42, 1.0); P.body.add(P.head); box(0.5, 0.48, 0.5, 0, 0.1, 0.12, P.head); box(0.28, 0.24, 0.42, 0, 0, 0.5, P.head); box(0.14, 0.1, 0.08, 0, 0.08, 0.72, P.head, dark);
  for (const s of [-1, 1]) { const ear = colorMesh(new T.ConeGeometry(0.11, 0.28, 4), m); ear.position.set(s * 0.17, 0.44, 0.02); P.head.add(ear); const eye = new T.Mesh(new T.SphereGeometry(0.04, 6, 5), new T.MeshBasicMaterial({ color: 0xffc24a })); eye.position.set(s * 0.15, 0.17, 0.38); P.head.add(eye); }
  P.legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => { const l = new T.Group(); l.position.set(x * 0.27, 0.92, z * 0.5 + 0.08); box(0.2, 0.92, 0.24, 0, -0.45, 0, l); g.add(l); return l; });
  P.tail = new T.Group(); P.tail.position.set(0, 0.2, -0.58); P.body.add(P.tail); box(0.16, 0.16, 0.72, 0, -0.05, -0.32, P.tail); g.userData.parts = P; return g;
}

const RING = new T.RingGeometry(0.82, 1, 48); RING.rotateX(-Math.PI / 2); RING.userData.shared = true;
const ONE_SHOT = {
  great: ['2H_Melee_Attack_Chop'], club: ['2H_Melee_Attack_Chop'], one: ['1H_Melee_Attack_Slice_Diagonal'], knife: ['1H_Melee_Attack_Stab'], bow: ['2H_Ranged_Shoot', '1H_Ranged_Shoot'], staff: ['Spellcast_Shoot'], wand: ['Spellcast_Shoot'], none: ['Unarmed_Melee_Attack_Punch_A']
};
const IMPACT = { great: 0.62, club: 0.72, one: 0.42, knife: 0.4, bow: 0.42, staff: 0.5, wand: 0.5, none: 0.4 };

export class Figure {
  constructor(world, c) {
    this.world = world; this.id = c.id; this.c = c; this.look = cast(c);
    this.root = new T.Group(); this.lean = new T.Group(); this.root.add(this.lean);
    this.pos = new T.Vector3(); this.target = new T.Vector3(); this.route = []; this.yaw = 0; this.yawTo = 0; this.mode = 'stand'; this.moving = 0; this.t = hash(this.id % 997) * 10; this.phase = 0; this.flashT = 0; this.shiver = 0; this.brace = 0; this.fx = {}; this.kept = new Map();
    this.actions = {}; this.height = 2.2 * this.look.scale * (this.look.kind === 'giant' ? 0.84 : this.look.kind === 'beast' ? 0.86 : 1); this.mass = this.look.kind === 'giant' ? 15 : this.look.kind === 'beast' ? 5 : 4 * this.look.scale; this.radius = 0.55 * Math.sqrt(this.look.scale);
    const enemy = c.type === 'enemy', col = c.type === 'ally' ? 0x7fd8ff : enemy ? 0xff6a4d : 0xd8cfae;
    this.ring = new T.Mesh(RING, new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false })); this.ring.scale.setScalar(this.radius * 1.75); this.ring.renderOrder = 2; this.root.add(this.ring);
    this.ready = this.build();
  }
  async build() {
    const o = this.look;
    if (o.kind === 'beast') { this.model = makeBeast(o); this.model.scale.setScalar(o.scale); this.lean.add(this.model); this.parts = this.model.userData.parts; this.mats = []; this.model.traverse(m => { if (m.isMesh && m.material.emissive) this.mats.push(m.material); }); return; }
    const [g] = await Promise.all([load(o.model), loadClips()]);
    const m = this.model = T.cloneSkinned(g.scene); m.scale.set(o.scale * (o.wide || 1), o.scale, o.scale * (o.wide || 1)); this.lean.add(m);
    this.bones = {}; this.mats = [];
    const show = { great: ['2H_Axe', '2H_Sword'], one: ['1H_Sword', '1H_Axe', 'Knife'], knife: ['Knife', '1H_Sword'], bow: ['2H_Crossbow', '1H_Crossbow'], staff: ['2H_Staff'], wand: ['1H_Wand'] }[o.weapon] || [];
    let shown = null; const clean = n => n.replace(/\s/g, '_').replace(/[\[\].:\/]/g, '');
    m.traverse(b => { if (b.isBone || !b.isMesh) this.bones[b.name] = b; });
    const items = []; m.traverse(b => { if (b.parent && /handslot/.test(b.parent.name)) items.push(b); });
    for (const w of show) { const it = items.find(b => b.name === clean(w)); if (it) { shown = it; break; } }
    items.forEach(b => { b.visible = b === shown || (o.shield && b.name === o.shield) || (o.weapon === 'staff' && b.name === 'Spellbook_open' && false); });
    if (o.weapon === 'club' && this.bones.handslotr) { const club = makeClub(); club.scale.set(0.78, 0.66, 0.78); this.bones.handslotr.add(club); }
    if (o.kind === 'giant') ['Barbarian_Hat', 'Barbarian_Cape'].forEach(n => { const h = m.getObjectByName(n); if (h) h.visible = false; });
    for (const [n, k] of Object.entries(o.bones)) if (this.bones[n]) this.bones[n].scale.setScalar(k);
    m.traverse(b => { if (!b.isMesh || !b.material) return; b.castShadow = true; b.receiveShadow = true; b.frustumCulled = false;
      if (b.material.map) { const nm = b.material.clone(); if (o.kind !== 'undead') nm.map = repaint(b.material.map, o); b.material = nm; }
      else b.material = b.material.clone(); b.material.defines = Object.assign({}, b.material.defines, { FOG_K: '0.45' }); this.mats.push(b.material); });
    if (o.kind === 'shade') for (const s of [-1, 1]) { const eye = new T.Sprite(new T.SpriteMaterial({ map: softDot(), color: 0xff7a2a, blending: T.AdditiveBlending, depthWrite: false, fog: false })); eye.scale.setScalar(0.26); eye.position.set(s * 0.17, 0.42, 0.52); (this.bones.head || m).add(eye); }
    this.mixer = new T.AnimationMixer(m);
    this.base = null; this.setBase('Idle', 0);
    this.mixer.addEventListener('finished', ev => { if (ev.action === this.shot) { this.shot.fadeOut(0.22); this.shot = null; if (this.base) this.base.reset().fadeIn(0.22).play(); } });
    this.mixer.update(this.t);
  }
  act(name) { if (!this.actions[name] && clips[name]) this.actions[name] = this.mixer.clipAction(clips[name]); return this.actions[name]; }
  setBase(name, fade = 0.25, speed = 1) {
    if (!this.mixer) return; const a = this.act(name); if (!a) return; a.timeScale = speed;
    if (this.base === a) return; const old = this.base; this.base = a; this.baseName = name;
    a.reset(); a.setLoop(/Death|Lie_StandUp|Lie_Pose/.test(name) ? T.LoopOnce : T.LoopRepeat); a.clampWhenFinished = true;
    if (this.shot) return; a.play(); if (old) { a.crossFadeFrom(old, fade, false); } else a.setEffectiveWeight(1);
  }
  play(name, speed = 1) {
    if (!this.mixer) { this.beastShot = { t: 0, kind: /Hit|Block|Dodge/.test(name) ? 'hit' : 'bite' }; return; }
    const a = this.act(name); if (!a) return; if (this.shot && this.shot !== a) this.shot.fadeOut(0.1);
    a.reset(); a.setLoop(T.LoopOnce); a.clampWhenFinished = true; a.timeScale = speed; a.setEffectiveWeight(1); a.fadeIn(0.1).play(); if (this.base) this.base.fadeOut(0.1); this.shot = a;
  }
  attack(kind) { const list = ONE_SHOT[kind] || ONE_SHOT[this.look.weapon] || ONE_SHOT.none; this.play(list.find(n => clips && clips[n]) || list[0], this.look.kind === 'giant' ? 0.85 : 1.1); return (IMPACT[this.look.weapon] || 0.45) * (this.look.kind === 'giant' ? 1.2 : 0.95); }
  hurt(big) { if (this.isDown()) return; this.play(big ? 'Hit_B' : 'Hit_A', 1.1); this.flashT = 1; }
  dodge() { if (!this.isDown()) this.play(this.look.shield ? 'Block_Hit' : 'Dodge_Backward', 1.2); }
  has(n) { return (this.c.conditions || []).includes(n); }
  frac() { return this.c.maxHp ? clamp(this.c.hp / this.c.maxHp, 0, 1) : 1; }
  isDown() { return this.c.hp <= 0 || this.has('Unconscious'); }
  frozen() { return this.has('Petrified') || this.has('Paralyzed'); }
  hand(out) { const b = this.bones && this.bones.handslotr; if (b) return b.getWorldPosition(out); return out.copy(this.root.position).addScaledVector(UP, this.height * 0.6); }
  center(out) { return out.copy(this.root.position).addScaledVector(UP, this.isDown() ? 0.4 : this.height * 0.5); }

  goTo(p, instant) { this.route = instant ? [] : this.world.path(this.pos, p); this.target.copy(p); if (instant) { this.pos.set(p.x, 0, p.z); this.moving = 0; } }
  face(p) { this.yawTo = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); }

  update(dt, t) {
    if (!this.model) return;
    this.t += dt; const hp = this.frac(), limp = !this.isDown() && hp <= 0.35 ? smooth((0.4 - hp) / 0.25) * 0.6 + 0.4 : 0; this.limp = damp(this.limp || 0, limp, 4, dt);
    // ── Where am I?
    let speed = 0;
    if (this.mode === 'stand' || this.mode === 'floor') {
      const goal = this.route[0];
      if (goal && !this.frozen()) {
        v.subVectors(goal, this.pos).setY(0); const d = v.length(), far = this.route.reduce((n, p, i) => n + (i ? p.distanceTo(this.route[i - 1]) : d), 0);
        speed = (far > 9 ? 6.4 : 3.9) * lerp(1, 0.5, this.limp) * (this.look.kind === 'giant' ? 0.95 : 1); this.running = far > 9 && !this.limp;
        const step = Math.min(d, speed * dt); if (d > 1e-3) { this.pos.addScaledVector(v.divideScalar(d), step); this.yawTo = Math.atan2(v.x, v.z); }
        if (d - step < 0.04) this.route.shift();
      }
      const sf = this.world.surface(this.pos.x, this.pos.z, S, this.mode); this.pos.y = sf.y;
      this.root.position.copy(this.pos); v2.copy(sf.n).lerp(UP, 0.55).normalize(); q.setFromUnitVectors(UP, v2); this.root.quaternion.slerp(q, 1 - Math.exp(-dt * 14));
    } else if (this.mode === 'fall') {
      const b = this.body.translation(), r = this.body.rotation(); q.set(r.x, r.y, r.z, r.w); this.root.quaternion.copy(q); v.set(0, -this.height * 0.5, 0).applyQuaternion(q); this.root.position.set(b.x + v.x, b.y + v.y, b.z + v.z); this.pos.copy(this.root.position);
    } else if (this.mode === 'cling') {
      this.world.bridge.hangPoint(this.slot, v, q); this.hangT = Math.min(1, (this.hangT || 0) + dt * 1.6); v.y -= this.height * 0.92; v.x += (this.world.bridge.broken === 'w' ? -1 : 1) * 0.42; this.root.position.lerpVectors(this.hangFrom, v, smooth(this.hangT)); this.pos.copy(this.root.position); this.root.quaternion.slerp(q2.identity(), 0.1); this.yawTo = this.world.bridge.broken === 'w' ? Math.PI / 2 : -Math.PI / 2; e.set(0, 0, Math.sin(this.t * 1.4 + this.slot) * 0.09); this.root.quaternion.setFromEuler(e);
    }
    this.moving = damp(this.moving, speed > 0 ? 1 : 0, 12, dt);
    const dy = Math.atan2(Math.sin(this.yawTo - this.yaw), Math.cos(this.yawTo - this.yaw)); this.yaw += dy * (1 - Math.exp(-dt * 9)); if (this.mode !== 'fall') this.lean.rotation.y = this.yaw; else this.lean.rotation.y = this.yaw;
    // ── What am I doing?
    const gone = this.isDown(), prone = this.has('Prone') && this.mode !== 'cling';
    if (this.mixer) {
      const w = this.look.weapon;
      if (this.mode === 'fall') this.setBase('Jump_Idle', 0.12, 1.6);
      else if (gone) this.setBase(this.wasDown === undefined ? 'Death_A_Pose' : 'Death_A', 0.15);
      else if (prone) this.setBase('Lie_Idle', 0.35);
      else if (this.mode === 'cling') this.setBase('Jump_Idle', 0.2, 0.5);
      else if (speed > 0) this.setBase(this.running ? 'Running_A' : 'Walking_A', 0.18, (speed / (this.running ? 4.6 : 2.6)) / Math.sqrt(this.look.scale));
      else if (this.brace > 0.3) this.setBase('Blocking', 0.2);
      else if (this.c.concentrating && w === 'staff') this.setBase('Spellcasting', 0.4, 0.5);
      else this.setBase(w === 'great' || w === 'club' ? '2H_Melee_Idle' : 'Idle', 0.3, lerp(1, 0.75, this.limp));
      if (this.shot && gone) { this.shot.fadeOut(0.1); this.shot = null; this.base.reset().play(); }
      // A limp: quick off the bad leg, slow over the good one
      const wob = this.moving * this.limp; this.phase += dt * 5.2; let k = this.frozen() ? 0 : 1; if (wob > 0.1) k *= 0.72 + 0.62 * Math.abs(Math.sin(this.phase));
      this.kept.forEach((w0, b) => b.quaternion.copy(w0)); this.kept.clear(); this.mixer.update(dt * k);
      this.pose(dt, wob, gone, prone);
    } else this.poseBeast(dt, speed, gone, prone);
    this.wasDown = gone;
    this.brace = Math.max(0, this.brace - dt * 0.45); this.flashT = Math.max(0, this.flashT - dt * 3.5);
    this.paint(dt, t);
    if (gone && this.look.kind === 'beast') this.lean.rotation.z = damp(this.lean.rotation.z, 1.45, 6, dt);
  }
  // Leans are added on top of the animation, so they are taken off again before the next frame
  keep(n) { const b = this.bones[n]; if (b && !this.kept.has(b)) this.kept.set(b, b.quaternion.clone()); return b; }
  turnBone(n, x, y, z) { const b = this.keep(n); if (b) b.quaternion.multiply(q.setFromEuler(e.set(x, y, z))); }
  pose(dt, wob, gone, prone) {
    const L = this.limp, br = Math.sin(this.t * (1.7 + L * 2.2)); this.model.position.y = 0;
    if (!gone && !prone && this.mode !== 'cling' && this.mode !== 'fall') {
      const st = (this.look.stoop || 0);
      this.turnBone('spine', 0.24 * L + st + br * 0.03 * (1 + L), 0, wob * Math.sin(this.phase) * 0.16 + 0.1 * L); this.turnBone('head', 0.26 * L + st * 0.4 + br * 0.03 * L, Math.sin(this.t * 0.43 + this.id) * 0.18 * (1 - this.moving), 0);
      this.model.position.y = -0.05 * L * this.look.scale - wob * Math.max(0, Math.sin(this.phase)) * 0.11;
      if (this.has('Frightened')) { this.turnBone('spine', 0.18, 0, 0); this.shiver = 1; } else this.shiver = 0;
      if (this.has('Stunned')) { this.turnBone('head', 0.35, 0, Math.sin(this.t * 1.8) * 0.3); this.turnBone('spine', 0.12, 0, Math.cos(this.t * 1.8) * 0.12); }
      if (this.has('Blinded')) this.turnBone('head', -0.1, Math.sin(this.t * 0.9) * 0.6, 0);
      if (this.brace > 0) { const b = smooth(this.brace); this.turnBone('spine', 0.22 * b, 0, Math.sin(this.t * 9) * 0.05 * b); this.model.position.y -= 0.12 * b * this.look.scale; }
      this.lean.position.x = this.shiver ? Math.sin(this.t * 41) * 0.018 : 0;
    }
    if (this.mode === 'cling') { for (const s of ['l', 'r']) { const b = this.keep('upperarm' + s); if (b) { this.keep('lowerarm' + s); b.quaternion.setFromEuler(e.set(0, 0, 0)); this.reach(b, s); } } }
    if (this.mode === 'fall') { const f = this.t * 11; this.turnBone('upperarml', Math.sin(f) * 0.9, 0, Math.cos(f) * 0.5); this.turnBone('upperarmr', Math.cos(f) * 0.9, 0, Math.sin(f) * 0.5); this.turnBone('upperlegl', Math.sin(f * 0.8) * 0.7, 0, 0); this.turnBone('upperlegr', -Math.sin(f * 0.8) * 0.7, 0, 0); }
  }
  // Point an arm straight up at the plank, whatever the body is doing
  reach(b) { b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(q2).invert(); v.set(0, 1, 0).applyQuaternion(q2); b.quaternion.setFromUnitVectors(UP, v.normalize()); const f = b.children[0]; if (f) f.quaternion.identity(); }
  poseBeast(dt, speed, gone, prone) {
    const P = this.parts, a = this.t * (speed ? 11 : 0), L = this.limp; let shot = 0; if (this.beastShot) { this.beastShot.t += dt * 2.4; shot = Math.sin(clamp(this.beastShot.t, 0, 1) * Math.PI); if (this.beastShot.t >= 1) this.beastShot = null; }
    P.legs.forEach((l, i) => { const off = (i === 0 || i === 3) ? 0 : Math.PI; l.rotation.x = speed ? Math.sin(a + off) * 0.75 * (i === 1 ? 1 - L * 0.8 : 1) : 0; if (prone || gone) l.rotation.x = i < 2 ? -1.3 : 1.3; });
    P.body.position.y = (prone || gone ? 0.45 : 1.05) + Math.sin(this.t * 2) * 0.02 + Math.abs(Math.sin(a)) * 0.06 - L * 0.12; P.body.rotation.x = L * 0.12 - shot * 0.25; P.body.position.z = shot * 0.5; P.head.rotation.x = L * 0.4 - shot * 0.4 + Math.sin(this.t * 1.3) * 0.05; P.tail.rotation.y = Math.sin(this.t * 3) * 0.3; if (!gone) this.lean.rotation.z = 0;
  }
  paint(dt, t) {
    const hidden = this.has('Invisible') || this.has('Hidden') || this.c.hidden, op = hidden ? 0.32 : 1; let em = 0, r = 0, g = 0, b = 0;
    if (this.flashT > 0) { em = this.flashT * this.flashT * 0.36; r = 1; g = 0.25; b = 0.12; } else if (this.has('Raging')) { em = 0.1 + Math.sin(t * 7) * 0.05; r = 1; g = 0.12; } else if (this.has('Poisoned')) { em = 0.05 + Math.sin(t * 2.4) * 0.025; r = 0.25; g = 0.9; b = 0.1; } else if (this.has('Paralyzed')) { em = 0.3; r = 0.45; g = 0.5; b = 1; } else if (this.has('Blessed')) { em = 0.12; r = 1; g = 0.8; b = 0.3; } else if (this.limp > 0.1) { em = 0.07 * this.limp * (0.6 + 0.4 * Math.sin(t * 3)); r = 1; g = 0.05; b = 0.03; }
    const stone = this.has('Petrified');
    for (const m of this.mats) { if (m.emissive) { m.emissive.setRGB(r, g, b); m.emissiveIntensity = em; } if (m.transparent !== hidden) { m.transparent = hidden; m.needsUpdate = true; } m.opacity = op; if (stone !== !!m.userData.stone) { m.userData.stone = stone; if (stone) { m.userData.map = m.map; m.map = null; m.color.setHex(0x8d8a86); } else if (m.userData.map) { m.map = m.userData.map; m.color.setHex(0xffffff); } m.needsUpdate = true; } }
    const mine = this.active ? 1 : 0; this.ringO = damp(this.ringO || 0, mine, 5, dt); this.ring.visible = this.ringO > 0.01 && this.mode !== 'fall' && this.mode !== 'cling'; this.ring.material.opacity = this.ringO * (0.75 + Math.sin(t * 3) * 0.2); this.ring.position.y = 0.09; this.ring.scale.setScalar(this.radius * (1.75 + Math.sin(t * 3) * 0.05)); this.ring.rotation.y = t * 0.4;
  }
  dispose() { this.root.removeFromParent(); this.ring.material.dispose(); const seen = new Set(); this.root.traverse(o => { if (o.skeleton && !seen.has(o.skeleton)) { seen.add(o.skeleton); o.skeleton.dispose(); } if (this.look.kind === 'beast' && o.isMesh && o !== this.ring) o.geometry.dispose(); }); if (this.mixer) this.mixer.stopAllAction(); this.mats.forEach(m => m.dispose()); if (this.body) { this.world.phys.world.removeRigidBody(this.body); this.body = null; } }
}
