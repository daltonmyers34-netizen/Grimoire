// ============================================================
// FEATS AND GIFTS — what changes a hero for good: feats, blessings, curses, a boon from a god.
// pc.gifts = [{ id, name, line, ...the same fields as a magic item, plus the ones below }].
// Shared with the phones: a player can take a feat when they level up.
//   clear            distance and cover don't bother their shots
//   farSpell         attack spells reach twice as far, past cover
//   warcast          a spell at somebody leaving their reach, instead of a swing (partingSpell)
//   raised {con: 1}  already added to the score    init  initiative      hpEach  HP per level
//   saves ['wis']    good at that save             spells [{name, per}]  luck    rerolls a day
//   bold 'heavy' or 'bow'  an extra line in the attacks: -5 to hit, +10 damage
// In FEATS: quiet (the line is only for choosing), raise (one of these goes up by 1), save (and they get good at that save), train (skills),
// twice (one skill counts double), learn (levels of the spells they pick), type (they pick a kind of damage)
// ============================================================
var ANY_SCORE = ['str', 'dex', 'con', 'int', 'wis', 'cha'], WILLS = ['int', 'wis', 'cha'];
var FEATS = {
  'Actor': { raise: ['cha'], line: 'Advantage on Deception and Performance while you pass as somebody else.' },
  'Alert': { init: 5, awake: true, line: 'Nothing surprises you, and you go sooner.' },
  'Athlete': { raise: ['str', 'dex'], nimble: true, line: 'Getting up costs only 5 ft, and climbing doesn\'t slow you down.' },
  'Charger': { charge: true, line: 'After a Dash, one swing as your bonus action, for 5 more damage.' },
  'Crossbow Expert': { closeShot: true, handbow: true, line: 'You shoot fine with someone in your face. A hand crossbow gets one more shot as a bonus action.' },
  'Crusher': { raise: ['str', 'con'], line: 'Once a turn a bludgeoning hit can push them 5 ft.' },
  'Defensive Duelist': { parry: true, line: 'With a light blade in hand, your reaction can add your proficiency to your AC against one swing.' },
  'Dual Wielder': { twin: true, line: 'A weapon in each hand gives you 1 more AC, and they needn\'t be light.' },
  'Dungeon Delver': { line: 'Advantage to find secret doors and against traps.' },
  'Durable': { raise: ['con'], line: 'Your Hit Dice never heal less than twice your Constitution bonus.' },
  'Elemental Adept': { pierce: true, type: ['Acid', 'Cold', 'Fire', 'Lightning', 'Thunder'], line: 'Your spells ignore resistance to it, and 1s on their dice count as 2.' },
  'Fey Touched': { raise: WILLS, spells: ['Misty Step'], learn: [1], quiet: true, line: 'Misty Step once a day without a slot, and one more spell.' },
  'Grappler': { grip: true, line: 'Advantage on attacks against someone you hold.' },
  'Great Weapon Master': { bold: 'heavy', cleave: true, line: 'Swing a heavy weapon all out. When you drop someone or crit, one more swing as a bonus action.' },
  'Healer': { medic: true, line: 'A healer\'s kit also heals 1d6 + 4 + their level, once per rest for each person.' },
  'Heavily Armored': { raise: ['str'], line: 'You can wear heavy armor.' },
  'Heavy Armor Master': { raise: ['str'], thick: true, line: 'In heavy armor, weapons hurt you 3 less.' },
  'Inspiring Leader': { speech: true, line: 'After a rest, a few words from you give everyone temporary HP.' },
  'Keen Mind': { raise: ['int'], line: 'You always know which way is north and how late it is, and you remember the last month exactly.' },
  'Lightly Armored': { raise: ['str', 'dex'], line: 'You can wear light armor.' },
  'Linguist': { raise: ['int'], line: 'Three more languages, and you can write in code.' },
  'Lucky': { luck: 3, line: 'Three times a day, roll one more d20 and use the one you like.' },
  'Mage Slayer': { slayer: true, line: 'Swing with your reaction when someone next to you casts a spell. Advantage on saves against it.' },
  'Magic Initiate': { learn: [0, 0, 1], quiet: true, line: 'A little magic, whatever your class.' },
  'Martial Adept': { line: 'Two maneuvers and one d6 to spend on them, back after a rest.' },
  'Medium Armor Master': { limber: true, line: 'Medium armor lets you use up to 3 of your Dexterity and doesn\'t spoil sneaking.' },
  'Mobile': { speedBonus: 10, skirmish: true, line: 'You\'re faster, and whoever you swing at can\'t swing back as you leave.' },
  'Moderately Armored': { raise: ['str', 'dex'], line: 'You can wear medium armor and use a shield.' },
  'Mounted Combatant': { line: 'On a mount: advantage against anyone smaller than it on foot, and you can take its hits.' },
  'Observant': { raise: ['int', 'wis'], notice: 5, line: 'You notice more without trying, and you read lips.' },
  'Piercer': { raise: ['str', 'dex'], line: 'Once a turn, roll one damage die of a piercing hit again.' },
  'Polearm Master': { pole: true, line: 'After swinging a glaive, halberd or staff, hit with the other end as a bonus action.' },
  'Resilient': { raise: ANY_SCORE, save: true, quiet: true, line: 'You also get good at saves with it.' },
  'Ritual Caster': { line: 'You keep a book of rituals and can cast what\'s in it, given ten minutes.' },
  'Savage Attacker': { savage: true, line: 'Once a turn, roll a melee weapon\'s damage twice and keep the better.' },
  'Sentinel': { holds: true, line: 'Whoever you hit as they leave stops dead. Disengaging doesn\'t help them.' },
  'Shadow Touched': { raise: WILLS, spells: ['Invisibility'], learn: [1], quiet: true, line: 'Invisibility once a day without a slot, and one more spell.' },
  'Sharpshooter': { bold: 'bow', clear: true, line: 'Shoot all out. Distance and cover don\'t bother you.' },
  'Shield Master': { bash: true, line: 'After attacking, shove with your shield as a bonus action. When something is aimed only at you, add the shield\'s AC to your Dexterity save.' },
  'Skill Expert': { raise: ANY_SCORE, train: 1, twice: true, quiet: true, line: 'A new skill, and twice as good at one you know.' },
  'Skilled': { train: 3, quiet: true, line: 'Three new skills.' },
  'Skulker': { lurk: true, line: 'Hide in dim light, and a missed shot doesn\'t give you away.' },
  'Slasher': { raise: ['str', 'dex'], line: 'Once a turn a slashing hit slows them by 10 ft.' },
  'Spell Sniper': { learn: [0], farSpell: true, line: 'Your attack spells reach twice as far, and cover doesn\'t stop them.' },
  'Tavern Brawler': { brawl: true, raise: ['str', 'con'], line: 'Your fists do 1d4. Anything is a weapon, and you can grab someone as a bonus action after a hit.' },
  'Tough': { hpEach: 2, quiet: true, line: '2 more HP for every level, also the ones to come.' },
  'War Caster': { edge: 'focus', warcast: true, line: 'Hands full or not, you cast. A spell instead of a swing when someone leaves your reach.' },
  'Weapon Master': { raise: ['str', 'dex'], line: 'You\'re trained with four more weapons.' }
};
var GIFT_KEYS = ['charge', 'parry', 'pierce', 'grip', 'medic', 'slayer', 'savage', 'bash', 'lurk', 'brawl', 'clear', 'farSpell', 'init', 'awake', 'nimble', 'closeShot', 'handbow', 'twin', 'bold', 'cleave', 'thick', 'speech', 'luck', 'limber', 'speedBonus', 'skirmish', 'notice', 'pole', 'holds', 'hpEach', 'edge', 'warcast'];
function giftsOf(pc) { return pc && pc.gifts || []; }
function giftSum(pc, key) { return giftsOf(pc).reduce(function(n, g) { return n + (Number(g[key]) || 0); }, 0); }
function hasGift(pc, key) { return giftsOf(pc).some(function(g) { return !!g[key] || !!(FEATS[g.name] || {})[key]; }); }
// Everything that counts right now: what they wear and what they are
function onThem(pc) { return (pc.inventory || []).filter(function(i) { return i.equipped; }).concat(giftsOf(pc)); }
function featName(n) { n = String(n || '').trim().toLowerCase(); return Object.keys(FEATS).find(function(k) { return k.toLowerCase() === n; }) || ''; }
function skillSays(k) { return (k.charAt(0).toUpperCase() + k.slice(1)).replace(/_/g, ' '); }
function spellRank(n) { return parseInt(SPELL_LISTS[n], 10); }

