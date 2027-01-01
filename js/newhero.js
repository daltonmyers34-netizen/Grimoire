// ============================================================
// NEW HERO — make a character in a few taps, on a phone or on the DM's laptop.
// Shared by both pages: needs only js/data/classes.js and js/spell-text.js.
// The maker hands over choices (`ch`); buildHero(ch), on the DM's side, turns them into a character.
// ============================================================
var HERO_AB = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
var HERO_SKILLS = { acrobatics: 'dex', animal_handling: 'wis', arcana: 'int', athletics: 'str', deception: 'cha', history: 'int', insight: 'wis', intimidation: 'cha', investigation: 'int', medicine: 'wis', nature: 'int', perception: 'wis', performance: 'cha', persuasion: 'cha', religion: 'int', sleight_of_hand: 'dex', stealth: 'dex', survival: 'wis' };
var CASTS_WITH = { Bard: 'cha', Cleric: 'wis', Druid: 'wis', Paladin: 'cha', Ranger: 'wis', Sorcerer: 'cha', Warlock: 'cha', Wizard: 'int' };
var LIST_LETTER = { Bard: 'B', Cleric: 'C', Druid: 'D', Paladin: 'P', Ranger: 'R', Sorcerer: 'S', Warlock: 'L', Wizard: 'W' };
// Armor: AC, and how much Dexterity still counts
var ARMOR_AC = { padded: [11, 9], 'studded leather': [12, 9], leather: [11, 9], hide: [12, 2], 'chain shirt': [13, 2], 'scale mail': [14, 2], breastplate: [14, 2], 'half plate': [15, 2], 'ring mail': [14, 0], 'chain mail': [16, 0], splint: [17, 0], plate: [18, 0] };
function armorDex(name) { var n = String(name || '').toLowerCase(), k = Object.keys(ARMOR_AC).filter(function(a) { return n.indexOf(a) >= 0; })[0]; return k ? ARMOR_AC[k][1] : 9; } // the most Dexterity can add
// Spells worth having, best first within each level. Used by "Pick for me"
var GOOD_SPELLS = {
  Bard: ['Vicious Mockery', 'Minor Illusion', 'Light', 'Mage Hand', 'Healing Word', 'Faerie Fire', 'Charm Person', 'Thunderwave', 'Sleep', 'Detect Magic', 'Hold Person', 'Invisibility', 'Lesser Restoration', 'Shatter', 'Suggestion', 'Hypnotic Pattern', 'Dispel Magic', 'Fear', 'Bestow Curse', 'Greater Invisibility', 'Polymorph', 'Dimension Door', 'Mass Cure Wounds', 'Hold Monster', 'Synaptic Static', 'Irresistible Dance', 'Mass Suggestion', 'Teleport', 'Forcecage', 'Power Word Stun', 'Feeblemind', 'Foresight', 'Power Word Kill'],
  Cleric: ['Sacred Flame', 'Guidance', 'Light', 'Thaumaturgy', 'Bless', 'Healing Word', 'Cure Wounds', 'Guiding Bolt', 'Shield of Faith', 'Command', 'Spiritual Weapon', 'Hold Person', 'Lesser Restoration', 'Aid', 'Spirit Guardians', 'Revivify', 'Dispel Magic', 'Mass Healing Word', 'Banishment', 'Death Ward', 'Guardian of Faith', 'Freedom of Movement', 'Mass Cure Wounds', 'Flame Strike', 'Greater Restoration', 'Raise Dead', 'Heal', "Heroes' Feast", 'Fire Storm', 'Regenerate', 'Holy Aura', 'Mass Heal'],
  Druid: ['Produce Flame', 'Guidance', 'Shillelagh', 'Healing Word', 'Entangle', 'Faerie Fire', 'Cure Wounds', 'Goodberry', 'Thunderwave', 'Moonbeam', 'Pass Without Trace', 'Lesser Restoration', 'Spike Growth', 'Conjure Animals', 'Call Lightning', 'Dispel Magic', 'Sleet Storm', 'Polymorph', 'Ice Storm', 'Wall of Fire', 'Conjure Woodland Beings', 'Mass Cure Wounds', 'Conjure Elemental', 'Greater Restoration', 'Insect Plague', 'Heal', 'Sunbeam', 'Fire Storm', 'Reverse Gravity', 'Sunburst', 'Shapechange'],
  Paladin: ['Bless', 'Cure Wounds', 'Shield of Faith', 'Command', 'Divine Favor', 'Protection from Evil and Good', 'Find Steed', 'Lesser Restoration', 'Aid', 'Magic Weapon', 'Revivify', 'Dispel Magic', 'Remove Curse', 'Daylight', 'Death Ward', 'Banishment', 'Destructive Wave', 'Raise Dead'],
  Ranger: ["Hunter's Mark", 'Cure Wounds', 'Goodberry', 'Fog Cloud', 'Pass Without Trace', 'Spike Growth', 'Lesser Restoration', 'Silence', 'Conjure Animals', 'Wind Wall', 'Protection From Energy', 'Conjure Woodland Beings', 'Freedom of Movement', 'Tree Stride'],
  Sorcerer: ['Fire Bolt', 'Ray of Frost', 'Light', 'Mage Hand', 'Prestidigitation', 'Shocking Grasp', 'Shield', 'Magic Missile', 'Mage Armor', 'Burning Hands', 'Misty Step', 'Scorching Ray', 'Mirror Image', 'Hold Person', 'Fireball', 'Counterspell', 'Haste', 'Fly', 'Greater Invisibility', 'Polymorph', 'Banishment', 'Wall of Fire', 'Cone of Cold', 'Telekinesis', 'Hold Monster', 'Disintegrate', 'Chain Lightning', 'Finger of Death', 'Teleport', 'Sunburst', 'Power Word Stun', 'Meteor Swarm', 'Wish'],
  Warlock: ['Eldritch Blast', 'Minor Illusion', 'Mage Hand', 'Prestidigitation', 'Hex', 'Hellish Rebuke', 'Charm Person', 'Misty Step', 'Hold Person', 'Mirror Image', 'Counterspell', 'Hypnotic Pattern', 'Fly', 'Banishment', 'Dimension Door', 'Blight', 'Hold Monster', 'Synaptic Static', 'Circle of Death', 'Mass Suggestion', 'Finger of Death', 'Forcecage', 'Power Word Stun', 'Foresight', 'Power Word Kill'],
  Wizard: ['Fire Bolt', 'Mage Hand', 'Light', 'Ray of Frost', 'Minor Illusion', 'Shield', 'Magic Missile', 'Mage Armor', 'Detect Magic', 'Sleep', 'Burning Hands', 'Find Familiar', 'Misty Step', 'Scorching Ray', 'Invisibility', 'Web', 'Mirror Image', 'Hold Person', 'Fireball', 'Counterspell', 'Fly', 'Haste', 'Dispel Magic', 'Hypnotic Pattern', 'Greater Invisibility', 'Polymorph', 'Banishment', 'Dimension Door', 'Ice Storm', 'Wall of Fire', 'Cone of Cold', 'Telekinesis', 'Wall of Force', 'Hold Monster', 'Scrying', 'Disintegrate', 'Chain Lightning', 'Globe of Invulnerability', 'Teleport', 'Forcecage', 'Finger of Death', 'Maze', 'Power Word Stun', 'Mind Blank', 'Wish', 'Meteor Swarm', 'Time Stop', 'Foresight']
};
// Fills up what's still free: a few of every level they can cast, the highest first
function pickSpells(cls, have, L) {
  var out = have.slice(), can = classSpells(cls, L.top), good = (GOOD_SPELLS[typeof cls === 'string' ? cls : listFor(cls)] || []).filter(function(n) { return can.indexOf(n) >= 0; }), count = function(z) { return out.filter(function(n) { return !spellLevel(n) === z; }).length; };
  var next = function(list, lv) { return list.find(function(n) { return spellLevel(n) === lv && out.indexOf(n) < 0; }); };
  [good, can].forEach(function(list) {
    for (var n; count(true) < L.cantrips && (n = next(list, 0));) out.push(n);
    for (var more = true; more && count(false) < L.spells;) { more = false; for (var lv = L.top; lv > 0; lv--) if (count(false) < L.spells && (n = next(list, lv))) { out.push(n); more = true; } }
  });
  return out;
}
var FIGHT_STYLES = { Archery: '+2 to hit with bows', Defense: '+1 AC in armor', Dueling: '+2 damage with one weapon in one hand', 'Great Weapon Fighting': 'Roll 1s and 2s on damage again with a two-handed weapon', Protection: 'Use your shield to spoil a hit on a friend', 'Two-Weapon Fighting': 'Your second weapon hits as hard as your first' };
var STYLE_FROM = { Fighter: [1, 'Archery', 'Defense', 'Dueling', 'Great Weapon Fighting', 'Protection', 'Two-Weapon Fighting'], Paladin: [2, 'Defense', 'Dueling', 'Great Weapon Fighting', 'Protection'], Ranger: [2, 'Archery', 'Defense', 'Dueling', 'Two-Weapon Fighting'] };
// Powers the rules engine acts on, and the level they arrive
var ENGINE_FEATURES = { Barbarian: [[1, 'Rage'], [2, 'Reckless Attack'], [5, 'Extra Attack']], Bard: [[1, 'Bardic Inspiration']], Fighter: [[1, 'Second Wind'], [2, 'Action Surge'], [5, 'Extra Attack']], Monk: [[5, 'Extra Attack']], Paladin: [[2, 'Divine Smite'], [5, 'Extra Attack']], Ranger: [[5, 'Extra Attack']], Rogue: [[1, 'Sneak Attack'], [5, 'Uncanny Dodge']] };

