// "Design your look": a hero on a turntable, with every choice one tap away.
// Opened from a player's phone and from the DM's party cards. Needs js/avatar.js on the page.
import { T, clamp, damp } from './kit.js';
import { Figure, loadClips } from './figures.js';

const CSS = `.cr{position:fixed;inset:0;z-index:9500;display:grid;grid-template-rows:auto minmax(0,1fr) minmax(0,1fr);background:#14100e;color:#f0e6cc;font:17px/1.35 'Alegreya Sans',system-ui,sans-serif}
.cr *{box-sizing:border-box}.cr-top{display:flex;align-items:center;gap:10px;padding:calc(env(safe-area-inset-top) + 10px) 14px 8px}.cr-top h2{flex:1;margin:0;font:700 19px/1.15 Cinzel,serif;color:#e8c765;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cr button{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation}.cr-b{min-height:44px;padding:0 16px;border-radius:8px;border:1px solid rgba(212,175,55,.45);background:none;font-weight:700!important;font-size:16px!important}.cr-b.go{background:#d4af37;color:#1d1408!important;border-color:#d4af37}
.cr-b:disabled{opacity:.5}.cr-view{position:relative;min-height:0;touch-action:pan-y;cursor:grab;background:#2a211b}.cr-view canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.cr-dice{position:absolute;right:12px;bottom:12px;background:rgba(20,16,14,.8)!important}.cr-load{position:absolute;inset:0;display:grid;place-items:center;color:#cbbd9f}.cr-load[hidden]{display:none}
.cr-panel{min-height:0;display:flex;flex-direction:column;border-top:1px solid rgba(212,175,55,.3);background:#1c1512}.cr-tabs{display:flex;overflow-x:auto;flex-shrink:0;border-bottom:1px solid rgba(255,255,255,.08)}
.cr-tabs button{flex:1 0 auto;min-height:46px;padding:0 15px;border:0;background:none;font-weight:700;color:#b5a88c;border-bottom:3px solid transparent}.cr-tabs button[aria-selected=true]{color:#f3d675;border-color:#d4af37}
.cr-opts{flex:1;min-height:0;overflow-y:auto;padding:12px 14px calc(env(safe-area-inset-bottom) + 18px)}.cr-opts h3{margin:0 0 8px;font-weight:700;font-size:16px;color:#cbbd9f}.cr-opts div+h3{margin-top:18px}.cr-opts p{margin:6px 0 0;color:#cbbd9f;font-size:15px}
.cr-row{display:flex;flex-wrap:wrap;gap:8px}.cr-o{min-height:44px;padding:0 15px;border-radius:22px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.05)}.cr-o[aria-pressed=true]{border-color:#e8c765;background:rgba(212,175,55,.25);color:#ffe9a8}
.cr-s{width:46px;height:46px;border-radius:50%;border:2px solid rgba(255,255,255,.2);padding:0}.cr-s[aria-pressed=true]{outline:3px solid #ffe08a;outline-offset:2px}
.cr button:focus-visible{outline:3px solid #ffe08a;outline-offset:2px}
@media (min-width:760px),(orientation:landscape) and (max-height:520px){.cr{grid-template-rows:auto minmax(0,1fr);grid-template-columns:minmax(0,1fr) minmax(300px,440px)}.cr-top{grid-column:1/-1}.cr-panel{border-top:0;border-left:1px solid rgba(212,175,55,.3)}}`;
const TABS = [['Body', [['body', 'Clothes'], ['build', 'Size'], ['outfit', 'Clothes color'], ['cape', 'Cape']]], ['Face', [['head', 'Who are you?'], ['skin', 'Skin, fur or scales'], ['eyes', 'Glowing eyes'], ['ears', 'Ears'], ['beard', 'Beard']]], ['Hair', [['hair', 'Hair'], ['hairColor', 'Hair color'], ['hat', 'On your head']]], ['Gear', [['weapon', 'In your hand'], ['shield', 'Shield']]], ['Extras', [['wings', 'Wings'], ['horns', 'Horns'], ['tail', 'Tail']]]];
const WHY = { hair: a => a.head !== 'person', hairColor: a => a.head !== 'person', beard: a => a.head !== 'person', ears: a => a.head !== 'person' };

