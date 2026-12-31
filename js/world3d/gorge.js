// The place: sky, light, cliffs, river, trees. Also a plain board for other maps.
import { T, CELL, load, noise, fbm, rng, clamp, lerp, smooth, colorMesh, SUN_DIR, softDot } from './kit.js';
import { shapeThing } from './things.js';

export const MOODS = {
  day:   { top: 0x4d7fb0, mid: 0x9dbdd0, low: 0xdfe6dc, fog: 0xaebfc9, sun: 0xfff0d2, sunI: 3.4, hemiS: 0xbdd6ee, hemiG: 0x6a5f4c, hemiI: 1.35, stars: 0, torch: 0.35, exposure: 0.92 },
  dusk:  { top: 0x18213f, mid: 0x5d5a86, low: 0xf6a55c, fog: 0x5d6f92, sun: 0xffab66, sunI: 4.6, hemiS: 0xa6bbec, hemiG: 0x59443c, hemiI: 1.45, stars: 0.35, torch: 1, exposure: 1.02 },
  night: { top: 0x050a18, mid: 0x122041, low: 0x33507a, fog: 0x2b3f63, sun: 0x9fc0ff, sunI: 1.7, hemiS: 0x4a669e, hemiG: 0x1d1c2a, hemiI: 0.95, stars: 1, torch: 1.7, exposure: 1.12 },
  storm: { top: 0x1a222c, mid: 0x3a4854, low: 0x77858c, fog: 0x5d6c76, sun: 0xb8cbd8, sunI: 1.3, hemiS: 0x8a9eb0, hemiG: 0x33343a, hemiI: 1.2, stars: 0, torch: 1.2, exposure: 1.05 },
  under: { top: 0x05060a, mid: 0x0a0c13, low: 0x11141c, fog: 0x1c2836, sun: 0xa9c4e8, sunI: 1.5, hemiS: 0x5d7598, hemiG: 0x2b2422, hemiI: 1.0, stars: 0, torch: 1.5, exposure: 1.15, inside: 1 },
  lair:  { top: 0x0a0606, mid: 0x160b08, low: 0x2a120a, fog: 0x3c1c12, sun: 0xffb98a, sunI: 1.7, hemiS: 0x8a6a62, hemiG: 0x6a2a14, hemiI: 1.15, stars: 0, torch: 1.4, exposure: 1.12, inside: 1 }
};
export const DEPTH = 17;

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.u = { top: { value: new T.Color() }, mid: { value: new T.Color() }, low: { value: new T.Color() }, stars: { value: 0 }, sunC: { value: new T.Color() }, time: { value: 0 }, flash: { value: 0 }, sunDir: { value: SUN_DIR } };
    this.dome = new T.Mesh(new T.SphereGeometry(260, 40, 24), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top,mid,low,sunC,sunDir; uniform float stars,time,flash;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec3 v=normalize(d); float y=v.y;
          vec3 c = mix(low, mid, smoothstep(-.02,.2,y)); c = mix(c, top, smoothstep(.14,.62,y));
          float s = max(dot(v, sunDir), 0.); c += sunC * (pow(s, 8.)*.22 + pow(s, 90.)*.5 + smoothstep(.9988,.9993,s)*2.2);
          vec2 p = v.xz/(abs(y)+.18); float cl = n(p*1.6+time*.008)*.6 + n(p*3.7-time*.012)*.3 + n(p*8.)*.1;
          cl = smoothstep(.46,.82,cl)*smoothstep(.0,.2,y); c = mix(c, mix(mid*1.05, low*1.12, pow(s,1.6)*.8+.12), cl*.55);
          vec2 g = floor(v.xz/(y+.25)*110.); float st = step(.9965,h(g))*smoothstep(.12,.5,y)*stars; c += st*(.5+.5*sin(time*2.+h(g)*40.))*(1.-cl);
          c += flash*vec3(.5,.58,.75)*(.4+cl); gl_FragColor = vec4(c,1.); }`
    }));
    this.dome.renderOrder = -10;
    this.sun = new T.DirectionalLight(0xffffff, 3); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05;
    const c = this.sun.shadow.camera; c.left = -26; c.right = 26; c.top = 24; c.bottom = -24; c.near = 5; c.far = 110;
    this.hemi = new T.HemisphereLight(0xffffff, 0xffffff, 1);
    this.rim = new T.DirectionalLight(0xffe9d2, 1.35); this.rim.position.set(14, 16, 26);
    scene.add(this.dome, this.sun, this.sun.target, this.hemi, this.rim);
    scene.fog = new T.FogExp2(0x667788, 0.015);
    // Far ranges, one paler than the next
    this.ranges = [];
    for (let k = 0; k < 3; k++) {
      const R = 115 + k * 45, seg = 120, pos = [], idx = [];
      for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, h = 13 + k * 9 + fbm(i * 0.16 + k * 20, k * 9) * (15 + k * 8) + Math.abs(noise(i * 0.55, k)) * 7; pos.push(Math.cos(a) * R, -150, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R); if (i < seg) { const o = i * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const m = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide, fog: false })); m.renderOrder = -9 + (2 - k) * 0.1 - 1; m.position.y = 0; this.ranges.push(m); scene.add(m);
    }
    this.flash = 0;
  }
  apply(mood, fog) {
    const m = MOODS[mood] || MOODS.dusk; this.mood = m; this.moodName = mood;
    this.u.top.value.set(m.top); this.u.mid.value.set(m.mid); this.u.low.value.set(m.low); this.u.stars.value = m.stars; this.u.sunC.value.set(m.sun);
    this.sun.color.set(m.sun); this.sun.intensity = m.sunI * lerp(1, 0.62, fog); this.hemi.color.set(m.hemiS); this.hemi.groundColor.set(m.hemiG); this.hemi.intensity = m.hemiI;
    this.scene.fog.color.set(m.fog); this.density = lerp(0.0022, 0.021, fog);
    const f = new T.Color(m.fog), far = new T.Color(m.mid);
    this.ranges.forEach(r => { r.visible = !m.inside && !this.sea; });
    this.ranges.forEach((r, k) => r.material.color.copy(f).lerp(far, 0.25 + k * 0.28).multiplyScalar(0.62 + k * 0.15));
  }
  update(dt, t, focus, dist = 30) {
    this.u.time.value = t; this.flash = Math.max(0, this.flash - dt * 3.2); this.u.flash.value = this.flash;
    this.scene.fog.density = lerp(this.scene.fog.density, this.density * clamp(30 / dist, 0.3, 1) * (1 - 0.68 * (this.deep || 0)), 1 - Math.exp(-dt * 1.5));
    this.sun.target.position.set(clamp(focus.x, -10, 10), clamp(focus.y, -DEPTH, 0), clamp(focus.z, -6, 6));
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN_DIR, 55);
    this.hemi.intensity = this.mood.hemiI * (1 + 0.5 * (this.deep || 0)) + this.flash * 4; this.rim.intensity = 1.35 + 1.5 * (this.deep || 0);
  }
}

const cGrass = new T.Color(0x5d7338), cGrass2 = new T.Color(0x86874a), cDirt = new T.Color(0x7c6040), cRock = new T.Color(0x6e6663), cRock2 = new T.Color(0x92806c), cDark = new T.Color(0x3a3a44), cMoss = new T.Color(0x4a5c38), cTimber = new T.Color(0x6a4a33), cSnow = new T.Color(0xdfe6ee), tmp = new T.Color();

export async function buildGorge(scene, map, opt) {
  const g = new T.Group(), half = (map.gorge.x1 - map.gorge.x0 + 1) * CELL / 2;
  const cx = ((map.gorge.x0 + map.gorge.x1 + 1) / 2) * CELL - map.cols, zc = ((map.gorge.y0 + map.gorge.y1 + 1) / 2) * CELL - map.rows, bw = (map.gorge.y1 - map.gorge.y0 + 1) * CELL;
  g.position.x = cx; // everything below is relative to the middle of the gorge
  const Z = 46, r = rng(map.seed || 11), snow = opt.weather === 'snow';
  const edge = (s, z) => { const near = smooth((Math.abs(z - zc) - bw * 0.7) / 9); return half + 0.12 + noise(z * 0.23 + s * 9, 3) * lerp(0.12, 1.5, near) + noise(z * 0.9, s) * lerp(0.05, 0.4, near); };
  const strata = (s, z, d) => { const f = d / DEPTH; const step = Math.floor(d * 0.62 + noise(z * 0.12, s * 4) * 0.9); return -(step % 2 ? 0.55 : 0) - f * 1.7 + fbm(z * 0.35 + s * 5, d * 0.5) * 1.05 * smooth(d / 1.5) - noise(z * 1.7, d * 1.4) * 0.22 * smooth(d); };
  const ground = (s, x, z) => { const out = Math.abs(x) - half, far = smooth((Math.abs(z) - 10) / 12) + smooth((out - 15) / 10); return (fbm(x * 0.09 + s, z * 0.09) * 2.6 + 0.9) * clamp(far, 0, 1.4) + noise(x * 0.6, z * 0.6) * 0.035; };
  const flat = new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.96 });

  for (const s of [-1, 1]) {
    // Cliff face
    const nz = 92, nd = 20, pos = [], col = [];
    const P = (i, j) => { const z = -Z + 2 * Z * i / nz, d = DEPTH * Math.pow(j / nd, 1.05) * 1.06; const x = s * (edge(s, z) + (j ? strata(s, z, d) : 0)); return [x, -d + (j && j < nd ? noise(z * 0.7, d) * 0.18 : 0), z]; };
    const tri = (a, b, c) => { const y = (a[1] + b[1] + c[1]) / 3, z = (a[2] + b[2] + c[2]) / 3, band = noise(y * 0.9 + noise(z * 0.1, 1) * 1.5, s) * 0.5 + 0.5; tmp.copy(cRock).lerp(cRock2, band).lerp(cDark, clamp(-y / DEPTH, 0, 1) * 0.5); if (noise(z * 0.5, y * 0.8) > 0.35) tmp.lerp(cMoss, 0.55); if (y > -0.9) tmp.lerp(snow ? cSnow : cGrass, 0.7); tmp.offsetHSL(0, 0, (r() - 0.5) * 0.035); for (const p of [a, b, c]) { pos.push(...p); col.push(tmp.r, tmp.g, tmp.b); } };
    for (let i = 0; i < nz; i++) for (let j = 0; j < nd; j++) { const a = P(i, j), b = P(i + 1, j), c = P(i, j + 1), d = P(i + 1, j + 1); if (s < 0) { tri(a, b, c); tri(b, d, c); } else { tri(a, c, b); tri(b, c, d); } }
    // Bank
    const nx = 44, X = 52;
    const B = (i, k) => { const z = -Z + 2 * Z * i / nz, f = k / nx, e = edge(s, z); const x = s * (e + (X - e) * Math.pow(f, 1.5)); return [x, k ? ground(s, x, z) : 0, z]; };
    const path = (x, z) => Math.abs(z - zc - noise(x * 0.12, 5) * 2.2 * smooth((Math.abs(x) - half - 3) / 12)) - bw * 0.42 + noise(x * 0.8, z * 0.8) * 0.5;
    const btri = (a, b, c) => { const x = (a[0] + b[0] + c[0]) / 3, z = (a[2] + b[2] + c[2]) / 3; tmp.copy(cGrass).lerp(cGrass2, clamp(fbm(x * 0.17, z * 0.17) + 0.45, 0, 1)); if (snow) tmp.lerp(cSnow, 0.86); const p = path(x, z); if (p < 0.6) tmp.lerp(cDirt, smooth((0.6 - p) / 1.1) * (snow ? 0.5 : 0.9)); if (Math.abs(x) - edge(s, z) < 1.1 && p > 0) tmp.lerp(cRock2, 0.35); tmp.offsetHSL((r() - 0.5) * 0.012, 0, (r() - 0.5) * 0.04); for (const q of [a, b, c]) { pos.push(...q); col.push(tmp.r, tmp.g, tmp.b); } };
    for (let i = 0; i < nz; i++) for (let k = 0; k < nx; k++) { const a = B(i, k), b = B(i + 1, k), c = B(i, k + 1), d = B(i + 1, k + 1); if (s < 0) { btri(a, c, b); btri(b, c, d); } else { btri(a, b, c); btri(b, d, c); } }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    g.add(colorMesh(geo, flat));
  }
  // Gorge floor and river
  {
    const geo = new T.PlaneGeometry(half * 2 + 8, Z * 2, 26, 70).toNonIndexed(); geo.rotateX(-Math.PI / 2); const p = geo.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), rv = noise(z * 0.07, 2) * 2.2; p.setY(i, -DEPTH + (Math.abs(x - rv) < 2.6 ? -0.55 : noise(x * 0.6, z * 0.6) * 0.16) + smooth((Math.abs(x) - half + 2.5) / 3) * 1.4); }
    for (let i = 0; i < p.count; i += 3) { tmp.copy(cRock2).lerp(cDark, 0.45 + r() * 0.2); for (let k = 0; k < 3; k++) col.push(tmp.r, tmp.g, tmp.b); }
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.computeVertexNormals(); g.add(colorMesh(geo, flat));
    const wg = new T.PlaneGeometry(9, Z * 2, 8, 80); wg.rotateX(-Math.PI / 2);
    const wm = new T.MeshStandardMaterial({ color: 0x29474f, roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.86, flatShading: true });
    const water = new T.Mesh(wg, wm); water.position.y = -DEPTH - 0.2; water.receiveShadow = true; g.add(water);
    const base = wg.attributes.position.array.slice(); for (let i = 0; i < base.length; i += 3) base[i] += noise(base[i + 2] * 0.07, 2) * 2.2;
    g.userData.water = t => { const a = wg.attributes.position; for (let i = 0; i < a.count; i++) { a.setX(i, base[i * 3]); a.setY(i, Math.sin(base[i * 3 + 2] * 1.3 - t * 3 + base[i * 3]) * 0.07 + noise(base[i * 3] + t * 0.6, base[i * 3 + 2] - t * 1.6) * 0.07); } a.needsUpdate = true; };
  }
  // Boulders, grass tufts: instanced
  const rock = new T.IcosahedronGeometry(1, 1); { const p = rock.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + noise(p.getX(i) * 2.3 + 5, p.getY(i) * 2.3 + p.getZ(i)) * 0.35; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.75, p.getZ(i) * k); } rock.computeVertexNormals(); }
  const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3(), V = new T.Vector3();
  const rocks = new T.InstancedMesh(rock, new T.MeshStandardMaterial({ flatShading: true, roughness: 1 }), 120); rocks.castShadow = rocks.receiveShadow = true;
  for (let i = 0; i < 120; i++) {
    const s = r() < 0.5 ? -1 : 1, low = i < 50; let x, z, y, k;
    if (low) { x = (r() - 0.5) * half * 1.9; z = zc + (r() - 0.5) * 60; k = 0.25 + r() * r() * 1.3; if (Math.abs(z - zc) < 6) k = Math.min(k, 0.35); y = -DEPTH; }
    else { z = zc + (r() < 0.5 ? -1 : 1) * (8 + r() * 26); if (z > 6) k = 0.15 + r() * 0.3; else k = 0.25 + r() * r() * 1.8; x = s * (edge(s, z) + 0.6 + r() * 24); y = ground(s, x, z) - k * 0.1; }
    E.set(r() * 3, r() * 6, r() * 3); M.compose(V.set(x, y, z), Q.setFromEuler(E), S.set(k * (0.8 + r() * 0.5), k, k)); rocks.setMatrixAt(i, M); tmp.copy(cRock).lerp(cRock2, r()).lerp(snow ? cSnow : cMoss, r() * 0.35); rocks.setColorAt(i, tmp);
  }
  g.add(rocks);
  const tuft = new T.BufferGeometry(); { const p = []; for (let i = 0; i < 5; i++) { const a = i * 1.3, c = Math.cos(a), s2 = Math.sin(a), h = 0.32 + (i % 3) * 0.13; p.push(c * 0.1 - s2 * 0.045, 0, s2 * 0.1 + c * 0.045, c * 0.1 + s2 * 0.045, 0, s2 * 0.1 - c * 0.045, c * 0.26, h, s2 * 0.26); } tuft.setAttribute('position', new T.Float32BufferAttribute(p, 3)); tuft.computeVertexNormals(); }
  const N = snow ? 260 : 1500, grass = new T.InstancedMesh(tuft, new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 1 }), N); grass.receiveShadow = true;
  for (let i = 0; i < N; i++) { const s = r() < 0.5 ? -1 : 1, z = zc + (r() - 0.5) * 44, x = s * (edge(s, z) + 0.25 + Math.pow(r(), 1.3) * 22), onPath = Math.abs(z - zc) < bw * 0.48 && r() < 0.93, k = onPath ? 0 : 0.7 + r() * 0.9; M.compose(V.set(x, ground(s, x, z) - 0.02, z), Q.setFromAxisAngle(T.Object3D.DEFAULT_UP, r() * 6), S.set(k, k, k)); grass.setMatrixAt(i, M); tmp.copy(cGrass).lerp(cGrass2, r()).multiplyScalar(0.8 + r() * 0.5); if (snow) tmp.lerp(cSnow, 0.4); grass.setColorAt(i, tmp); }
  g.add(grass);
  await plantTrees(g, i => {
    const s = i % 2 ? 1 : -1; const front = i > 40; const z = front ? zc + 17 + r() * 12 : zc - 11 - r() * 26; const x = s * (edge(s, z) + 2.5 + r() * 28 + (front ? 9 : 0));
    return { x, y: ground(s, x, z) - 0.15, z, s: 3.6 + r() * 3.4, a: r() * 6, dark: r() };
  }, 52, snow);
  // Dead tree leaning over the drop, for the silhouette
  g.add(deadTree(-half - 3.4, zc - 7.2, 1.1, r)); g.add(deadTree(half + 2.6, zc - 9.5, 0.85, r));
  scene.add(g);
  return { group: g, half, zc, width: bw, cx, ground, update: t => g.userData.water(t) };
}

export async function plantTrees(g, at, n, snow) {
  const src = await Promise.all(['tree_a', 'tree_b'].map(load));
  const M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), V = new T.Vector3(), W = new T.Matrix4();
  const list = Array.from({ length: n }, (_, i) => at(i));
  src.forEach((gl, k) => {
    const mine = list.filter((_, i) => i % 2 === k);
    gl.scene.updateMatrixWorld(true);
    gl.scene.traverse(o => { if (!o.isMesh) return;
      const mat = o.material.clone(); mat.defines = Object.assign({}, mat.defines, { NEARCUT: '' }); const im = new T.InstancedMesh(o.geometry, mat, mine.length); o.geometry.userData.shared = true; im.castShadow = im.receiveShadow = true;
      mine.forEach((t, i) => { M.compose(V.set(t.x, t.y, t.z), Q.setFromAxisAngle(T.Object3D.DEFAULT_UP, t.a), S.set(t.s, t.s * (1.1 + t.dark * 0.35), t.s)); W.multiplyMatrices(M, o.matrixWorld); im.setMatrixAt(i, W); tmp.setHSL(0.24 + t.dark * 0.06, 0.25, 0.62 - t.dark * 0.2); if (snow) tmp.lerp(cSnow, 0.7); im.setColorAt(i, tmp); });
      g.add(im);
    });
  });
}
export function deadTree(x, z, k, r) {
  const mat = new T.MeshStandardMaterial({ color: 0x4b3b33, roughness: 1, flatShading: true }); mat.defines = Object.assign({}, mat.defines, { NEARCUT: '' }); const geos = [], out = -Math.sign(x);
  const limb = (p, dir, len, rad, d) => { const g = new T.CylinderGeometry(rad * 0.62, rad, len, 5); g.translate(0, len / 2, 0); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir)); g.translate(p.x, p.y, p.z); geos.push(g); if (d <= 0) return; const e = p.clone().addScaledVector(dir, len * 0.96); for (let i = 0; i < 2 + (d > 2 ? 1 : 0); i++) limb(e, dir.clone().add(new T.Vector3((r() - 0.5) * 1.3 + out * 0.25, r() * 0.35 - 0.05, (r() - 0.5) * 1.3)).normalize(), len * (0.6 + r() * 0.2), rad * 0.6, d - 1); };
  limb(new T.Vector3(0, -0.4, 0), new T.Vector3(out * 0.35, 1, 0.1).normalize(), 2.3, 0.34, 4);
  const m = colorMesh(T.mergeGeometries(geos), mat); m.position.set(x, 0, z); m.scale.setScalar(k); return m;
}

// ── Any other battle map: ground, walls, props and buildings from the grid ──
const GROUND = { stone: 0x77716a, grass: 0x5f7a3e, wood: 0x80583a, cave: 0x4c4644, sand: 0xb39a68, water: 0x3a6684, snow: 0xd7dde6 };
export const PROP = { 'tree': ['tree_a', 4.2], 'pine': ['tree_b', 4.6], 'house': ['home_a', 4.6], 'church': ['church', 4.6], 'crate': ['crates', 0.75], 'barrel': ['barrel', 0.85], 'chest': ['chest', 0.9], 'table': ['table', 0.8], 'candle': ['torch', 1.4], 'keg': ['keg', 1], 'urn': ['keg', 1] };
export const HOUSE = { inn: 'tavern', tavern: 'tavern', temple: 'church', church: 'church', smith: 'smith', blacksmith: 'smith', smithy: 'smith', tower: 'tower', keep: 'tower' };
export async function buildBoard(scene, map) {
  const g = new T.Group(), W = map.cols * CELL, H = map.rows * CELL, base = new T.Color(GROUND[map.ground] || GROUND.stone), seed = map.seed || 3, some = i => { const h = Math.sin(i * 12.9898 + seed * 7.1) * 43758.5; return h - Math.floor(h); };
  const at = (x, y) => [(x + 0.5) * CELL - map.cols, (y + 0.5) * CELL - map.rows], r = rng(seed), roads = new Set(map.roads || []), N = map.cols * map.rows, M = new T.Matrix4();
  const tile = new T.BoxGeometry(CELL * 0.985, 0.5, CELL * 0.985); tile.translate(0, -0.25, 0);
  const tiles = new T.InstancedMesh(tile, new T.MeshStandardMaterial({ roughness: 0.95 }), N); tiles.receiveShadow = true;
  for (let y = 0, i = 0; y < map.rows; y++) for (let x = 0; x < map.cols; x++, i++) { const [wx, wz] = at(x, y); tiles.setMatrixAt(i, M.makeTranslation(wx, noise(x * 3.1, y * 2.7) * 0.05, wz)); tiles.setColorAt(i, base); }
  g.add(tiles);
  if (map.bgImage) { const tex = await new T.TextureLoader().loadAsync(map.bgImage).catch(() => null); if (tex) { tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8; const p = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({ map: tex, roughness: 1 })); p.rotation.x = -Math.PI / 2; p.position.y = 0.09; p.receiveShadow = true; g.add(p); } }
  const slab = colorMesh(new T.BoxGeometry(W + 1.6, 1.6, H + 1.6), new T.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.9 })); slab.position.y = -1.32; g.add(slab);
  // Walls are cut away like a doll's house: tall behind the room, low in front of it, and solid rock is just dark
  const box = new T.BoxGeometry(CELL, 1, CELL); box.translate(0, 0.5, 0); const side = new T.MeshStandardMaterial({ roughness: 0.95 }), top = new T.MeshStandardMaterial({ roughness: 1, color: 0x55504e });
  const wm = new T.InstancedMesh(box, [side, side, top, side, side, side], N); wm.castShadow = wm.receiveShadow = true; wm.frustumCulled = false; wm.count = 0; g.add(wm);
  const tallOnes = [], things = new Map(), lamps = Array.from({ length: 5 }, () => { const l = new T.PointLight(0xff9a48, 0, 18, 1.5); l.position.y = 2; g.add(l); return l; }), rockG = new T.IcosahedronGeometry(0.8, 0), boneG = T.mergeGeometries([[0, 0], [0.5, 1.1], [-0.35, 2.3]].map(([x, a]) => new T.CapsuleGeometry(0.06, 0.6, 3, 6).rotateZ(Math.PI / 2).rotateY(a).translate(x * 0.6, 0.08, x * 0.5)).concat(new T.SphereGeometry(0.17, 9, 7).translate(-0.1, 0.16, 0.36)));
  const make = async (p, o) => { // one prop
    const kind = thingKind(p), k = p.cells || 1, d = PROP[kind], turn = some(p.x * 9 + p.y) * 6; let m = null, turnless = false;
    if (d) { const gl = await load(d[0]).catch(() => null); if (gl) { m = gl.scene.clone(); m.scale.setScalar(d[1] * k); } }
    else if (kind === 'rock') { m = colorMesh(rockG, new T.MeshStandardMaterial({ color: 0x7b736c, flatShading: true, roughness: 1 })); m.position.y = 0.3 * k; m.scale.setScalar(k); }
    else if (kind === 'trap') { m = new T.Group(); const pit = new T.Mesh(new T.BoxGeometry(1.5, 0.06, 1.5), new T.MeshStandardMaterial({ color: 0x15100d })), steel = new T.MeshStandardMaterial({ color: 0x9a948c, roughness: 0.5, flatShading: true }); pit.position.y = 0.05; m.add(pit); for (const x of [-0.4, 0, 0.4]) for (const z of [-0.4, 0, 0.4]) { const c = new T.Mesh(new T.ConeGeometry(0.1, 0.5, 5), steel); c.position.set(x, 0.3, z); c.castShadow = true; m.add(c); } }
    else if (kind === 'bones' || kind === 'skull') { m = colorMesh(boneG, new T.MeshStandardMaterial({ color: 0xd8cfb8, roughness: 0.9 })); m.scale.setScalar(k * 1.2); }
    else if ((m = shapeThing(kind, some(p.x * 7 + p.y * 13)))) m.scale.setScalar(k);
    if (kind === 'door') { // two posts and a leaf that swings
      const W = new Set(map.walls || []), up = !W.has((p.x - 1) + ',' + p.y) && !W.has((p.x + 1) + ',' + p.y) && (W.has(p.x + ',' + (p.y - 1)) || W.has(p.x + ',' + (p.y + 1))), wood = new T.MeshStandardMaterial({ color: 0x7a4f2b, roughness: 0.9 }), dark = new T.MeshStandardMaterial({ color: 0x3b2818, roughness: 0.9 }), iron = new T.MeshStandardMaterial({ color: 0x55524f, roughness: 0.6 });
      m = new T.Group(); const part = (to, w, h, d2, x, y, mat) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d2), mat); b.position.set(x, y, 0); b.castShadow = b.receiveShadow = true; to.add(b); }; for (const s of [-1, 1]) part(m, 0.16, 2.1, 0.34, s * 0.92, 1.05, dark); part(m, 2, 0.16, 0.34, 0, 2.14, dark);
      const leaf = new T.Group(); leaf.position.x = -0.84; part(leaf, 1.66, 2, 0.13, 0.83, 1, wood); for (const y of [0.45, 1.5]) part(leaf, 1.5, 0.12, 0.18, 0.8, y, iron); part(leaf, 0.12, 0.12, 0.3, 1.45, 1, iron); m.add(leaf); o.userData.leaf = leaf; leaf.rotation.y = o.userData.shut ? 0 : -1.45; o.add(m); const [wx, wz] = at(p.x, p.y); o.position.set(wx, 0, wz); o.rotation.y = up ? Math.PI / 2 : 0; return;
    }
    if (!m || o.gone) return; if (/^(trap|statue|coffin|tent)$/.test(kind)) turnless = true; if (/^(tree|pine|house|church)$/.test(kind)) { o.userData = { r: 1.1 * k, h: 5 * k }; tallOnes.push(o); } m.rotation.y = turnless ? 0 : turn; const [wx, wz] = at(p.x, p.y); o.add(m); o.position.set(wx, 0, wz);
  };
  const soft = new T.HemisphereLight(0xc4cbe0, 0x4a3a30, 0); g.add(soft);
  const place = { group: g, ground: () => 0, mood: '', steep: 0,
    // The parts a DM changes while the table watches: fog, walls, props. No need to build the room again
    async sync(map) {
      const fogged = new Set(map.fog || []), walls = new Set(map.walls || []), open = (x, y) => x >= 0 && y >= 0 && x < map.cols && y < map.rows && !walls.has(x + ',' + y) && !fogged.has(x + ',' + y); let n = 0;
      for (let y = 0, i = 0; y < map.rows; y++) for (let x = 0; x < map.cols; x++, i++) {
        const k = x + ',' + y, wall = walls.has(k); tmp.copy(roads.has(k) ? cDirt : base).offsetHSL(0, 0, (some(i) - 0.5) * 0.06); if (fogged.has(k)) tmp.setHex(0x0b0a10); else if (wall) tmp.setHex(0x17151a); tiles.setColorAt(i, tmp);
        if (!wall || fogged.has(k)) continue; let near = false; for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) near = near || open(x + dx, y + dy); if (!near) continue;
        const back = open(x, y + 1), corner = !back && !open(x - 1, y) && !open(x + 1, y) && (open(x - 1, y + 1) || open(x + 1, y + 1)), hides = open(x, y - 1) || open(x, y - 2) || open(x - 1, y - 1) || open(x + 1, y - 1), h = ((back || corner) && !hides ? 2.5 : back || !hides ? 0.95 : 0.5) * (0.97 + some(i + 7) * 0.06), [wx, wz] = at(x, y);
        wm.setMatrixAt(n, M.makeScale(1, h, 1).setPosition(wx, 0, wz)); tmp.copy(map.ground === 'wood' ? cTimber : cRock).lerp(cRock2, some(i + 3) * 0.35); wm.setColorAt(n++, tmp);
      }
      wm.count = n; wm.instanceMatrix.needsUpdate = tiles.instanceColor.needsUpdate = true; if (wm.instanceColor) wm.instanceColor.needsUpdate = true;
      const inn = map.ground === 'wood' && walls.size > 20, tall = (map.props || []).filter(p => /^(tree|pine|house|church)$/.test(thingKind(p))).length + (map.buildings || []).length * 2;
      place.steep = walls.size ? 0.74 : tall > 5 ? 0.66 : 0; place.mood = walls.size > N * 0.3 || map.ground === 'cave' || inn ? 'under' : '';
      soft.intensity = place.mood ? 1.1 : 0; const want = new Set(), wait = [], lit = [];
      (map.props || []).filter(p => p.kind !== 'aoe').slice(0, 90).forEach(p => { const k = [thingKind(p), p.x, p.y, p.cells || 1].join(); want.add(k); if ((inn ? /^(candle|fire|table)$/ : /^(candle|fire)$/).test(thingKind(p))) lit.push(at(p.x, p.y)); const old = things.get(k); if (old) { old.userData.shut = !!p.shut; return; } const o = new T.Group(); o.userData.shut = !!p.shut; things.set(k, o); g.add(o); wait.push(make(p, o)); });
      things.forEach((o, k) => { if (want.has(k)) return; o.gone = true; g.remove(o); things.delete(k); });
      lamps.forEach((l, i) => { l.userData.p = lit[i] ? place.mood ? 34 : 8 : 0; if (lit[i]) { l.position.x = lit[i][0]; l.position.z = lit[i][1]; } }); await Promise.all(wait);
    },
    // A roof or a tree between the camera and somebody turns to glass
    peek(cam, figs, dt) {
      tallOnes.forEach(o => { if (o.gone) return; const p = o.position, C = cam.position; let hide = false;
        figs.forEach(f => { if (hide || !f.model || !f.root.visible) return; const q = f.root.position, dx = q.x - C.x, dz = q.z - C.z, L = dx * dx + dz * dz || 1, k = ((p.x - C.x) * dx + (p.z - C.z) * dz) / L; if (k < 0.05 || k > 1.02) return; const off = Math.hypot(C.x + dx * k - p.x, C.z + dz * k - p.z), y = lerp(C.y, q.y + f.height * 0.5, Math.min(1, k)); hide = off < o.userData.r + 0.4 && y < o.userData.h; });
        const was = o.userData.see === undefined ? 1 : o.userData.see, now = was + ((hide ? 0.22 : 1) - was) * Math.min(1, dt * 5); if (Math.abs(now - was) < 0.002) return; o.userData.see = now;
        o.traverse(m => { if (!m.isMesh) return; if (!m.userData.own) { m.material = m.material.clone(); m.userData.own = true; } m.material.transparent = now < 0.98; m.material.opacity = now; m.material.depthWrite = now > 0.6; }); });
    },
    update(t, dt, fx) { if (fx) things.forEach((o, k) => { // campfires burn
        if (!/^fire,/.test(k) || o.gone || Math.random() > dt * 30) return; const p = o.position; fx.glow.add({ x: p.x + (Math.random() - 0.5) * 0.6, y: 0.3, z: p.z + (Math.random() - 0.5) * 0.5, vx: (Math.random() - 0.4) * 0.4, vy: 1.3 + Math.random() * 1.4, life: 0.5 + Math.random() * 0.4, s0: 0.85, s1: 0.1, r: 1.7, gr: 0.6, b: 0.13, a: 0.62 });
        if (Math.random() < 0.1) fx.glow.add({ x: p.x, y: 0.9, z: p.z, vx: Math.random() * 1.4 - 0.4, vy: 2 + Math.random() * 2, vz: Math.random() - 0.5, life: 2.4, s0: 0.09, s1: 0.02, r: 2, gr: 0.8, b: 0.2, drag: 0.4 });
      }); things.forEach(o => { const l = o.userData.leaf; if (l) l.rotation.y += ((o.userData.shut ? 0 : -1.45) - l.rotation.y) * Math.min(1, (dt || 0.016) * 5); }); lamps.forEach((l, i) => { l.intensity = l.userData.p * (0.9 + Math.sin(t * 11 + i * 2) * 0.06 + Math.sin(t * 23.7 + i) * 0.06); }); }
  };
  const put = async (name, x, z, s) => { const gl = await load(name).catch(() => null); if (!gl) return; const o = gl.scene.clone(); o.position.set(x, 0, z); o.scale.setScalar(s); o.userData = { r: s * 0.55, h: s * 1.05 }; tallOnes.push(o); g.add(o); };
  await Promise.all((map.buildings || []).slice(0, 40).map((b, n) => { const w = b.w || 3, h = b.h || 3; const [wx, wz] = at((b.x || 0) + (w - 1) / 2, (b.y || 0) + (h - 1) / 2); return put(HOUSE[String(b.type || '').toLowerCase()] || (n % 2 ? 'home_a' : 'home_b'), wx, wz, Math.min(w, h) * CELL * 0.95); }).concat(place.sync(map)));
  scene.add(g); return place;
}
