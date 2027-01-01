// What monsters do by nature: the traits in their stat block that change a fight and are easy to forget.
// The text in monster-stats.js is the truth; numbers are read out of it. The rest is listed in the Act menu.
var HANDLED = /^(Undead Fortitude|Relentless|Regeneration|Pack Tactics|Blood Frenzy|Martial Advantage|Sneak Attack|Surprise Attack|Death Burst|Death Throes|Sunlight Sensitivity|Sunlight Weakness|Magic Resistance|Magic Weapons|Brave|Fey Ancestry|Legendary Resistance|Stench|Fear Aura|Heated Body|Fire Aura|Fire Absorption|Lightning Absorption|Confusing Gaze|Turn Immunity|Turn Resistance|Turn Defiance|Evasion|Avoidance|Displacement|Blurred Movement|Flyby|Brute|Invisibility|Misty Escape|Nimble Escape|Cunning Action|Shadow Stealth|Reckless|Keen |Two Heads|Two-Headed|Dark Devotion|Gnome Cunning|Duergar Resilience|Stubborn Heart|Sure-Footed|Assassinate|Ambusher|Out of Nowhere|Grappler|Rampage|Aggressive|Light on the Feet|Too Tough to Fall|Berserk|Aversion of Fire|Freeze$|Gibbering|Aberrant Ground|Horrific Appearance|Unnerving Mask|Foul Ground|Incorporeal Movement|Air Form|Water Form|Fire Form|Swarm|Acid Absorption|Rust Metal|Corrode Metal|Corrosive Form|Petrifying Gaze|Split|Parry|Web Walker|Devil's Sight|Reactive$|Hellish Weapons|Angelic Weapons|Heated Weapons|Only Mist|Shove a Goblin|Antimagic Eye|Dead Eye|Limited Magic Immunity|Reflective Carapace|Immutable Form|Reactive Heads|Barbed Hide|Won't Go Down|Second Breath|Divine Eminence|Consume Life|Feeds on Death)/;
function natural(c, name) {
  var sh = c && shapeOf(c), s = !c ? null : sh ? MONSTER_STATS[sh.name] : c.type === 'ally' && heroOf(c) ? null : statsFor(c); // a druid as a wolf hunts like one
  return (s && (s.traits || []).find(function(t) { return t.name.indexOf(name) === 0; })) || null;
}
// Hard to hit by nature: a displacer beast (until something hits it), a quickling
function blurs(t) {
  var tr = natural(t, 'Displacement') || natural(t, 'Blurred Movement');
  return tr && !t.gaveAway && combatantCanAct(t).ok && combatantSpeedFt(t, parseInt(t.speed, 10) || 30) > 0 ? tr.name : '';
}
// Half the damage on a save: these take none, and half when they fail
function slipsAway(c, ability) { return combatantCanAct(c).ok && (low(ability) === 'dex' && (knows(heroOf(c), 'Evasion') || natural(c, 'Evasion')) ? 'Evasion' : natural(c, 'Avoidance') ? 'Avoidance' : ''); }
function numIn(t, re) { var m = t && t.text.match(re); return m ? m[1] : null; }
// Somebody on c's side, up and able, right next to t
function friendBeside(c, t) {
  var tok = mapState.tokens || {}, b = tok[t.id]; if (!b) return false;
  return combatants.some(function(x) { return x !== c && x !== t && x.type === c.type && x.hp > 0 && !x.hidden && tok[x.id] && gapFt(tok[x.id], b) <= 5 && combatantCanAct(x).ok; });
}
// Why this creature has advantage on this attack, or ''
function hunts(c, t, melee) {
  if (natural(c, 'Pack Tactics') && friendBeside(c, t)) return 'the pack is on them';
  if (strikesFirst(c, t)) return strikesFirst(c, t);
  if (natural(c, 'Grappler') && gripOn(t) && String(gripOn(t).by) === String(c.id)) return 'it has hold of them';
  if (melee && clungTo(c) === t) return 'it hangs on to them';
  if (melee && natural(c, 'Blood Frenzy') && t.hp < (t.maxHp || 0)) return 'it smells blood';
  return '';
}
// Daylight on the table: open ground, by day, and no rain or fog in the way
function inSun() {
  var s = liveScene(); if (!openSky() || (s ? s.time : skyAt(hourNow())) !== 'day') return false;
  return !(s ? s.weather || s.fog > 0.4 : weatherNow && weatherNow.sky);
}
// What the sun does to somebody: 'eyes' (attacks and Perception), 'checks' (attacks and every check), 'all' (saves too)
function sunHurts(c) {
  var t = natural(c, 'Sunlight') || natural(c, 'Vampire Weaknesses'); if (!t || !inSun()) return '';
  return /^Vampire/.test(t.name) ? (/disadvantage on attack rolls and ability/.test(t.text) ? 'checks' : '') : /saving throws/.test(t.text) ? 'all' : 'eyes';
}
// Extra dice on a hit, each once a turn
function natureRiders(c, t, a, once) {
  if (a.spell || a.kind !== 'attack' || !a.dice) return;
  var add = function(name) { var tr = natural(c, name), d = numIn(tr, /\((\d+d\d+)\)/); if (d) once(name, { dice: d, type: a.damageType || '', label: name }); };
  if (natural(c, 'Martial Advantage') && friendBeside(c, t)) add('Martial Advantage');
  if (natural(c, 'Sneak Attack')) { var net = computeAttackContext(c, t, a).net; if (net > 0 || net === 0 && friendBeside(c, t)) add('Sneak Attack'); }
  if (round === 1 && t.surprised) add('Surprise Attack');
  var run = chargeOf(c, t, a), rd = run && numIn(run, /extra \d+ \((\d+d\d+)\)/); if (rd) once('Charge', { dice: rd, type: a.damageType || '', label: 'the charge' });
}

