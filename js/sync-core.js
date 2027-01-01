// ============================================================
// SYNC CORE — the pure logic behind cloud sync, kept out of the
// Firebase module so it can be tested without Firebase.
//   • mergeCampaign      three-way merge between two devices
//   • looksWiped         refuses to save an empty campaign over a real one
//   • projectForPlayers  the ONLY thing phones and the TV ever receive
//   • sanitizeRequest    cleans everything a phone sends before it is used
// ============================================================

// ── Which top-level parts of the campaign changed since `baseJson`? ──
// Firestore hands maps back with their keys in a different order, so compare
// with sorted keys or everything would always look changed.
function stableJson(v) {
  if (v === null || typeof v !== 'object') return v === undefined ? 'null' : JSON.stringify(v);
  if (typeof v.toJSON === 'function') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stableJson).join(',') + ']';
  return '{' + Object.keys(v).filter(function(k) { return v[k] !== undefined; }).sort()
    .map(function(k) { return JSON.stringify(k) + ':' + stableJson(v[k]); }).join(',') + '}';
}
function campaignParts(state) {
  var out = {};
  Object.keys(state || {}).forEach(function(k) {
    if (k === 'savedAt' || k === 'version' || state[k] === undefined) return;
    out[k] = stableJson(state[k]);
  });
  return out;
}
function changedParts(baseParts, nowParts) {
  return Object.keys(nowParts).filter(function(k) { return baseParts[k] !== nowParts[k]; });
}

// Another device saved. Keep whatever THIS device changed since the last sync,
// take the other device's version of everything else. Combat fields travel
// together so a turn index can never be paired with someone else's roster.
var COMBAT_PARTS = ['combatants', 'currentTurn', 'currentRound', 'combatActive'];
function mergeCampaign(baseParts, localState, remoteState) {
  var local = campaignParts(localState);
  var mine = changedParts(baseParts, local);
  if (mine.some(function(k) { return COMBAT_PARTS.indexOf(k) >= 0; })) {
    COMBAT_PARTS.forEach(function(k) { if (mine.indexOf(k) < 0) mine.push(k); });
  }
  var merged = Object.assign({}, remoteState);
  mine.forEach(function(k) { if (localState[k] !== undefined) merged[k] = localState[k]; });
  return { state: merged, keptLocal: mine };
}

// How much campaign is in here? Used to stop an empty page wiping a real save.
function campaignWeight(s) {
  s = s || {};
  var notes = s.notes || {};
  return (s.party || []).length * 5 + (s.quests || []).length + (s.savedMaps || []).length +
    (s.combatants || []).length + (s.partyInventory || []).length + (s.savedEncounters || []).length + ((s.tonight && s.tonight.list) || []).length +
    ((notes.session || '') + (notes.plot || '')).length / 200;
}
function looksWiped(baseState, nowState) {
  return campaignWeight(baseState) >= 5 && campaignWeight(nowState) < 1;
}

