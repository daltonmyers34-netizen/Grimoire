// ============================================================
// A MONSTER'S TURN: its real numbers (MONSTER_STATS), the Act menu,
// breath weapons and other things that catch several people, its spells,
// and the editor for home-made creatures.
// ============================================================

// ── Whose numbers? ───────────────────────────────────────────
var _statCache = {};
// "Goblin 2" and "Goblin Sneak" are both goblins. A renamed creature keeps its numbers through c.base.
function statsName(x) {
  if (!x || (x.type === 'ally' && !x.base && party.some(function(p) { return p.name === x.name; }))) return '';
  var n = baseCreatureName(typeof x === 'string' ? x : x.base || x.name).toLowerCase().trim();
  if (!n) return '';
  if (_statCache[n] !== undefined) return _statCache[n];
  var best = '', score = 0;
  Object.keys(MONSTER_STATS).forEach(function(k) {
    var kl = k.toLowerCase(), at = (' ' + n + ' ').indexOf(' ' + kl + ' '); if (at < 0) return;
    var last = at + kl.length === n.length, s = kl === n ? 1e4 : k.length + (last ? 100 : 0);
    if (MONSTER_STATS[k].extra && !last) return; // "cat burglar" is not a cat
    if (s > score) { score = s; best = k; }
  });
  return (_statCache[n] = best);
}
function statsFor(x) { return MONSTER_STATS[statsName(x)] || null; }

// Give a creature on the table everything its stat block says. The words stay in the data file.
function learnStats(c) {
  var s = statsFor(c); if (!s) return false;
  c.base = statsName(c);
  if (s.size && !c.size) c.size = s.size;
  var made = !c.actions || !c.actions.length || c.actions.every(function(a) { return a.improvised; });
  if (made && s.actions) c.actions = s.actions.map(function(a) { var o = JSON.parse(JSON.stringify(a)); delete o.text; return o; });
  if (!made) return true;
  if (s.multi > 1 && !c.multiattack) c.multiattack = s.multi;
  if (s.legendary && !c.legendary) c.legendary = { max: s.legendary, used: 0 };
  if (s.legendaryResist && !c.legendaryResist) c.legendaryResist = { max: s.legendaryResist, left: s.legendaryResist };
  [['resist', s.resist], ['immune', s.immune], ['vuln', s.vuln], ['conditionImmune', s.noCond]].forEach(function(k) { if (k[1] && !(c[k[0]] || []).length) c[k[0]] = k[1].slice(); });
  if (s.speed && !c.speed) c.speed = Math.max.apply(null, (s.speed.match(/\d+/g) || [30]).map(Number));
  if (s.cr && !c.cr) c.cr = s.cr;
  if ((s.traits || []).some(function(t) { return t.name === 'Invisibility'; }) && (c.conditions || []).indexOf('Invisible') < 0) c.conditions = (c.conditions || []).concat('Invisible');
  return true;
}
function crGuess(c) { var s = statsFor(c), n = crToNumber((s && s.cr) || c.cr || '1'); return n < 1 ? 0 : n < 5 ? 2 : n < 9 ? 4 : n < 13 ? 6 : n < 17 ? 8 : 10; }
var AB_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
function monsterSave(c, ability) {
  var s = statsFor(c); if (!s || !s.ab) return crGuess(c);
  return (c.trained || 0) + (s.saves && s.saves[ability] !== undefined ? s.saves[ability] : Math.floor((s.ab[AB_KEYS.indexOf(ability)] - 10) / 2));
}
function monsterCheck(c, key) {
  var s = statsFor(c); if (!s || !s.ab) return Math.ceil(crGuess(c) / 2);
  if (s.skills && s.skills[key] !== undefined) return s.skills[key];
  return Math.floor((s.ab[AB_KEYS.indexOf(SKILL_ABILITY[key] || key)] - 10) / 2);
}
function hasMagicResistance(c) { var s = statsFor(c); return !!(s && (s.traits || []).some(function(t) { return t.name === 'Magic Resistance'; })); }

// ── Its spells, as things it can do ──────────────────────────
function spellAction(cast, name, ab, c) {
  var s = findSpell(name); if (!s) return null;
  var tier = 1 + ((cast.level || 1) >= 5) + ((cast.level || 1) >= 11) + ((cast.level || 1) >= 17), dice = s.dice || '', at = cast.slots && s.level && !(cast.daily && cast.daily[name]) && c ? slotFor(c, s.level) : 0;
  if (at > s.level && s.upcastDice && dice) dice = moreDice(dice, s.upcastDice, at - s.level); // a warlock's few slots are all big ones
  if (!s.level && dice && s.kind !== 'heal') dice = dice.replace(/^(\d*)d/, function(m, n) { return (parseInt(n) || 1) * tier + 'd'; });
  var a = { name: s.name, spell: true, level: s.level || 0, kind: 'other', range: s.range || 5, dice: dice, damageType: s.damageType || '', concentration: !!s.concentration, cost: /^(Shield|Counterspell|Hellish Rebuke|Feather Fall|Absorb Elements)$/.test(s.name) ? 'reaction' : spellCost(s) };
  if (cast.daily && cast.daily[name]) a.perDay = cast.daily[name]; else if (cast.slots && a.level) { a.slot = a.level; if (at > a.level) a.from = at; }
  if (s.applyCondition) a.applyCondition = s.applyCondition;
  if (workOf(s.name).pool) { a.pool = true; delete a.applyCondition; a.dice = workOf(s.name).dice || dice; a.damageType = ''; }
  if (/^(power word kill|false life|aid|revivify)$/i.test(s.name)) { a.dice = /life|aid/i.test(s.name) ? dice || '' : ''; if (/^aid$/i.test(s.name)) a.dice = ''; return a; } // what they do is in SPELL_GIVES
  if (s.kind === 'attack') { a.kind = 'attack'; if (!dice) a.noDamage = true; a.bonus = cast.hit; if (s.name === 'Magic Missile' || s.sure) a.auto = true; }
  else if (s.kind === 'heal') { a.kind = 'heal'; if (ab && !/[+-]/.test(dice)) a.dice = dice + '+' + Math.max(0, Math.floor((ab - 10) / 2)); }
  else if (s.kind === 'save') { var mx = workOf(s.name).mix; if (mx) a.riderDamage = [{ dice: mx.dice, type: mx.type }];
    a.kind = 'attack'; a.forcesSave = true; a.saveAbility = s.saveAbility || 'dex'; a.saveDC = cast.dc; a.saveHalf = !!dice && s.halfOnSave !== false && a.level > 0;
    if (s.aoeFt) { a.area = { shape: workOf(s.name).shape || s.aoeShape || 'sphere', ft: s.aoeFt }; if (!s.aoeShape || a.area.shape === 'wall') { if (s.range > 5) a.area.range = s.range; else a.area.self = true; } }
  }
  return a;
}
function monsterSpells(c) {
  var s = statsFor(c); if (!s || !s.cast) return [];
  var ab = s.ab && s.ab[AB_KEYS.indexOf(s.cast.ability)];
  return s.cast.spells.map(function(n) { return spellAction(s.cast, n, ab, c); }).filter(Boolean);
}
function slotsLeft(c, lvl) { var s = statsFor(c), max = s && s.cast && s.cast.slots && s.cast.slots[lvl] || 0; return Math.max(0, max - ((c.castUsed || {})[lvl] || 0)); }
// The smallest slot that will do: a spell can always be cast from a bigger one
function slotFor(c, lvl) { for (var l = lvl; l <= 9; l++) if (slotsLeft(c, l)) return l; return 0; }

// Why this one can't be used just now. The DM can press it anyway.
function spentWhy(c, a) {
  var used = (c.used || {})[a.name] || 0;
  if (a.recharge && used) return a.recharge > 5 ? 'used, a 6 brings it back' : 'used, a ' + a.recharge + ' or more brings it back';
  if (a.perDay && used >= a.perDay) return 'used up for today';
  if (a.slot && !slotFor(c, a.slot)) return 'no slots left for it';
  if (a.cost === 'legendary' && c.legendary && (c.legendary.used || 0) + (a.legCost || 1) > c.legendary.max) return 'not enough legendary actions left';
  return '';
}
function markUsed(c, a) {
  if (a.recharge || a.perDay) { c.used = c.used || {}; c.used[a.name] = (c.used[a.name] || 0) + 1; }
  if (a.slot) { var l = slotFor(c, a.slot) || a.slot; c.castUsed = c.castUsed || {}; c.castUsed[l] = (c.castUsed[l] || 0) + 1; }
}
// Top of its turn: roll to see if the breath weapon is back
function rechargeRolls(c) {
  (c.actions || []).forEach(function(a) {
    if (!a.recharge || !c.used || !c.used[a.name]) return;
    var d = 1 + Math.floor(Math.random() * 6), back = d >= a.recharge; if (back) delete c.used[a.name];
    showToast(c.name + ' rolled a ' + d + ' for ' + a.name + (back ? '. It\'s ready again.' : '. Not back yet.'), back ? 'warn' : 'info', 5000);
  });
}
function freshMonsters() { combatants.forEach(function(c) { delete c.used; delete c.castUsed; }); }