function hMod(v) { return Math.floor(((parseInt(v, 10) || 10) - 10) / 2); }
function hSigned(n) { return (n < 0 ? '−' : '+') + Math.abs(n); }
function hLevel(ch) { return Math.max(1, Math.min(20, parseInt(ch.level, 10) || 1)); }

// ── Two classes ──────────────────────────────────────────────
// pc.also = { cls, lv, sub }: a second class and how many of the hero's levels are in it. pc.cls is the first one and
// pc.level stays the total. halves() gives each class as a hero of its own, so whatever a class brings is asked per half
function halves(pc) {
  var a = pc.also; if (!a || !CLASSES[a.cls] || !(a.lv > 0) || a.cls === pc.cls) return [pc];
  var view = function(cls, sub, lv) { return Object.assign({}, pc, { cls: cls, sub: sub || '', level: Math.max(1, lv), also: null, spells: (pc.spells || []).filter(function(s) { return whose(pc, s) === cls; }) }); };
  return [view(pc.cls, pc.sub, hLevel(pc) - a.lv), view(a.cls, a.sub, a.lv)];
}
function halfOf(pc, cls) { return halves(pc).filter(function(h) { return h.cls === cls; })[0] || null; }
function classLv(pc, cls) { var h = pc && halfOf(pc, cls); return h ? hLevel(h) : 0; }
function subOf(pc, cls) { var h = halfOf(pc, cls); return h && h.sub || ''; }
// Which of the two classes a spell belongs to
function whose(pc, s) {
  var a = pc.also; if (!a || !a.cls) return pc.cls; if (s.of === pc.cls || s.of === a.cls) return s.of;
  var k = SPELL_LISTS[s.name] || '', one = { cls: pc.cls, sub: pc.sub }, on = function(h) { var c = LIST_LETTER[listFor(h)]; return c && k.indexOf(c) > 0; }; return !on(one) && on(a) || !castsWith(one) && castsWith(a) ? a.cls : pc.cls;
}
function classSays(pc) { var h = halves(pc); return h.length > 1 ? h.map(function(x) { return x.cls + ' ' + hLevel(x); }).join(' and ') : pc.cls || ''; }
// The same hero one level further, in the class they pick
function grown(pc, cls) {
  var n = Object.assign({}, pc, { level: hLevel(pc) + 1 }); if (!cls || cls === pc.cls) return n;
  var a = pc.also && pc.also.cls === cls ? pc.also : { cls: cls, lv: 0, sub: '' }; n.also = Object.assign({}, a, { lv: a.lv + 1 }); return n;
}
// The saves each class is good at
var SAVE_PROFICIENCIES = { Barbarian: ['str','con'], Bard: ['dex','cha'], Cleric: ['wis','cha'], Druid: ['int','wis'], Fighter: ['str','con'], Monk: ['str','dex'], Paladin: ['wis','cha'], Ranger: ['str','dex'], Rogue: ['dex','int'], Sorcerer: ['con','cha'], Warlock: ['wis','cha'], Wizard: ['int','wis'] };
// What a second class asks for: 13 or more in these, for the new class and the old one
var SECOND_NEEDS = { Barbarian: ['str'], Bard: ['cha'], Cleric: ['wis'], Druid: ['wis'], Fighter: ['str|dex'], Monk: ['dex', 'wis'], Paladin: ['str', 'cha'], Ranger: ['dex', 'wis'], Rogue: ['dex'], Sorcerer: ['cha'], Warlock: ['cha'], Wizard: ['int'] };
function canLearn(pc, cls) { return [pc.cls, cls].every(function(c) { return (SECOND_NEEDS[c] || []).every(function(k) { return k.split('|').some(function(x) { return (parseInt(pc[x], 10) || 10) >= 13; }); }); }); }
function secondClasses(pc) { return pc.also && pc.also.cls ? [pc.also.cls] : CLASSES[pc.cls] ? Object.keys(CLASSES).filter(function(c) { return c !== pc.cls && canLearn(pc, c); }) : []; }