// ── What players are allowed to know ─────────────────────────
// Phones and the TV get this and nothing else. Hidden creatures are not in it
// at all, so there is nothing to find in the browser's developer tools.
function fogHides(ms, id) {
  if (!ms || !ms.fog || !ms.fog.length || !ms.tokens) return false;
  var p = ms.tokens[id];
  return !!p && ms.fog.indexOf(p.x + ',' + p.y) >= 0;
}
function hpBandPct(c) {
  if (c.hp <= 0) return 0;
  var p = c.hp / (c.maxHp || 1);
  return p >= 1 ? 100 : p > 0.75 ? 85 : p > 0.5 ? 60 : p > 0.25 ? 35 : 12;
}
// Who sees through fog and darkness only matters (and only shows) while there is some
function inMurk() { return typeof keenOf === 'function' && (mapState.props || []).some(function(p) { return p.kind === 'aoe' && MURK.test(p.spell || ''); }); }
// One of the DM's own people (js/met.js) has the same face on the table as on the phones
function withFace(out, c) {
  var one = typeof folkOf === 'function' && folkOf(c); if (!one) return out; if (one.met) out.who = one.id;
  if (!out.look && !one.own && (one.met || one.look)) out.avatar = folkLook(one); return out;
}
function publicCombatant(c) {
  if (c.type === 'ally') {
    var ally = Object.assign({}, c); if (typeof plainToSee === 'function') ally.seen = plainToSee(c); if (typeof silenced === 'function' && silenced(c)) ally.mute = whyMute(c).replace(/^Nothing happens\. /, '');
    delete ally.dropLoot; delete ally.xpBanked;
    if (typeof tableDice === 'function' && tableDice(c).length) ally.dice = tableDice(c); // Bless, a bard's die: rolled by hand
    var sh = shapeOf(c); if (sh) { ally.own = { hp: c.hp, maxHp: c.maxHp }; ally.hp = sh.hp; ally.maxHp = sh.maxHp; ally.look = sh.name; }
    // How far they can really go this turn (boots, haste, exhaustion, Dash), so the phone never guesses
    var scare = hasCond(c, 'Frightened') && scaredOf(c), run = mustRun(c); if (hasCond(c, 'Frightened') && !seesFear(c)) ally.calmed = true; else if (scare && mapState.tokens[scare.id] && !isSecret(scare, mapState)) ally.scare = { x: mapState.tokens[scare.id].x, y: mapState.tokens[scare.id].y, name: scare.name };
    if (run) ally.run = run.why + '. Your turn goes to getting away' + (run.from ? ' from ' + run.from.name : '') + ', so Dash if you can.';
    var leech = typeof clingersOn === 'function' && clingersOn(c)[0]; if (leech) ally.leech = { name: leech.name, easy: !!leech.cling.easy };
    if (whoWalks(c).nimble) ally.nimble = true; ally.ease = easeOf(c); if (c.owner && natural(c, 'Pack Tactics')) ally.pack = true; if (inMurk()) ally.keen = keenOf(c);
    if (heroOf(c)) { var ed = pathEdgesFor(c); if (Object.keys(ed).length) ally.edges = ed; if (fx(c, 'hexCurse')) ally.crit19 = fx(c, 'hexCurse').effects.hexCurse; }
    if (typeof combatantSpeedFt === 'function') try { ally.speedNow = combatantSpeedFt(c, c.owner ? parseInt(c.speed, 10) || 30 : heroBaseSpeed(c)) * dashFactor(c); } catch (e) {}
    return withFace(ally, c);
  }
  if (c.mask) c = Object.assign({}, c, { allKnown: false, typeKnown: false, acKnown: false, defsKnown: false, hideKnown: false, knownDefs: [], resist: [], immune: [], vuln: [] }); // nothing that gives it away (js/disguise.js)
  var full = !!c.allKnown; if (c.shape) c = Object.assign({}, c, { hp: c.shape.hp, maxHp: c.shape.maxHp });
  var out = {
    flung: c.flung || 0, blinked: c.blinked || 0, keen: inMurk() ? keenOf(c) : undefined, seen: typeof plainToSee === 'function' ? plainToSee(c) : undefined,
    id: c.id, name: c.name, type: c.type, init: c.init,
    hp: full ? c.hp : hpBandPct(c), maxHp: full ? c.maxHp : 100,
    conditions: (c.conditions || []).slice(),
    concentrating: c.concentrating ? (full ? c.concentrating : true) : undefined,
    isDead: c.isDead, allKnown: c.allKnown, typeKnown: c.typeKnown, acKnown: c.acKnown,
    defsKnown: c.defsKnown, knownDefs: (c.knownDefs || []).slice(), owner: c.owner, size: c.size, look: c.look, mire: c.mire || undefined
  };
  if (typeof hideOf === 'function' && (c.hideKnown || c.defsKnown || full)) { var h = hideOf(c); if (h) out.hide = h.cut; }
  if (typeof blurs === 'function' && blurs(c)) out.blurs = blurs(c); if (typeof fx === 'function' && fx(c, 'lit')) out.lit = fx(c, 'lit').name; if (c.hp < c.maxHp) out.hurt = 1;
  withFace(out, c);
  if (c.tempHp > 0) out.tempHp = full ? c.tempHp : 10;
  if (c.acKnown || full) out.ac = acNow(c);
  if (c.typeKnown || full) out.creatureType = c.creatureType;
  ['resist', 'immune', 'vuln'].forEach(function(k) {
    out[k] = (c.defsKnown || full) ? (c[k] || []).slice()
      : (c[k] || []).filter(function(t) { return (c.knownDefs || []).indexOf(t) >= 0; });
  });
  return out;
}
function isSecret(c, ms) {
  return !!c.hidden || (c.type !== 'ally' && fogHides(ms, c.id));
}
function projectForPlayers(state) {
  var ms = state.mapState || null;
  var all = state.combatants || [];
  var cur = all[state.currentTurn];
  var visible = all.filter(function(c) { return !isSecret(c, ms); });
  var out = {
    combatants: visible.map(publicCombatant),
    currentTurn: cur ? visible.indexOf(cur) : -1,
    mapState: null
  };
  if (ms && !ms.hiddenFromPlayers) {
    var secret = {};
    all.forEach(function(c) { if (isSecret(c, ms)) secret[c.id] = 1; });
    var tokens = {};
    Object.keys(ms.tokens || {}).forEach(function(id) { if (!secret[id]) tokens[id] = ms.tokens[id]; });
    var fogged = {};
    (ms.fog || []).forEach(function(k) { fogged[k] = 1; });
    var sham = (ms.props || []).filter(function(p) { return p.secret && thingKind(p) === 'door'; }).map(function(p) { return p.x + ',' + p.y; }); // a secret door is just more wall
    out.mapState = Object.assign({}, ms, {
      sceneId: undefined, tokens: tokens, walls: (ms.walls || []).concat(sham),
      props: (ms.props || []).filter(function(p) { return !p.secret && (p.kind === 'aoe' || !fogged[Math.floor(p.x) + ',' + Math.floor(p.y)]); })
        .map(function(p) {
          if (p.loot || p.gp || p.mimic) { p = Object.assign({}, p); delete p.loot; delete p.gp; delete p.mimic; } if (thingKind(p) === 'trap') p = { id: p.id, x: p.x, y: p.y, icon: 'trap', size: p.size, done: p.done, name: (TRAPS[p.kind] || TRAPS.darts).name };
          if (p.locked) { p = Object.assign({}, p, { locked: !!p.tried }); if (!p.tried) delete p.locked; } if (p.kind === 'aoe') { p = Object.assign({}, p); delete p.z; delete p.left; } return p.hold ? Object.assign({}, p, { hold: true }) : p; }) // who is keeping it up is the DM's business
    });
  }
  return out;
}
// The world map without the places players haven't found, or the DM's links
function publicWorld(w) {
  if (!w || !(w.image || w.seed)) return null; var party = w.party || null;
  return { image: w.image || null, seed: w.seed || null, name: w.name || '', party: party, pins: (w.pins || []).filter(function(p) { return !p.hidden; }).map(function(p) { return { id: p.id, name: p.name, kind: p.kind, x: p.x, y: p.y, note: p.note || '' }; }) };
}
// A character as the table may see it, with attacks already worked out by the
// DM's rules engine so the phone never has to redo (and get wrong) the maths.
function publicCharacter(pc) {
  var out = Object.assign({}, pc);
  if (typeof effectiveActions === 'function') {
    try { out.computedActions = effectiveActions(pc); out.inBag = bagWeapons(pc); } catch (e) {}
  }
  if (!out.portrait && pc.avatarFace) out.portrait = pc.avatarFace; // no photo? their designed face
  delete out.avatarFace; delete out.faceKey; if (pc.pets) out.pets = pc.pets.map(function(p) { return { id: p.id, name: p.name, base: p.base || '', hp: p.hp, maxHp: p.maxHp, home: !!p.home, dead: !!p.dead }; });
  if (pc.dead) try { out.dead = deadForPlayers(pc); } catch (e) {}
  if (pc.marks && pc.marks.cut) out.maxhp = Math.max(1, (pc.maxhp || 1) - pc.marks.cut);
  if (typeof spellCost === 'function') {
    out.spells = heroSpells(pc).map(function(s) { s = castReady(pc, s); var k = spellCost(s); if (k !== 'action') s.cost = k; if (asRitual(pc, s)) s.ritual = true; return s; });
    if (pc.shape) out.spells = out.spells.filter(function(s) { var c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }); return c && keptSpell(c, s.name); }); // no casting on four legs
    out.cunning = hasCunningAction(pc); out.quick = combatants.some(function(x) { return x.type === 'ally' && x.name === pc.name && (!!fx(x, 'quick') || spirit(x, 'eagle')); });
  }
  if (typeof checkBonusFor === 'function') try { out.sheet = heroNumbers(pc); } catch (e) {}
  if (typeof itemLine === 'function') out.inventory = (pc.inventory || []).map(function(i) {
    return Object.assign({}, i, { odd: i.truly ? true : undefined, line: itemLine(i), worth: pileValue(i), spot: equipGroupFor(i), kit: (gearOf(i) || {}).kit ? true : undefined });
  });
  return out;
}
// Every number on the character sheet, with gear and spells counted in. The phone only shows these.
function heroNumbers(pc) {
  var c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }) || { name: pc.name, conditions: [] };
  var lv = parseInt(pc.level, 10) || 1, n = { score: {}, check: {}, save: {}, prof: getProfBonus(lv), saveProf: saveProfs(pc), edge: {} };
  Object.keys(ABILITY).forEach(function(k) { n.score[k] = effectiveAbility(pc, k); n.check[k] = checkBonusFor(c, k); n.save[k] = saveBonusFor(c, k); });
  Object.keys(SKILL_ABILITY).forEach(function(k) { n.check[k] = checkBonusFor(c, k); });
  Object.keys(n.check).concat(Object.keys(ABILITY).map(function(k) { return 'save:' + k; })).forEach(function(k) { var e = edgeOn(c, k); if (e.why) n.edge[k] = e; });
  if (raceTraits(pc).indexOf('Lucky') >= 0) n.lucky = true; if (knows(pc, 'Reliable Talent')) n.sure = Object.keys(SKILL_ABILITY).filter(function(k) { return skillRank(pc, k); });
  ['str', 'cha'].concat(Object.keys(SKILL_ABILITY)).forEach(function(k) { var m = mightFloor(pc, k); if (m) (n.least = n.least || {})[k] = m; });
  n.ac = effectiveAC(pc) + conditionACMod(c);
  n.speed = combatantSpeedFt(c, heroBaseSpeed(pc));
  n.tired = exhaustionLevel(c); if (lockBonus(c) !== null) n.pick = lockBonus(c); if (knows(pc, 'Fast Hands')) n.hands = 1;
  n.init = heroInitBonus(pc); n.seen = giftSum(pc, 'notice'); if (hasGift(pc, 'nimble')) n.nimble = true; ['clear', 'farSpell', 'closeShot', 'grip', 'brawl', 'bash', 'warcast'].forEach(function(k) { if (hasGift(pc, k) && (k !== 'bash' || shieldUp(pc))) n[k] = true; }); if (giftsOf(pc).length) n.gifts = giftsOf(pc).map(function(g) { return { name: g.name, says: giftText(g) }; });
  if (heroSpells(pc).some(function(s) { return !s.itemId; })) { n.spellDC = spellSaveDC(pc, {}); n.spellHit = spellAttackBonus(pc); }
  if (typeof limitedPowers === 'function') n.powers = limitedPowers(pc);
  if (canLevelUp(pc)) n.levelUp = true; if (!noXP) { n.xp = heroXP(pc); n.xpNext = LEVEL_XP[lv] || 0; }
  return n;
}

