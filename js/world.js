// ============================================================
// EXPERIENCE — each hero has their own total (pc.xp)
// ============================================================


var LEVEL_XP = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
// A hero who was made at level 5, or levelled by milestone, starts from that level's minimum
function heroXP(pc) { return Math.max(parseInt(pc.xp) || 0, LEVEL_XP[Math.min(20, parseInt(pc.level) || 1) - 1]); }
function canLevelUp(pc) { return (parseInt(pc.level) || 1) < 20 && heroXP(pc) >= LEVEL_XP[parseInt(pc.level) || 1]; }
// Shared by whoever is here. `all`: the missing and the dead get their part too
function giveXP(total, why, all) {
  if (!party.length) { showToast('Add the heroes first, on the Party page', 'info'); return false; }
  var who = all ? party : hereHeroes(); if (!who.length) who = party; var each = Math.floor(total / who.length);
  who.forEach(function(pc) { pc.xp = heroXP(pc) + each; });
  xpLog.unshift({ creature: why, xp: total, time: new Date().toLocaleDateString() }); xpLog = xpLog.slice(0, 100);
  totalXP += total;
  var ready = party.filter(canLevelUp).map(function(p) { return p.name; });
  logCombat((who.length === party.length ? 'Everyone' : sayNames(who.map(function(p) { return p.name; }))) + (who.length > 1 && who.length < party.length ? ' earn ' : ' earns ') + each.toLocaleString() + ' XP for ' + why, 'round');
  showToast(each.toLocaleString() + ' XP each' + (ready.length ? '. ' + ready.join(', ') + ' can level up!' : ''), 'success');
  savePartyStorage(); renderParty(); renderXP(); renderCvLoot(); cvUpdateHeader();
  if (window.cloudSave) window.cloudSave();
  return true;
}
function addXP() {
  const why = document.getElementById('xp-creature').value.trim(), xp = parseInt(document.getElementById('xp-amount').value) || 0;
  if (xp <= 0) { fillIn(document.getElementById('xp-amount'), 'How much XP?'); return; }
  snapshotBeforeAction('giving XP');
  if (!giveXP(xp, why || 'a job well done')) return dropSnapshot();
  document.getElementById('xp-creature').value = ''; document.getElementById('xp-amount').value = '';
}


// ─── Auto-XP: enemies bank XP by CR when they die ────────────
// Standard 5e SRD "Experience Points by Challenge Rating".
var XP_BY_CR = {
  0: 10, 0.125: 25, 0.25: 50, 0.5: 100,
  1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900,
  9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000,
  16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000,
  22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000,
  28: 120000, 29: 135000, 30: 155000
};

function xpForCR(crValue) {
  if (XP_BY_CR[crValue] !== undefined) return XP_BY_CR[crValue];
  // Not an exact 5e CR — snap to the nearest table key.
  var keys = Object.keys(XP_BY_CR).map(parseFloat).sort(function(a, b) { return a - b; });
  var best = keys[0];
  for (var i = 0; i < keys.length; i++) {
    if (Math.abs(keys[i] - crValue) < Math.abs(best - crValue)) best = keys[i];
  }
  return XP_BY_CR[best];
}

// XP a combatant is worth. Uses declared CR; falls back to an HP estimate
// (matches cvCrNum in combat-view.js) when CR is unknown.
function combatantXP(c) {
  if (c.half) return 0; // the other half of a jelly: one creature, one reward
  var crNum = (typeof cvCrNum === 'function') ? cvCrNum(c) : (parseFloat(c.cr) || 1);
  return xpForCR(crNum);
}

// Called when an enemy dies (from combat-view.js). Banks XP into the pool.
// Called when an enemy dies (play.js). Waits in the Loot column until the DM hands it out.
function bankMonsterXP(c) {
  if (noXP) return;
  pendingXP.push({ creature: c.name || 'Enemy', xp: combatantXP(c), cr: c.cr });
  renderXP(); cvUpdateHeader();
  if (window.cloudSave) window.cloudSave();
}

function pendingXPTotal() {
  return pendingXP.reduce(function(n, e) { return n + (e.xp || 0); }, 0);
}

function xpWaiting() { return !noXP && pendingXP.length > 0; }
// The end of a chapter: everyone alive may go up one level, whatever their XP says. Each does it on their own phone
function levelEveryone() {
  var who = aliveHeroes().filter(function(pc) { return (parseInt(pc.level) || 1) < 20; }), now = who.filter(function(pc) { return !canLevelUp(pc); });
  if (!who.length) { showToast(party.length ? 'Nobody can go any higher' : 'Add the heroes first, on the Party page', 'info'); return; }
  if (!now.length) { showToast(sayNames(who.map(function(p) { return p.name; })) + (who.length > 1 ? ' still have' : ' still has') + ' a level to take first', 'info'); return; }
  snapshotBeforeAction('the new level');
  now.forEach(function(pc) { pc.xp = LEVEL_XP[parseInt(pc.level) || 1]; });
  var names = now.length === party.length && party.length > 1 ? 'Everyone' : sayNames(now.map(function(p) { return p.name; })), one = names === 'Everyone' || now.length === 1;
  logCombat(names + (one ? ' goes' : ' go') + ' up a level', 'round');
  showToast(names + (one ? ' goes' : ' go') + ' up a level. Each does it on their own phone, or you do it here.', 'success', 6000);
  renderXP(); renderParty(); savePartyStorage(); if (window.cloudSaveNow) window.cloudSaveNow();
}
function toggleXP() {
  noXP = !noXP; renderXP(); renderCvLoot(); cvUpdateHeader(); renderParty(); if (window.cloudSaveNow) window.cloudSaveNow();
  showToast(noXP ? 'No more XP. Press Everyone goes up a level when the story has earned it.' : 'Counting XP again. What they had is still there.', 'info', 5000);
}