// A human may take +1 in two scores, a skill and a feat instead of +1 in everything
function featHuman(ch) { return ch.race === 'Human' && !!ch.feated; }
function heroFeat(ch) { return featHuman(ch) && ch.feat && FEATS[ch.feat.name] ? ch.feat : null; }
function raceUps(ch) { var r = HERO_RACES[ch.race], up = {}; if (!r || ch.counted) return up; if (featHuman(ch)) { (ch.picks || []).slice(0, 2).forEach(function(k) { if (HERO_AB[k]) up[k] = 1; }); var f = heroFeat(ch); if (f && HERO_AB[f.ab] && (FEATS[f.name].raise || []).indexOf(f.ab) >= 0) up[f.ab] = (up[f.ab] || 0) + 1; return up; } Object.keys(r.up).forEach(function(k) { up[k] = r.up[k]; }); if (r.pick) (ch.picks || []).slice(0, r.pick).forEach(function(k) { if (HERO_AB[k] && !r.up[k]) up[k] = 1; }); return up; }
function heroScores(ch) { var up = raceUps(ch), s = {}; Object.keys(HERO_AB).forEach(function(k) { var v = parseInt((ch.roll || {})[k], 10); s[k] = Math.max(1, Math.min(30, (v > 0 ? v : 10) + (up[k] || 0))); }); return s; }
function heroHP(ch) { var c = CLASSES[ch.cls], lv = hLevel(ch), die = c ? c.die : 8, con = hMod(heroScores(ch).con); return Math.max(lv, die + con + (lv - 1) * Math.max(1, die / 2 + 1 + con) + (ch.race === 'Hill dwarf' ? lv : 0) + (heroFeat(ch) ? (FEATS[ch.feat.name].hpEach || 0) * lv : 0) + (ch.cls === 'Sorcerer' && /draconic/i.test(ch.sub || '') ? lv : 0)); }
function heroKit(ch) { var c = CLASSES[ch.cls], k = c && ch.kit !== 'none' && c.kits[ch.kit || 0]; return k ? k.slice(1) : []; }
// AC with nothing worn. Barbarians and monks have their own way
function bareAC(cls, s) { return 10 + hMod(s.dex) + (cls === 'Barbarian' ? Math.max(0, hMod(s.con)) : cls === 'Monk' ? Math.max(0, hMod(s.wis)) : 0); }
function heroAC(ch) {
  var s = heroScores(ch), kit = heroKit(ch), dex = hMod(s.dex), ac = bareAC(ch.cls, s), worn = false;
  kit.forEach(function(n) { var k = Object.keys(ARMOR_AC).filter(function(a) { return n.toLowerCase().indexOf(a) === 0; })[0]; if (k) { worn = true; ac = ARMOR_AC[k][0] + (ARMOR_AC[k][1] ? Math.min(dex, ARMOR_AC[k][1]) : 0); } });
  return ac + (kit.some(function(n) { return /shield/i.test(n); }) ? 2 : 0) + (worn && ch.style === 'Defense' ? 1 : 0);
}
// How many of everything this hero may choose
function heroLimits(ch) {
  var c = CLASSES[ch.cls], lv = hLevel(ch), s = heroScores(ch), i = lv - 1, r = HERO_RACES[ch.race] || {}, L = { skills: (c ? c.skills[0] : 2) + 2 + (r.pick ? 2 : featHuman(ch) ? 1 : 0), twice: ch.cls === 'Rogue' ? (lv >= 6 ? 4 : 2) : ch.cls === 'Bard' ? (lv >= 10 ? 4 : lv >= 3 ? 2 : 0) : 0, given: [], cantrips: 0, spells: 0, top: 0 };
  (r.traits || []).forEach(function(t) { if (t === 'Keen Senses') L.given.push('perception'); if (t === 'Menacing') L.given.push('intimidation'); });
  if (halfMage(ch)) { var m = mageLimits(ch); L.cantrips = m[0]; L.spells = m[1]; L.top = m[2]; }
  if (!CASTS_WITH[ch.cls]) return L;
  var half = ch.cls === 'Paladin' || ch.cls === 'Ranger', mod = hMod(s[CASTS_WITH[ch.cls]]); L.top = half ? (lv < 2 ? 0 : Math.ceil(lv / 4)) : Math.min(ch.cls === 'Warlock' ? 5 : 9, Math.ceil(lv / 2));
  L.cantrips = c.cantrips ? c.cantrips[i] : 0; L.spells = !L.top ? 0 : c.known ? c.known[i] : ch.cls === 'Wizard' ? 6 + 2 * i : Math.max(1, mod + (half ? Math.floor(lv / 2) : lv));
  return L;
}
// `h`: a class by name, or a hero. A path can teach a few more, and what it gives for free needn't be picked
function classSpells(h, top) { var hero = typeof h !== 'string', l = LIST_LETTER[hero ? listFor(h) : h], more = hero ? moreToLearn(h) : [], got = hero ? pathSpells(h) : []; return l ? Object.keys(SPELL_LISTS).filter(function(n) { return got.indexOf(n) < 0 && (SPELL_LISTS[n].indexOf(l) > 0 || more.indexOf(n) >= 0) && +SPELL_LISTS[n][0] <= top; }).sort(function(a, b) { return SPELL_LISTS[a][0] - SPELL_LISTS[b][0] || (a < b ? -1 : 1); }) : []; }
function spellLevel(n) { return +(SPELL_LISTS[n] || '0')[0]; }

