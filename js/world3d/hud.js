// What the players read from the sofa. Plain DOM, so text stays sharp.
import { T, clamp } from './kit.js';
const el = (cls, parent, html) => { const d = document.createElement('div'); d.className = cls; if (html !== undefined) d.textContent = html; if (parent) parent.appendChild(d); return d; };
const state = f => { const p = f.frac(); return f.c.hp <= 0 ? 'down' : p > 0.75 ? 'ok' : p > 0.5 ? 'hurt' : p > 0.25 ? 'bloody' : 'dire'; };
const WORDS = { ok: 'Unhurt', hurt: 'Wounded', bloody: 'Bloodied', dire: 'Barely standing', down: 'Down' };
export class Hud {
  constructor(root) {
    this.root = root; root.innerHTML = ''; this.bars = [el('w-bar top', root), el('w-bar bottom', root)]; this.layer = el('w-labels', root); this.ribbon = el('w-ribbon', root); this.turn = el('w-turn', root); this.party = el('w-party', root); this.card = el('w-card', root); this.card.setAttribute('role', 'status'); this.vig = el('w-pain', root); this.labels = new Map(); this.faces = new Map(); this.v = new T.Vector3(); this.key = ''; this.queue = 0;
  }
  grief(on) { document.body.classList.toggle('grief', on); clearTimeout(this.grieving); if (on) this.grieving = setTimeout(() => this.grief(false), 6600); }
  letterbox(on, alone) { this.root.classList.toggle('cine', on); this.root.classList.toggle('alone', !!alone); }
  title(big, small, secs = 3.4, cls = '') { this.card.className = 'w-card ' + cls; this.card.innerHTML = ''; if (small) el('small', this.card, small); el('big', this.card, big); void this.card.offsetWidth; this.card.classList.add('on'); clearTimeout(this.queue); this.queue = setTimeout(() => this.card.classList.remove('on'), secs * 1000); }
  // "Last time", read out loud: the lines come up at about the speed of a voice
  tell(t) {
    const was = this.told; this.root.classList.toggle('telling', !!t); if (!t) { this.told = null; return; } if (was && was.id === t.id && was.text === t.text && was.pic === t.pic) return; this.told = t;
    if (this.story) this.story.classList.remove('paper', 'who', 'pic'); if (t.paper) return this.paper(t); if (t.who) return this.who(t);
    const p = this.story || (this.story = el('w-tell', this.root)), still = was && was.id === t.id; let at = 1.2; p.innerHTML = ''; p.style.fontSize = t.text.length < 420 ? '2.5em' : t.text.length < 850 ? '2em' : '1.55em';
    t.text.split(/\n+/).forEach(par => { const d = el('', p); (par.match(/[^.!?]+[.!?]*[”"']*\s*/g) || [par]).forEach(s => { const x = document.createElement('span'); x.textContent = s; if (!still) x.style.animationDelay = at.toFixed(1) + 's'; else x.style.animation = 'none'; at += s.split(/\s+/).length / 3 + 0.35; d.appendChild(x); }); });
  }
  // Everyone is rolling initiative: the numbers land up here as they come in
  rolls(list) {
    this.root.classList.toggle('rolling', !!list); if (!list) { this.rolled = null; return; } const key = JSON.stringify(list); if (key === this.rolled) return; const was = this.rolled ? JSON.parse(this.rolled) : []; this.rolled = key;
    const p = this.rollBox || (this.rollBox = el('w-rolls', this.root)); p.innerHTML = ''; el('big', p, list[0] && list[0].of || 'Roll for initiative'); const row = el('row', p);
    list.forEach(h => { const d = el('one', row), pic = el('pic', d), src = h.portrait || this.faces.get(h.id), before = was.find(o => o.name === h.name); if (src) pic.style.backgroundImage = 'url("' + src + '")'; else pic.textContent = h.name[0]; const has = h.total !== null; el('num' + (has && !(before && before.total !== null) ? ' in' : '') + (h.made === null ? '' : h.made ? ' made' : ' short'), d, has ? String(h.total) : ''); el('n', d, h.name); });
  }
  // A handout, held up for everybody: the picture, the words, or both side by side
  paper(t) {
    const p = this.story || (this.story = el('w-tell', this.root)); p.classList.add('paper'); p.innerHTML = ''; p.style.fontSize = '';
    if (t.pic) { const i = document.createElement('img'); i.alt = ''; i.src = t.pic; p.appendChild(i); }
    if (t.text) { const s = el('w-sheet' + (t.text.length > 800 && !t.pic ? ' long' : ''), p, t.text); let k = 2; do { s.style.fontSize = k + 'em'; k -= 0.1; } while (k > 0.6 && (s.scrollHeight > s.clientHeight + 2 || s.scrollWidth > s.clientWidth + 2)); }
  }
  // Somebody new: the figure itself is drawn by World.meet, the words stand beside it
  who(t) {
    const p = this.story || (this.story = el('w-tell', this.root)); p.classList.add('who'); p.innerHTML = ''; p.style.fontSize = '';
    if (t.pic) { p.classList.add('pic'); const i = document.createElement('img'); i.alt = ''; i.src = t.pic; p.appendChild(i); }
    const d = el('words', p); el('nm', d, t.name); if (t.as) el('as', d, t.as); if (t.text) el('txt', d, t.text);
  }
  face(id, url) { this.faces.set(id, url); this.key = ''; }
  chip(f, active) {
    const d = el('w-chip ' + (f.c.type === 'enemy' ? 'foe' : f.c.type === 'ally' ? 'ally' : 'other') + (active ? ' on' : '') + (f.isDown() ? ' down' : '')), pic = el('pic', d), src = f.c.portrait || this.faces.get(f.id); if (src) pic.style.backgroundImage = 'url("' + src + '")'; else pic.textContent = f.c.name.slice(0, 1); if (active) el('nm', d, f.c.name); return d;
  }
  sync(snap, figs) {
    const act = figs.get(snap.turnId), key = JSON.stringify([snap.active, snap.round, snap.turnId, snap.creatures.map(c => [c.id, c.name, c.hp, c.maxHp, c.conditions, c.isDead, !!c.portrait, c.deathSuccess, c.deathFail]), this.faces.size]);
    if (key === this.key) return; this.key = key;
    this.ribbon.innerHTML = ''; this.turn.classList.toggle('on', !!snap.active);
    if (snap.active) { el('rd', this.ribbon, 'Round ' + (snap.round || 1)); const i = Math.max(0, snap.creatures.findIndex(c => c.id === snap.turnId)), n = snap.creatures.length; const order = snap.creatures.map((_, k) => snap.creatures[(i + k) % n]).filter(c => figs.has(c.id) && !(c.type === 'enemy' && c.hp <= 0)).slice(0, 9); order.forEach((c, k) => this.ribbon.appendChild(this.chip(figs.get(c.id), k === 0 && c.id === snap.turnId))); }
    if (snap.turnId !== this.last || !snap.active) { this.last = snap.turnId; this.turn.classList.remove('in'); void this.turn.offsetWidth; this.turn.classList.add('in'); }
    this.turn.innerHTML = '';
    if (snap.active) { const foe = act && act.c.type === 'enemy'; this.turn.classList.toggle('foe', !!foe); el('who', this.turn, act ? act.c.name : 'Something stirs'); const sub = act ? (act.c.hero && act.c.look) || [act.c.race, act.c.cls].filter(Boolean).join(' ') : ''; const line = el('sub', this.turn); if (sub) el('cls', line, sub); if (act) { if (!foe && act.c.maxHp) el('hp ' + state(act), line, act.c.hp + ' / ' + act.c.maxHp + ' HP'); else if (!act.has('Mist')) el('hp ' + state(act), line, WORDS[state(act)]); (act.c.conditions || []).forEach(c => el('cond', line, c)); } }
    this.party.innerHTML = ''; const heroes = snap.creatures.filter(c => c.type === 'ally' && figs.has(c.id)); this.party.classList.toggle('on', heroes.length > 0);
    heroes.slice(0, 7).forEach(c => { const f = figs.get(c.id), d = el('hero ' + state(f) + (c.id === snap.turnId ? ' now' : ''), this.party); el('n', d, c.name); el('h', d, c.isDead ? 'Dead' : c.hp <= 0 && c.conditions.includes('Stable') ? 'Stable' : c.hp <= 0 ? '●'.repeat(c.deathSuccess || 0) + '○'.repeat(3 - (c.deathSuccess || 0)) + '  ' + '●'.repeat(c.deathFail || 0) + '○'.repeat(3 - (c.deathFail || 0)) : c.hp + ' / ' + c.maxHp + (c.tempHp ? ' +' + c.tempHp : '')); const b = el('bar', d); const i = el('fill', b); i.style.width = f.frac() * 100 + '%'; });
    figs.forEach((f, id) => { let L = this.labels.get(id); if (!L) { L = el('w-label', this.layer); this.labels.set(id, L); } L.innerHTML = ''; L.className = 'w-label ' + (f.c.type === 'enemy' ? 'foe' : 'ally') + ' ' + state(f); el('n', L, f.c.name); if (f.c.conditions && f.c.conditions.length) el('c', L, f.c.conditions.slice(0, 3).join(' · ')); const b = el('bar', L); el('fill', b).style.width = f.frac() * 100 + '%'; });
    this.labels.forEach((L, id) => { if (!figs.has(id)) { L.remove(); this.labels.delete(id); } });
    const worst = heroes.filter(c => c.hp <= 0 && !c.isDead).length; this.vig.style.opacity = worst ? 0.55 : 0;
  }
  float(f, text, cls) { const d = el('w-float ' + (cls || ''), this.layer, text); const p = f.center(new T.Vector3()); p.y += f.height * 0.6; this.project(p, d); d.style.setProperty('--x', (Math.random() - 0.5) * 40 + 'px'); setTimeout(() => d.remove(), 1900); }
  project(p, d) { this.v.copy(p).project(this.camera); const on = this.v.z < 1 && Math.abs(this.v.x) < 1.15 && Math.abs(this.v.y) < 1.2; d.style.transform = 'translate(' + ((this.v.x * 0.5 + 0.5) * this.w).toFixed(1) + 'px,' + ((-this.v.y * 0.5 + 0.5) * this.h).toFixed(1) + 'px)'; return on; }
  place(figs, dt) {
    const pos = []; const p = new T.Vector3();
    figs.forEach((f, id) => { const L = this.labels.get(id); if (!L || !f.model) return; p.copy(f.root.position); p.y += (f.isDown() ? 0.9 : f.has('Prone') ? 1.0 : f.height * 1.12) + 0.25; const on = this.project(p, L); const d = this.camera.position.distanceTo(p); L.style.opacity = on && f.mode !== 'fall' ? clamp(1.5 - d / Math.max(46, (this.far || 0) * 1.7), 0, 1) : 0; pos.push([L, (this.v.x * 0.5 + 0.5) * this.w, (-this.v.y * 0.5 + 0.5) * this.h, d]); });
    // Names never sit on top of each other: nearer keeps its place, farther steps up
    pos.sort((a, b) => a[3] - b[3]); const rowH = this.h * 0.034, done = []; pos.forEach(o => { let y = Math.max(o[2], this.h * (this.ribbon.childElementCount ? 0.19 : 0.06)), tries = 0; while (tries++ < 6 && done.some(q => Math.abs(q[0] - o[1]) < this.w * 0.075 && Math.abs(q[1] - y) < rowH)) y -= rowH; done.push([o[1], y]); o[0].style.transform = 'translate(' + o[1].toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; });
  }
}