// ── The Act menu ─────────────────────────────────────────────
function areaText(r) { return !r ? '' : r.shape === 'cone' ? r.ft + ' ft cone' : r.shape === 'line' ? r.ft + ' ft line' : r.shape === 'cube' ? r.ft + ' ft cube in front of it' : r.self ? 'everyone within ' + r.ft + ' ft' : r.ft + ' ft around a point'; }
// The first sentence of what the stat block says about it, for actions without dice
function firstWords(c, a) {
  if (a.kind !== 'other' || a.spell) return ''; var f = a.text ? a : ((statsFor(c) || {}).actions || []).find(function(x) { return x.name === a.name && x.text; }), m = f && f.text.match(/^.{8,}?[.!](?= |$)/), s = m ? m[0].replace(/\.$/, '') : f ? f.text : '';
  return s.length > 120 ? s.slice(0, 118).replace(/\W+\w*$/, '') + '…' : s;
}
function actionLine(a) {
  var bits = [];
  if (a.cost === 'legendary') { if (a.legCost > 1) bits.push('costs ' + a.legCost); } else if (a.cost === 'bonus') bits.push('bonus action'); else if (a.cost === 'reaction') bits.push('reaction');
  if (a.kind === 'heal') bits.push('heals ' + (a.dice || ''));
  else if (a.says) bits.push(a.says);
  else if (a.kind === 'other') { var full = a.spell ? spellText(findSpell(a.name) || {}) : ''; if (full) bits.push(full); }
  else {
    if (a.forcesSave) bits.push((ABILITY[low(a.saveAbility)] || a.saveAbility) + ' save, DC ' + a.saveDC); else if (!a.auto) bits.push(signed(a.bonus) + ' to hit');
    if (a.dice) bits.push(a.dice + (a.damageType ? ' ' + a.damageType : '') + (a.saveHalf ? ', half on a save' : ''));
    (a.riderDamage || []).forEach(function(r) { bits.push('plus ' + r.dice + ' ' + r.type); });
    if (a.onHitSave) bits.push('plus ' + a.onHitSave.dice + ' ' + a.onHitSave.type + ' (' + ABILITY[a.onHitSave.ability] + ' save)');
    if (a.applyCondition) bits.push(low(a.applyCondition)); if (a.leave && a.leave.kind === 'mind') bits.push('can take their mind');
    if (a.swallow) bits.push('swallows someone in its grip');
    bits.push(a.area ? areaText(a.area) : (a.thrown ? (a.range || 5) + ' ft, or thrown ' + rangeSays(a, a.thrown) : rangeSays(a, a.range || 5)));
  }
  return bits.filter(Boolean).join(', ');
}
function actRow(c, a, i) {
  var why = spentWhy(c, a), off = !why && combatActive && theirTurn(c) && combatantCanAct(c).ok && brokenRules(c, a).length > 0; // no action left for it
  var near = why || a.kind !== 'attack' || a.area || a.forcesSave && (a.spell || !oneAtATime(c, a)) ? [] : inReach(c, a);
  return '<div class="' + (near.length ? 'act-box' : '') + '"><button class="pick-row' + (why || off ? ' far' : '') + '" onclick="dmRunAction(' + c.id + ',' + i + ')"><b>' + esc(a.name) + '</b><span>' + esc([actionLine(a), a.away && a.away.length ? 'Puts away ' + sayNames(a.away.map(theGear)) : '', firstWords(c, a), why || gripRule(c, a)].filter(Boolean).join('. ').replace(/^./, function(x) { return x.toUpperCase(); })) + '</span></button>' +
    (near.length ? '<div class="chips">' + near.map(function(t) { return '<button class="btn btn-ghost btn-sm" onclick="dmRunAction(' + c.id + ',' + i + ',' + t.id + ')">' + esc(t.name) + (!a.forcesSave && coverOf(c, t, a) ? ', in cover' : '') + '</button>'; }).join('') + '</div>' : '') + '</div>';
}
// The nearest few on the other side this can hit from here
function inReach(c, a) {
  var tok = mapState.tokens || {}, from = tok[c.id], reach = a.thrown || parseInt(a.range) || 5; if (!from) return [];
  return combatants.filter(function(t) { return t.type !== c.type && t.type !== 'neutral' && t.hp > 0 && tok[t.id] && (!a.only || a.only === t.id) && !whyNotThem(c, a, t); }).map(function(t) { return { t: t, ft: gapFt(from, tok[t.id]) }; })
    .filter(function(x) { return x.ft <= reach && !wallIn(from, tok[x.t.id]) && !bellyBetween(c, x.t, combatants); }).sort(function(x, y) { return x.ft - y.ft; }).slice(0, 4).map(function(x) { return x.t; });
}
function dmOpenActMenu(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c) return;
  var pc = c.type === 'ally' && party.find(function(p) { return p.name === c.name; });
  if (!pc && (!c.actions || !c.actions.length || c.actions.every(function(a) { return a.improvised; }))) learnStats(c); // creatures from before the stat blocks
  var own = pc ? effectiveActions(pc) : (c.actions || []), spells = pc ? [] : monsterSpells(c), eyes = pc ? null : rayAction(c), all = (eyes ? [eyes] : []).concat(own, pc ? [] : whileDown(c).concat(bitesAgain(c)), spells, pc ? bagWeapons(pc) : []);
  if (!all.length && !(pc && heroSpells(pc).length)) { dmEditActions(combatantId); return; }
  window.__dmActActions = all;
  var tu = c.turnUsed || {}, per = attacksPerActionFor(c), left = Math.max(0, maxActionsFor(c) - (tu.actions || 0)), info = [], s = statsFor(c), mine = combatActive && combatants[currentTurn] === c;
  if (combatActive) {
    if (!theirTurn(c)) info.push('It\'s ' + (combatants[currentTurn] || {}).name + '\'s turn. ' + (c.reactionUsed ? 'Reaction used' : 'Reaction ready'));
    else if (per > 1 && left && !tu.attacksMade && !(s && s.multiText)) info.push(per + ' attacks with its action');
  }
  var rows = function(test) { return all.map(function(a, i) { return test(a) ? actRow(c, a, i) : ''; }).join(''); };
  var leg = c.legendary && all.some(function(a) { return a.cost === 'legendary'; }) ? '<div class="act-head">Legendary actions, ' + Math.max(0, c.legendary.max - (c.legendary.used || 0)) + ' of ' + c.legendary.max + ' left</div>' + rows(function(a) { return a.cost === 'legendary'; }) : '';
  var waits = !!leg && combatActive && !mine && !letsGo(c); // somebody else's turn: only the legendary ones count now
  var levels = spells.map(function(a) { return a.level; }).filter(function(l, i, z) { return z.indexOf(l) === i; }).sort(), cast = s && s.cast;
  var book = !spells.length ? '' : '<details class="act-spells"' + (own.length < 3 ? ' open' : '') + '><summary>Spells, save DC ' + cast.dc + ', ' + signed(cast.hit) + ' to hit</summary>' + levels.map(function(l) {
    return '<div class="act-head">' + (l ? 'Level ' + l + (cast.slots && cast.slots[l] ? ', ' + slotsLeft(c, l) + ' of ' + cast.slots[l] + ' slots left' + (!slotsLeft(c, l) && slotFor(c, l) ? ', the next one takes a level ' + slotFor(c, l) + ' slot' : '') : cast.slots && slotFor(c, l) && spells.some(function(a) { return a.level === l && a.slot; }) ? ', from its level ' + slotFor(c, l) + ' slots, ' + slotsLeft(c, slotFor(c, l)) + ' left' : '') : 'Any time') + '</div>' + rows(function(a) { return a.spell && a.level === l && (a.kind !== 'other' || a.applyCondition); }) +
      // Light, Mage Hand and the rest: there if needed, out of the way
      '<div class="chips">' + all.map(function(a, i) { return a.spell && a.level === l && a.kind === 'other' && !a.applyCondition ? '<button class="btn btn-ghost btn-sm' + (spentWhy(c, a) ? ' dim' : '') + '" title="' + esc(cap(actionLine(a))) + '" onclick="dmRunAction(' + c.id + ',' + i + ')">' + esc(a.name) + '</button>' : ''; }).join('') + '</div>';
  }).join('') + '</details>';
  popup('dm-act-modal', 540, 2600, '<div class="fold-row" style="align-items:center;margin-bottom:10px;"><h3 class="grow" style="margin:0;">' + esc(c.name) + '</h3>' +
    (pc ? '' : '<button class="btn btn-ghost btn-sm" onclick="shut(\'dm-act-modal\');dmEditActions(' + combatantId + ')">Edit</button>') + '</div>' +
    (combatActive && theirTurn(c) ? turnChips(c, true) + '<div class="note" style="margin:-4px 0 10px;">Tap one of these to mark it used, or to give it back.</div>' : '') + (info.length || s && s.multiText && mine ? '<div class="note" style="margin-bottom:10px;">' + esc(info.concat(s && s.multiText && mine ? s.multiText : []).join('. ')) + '</div>' : '') +
    (c.mask ? '<div class="fold-row" style="align-items:center;margin-bottom:12px;"><span class="grow note">The players see ' + esc(asSeen(c.name, true)) + '. This is really ' + esc(anA(trueName(c))) + '.</span><button class="btn btn-gold btn-sm" onclick="showTrue(' + c.id + ')">Show what it is</button></div>' : '') +
    eyeStrip(c) + '<div id="dm-tactics-box"></div>' + (waits ? leg + rows(function(a) { return !a.spell && a.cost === 'reaction'; }) + '<details class="act-spells"><summary>What it does on its own turn</summary>' : '') + rows(function(a) { return !a.spell && !a.draw && a.cost !== 'legendary' && !(waits && a.cost === 'reaction') && !(eyes && / Ray$/.test(a.name)); }) + (eyes ? '<details class="act-spells"><summary>One ray by hand</summary>' + rows(function(a) { return / Ray$/.test(a.name) && a.cost !== 'legendary'; }) + '</details>' : '') + (pc && all.some(function(a) { return a.draw; }) ? '<details class="act-spells"><summary>Weapons in the bag</summary>' + rows(function(a) { return a.draw; }) + '</details>' : '') + book + (pc ? heroSpellRows(c, pc) : '') + (waits ? '</details>' : leg) + natureNotes(c) +
    (combatActive ? '<div class="chips mt-3">' + sleepersBy(c).map(function(t) { return '<button class="btn btn-ghost btn-sm" onclick="dmWake(' + combatantId + ',' + t.id + ')">Wake ' + esc(t.name) + '</button>'; }).join('') + ((c.conditions || []).indexOf('Grappled') >= 0 ? '<button class="btn btn-ghost btn-sm" onclick="dmWrestle(' + combatantId + ',\'escape\')">Break free</button>' : '') + (clingersOn(c).length || hasCond(c, 'Swallowed') && ((c.condMeta || {}).Swallowed || {}).out ? '<button class="btn btn-ghost btn-sm" onclick="dmPull(' + combatantId + ')">' + (clingersOn(c).length ? 'Pull it off' : 'Get out') + '</button>' : '') + '<button class="btn btn-ghost btn-sm" onclick="dmWrestle(' + combatantId + ',\'grapple\')">Grab</button><button class="btn btn-ghost btn-sm" onclick="dmWrestle(' + combatantId + ',\'shove\')">Shove</button>' + (hidingFrom(c).length ? '<button class="btn btn-ghost btn-sm" onclick="dmSearch(' + combatantId + ')">Search for ' + esc(hidingFrom(c).length > 1 ? 'whoever hid' : hidingFrom(c)[0].name) + '</button>' : '') + (c.readied ? '<button class="btn btn-gold btn-sm" onclick="clearReadied(' + combatantId + ');shut(\'dm-act-modal\')">Now: ' + esc(c.readied.action) + '</button>'
      : [['Dodge', 'Attacks against them have disadvantage'], ['Dash', 'Move twice as far'], ['Disengage', 'No opportunity attacks'], ['Hide', 'A Stealth roll against what the heroes notice'], ['Ready', 'Wait for something, then act']].concat(natural(c, 'Reckless') ? [['Reckless', 'Advantage on its attacks this turn, and on attacks against it']] : []).map(function(k) { return '<button class="btn btn-ghost btn-sm" title="' + k[1] + '" onclick="dmMonsterAction(' + combatantId + ',\'' + k[0] + '\')">' + k[0] + (quickFor(c, k[0]) ? ' (bonus)' : '') + '</button>'; }).join('')) + '</div>' : '') +
    '<div class="modal-btns" style="border-top:1px solid var(--line);padding-top:14px;">' + (c.type === 'enemy' ? '<button class="btn btn-ghost" id="suggest-btn" onclick="dmSuggestTactics(' + combatantId + ')">Suggest a move</button>' : '') +
    (combatActive ? '<button class="btn btn-ghost" onclick="dmGrantAction(' + combatantId + ')">One more action</button><button class="btn btn-ghost" onclick="dmResetEconomy(' + combatantId + ')">Start turn over</button>' : '') +
    '<span class="grow"></span><button class="btn btn-ghost" onclick="shut(\'dm-act-modal\')">Close</button></div>');
  if (c.type === 'enemy' && combatActive && (mine || waits && !tookLegendary(c) && c.legendary.max > (c.legendary.used || 0)) && !dmSuggestTactics(combatantId, true)) document.getElementById('dm-tactics-box').innerHTML = '';
}
function dmRunAction(id, i, targetId) {
  var a = (window.__dmActActions || [])[i], c = combatants.find(function(x) { return x.id === id; }); if (!a || !c) return;
  if (a.only) targetId = a.only;
  if (a.draw) return askFair(c, drewTwice(c), function() {
    snapshotBeforeAction(c.name + ' drawing a weapon'); var b = drawWeapon(c, heroOf(c), a); renderCombatants(); syncCombatState(); dmOpenActMenu(id); var n = window.__dmActActions.indexOf(window.__dmActActions.find(function(x) { return b && x.name === b.name; })); if (n >= 0) dmRunAction(id, n, targetId);
  });
  askFair(c, brokenRules(c, a), function() {
    if (a.rays || a.name === 'Eye Ray') return openRays(id, !a.rays);
    if (a.kind === 'other') return dmUseOther(c, a);
    if (a.kind === 'heal' && a.spell && workOf(a.name).many > 1 && findSpell(a.name)) return dmOnWhom(c, a, findSpell(a.name), workOf(a.name).many);
    if (a.forcesSave) return dmAimArea(id, i, targetId);
    if (targetId) return dmExecuteAction(id, targetId, i);
    dmPickTarget(id, i);
  });
}
// Universal combat actions for any creature the DM runs (Dodge/Dash/Disengage/Ready).
function dmMonsterAction(combatantId, key, sure) {
  var c = combatants.find(function(x) { return x.id === combatantId; }); if (!c) return;
  if (key === 'Reckless') { snapshotBeforeAction(c.name + ' going all in'); sufferCondition(c, 'Reckless'); logCombat(c.name + ' goes all in', 'info'); renderCombatants(); syncCombatState(); return dmOpenActMenu(combatantId); }
  var cost = quickFor(c, key) ? 'bonus' : 'action'; if (!sure) return askFair(c, brokenRules(c, { name: key, kind: 'other', cost: cost }), function() { dmMonsterAction(combatantId, key, true); });
  if (key === 'Hide') { shut('dm-act-modal'); return tryHide(c, cost); }
  if (key === 'Ready') {
    popup('dm-act-modal', 440, 2600, '<h3>' + esc(c.name) + ' waits</h3><div class="field-group"><label for="rd-what">What will it do?</label><input id="rd-what" placeholder="Bite the first one through the door"></div>' +
      '<div class="field-group mt-2"><label for="rd-when">When?</label><input id="rd-when" placeholder="Someone opens it"></div>' +
      '<div class="modal-btns"><button class="btn btn-gold" onclick="dmReady(' + combatantId + ')">Ready it</button><button class="btn btn-ghost" onclick="dmOpenActMenu(' + combatantId + ')">Back</button></div>');
    document.getElementById('rd-what').focus(); return;
  }
  snapshotBeforeAction(c.name + (key === 'Dodge' ? ' dodging' : key === 'Dash' ? ' dashing' : ' disengaging'));
  if (combatActive) spendActionFor(c, cost);
  var add = { Dodge: 'Dodging', Disengage: 'Disengaged' }[key]; c.conditions = c.conditions || [];
  if (add && c.conditions.indexOf(add) < 0) c.conditions.push(add);
  if (key === 'Dash') { var tu = ensureTurnUsed(c); tu.dashed = (Number(tu.dashed) || 0) + 1; }
  var line = c.name + (key === 'Dodge' ? ' is dodging' : key === 'Dash' ? ' is dashing' : ' disengaged');
  logCombat(line, 'info'); showToast(line, 'info'); shut('dm-act-modal'); renderCombatants(); syncCombatState();
}
function dmReady(id) {
  var c = combatants.find(function(x) { return x.id === id; }), act = document.getElementById('rd-what').value.trim(), when = document.getElementById('rd-when').value.trim(); if (!c) return;
  if (!act) { document.getElementById('rd-what').focus(); return; }
  snapshotBeforeAction(c.name + ' readying'); if (combatActive) spendActionFor(c, 'action');
  c.readied = { action: act, trigger: when };
  logCombat(c.name + ' is waiting for something', 'info', act + (when ? ', when ' + low(when) : '')); shut('dm-act-modal'); renderCombatants(); syncCombatState();
}