// ── What a hero can do, from their class, race and level ─────
// [{ name, key, from }]: key finds the full text with readPower
// "Path of the Berserker", "Life domain" and "Berserker", "Life" are the same thing
function subName(t) { return low2(t).replace(/^(the )?((primal )?path|circle|college|oath|way|school) of (the )?|^the | (domain|patron|archetype|bloodline)$/g, '').trim(); }
function heroPowers(pc) {
  var two = halves(pc); if (two.length > 1) { var one = heroPowers(two[0]); return one.concat(heroPowers(two[1]).filter(function(p) { return !one.some(function(q) { return q.key === p.key || q.name === p.name; }); })); }
  var c = CLASSES[pc.cls], lv = hLevel(pc), out = [], add = function(list, from, group) {
    list.forEach(function(g) { if (g[0] > lv) return; var b = g[1].replace(/ \([^)]*\)$/, ''), old = out.filter(function(o) { return o.key === group + '/' + b; })[0]; if (old) old.name = g[1]; else out.push({ name: g[1], key: group + '/' + b, from: from }); });
  };
  if (c) { add(c.gets, pc.cls, pc.cls); var path = pathOf(pc); if (path) add(path.srd ? c.subGets : path.gets, pathName(pc), path.srd ? pc.cls : 'path/' + pc.cls + '/' + pathName(pc)); }
  var r = Object.keys(HERO_RACES).filter(function(k) { return low2(k) === low2(pc.race); })[0]; if (r) add(HERO_RACES[r].traits.map(function(t) { return [1, t]; }), r, 'Race');
  return out;
}
// Spells nobody finishes in the middle of a fight, by how long they take (SRD). '' for the rest
var LONG_CASTS = [
  ['a minute', 'Alarm|Animate Dead|Augury|Commune|Commune With Nature|Conjure Celestial|Conjure Elemental|Conjure Fey|Conjure Minor Elementals|Contact Other Plane|Create Undead|Creation|Dream|Find the Path|Foresight|Geas|Identify|Illusory Script|Imprisonment|Instant Summons|Magic Circle|Magic Jar|Magic Mouth|Magnificent Mansion|Mending|Phantom Steed|Regenerate|Symbol|Teleportation Circle|Tiny Hut|Wind Walk'],
  ['ten minutes', 'Clairvoyance|Catnap|Contingency|Control Weather|Fabricate|Find Steed|Forbiddance|Guards and Wards|Hallucinatory Terrain|Heroes\' Feast|Legend Lore|Mirage Arcane|Planar Ally|Prayer of Healing|Private Sanctum|Scrying'],
  ['an hour', 'Antipathy/Sympathy|Astral Projection|Ceremony|Clone|Find Familiar|Glyph of Warding|Planar Binding|Raise Dead|Reincarnate|Resurrection|True Resurrection'],
  ['eight hours', 'Awaken'], ['twelve hours', 'Simulacrum'], ['a whole day', 'Hallow']];
