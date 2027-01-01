// Everyone on the table: who they look like, how they move, how badly hurt they are.
import { T, load, clamp, lerp, damp, smooth, strHash, hash, softDot, colorMesh } from './kit.js';
import { castMonster } from './bestiary.js';
import { makeRig } from './bodies.js';
import { Rig, addHead, addHorns, batWing, featherWing, poseWings, loft, cone, ball, chain } from './sculpt.js';

const UP = new T.Vector3(0, 1, 0), v = new T.Vector3(), v2 = new T.Vector3(), q = new T.Quaternion(), q2 = new T.Quaternion(), e = new T.Euler(), G4 = new T.Matrix4();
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
// A look the player designed. The lists of what is allowed live in js/avatar.js.
const A_SKIN = { s1: 0xffe0cc, s2: 0xf9cfae, s3: 0xe8b58d, s4: 0xc98f62, s5: 0xa86a43, s6: 0x7d4d33, s7: 0x533020, green: 0x8fb56c, teal: 0x5fa79c, blue: 0x7fa3d8, purple: 0xa184c4, red: 0xd0564a, grey: 0xa9a6ab, white: 0xece9e4, gold: 0xd6ab4e, copper: 0xb9683c, black: 0x3b3a44 };
const A_HAIR = { black: 0x221d22, brown: 0x5a3822, chestnut: 0x8a4a26, ginger: 0xc9602a, blonde: 0xe2bd6a, white: 0xece8e0, grey: 0x8d8b90, red: 0xa82a2a, blue: 0x3d6fc4, green: 0x3f8f56, pink: 0xdd77a8, purple: 0x7a4bb0 };
const A_EYES = { red: 0xff4a2a, gold: 0xffc44a, green: 0x6dff7a, blue: 0x5ac8ff, violet: 0xc07aff };
const A_CLOTH = { red: [2], orange: [24], gold: [46], green: [128], teal: [177], blue: [215], purple: [268], pink: [325], brown: [26, 0.5, 0.75], white: [40, 0.12, 1.7], grey: [240, 0.06, 1], black: [250, 0.1, 0.34] };
const A_BUILD = { normal: [1, 1], tall: [1.12, 0.98], slim: [1.02, 0.9], stout: [0.84, 1.18], small: [0.74, 1], big: [1.22, 1.12] };
const A_WEAPON = { sword: ['knight', '1H_Sword', 'one'], greatsword: ['knight', '2H_Sword', 'great'], axe: ['barbarian', '1H_Axe', 'one'], greataxe: ['barbarian', '2H_Axe', 'great'], dagger: ['rogue', 'Knife', 'knife'], crossbow: ['rogue', '2H_Crossbow', 'bow'], staff: ['mage', '2H_Staff', 'staff'], wand: ['mage', '1H_Wand', 'wand'], mug: ['barbarian', 'Mug', 'none'] };
const A_HOLD = { great: 'greatsword', one: 'sword', knife: 'dagger', bow: 'crossbow', staff: 'staff', wand: 'wand' }, A_SHIELD = { round: 'Round_Shield', tall: 'Rectangle_Shield', spiked: 'Spike_Shield', badge: 'Badge_Shield' };
const A_HAT = { helmet: ['knight', 'Knight_Helmet'], wizard: ['mage', 'Mage_Hat'], bear: ['barbarian', 'Barbarian_Hat'] };
const hex = n => '#' + new T.Color(n).getHexString(), darker = (n, k) => new T.Color(n).multiplyScalar(k).getHex();
function fromAvatar(c) {
  const a = c.avatar, skin = A_SKIN[a.skin] || A_SKIN.s2, [scale, wide] = A_BUILD[a.build] || A_BUILD.normal, cl = A_CLOTH[a.outfit] || A_CLOTH.blue, hairC = A_HAIR[a.hairColor] || A_HAIR.brown, person = !a.head || a.head === 'person';
  const o = { kind: 'person', custom: true, model: a.body === 'hooded' ? 'rogue_hooded' : ['knight', 'barbarian', 'mage', 'rogue'].includes(a.body) ? a.body : 'knight', scale, wide, bones: {}, skin: [hex(skin), hex(darker(skin, 0.62))], cloth: cl[0], clothS: cl[1], clothL: cl[2], cape: a.cape !== 'no', parts: [] };
  let w = a.weapon; if (!w || w === 'auto') { const k = String(c.weapon || '').toLowerCase(); w = /axe/.test(k) ? (/great|two/.test(k) ? 'greataxe' : 'axe') : A_HOLD[weaponKind(c, { barbarian: 'great', mage: 'staff', rogue: 'knife', rogue_hooded: 'bow' }[o.model] || 'one')] || 'sword'; }
  const W = A_WEAPON[w]; o.weapon = W ? W[2] : 'none'; if (W) o.parts.push([W[0], W[1], 'handslotr']);
  if (A_SHIELD[a.shield] && !/great|crossbow/.test(w)) o.parts.push(['knight', A_SHIELD[a.shield], 'handslotl']);
  if (person) { if (A_HAT[a.hat] && o.model !== 'rogue_hooded') o.parts.push([...A_HAT[a.hat], 'head']); if (a.hair === 'long' && o.model !== 'rogue_hooded') o.hair = hairC; o.hairPaint = a.hair === 'shaved' ? darker(skin, 0.86) : hairC; if (a.beard === 'short' || a.beard === 'long') o.beard = [a.beard, hairC]; if (a.ears === 'pointed') o.ears = skin; if (A_EYES[a.eyes]) o.burnEyes = A_EYES[a.eyes]; }
  else o.head = { kind: a.head, top: skin, low: new T.Color(skin).lerp(new T.Color(0xfff0d8), 0.35).getHex(), eye: A_EYES[a.eyes] };
  if (a.hat === 'crown') o.crown = 0xf0c040; if (a.hat === 'halo') o.halo = 0xffe28a;
  if (a.horns && a.horns !== 'none') o.horns = { kind: a.horns, color: a.horns === 'antler' ? 0x9a7a52 : 0x3a2c28, s: 0.9 };
  if (a.wings && a.wings !== 'none') o.wings = { feather: { kind: 'feather', top: 0xf4f0e6, skin: 0xe6dcc6, span: 1.9 }, dark: { kind: 'feather', top: 0x2a2830, skin: 0x3a3844, span: 1.9 }, bat: { kind: 'bat', top: 0x3a2430, skin: 0x6a2f3a, span: 1.8 }, dragon: { kind: 'bat', top: skin, skin: darker(skin, 0.6), span: 2 } }[a.wings];
  if (a.tail === 'yes') o.tail = person ? darker(skin, 0.85) : skin;
  return o;
}
export function cast(c) {
  if (c.hero && c.look) { const m = castMonster('', '', c.look); if (m) return Object.assign({ model: 'knight', weapon: 'none', scale: 1, skin: SKINS[0], cloth: CLOTH[0], bones: {}, kind: 'person' }, Object.fromEntries(Object.entries(m).filter(e => e[1] !== null))); } // a druid as a bear
  if (c.avatar && !(c.look && !c.hero)) return fromAvatar(c);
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
  if (c.type === 'enemy' || c.creatureType || c.look) { const m = castMonster(n, c.creatureType, c.look); if (m) { for (const k in m) if (m[k] !== null) o[k] = m[k]; if (c.type !== 'enemy' && o.kind === 'person' && o.cloth === 5) o.cloth = 210; return o; } }
  if (c.type !== 'enemy') { const m = castMonster(n); if (m) { for (const k in m) if (m[k] !== null) o[k] = m[k]; return o; } return Object.assign(o, { model: h % 2 ? 'rogue' : 'mage', weapon: 'none', drab: 0.2, hatless: true }, /\b(old|elderly|grand\w+|crone|elder)\b/.test(n) ? { hairPaint: 0xc4c0b8, scale: 0.94, bones: {}, stoop: 0.14, drab: 0.5 } : {}); }
  return Object.assign(o, { model: 'rogue_hooded', weapon: 'knife', cloth: 18, drab: 0.45, burnEyes: 0xff7a2a });
}