// ── Not dead yet ─────────────────────────────────────────────
// Asked when damage would bring a creature to 0. True: it stays at 1 HP, for now or for good
function staysUp(c, taken, o, notes) {
  if (o.sure) return false; if (driftsOff(c, notes)) return true;
  if (c.fort) { c.fort.dmg += taken; return true; } // the fire on the same sword
  var r = natural(c, 'Relentless'), most = parseInt(numIn(r, /takes (\d+) damage or less/), 10);
  if (most && taken <= most && !c.gritted) { c.gritted = true; notes.push(c.name + ' is too stubborn to fall'); return true; }
  if (!natural(c, 'Undead Fortitude') || o.crit || lastHurt.id === c.id && lastHurt.type === 'radiant' || saveBonusFor(c, 'con') + 20 < 5 + taken) return false;
  c.fort = { dmg: taken }; notes.push(c.name + ' sways on its feet');
  setTimeout(function() { // after everything this hit brings
    if (!c.fort || combatants.indexOf(c) < 0) return; var dc = 5 + c.fort.dmg, b = saveBonusFor(c, 'con');
    requestRolls('Does ' + c.name + ' stay up?', [{ id: 'r', label: c.name + ', Constitution save', sub: 'DC ' + dc + ', ' + signed(b), adv: saveAdvFor(c, false, 'con') }], function(res) {
      c = combatants.find(function(x) { return x.id === c.id; }); if (!c || !c.fort) return; delete c.fort;
      var up = res.r + b >= dc; if (!up) c.hp = 0;
      logCombat(c.name + (up ? ' should be dead, but gets back up' : ' goes down for good'), up ? 'round' : 'death', (res.r + b) + ' against DC ' + dc);
      showToast(c.name + (up ? ' stays up with 1 HP' : ' goes down'), 'info'); renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow();
    });
  }, 0);
  return true;
}

// ── The start of its turn ────────────────────────────────────
var lastHurt = {};
function hurtWith(c, type) { lastHurt = { id: c.id, type: low(type || '') }; flinches(c, lastHurt.type); if (c.type !== 'ally' && /^(acid|fire|radiant)$/.test(lastHurt.type)) { c.hurtBy = c.hurtBy || []; if (c.hurtBy.indexOf(lastHurt.type) < 0) c.hurtBy.push(lastHurt.type); } }
function knit(c) {
  var t = natural(c, 'Regeneration'), n = parseInt(numIn(t, /regains (\d+)/), 10), by = c.hurtBy || []; delete c.hurtBy;
  if (!n || c.hp <= 0 || c.hp >= c.maxHp || (mistOf(c) || {}).dying) return;
  var stop = by.find(function(x) { return new RegExp('takes [^.]*' + x).test(t.text); });
  if (stop) { logCombat(c.name + '\'s wounds don\'t close this time', 'info', 'took ' + stop + ' damage'); return; }
  var got = Math.min(n, c.maxHp - c.hp); c.hp += got; logCombat(c.name + '\'s wounds close', 'heal', got + ' HP back, ' + t.name.toLowerCase()); showToast(c.name + ' heals ' + got, 'info');
}

// ── Its last breath ──────────────────────────────────────────
function lastBreath(c) {
  var t = natural(c, 'Death Burst') || natural(c, 'Death Throes'), at = (mapState.tokens || {})[c.id]; if (!t || !at || !combatActive) return;
  var m = t.text.match(/within (\d+) (?:ft|feet)[\s\S]*?DC (\d+) (\w+)/), hurt = t.text.match(/\((\d+d\d+)\) (\w+) damage/); if (!m) return;
  var near = combatants.filter(function(x) { var p = mapState.tokens[x.id]; return x !== c && x.hp > 0 && !x.hidden && p && gapFt(at, p) <= +m[1]; });
  logCombat(c.name + ' bursts as it dies', 'damage'); if (!near.length) return;
  var amount = hurt ? rollDiceExpr(hurt[1]).total : 0, o = hurt ? { half: { amount: amount, type: hurt[2], onSave: /half as much/.test(t.text) ? 'half' : 'none' } } : /blinded|restrained/.test(t.text) ? { condition: /blinded/.test(t.text) ? 'Blinded' : 'Restrained', duration: /its next turn/.test(t.text) ? 1 : 10 } : null; if (!o) return;
  near.forEach(function(x) { promptSave(x, low(m[3]).slice(0, 3), +m[2], Object.assign({ source: c.name + ' bursts', prompt: c.name + ' bursts right next to you. Roll a d20.' }, o)); });
}

// What the app doesn't do by itself, to read in the Act menu
function natureNotes(c) {
  var hush = silenced(c) ? '<p class="note">' + (inField(mapState.tokens[c.id]) ? 'It stands ' + fieldSays(mapState.tokens[c.id]) + ', so its magic does nothing.' : fx(c, 'dumb') ? 'Its mind is a mess, so it can\'t cast.' : 'It stands in a Silence, so it can\'t speak a spell.') + '</p>' : '';
  var s = c.type !== 'ally' && !shapeOf(c) ? statsFor(c) : null, list = ((s && s.traits) || []).filter(function(t) { return !HANDLED.test(t.name) && !/^(Charge|Pounce|Trampling Charge)/.test(t.name) && !/^Spellcasting|^Innate Spell/.test(t.name); });
  return hush + (list.length ? '<details class="act-spells"><summary>What else it can do: ' + esc(list.map(function(t) { return low(t.name.replace(/\s*\(.*/, '')); }).join(', ')) + '</summary>' + list.map(function(t) { return '<p class="mt-2"><b>' + esc(t.name) + '.</b> ' + esc(t.text) + '</p>'; }).join('') + '</details>' : '');
}