function castingTime(name) { var n = '|' + low2(name) + '|', hit = LONG_CASTS.find(function(x) { return ('|' + x[1].toLowerCase() + '|').indexOf(n) >= 0; }); return hit ? hit[0] : ''; }
// Dice for a bigger slot. 1d4+1 three times is 3d4+3, and 5d8 with two levels of 1d8 is 7d8 (null when they don't add up to one roll)
function timesDice(dice, n) { return String(dice || '').replace(/^(\d+)d/, function(m, k) { return k * n + 'd'; }).replace(/([+-])\s*(\d+)$/, function(m, s, k) { return s + k * n; }); }
function joinDice(dice, up, n) {
  var re = /^(\d+)d(\d+)\s*([+-]\s*\d+)?$/, num = function(t) { return t ? +t.replace(/\s/g, '') : 0; }, a = String(dice || '').match(re), b = String(up || '').match(re); if (!a || !b || !(n > 0) || a[2] !== b[2]) return null;
  var flat = num(a[3]) + num(b[3]) * n; return (+a[1] + b[1] * n) + 'd' + a[2] + (flat ? (flat > 0 ? '+' : '') + flat : '');
}
function moreDice(dice, up, n) { return joinDice(dice, up, n) || dice || ''; }
function sayDice(dice, up, n) { return n > 0 && up ? joinDice(dice, up, n) || dice + ' plus ' + timesDice(up, n) : dice || ''; }
// The second half of a spell, in a few words, next to its dice
var SPELL_ALSO = { 'ray of frost': 'and slows them by 10 ft', 'chill touch': 'and they can\'t heal for a round', 'shocking grasp': 'and takes their reaction', 'thorn whip': 'and pulls them 10 ft closer', 'vicious mockery': 'and disadvantage on their next attack', 'guiding bolt': 'and advantage for the next attack on them', 'heat metal': 'and they fight badly while it burns', 'harm': 'and lowers their full HP', 'toll the dead': 'with d12s if they\'re hurt', 'feeblemind': 'and they can\'t think', 'disintegrate': 'dust at 0 HP', 'acid splash': 'two side by side', 'chain lightning': 'jumps to three more' };
function low2(t) { return String(t || '').trim().toLowerCase(); }
var _powerText = null;
function readPower(key) { if (/^path\//.test(key)) return Promise.resolve(pathText(key)); _powerText = _powerText || fetch('js/data/class-text.json').then(function(r) { return r.json(); }).catch(function() { _powerText = null; return {}; }); return _powerText.then(function(all) { return all[key] || ''; }); }
function powerHTML(t) { return String(t).split('\n').map(function(l) { return l.trim() && !/^[|\s:-]+$/.test(l) ? '<p>' + hEsc(l.replace(/^[-*#]+ |\*\*\*?|^\||\|$/g, '').replace(/\|/g, ', ')) + '</p>' : ''; }).join(''); }
function hEsc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function(c) { return '&#' + c.charCodeAt(0) + ';'; }); }

// ── The character itself (DM's side only: uses the item and spell databases) ──
function buildHero(ch) {
  var cls = CLASSES[ch.cls] ? ch.cls : 'Other', c = CLASSES[cls], lv = hLevel(ch), s = heroScores(ch), L = heroLimits(ch), hands = 0, dressed = false;
  var txt = function(v, n) { return String(v == null ? '' : v).trim().slice(0, n); };
  var pc = { id: uniqueId(), name: txt(ch.name, 40), player: txt(ch.player, 40), cls: cls, sub: txt(ch.sub, 40), race: txt(ch.race === 'Other' ? ch.raceName : ch.race, 30), level: lv,
    maxhp: Math.max(1, Math.min(999, parseInt(ch.hp, 10) || heroHP(ch))), acAuto: true, ac: bareAC(cls, s), initBonus: 0, speed: ch.race === 'Other' ? 30 : (HERO_RACES[ch.race] || {}).speed || 30, gold: 10, moves: '', actions: [], skills: {}, features: [], inventory: [], resist: [] };
  if (cls === 'Barbarian' && lv >= 5) pc.speed += 10; if (cls === 'Monk' && lv >= 2) pc.speed += 10 + 5 * Math.floor((lv - 2) / 4);
  Object.keys(HERO_AB).forEach(function(k) { pc[k] = s[k]; });
  L.given.forEach(function(k) { pc.skills[k] = 1; }); var twice = 0;
  Object.keys(ch.skills || {}).filter(function(k) { return HERO_SKILLS[k]; }).slice(0, L.skills + L.given.length).forEach(function(k) { pc.skills[k] = ch.skills[k] === 2 && twice++ < L.twice ? 2 : 1; });
  var ft = heroFeat(ch); if (ft) { // its score and HP are already in the numbers above
    var plain = heroScores(Object.assign({}, ch, { feat: null })), g = makeFeat(Object.assign({}, pc, ch.counted ? {} : plain), ft); pc.gifts = [g];
    (g.skills || []).forEach(function(k) { pc.skills[k] = pc.skills[k] || 1; }); if (g.double) pc.skills[g.double] = 2;
  }
  pc.features = engineFeatures(cls, lv); if (STYLE_FROM[cls] && lv >= STYLE_FROM[cls][0] && STYLE_FROM[cls].indexOf(ch.style) > 0) pc.features.push(ch.style);
  if (/Tiefling/.test(ch.race)) pc.resist.push('fire'); if (/dwarf|stout/i.test(ch.race)) pc.resist.push('poison');
  // The kit, with armor on and the first weapon in hand
  var bow = /bow/i.test(heroKit(ch).filter(function(n) { return !/armor|mail|shield/i.test(n); })[0] || '');
  heroKit(ch).concat(['Rope', 'Torch*5', 'Rations*5']).forEach(function(n) {
    var q = n.split('*'), it = newItem(q[0], q[1] || 1), pairs = it.slot === 'weapon' && +q[1] === 2; if (it.slot === 'armor' && !dressed) dressed = it.equipped = true;
    if (it.slot === 'shield' && !bow) it.equipped = true; if (it.slot === 'weapon' && !hands) { hands = 1; it.equipped = true; }
    if (pairs && it.equipped) { it.qty = 1; var two = newItem(q[0], 1); two.id = uniqueId(); two.equipped = true; it.id = uniqueId(); pc.inventory.push(it, two); return; }
    it.id = uniqueId(); pc.inventory.push(it);
  });
  var can = classSpells(ch, L.top), left = [L.cantrips, L.spells];
  pc.spells = (Array.isArray(ch.spells) ? ch.spells : []).filter(function(n, i, a) { return can.indexOf(n) >= 0 && a.indexOf(n) === i && left[spellLevel(n) ? 1 : 0]-- > 0; }).map(function(n) { return Object.assign({}, findSpell(n)); });
  pc.spellSlots = heroSlots(pc) || [];
  return pc;
}
// The other way round, for changing spells later: an existing character as the maker's choices
// What reaching level lv asks of a hero: phones build the sheet from it, the DM's app checks the answers with it
function levelAsks(pc, cls) {
  cls = cls || pc.cls; var now = grown(pc, cls), h = halfOf(now, cls) || now, lv = hLevel(h), c = CLASSES[cls], had = heroPowers(pc).map(function(p) { return p.name; }), st = STYLE_FROM[cls], first = lv === 1 && cls !== pc.cls;
  var twice = halves(now).reduce(function(n, x) { return n + heroLimits(heroChoices(x)).twice; }, 0) - Object.keys(pc.skills || {}).filter(function(k) { return pc.skills[k] === 2; }).length;
  return { level: hLevel(now), cls: cls, in: lv, die: c ? c.die : 8, raise: [4, 8, 12, 16, 19].concat(cls === 'Fighter' ? [6, 14] : cls === 'Rogue' ? [10] : []).indexOf(lv) >= 0,
    skill: first && /^(Rogue|Ranger|Bard)$/.test(cls) ? c.skills.slice(1).filter(function(k) { return !(pc.skills || {})[k]; }) : [],
    sub: c && !h.sub && lv >= c.sub[0] ? c.sub[1] : '', known: c ? c.srd : '',
    styles: st && lv >= st[0] && !(pc.features || []).some(function(f) { return FIGHT_STYLES[f]; }) ? st.slice(1) : [],
    twice: Math.max(0, Math.min(2, twice, Object.keys(pc.skills || {}).filter(function(k) { return pc.skills[k] === 1; }).length)),
    news: heroPowers(now).filter(function(p) { return had.indexOf(p.name) < 0; }) };
}
function heroChoices(pc) { var ch = { cls: pc.cls, sub: pc.sub || '', land: pc.land, level: pc.level, race: 'Other', counted: true, roll: {}, skills: {}, picks: [], kit: 'none', spells: [] }; Object.keys(HERO_AB).forEach(function(k) { ch.roll[k] = pc[k]; }); var L = heroLimits(ch), can = classSpells(ch, L.top); ch.spells = can.filter(function(n) { return (pc.spells || []).some(function(s) { return low2(s.name) === low2(n); }); }); return ch; }
function engineFeatures(cls, lv) { return (ENGINE_FEATURES[cls] || []).filter(function(f) { return f[0] <= lv; }).map(function(f) { return f[1]; }); }

// ── The maker ────────────────────────────────────────────────
// o: { level, names (already taken), onDone(ch) }. A half-made hero is kept on this device.
function openHeroMaker(o) {
  var KEY = o.only ? '' : 'hero_draft', ch = o.only && o.only.ch, step = 0, box = document.createElement('div'), before = document.activeElement; if (KEY) try { ch = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  if (!ch || typeof ch !== 'object') ch = {}; ch = Object.assign({ name: '', player: '', cls: '', race: '', level: o.level || 1, roll: {}, picks: [], skills: {}, kit: 0, style: '', sub: '', spells: [], hp: '' }, ch);
  box.className = 'mk'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Make a character'); document.body.appendChild(box);
  var steps = function() { return o.only ? [o.only.page] : ['who', 'scores', 'skills'].concat(featHuman(ch) ? ['feat'] : [], ['gear'], castsWith(ch) && (heroLimits(ch).cantrips || heroLimits(ch).spells) ? ['spells'] : [], ['done']); };
  var TITLE = { who: 'Who are you?', scores: 'Ability scores', skills: 'What are you good at?', feat: 'Your feat', gear: 'What do you carry?', spells: 'Your spells', done: 'Ready' };
  var keep = function() { if (KEY) try { localStorage.setItem(KEY, JSON.stringify(ch)); } catch (e) {} };
  var close = function() { box.remove(); removeEventListener('keydown', esc1); if (before && before.focus) before.focus(); }, esc1 = function(e) { if (e.key === 'Escape') close(); }; addEventListener('keydown', esc1);
  var chip = function(on, act, v, t, small) { return '<button type="button" class="mk-o" aria-pressed="' + !!on + '" data-' + act + '="' + hEsc(v) + '">' + (small ? '<b>' + hEsc(t) + '</b><small>' + hEsc(small) + '</small>' : hEsc(t)) + '</button>'; };
  var field = function(k, label, extra) { return '<label class="mk-f">' + label + '<input data-in="' + k + '" value="' + hEsc(ch[k]) + '" autocomplete="off" ' + (extra || '') + '></label>'; };
  var c = function() { return CLASSES[ch.cls]; }, count = function(lv0) { return ch.spells.filter(function(n) { return !spellLevel(n) === lv0; }).length; };
  var words = function(k) { return (k.charAt(0).toUpperCase() + k.slice(1)).replace(/_/g, ' '); };
  var tidy = function() { // a new class or level can take choices away
    var L = heroLimits(ch), can = classSpells(ch, L.top), n = [0, 0]; ch.spells = ch.spells.filter(function(s) { return can.indexOf(s) >= 0 && n[spellLevel(s) ? 1 : 0]++ < (spellLevel(s) ? L.spells : L.cantrips); });
    var ks = Object.keys(ch.skills).filter(function(k) { return L.given.indexOf(k) < 0; }).slice(0, L.skills), t = 0, sk = {}; ks.forEach(function(k) { sk[k] = ch.skills[k] === 2 && t++ < L.twice ? 2 : 1; }); ch.skills = sk;
    if (c() && ch.kit !== 'none' && !c().kits[ch.kit]) ch.kit = 0; var st = STYLE_FROM[ch.cls]; if (!st || hLevel(ch) < st[0] || st.indexOf(ch.style) < 1) ch.style = '';
  };
  var PAGE = {
    who: function() {
      return (o.onSheet ? '<button type="button" class="mk-b" data-sheet="1" style="margin-bottom:16px;">I\'d rather fill in the whole sheet</button>' : '') + field('name', 'Character\'s name', 'maxlength="40"') + field('player', 'Your own name', 'maxlength="40"') +
        '<h3>Class</h3><div class="mk-g">' + Object.keys(CLASSES).map(function(k) { return chip(ch.cls === k, 'cls', k, k, CLASSES[k].say); }).join('') + '</div>' +
        '<h3>Race</h3><div class="mk-r">' + Object.keys(HERO_RACES).concat(['Other']).map(function(k) { return chip(ch.race === k, 'race', k, k === 'Other' ? 'Something else' : k); }).join('') + '</div>' + (ch.race === 'Other' ? field('raceName', 'Which?', 'maxlength="30"') : '') +
        '<h3>Level</h3><div class="mk-n"><button type="button" class="mk-b" data-lv="-1" aria-label="One level lower">−</button><b>' + hLevel(ch) + '</b><button type="button" class="mk-b" data-lv="1" aria-label="One level higher">+</button></div>' +
        (c() && hLevel(ch) >= c().sub[0] ? '<h3>' + c().sub[1] + '</h3><div class="mk-g">' + pathChoices(ch.cls).map(function(p) { return chip(pathName(ch) === p.name, 'path', p.name, p.name, p.say); }).join('') + '</div><label class="mk-f" style="margin-top:12px">Or another one your DM allows<input data-in="sub" value="' + hEsc(pathName(ch) ? '' : ch.sub) + '" maxlength="40" autocomplete="off"></label>' : '');
    },
    scores: function() {
      var up = raceUps(ch), s = heroScores(ch), r = HERO_RACES[ch.race], ord = c().order;
      return '<p>Roll four d6 and drop the lowest. Do it six times, then put each total where you want it. ' + ({ a: 'An ', e: 'An ', i: 'An ', o: 'An ', u: 'An ' }[ch.cls[0].toLowerCase()] || 'A ') + ch.cls.toLowerCase() + ' needs ' + HERO_AB[ord[0]] + ' most, then ' + HERO_AB[ord[1]] + '.</p><button type="button" class="mk-b" data-std="1">Or use 15, 14, 13, 12, 10 and 8</button>' +
        '<div class="mk-s">' + Object.keys(HERO_AB).map(function(k) { return '<label><span>' + HERO_AB[k] + '</span><input type="number" inputmode="numeric" min="3" max="20" data-roll="' + k + '" value="' + hEsc(ch.roll[k] || '') + '"><i data-up="' + k + '">' + (up[k] ? '+' + up[k] : '') + '</i><b data-sum="' + k + '">' + (ch.roll[k] ? s[k] + ' <small>' + hSigned(hMod(s[k])) + '</small>' : '') + '</b></label>'; }).join('') + '</div>' +
        (ch.race === 'Human' ? '<h3>What a human gets</h3><div class="mk-g">' + chip(!ch.feated, 'human', '', '+1 to everything', 'Simple and solid') + chip(ch.feated, 'human', '1', 'A feat', 'With +1 in two scores and one more skill') + '</div>' : '') +
        (r && (r.pick || featHuman(ch)) && !ch.counted ? '<h3>' + (r.pick ? 'A half-elf also gets +1 in two others' : 'Which two get +1?') + '</h3><div class="mk-r">' + Object.keys(HERO_AB).filter(function(k) { return !r.pick || !r.up[k]; }).map(function(k) { return chip(ch.picks.indexOf(k) >= 0, 'pick', k, HERO_AB[k]); }).join('') + '</div>' : '') +
        (r ? '<button type="button" class="mk-t" aria-pressed="' + !!ch.counted + '" data-counted="1">My numbers already include what a ' + hEsc(ch.race.toLowerCase()) + ' gets</button>' : '<p>Add what your race gives you to the numbers yourself.</p>') +
        (hLevel(ch) >= 4 ? '<p>At level ' + hLevel(ch) + ' you have also raised your scores by 2 points, ' + ['', 'once', 'twice', 'three times', 'four times', 'five times', 'six times', 'seven times'][[4, 8, 12, 16, 19].filter(function(l) { return l <= hLevel(ch); }).length + (ch.cls === 'Fighter' ? [6, 14] : ch.cls === 'Rogue' ? [10] : []).filter(function(l) { return l <= hLevel(ch); }).length] + '. Count that in.</p>' : '');
    },
    skills: function() {
      var L = heroLimits(ch), s = heroScores(ch), pb = 2 + Math.floor((hLevel(ch) - 1) / 4), own = c().skills.slice(1), got = Object.keys(ch.skills).length, two = Object.keys(ch.skills).filter(function(k) { return ch.skills[k] === 2; }).length;
      var row = function(k) { var g = L.given.indexOf(k) >= 0, v = g ? 1 : ch.skills[k] || 0; return '<button type="button" class="mk-l" aria-pressed="' + !!v + '" data-skill="' + k + '"' + (g ? ' disabled' : '') + '><span>' + words(k) + '<small>' + (g ? 'From your race' : v === 2 ? 'Twice as good' : HERO_AB[HERO_SKILLS[k]]) + '</small></span><b>' + hSigned(hMod(s[HERO_SKILLS[k]]) + pb * v) + '</b></button>'; };
      return '<p>' + c().skills[0] + ' from your class, 2 from your life before' + (L.skills - 2 > c().skills[0] ? ' and ' + (L.skills - 2 - c().skills[0]) + ' for being ' + (ch.race === 'Human' ? 'a human' : 'a half-elf') : '') + '.' + (L.twice ? ' Tap one twice to be twice as good at it, up to ' + L.twice + ' (' + two + ' so far).' : '') + '</p><div class="mk-c"><b>' + got + ' of ' + L.skills + '</b><button type="button" class="mk-b" data-auto="skills">Pick for me</button></div><h3>' + ch.cls + ' skills</h3>' + own.map(row).join('') + (own.length < 18 ? '<h3>Everything else</h3>' + Object.keys(HERO_SKILLS).filter(function(k) { return own.indexOf(k) < 0; }).map(row).join('') : '');
    },
    feat: function() {
      var now = heroFeat(ch), them = Object.assign({ cls: ch.cls, level: hLevel(ch), skills: Object.assign({}, ch.skills), sheet: { saveProf: SAVE_PROFICIENCIES[ch.cls] || [] } }, heroScores(Object.assign({}, ch, { feat: null }))); heroLimits(ch).given.forEach(function(k) { them.skills[k] = 1; });
      return '<p>One thing you do better than anyone. Tap one to see what it asks.</p><div class="mk-g one">' + Object.keys(FEATS).map(function(n) { var on = now && now.name === n; return on ? '<div class="mk-on">' + chip(true, 'feat', n, n) + featAsks(n, them) + '</div>' : chip(false, 'feat', n, n, FEATS[n].line); }).join('') + '</div>';
    },
    gear: function() {
      var st = STYLE_FROM[ch.cls], list = function(k) { return k.slice(1).map(function(n) { var q = n.split('*'); return q[1] ? q[1] + ' ' + q[0].toLowerCase().replace(/(knife|[^s])$/, '$1s') : q[0].toLowerCase(); }).join(', '); };
      return '<div class="mk-g one">' + c().kits.map(function(k, i) { return chip(ch.kit === i, 'kit', i, k[0], words(list(k))); }).join('') + chip(ch.kit === 'none', 'kit', 'none', 'Nothing yet', 'You\'ll sort it out with your DM') + '</div>' +
        (st && hLevel(ch) >= st[0] ? '<h3>How do you fight?</h3><div class="mk-g one">' + st.slice(1).map(function(k) { return chip(ch.style === k, 'style', k, k, FIGHT_STYLES[k]); }).join('') + '</div>' : '');
    },
    spells: function() {
      var L = heroLimits(ch), all = classSpells(ch, L.top), h = '', last = -1;
      if (ch.cls === 'Cleric' || ch.cls === 'Druid' || ch.cls === 'Paladin') h += '<p>These are the ones you have ready. You can change them after a long rest.</p>';
      var got = pathSpells(ch).filter(function(n) { return SPELL_LISTS[n]; }); if (got.length) h += '<p>Yours already, on top of these: ' + hEsc(got.join(', ')) + '.</p>';
      h += '<div class="mk-c"><b>' + [L.cantrips ? count(true) + ' of ' + L.cantrips + ' cantrips' : '', L.spells ? count(false) + ' of ' + L.spells + ' spells' : ''].filter(Boolean).join(', ') + '</b><button type="button" class="mk-b" data-auto="spells">Pick for me</button></div>';
      all.forEach(function(n) { var lv = spellLevel(n); if (!lv && !L.cantrips) return; if (lv !== last) { h += '<h3>' + (lv ? 'Level ' + lv : 'Cantrips, as often as you like') + '</h3>'; last = lv; } h += '<div class="mk-p"><button type="button" class="mk-l" aria-pressed="' + (ch.spells.indexOf(n) >= 0) + '" data-spell="' + hEsc(n) + '"><span>' + hEsc(n) + (SPELL_SAYS[n] ? '<small>' + hEsc(SPELL_SAYS[n]) + '</small>' : '') + '</span></button><button type="button" class="mk-b" data-read="' + hEsc(n) + '">Read</button></div>'; });
      return h;
    },
    done: function() {
      var s = heroScores(ch), hp = heroHP(ch), sk = Object.keys(ch.skills).concat(heroLimits(ch).given, (heroFeat(ch) || {}).skills || []).map(words), kit = heroKit(ch).map(function(n) { return n.split('*')[0]; });
      return '<div class="mk-sum"><h2>' + hEsc(ch.name) + '</h2><p>' + hEsc((ch.race === 'Other' ? ch.raceName || '' : ch.race) + ' ' + ch.cls.toLowerCase() + ', level ' + hLevel(ch) + (ch.sub && hLevel(ch) >= (c() ? c().sub[0] : 1) ? ', ' + ch.sub : '')) + '</p><div class="mk-big"><div><b>' + (parseInt(ch.hp, 10) || hp) + '</b>HP</div><div><b>' + heroAC(ch) + '</b>AC</div><div><b>' + hSigned(hMod(s.dex)) + '</b>Initiative</div></div></div>' +
        '<dl><dt>Good at</dt><dd>' + (sk.join(', ') || 'Nothing picked') + '</dd><dt>Carries</dt><dd>' + (kit.join(', ') || 'Nothing') + '</dd>' + (heroFeat(ch) ? '<dt>Feat</dt><dd>' + hEsc(ch.feat.name) + '</dd>' : '') + (ch.spells.length ? '<dt>Spells</dt><dd>' + hEsc(ch.spells.join(', ')) + '</dd>' : '') + '</dl>' +
        '<label class="mk-f">Full HP, if yours is different<input type="number" inputmode="numeric" data-in="hp" value="' + hEsc(ch.hp) + '" placeholder="' + hp + '"></label><p>' + (o.dm ? 'You can change anything later on the character sheet.' : 'You can design how you look once you\'re in. Your DM can change anything later.') + '</p>';
    }
  };
  var missing = function() { var k = steps()[step]; if (k === 'who') return !ch.name.trim() ? 'Type a name first' : (o.names || []).some(function(n) { return low2(n) === low2(ch.name); }) ? 'Somebody is already called that' : !ch.cls ? 'Choose a class' : !ch.race ? 'Choose a race' : ''; if (k === 'scores') return Object.keys(HERO_AB).some(function(a) { return !(parseInt(ch.roll[a], 10) > 0); }) ? 'Fill in all six' : ''; if (k === 'feat') return heroFeat(ch) ? featOpen(ch.feat) : 'Pick a feat'; return ''; };
  var draw = function(top) {
    var S = steps(), k = S[step], old = box.querySelector('.mk-body'), y = old && !top ? old.scrollTop : 0;
    box.innerHTML = '<div class="mk-in"><div class="mk-top"><h2>' + TITLE[k] + '</h2><span>' + (o.only ? '' : (step + 1) + ' of ' + S.length) + '</span><button type="button" class="mk-b" data-close="1">Close</button></div><div class="mk-body">' + PAGE[k]() + '</div><div class="mk-foot"><p role="status"></p>' + (step ? '<button type="button" class="mk-b" data-go="-1">Back</button>' : '') + '<button type="button" class="mk-b go" data-go="1">' + (o.only ? 'Save' : k === 'done' ? (o.dm ? 'Add to the party' : 'Join the party') : 'Next') + '</button></div></div>';
    box.querySelector('.mk-body').scrollTop = y; if (k === 'feat' && heroFeat(ch)) fillFeat(); keep();
  };
  // The feat's own questions keep their answers when the page is drawn again
  var fillFeat = function() {
    var f = ch.feat, put = function(id, v) { var e = document.getElementById(id); if (e && v) e.value = v; if (e && e.selectedIndex < 0) e.selectedIndex = 0; };
    put('gf-ab', f.ab); put('gf-type', f.type); put('gf-twice', f.twice); (f.skills || []).forEach(function(v, i) { put('gf-sk-' + i, v); }); (f.spells || []).forEach(function(v, i) { put('gf-sp-' + i, v); });
    readFeat();
  }, readFeat = function() { var n = ch.feat.name, one = FEATS[n].raise || []; ch.feat = featPicked(n); if (!ch.feat.ab && one.length === 1) ch.feat.ab = one[0];
  };
  var say = function(t) { box.querySelector('.mk-foot p').textContent = t; };
  // What is missing is often off the screen: go there
  var showMe = function(m) {
    say(m); var q = /name|called/.test(m) ? '[data-in="name"]' : /class/.test(m) ? '[data-cls]' : /race/.test(m) ? '[data-race]' : '', el = q ? box.querySelector(q) : [].slice.call(box.querySelectorAll('[data-roll]')).filter(function(i) { return !i.value; })[0];
    if (el) { el.scrollIntoView({ block: 'center' }); if (el.tagName === 'INPUT') el.focus({ preventScroll: true }); }
  };
  // Choices they may skip, but should know about: said once, the next tap goes on
  var nudged = '', unpicked = function() {
    var k = steps()[step], L = heroLimits(ch), n = k === 'skills' ? L.skills - Object.keys(ch.skills).length : 0, up = k === 'scores' && !ch.counted && (featHuman(ch) || (HERO_RACES[ch.race] || {}).pick) ? 2 - Object.keys(HERO_AB).filter(function(x) { return ch.picks.indexOf(x) >= 0 && (featHuman(ch) || !HERO_RACES[ch.race].up[x]); }).length : 0, z = k === 'spells' ? Math.max(0, L.cantrips - count(true)) : 0, sp = k === 'spells' ? Math.max(0, L.spells - count(false)) : 0;
    if (up > 0) return 'You can add 1 to ' + (up > 1 ? 'two scores' : 'one more score') + '. Tap again to go on without.';
    if (n > 0) return 'You can pick ' + n + ' more. Tap again to go on without.';
    return z || sp ? 'You can pick ' + [z ? z + (z > 1 ? ' cantrips' : ' cantrip') : '', sp ? sp + (sp > 1 ? ' spells' : ' spell') : ''].filter(Boolean).join(' and ') + ' more. Tap again to go on without.' : '';
  };
  box.addEventListener('input', function(e) {
    if (/^gf-/.test(e.target.id)) { readFeat(); say(''); return keep(); }
    var d = e.target.dataset; if (d.in) ch[d.in] = e.target.value;
    if (d.roll) { ch.roll[d.roll] = e.target.value; var s = heroScores(ch); box.querySelector('[data-sum="' + d.roll + '"]').innerHTML = e.target.value ? s[d.roll] + ' <small>' + hSigned(hMod(s[d.roll])) + '</small>' : ''; }
    say(''); keep();
  });
  box.addEventListener('click', function(e) {
    var b = e.target.closest('button'), d = b && b.dataset, L; if (!b) return;
    if (d.close) return close();
    if (d.go) {
      if (d.go < 0) { step--; return draw(true); } var m = missing(); if (m) return showMe(m); tidy(); m = o.only ? '' : unpicked(); if (m && nudged !== m) { nudged = m; return say(m); }
      if (steps()[step] !== 'done' && !o.only) { step++; return draw(true); }
      b.disabled = true; Promise.resolve(o.onDone(JSON.parse(JSON.stringify(ch)))).then(function(ok) { if (ok === false) { b.disabled = false; return; } try { localStorage.removeItem(KEY); } catch (x) {} close(); }); return;
    }
    if (d.sheet) { close(); return o.onSheet(); }
    if (d.cls) { if (ch.cls !== d.cls) { ch.kit = 0; ch.sub = ''; } ch.cls = d.cls; } if (d.race) ch.race = d.race;
    if (d.path) ch.sub = pathName(ch) === d.path ? '' : d.path;
    if (d.lv) ch.level = Math.max(1, Math.min(20, hLevel(ch) + +d.lv));
    if (d.std) c().order.forEach(function(k, i) { ch.roll[k] = [15, 14, 13, 12, 10, 8][i]; });
    if (d.pick) { var i = ch.picks.indexOf(d.pick); if (i >= 0) ch.picks.splice(i, 1); else { ch.picks.push(d.pick); if (ch.picks.length > 2) ch.picks.shift(); } }
    if (d.counted) ch.counted = !ch.counted; if (d.human !== undefined) ch.feated = !!d.human; if (d.feat && !(ch.feat && ch.feat.name === d.feat)) ch.feat = { name: d.feat };
    if (d.kit) ch.kit = d.kit === 'none' ? 'none' : +d.kit; if (d.style) ch.style = ch.style === d.style ? '' : d.style;
    if (d.skill) {
      L = heroLimits(ch); var v = ch.skills[d.skill] || 0, two = Object.keys(ch.skills).filter(function(k) { return ch.skills[k] === 2; }).length;
      if (!v) { if (Object.keys(ch.skills).length >= L.skills) return say('That\'s all ' + L.skills + '. Tap one off first.'); ch.skills[d.skill] = 1; } else if (v === 1 && two < L.twice) ch.skills[d.skill] = 2; else delete ch.skills[d.skill];
    }
    if (d.spell) { L = heroLimits(ch); var at = ch.spells.indexOf(d.spell), zero = !spellLevel(d.spell), max = zero ? L.cantrips : L.spells; if (at >= 0) ch.spells.splice(at, 1); else if (count(zero) >= max) return say('That\'s all ' + max + '. Tap one off first.'); else ch.spells.push(d.spell); }
    if (d.auto === 'skills') { L = heroLimits(ch); var sc = heroScores(ch), best = function(a, b2) { return sc[HERO_SKILLS[b2]] - sc[HERO_SKILLS[a]]; }; c().skills.slice(1).sort(best).slice(0, L.skills - 2).concat(['perception', 'stealth', 'persuasion', 'athletics', 'survival', 'insight', 'history', 'medicine']).forEach(function(k) { if (!ch.skills[k] && L.given.indexOf(k) < 0 && Object.keys(ch.skills).length < L.skills) ch.skills[k] = 1; }); ['stealth', 'perception'].concat(Object.keys(ch.skills)).forEach(function(k) { if (ch.skills[k] === 1 && Object.keys(ch.skills).filter(function(x) { return ch.skills[x] === 2; }).length < (L.twice || 0)) ch.skills[k] = 2; }); }
    if (d.auto === 'spells') ch.spells = pickSpells(ch, ch.spells, heroLimits(ch));
    if (d.read) {
      var row = b.parentElement, open = row.nextElementSibling; if (open && open.className === 'mk-text') { open.remove(); return; }
      var t = document.createElement('div'); t.className = 'mk-text'; t.textContent = 'Looking it up'; row.after(t); readSpell(d.read).then(function(s) { if (s) t.innerHTML = spellTextHTML(s); else t.textContent = 'No text for this one.'; }); return;
    }
    draw();
  });
  draw(true);
}