// ── Choosing one (both apps) ─────────────────────────────────
// What a feat still asks for. The ids are read back by featPicked
function featAsks(name, pc) {
  var F = FEATS[name]; if (!F) return '';
  var sel = function(id, label, opts) { return '<label class="gf"><span>' + label + '</span><select id="' + id + '">' + opts.map(function(o) { return '<option value="' + hEsc(o[0]) + '">' + hEsc(o[1]) + '</option>'; }).join('') + '</select></label>'; };
  var up = F.raise ? F.raise.filter(function(k) { return (parseInt(pc[k], 10) || 10) < 20 || F.save; }) : [], h = '<p class="gf-line">' + hEsc(F.line) + '</p>', skills = Object.keys(HERO_SKILLS);
  var good = typeof saveProfs === 'function' ? saveProfs(pc) : (pc.sheet || {}).saveProf || []; if (F.save) up = up.filter(function(k) { return good.indexOf(k) < 0; });
  if (up.length > 1) h += sel('gf-ab', '1 more', up.map(function(k) { return [k, HERO_AB[k] + ', now ' + (parseInt(pc[k], 10) || 10)]; }));
  else if (up.length) h += '<p class="gf-line">1 more ' + HERO_AB[up[0]] + '.</p>';
  if (F.type) h += sel('gf-type', 'Which kind', F.type.map(function(t) { return [t, t]; }));
  for (var i = 0; i < (F.train || 0); i++) h += sel('gf-sk-' + i, i ? 'And' : 'A new skill', [['', 'Pick one']].concat(skills.filter(function(k) { return !(pc.skills || {})[k]; }).map(function(k) { return [k, skillSays(k)]; })));
  if (F.twice) h += sel('gf-twice', 'Twice as good at', [['', 'Pick one']].concat(skills.filter(function(k) { return (pc.skills || {})[k] === 1; }).map(function(k) { return [k, skillSays(k)]; })));
  (F.learn || []).forEach(function(l, n) { h += '<label class="gf"><span>' + (l ? 'A level ' + l + ' spell, once a day' : 'A cantrip') + '</span><input id="gf-sp-' + n + '" list="gf-l' + l + '" autocomplete="off" placeholder="Start typing"></label>'; });
  [0, 1].forEach(function(l) { if ((F.learn || []).indexOf(l) >= 0) h += '<datalist id="gf-l' + l + '">' + Object.keys(SPELL_LISTS).filter(function(n) { return spellRank(n) === l; }).map(function(n) { return '<option>' + hEsc(n) + '</option>'; }).join('') + '</datalist>'; });
  return h;
}
function featPicked(name) {
  var F = FEATS[name] || {}, v = function(id) { var e = document.getElementById(id); return e ? String(e.value).trim() : ''; }, o = { name: name, ab: v('gf-ab'), type: v('gf-type'), twice: v('gf-twice'), skills: [], spells: [] }, tw = document.getElementById('gf-twice'); o.left = !!tw && tw.options.length > 1 && !tw.value;
  for (var i = 0; i < (F.train || 0); i++) if (v('gf-sk-' + i)) o.skills.push(v('gf-sk-' + i)); (F.learn || []).forEach(function(l, n) { o.spells.push(v('gf-sp-' + n)); });
  return o;
}
// What's still open, in words, or ''
function featOpen(o) {
  var F = FEATS[o.name], low1 = function(t) { return String(t).toLowerCase(); }; if (!F) return '';
  if (F.train && o.skills.filter(function(k, i, a) { return a.indexOf(k) === i; }).length < F.train) return F.train > 1 ? 'Pick ' + F.train + ' different skills' : 'Pick a skill';
  if (o.left) return 'Pick what to be twice as good at';
  var bad = (F.learn || []).findIndex(function(l, n) { return !Object.keys(SPELL_LISTS).some(function(s) { return low1(s) === low1(o.spells[n]) && spellRank(s) === l; }); });
  return bad < 0 ? '' : F.learn[bad] ? 'Pick a level ' + F.learn[bad] + ' spell' : 'Pick a cantrip';
}
// One line under its name: what they chose and what it does
function giftSays(g) {
  var out = []; Object.keys(g.raised || {}).forEach(function(k) { out.push('+' + g.raised[k] + ' ' + HERO_AB[k]); });
  (g.saves || []).forEach(function(k) { out.push('good at ' + HERO_AB[k] + ' saves'); }); if (g.type) out.push(g.type.toLowerCase());
  if ((g.skills || []).length) out.push(g.skills.map(skillSays).join(', ')); if (g.double) out.push('twice as good at ' + skillSays(g.double)); (g.spells || []).forEach(function(s) { out.push(s.name + (s.per === 'long' ? ' once a day' : '')); });
  if (g.init) out.push((g.init > 0 ? '+' : '−') + Math.abs(g.init) + ' initiative'); if (g.speedBonus) out.push((g.speedBonus > 0 ? '+' : '−') + Math.abs(g.speedBonus) + ' ft speed'); if (g.hpEach) out.push((g.hpEach > 0 ? '+' : '−') + Math.abs(g.hpEach) + ' HP a level'); if (g.bold) out.push('5 less to hit for 10 more damage');
  if (g.edge === 'focus') out.push('advantage to keep a spell going'); if (g.notice) out.push('+' + g.notice + ' passive Perception'); if (g.luck && !g.known) out.push(g.luck + ' rerolls a day'); if (g.more) out.push(g.more);
  var s = out.join(', '); s = s && s.charAt(0).toUpperCase() + s.slice(1); return [s, g.line].filter(Boolean).join('. ').replace(/\.\. /g, '. ');
}

