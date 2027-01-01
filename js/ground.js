// ============================================================
// GROUND — who the slow ground (slowGround in walls.js) doesn't slow, and who can fly.
// Someone in the air goes over water, bushes, webs and other creatures, and doesn't fall with the bridge.
// ============================================================
function groundedNow(c) { return c.hp <= 0 || (c.conditions || []).some(function(x) { var e = CONDITION_EFFECTS[x] || {}; return x === 'Prone' || e.cantAct || e.speedZero; }); }
// Feet a turn through the air, 0 for those who can't: a stat block, a shape, the Fly spell, boots and brooms, a dragon sorcerer's wings
function flyFeet(c) {
  if (fx(c, 'drift')) return fx(c, 'drift').effects.drift;
  if (shapeFeet(c)) return shapeFeet(c);
  var pc = c.type === 'ally' ? heroOf(c) : null, sh = shapeOf(c), s = sh ? MONSTER_STATS[sh.name] : pc ? null : statsFor(c), m = /fly (\d+)/.exec(String(s && s.speed || '')), ft = m ? +m[1] : 0;
  if ((c.buffs || []).some(function(b) { return b.name === 'Flying'; })) ft = Math.max(ft, 60);
  if (pc && !sh) { onThem(pc).forEach(function(it) { ft = Math.max(ft, parseInt(it.fly, 10) || 0); }); if (classLv(pc, 'Sorcerer') >= 14 && /draco/i.test(subOf(pc, 'Sorcerer') || '')) ft = Math.max(ft, parseInt(pc.speed, 10) || 30); ft = Math.max(ft, pathWings(c, pc)); }
  return ft;
}
function fliesNow(c) { return !!c && !groundedNow(c) && flyFeet(c) > 0; }
// What costs them nothing extra. Goes to the phones as `ease`
function easeOf(c) {
  var out = {}, pc = c.type === 'ally' ? heroOf(c) : null, sh = shapeOf(c), s = sh ? MONSTER_STATS[sh.name] : statsFor(c), wild = pc && !sh;
  if (!slowRule || (c.buffs || []).some(function(b) { return b.name === 'Freedom of Movement'; }) || wild && onThem(pc).some(function(it) { return it.sure; })) out.all = 1;
  if (fliesNow(c)) out.air = 1; if (/swim/.test(String(s && s.speed || '')) || wild && onThem(pc).some(function(it) { return it.swim; })) out.water = 1;
  if (natural(c, 'Web Walker')) out.webs = 1; if (wild && (classLv(pc, 'Ranger') >= 8 || classLv(pc, 'Druid') >= 6 && /land/i.test(subOf(pc, 'Druid') || ''))) out.plants = 1;
  bodyEase(c, out);
  return Object.keys(out).length ? out : undefined;
}
function toggleSlow() {
  slowRule = !slowRule; try { localStorage.setItem('dm_slow', slowRule ? '1' : '0'); } catch (e) {}
  refreshStrictBtn(); showToast(slowRule ? 'Water, bushes and webs slow people down again.' : 'All ground is the same now.', 'info'); renderMap(); if (window.cloudSave) window.cloudSave();
}