const texCache = new Map();
function repaint(tex, o) {
  const key = [o.model, o.skin, o.cloth, o.drab, o.kind, o.clothS, o.clothL, o.hairPaint].join('|');
  if (texCache.has(key)) return texCache.get(key);
  const img = tex.image, cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const cw = cv.width / 8, ch = cv.height / 8 * 2, col = new T.Color(), hsl = {};
  const id = g.getImageData(0, 0, cv.width, cv.height), d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    col.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255); col.getHSL(hsl); const px = (i / 4) % cv.width, py = Math.floor(i / 4 / cv.width), hue = hsl.h * 360;
    const accent = (hue > 85 && hue < 345 && hsl.s > 0.16 && hsl.l > 0.07) || (o.model === 'knight' && (hue > 345 || hue < 8) && hsl.s > 0.5) || (o.model === 'mage' && hue > 300);
    if (o.cloth !== undefined && accent && !(px > cw * 6 && py > ch * 2)) { hsl.h = o.cloth / 360; hsl.s = o.clothS !== undefined ? o.clothS : Math.min(0.62, hsl.s * 1.15); if (o.clothL) hsl.l = Math.min(0.86, hsl.l * o.clothL); }
    if (o.drab) { hsl.s *= 1 - o.drab * 0.6; hsl.l *= 1 - o.drab * 0.35; }
        col.setHSL(hsl.h, hsl.s, hsl.l); d[i] = col.r * 255; d[i + 1] = col.g * 255; d[i + 2] = col.b * 255;
  }
  g.putImageData(id, 0, 0);
  if (o.kind !== 'undead') { const gr = g.createLinearGradient(0, 0, 0, ch); gr.addColorStop(0, o.skin[0]); gr.addColorStop(1, o.skin[1]); g.fillStyle = gr; g.fillRect(0, 0, cw, ch); if (o.hairPaint !== undefined) { const hg = g.createLinearGradient(0, 0, 0, ch); hg.addColorStop(0, hex(o.hairPaint)); hg.addColorStop(1, hex(darker(o.hairPaint, 0.55))); g.fillStyle = hg; g.fillRect(cw, 0, cw, ch); } }
  const t = new T.CanvasTexture(cv); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; texCache.set(key, t); return t;
}

