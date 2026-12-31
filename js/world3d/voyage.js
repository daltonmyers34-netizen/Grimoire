// The party travels: the world map fills the screen, a line draws itself from where they were
// to where they arrive, the days count up. If something happens on the way it stops halfway, and goes on later. Everything on screen is plain HTML over the 3D view.
const wait = ms => new Promise(r => setTimeout(r, ms)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), NS = 'http://www.w3.org/2000/svg';
const size = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = no; i.src = src; });
// A gentle bend, for a picture we know nothing about
const bend = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], m = [(a[0] + b[0]) / 2 - dy * 0.14, (a[1] + b[1]) / 2 + dx * 0.14], out = []; for (let i = 0; i <= 24; i++) { const t = i / 24, u = 1 - t; out.push([u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1]]); } return out; };
const smooth = p => { let d = 'M' + p[0].join(' '); for (let i = 1; i < p.length - 1; i++) d += 'Q' + p[i].join(' ') + ' ' + (p[i][0] + p[i + 1][0]) / 2 + ' ' + (p[i][1] + p[i + 1][1]) / 2; return d + 'L' + p[p.length - 1].join(' '); };

// Paint the world while nobody is waiting for it
let warmed = 0;
export function warmWorld(w) { if (!w || !w.seed || warmed === w.seed) return; warmed = w.seed; (window.requestIdleCallback || setTimeout)(() => window.worldPicture(w), { timeout: 8000 }); }

export async function voyage(root, w, t) {
  root.querySelectorAll('.w-voyage').forEach(e => e.remove());
  const box = document.createElement('div'); box.className = 'w-voyage'; box.trip = t.id; root.appendChild(box); void box.offsetWidth; box.classList.add('on'); await wait(700);
  try {
    const src = window.worldPicture(w), pic = await size(src), W = root.clientWidth, H = root.clientHeight;
    // The way there, in the picture's own pixels
    const a = [t.from.x / 100 * pic.w, t.from.y / 100 * pic.h], b = [t.to.x / 100 * pic.w, t.to.y / 100 * pic.h], way = !w.image && window.worldRoute(window.planWorld(w.seed), a, b) || bend(a, b);
    // Close enough to see both ends, never so close that the picture falls apart
    const xs = way.map(p => p[0]), ys = way.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const dx = Math.max(1, x1 - x0), dy = Math.max(1, y1 - y0), fill = Math.max(W / pic.w, H / pic.h), all = Math.min(fill, Math.max(Math.min(W / pic.w, H / pic.h), Math.min(W * 0.62 / dx, H * 0.66 / dy))); // an upright phone: the whole way matters more than a full screen
    const k = clamp(Math.min(W * 0.56 / dx, H * 0.46 / dy), all, Math.max(all, Math.min(2.4, all * 2.6)));
    const put = (mid, len, screen) => len * k <= screen ? (screen - len * k) / 2 : clamp(screen / 2 - mid * k, screen - len * k, 0), left = put((x0 + x1) / 2, pic.w, W), top = put((y0 + y1) / 2, pic.h, H);
    const map = document.createElement('div'); map.className = 'w-land'; map.style.cssText = 'width:' + pic.w * k + 'px;height:' + pic.h * k + 'px;left:' + left + 'px;top:' + top + 'px;transform-origin:' + (W / 2 - left) + 'px ' + (H / 2 - top) + 'px';
    map.innerHTML = '<img alt="" src="' + src + '">' + window.worldPins(Object.assign({}, w, { party: t.from })); box.appendChild(map);
    const svg = document.createElementNS(NS, 'svg'), d = smooth(way.map(p => [p[0] * k, p[1] * k])), line = Math.max(3, H / 190); svg.innerHTML = '<mask id="w-way" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"><path d="' + d + '" fill="none" stroke="#fff" stroke-width="' + line * 4 + '"/></mask><g mask="url(#w-way)" fill="none" stroke-linecap="round"><path d="' + d + '" stroke="#f4e6c4" stroke-width="' + line * 2.3 + '" opacity=".75"/><path d="' + d + '" stroke="#8f2b20" stroke-width="' + line + '" stroke-dasharray="' + line * 2.4 + ' ' + line * 2.6 + '"/></g>'; map.insertBefore(svg, map.children[1]);
    const cover = svg.querySelector('mask path'), len = cover.getTotalLength(), flag = map.querySelector('.pin-party'), say = document.createElement('div'); say.className = 'w-days'; box.appendChild(say);
    cover.style.strokeDasharray = len + ' ' + len; cover.style.strokeDashoffset = len;
    const days = Math.floor((t.mins || 0) / 1440), full = clamp(2.6 + len / Math.max(W, H) * 3 + days * 0.25, 3, 6.5), secs = t.leg ? full * 0.65 : full; map.classList.add('on'); map.style.transition = 'opacity .7s, transform ' + (secs + 4) + 's linear'; map.style.transform = 'scale(1.05)';
    const go = (a0, a1, start) => new Promise(done => { const step = now => {
      if (!box.isConnected) return done(); const f = clamp((now - start) / secs / 1000, 0, 1), e = a0 + (a1 - a0) * (f < 0.5 ? 2 * f * f : 1 - 2 * (1 - f) * (1 - f)), p = cover.getPointAtLength(len * e);
      cover.style.strokeDashoffset = len * (1 - e); flag.style.left = p.x + 'px'; flag.style.top = p.y + 'px'; if (days && now > start) { const s = 'Day ' + Math.min(days, 1 + Math.floor(e * days)); if (say.textContent !== s) say.textContent = s; }
      if (f < 1) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); });
    await go(t.leg === 2 ? 0.52 : 0, t.leg === 1 ? 0.52 : 1, performance.now() + 900);
    // Something is in the way: the flag waits here until the DM goes on (or it comes to blows)
    if (t.leg === 1) { while (box.isConnected && box.next === undefined) await wait(150); if (box.next && box.next.leg === 2) await go(0.52, 1, performance.now()); }
    if (t.name && (t.leg !== 1 || box.next)) { say.textContent = ''; const n = document.createElement('div'); n.className = 'nm'; n.textContent = t.name; say.appendChild(n); const s = days ? (days > 1 ? days + ' days on the road' : 'A day on the road') : t.mins >= 360 ? 'Half a day on the road' : ''; if (s) { const l = document.createElement('div'); l.textContent = s; say.appendChild(l); } say.classList.add('there'); }
    if (t.leg !== 1 || box.next) await wait(2600);
  } catch (e) { console.warn('The journey', e); }
  box.classList.remove('on'); await wait(1000); box.remove();
}
