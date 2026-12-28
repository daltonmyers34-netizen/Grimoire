// Shared bits for the 3D table: loading, noise, height fog, small helpers.
import * as T from '../../vendor/three.bundle.js';
export { T };
export const CELL = 2;          // one 5-ft square is 2 world units
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export function hash(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }
export function strHash(s) { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function h2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
export function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(h2(ix, iy), h2(ix + 1, iy), u), lerp(h2(ix, iy + 1), h2(ix + 1, iy + 1), u), v) * 2 - 1;
}
export const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 3) * 0.15;

// Height fog for every material: thick in the gorge, thin on the banks, warmer
// toward the low sun. Driven by scene.fog.density alone.
export const SUN_DIR = new T.Vector3(-0.62, 0.42, -0.66).normalize();
T.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogView;\n#endif';
T.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogView = mvPosition.xyz;\n#endif';
T.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  #ifndef FOG_K
  #define FOG_K 1.0
  #endif
  uniform vec3 fogColor; varying vec3 vFogView; uniform float fogDensity;
  vec4 heightFog() {
    float t = length(vFogView);
    vec3 dir = vec3(dot(viewMatrix[0].xyz, vFogView), dot(viewMatrix[1].xyz, vFogView), dot(viewMatrix[2].xyz, vFogView));
    float cy = cameraPosition.y, fy = cy + dir.y, b = 0.22, y0 = -4.0;
    float c0 = max(cy, -7.0), f0 = max(fy, -7.0), dy = f0 - c0;
    float ea = exp(-b * (c0 - y0)), eb = exp(-b * (f0 - y0));
    float integ = abs(dy) > 0.05 ? (ea - eb) / (b * dy) : ea;
    float od = fogDensity * t * (0.42 + 1.5 * integ);
    float sun = pow(max(dot(dir / t, vec3(${SUN_DIR.x.toFixed(4)}, ${SUN_DIR.y.toFixed(4)}, ${SUN_DIR.z.toFixed(4)})), 0.0), 3.0);
    vec3 col = mix(fogColor, fogColor * vec3(2.1, 1.35, 0.85), sun * 0.75);
    col *= mix(0.55, 1.0, smoothstep(-16.0, -2.0, fy));
    return vec4(col, 1.0 - exp(-od));
  }
#endif`;
T.ShaderChunk.fog_fragment = '#ifdef USE_FOG\n vec4 hf = heightFog(); gl_FragColor.rgb = mix(gl_FragColor.rgb, hf.rgb, hf.a * FOG_K);\n#ifdef NEARCUT\n { float nd = length(vFogView); float dt = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))); if (smoothstep(7.0, 17.0, nd) < dt) discard; }\n#endif\n#endif';

// ── Loading ──────────────────────────────────────────────────
const loader = new T.GLTFLoader();
const cache = new Map();
export const assetBase = { url: new URL('../../assets/3d/', import.meta.url).href, inline: null };
export function load(name) {
  if (!cache.has(name)) {
    cache.set(name, (async () => {
      const inl = assetBase.inline && assetBase.inline[name];
      const buf = inl ? Uint8Array.from(atob(inl), c => c.charCodeAt(0)).buffer
        : await fetch(assetBase.url + name + '.glb').then(r => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.arrayBuffer(); });
      const g = await loader.parseAsync(buf, '');
      g.scene.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.material) { o.material.metalness = 0; o.material.roughness = 0.82; } } });
      return g;
    })());
  }
  return cache.get(name);
}

export function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
let _soft;
export const softDot = () => _soft || (_soft = canvasTex(64, (g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, s, s);
}));

export function colorMesh(geo, mat) {
  const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m;
}
export function disposeTree(root) {
  root.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.skeleton) o.skeleton.dispose(); });
}