// ── The DM's side ────────────────────────────────────────────
function makeFeat(pc, o) {
  var F = FEATS[o.name], g = { id: uniqueId(), name: o.name, line: F.quiet ? '' : F.line, known: true }; GIFT_KEYS.forEach(function(k) { if (F[k]) g[k] = F[k]; });
  var up = (F.raise || []).filter(function(k) { return !F.save || saveProfs(pc).indexOf(k) < 0; }), ab = up.indexOf(o.ab) >= 0 ? o.ab : up[0];
  if (ab) { if ((parseInt(pc[ab], 10) || 10) < 20) { g.raised = {}; g.raised[ab] = 1; } if (F.save) g.saves = [ab]; }
  if (F.type) g.type = F.type.indexOf(o.type) >= 0 ? o.type : F.type[0];
  if (F.train) g.skills = (o.skills || []).filter(function(k, i, a) { return HERO_SKILLS[k] && !(pc.skills || {})[k] && a.indexOf(k) === i; }).slice(0, F.train);
  if (F.twice && ((pc.skills || {})[o.twice] === 1 || (g.skills || []).indexOf(o.twice) >= 0)) g.double = o.twice;
  if (F.learn || F.spells) g.spells = (F.spells || []).map(function(n) { return { name: n, per: 'long' }; }).concat((F.learn || []).map(function(l, n) {
    var hit = Object.keys(SPELL_LISTS).find(function(s) { return cleanText(s, 400).toLowerCase() === cleanText(String((o.spells || [])[n] || ''), 400).toLowerCase() && spellRank(s) === l; }); return hit && { name: hit, per: l ? 'long' : 'free' };
  }).filter(Boolean));
  return g;
}
// way 1 puts it on, -1 takes it off again
function giftCounts(pc, g, way) {
  var lv = parseInt(pc.level, 10) || 1, con = hMod(pc.con); Object.keys(g.raised || {}).forEach(function(k) { pc[k] = (parseInt(pc[k], 10) || 10) + way * g.raised[k]; });
  pc.skills = pc.skills || {}; (g.skills || []).forEach(function(k) { if (way > 0) pc.skills[k] = pc.skills[k] || 1; else if (pc.skills[k] === 1) delete pc.skills[k]; });
  if (g.double) { if (way > 0) pc.skills[g.double] = 2; else if (pc.skills[g.double] === 2) pc.skills[g.double] = 1; }
  giftHP(pc, (hMod(pc.con) - con + way * (Number(g.hpEach) || 0)) * lv);
}
function giftHP(pc, n) {
  if (!n) return; pc.maxhp = Math.max(1, (parseInt(pc.maxhp, 10) || 10) + n); if (typeof pc.currentHp === 'number' && pc.currentHp > 0) pc.currentHp = Math.max(1, pc.currentHp + n);
  var c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }); if (c) { c.maxHp = Math.max(1, c.maxHp + n); if (c.hp > 0) c.hp = Math.max(1, Math.min(c.maxHp, c.hp + n)); }
}
function giveGift(pc, g) { pc.gifts = giftsOf(pc).concat(g); giftCounts(pc, g, 1); giftsChanged(pc); logCombat(pc.name + ' has something new: ' + g.name, 'info'); return g; }
function giftText(g) { return g.known ? giftSays(g) : [cap(itemLine(g)), giftSays(g)].filter(Boolean).join('. '); }
function giftsChanged(pc) { recomputePcCombat(pc); savePartyStorage(); renderParty(); renderCombatants(); if (window.cloudSaveNow) window.cloudSaveNow(); }
function takeGift(pcId, id) {
  var pc = party.find(function(p) { return p.id === pcId; }), g = giftsOf(pc).find(function(x) { return x.id === id; }); if (!g) return;
  if (!isSure('Take ' + g.name + ' away from ' + pc.name + '?', 'Take it away', function() { takeGift(pcId, id); })) return;
  snapshotBeforeAction('taking ' + g.name + ' away'); pc.gifts = pc.gifts.filter(function(x) { return x.id !== id; }); giftCounts(pc, g, -1); giftsChanged(pc); openGifts(pcId);
}
function openGifts(pcId) {
  var pc = party.find(function(p) { return p.id === pcId; }); if (!pc) return;
  popup('gift-modal', 480, 2600, '<h3>' + esc(pc.name) + '\'s feats and gifts</h3><p class="note" style="margin-bottom:12px;">Feats, blessings, curses: anything that stays with them. It counts by itself, and they can read it on their phone.</p>' +
    giftsOf(pc).map(function(g) { return '<div class="item-row gift-row"><span class="grow"><b>' + esc(g.name) + '</b><small>' + esc(giftText(g) || 'Doesn\'t do anything yet') + '</small></span><button class="btn btn-ghost btn-sm" onclick="editItemEffects(' + pcId + ',' + g.id + ')">Change</button><button class="btn btn-ghost btn-sm" onclick="takeGift(' + pcId + ',' + g.id + ')">Take away</button></div>'; }).join('') +
    '<div class="field-group mt-3"><label for="gf-name">Give them something</label><input id="gf-name" list="gf-names" maxlength="60" autocomplete="off" placeholder="Sharpshooter, or Blessing of the Moon" oninput="giftTyped(' + pcId + ')"><datalist id="gf-names">' + Object.keys(FEATS).filter(function(n) { return !giftsOf(pc).some(function(g) { return g.name === n; }); }).map(function(n) { return '<option>' + esc(n) + '</option>'; }).join('') + '</datalist></div><div id="gf-asks"></div>' +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="giftAdd(' + pcId + ')">Give it</button><button class="btn btn-ghost" onclick="shut(\'gift-modal\')">Done</button></div>');
}
function giftTyped(pcId) {
  var pc = party.find(function(p) { return p.id === pcId; }), typed = document.getElementById('gf-name').value.trim(), n = featName(typed);
  document.getElementById('gf-asks').innerHTML = n ? featAsks(n, pc) : typed ? '<p class="note mt-2">One of your own. You say what it does in the next window.</p>' : '';
}
function giftAdd(pcId) {
  var pc = party.find(function(p) { return p.id === pcId; }), box = document.getElementById('gf-name'), typed = box.value.trim(), n = featName(typed); if (!typed) { fillIn(box, 'Which one? Pick it or type a name'); return; }
  if (n) { var o = featPicked(n), open = featOpen(o); if (open) { showToast(open + ' first', 'info'); return; } snapshotBeforeAction('giving ' + n); giveGift(pc, makeFeat(pc, o)); openGifts(pcId); return; }
  snapshotBeforeAction('giving ' + typed); var g = giveGift(pc, { id: uniqueId(), name: typed }); openGifts(pcId); editItemEffects(pcId, g.id);
}

// ── What they do in a fight ──────────────────────────────────
function plusFlat(dice, n) { var m = /^(.*?)([+-]\s*\d+)?$/.exec(String(dice || '').trim()), t = (m[2] ? parseInt(m[2].replace(/\s/g, ''), 10) : 0) + n; return m[1] + (t ? (t > 0 ? '+' : '') + t : ''); }
// More lines in the attacks: all out, the other end of a staff, a second bolt, a follow-through
function giftSwings(pc, acts) {
  var out = [], held = (pc.inventory || []).filter(function(i) { return i.equipped && i.slot === 'weapon'; }), c = combatants.find(function(x) { return x.type === 'ally' && x.name === pc.name; }), named = function(re) { return held.find(function(i) { return re.test(i.name); }); };
  acts.forEach(function(a) {
    if (!a.fromItem || a.cost || !a.dice || a.sourceItemId || !held.some(function(i) { return i.name === a.name; })) return;
    var heavy = a.melee && /great ?(sword|axe)|maul|halberd|glaive|pike/i.test(a.name), bow = !a.melee && (parseInt(a.range, 10) || 5) > 20;
    if (giftsOf(pc).some(function(g) { return g.bold === 'heavy' && heavy || g.bold === 'bow' && bow; })) out.push(Object.assign({}, a, { name: a.name + ', all out', bonus: (a.bonus || 0) - 5, dice: plusFlat(a.dice, 10) }));
    if (a.melee && c && combatActive && (c.turnUsed || {}).dashed && hasGift(pc, 'charge')) out.push(Object.assign({}, a, { name: a.name + ', charging', cost: 'bonus', dice: plusFlat(a.dice, 5) }));
    if (a.melee && c && combatActive && (c.turnUsed || {}).cleave === a.name) out.push(Object.assign({}, a, { name: a.name + ', one more', cost: 'bonus' }));
    if (/hand crossbow/i.test(a.name) && hasGift(pc, 'handbow')) out.push(Object.assign({}, a, { name: 'One more bolt', cost: 'bonus', after: true }));
    if (hasGift(pc, 'pole') && /glaive|halberd|quarterstaff|\bstaff\b|spear/i.test(a.name) && a.melee) out.push(Object.assign({}, a, { name: 'The other end', cost: 'bonus', after: true, dice: a.dice.replace(/^\d*d\d+/, '1d4'), damageType: 'Bludgeoning', range: named(/glaive|halberd/i) ? 10 : 5 }));
  });
  return out;
}
// After every swing (afterSwing)
function giftSwung(c, pc, t, a, hit, crit) {
  var tu = ensureTurnUsed(c); (tu.swungAt = tu.swungAt || []).push(t.id); if (hit && /unarmed|fist|improvised/i.test(a.name)) tu.punched = true;
  if (hasGift(pc, 'cleave') && a.fromItem && a.melee && a.cost !== 'bonus' && a.cost !== 'reaction' && hit && (crit || t.hp <= 0)) tu.cleave = a.name.replace(/, all out$/, '');
  if (hit && a.opportunity && hasGift(pc, 'holds') && t.hp > 0) { ensureTurnUsed(t).movedFt = 999; logCombat(c.name + ' stops ' + t.name + ' where they are', 'info'); if (t.type !== 'ally') showToast(t.name + ' has to stay where it was hit. Put it back there', 'info'); }
}
// War Caster: a spell for whoever walks away. Gives back who it has to hit, or null
function partingSpell(c, pc, spell, askId) {
  var L = leaving; if (!askId || !L || L.ready || L.cast || String(L.id) !== String(askId) || !L.heroes.some(function(h) { return h.id === c.id; }) || !hasGift(pc, 'warcast') || c.reactionUsed) return null;
  return spellCost(spell) === 'action' && !castingTime(spell.name) && !spell.aoeFt && (spell.kind === 'attack' || spell.kind === 'save') ? byId(L.moverId) : null;
}
// Can this one swing at whoever is leaving?
function canStop(c, mover) {
  if (natural(mover, 'Flyby') && fliesNow(mover)) return false;
  if (mover.type === 'ally' && (hasGift(heroOf(mover), 'skirmish') || knows(heroOf(mover), 'Fancy Footwork')) && ((mover.turnUsed || {}).swungAt || []).indexOf(c.id) >= 0) return false;
  return (mover.conditions || []).indexOf('Disengaged') < 0 || c.type === 'ally' && hasGift(heroOf(c), 'holds');
}
function giftPowers(pc, add) {
  var luck = giftSum(pc, 'luck'), will = Math.floor((effectiveAbility(pc, 'cha') - 10) / 2);
  if (luck) add('lucky', 'Luck', luck, 'long', [{ id: 'lucky', deed: true, any: true, cost: 'free', name: 'Roll one more d20', text: 'For your own roll, or an attack on you. Use the one you like.' }]);
  if (hasGift(pc, 'speech')) add('speech', 'Inspiring words', 1, 'short', [{ id: 'speech', deed: true, peace: true, cost: 'free', name: 'Speak to everyone', text: (heroLv(pc) + Math.max(0, will)) + ' temporary HP for the whole party.' }]);
  if (hasGift(pc, 'medic') && medKit(pc)) add('mend', 'Healer\'s kit', 99, 'long', [{ id: 'mend', deed: true, ask: 'friend', die: '1d6', cost: 'action', name: 'Patch someone up', go: 'Patch them up', text: 'Heals 1d6 + 4 + their level. Once per rest for each person.', not: party.filter(function(p) { return p.tended; }).map(function(p) { return p.id; }) }], kitLeft(medKit(pc), gearOf(medKit(pc))) + ' uses left in the kit');
  giftsOf(pc).forEach(function(g) { (g.spells || []).forEach(function(s, i) { if (s.per === 'long') add('g' + g.id + '_' + i, s.name, 1, 'long', [], 'Once a day without a slot. Cast it from your spells'); }); });
}
function medKit(pc) { return (pc.inventory || []).find(function(i) { return (gearOf(i) || {}).kit; }); }
function useKit(pc, kit) { kit.uses = kitLeft(kit, gearOf(kit)) - 1; if (kit.uses <= 0) { delete kit.uses; takeOne(pc, kit.id); } }
// A shield to shove with, or a punch that landed: then shoving or grabbing costs the bonus action
function quickWrestle(c, what) {
  var pc = heroOf(c), tu = c.turnUsed || {}; if (!pc) return false;
  return what === 'grapple' ? hasGift(pc, 'brawl') && !!tu.punched : (what === 'down' || what === 'push') && hasGift(pc, 'bash') && shieldUp(pc) && !!(tu.swungAt || []).length;
}
function shieldUp(pc) { return (pc.inventory || []).some(function(i) { return i.equipped && i.slot === 'shield'; }); }
// Someone next to them casts: a mage slayer may swing
function slayersNear(c, name) {
  var at = mapState.tokens[c.id]; if (!combatActive || c.type === 'ally' || leaving || !at) return;
  var who = combatants.filter(function(x) { var p = mapState.tokens[x.id]; return x.type === 'ally' && hasGift(heroOf(x), 'slayer') && !shapeOf(x) && x.hp > 0 && !x.reactionUsed && combatantCanAct(x).ok && p && gapFt(p, at) <= 5 && swingsAt(x, 5).length; });
  if (who.length) leaving = { id: uniqueId(), moverId: c.id, mover: c.name, back: true, cast: name, heroes: who.map(function(x) { return { id: x.id, name: x.name }; }) };
}
// Elemental Adept: their magic burns through resistance
function piercesFor(pc, type) { return !!type && giftsOf(pc).some(function(g) { return g.type && low(g.type) === low(type) && (FEATS[g.name] || {}).pierce; }); }
function giftSpells(pc, out) { giftsOf(pc).forEach(function(g) { (g.spells || []).forEach(function(s, i) { if (!out[s.name]) out[s.name] = s.per === 'long' ? 'g' + g.id + '_' + i : 'free'; }); }); }
// The ability behind their magic. A fighter with a little magic uses whatever they're best at
function mindOf(pc, spell) { // with a spell: the class it comes from, for heroes with two
  var h = halves(pc), own = spell && spell.name && h.length > 1 && castsWith(halfOf(pc, whose(pc, spell)) || {}); if (own) return own;
  h = h.filter(castsWith)[0]; if (h) return castsWith(h);
  if (giftsOf(pc).some(function(g) { return (g.spells || []).length; })) return WILLS.slice().sort(function(a, b) { return effectiveAbility(pc, b) - effectiveAbility(pc, a); })[0];
  return /tiefling|drow|dark elf/i.test(pc.race || '') ? 'cha' : 'int';
}