// A picture of the head, for wherever there's no room for the rest
const shoot = (R, S, fig, time) => {
  const hd = fig.bones.head.getWorldPosition(new T.Vector3()), k = fig.look.scale, c = new T.PerspectiveCamera(24, 1, 0.1, 30); fig.yaw = fig.yawTo = -0.35; fig.update(0.0001, time); S.updateMatrixWorld(true); hd.y += (fig.look.head ? 0.42 : 0.3) * k;
  c.position.set(hd.x, hd.y + 0.1 * k, hd.z + (fig.look.head || fig.look.horns ? 4.6 : 3.7) * k); c.lookAt(hd); const bg = S.background; S.background = new T.Color(0x2a4354); R.render(S, c); S.background = bg;
};
const lights = S => { const sun = new T.DirectionalLight(0xffe0ba, 3.6), rim = new T.DirectionalLight(0x86a8ff, 2.2); sun.position.set(-3, 6, 6); rim.position.set(4, 4, -5); S.add(sun, rim, new T.HemisphereLight(0xcfdcff, 0x5a4636, 1.7)); return sun; };
const FLAT = new T.Vector3(0, 1, 0), nowhere = () => ({ bridge: null, fx: {}, inGorge: () => false, path: (a, b) => [b.clone()], surface: (x, z, o) => { o.n.copy(FLAT); o.y = 0; return o; } });
// The same picture without opening the editor: for the people the party has met (js/met.js)
let studio = null;
export async function headShot(avatar, px) {
  if (!studio) { const cv = document.createElement('canvas'), R = new T.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }), S = new T.Scene(); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.setPixelRatio(1); R.setSize(px * 2, px * 2, false); S.fog = new T.FogExp2(0x241b17, 0); lights(S); studio = { cv, R, S }; await loadClips(); }
  const { cv, R, S } = studio, f = new Figure(nowhere(), { id: 7, name: '', type: 'ally', hero: true, cls: '', race: '', weapon: '', hp: 1, maxHp: 1, conditions: [], avatar }); await f.ready; f.ring.visible = false; S.add(f.root); f.update(0.016, 0);
  shoot(R, S, f, 0); const o = document.createElement('canvas'); o.width = o.height = px; o.getContext('2d').drawImage(cv, 0, 0, px, px); S.remove(f.root); f.dispose(); const w = o.toDataURL('image/webp', 0.82); return w.startsWith('data:image/webp') ? w : o.toDataURL('image/jpeg', 0.8);
}
export function headShotDone() { if (studio) { studio.R.dispose(); studio.R.forceContextLoss(); studio = null; } }

