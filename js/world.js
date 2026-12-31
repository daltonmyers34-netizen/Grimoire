// ============================================================
// EXPERIENCE — each hero has their own total (pc.xp)
// ============================================================


var LEVEL_XP = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
// A hero who was made at level 5, or levelled by milestone, starts from that level's minimum
function heroXP(pc) { return Math.max(parseInt(pc.xp) || 0, LEVEL_XP[Math.min(20, parseInt(pc.level) || 1) - 1]); }
function canLevelUp(pc) { return (parseInt(pc.level) || 1) < 20 && heroXP(pc) >= LEVEL_XP[parseInt(pc.level) || 1]; }
function giveXP(total, why) {
  if (!party.length) { showToast('Add the heroes first, on the Party page', 'info'); return false; }
  var each = Math.floor(total / party.length);
  party.forEach(function(pc) { pc.xp = heroXP(pc) + each; });
  xpLog.unshift({ creature: why, xp: total, time: new Date().toLocaleDateString() }); xpLog = xpLog.slice(0, 100);
  totalXP += total;
  var ready = party.filter(canLevelUp).map(function(p) { return p.name; });
  logCombat('Everyone earns ' + each.toLocaleString() + ' XP for ' + why, 'round');
  showToast(each.toLocaleString() + ' XP each' + (ready.length ? '. ' + ready.join(', ') + ' can level up!' : ''), 'success');
  savePartyStorage(); renderParty(); renderXP(); renderCvLoot(); cvUpdateHeader();
  if (window.cloudSave) window.cloudSave();
  return true;
}
function addXP() {
  const why = document.getElementById('xp-creature').value.trim(), xp = parseInt(document.getElementById('xp-amount').value) || 0;
  if (xp <= 0) { document.getElementById('xp-amount').focus(); return; }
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
  pendingXP.push({ creature: c.name || 'Enemy', xp: combatantXP(c), cr: c.cr });
  renderXP(); cvUpdateHeader();
  if (window.cloudSave) window.cloudSave();
}

function pendingXPTotal() {
  return pendingXP.reduce(function(n, e) { return n + (e.xp || 0); }, 0);
}

// One button: move the whole pending pool into the session XP tracker,
// where renderXP splits it across the party automatically.
function awardPendingXP() {
  if (!pendingXP.length) return;
  var count = {}; pendingXP.forEach(function(e) { var n = baseCreatureName(e.creature); count[n] = (count[n] || 0) + 1; });
  var why = Object.keys(count).map(function(n) { return count[n] > 1 ? count[n] + ' ' + manyOf(n) : n; }).join(', '), total = pendingXPTotal(), held = pendingXP;
  snapshotBeforeAction('giving XP');
  pendingXP = [];
  if (!giveXP(total, why)) { pendingXP = held; dropSnapshot(); }
}

function clearPendingXP() {
  snapshotBeforeAction('throwing XP away');
  pendingXP = []; renderXP(); renderCvLoot(); cvUpdateHeader();
  if (window.cloudSave) window.cloudSave();
}

function renderPendingXP() {
  var el = document.getElementById('xp-pending'), total = pendingXPTotal(); if (!el) return;
  el.innerHTML = !pendingXP.length ? '' : '<div class="panel"><div class="fold-row" style="align-items:center;"><div class="grow"><b>' + total.toLocaleString() + ' XP waiting</b><div class="dim">' + pendingXP.map(function(e) { return esc(e.creature); }).join(', ') + '</div></div>' +
    '<button class="btn btn-ghost" onclick="clearPendingXP()">Throw it away</button><button class="btn btn-gold" onclick="awardPendingXP()">Give ' + (party.length ? Math.floor(total / party.length).toLocaleString() + ' to each hero' : 'it out') + '</button></div></div>';
}