// One button: move the whole pending pool into the session XP tracker,
// where renderXP splits it across the party automatically.
function xpButtons(total, small) {
  var here = hereHeroes(), rest = party.filter(function(p) { return here.indexOf(p) < 0; }); if (!here.length) { here = party; rest = []; }
  return '<button class="btn btn-gold' + (small || '') + '" onclick="awardPendingXP()">Give ' + (!here.length ? 'it out' : Math.floor(total / here.length).toLocaleString() + (rest.length ? ' to everyone here' : ' to each hero')) + '</button>' +
    (rest.length ? '<button class="btn btn-ghost' + (small || '') + '" onclick="awardPendingXP(true)">' + Math.floor(total / party.length).toLocaleString() + ' each, ' + esc(sayNames(rest.map(function(p) { return p.name; }))) + ' too</button>' : '');
}
function awardPendingXP(all) {
  if (!pendingXP.length) return;
  var count = {}; pendingXP.forEach(function(e) { var n = baseCreatureName(e.creature); count[n] = (count[n] || 0) + 1; });
  var why = Object.keys(count).map(function(n) { return count[n] > 1 ? count[n] + ' ' + manyOf(n) : n; }).join(', '), total = pendingXPTotal(), held = pendingXP;
  snapshotBeforeAction('giving XP');
  pendingXP = [];
  if (!giveXP(total, why, all)) { pendingXP = held; dropSnapshot(); }
}

function clearPendingXP() {
  snapshotBeforeAction('throwing XP away');
  pendingXP = []; renderXP(); renderCvLoot(); cvUpdateHeader();
  if (window.cloudSave) window.cloudSave();
}

function renderPendingXP() {
  var el = document.getElementById('xp-pending'), total = pendingXPTotal(); if (!el) return;
  el.innerHTML = !xpWaiting() ? '' : '<div class="panel"><div class="fold-row" style="align-items:center;"><div class="grow"><b>' + total.toLocaleString() + ' XP waiting</b><div class="dim">' + pendingXP.map(function(e) { return esc(e.creature); }).join(', ') + '</div></div>' +
    '<button class="btn btn-ghost" onclick="clearPendingXP()">Throw it away</button>' + xpButtons(total) + '</div></div>';
}

function renderXP() {
  renderPendingXP();
  const give = document.getElementById('xp-give'), way = document.getElementById('xp-way'), all = document.getElementById('level-all');
  if (give) give.hidden = noXP; if (all) all.hidden = !noXP;
  if (way) way.innerHTML = noXP ? 'This table goes up a level when the story says so. <button class="link" onclick="toggleXP()">Count XP instead</button>' : 'Every fight gives XP. <button class="link" onclick="toggleXP()">We don\'t count XP</button>';
  const log = document.getElementById('xp-kills-log'), list = document.getElementById('xp-player-list');
  if (!log || !list) return;
  log.innerHTML = xpLog.slice(0, 12).map(e => `<div class="item-row"><span class="grow">${esc(e.creature)}</span><span class="val">${(e.xp || 0).toLocaleString()} XP</span></div>`).join('');
  list.innerHTML = party.map(pc => {
    const lv = parseInt(pc.level) || 1, xp = heroXP(pc), from = LEVEL_XP[Math.min(lv, 20) - 1], to = LEVEL_XP[lv];
    return `<div class="quest"><div class="fold-row" style="align-items:center;"><h2 class="grow">${esc(pc.name)}</h2>${canLevelUp(pc) ? `<button class="btn btn-gold btn-sm" onclick="levelUp(${pc.id})">Take them to level ${lv + 1}</button>` : `<span class="dim">Level ${lv}</span>`}</div>
      ${noXP ? '' : (to ? `<div class="xp-bar-wrap"><div class="xp-bar-fill" style="width:${Math.min(100, (xp - from) / (to - from) * 100)}%"></div></div>` : '') + `<div class="dim">${xp.toLocaleString()} XP${to ? (xp >= to ? ', enough for level ' + (lv + 1) : ', ' + (to - xp).toLocaleString() + ' to go') : ''}</div>`}</div>`;
  }).join('') || '<div class="note">Add the heroes on the Party page and their XP shows here.</div>';
}

// CONDITION_INFO declared in data/conditions.js

document.addEventListener('mousemove', e => {
  try {
    const tip = document.getElementById('cond-tooltip');
    if (tip && tip.style.display === 'block') {
      tip.style.left = Math.min(e.clientX + 12, window.innerWidth - 280) + 'px';
      tip.style.top  = (e.clientY - 10 + window.scrollY) + 'px';
    }
  } catch(err) {}
});

// Initialize world
try { renderXP(); } catch(e) { console.warn("renderXP();", e); }