function dmPickTarget(attackerId, actionIdx) {
  var a = (window.__dmActActions || [])[actionIdx], attacker = combatants.find(function(x) { return x.id === attackerId; });
  if (!a || !attacker) return;
  var cov, from = (mapState.tokens || {})[attackerId], reach = a.thrown || parseInt(a.range) || 5, most = Math.max(reach, farReach(a)), heal = a.kind === 'heal';
  // Whoever they'd most likely pick comes first: the other side, in reach, nearest
  var list = combatants.filter(function(t) { return heal ? t.type === attacker.type || t.type === 'ally' : t.id !== attackerId && t.hp > 0; }).map(function(t) {
    var to = (mapState.tokens || {})[t.id], ft = from && to ? gapFt(from, to) : null;
    var wall = ft !== null && (wallIn(from, to) ? 'behind a wall' : bellyBetween(attacker, t, combatants)); return { t: t, ft: ft, wall: wall, far: !!wall || ft !== null && ft > most, same: t.type === attacker.type };
  }).sort(function(x, y) { return (heal ? y.same - x.same : x.same - y.same) || x.far - y.far || (x.ft || 0) - (y.ft || 0); });
  popup('dm-act-modal', 440, 2600, '<h3>' + esc(a.name) + ' on whom?</h3>' + list.map(function(x) {
    return '<button class="pick-row' + (x.far ? ' far' : '') + '" onclick="dmExecuteAction(' + attackerId + ',' + x.t.id + ',' + actionIdx + ')"><b class="' + (x.t.type === 'ally' ? 'friend' : 'foe') + '">' + esc(x.t.name) + '</b><span>' +
      [x.t.hp + ' of ' + x.t.maxHp + ' HP', 'AC ' + acNow(x.t), x.ft === null ? '' : x.ft + ' ft' + (x.wall ? ', ' + x.wall : x.far ? ', too far' : (x.ft > reach ? ', a long shot' : '') + (heal || !(cov = coverOf(attacker, x.t, a)) ? '' : ', ' + cov.why + ' (+' + cov.n + ' AC)'))].filter(Boolean).join(', ') + '</span></button>';
  }).join('') + '<div class="modal-btns"><button class="btn btn-ghost" onclick="dmOpenActMenu(' + attackerId + ')">Back</button></div>');
}