function renderXP() {
  renderPendingXP();
  const log = document.getElementById('xp-kills-log'), list = document.getElementById('xp-player-list');
  if (!log || !list) return;
  log.innerHTML = xpLog.slice(0, 12).map(e => `<div class="item-row"><span class="grow">${esc(e.creature)}</span><span class="val">${(e.xp || 0).toLocaleString()} XP</span></div>`).join('');
  list.innerHTML = party.map(pc => {
    const lv = parseInt(pc.level) || 1, xp = heroXP(pc), from = LEVEL_XP[Math.min(lv, 20) - 1], to = LEVEL_XP[lv];
    return `<div class="quest"><div class="fold-row" style="align-items:center;"><h2 class="grow">${esc(pc.name)}</h2>${canLevelUp(pc) ? `<button class="btn btn-gold btn-sm" onclick="levelUp(${pc.id})">Take them to level ${lv + 1}</button>` : `<span class="dim">Level ${lv}</span>`}</div>
      ${to ? `<div class="xp-bar-wrap"><div class="xp-bar-fill" style="width:${Math.min(100, (xp - from) / (to - from) * 100)}%"></div></div>` : ''}<div class="dim">${xp.toLocaleString()} XP${to ? (xp >= to ? ', enough for level ' + (lv + 1) : ', ' + (to - xp).toLocaleString() + ' to go') : ''}</div></div>`;
  }).join('') || '<div class="note">Add the heroes on the Party page and their XP shows here.</div>';
}

// ============================================================
// WORLD TIME & WEATHER
// ============================================================
// worldTotalHours, worldSeason declared in app.js
// TIME_OF_DAY, MOON_PHASES, MOON_NAMES, SEASONS declared in data/weather.js

function updateWorldDisplay() {
  const s = document.getElementById('world-season');
  if (document.activeElement === s) { worldSeason = parseInt(s.value); if (window.cloudSave) window.cloudSave(); } else s.value = worldSeason;
  const day = Math.floor(worldTotalHours / 24), hour = worldTotalHours % 24;
  const tod = TIME_OF_DAY.find(t => hour >= t.hours[0] && hour < t.hours[1]) || TIME_OF_DAY[0];
  document.getElementById('world-time-display').textContent = `${tod.label}, ${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`;
  document.getElementById('world-date-display').textContent = `Day ${day + 1}, ${SEASONS[worldSeason].toLowerCase()}. ${MOON_NAMES[Math.floor((day % 30) / (30 / 8)) % 8].toLowerCase().replace(/^./, c => c.toUpperCase())} tonight.`;
}

function resetWorldTime() {
  if (!isSure('Go back to the morning of day 1?', 'Go back', function() { resetWorldTime(); })) return;
  worldTotalHours = 6;
  document.getElementById('world-season').value = 0;
  worldSeason = 0;
  updateWorldDisplay();
  if (window.cloudSave) window.cloudSave();
}

// WEATHER_TABLES declared in data/weather.js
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

// ============================================================
// TOP BAR SYNC
// ============================================================

// BUG FIX: Guard worldTotalHours from going negative
function advanceTime(hours) {
  worldTotalHours = Math.max(0, (worldTotalHours || 0) + hours);
  updateWorldDisplay();
  if (window.cloudSave) window.cloudSave();
}


let weatherNow = null; // saved with the campaign
function generateWeather() {
  const climate = document.getElementById('weather-climate').value, table = WEATHER_TABLES[climate], old = weatherNow && weatherNow.desc;
  let w; do w = table[Math.floor(Math.random() * table.length)]; while (table.length > 1 && w.desc === old);
  weatherNow = { climate, desc: w.desc, wind: w.wind, visibility: w.visibility, effects: w.effects || '', tempF: w.temp[0] + Math.floor(Math.random() * (w.temp[1] - w.temp[0] + 1)) };
  renderWeather();
  if (window.cloudSave) window.cloudSave();
}
function renderWeather() {
  const w = weatherNow, low = t => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
  document.getElementById('weather-desc').textContent = w ? low(w.desc) : 'No weather yet';
  document.getElementById('weather-temp').textContent = w ? `${w.tempF}°F, ${Math.round((w.tempF - 32) * 5 / 9)}°C. ${low(w.wind)}.` : 'Pick where they are and roll some.';
  document.getElementById('weather-effects').textContent = w ? [w.visibility, w.effects].filter(Boolean).join(' ') : '';
  if (w) document.getElementById('weather-climate').value = w.climate;
}

// Initialize world
try { updateWorldDisplay(); } catch(e) { console.warn("updateWorldDisplay();", e); }
try { renderXP(); } catch(e) { console.warn("renderXP();", e); }
try { renderWeather(); } catch(e) { console.warn(e); }