// ── Cleaning what phones send ────────────────────────────────
// Anyone holding the link can send anything, so nothing here is trusted:
// markup characters are swapped for look-alikes, numbers are clamped, and
// oversized or deeply nested junk is dropped.
var REQUEST_LONG_TEXT = { journal: ['text'], partyNote: ['text'], personNote: ['text', 'was'], setLook: ['face'] };
function cleanText(s, max) {
  return String(s).slice(0, max)
    .replace(/</g, '‹').replace(/>/g, '›').replace(/"/g, '”').replace(/`/g, '’')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
}
function cleanValue(v, max, depth) {
  if (typeof v === 'string') return cleanText(v, max);
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  if (typeof v === 'boolean' || v === null) return v;
  if (depth > 5 || v === undefined || typeof v !== 'object') return null;
  if (Array.isArray(v)) return v.slice(0, 60).map(function(x) { return cleanValue(x, max, depth + 1); });
  var out = {};
  Object.keys(v).slice(0, 60).forEach(function(k) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
    out[cleanText(k, 60)] = cleanValue(v[k], max, depth + 1);
  });
  return out;
}
var REQUEST_MAX_AGE_MS = 10 * 60 * 1000;
var STALE_OK = { journal: 1, whisper: 1, partyNote: 1, personNote: 1, addCharacter: 1, setLook: 1, here: 1, canPlay: 1 };
function sanitizeRequest(raw, now) {
  if (!raw || typeof raw !== 'object' || typeof raw.type !== 'string') return null;
  // A sword swing from last week must not land when the app next opens
  if (!STALE_OK[raw.type] && raw.ts && Math.abs((now || Date.now()) - raw.ts) > REQUEST_MAX_AGE_MS) return null;
  var long = REQUEST_LONG_TEXT[raw.type] || [];
  var req = {};
  Object.keys(raw).slice(0, 40).forEach(function(k) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
    req[k] = cleanValue(raw[k], long.indexOf(k) >= 0 ? 20000 : 400, 0);
  });
  if (req.type === 'addCharacter' && req.character) {
    Object.keys(req.character).forEach(function(k) {
      if (typeof req.character[k] === 'string') req.character[k] = req.character[k].replace(/['\\]/g, '’');
    });
  }
  var clamp = function(k, lo, hi) {
    if (req[k] === undefined || req[k] === null) return;
    var n = parseInt(req[k], 10);
    req[k] = isNaN(n) ? lo : Math.max(lo, Math.min(hi, n));
  };
  delete req.dm; delete req.waited; delete req.countered; delete req.answered; delete req.fair; delete req.vain; delete req.parting; // only the DM's own window may skip the rules
  clamp('roll', 1, 20); clamp('slotLevel', 0, 9);
  clamp('damage', 0, 999); clamp('damageRoll', 0, 999); clamp('mixRoll', 0, 999); clamp('baseSpeed', 0, 120);
  return req;
}