// ── Things that make people save: breath, gazes, blasts ──────
// A glare, a charm, a kiss: one creature at a time. A song or a whirlwind catches everyone near
function oneAtATime(c, a) {
  if (a.area || !a.forcesSave) return false; if (a.spell) { var W = workOf(a.name); return !W.many && !W.more; }
  return !/Storm|Slam|Whelm|Whirlwind|Engulf|Song/.test(a.name) && !/\b(each|every) (creature|humanoid)|creatures /i.test(a.text || actText(c, a));
}
var _aim = null; // { id, i, a, aims[], at, on{} }
function sayNames(list) { return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1]; }
// Every sensible way to point it, best first: most of the other side, fewest friends
function areaAims(c, a) {
  var tok = mapState.tokens || {}, from = tok[c.id], r = a.area, live = combatants.filter(function(t) { return t.id !== c.id && t.hp > 0; });
  var other = function(t) { return t.type !== c.type; };
  if (!from || !r) return [];
  var shape = { aoeFt: r.ft, aoeShape: r.shape, long: r.shape === 'wall' ? Math.min(60, r.ft) : 0, solid: r.solid }, spots = [];
  if (r.self) spots.push({ at: from, name: '' });
  else {
    var foes = live.filter(function(t) { return other(t) && tok[t.id]; }); if (r.calm && r.shape !== 'wall') spots.push({ at: from, name: 'On ' + c.name });
    foes.forEach(function(t, i) {
      if (r.solid && r.shape === 'wall') return spots.push({ at: { x: Math.round((from.x + tok[t.id].x) / 2), y: Math.round((from.y + tok[t.id].y) / 2) }, name: 'Between ' + c.name + ' and ' + t.name });
      spots.push({ at: tok[t.id], name: (r.shape === 'sphere' || r.shape === 'ring' ? 'On ' : r.shape === 'wall' ? 'Through ' : 'Toward ') + t.name });
      if (r.shape === 'sphere') foes.slice(i + 1).forEach(function(u) { spots.push({ at: { x: Math.round((tok[t.id].x + tok[u.id].x) / 2), y: Math.round((tok[t.id].y + tok[u.id].y) / 2) }, name: 'Between ' + t.name + ' and ' + u.name }); });
    });
  }
  var seen = {};
  return spots.map(function(s) {
    var hit = aoeTargetsFor(shape, from, s.at, live).filter(function(t) { return !r.foes || other(t); }), n = hit.filter(other).length;
    return { at: { x: s.at.x, y: s.at.y }, name: s.name, hit: hit.map(function(t) { return t.id; }), foes: n, far: r.range ? dmDistFt(from, s.at) > r.range : false, score: n - (hit.length - n) * 1.5 };
  }).filter(function(s) { var k = r.solid || r.calm ? s.name : s.hit.slice().sort().join(); if (seen[k]) return false; return (seen[k] = true); })
    .sort(function(x, y) { return x.far - y.far || (r.calm ? 0 : y.score - x.score); }).slice(0, 6);
}
function dmAimArea(id, i, targetId) {
  var a = window.__dmActActions[i], c = combatants.find(function(x) { return x.id === id; }); if (!a || !c) return;
  var aims = areaAims(c, a), on = {};
  if (aims.length) aims[0].hit.forEach(function(t) { on[t] = 1; });
  else if (a.area) combatants.forEach(function(t) { if (t.type !== c.type && t.hp > 0) on[t.id] = 1; }); // no map: everyone, and the DM unticks
  else if (targetId) on[targetId] = 1;
  else if (oneAtATime(c, a)) { var only = inReach(c, a); if (only.length === 1) on[only[0].id] = 1; }
  _aim = { id: id, i: i, a: a, aims: aims, at: aims[0] && aims[0].at, on: on };
  if (targetId && !a.area && !a.dice && !a.spell) return dmFireArea(); // one creature picked already and nothing to type
  drawAim();
}
function drawAim() {
  var a = _aim.a, c = combatants.find(function(x) { return x.id === _aim.id; }), tok = mapState.tokens || {}, from = tok[c.id], old = document.getElementById('area-dmg'), typed = old ? old.value : '';
  var one = oneAtATime(c, a), reach = a.area ? 0 : parseInt(a.range, 10) || 0;
  var list = combatants.filter(function(t) { return t.hp > 0 && t.id !== c.id && (!one || a.spell || t.type !== c.type || _aim.all); }).map(function(t) { var ft = from && tok[t.id] ? gapFt(from, tok[t.id]) : null; return { t: t, on: !!_aim.on[t.id], ft: ft, far: !!reach && ft !== null && ft > reach }; })
    .sort(function(x, y) { return (y.on - x.on) || (x.t.type === c.type) - (y.t.type === c.type) || x.far - y.far || (x.ft || 0) - (y.ft || 0); });
  var full = !a.spell && ((statsFor(c) || {}).actions || []).find(function(x) { return x.name === a.name; });
  popup('dm-act-modal', 460, 2600, '<h3>' + esc(a.name) + '</h3><p class="note" style="margin-bottom:12px;">' + esc(cap(actionLine(a))) + '.</p>' +
    (_aim.aims.length > 1 ? '<div class="chips" style="margin-bottom:12px;">' + _aim.aims.map(function(s, n) { return '<button class="btn btn-sm ' + (s.at === _aim.at ? 'btn-on' : 'btn-ghost') + '" onclick="aimAt(' + n + ')">' + esc(s.name) + (s.far ? ', too far' : '') + '</button>'; }).join('') + '</div>' : '') +
    (a.area && a.area.calm ? '<p class="note">' + (list.some(function(x) { return x.on; }) ? (a.area.solid ? 'In the way, and ends up beside it: ' : 'Standing in it: ') + esc(sayNames(list.filter(function(x) { return x.on; }).map(function(x) { return x.t.name; }))) + '.' : 'Nobody is standing there.') + ' You can erase squares of it afterwards.</p>' : '<div class="aim-list">' + list.map(function(x) {
      return '<label class="aim-row' + (x.on ? ' on' : '') + '"><input type="' + (one ? 'radio" name="aim-one' : 'checkbox') + '"' + (x.on ? ' checked' : '') + ' onchange="aimTick(' + x.t.id + ',this.checked)"><b class="' + (x.t.type === 'ally' ? 'friend' : 'foe') + '">' + esc(x.t.name) + '</b><span>' +
        [x.t.hp + ' of ' + x.t.maxHp + ' HP', x.ft === null ? '' : x.ft + ' ft' + (x.far ? ', too far' : '')].filter(Boolean).join(', ') + '</span></label>';
    }).join('') + '</div>' + (one && !a.spell && !_aim.all && combatants.some(function(t) { return t.type === c.type && t.id !== c.id && t.hp > 0; }) ? '<button class="btn btn-ghost btn-sm" onclick="_aim.all=1;drawAim()">Somebody on its own side</button>' : '')) +
    (a.dice ? '<div class="fold-row mt-3" style="align-items:center;"><label for="area-dmg" class="grow">Damage, <b>' + esc(a.dice) + '</b></label><input id="area-dmg" type="number" min="0" style="flex:0 0 92px;font-size:22px;text-align:center;" value="' + esc(typed) + '"><button class="btn btn-ghost" onclick="document.getElementById(\'area-dmg\').value=rollDiceExpr(\'' + esc(a.dice) + '\').total">Roll for me</button></div>' : '') +
    (full && full.text ? '<details class="mt-2"><summary>What it says</summary><p>' + esc(full.text) + '</p></details>' : '') +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="dmFireArea()">' + (a.spell ? 'Cast it' : 'Do it') + '</button><button class="btn btn-ghost" onclick="dmOpenActMenu(' + c.id + ')">Back</button></div>');
}
function aimAt(n) { var s = _aim.aims[n]; _aim.at = s.at; _aim.on = {}; s.hit.forEach(function(t) { _aim.on[t] = 1; }); drawAim(); }
function aimTick(id, on) { var a = _aim.a; if (oneAtATime(byId(_aim.id), a)) { _aim.on = {}; _aim.on[id] = 1; document.querySelectorAll('.aim-row').forEach(function(r) { r.classList.toggle('on', r.querySelector('input').checked); }); return; } if (on) _aim.on[id] = 1; else delete _aim.on[id]; var i = event && event.target; if (i) i.closest('.aim-row').classList.toggle('on', on); }
function dmFireArea() {
  var A = _aim, a = A.a, c = combatants.find(function(x) { return x.id === A.id; }), who = combatants.filter(function(t) { return A.on[t.id] && t.hp > 0; }), box = document.getElementById('area-dmg'); if (!c) return;
  var stays = A.at && a.area && (a.area.calm || a.concentration && a.spell); if (a.area && a.area.calm) who = [];
  if (!who.length && !stays) { showToast(oneAtATime(c, a) ? 'Pick who it\'s for' : 'Tick who gets caught in it', 'info'); return; }
  var amount = !a.dice ? 0 : box && box.value !== '' ? Math.max(0, parseInt(box.value, 10) || 0) : rollDiceExpr(a.dice).total;
  if (foeCastWaits(c, a, dmFireArea)) return;
  var loose = combatActive ? who.map(function(t) { return whyNotThem(c, a, t); }).filter(Boolean).slice(0, 1) : [], tok = mapState.tokens || {}, reach = a.area ? 0 : parseInt(a.range, 10) || 0;
  if (combatActive && reach && tok[c.id]) who.forEach(function(t) { var ft = tok[t.id] ? gapFt(tok[c.id], tok[t.id]) : 0; if (ft > reach && loose.length < 3) loose.push(t.name + ' is ' + ft + ' ft away and ' + a.name + ' reaches ' + reach + ' ft.'); });
  askFair(c, loose, function() {
    snapshotBeforeAction(c.name + "'s " + a.name);
    if (payFor(c, a, 'dm') === false) return;
    shut('dm-act-modal');
    letLoose(c, a, who, amount, A.at);
  });
}
// Paid for and aimed: what it looks like, then the saves
function letLoose(c, a, who, amount, at) {
  if (a.downs) who = who.filter(living);
  if (a.spell) who = who.filter(function(t) { var why = keptOut(c, a.name, a.from || a.level || 0, t); if (why) logCombat(why.replace(/\.$/, ''), 'info'); return !why; });
  if (a.spell && a.concentration) startConcentrating(c, a.name);
  var tok = mapState.tokens || {}, from = tok[c.id], shape = a.area ? a.area.shape : '';
  if (a.area && from && at) { var W = a.spell ? workOf(a.name) : {}; settleZone(markBlast(shape, from, at, a.area.ft, a.damageType, a.concentration && a.spell ? c.name + '|' + a.name : '', { long: Math.min(60, a.area.ft), solid: W.solid || a.area.solid, hot: W.hot }), c,
    { rounds: a.area.solid && !a.spell ? 10 : 0, name: a.spell || a.area.solid ? a.name : '', dc: a.saveDC, ab: a.saveAbility, dice: a.dice, type: a.damageType, half: a.saveHalf, cond: a.applyCondition, push: W.push }, who); }
  logCombat(c.name + (a.spell ? ' cast ' : ' used ') + a.name + (who.length ? ' on ' + sayNames(who.map(function(t) { return t.name; })) : ''), who.length ? 'damage' : 'info', !who.length ? '' : a.pool ? 'enough for ' + amount + ' HP' : a.dice ? amount + (a.damageType ? ' ' + a.damageType : '') + ' before saves' : '');
  if (a.lands && at && from) landsOn(c, at);
  // The table sees it land first, then the saves decide what it did
  window.lastActionResult = { id: uniqueId(), kind: 'spell', attacker: c.name, caster: c.name, spellName: a.name, actionName: a.name, spell: !!a.spell, slotLevel: a.from || a.level || 0, damageType: a.damageType || '', shape: shape || 'one',
    aoeFt: a.area ? a.area.ft : 0, radius: a.area ? a.area.ft : 0, self: !!(a.area && a.area.self), aim: a.area && at ? at : null, origin: from || null, at: who.map(function(t) { return t.name; }), targets: [], notes: [], ts: new Date().toISOString() };
  if (a.pool) { window.lastActionResult.targets = poolSpell(a.name, who, amount, workOf(a.name).rounds); window.lastActionResult.at = null; }
  renderCombatants(); renderMap();
  if (a.pool) { if (window.cloudSave) window.cloudSave(); return; }
  if (!who.length) { window.lastActionResult.buff = true; window.lastActionResult.at = null; if (window.cloudSave) window.cloudSave(); return; }
  askSaves(who, a, amount, c, a.area && !a.area.self && /^(sphere|)$/.test(shape) && at || from);
}
// Heroes roll on their phones, everyone else in the DM's roll box
function askSaves(who, a, amount, c, from) {
  var also = a.dice ? (a.riderDamage || []).map(function(r) { return { amount: rollDiceExpr(r.dice).total, type: r.type }; }) : []; // one roll for everybody
  var meta = function() {
    var m = { from: from || null, source: a.name, condition: a.applyCondition || '', duration: a.saveDuration || 0, magic: !!a.spell, by: c.id, prompt: c.name + (a.spell ? ' cast ' : ' used ') + a.name + '. Roll a d20.' };
    if (a.spell && workOf(a.name).push) m.push = { by: c.id, ft: workOf(a.name).push };
    if (a.leave) m.leave = Object.assign({ who: c.id }, a.leave); if (a.name === 'Confusion Ray') m.leave = { kind: 'muddled', how: 'ray' }; if (a.concentration && a.spell) m.link = { caster: c.name, spell: a.name };
    if (a.dice) m.half = { amount: amount, type: a.damageType || '', onSave: a.downs ? 'down' : a.saveHalf ? 'half' : 'none', caster: c.name, after: true, more: also };
    return m;
  };
  var heroes = who.filter(function(t) { return t.type === 'ally' && party.some(function(p) { return p.name === t.name; }); }), rest = who.filter(function(t) { return heroes.indexOf(t) < 0; });
  heroes.forEach(function(t) { promptSave(t, a.either && saveBonusFor(t, a.either) > saveBonusFor(t, a.saveAbility) ? a.either : a.saveAbility, a.saveDC, meta()); });
  if (heroes.length) showToast(sayNames(heroes.map(function(t) { return t.name; })) + (heroes.length === 1 ? ' has' : ' have') + ' to make ' + aRoll(a.saveAbility) + ' save. Their phones are asking.', 'info', 5000);
  if (rest.length) requestRolls(a.name + ': ' + ABILITY[low(a.saveAbility)] + ' saves, DC ' + a.saveDC, rest.map(function(t) { return { id: String(t.id), label: t.name, sub: saveSub(t, a.saveAbility, from), fails: lostSave(t, a.saveAbility, a.saveDC), save: { id: t.id, dc: a.saveDC, bonus: saveBonusFor(t, low(a.saveAbility), from) }, adv: saveAdvFor(t, a.spell, a.saveAbility, { condition: a.applyCondition, type: a.damageType }) }; }), function(r) {
    var all = []; rest.forEach(function(t) { var now = combatants.find(function(x) { return x.id === t.id; }); if (!now) return; window.lastActionResult = null; resolveSaveOutcome(now, low(a.saveAbility), a.saveDC, r[String(t.id)], meta()); if (window.lastActionResult) all = all.concat(window.lastActionResult.targets || []); });
    if (all.length) { window.lastActionResult = { id: uniqueId(), kind: 'spell', after: true, caster: c.name, spellName: a.name, damageType: a.damageType || '', targets: all, notes: [], ts: new Date().toISOString() }; renderCombatants(); }
  });
}
// The shape stays on the map until the next turn, or as long as they concentrate on it
var BLAST_COLORS = { fire: '255,120,30', cold: '140,205,255', lightning: '150,180,255', thunder: '190,190,215', acid: '150,205,60', poison: '110,180,70', necrotic: '130,95,160', radiant: '255,220,120', psychic: '225,120,190', force: '175,150,255' };
// `o`, for walls: { turn, long, solid }. Gives back the mark
function markBlast(shape, from, at, ft, type, hold, o) {
  var p = { id: uniqueId(), kind: 'aoe', type: type || '', spell: hold ? hold.split('|')[1] : '', x: at.x, y: at.y, r: Math.max(1, Math.round(ft / 5)), color: BLAST_COLORS[type] || '200,170,120' };
  if (shape === 'cone' || shape === 'line' || shape === 'cube') { p.shape = shape; p.x = from.x; p.y = from.y; p.tx = at.x; p.ty = at.y; }
  if (shape === 'wall' || shape === 'ring') {
    o = o || {}; p.shape = 'wall'; if (o.solid) p.solid = o.solid; p.squares = wallSquares(mapState, at, from, o.long || ft, { turn: o.turn, ring: shape === 'ring', tight: !!o.solid });
    if (o.hot && shape === 'wall') { var t = wallTurn(at, from, o.turn), nx = [0, -1, 1, 1][t], ny = [1, 1, 0, 1][t], way = nx * (at.x - from.x) + ny * (at.y - from.y) < 0 ? -1 : 1; p.hot = { ft: o.hot, x: nx * way, y: ny * way }; }
  }
  if (hold) p.hold = hold; else p.brief = true;
  (mapState.props = mapState.props || []).push(p); return p;
}
function clearBlasts(hold) { if (mapState.props) mapState.props = mapState.props.filter(function(p) { return !(p.kind === 'aoe' && (hold ? p.hold === hold : p.brief)); }); }
function startConcentrating(c, name) {
  if (c.concentrating) { dropLinkedConditions(c.name, c.concentrating); logCombat(c.name + ' let go of ' + c.concentrating, 'info'); }
  c.concentrating = name;
}
// A blessing, a shield, a healing hand: whom does it cast it on?
var _onWhom = null;
function dmOnWhom(c, a, S, max) {
  var tok = mapState.tokens || {}, from = tok[c.id], foes = SPELL_AIMS[a.name] === 2, heal = a.kind === 'heal', side = function(t) { return t === c ? 0 : (t.type === c.type) !== foes ? 1 : 2; };
  var list = combatants.filter(function(t) { return t.hp > 0 && (!foes || t !== c) && (side(t) < 2 || foes || /^Dispel/.test(a.name)) && (!from || !tok[t.id] || gapFt(from, tok[t.id]) <= Math.max(5, S.range || 5)) && !(heal && (wontWork(a.name, t) || t.type !== c.type)); }).sort(function(x, y) { return side(x) - side(y); });
  if (heal) list.sort(function(x, y) { return (y.maxHp - y.hp) - (x.maxHp - x.hp); });
  _onWhom = { c: c, a: a };
  popup('dm-act-modal', 460, 2600, '<h3>' + esc(a.name) + '</h3><p class="note" style="margin-bottom:12px;">' + esc(c.name) + ' casts it. ' + esc(SPELL_SAYS[a.name] || '') + '.</p>' + list.map(function(t, i) {
    var sub = t.hp + ' of ' + t.maxHp + ' HP' + (from && tok[t.id] && t !== c ? ', ' + gapFt(from, tok[t.id]) + ' ft' : ''), nm = '<b class="' + (t.type === 'ally' ? 'friend' : 'foe') + '">' + esc(t.name) + '</b>';
    return max > 1 ? '<label class="check-row item-row"><input type="checkbox" class="on-whom" value="' + t.id + '"' + (i < max && !(heal && t.hp >= t.maxHp) ? ' checked' : '') + ' style="width:22px;height:22px;"><span class="grow">' + nm + '</span><span class="note">' + sub + '</span></label>' : '<button class="pick-row" onclick="dmOnWhomGo([' + t.id + '])">' + nm + '<span>' + sub + '</span></button>';
  }).join('') + '<div class="modal-btns">' + (max > 1 ? '<button class="btn btn-gold" onclick="dmOnWhomGo([].slice.call(document.querySelectorAll(\'.on-whom:checked\'),0,' + max + ').map(function(x) { return x.value; }))">Cast it</button>' : '') + '<button class="btn btn-ghost" onclick="dmOpenActMenu(' + c.id + ')">Back</button></div>');
}
function dmOnWhomGo(ids) { var who = ids.map(byId).filter(Boolean); if (!who.length) { showToast('Pick someone', 'info'); return; } dmUseOther(_onWhom.c, _onWhom.a, who); }
// Conjure Animals and the like: what answers the call
function dmWhoComes(c, a, name) {
  _onWhom = { c: c, a: a }; var slot = a.from || a.level || (findSpell(a.name) || {}).level || 1;
  popup('dm-act-modal', 460, 2600, '<h3>' + esc(a.name) + '</h3><p class="note" style="margin-bottom:12px;">Who comes to ' + esc(c.name) + '\'s side?</p>' + callChoices(name).map(function(x) { return '<button class="pick-row" onclick="dmUseOther(_onWhom.c,_onWhom.a,null,' + esc(JSON.stringify(x.id)) + ')"><b>' + esc(x.name) + '</b><span>' + esc([x.by[slot], x.text].filter(Boolean).join(', ')) + '</span></button>'; }).join('') +
    '<div class="modal-btns"><button class="btn btn-ghost" onclick="dmOpenActMenu(' + c.id + ')">Back</button></div>');
}
// Buffs, moves and everything else with no dice in it
function dmUseOther(c, a, who, pick) {
  var S = a.spell && findSpell(a.name), W = S ? workOf(a.name) : {}, cond = a.applyCondition || W.does || '', gives = S && a.name !== 'Shield' && (SPELL_GIVES[low(a.name)] || cond);
  if (S && (W.ft || S.aoeFt) && !who && (W.place || W.solid || MURK.test(a.name))) { // it needs a spot, not a target
    a.area = { shape: W.shape || S.aoeShape || 'sphere', ft: W.ft || S.aoeFt, range: S.range > 5 ? S.range : 0, solid: W.solid, calm: true };
    return dmAimArea(c.id, window.__dmActActions.indexOf(a));
  }
  if (S && CALLS[low(a.name)] && !pick) return dmWhoComes(c, a, low(a.name));
  if (gives && !who && SPELL_AIMS[a.name] && !W.own) return dmOnWhom(c, a, S, W.many || 1);
  var around = S && S.aoeFt && W.me && !gives && (mapState.tokens || {})[c.id];
  if (foeCastWaits(c, a, function() { dmUseOther(c, a, who, pick); })) return;
  var own = ownWay(c, a); if (own === true) return; if (own === null) return ownGo(c, a, {});
  snapshotBeforeAction(c.name + "'s " + a.name);
  if (payFor(c, a, 'dm') === false) return;
  shut('dm-act-modal');
  if (a.concentration) startConcentrating(c, a.name);
  if (around) { clearBlasts(c.name + '|' + a.name); var ring = markBlast('sphere', around, around, S.aoeFt, '', c.name + '|' + a.name); if (/^globe of/i.test(a.name)) ring.keeps = (a.from || a.level) - 1; if (/^antimagic/i.test(a.name)) ring.rides = c.id; renderMap(); }
  var link = a.concentration ? { caster: c.name, spell: a.name } : null, notes = [], cast = (statsFor(c) || {}).cast || {}, list = who || [c];
  if (S && SPELL_GIVES[low(a.name)]) list.forEach(function(t) {
    var way = W.choose && W.choose[0], got = SPELL_GIVES[low(a.name)](t, { caster: c, spell: S, choice: way && way.id, dc: cast.dc || 13, up: 0, amount: a.dice ? rollDiceExpr(a.dice).total : 0, link: link, mod: Math.max(0, (cast.hit || 5) - 3), all: {} });
    if (got) notes.push(got.no || t.name + ' is ' + got);
  });
  else if (cond && CONDITION_EFFECTS[cond]) list.forEach(function(t) { if (sufferCondition(t, cond, { link: link, duration: W.rounds || 0 }) && who) notes.push(t.name + ' is ' + low(cond)); });
  if (a.kind === 'heal' && who) { var n = rollDiceExpr(a.dice).total; who.forEach(function(t) { var got = healCreature(t, n); notes.push(t.name + (got ? ' gets ' + got + ' HP back' : ' gets nothing back')); }); }
  if (pick) { var came = callThem(c, null, S, a.from || a.level || S.level, pick).map(function(m) { return m.name; }); notes.push(sayNames(came) + (came.length > 1 ? ' stand' : ' stands') + ' with ' + c.name); }
  if (W.go) { c.willBlink = true; notes.push('Drag ' + c.name + ' to where it appears'); }
  if (a.name === 'Shield') sufferCondition(c, 'Shielded', {});
  if (!pick) logCombat(c.name + (a.spell ? ' cast ' : ' used ') + a.name + (who ? ' on ' + sayNames(who.map(function(t) { return t === c ? 'itself' : t.name; })) : ''), 'info');
  var full = !a.spell && ((statsFor(c) || {}).actions || []).find(function(x) { return x.name === a.name; });
  showToast(full && full.text ? full.text : notes.length ? cap(notes.join('. ')) : c.name + (a.spell ? ' cast ' : ' used ') + a.name, 'info', full ? 7000 : 4000);
  if (a.spell) window.lastActionResult = { id: uniqueId(), kind: 'spell', attacker: c.name, caster: c.name, spellName: a.name, spell: true, slotLevel: a.from || a.level || 0, damageType: '', targets: [], notes: [], ts: new Date().toISOString() };
  renderCombatants(); if (window.cloudSave) window.cloudSave();
}

// ── Suggest a move ───────────────────────────────────────────
// Focus on whoever is nearly down, count how many a breath catches, stay out of reach when it can,
// and patch up a badly hurt friend when there's nothing to hit.
// Where it would have to stand to use `a` on `t`, and whether that makes a charge. Null when it can't get there this turn
function walkUp(c, t, a) {
  var tok = mapState.tokens || {}, at = tok[c.id], to = tok[t.id], ft = feetLeft(c); if (!at || !to || ft < 5) return null;
  var W = walkFrom(mapState, at, ft, whoWalks(c), combatants), reach = a.thrown || a.range || 5, best = null, run = chargeText(c, a), from = c.turnUsed && c.turnUsed.from || at;
  Object.keys(W).forEach(function(k) {
    var q = k.split(','), p = { x: +q[0], y: +q[1], ft: W[k] }; if (!p.ft || gapFt(p, to) > reach || wallIn(p, to) || !openSquare(p.x, p.y, c) || trapAt(p)) return;
    p.charge = run && gapFt(from, p) >= run.ft && gapFt(from, to) - gapFt(p, to) >= run.ft - 5 && p.ft <= dmDistFt(at, p) + 5 ? run : null;
    var s = p.ft - (p.charge ? 1000 : 0); if (!best || s < best.s) { best = p; best.s = s; }
  });
  if (best) best.free = combatants.filter(function(x) { var z = tok[x.id]; return z && x.type !== c.type && x.type !== 'neutral' && x.hp > 0 && !x.reactionUsed && !hasCond(c, 'Disengaged') && combatantCanAct(x).ok && gapFt(z, at) <= 5 && gapFt(z, best) > 5; });
  return best;
}
// The square that brings it closest to any of them
function walkNearer(c, foes) {
  var tok = mapState.tokens || {}, at = tok[c.id], ft = feetLeft(c); if (!at || ft < 5) return null;
  var W = walkFrom(mapState, at, ft, whoWalks(c), combatants), far = foes.filter(function(t) { return tok[t.id]; }).map(function(t) { return walkFrom(mapState, tok[t.id], 1e9); }), key = at.x + ',' + at.y;
  var left = function(k) { return Math.min.apply(null, far.map(function(F) { return F[k] === undefined ? 1e9 : F[k]; }).concat(1e9)); }, now = left(key);
  return Object.keys(W).map(function(k) { var q = k.split(','); return { x: +q[0], y: +q[1], ft: W[k], left: left(k) }; }).filter(function(p) { return p.left < now && openSquare(p.x, p.y, c) && !trapAt(p); }).sort(function(a, b) { return a.left - b.left || a.ft - b.ft; })[0] || null;
}
// "Do it": walk there first, then the attack. When the walk makes somebody swing or roll, the attack waits in the Act window
function dmGoAndDo(id, i, targetId, x, y, ft) {
  var c = byId(id), at = c && mapState.tokens[id]; if (!at) return;
  snapshotBeforeAction(c.name + ' walking up'); shut('dm-act-modal');
  var tu = ensureTurnUsed(c); tu.movedFt = (tu.movedFt || 0) + ft; mapState.tokens[id] = { x: x, y: y }; dragAlong(c, at); mapNeedsSync = true; renderCombatants(); renderMap();
  mapFinalizeTokenDrop({ id: id, fromX: at.x, fromY: at.y });
  if (c.hp <= 0) return; if (targetId && !document.getElementById('oa-modal') && !document.getElementById('hurt-modal')) return dmRunAction(id, i, targetId);
  dmOpenActMenu(id); if (!targetId) dmSuggestTactics(id);
}
// `quiet`: the Act window asks by itself, and only wants to hear about something to do
function dmSuggestTactics(combatantId, quiet) {
  var c = combatants.find(function(x) { return x.id === combatantId; }), box = document.getElementById('dm-tactics-box'); if (!c || !box) return;
  var acts = window.__dmActActions || [], pos = (mapState.tokens || {})[combatantId], mult = Math.max(1, c.multiattack || 1), best = null;
  var foes = combatants.filter(function(t) { return t.type !== c.type && t.type !== 'neutral' && t.hp > 0 && !t.hidden; });
  var dist = function(t) { var p = (mapState.tokens || {})[t.id]; return pos && p ? gapFt(pos, p) + (wallIn(pos, p) ? 500 : 0) : null; }; // behind a wall is as good as miles away
  // A roper grabs from afar, reels in and only then bites
  var reel = acts.findIndex(function(a) { return a.name === 'Reel'; }), caught = reel >= 0 && theirTurn(c) && !brokenRules(c, acts[reel]).length && (c.turnUsed || {}).attacksMade ? heldBy(c).filter(function(t) { return dist(t) > 5; }) : [];
  if (caught.length && !acts.some(function(a) { return a.applyCondition === 'Restrained' && !brokenRules(c, a).length && foes.some(function(t) { return !gripOn(t) && dist(t) !== null && dist(t) <= a.range; }); })) {
    if (quiet) document.getElementById('suggest-btn').hidden = true; box.innerHTML = '<div class="item-row" style="border-bottom:0;margin-bottom:8px;"><div class="grow"><b>Reel</b><small>' + esc(cap(sayNames(caught.map(function(t) { return t.name; }))) + (caught.length === 1 ? ' is' : ' are') + ' in its grip and still out of reach') + '</small></div><button class="btn btn-gold btn-sm" onclick="dmRunAction(' + combatantId + ',' + reel + ')">Do it</button></div>'; return true;
  }
  var M = multiOf(c), swung = (c.turnUsed || {}).swung || {}, swings = function(a) { var k = plainName(a.name), most = M && (M.most[k] || (M.only ? 1 : 0)); return most ? Math.max(1, Math.min(mult, most - (swung[k] || 0))) : mult; };
  var eyes = acts[0] && acts[0].rays && theirTurn(c) && !brokenRules(c, acts[0]).length && rayTargets(c, 120);
  if (eyes && eyes.length) { if (quiet) document.getElementById('suggest-btn').hidden = true; box.innerHTML = '<div class="item-row" style="border-bottom:0;margin-bottom:8px;"><div class="grow"><b>Eye rays</b><small>' + esc(cap(sayNames(eyes.slice(0, 4).map(function(t) { return t.name; }))) + (eyes.length === 1 ? ' is' : ' are') + ' in sight') + '</small></div><button class="btn btn-gold btn-sm" onclick="dmRunAction(' + combatantId + ',0)">Do it</button></div>'; var same = box.nextElementSibling; if (same && same.querySelector('b') && same.querySelector('b').textContent === 'Eye rays') same.hidden = true; return true; }
  acts.forEach(function(a, i) {
    if (acts[0].rays && / Ray$/.test(a.name)) return;
    if (a.kind !== 'attack' || !a.dice && !a.applyCondition || a.cost === 'reaction' || (a.cost === 'legendary') === (combatants[currentTurn] === c) || brokenRules(c, a).length && theirTurn(c) || spentWhy(c, a)) return;
    if (a.area) {
      var aim = areaAims(c, a)[0]; if (!aim || aim.far || !aim.foes) return;
      if (!a.dice && a.applyCondition && foes.every(function(t) { return aim.hit.indexOf(t.id) < 0 || hasCond(t, a.applyCondition) || shrugsOff(t, a.applyCondition, c); })) return; // they all have it already
      var each = (avgDiceExpr(a.dice) || 12) * 0.75, s0 = 1000 + each * aim.score * 1.3 - (a.level || 0) * 2;
      if (!best || s0 > best.score) best = { score: s0, i: i, a: a, n: aim.foes, t: foes.find(function(t) { return aim.hit.indexOf(t.id) >= 0; }), why: ['catches ' + (aim.foes === 1 ? 'one of them' : aim.foes + ' of them')] };
      return;
    }
    var melee = (a.range || 5) <= 10 && !a.spell, exp = (avgHit(a) || 8) * (melee ? swings(a) : 1), far = reel >= 0 && a.applyCondition && theirTurn(c) ? 40 : 0;
    foes.forEach(function(t) {
      if (whyNotThem(c, a, t) || a.only && a.only !== t.id || !a.dice && hasCond(t, a.applyCondition)) return;
      var d = dist(t), near = d === null || d <= (a.thrown || a.range || 5), ctx = a.forcesSave ? { net: 0 } : computeAttackContext(c, t, a);
      var go = near || a.spell || combatActive && !theirTurn(c) ? null : walkUp(c, t, a);
      var bonus = a.forcesSave ? saveBonusFor(t, a.saveAbility || 'dex', c) : 0, odds = Math.max(0.05, Math.min(0.95, a.auto ? 0.95 : a.forcesSave ? ((a.saveDC || 13) - 1 - bonus) / 20 : (21 - (acNow(t) || 13) + (a.bonus || 0)) / 20)); // how likely it is to work on them
      var s = (near ? 1000 : go ? 1000 - go.ft * 0.05 - go.free.length * 30 + (go.charge ? (avgDiceExpr(go.charge.dice) || 0) + 6 : 0) : -(d - (a.range || 5))) + (t.maxHp - t.hp) * 0.25 - t.hp * 0.2 + ((t.hp <= exp ? 40 : 0) + (a.dice ? exp : 0) + (a.applyCondition && !hasCond(t, a.applyCondition) && !shrugsOff(t, a.applyCondition, c) ? 14 + far : 0)) * odds * 1.6 + (ctx.net || 0) * 4;
      if (best && s <= best.score) return;
      var low1 = foes.filter(function(f) { var fd = dist(f); return fd === null || fd <= (a.range || 5); }).sort(function(x, y) { return x.hp - y.hp; })[0];
      best = { score: s, i: i, a: a, t: t, go: go, far: !near && !go, why: [go ? (go.charge ? (go.charge.leap ? 'pounces from ' : 'charges ') + go.ft + ' ft' + (go.charge.leap ? ' away' : '') + (go.charge.dice ? ' for ' + go.charge.dice + ' more' : '') + (go.charge.save ? ', and they save or fall' : '') : 'walks ' + go.ft + ' ft to get there') + (go.free.length ? '. ' + sayNames(go.free.map(function(f) { return f.name; })) + (go.free.length > 1 ? ' get' : ' gets') + ' a free swing at it' : '') : near ? (low1 === t && foes.filter(function(f) { var fd = dist(f); return fd === null || fd <= (a.range || 5); }).length > 1 ? 'the weakest one in reach' : 'in reach') : 'too far for now, so move first', t.hp <= exp && odds >= 0.4 ? 'could drop them' : '', a.forcesSave && odds >= 0.6 ? 'they\'ll probably fail the save' : '', ctx.net > 0 ? 'with advantage' : ctx.net < 0 ? 'at a disadvantage, still the best shot' : ''].filter(Boolean) };
    });
  });
  if (!best) acts.forEach(function(a, i) {
    var hurt = a.kind === 'heal' && !spentWhy(c, a) && combatants.filter(function(t) { return t.type === c.type && t.hp > 0 && t.hp < t.maxHp * 0.5; }).sort(function(x, y) { return x.hp / x.maxHp - y.hp / y.maxHp; })[0];
    if (hurt && !best) best = { i: i, a: a, t: hurt, why: ['badly hurt, ' + hurt.hp + ' of ' + hurt.maxHp + ' HP'] };
  });
  if ((!best || best.far) && combatActive && !theirTurn(c)) { // nobody in reach of a legendary action: some can walk with one
    var step = acts.findIndex(function(a) { return a.name === 'Move' && a.cost === 'legendary' && !spentWhy(c, a) && !tookLegendary(c); });
    best = null; if (step >= 0 && foes.length) { box.innerHTML = '<div class="item-row" style="border-bottom:0;margin-bottom:8px;"><div class="grow"><b>Move</b><small>Nobody is in reach. It can come closer, or get away</small></div><button class="btn btn-gold btn-sm" onclick="dmRunAction(' + combatantId + ',' + step + ')">Do it</button></div>'; if (quiet) document.getElementById('suggest-btn').hidden = true; return true; }
  }
  if (best && best.far && pos) { // nobody it can get to this turn: close in, or run
    var nearer = walkNearer(c, foes), dash = !nearer && theirTurn(c) && actionAvailable(c, 'action') && feetLeft(c) < 5 && dashFactor(c) < 2;
    if (nearer || dash) { box.innerHTML = '<div class="item-row" style="border-bottom:0;margin-bottom:8px;"><div class="grow"><b>' + (nearer ? 'Walk ' + nearer.ft + ' ft closer' : 'Dash') + '</b><small>Nobody is in reach this turn</small></div><button class="btn btn-gold btn-sm" onclick="' + (nearer ? 'dmGoAndDo(' + [combatantId, 0, 0, nearer.x, nearer.y, nearer.ft].join() + ')' : 'dmMonsterAction(' + combatantId + ',\'Dash\')') + '">Do it</button></div>'; if (quiet) document.getElementById('suggest-btn').hidden = true; return true; }
    best = null;
  }
  if (quiet) { if (!best) return false; document.getElementById('suggest-btn').hidden = true; }
  box.innerHTML = !best ? '<div class="note" style="margin-bottom:10px;">' + (combatActive && theirTurn(c) && !actionAvailable(c, 'action') && !(c.turnUsed || {}).attacksMade ? 'Its action is used. It can still move, or end the turn.' : foes.length ? 'It can\'t get to anyone right now. It could dodge, or wait for them.' : 'Nobody to go after.') + '</div>'
    : '<div class="item-row" style="border-bottom:0;margin-bottom:8px;"><div class="grow"><b>' + esc(best.a.name + (best.n > 1 ? '' : ' on ' + best.t.name)) + '</b><small>' + esc(cap(best.why.join(', '))) + '</small></div><button class="btn btn-gold btn-sm" onclick="' + (best.go ? 'dmGoAndDo(' + [combatantId, best.i, best.t.id, best.go.x, best.go.y, best.go.ft].join() + ')' : 'dmRunAction(' + combatantId + ',' + best.i + ',' + best.t.id + ')') + '">Do it</button></div>';
  return true;
}

// ── The stat block, for reading ──────────────────────────────
function statBlock(x) {
  var s = statsFor(x), P = function(b, t) { return t ? '<p><b>' + esc(b) + '.</b> ' + esc(t) + '</p>' : ''; }, own = typeof x === 'object' && x.actions;
  if (!s) return (own || []).map(function(a) { return P(a.name, cap(actionLine(a))); }).join('');
  var list = function(o) { return o && Object.keys(o).map(function(k) { return cap((ABILITY[k] || k.replace(/_/g, ' ')).toLowerCase()) + ' ' + signed(o[k]); }).join(', '); };
  var acts = own && own.length ? own.map(function(a) { var f = (s.actions || []).find(function(y) { return y.name === a.name && (y.cost || '') === (a.cost || ''); }); return Object.assign({}, a, { text: f && f.text }); }) : s.actions || [];
  var A = function(a) { return P(a.name + (a.recharge ? ' (recharge ' + (a.recharge < 6 ? a.recharge + ' to 6' : '6') + ')' : a.perDay ? ' (' + a.perDay + ' a day)' : ''), (a.kind === 'other' || a.forcesSave) && a.text ? a.text : [cap(actionLine(a)), a.text].filter(Boolean).join('. ')); };
  var leg = acts.filter(function(a) { return a.cost === 'legendary'; });
  return (s.ab ? '<table class="ab-table"><tr>' + AB_KEYS.map(function(k) { return '<th>' + k.toUpperCase() + '</th>'; }).join('') + '</tr><tr>' + s.ab.map(function(n) { return '<td>' + n + ' (' + signed(Math.floor((n - 10) / 2)) + ')</td>'; }).join('') + '</tr></table>' : '') +
    P('Speed', s.speed) + P('Saves', list(s.saves)) + P('Skills', list(s.skills)) + P('Resists', (s.resist || []).join(', ')) + P('Immune to', (s.immune || []).concat(s.noCond || []).join(', ').toLowerCase()) + P('Weak to', (s.vuln || []).join(', ')) + (s.note ? '<p>' + esc(s.note) + '.</p>' : '') +
    P('Senses', s.senses) + P('Speaks', s.languages) + (s.legendaryResist ? P('Legendary resistance', s.legendaryResist + ' a day: turns a failed save into a good one') : '') + P('Attacks', s.multiText) +
    acts.filter(function(a) { return a.cost !== 'legendary'; }).map(A).join('') +
    (s.cast ? P('Spells', 'save DC ' + s.cast.dc + ', ' + signed(s.cast.hit) + ' to hit. ' + s.cast.spells.map(function(n) { return n + (s.cast.daily && s.cast.daily[n] ? ' (' + s.cast.daily[n] + ' a day)' : ''); }).join(', ')) : '') +
    (s.traits || []).map(function(t) { return P(t.name, t.text); }).join('') + (s.reactions || []).map(function(t) { return P(t.name + ' (reaction)', t.text); }).join('') +
    (leg.length ? '<div class="act-head">Legendary actions, ' + s.legendary + ' a round</div>' + leg.map(A).join('') : '');
}

// ── The editor ───────────────────────────────────────────────
var AREA_KINDS = [['', 'One creature'], ['cone', 'Cone'], ['line', 'Line'], ['cube', 'Cube in front of it'], ['ball', 'Blast at a point'], ['self', 'All around it']];
function dmEditActions(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c) return;
  shut('dm-act-modal'); if (c.type !== 'ally') learnStats(c);
  var num = function(id, label, v, max) { return '<div class="field-group"><label for="' + id + '">' + label + '</label><input id="' + id + '" type="number" min="0" max="' + max + '" value="' + v + '"></div>'; };
  window.__aeWas = (c.actions || []).slice();
  popup('dm-actedit-modal', 840, 2650, '<h3>' + esc(c.name) + '</h3>' +
    '<div class="ae-row ae-head"><span>Name</span><span>Does</span><span>Reach</span><span>To hit</span><span>Dice</span><span>Damage</span><span>Costs</span><span></span></div>' +
    '<div id="ae-rows">' + ((c.actions || []).length ? c.actions : [{ bonus: 4 }]).map(aeRow).join('') + '</div>' +
    '<button class="btn btn-ghost btn-sm mt-2" onclick="dmAddActionRow()">Add another</button>' +
    '<div class="grid-3 mt-3"><div class="field-group"><label for="ae-creaturetype">Kind of creature</label><select id="ae-creaturetype">' +
      ['', 'aberration','beast','celestial','construct','dragon','elemental','fey','fiend','giant','humanoid','monstrosity','ooze','plant','undead'].map(function(t) { return '<option value="' + t + '"' + ((c.creatureType || '') === t ? ' selected' : '') + '>' + (t ? cap(t) : 'Not set') + '</option>'; }).join('') + '</select></div>' +
    '<div class="field-group"><label for="ae-look">Looks like, in 3D</label><input id="ae-look" list="ae-looks" value="' + esc(c.look || '') + '" placeholder="' + esc(baseCreatureName(c.name)) + '"><datalist id="ae-looks">' + MONSTER_DB.map(function(m) { return '<option value="' + esc(m.name) + '">'; }).join('') + '</datalist></div>' +
    num('ae-multi', 'Attacks per action', c.multiattack || 1, 7) + '</div>' +
    '<div class="field-group mt-2" style="max-width:320px;"><label for="ae-owner">A player runs it (a summon or pet)</label><input id="ae-owner" list="ae-heroes" value="' + esc(c.owner || '') + '" placeholder="Nobody, you do"><datalist id="ae-heroes">' + party.map(function(p) { return '<option value="' + esc(p.name) + '">'; }).join('') + '</datalist></div>' +
    '<details class="mt-3"' + (c.legendary || c.legendaryResist || (c.lairActions || []).length || (c.phases || []).length ? ' open' : '') + '><summary>It\'s a boss</summary>' +
      '<div class="grid-2 mt-2">' + num('ae-legmax', 'Legendary actions a round', (c.legendary && c.legendary.max) || 0, 5) + num('ae-legres', 'Legendary resistances a day', (c.legendaryResist && c.legendaryResist.max) || 0, 9) + '</div>' +
      '<div class="field-group mt-2"><label for="ae-lair">Lair actions, one a line. You\'re offered them at the top of each round.</label><textarea id="ae-lair" placeholder="Roots grab everyone within 15 ft, Strength save DC 15">' + esc((c.lairActions || []).join('\n')) + '</textarea></div>' +
      '<div class="field-group mt-2"><label for="ae-phases">When its HP drops to this percent, remind me</label><textarea id="ae-phases" placeholder="50: takes to the air and breathes fire&#10;25: attacks with advantage from here on">' + esc((c.phases || []).map(function(p) { return p.pct + ': ' + p.note; }).join('\n')) + '</textarea></div>' +
    '</details><div class="modal-btns"><button class="btn btn-gold" onclick="dmSaveActions(' + combatantId + ')">Save</button><button class="btn btn-ghost" onclick="shut(\'dm-actedit-modal\')">Cancel</button></div>', function() {});
}
function aeRow(a, n) {
  var opt = function(v, t, on) { return '<option value="' + v + '"' + (on ? ' selected' : '') + '>' + t + '</option>'; }, kind = a.kind === 'heal' ? 'heal' : a.kind === 'other' ? 'other' : a.forcesSave ? 'save' : 'attack', ar = a.area ? (a.area.shape === 'sphere' ? (a.area.self ? 'self' : 'ball') : a.area.shape) : '';
  return '<div class="ae-item" data-was="' + (n === undefined ? '' : n) + '" data-kind="' + kind + '"><div class="ae-row"><input class="ae-name" aria-label="Name" value="' + esc(a.name || '') + '" placeholder="Bite">' +
    '<select class="ae-kind" aria-label="What it does" onchange="this.closest(\'.ae-item\').dataset.kind=this.value">' + opt('attack', 'Attack', kind === 'attack') + opt('save', 'They save', kind === 'save') + opt('heal', 'Heal', kind === 'heal') + opt('other', 'Other', kind === 'other') + '</select>' +
    '<input class="ae-range" type="number" aria-label="Reach in feet" value="' + (a.range || (a.area && a.area.range) || 5) + '"><input class="ae-bonus" type="number" aria-label="To hit" value="' + (a.bonus || 0) + '">' +
    '<input class="ae-dice" aria-label="Dice" value="' + esc(a.dice || '') + '" placeholder="2d6+3">' +
    '<select class="ae-type" aria-label="Damage type">' + opt('', 'Any', !a.damageType) + DAMAGE_TYPES.map(function(t) { return opt(t, cap(t), a.damageType === t); }).join('') + '</select>' +
    '<select class="ae-cost" aria-label="Costs">' + opt('action', 'Action', !a.cost || a.cost === 'action') + opt('bonus', 'Bonus', a.cost === 'bonus') + opt('legendary', 'Legendary', a.cost === 'legendary') + opt('reaction', 'Reaction', a.cost === 'reaction') + '</select>' +
    '<button class="x" aria-label="Remove this" onclick="this.closest(\'.ae-item\').remove()">✕</button></div>' +
    '<div class="ae-save"><select class="ae-ab" aria-label="Which save">' + AB_KEYS.map(function(k) { return opt(k, ABILITY[k] + ' save', low(a.saveAbility || 'dex') === k); }).join('') + '</select><label>DC <input class="ae-dc" type="number" value="' + (a.saveDC || 13) + '"></label>' +
    '<select class="ae-shape" aria-label="Who it catches">' + AREA_KINDS.map(function(k) { return opt(k[0], k[1], ar === k[0]); }).join('') + '</select><label><input class="ae-ft" type="number" step="5" value="' + ((a.area && a.area.ft) || 15) + '"> ft</label>' +
    '<select class="ae-half" aria-label="On a good save">' + opt('1', 'Half on a save', a.saveHalf !== false && (a.saveHalf || !a.name)) + opt('', 'Nothing on a save', a.name && !a.saveHalf) + '</select>' +
    '<select class="ae-cond" aria-label="On a failed save">' + opt('', 'No condition', !a.applyCondition) + ['Prone', 'Poisoned', 'Blinded', 'Restrained', 'Grappled', 'Paralyzed', 'Stunned', 'Unconscious', 'Incapacitated', 'Frightened', 'Charmed', 'Petrified', 'Slowed'].map(function(k) { return opt(k, k, a.applyCondition === k); }).join('') + '</select>' +
    '<select class="ae-back" aria-label="How often">' + opt('', 'Any time', !a.recharge && !a.perDay) + opt('r5', 'Back on a 5 or 6', a.recharge && a.recharge < 6) + opt('r6', 'Back on a 6', a.recharge === 6) + opt('d1', 'Once a day', a.perDay === 1) + (a.perDay > 1 ? opt('d' + a.perDay, a.perDay + ' a day', true) : '') + '</select></div></div>';
}
function dmAddActionRow() {
  var rows = document.getElementById('ae-rows'); rows.insertAdjacentHTML('beforeend', aeRow({ bonus: 4 }));
  rows.lastElementChild.querySelector('input').focus();
}
function readActionRow(row) {
  var g = function(k) { return row.querySelector('.ae-' + k).value.trim(); }, name = g('name'); if (!name) return null;
  // Start from what it was, so poison, riders and the like survive an edit
  var was = row.dataset.was !== '' ? window.__aeWas[+row.dataset.was] : null, kind = g('kind'), dice = g('dice'), a = Object.assign({}, was || {}, { name: name, kind: kind === 'save' ? 'attack' : kind, bonus: parseInt(g('bonus')) || 0, dice: dice });
  delete a.improvised; delete a.cost; if (g('cost') !== 'action') a.cost = g('cost');
  if (kind === 'attack' && !dice && !(was && was.noDamage)) a.dice = '1d6'; if (dice) delete a.noDamage;
  if (kind === 'heal' && !dice) a.dice = '1d8';
  a.damageType = g('type') || (kind === 'attack' || kind === 'save' ? inferDamageType(name) : ''); if (!a.damageType) delete a.damageType;
  if (!a.dice) delete a.dice;
  a.range = parseInt(g('range')) || 5; if (was && !was.range && a.range === ((was.area && was.area.range) || 5)) delete a.range;
  if (kind === 'other') delete a.bonus;
  if (kind !== 'save') { ['forcesSave', 'area', 'saveHalf'].forEach(function(k) { delete a[k]; }); if (was && was.forcesSave) ['saveAbility', 'saveDC', 'applyCondition', 'saveDuration', 'recharge', 'perDay'].forEach(function(k) { delete a[k]; }); return a; }
  delete a.bonus; delete a.onHitSave;
  a.forcesSave = true; a.saveAbility = g('ab'); a.saveDC = parseInt(g('dc')) || 13; if (g('half')) a.saveHalf = true; else delete a.saveHalf;
  var cond = g('cond'), sh = g('shape'), back = g('back'), foes = was && was.area && was.area.foes;
  if (cond) { if (!was || was.applyCondition !== cond) a.saveDuration = cond === 'Prone' ? undefined : 10; a.applyCondition = cond; if (!a.saveDuration) delete a.saveDuration; } else { delete a.applyCondition; delete a.saveDuration; }
  delete a.area; if (sh) { a.area = { shape: sh === 'ball' || sh === 'self' ? 'sphere' : sh, ft: parseInt(g('ft')) || 15 }; if (sh === 'self') a.area.self = true; if (sh === 'ball') a.area.range = parseInt(g('range')) || 60; if (foes) a.area.foes = true; }
  delete a.recharge; delete a.perDay; if (back[0] === 'r') a.recharge = +back[1]; else if (back[0] === 'd') a.perDay = +back.slice(1);
  return a;
}
function dmSaveActions(combatantId) {
  var c = combatants.find(function(x) { return x.id === combatantId; });
  if (!c) return;
  var val = function(id) { return document.getElementById(id).value.trim(); }, int = function(id) { return parseInt(val(id)) || 0; }, put = function(k, v) { if (v) c[k] = v; else delete c[k]; };
  snapshotBeforeAction('changing ' + c.name);
  c.actions = Array.from(document.querySelectorAll('#ae-rows .ae-item')).map(readActionRow).filter(Boolean);
  put('legendary', int('ae-legmax') && { max: int('ae-legmax'), used: (c.legendary && c.legendary.used) || 0 });
  put('owner', val('ae-owner')); put('creatureType', val('ae-creaturetype')); put('look', val('ae-look')); put('multiattack', int('ae-multi') > 1 && int('ae-multi'));
  var res = int('ae-legres'); put('legendaryResist', res && { max: res, left: c.legendaryResist && c.legendaryResist.max === res ? c.legendaryResist.left : res });
  var lair = parseLairActions(val('ae-lair')), phases = parsePhases(val('ae-phases'));
  phases.forEach(function(p) { var prev = (c.phases || []).find(function(o) { return o.pct === p.pct; }); if (prev && prev.fired) p.fired = true; }); // don't go off twice
  put('lairActions', lair.length && lair); put('phases', phases.length && phases);
  if (c.pet && petOf(c)) petOf(c).p.c = petKeep(c);
  shut('dm-actedit-modal'); renderCombatants();
  if (window.cloudSave) window.cloudSave();
}
