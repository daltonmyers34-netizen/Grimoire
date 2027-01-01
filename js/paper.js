// ============================================================
// ON PAPER: a character sheet for whoever has no phone, or for an evening without wifi.
// One page for each hero, made from what their phone would show (publicCharacter), so nothing secret gets printed.
// Ticking "the rules" adds what every spell and power says, on the pages after it.
// ============================================================
function openPaper() {
  if (!party.length) { showToast('Add a hero first', 'info'); return; }
  popup('paper-modal', 440, 2400, '<h3>Print the sheets</h3><p class="note" style="margin-bottom:12px;">For a player without a phone, or an evening without wifi.</p>' +
    party.map(function(p) { return '<label class="eve-who"><input type="checkbox" class="paper-who" value="' + p.id + '"' + (p.dead || p.missing ? '' : ' checked') + '><span>' + esc(p.name) + '<small>Level ' + esc(p.level) + ' ' + esc([p.race, classSays(p)].filter(Boolean).join(' ')) + '</small></span></label>'; }).join('') +
    '<label class="eve-who mt-3"><input type="checkbox" id="paper-rules"><span>Add the rules<small>What every spell and power says, on extra pages.</small></span></label>' +
    '<div class="modal-btns"><button class="btn btn-gold" onclick="printPaper()">Print</button><button class="btn btn-ghost" onclick="shut(\'paper-modal\')">Cancel</button></div>');
}
function printPaper() {
  var ids = Array.from(document.querySelectorAll('.paper-who:checked')).map(function(i) { return i.value; }), who = party.filter(function(p) { return ids.indexOf(String(p.id)) >= 0; }), rules = document.getElementById('paper-rules').checked;
  if (!who.length) { showToast('Tick at least one hero', 'info'); return; }
  Promise.all(who.map(function(pc) { return rules ? paperRules(pc) : ''; })).then(function(more) {
    var old = document.getElementById('paper'), box = document.createElement('div'); if (old) old.remove();
    box.id = 'paper'; box.innerHTML = who.map(function(pc, i) { return paperSheet(pc) + more[i]; }).join(''); document.body.appendChild(box); shut('paper-modal');
    Promise.all(Array.from(box.querySelectorAll('img')).map(function(m) { return m.decode ? m.decode().catch(function() {}) : 0; }).concat(document.fonts ? document.fonts.ready : [])).then(function() { window.print(); });
  });
}
function paperRings(n) { return '<span class="p-rings">' + new Array(n + 1).join('<i></i>') + '</span>'; }
function paperSheet(hero) {
  var pc = publicCharacter(hero), n = pc.sheet, sec = function(title, inside, cls) { return inside ? '<section' + (cls ? ' class="' + cls + '"' : '') + '><h2>' + title + '</h2>' + inside + '</section>' : ''; }, face = pc.portrait;
  var box = function(v, k) { return '<div><b>' + v + '</b><span>' + k + '</span></div>'; }, row = function(name, text, right) { return '<div class="p-row"><div><b>' + name + '</b>' + (text ? ' <span>' + text + '</span>' : '') + '</div>' + (right || '') + '</div>'; };
  var skills = SKILL_LIST.map(function(s) { var rank = skillRank(hero, s.key); return '<div class="' + (rank ? 'on' : '') + '"><span>' + esc(s.label || s.name || checkLabel(s.key)) + '</span><b>' + plusOr(n.check[s.key]) + '</b></div>'; }).join('');
  var hits = (pc.computedActions || []).concat(pc.inBag || []).filter(function(a) { return a.dice || a.bonus !== undefined; }).map(function(a) { return row(esc(a.name), attackSaid(a)); }).join('');
  var uses = (n.powers || []).filter(function(p) { return p.max < 99; }).map(function(p) { return row(esc(p.name), p.per === 'short' ? 'back after any rest' : p.per === 'half' ? 'half come back after a long rest' : 'back after a long rest', p.max > 10 ? '<span class="p-blank">' + p.max + ', left:</span>' : paperRings(p.max)); }).join('');
  var spells = pc.spells || [], levels = spells.map(function(s) { return s.level || 0; }).filter(function(l, i, all) { return all.indexOf(l) === i; }).sort(function(a, b) { return a - b; });
  var magic = levels.map(function(l) { var sl = l && (pc.spellSlots || [])[l - 1]; return '<h3>' + (l ? 'Level ' + l : 'Cantrips') + (sl && sl.max ? paperRings(sl.max) : '') + '</h3>' + spells.filter(function(s) { return (s.level || 0) === l; }).map(function(s) { return row(esc(s.name), spellSaid(s).replace(/\. Your phone[^,.]*/i, '') + (s.cost && s.cost !== 'action' ? ', ' + s.cost : '') + (s.ritual ? ', ritual' : '')); }).join(''); }).join('') +
    (pc.spellSlots || []).map(function(sl, i) { return sl.max && levels.indexOf(i + 1) < 0 ? '<h3>Level ' + (i + 1) + paperRings(sl.max) + '</h3>' : ''; }).join('');
  var can = heroPowers(hero).map(function(p) { return p.name; }).concat((n.gifts || []).map(function(g) { return g.name; })), own = String(hero.moves || '').split('\n').filter(Boolean);
  var bag = (pc.inventory || []).map(function(i) { return esc(i.name) + (i.qty > 1 ? ' (' + i.qty + ')' : '') + (i.equipped ? '*' : ''); });
  return '<article><header>' + (face ? '<img alt="" src="' + esc(face) + '">' : '') + '<div><h1>' + esc(pc.name) + '</h1><p>Level ' + esc(pc.level) + ' ' + esc([pc.race, classSays(hero)].filter(Boolean).join(' ')) + (subOf(hero, hero.cls) ? ', ' + esc(subOf(hero, hero.cls)) : '') + (pc.player ? '. Played by ' + esc(pc.player) : '') + '</p></div></header>' +
    '<div class="p-top">' + box(n.ac, 'Armor class') + box(plusOr(n.init), 'Initiative') + box(n.speed + ' ft', 'Speed') + box(plusOr(n.prof), 'Proficiency') + box(10 + n.check.perception + (n.seen || 0), 'Passive Perception') + (n.spellDC ? box(n.spellDC, 'Spell save') + box(plusOr(n.spellHit), 'Spell attack') : '') + '<div class="p-hp"><b>&nbsp;</b><span>HP, of ' + pc.maxhp + '</span></div></div>' +
    '<div class="p-abs">' + Object.keys(ABILITY).map(function(k) { return '<div><span>' + ABILITY[k] + '</span><b>' + plusOr(n.check[k]) + '</b><span>' + n.score[k] + '</span><span class="' + (n.saveProf.indexOf(k) >= 0 ? 'on' : '') + '">save ' + plusOr(n.save[k]) + '</span></div>'; }).join('') + '</div>' +
    '<div class="p-cols">' + sec('Skills', '<div class="p-skills">' + skills + '</div>') + sec('Attacks', hits) + sec('Uses', uses) + sec('Spells', magic) + sec('What you can do', can.length || own.length ? '<p>' + esc(can.join(', ')) + '</p>' + own.map(function(m) { return '<p>' + esc(m) + '</p>'; }).join('') : '') +
    sec('Bag', '<p>' + (bag.join(', ') || 'Empty') + '</p>' + (bag.join('').indexOf('*') >= 0 ? '<p class="p-small">* worn or in hand</p>' : '') + row('Gold', String((pc.gold || 0).toLocaleString()), '<span class="p-blank">now:</span>')) + '</div>' +
    '<section class="p-notes"><h2>Notes</h2></section></article>';
}
function paperRules(pc) {
  var spells = heroSpells(pc).map(function(s) { return s.name; }).filter(function(n, i, all) { return all.indexOf(n) === i; }).sort();
  return Promise.all([Promise.all(heroPowers(pc).map(function(p) { return readPower(p.key).then(function(t) { return t ? '<section><h3>' + esc(p.name) + '</h3>' + powerHTML(t) + '</section>' : ''; }); })), Promise.all(spells.map(function(n) { return readSpell(n).then(function(s) { return s ? '<section><h3>' + esc(n) + '</h3>' + spellTextHTML(s) + '</section>' : SPELL_SAYS[n] ? '<section><h3>' + esc(n) + '</h3><p>' + esc(SPELL_SAYS[n]) + '</p></section>' : ''; }); }))]).then(function(got) {
    var a = got[0].join(''), b = got[1].join(''); return a || b ? '<article class="p-rules"><h1>' + esc(pc.name) + '</h1>' + (a ? '<h2>Powers</h2><div class="p-cols">' + a + '</div>' : '') + (b ? '<h2>Spells</h2><div class="p-cols">' + b + '</div>' : '') + '</article>' : '';
  });
}