export async function openCreator({ pc, onSave }) {
  const A = window.AVATAR, el = (c, p, t, tag = 'div') => { const d = document.createElement(tag); d.className = c; if (t) d.textContent = t; if (p) p.appendChild(d); return d; };
  if (!document.getElementById('cr-css')) { const s = document.createElement('style'); s.id = 'cr-css'; s.textContent = CSS; document.head.appendChild(s); }
  let av = window.cleanAvatar(pc.avatar) || window.guessAvatar(pc), tab = 0, fig = null, want = 0, dead = false, dirty = false; const before = document.activeElement;
  const root = el('cr', document.body); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Design the look of ' + pc.name);
  const top = el('cr-top', root), shut = el('cr-b', top, 'Close', 'button'); el('', top, pc.name, 'h2'); const save = el('cr-b go', top, 'Save', 'button');
  const view = el('cr-view', root), cv = el('', view, '', 'canvas'), dice = el('cr-b cr-dice', view, 'Surprise me', 'button'), wait = el('cr-load', view, 'Getting dressed'), panel = el('cr-panel', root), tabs = el('cr-tabs', panel), opts = el('cr-opts', panel); tabs.setAttribute('role', 'tablist'); save.disabled = true;
  const close = () => { if (dead) return; dead = true; removeEventListener('keydown', key); if (fig) fig.dispose(); if (R) { R.dispose(); R.forceContextLoss(); } root.remove(); if (before && before.focus) before.focus(); };
  const key = e => { if (e.key === 'Escape') leave(); }; const leave = () => { if (!dirty || shut.dataset.sure) return close(); shut.dataset.sure = 1; shut.textContent = 'Leave without saving'; setTimeout(() => { delete shut.dataset.sure; shut.textContent = 'Close'; }, 4000); }; shut.onclick = leave; addEventListener('keydown', key);

  // ── The turntable ──
  let R = null; try { R = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { wait.textContent = "This phone can't draw 3D. Try another browser."; return { close }; }
  R.shadowMap.enabled = true; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  const S = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, 0.1, 60), sun = lights(S); S.fog = new T.FogExp2(0x241b17, 0); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 5, bottom: -2, near: 1, far: 20 }); sun.shadow.bias = -0.002;
  const disc = new T.Mesh(new T.CylinderGeometry(1.7, 1.85, 0.22, 40), new T.MeshStandardMaterial({ color: 0x5b4a3c, roughness: 0.95 })); disc.position.y = -0.11; disc.receiveShadow = true; S.add(disc);
  const W = nowhere();
  let spin = -0.35, spinV = 0, drag = null, reach = 3.2, last = performance.now(), time = 0;
  view.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; drag = e.clientX; view.setPointerCapture(e.pointerId); }); view.addEventListener('pointermove', e => { if (drag === null) return; spinV = (e.clientX - drag) * 0.012; spin += spinV; drag = e.clientX; }); for (const n of ['pointerup', 'pointercancel']) view.addEventListener(n, () => { drag = null; });
  const size = () => { const w = view.clientWidth || 1, h = view.clientHeight || 1; R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; new ResizeObserver(size).observe(view); size();
  const hero = () => ({ id: 7, name: pc.name, type: 'ally', hero: true, cls: pc.cls || '', race: pc.race || '', weapon: pc.heldWeapon || '', hp: 1, maxHp: 1, conditions: [], avatar: av });
  const dress = async () => {
    const n = ++want, f = new Figure(W, hero()); await f.ready; if (n !== want || dead) { f.dispose(); return; }
    f.ring.visible = false; if (fig) { S.remove(fig.root); fig.dispose(); } fig = f; S.add(f.root); f.update(0.016, time); wait.hidden = true; save.disabled = false;
  };
  const frame = now => {
    if (dead) return; requestAnimationFrame(frame); const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt; if (drag === null) { spin += spinV; spinV *= Math.exp(-dt * 5); }
    if (fig) { fig.yaw = fig.yawTo = spin; fig.update(dt, time); const big = fig.look.wings ? 1.25 : 1; reach = damp(reach, Math.max(fig.height * 1.42, 2.6) * big, 5, dt); }
    const t = Math.tan(cam.fov * Math.PI / 360), d = Math.max(reach / 2 / t, (fig && fig.look.wings ? 2.1 * fig.look.scale : reach * 0.475) / (t * cam.aspect)); cam.position.set(0, reach * 0.5, d); cam.lookAt(0, reach * 0.4, 0); R.render(S, cam);
  };
  // A head shot for the turn order, the map and the party list
  const face = () => {
    const y0 = fig.yaw; R.setPixelRatio(1); R.setSize(160, 160, false); shoot(R, S, fig, time); const o = document.createElement('canvas'); o.width = o.height = 128; o.getContext('2d').drawImage(cv, 0, 0, 128, 128); fig.yaw = fig.yawTo = y0; size(); return o.toDataURL('image/jpeg', 0.82);
  };

  // ── The choices ──
  const draw = keepScroll => {
    const at = opts.scrollTop; tabs.textContent = ''; opts.textContent = '';
    TABS.forEach((t, i) => { const b = el('', tabs, t[0], 'button'); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', i === tab); b.onclick = () => { tab = i; draw(); }; });
    TABS[tab][1].forEach(([k, label]) => {
      if (WHY[k] && WHY[k](av)) return; el('', opts, label, 'h3'); const row = el('cr-row', opts);
      A[k].forEach(([v, name]) => { const sw = name[0] === '#', b = el(sw ? 'cr-s' : 'cr-o', row, sw ? '' : name, 'button'); b.type = 'button'; if (sw) { b.style.background = name; b.setAttribute('aria-label', { s1: 'very light', s2: 'light', s3: 'tan', s4: 'olive', s5: 'brown', s6: 'dark brown', s7: 'deep brown' }[v] || v); } b.dataset.set = k + ':' + v; b.setAttribute('aria-pressed', av[k] === v); b.onclick = () => { av = Object.assign({}, av, { [k]: v }); dirty = true; draw(true); dress(); const same = opts.querySelector('[data-set="' + k + ':' + v + '"]'); if (same) same.focus({ preventScroll: true }); }; });
      if (k === 'hat' && av.body === 'hooded') el('', opts, 'The hood hides helmets and hats. Pick other clothes to wear one.', 'p'); if (k === 'shield' && /great|crossbow/.test(av.weapon)) el('', opts, 'That weapon takes both hands, so the shield is put away.', 'p');
    });
    if (WHY.hair(av) && tab === 2) el('', opts, 'Hair is for people. Your head already has its own.', 'p'); opts.scrollTop = keepScroll ? at : 0;
  };
  dice.onclick = () => { const r = k => { const l = A[k]; return l[Math.floor(Math.random() * l.length)][0]; }, maybe = (k, p) => Math.random() < p ? r(k) : A[k][0][0]; av = { body: r('body'), build: r('build'), head: maybe('head', 0.4), skin: r('skin'), hair: maybe('hair', 0.5), hairColor: r('hairColor'), beard: maybe('beard', 0.4), eyes: maybe('eyes', 0.3), ears: maybe('ears', 0.4), hat: maybe('hat', 0.6), outfit: r('outfit'), cape: maybe('cape', 0.4), weapon: r('weapon'), shield: maybe('shield', 0.4), horns: maybe('horns', 0.3), wings: maybe('wings', 0.3), tail: maybe('tail', 0.3) }; dirty = true; draw(true); dress(); };
  save.onclick = async () => { save.disabled = true; save.textContent = 'Saving'; await dress(); let shot = ''; try { shot = face(); } catch (e) { console.warn('face', e); } const ok = await onSave(av, shot); if (ok === false) { save.disabled = false; save.textContent = 'Save'; return; } close(); };
  draw(); shut.focus({ preventScroll: true });
  try { await loadClips(); await dress(); requestAnimationFrame(frame); } catch (e) { console.error(e); wait.hidden = false; wait.textContent = "Couldn't load. Check your connection and try again."; }
  return { close, get avatar() { return av; } };
}