function makeClub() {
  const pts = [[0, -0.25], [0.055, -0.22], [0.06, 0.3], [0.1, 0.75], [0.17, 1.15], [0.19, 1.4], [0.12, 1.55], [0, 1.58]].map(p => new T.Vector2(...p));
  const g = new T.Group(), wood = colorMesh(new T.LatheGeometry(pts, 8), new T.MeshStandardMaterial({ color: 0x6a4a2e, flatShading: true, roughness: 1 })), iron = new T.MeshStandardMaterial({ color: 0x8b8d92, roughness: 0.5, metalness: 0.4, flatShading: true });
  g.add(wood); for (let i = 0; i < 9; i++) { const a = i * 2.4, s = colorMesh(new T.ConeGeometry(0.045, 0.14, 5), iron); s.position.set(Math.cos(a) * 0.19, 1.0 + (i % 3) * 0.18, Math.sin(a) * 0.19); s.quaternion.setFromUnitVectors(UP, v.set(Math.cos(a), 0.15, Math.sin(a)).normalize()); g.add(s); }
  return g;
}

// ── Costume: heads, horns, wings, tails and the rest, hung on the skeleton ──
function dress(f, m) {
  const o = f.look, B = f.bones, R = f.kit = new Rig(), H = R.joint(null, 0, 0.36, 0), C = R.joint(null), T0 = R.joint(null), hang = [[H, 'head'], [C, 'chest'], [T0, 'hips']]; f.wings = []; f.tent = []; f.tail = [];
  const hide = re => m.traverse(b => { if (re.test(b.name) && b.isMesh) b.visible = false; if (re.test(b.name) && !b.isMesh && !b.isBone && b.children.some(x => x.isMesh)) b.visible = false; });
  if (o.head) { hide(/_Head|_Hat|_Helmet|_Skull|_Jaw|_Eyes/); const hs = R.joint(H, 0, 0, 0); hs.scale.setScalar(1.04); const p = addHead(R, hs, o.head.kind, o.head, o.head); f.jaw = p.jaw; f.tent = p.tent; }
  if (o.twoHeads) for (const k of [-1]) { const h2 = R.joint(H, k * 0.95, -0.05, 0); h2.rotation.z = -k * 0.25; addHead(R, h2, 'ape', { top: 0xb09a7a, low: 0xc8b090 }); }
  if (o.custom) { m.traverse(b => { if (b.isMesh && /_Hat|_Helmet/.test(b.name) && !b.userData.worn) b.visible = false; }); if (!o.cape) hide(/_Cape|_Cloak/); }
  if (o.beard) { // along the jaw from ear to ear, full at the chin, and a moustache under the nose
    const long = o.beard[0] === 'long', c = o.beard[1], low = darker(c, 0.82); for (const k of [-1, 1]) { R.put(H, loft([[k * 0.5, 0.0, 0.1], [k * 0.45, -0.2, 0.26], [k * 0.27, -0.33, 0.4], [0, -0.38, 0.45]], [0.05, 0.1, 0.13, 0.14], 6), c); R.put(H, loft([[0, -0.1, 0.52], [k * 0.13, -0.13, 0.52], [k * 0.27, -0.24, 0.44]], [0.05, 0.055, 0.02], 5), c); }
    if (long) { R.put(H, loft([[0, -0.3, 0.36], [0, -0.52, 0.4], [0, -0.78, 0.38], [0, -1.02, 0.33]], [[0.34, 0.14], [0.3, 0.15], [0.19, 0.12], [0.03, 0.03]], 8), [c, low]); for (const k of [-1, 1]) R.put(H, loft([[k * 0.2, -0.36, 0.46], [k * 0.19, -0.6, 0.5], [k * 0.1, -0.86, 0.42]], [0.08, 0.075, 0.015], 5), c); }
    else R.put(H, loft([[0, -0.3, 0.42], [0, -0.45, 0.44], [0, -0.56, 0.41]], [[0.24, 0.12], [0.18, 0.11], [0.05, 0.04]], 7), [c, low]);
  }
  if (o.ears) for (const k of [-1, 1]) R.put(H, cone(0.12, 0.46, 4), o.ears, { p: [k * 0.6, 0.22, -0.04], r: [-0.25, 0, -k * 1.05], s: [1, 1, 0.45] });
  if (o.bald || o.hatless || o.bareHead) hide(/_Hat|_Helmet/); if (o.bald || (o.wings && !o.custom) || o.spines || o.zombie || o.wrap || o.genie || (o.head && !o.cape)) hide(/_Cape|_Cloak/);
  if (o.horns) addHorns(R, H, o.horns.kind, o.horns.color || 0x3a2c28, o.horns.s || 1);
  if (o.wings) f.wings = [-1, 1].map(k => (o.wings.kind === 'bat' ? batWing : featherWing)(R, C, [0.2, 0.42, -0.32], k, o.wings.span * 0.72, o.wings.top, o.wings.skin));
  if (o.tail) { const c = o.tail === true ? 0x7a3a2a : o.tail; const b = R.joint(T0, 0, 0.05, -0.25); f.tail = chain(R, b, [0, 0, 0], 6, 0.26, (j, i, L) => { R.put(j, loft([[0, 0, 0.04], [0, 0, -L - 0.03]], [0.13 * (1 - i / 7), 0.13 * (1 - (i + 1) / 7)], 6), c); j.userData.len = -L; if (i === 5 && o.horns) R.put(j, cone(0.09, 0.26, 4), c, { p: [0, 0, -0.2], r: [-Math.PI / 2, 0, 0], s: [1.3, 1, 0.5] }); }); }
  if (o.hair) { for (let i = 0; i < 13; i++) { const a = Math.PI * (i / 12) + Math.PI, x = Math.cos(a), z = Math.sin(a); R.put(H, loft([[x * 0.3, 0.62, z * 0.25], [x * 0.56, 0.3, z * 0.52], [x * 0.58, -0.35, z * 0.6 - 0.06]], [0.17, 0.14, 0.03], 5), o.hair); } if (o.kind === 'giant') for (let i = 0; i < 5; i++) R.put(H, cone(0.13, 0.5, 5), o.hair, { p: [(i - 2) * 0.13, -0.16 - (i % 2) * 0.05, 0.42 - Math.abs(i - 2) * 0.05], r: [Math.PI - 0.15, 0, 0] }); else R.put(H, ball(0.5, 1), o.hair, { p: [0, 0.34, -0.12], s: [1.06, 0.72, 0.95] }); }
  if (o.snakes) for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.12 + (i / 11) * 0.32, b = R.joint(H, Math.cos(a) * r, 0.55 - r * 0.5, Math.sin(a) * r - 0.05); b.rotation.set(-1.1 + Math.sin(a) * 0.7, Math.cos(a) * 1.1, 0); f.tent.push(chain(R, b, [0, 0, 0], 4, 0.17, (j, q) => { R.put(j, loft([[0, 0, 0], [0, 0, 0.19]], [0.062 - q * 0.004, 0.058 - q * 0.004], 5), [o.snakes, 0xc8c070]); if (q === 3) { R.put(j, ball(0.09, 0), o.snakes, { p: [0, 0, 0.2], s: [1, 0.7, 1.4] }); for (const k of [-1, 1]) R.put(j, ball(0.022, 0), 0xffe04a, { p: [k * 0.05, 0.04, 0.27], glow: 1 }); } })); }
  if (o.spines) for (let i = 0; i < 6; i++) R.put(C, cone(0.08, 0.42, 5), o.spines, { p: [0, 0.5 - i * 0.15, -0.36], r: [-1.1, 0, 0] }).put(C, cone(0.06, 0.34, 5), o.spines, { p: [(i % 2 ? 1 : -1) * 0.34, 0.5 - i * 0.1, -0.22], r: [-0.9, 0, (i % 2 ? -1 : 1) * 0.6] });
  if (o.crown) for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; R.put(H, cone(0.09, 0.3, 4), o.crown, { p: [Math.cos(a) * 0.42, 0.5, Math.sin(a) * 0.42] }); }
  if (o.halo) R.put(H, new T.TorusGeometry(0.52, 0.04, 6, 26), o.halo, { p: [0, 1.0, -0.12], r: [Math.PI / 2 - 0.2, 0, 0], glow: 1 });
  if (o.bigEye) { R.put(H, ball(0.23, 1), 0xf3ead6, { p: [0, 0.16, 0.42] }); R.put(H, ball(0.12, 1), 0xd87a2a, { p: [0, 0.16, 0.57], glow: 1 }); R.put(H, ball(0.06, 0), 0x140d12, { p: [0, 0.16, 0.67] }); }
  if (o.wrap) { for (let i = 0; i < 6; i++) R.put(C, new T.TorusGeometry(0.4 + i * 0.012, 0.065, 4, 14), i % 2 ? 0xe4d8b4 : 0xcdbd92, { p: [0, 0.36 - i * 0.115, 0.02], r: [Math.PI / 2 + (i % 2 ? 0.12 : -0.1), 0, 0], s: [1, 0.85, 1] }); [[0.6, 0.36], [0.5, 0.44], [0.4, 0.48], [0.3, 0.5], [0.0, 0.5], [-0.1, 0.48], [-0.2, 0.43]].forEach(([y, k], i) => R.put(H, new T.TorusGeometry(k, 0.075, 4, 14), i % 2 ? 0xe4d8b4 : 0xcdbd92, { p: [0, y, 0], r: [Math.PI / 2 + (i % 2 ? 0.1 : -0.09), 0, i], s: [1, 1, 1] })); }
  if (o.chains) for (let i = 0; i < 3; i++) R.put(C, new T.TorusGeometry(0.5, 0.045, 4, 12), 0x8c8f96, { p: [0, 0.2, 0.02], r: [Math.PI / 2 + (i - 1) * 0.7, 0, (i - 1) * 0.5], s: [1, 0.85, 1] });
  if (o.genie) { hide(/_Leg/); R.put(T0, loft([[0, 0.15, 0], [0.08, -0.2, 0.05], [-0.08, -0.5, -0.03], [0.03, -0.78, 0]], [0.36, 0.3, 0.17, 0.02], 10), [o.genie, o.genie]); }
  f.hung = hang.map(h => h[0]); R.done(0.82); hang.forEach(([j, n]) => { if (B[n] && j.children.length) B[n].add(j); }); f.mats.push(...R.mats);
  if (o.burnEyes) for (const s of [-1, 1]) { const e2 = new T.Sprite(new T.SpriteMaterial({ map: softDot(), color: o.burnEyes, blending: T.AdditiveBlending, depthWrite: false, fog: false })); e2.scale.setScalar(0.27); e2.position.set(s * 0.18, 0.44, 0.52); (B.head || m).add(e2); }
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
    this.actions = {}; this.height = 2.2 * this.look.scale * (this.look.kind === 'giant' ? 0.84 : 1); this.mass = this.look.kind === 'giant' ? 15 : 4 * this.look.scale; this.radius = 0.55 * Math.sqrt(this.look.scale);
    const enemy = c.type === 'enemy', col = c.type === 'ally' ? 0x7fd8ff : enemy ? 0xff6a4d : 0xd8cfae;
    this.ring = new T.Mesh(RING, new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false })); this.ring.scale.setScalar(this.radius * 1.75); this.ring.renderOrder = 2; this.root.add(this.ring);
    // If a model ever fails, stand a plain hooded figure there instead of an empty square
    this.ready = this.build().catch(e => { console.warn('Figure', c.name, e); if (this.model) this.lean.remove(this.model); this.model = null; this.rig = null; this.mixer = null; this.look = Object.assign(cast({ id: this.id, name: '', type: 'ally' }), { model: 'rogue_hooded', kind: 'person' }); return this.build(); });
  }
  async build() {
    const o = this.look;
    if (o.kind === 'rig') { const r = this.rig = makeRig(o.plan, o.opts), k = o.scale; this.model = r.g; r.g.scale.setScalar(k); this.lean.add(r.g); this.mats = r.mats; this.height = r.height * k; this.radius = r.radius * k; this.mass = Math.min(20, r.mass * k * k); this.big = this.height > 3.2 || r.heavy; this.st = { t: this.t, dt: 0, move: 0, run: 0, phase: 0, limp: 0, down: this.isDown() ? 1 : 0, dead: this.isDown() ? 1 : 0, shot: 0, kind: '', air: 0, fall: 0, look: 0 }; r.pose(this.st); return; }
    const [g, , ...from] = await Promise.all([load(o.model), loadClips(), ...(o.parts || []).map(p => load(p[0]))]); if (this.gone) return;
    const m = this.model = T.cloneSkinned(g.scene); m.scale.set(o.scale * (o.wide || 1), o.scale, o.scale * (o.wide || 1)); this.lean.add(m);
    this.bones = {}; this.mats = [];
    const show = { great: ['2H_Axe', '2H_Sword'], one: ['1H_Sword', '1H_Axe', 'Knife'], knife: ['Knife', '1H_Sword'], bow: ['2H_Crossbow', '1H_Crossbow'], staff: ['2H_Staff'], wand: ['1H_Wand'] }[o.weapon] || [];
    let shown = null; const clean = n => n.replace(/\s/g, '_').replace(/[\[\].:\/]/g, '');
    m.traverse(b => { if (b.isBone || !b.isMesh) this.bones[b.name] = b; });
    const items = []; m.traverse(b => { if (b.parent && /handslot/.test(b.parent.name)) items.push(b); });
    for (const w of show) { const it = items.find(b => b.name === clean(w)); if (it) { shown = it; break; } }
    items.forEach(b => { b.visible = b === shown || (o.shield && b.name === o.shield) || (o.weapon === 'staff' && b.name === 'Spellbook_open' && false); });
    // Hats, weapons and shields borrowed from the other bodies: same skeleton, so they simply fit
    if (o.parts) { items.forEach(b => { b.visible = false; }); o.parts.forEach(([, name, bone], n) => { let it = null; from[n].scene.traverse(b => { if (b.isMesh && clean(b.name) === clean(name)) it = b; }); const at = this.bones[bone]; if (it && at) { const p = it.clone(); p.visible = true; p.userData.worn = true; p.material = it.material.clone(); at.add(p); } }); }
    if (o.weapon === 'club' && this.bones.handslotr) { const club = this.club = makeClub(); club.scale.set(0.78, 0.66, 0.78); this.bones.handslotr.add(club); }
    for (const [n, k] of Object.entries(o.bones)) if (this.bones[n]) this.bones[n].scale.setScalar(k);
    m.traverse(b => { if (!b.isMesh || !b.material) return; b.castShadow = true; b.receiveShadow = true; b.frustumCulled = false;
      if (b.material.map) { const nm = b.material.clone(); if (o.kind !== 'undead') nm.map = repaint(b.material.map, o); b.material = nm; }
      else b.material = b.material.clone(); b.material.defines = Object.assign({}, b.material.defines, { FOG_K: '0.45' }); this.mats.push(b.material); });
    dress(this, m); this.big = o.kind === 'giant' || o.scale > 1.4; if (o.kind !== 'giant' && o.scale > 1.4) this.mass = 14;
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
    if (!this.mixer) { this.shotS = { t: 0, dur: 0.55, kind: /Hit|Block|Dodge/.test(name) ? 'hit' : 'bite' }; return; }
    const a = this.act(name); if (!a) return; if (this.shot && this.shot !== a) this.shot.fadeOut(0.1);
    a.reset(); a.setLoop(T.LoopOnce); a.clampWhenFinished = true; a.timeScale = speed; a.setEffectiveWeight(1); a.fadeIn(0.1).play(); if (this.base) this.base.fadeOut(0.1); this.shot = a;
  }
  attack(kind) {
    if (this.rig) { const b = kind === 'breath', slow = this.rig.heavy || this.height > 3.4; this.shotS = { t: 0, dur: b ? 1.7 : slow ? 0.95 : 0.7, kind: b ? 'breath' : 'bite' }; return b ? 0.62 : slow ? 0.48 : 0.32; }
    const list = ONE_SHOT[kind] || ONE_SHOT[this.look.weapon] || ONE_SHOT.none; this.play(list.find(n => clips && clips[n]) || list[0], this.look.kind === 'giant' ? 0.85 : 1.1); return (IMPACT[this.look.weapon] || 0.45) * (this.look.kind === 'giant' ? 1.2 : 0.95); }
  hurt(big) { if (this.isDown()) return; this.play(big ? 'Hit_B' : 'Hit_A', 1.1); this.flashT = 1; }
  dodge() { if (!this.isDown()) this.play(this.look.shield ? 'Block_Hit' : 'Dodge_Backward', 1.2); }
  has(n) { return (this.c.conditions || []).includes(n); }
  seen(k) { return (this.c.seen || {})[k]; }
  // Enlarged, shrunk: the whole body, and everything that measures by it
  grow(dt) {
    const g = this.seen('grown'), to = g > 0 ? 1.5 : g < 0 ? 0.6 : 1, now = this.grown || 1; if (this.tall === undefined) { this.tall = [this.height, this.radius]; if (to !== 1) this.grown = to; }
    if (now === to && this.grownSet === to) return; const k = this.grown = Math.abs(now - to) < 0.004 ? to : damp(now, to, 3.2, dt); this.grownSet = k; this.lean.scale.setScalar(k); this.height = this.tall[0] * k; this.radius = this.tall[1] * k;
  }
  // Mirror Image and Blur: the same body drawn again beside itself, moving exactly as it does
  ghosts(dt, t) {
    const n = this.isDown() || this.mode === 'fall' ? 0 : this.seen('copies') || 0, want = n || (this.has('Blurred') && !this.isDown() ? 2 : 0), near = !n; let G = this.twins;
    if (!want && !G) return; if (G && (G.near !== near && want || G.look !== this.look)) { this.dropGhosts(); G = null; }
    if (!G) { G = this.twins = { near, look: this.look, sets: [], spread: 0, group: new T.Group() }; this.world.scene.add(G.group); }
    G.spread = damp(G.spread, want ? 1 : 0, 3, dt); if (!want && G.spread < 0.03) { this.dropGhosts(); return; }
    while (G.sets.length > want && want) { const s = G.sets.pop(); s.forEach(m => { G.group.remove(m); m.material.dispose(); }); }
    while (G.sets.length < want) G.sets.push(this.ghostSet(G.group, near ? 0.3 : 0.46));
    this.lean.updateWorldMatrix(true, true);
    G.sets.forEach((s, i) => { this.ghostOff(i, t, v); s.forEach(m => { const o = m.userData.of; G4.makeTranslation(v.x, v.y, v.z); m.matrix.copy(G4).multiply(o.isSkinnedMesh ? o.bindMatrix : o.matrixWorld); m.matrixWorldNeedsUpdate = true; m.visible = o.visible && this.root.visible && this.lean.visible; }); });
  }
  ghostSet(group, op) {
    const out = []; this.lean.traverseVisible(o => {
      if (!o.isMesh || !o.material || Array.isArray(o.material)) return; const mat = o.material.clone(); mat.transparent = true; mat.opacity = op; mat.depthWrite = !this.look.ghostly; if (mat.emissive) { mat.emissive.setHex(0x5a78c8); mat.emissiveIntensity = 0.3; }
      let m; if (o.isSkinnedMesh) { m = new T.SkinnedMesh(o.geometry, mat); m.bindMode = 'detached'; m.bind(o.skeleton, o.bindMatrix); } else m = new T.Mesh(o.geometry, mat);
      m.matrixAutoUpdate = false; m.frustumCulled = false; m.userData.of = o; m.renderOrder = 1; group.add(m); out.push(m);
    }); return out;
  }
  ghostOff(i, t, out) { const G = this.twins; if (G.near) return out.set(Math.sin(t * 2.3 + i * 3.14) * 0.22 * this.radius * 2, 0, Math.cos(t * 1.9 + i * 3.14) * 0.14 * this.radius * 2).multiplyScalar(G.spread); const a = i * 2.094 + 0.5 + t * 0.35, R = Math.min(1.15, this.radius * 1.9) * G.spread; return out.set(Math.cos(a) * R, 0, Math.sin(a) * R); }
  ghostAt(i, out) { if (!this.twins) return false; this.ghostOff(i, this.world.time || 0, out); out.add(this.root.position); out.y += this.height * 0.5; return true; }
  dropGhosts() { if (!this.twins) return; this.world.scene.remove(this.twins.group); this.twins.sets.forEach(s => s.forEach(m => m.material.dispose())); this.twins = null; }
  frac() { return this.c.maxHp ? clamp(this.c.hp / this.c.maxHp, 0, 1) : 1; }
  isDown() { return this.c.hp <= 0 || this.has('Unconscious') || this.has('Asleep'); }
  frozen() { return this.has('Petrified') || this.has('Paralyzed'); }
  hand(out) { if (this.rig && this.rig.mouth) return this.rig.mouth.getWorldPosition(out); const b = this.bones && this.bones.handslotr; if (b) return b.getWorldPosition(out); return out.copy(this.root.position).addScaledVector(UP, this.height * 0.6); }
  center(out) { return out.copy(this.root.position).addScaledVector(UP, this.isDown() ? 0.4 : this.height * 0.5); }

  goTo(p, instant) { this.fly = null; this.route = instant ? [] : this.world.path(this.pos, p); this.target.copy(p); if (instant) { this.pos.set(p.x, 0, p.z); this.moving = 0; } }
  // Thrown there: off their feet, backwards, and down in the dust
  fling(p) { this.route = []; this.target.copy(p); this.fly = { from: this.pos.clone(), to: p.clone(), t: 0, s: clamp(this.pos.distanceTo(p) / 11, 0.25, 0.6) }; this.play('Block_Hit', 0.8); this.yawTo = Math.atan2(this.pos.x - p.x, this.pos.z - p.z); }
  face(p) { this.yawTo = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); }

  update(dt, t) {
    if (!this.model) return;
    this.grow(dt); this.lift = damp(this.lift || 0, this.seen('aloft') && !this.isDown() && this.mode === 'stand' ? 1.25 : 0, 2.4, dt); if (this.lift < 0.01) this.lift = 0;
    this.t += dt; const hp = this.frac(), limp = !this.isDown() && hp <= 0.35 ? smooth((0.4 - hp) / 0.25) * 0.6 + 0.4 : 0; this.limp = damp(this.limp || 0, limp, 4, dt);
    // ── Where am I?
    let speed = 0;
    if (this.mode === 'stand' || this.mode === 'floor') {
      if (this.fly) {
        const F = this.fly, k = Math.min(1, (F.t += dt) / F.s); this.pos.lerpVectors(F.from, F.to, 1 - (1 - k) * (1 - k));
        if (k === 1) { this.fly = null; this.world.fx.puff(this.pos, 14, 1.8, 0.9); this.world.dir.bump(0.3); }
      }
      const goal = this.fly ? null : this.route[0];
      if (goal && !this.frozen()) {
        v.subVectors(goal, this.pos).setY(0); const d = v.length(), far = this.route.reduce((n, p, i) => n + (i ? p.distanceTo(this.route[i - 1]) : d), 0);
        speed = (far > 9 ? 6.4 : 3.9) * lerp(1, 0.5, this.limp) * (this.look.kind === 'giant' ? 0.95 : 1); this.running = far > 9 && !this.limp;
        const step = Math.min(d, speed * dt); if (d > 1e-3) { this.pos.addScaledVector(v.divideScalar(d), step); this.yawTo = Math.atan2(v.x, v.z); }
        if (d - step < 0.04) this.route.shift();
      }
      const sf = this.world.surface(this.pos.x, this.pos.z, S, this.mode); this.pos.y = sf.y;
      this.root.position.copy(this.pos); if (this.lift) this.root.position.y += this.lift + Math.sin(this.t * 1.7) * 0.09 * this.lift; if (this.fly) this.root.position.y += Math.sin(Math.PI * this.fly.t / this.fly.s) * this.fly.s * 2.4; v2.copy(sf.n).lerp(UP, 0.55).normalize(); q.setFromUnitVectors(UP, v2); this.root.quaternion.slerp(q, 1 - Math.exp(-dt * 14));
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
      else if (this.lift > 0.4) this.setBase('Idle', 0.3, 0.6);
      else if (speed > 0) this.setBase(this.running ? 'Running_A' : 'Walking_A', 0.18, (speed / (this.running ? 4.6 : 2.6)) / Math.sqrt(this.look.scale));
      else if (this.brace > 0.3) this.setBase('Blocking', 0.2);
      else if (this.c.concentrating && w === 'staff') this.setBase('Spellcasting', 0.4, 0.5);
      else this.setBase(w === 'great' || w === 'club' ? '2H_Melee_Idle' : 'Idle', 0.3, lerp(1, 0.75, this.limp));
      if (this.shot && gone) { this.shot.fadeOut(0.1); this.shot = null; this.base.reset().play(); }
      // A limp: quick off the bad leg, slow over the good one
      const wob = this.moving * this.limp; this.phase += dt * 5.2; let k = this.frozen() ? 0 : 1; if (wob > 0.1) k *= 0.72 + 0.62 * Math.abs(Math.sin(this.phase));
      this.kept.forEach((w0, b) => b.quaternion.copy(w0)); this.kept.clear(); this.mixer.update(dt * k);
      this.pose(dt, wob, gone, prone); if (!this.frozen()) this.trim(gone);
    } else this.poseRig(dt, speed, gone, prone);
    this.wasDown = gone;
    this.brace = Math.max(0, this.brace - dt * 0.45); this.flashT = Math.max(0, this.flashT - dt * 3.5);
    this.paint(dt, t); this.ghosts(dt, t);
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
  aloft() { const W = this.world; return this.mode === 'stand' && W.bridge && (W.bridge.broken || Math.abs(this.pos.z - W.place.zc) > W.place.width / 2 + 0.6) && W.inGorge(this.pos.x, this.pos.z); }
  poseRig(dt, speed, gone, prone) {
    const s = this.st, k = this.frozen() ? 0 : dt, r = this.rig; if (!k && !gone) return; const slow = lerp(1, 0.55, this.limp); s.t += k * slow; s.dt = k; s.move = this.moving; s.run = this.running ? 1 : 0; s.phase += k * speed * 2.6 / Math.sqrt(this.look.scale); s.limp = this.limp;
    s.down = damp(s.down, gone || prone || (this.brace > 0.4 && !r.flies) ? (gone || prone ? 1 : 0.35) : 0, 5, dt); s.dead = damp(s.dead, gone ? 1 : 0, 4.5, dt); s.air = damp(s.air, this.aloft() ? 1 : 0, 4, dt); s.fall = this.mode === 'fall' || this.mode === 'cling' ? 1 : 0; s.look = this.has('Blinded') ? Math.sin(s.t * 1.7) * 1.4 : Math.sin(this.t * 0.37 + this.id) * 0.35 * (1 - this.moving);
    if (this.shotS) { this.shotS.t += k; s.shot = clamp(this.shotS.t / this.shotS.dur, 0, 1); s.kind = this.shotS.kind; if (s.shot >= 1) { this.shotS = null; s.shot = 0; s.kind = ''; } }
    r.pose(s); this.lean.position.x = this.has('Frightened') ? Math.sin(this.t * 41) * 0.02 * this.look.scale : 0; if (this.has('Stunned')) r.g.rotation.z = Math.sin(this.t * 1.8) * 0.07; else r.g.rotation.z = 0;
  }
  // Wings, tails and tentacle beards on people-shaped things
  trim(gone) {
    const t = this.t, o = this.look, air = this.aloft() || this.mode === 'fall' || o.floats, hit = this.shot ? 0.35 : 0; if (this.wings.length) poseWings(this.wings, gone ? 0.95 : air ? 0 : 0.8 - hit, air && !gone ? Math.sin(t * (o.scale < 0.7 ? 15 : 6)) * 0.6 + 0.15 : Math.sin(t * 1.1) * 0.05 + 0.1 + hit);
    this.tail.forEach((j, i) => { j.rotation.x = i ? 0.02 + (i > 3 ? -0.24 : 0.04) : -0.75 + (gone ? 0.7 : 0); j.rotation.y = Math.sin(t * 1.9 - i * 0.6) * 0.17; }); this.tent.forEach((c, q) => c.forEach((j, i) => { j.rotation.x = Math.sin(t * 1.8 + q * 1.7 - i * 0.7) * 0.16 + (i && o.head ? 0.05 : 0); j.rotation.y = Math.cos(t * 1.4 + q * 1.3 - i * 0.6) * 0.15; })); if (this.jaw) this.jaw.rotation.x = 0.05 + (this.shot ? 0.4 : 0) + Math.max(0, Math.sin(t * 0.7 + this.id)) * 0.08; if (o.floats && !gone) this.model.position.y = o.floats + Math.sin(t * 2) * 0.12;
  }
  paint(dt, t) {
    const hidden = this.has('Invisible') || this.has('Hidden') || this.c.hidden, op = (hidden ? 0.32 : 1) * (this.look.ghostly || 1); let em = 0, r = 0, g = 0, b = 0;
    if (this.flashT > 0) { em = this.flashT * this.flashT * 0.36; r = 1; g = 0.25; b = 0.12; } else if (this.has('Raging')) { em = 0.1 + Math.sin(t * 7) * 0.05; r = 1; g = 0.12; } else if (this.has('Poisoned')) { em = 0.05 + Math.sin(t * 2.4) * 0.025; r = 0.25; g = 0.9; b = 0.1; } else if (this.has('Paralyzed')) { em = 0.3; r = 0.45; g = 0.5; b = 1; } else if (this.has('Blessed')) { em = 0.12; r = 1; g = 0.8; b = 0.3; } else if (this.limp > 0.1) { em = 0.07 * this.limp * (0.6 + 0.4 * Math.sin(t * 3)); r = 1; g = 0.05; b = 0.03; }
    const stone = this.has('Petrified');
    for (const m of this.mats) {
      const base = m.userData.base === undefined ? 1 : m.userData.base, see = hidden || base < 1 || !!this.look.ghostly || m.blending === T.AdditiveBlending;
      if (m.emissive) { if (!em && this.rig && this.rig.lit) { m.emissive.setHex(this.rig.lit); m.emissiveIntensity = 1; } else { m.emissive.setRGB(r, g, b); m.emissiveIntensity = em; } } if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; } m.opacity = op * base;
      if (m.emissive && stone !== !!m.userData.stone) { m.userData.stone = stone; if (stone) { m.userData.map = m.map; m.userData.vc = m.vertexColors; m.userData.col = m.color.getHex(); m.map = null; m.vertexColors = false; m.color.setHex(0x8d8a86); } else { m.map = m.userData.map; m.vertexColors = m.userData.vc; m.color.setHex(m.userData.col); } m.needsUpdate = true; }
    }
    const mine = this.active ? 1 : 0; this.ringO = damp(this.ringO || 0, mine, 5, dt); this.ring.visible = this.ringO > 0.01 && this.mode !== 'fall' && this.mode !== 'cling'; this.ring.material.opacity = this.ringO * (0.75 + Math.sin(t * 3) * 0.2); this.ring.position.y = 0.09; this.ring.scale.setScalar(this.radius * (1.75 + Math.sin(t * 3) * 0.05)); this.ring.rotation.y = t * 0.4;
  }
  dispose() { this.gone = true; this.dropGhosts(); if (this.club) this.club.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.root.removeFromParent(); this.ring.material.dispose(); const seen = new Set(); this.root.traverse(o => { if (o.skeleton && !seen.has(o.skeleton)) { seen.add(o.skeleton); o.skeleton.dispose(); } }); if (this.rig) this.rig.dispose(); if (this.kit) this.hung.forEach(j => j.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); })); if (this.mixer) this.mixer.stopAllAction(); (this.mats || []).forEach(m => m.dispose()); if (this.body) { this.world.phys.world.removeRigidBody(this.body); this.body = null; } }
}
