// ============================================================
// MAKE A DUNGEON — one button: rooms, doors, traps, treasure and monsters that suit the party.
// The first room is where the heroes come in, the last one holds the boss and the best chest.
// Everything is ordinary map and turn order afterwards, so the DM can change any of it.
// ============================================================
var DELVES = {
  goblins: { name: 'Goblins', folk: ['Goblin', 'Hobgoblin', 'Worg', 'Bugbear', 'Goblin Boss', 'Ogre', 'Hobgoblin Captain', 'Troll'], lead: ['Goblin Boss', 'Bugbear Chief', 'Hobgoblin Captain', 'Hobgoblin Warlord', 'Oni'] },
  undead: { name: 'The dead', folk: ['Skeleton', 'Zombie', 'Ghoul', 'Shadow', 'Specter', 'Ghast', 'Ogre Zombie', 'Minotaur Skeleton', 'Wight', 'Mummy', 'Wraith', 'Vampire Spawn', 'Revenant'], lead: ['Ghoul', 'Ghast', 'Wight', 'Banshee', 'Flameskull', 'Wraith', 'Vampire Spawn', 'Necromancer', 'Vampire', 'Mummy Lord', 'Death Knight', 'Lich'] },
  cult: { name: 'A cult and its demons', folk: ['Cultist', 'Acolyte', 'Dretch', 'Imp', 'Quasit', 'Cult Fanatic', 'Hell Hound', 'Bearded Devil', 'Shadow Demon', 'Barbed Devil', 'Vrock', 'Chain Devil'], lead: ['Cult Fanatic', 'Priest', 'Succubus', 'Cambion', 'Mage', 'War Priest', 'Bone Devil', 'Erinyes', 'Marilith', 'Pit Fiend'] },
  bandits: { name: 'Bandits', folk: ['Bandit', 'Thug', 'Scout', 'Spy', 'Berserker', 'Swashbuckler', 'Veteran', 'Gladiator'], lead: ['Spy', 'Bandit Captain', 'Swashbuckler', 'Veteran', 'Gladiator', 'Assassin', 'Champion', 'Warlord'] },
  dragon: { name: 'Kobolds and a dragon', folk: ['Kobold', 'Kobold Inventor', 'Kobold Dragonshield', 'Half-Red Dragon Veteran'], lead: ['Kobold Dragonshield', 'White Dragon Wyrmling', 'Black Dragon Wyrmling', 'Red Dragon Wyrmling', 'Young White Dragon', 'Young Black Dragon', 'Young Red Dragon', 'Adult White Dragon', 'Adult Red Dragon'] },
  vermin: { name: 'Spiders and slime', folk: ['Giant Rat', 'Giant Centipede', 'Giant Spider', 'Gray Ooze', 'Ettercap', 'Carrion Crawler', 'Ochre Jelly', 'Gelatinous Cube', 'Phase Spider', 'Hook Horror', 'Umber Hulk'], lead: ['Giant Spider', 'Ettercap', 'Phase Spider', 'Black Pudding', 'Otyugh', 'Drider', 'Grick Alpha', 'Behir', 'Purple Worm'] },
  deep: { name: 'Things from below', folk: ['Grimlock', 'Kuo-toa', 'Drow', 'Gazer', 'Duergar', 'Intellect Devourer', 'Grell', 'Hook Horror', 'Drow Elite Warrior', 'Drider'], lead: ['Kuo-toa Whip', 'Nothic', 'Spectator', 'Chuul', 'Mind Flayer', 'Drow Mage', 'Cloaker', 'Aboleth', 'Beholder', 'Death Tyrant'] },
  // Out of doors: only for a single fight, not for a dungeon
  wild: { name: 'Wild animals', wild: true, folk: ['Wolf', 'Boar', 'Black Bear', 'Panther', 'Dire Wolf', 'Brown Bear', 'Giant Boar', 'Saber-Toothed Tiger'], lead: ['Black Bear', 'Dire Wolf', 'Brown Bear', 'Owlbear', 'Manticore', 'Displacer Beast', 'Chimera', 'Hydra', 'Tyrannosaurus Rex'] },
  marsh: { name: 'Marsh and riverbank', wild: true, folk: ['Bullywug', 'Giant Frog', 'Lizardfolk', 'Crocodile', 'Giant Toad', 'Giant Constrictor Snake', 'Bullywug Knight', 'Giant Crocodile', 'Shambling Mound'], lead: ['Giant Toad', 'Bullywug Knight', 'Lizardfolk Shaman', 'Green Hag', 'Lizardfolk King', 'Giant Crocodile', 'Shambling Mound', 'Young Black Dragon', 'Hydra', 'Adult Black Dragon'] },
  dry: { name: 'Desert and dry hills', wild: true, folk: ['Gnoll Witherling', 'Gnoll', 'Giant Hyena', 'Gnoll Pack Lord', 'Giant Scorpion', 'Bulette'], lead: ['Giant Hyena', 'Gnoll Pack Lord', 'Giant Scorpion', 'Gnoll Fang of Yeenoghu', 'Lamia', 'Bulette', 'Medusa', 'Young Blue Dragon', 'Gynosphinx', 'Adult Blue Dragon'] },
  snow: { name: 'Snow and ice', wild: true, folk: ['Wolf', 'Ice Mephit', 'Polar Bear', 'Winter Wolf', 'Young Remorhaz'], lead: ['Polar Bear', 'White Dragon Wyrmling', 'Winter Wolf', 'Young Remorhaz', 'Young White Dragon', 'Frost Giant', 'Remorhaz', 'Adult White Dragon'] },
  giants: { name: 'Orcs and giants', wild: true, folk: ['Orc', 'Worg', 'Ogre', 'Troll', 'Hill Giant', 'Stone Giant'], lead: ['Orc', 'Ogre', 'Ettin', 'Troll', 'Hill Giant', 'Stone Giant', 'Frost Giant', 'Fire Giant', 'Cloud Giant', 'Storm Giant'] }
};
function delveKinds(wild) { return Object.keys(DELVES).filter(function(k) { return wild || !DELVES[k].wild; }); }
// Somebody whose leader is about a match for them
function delveAny(wild) { var level = partyLevel(), all = delveKinds(wild), fit = all.filter(function(k) { return DELVES[k].lead.some(function(n) { var cr = delveCr(n); return cr <= level + 2 && cr >= level * 0.6; }); }); if (!fit.length) fit = all; return fit[Math.floor(Math.random() * fit.length)]; }
function delveOptions(wild, on) { return '<option value="">Surprise me</option>' + delveKinds(wild).map(function(k) { return '<option value="' + k + '"' + (on === k ? ' selected' : '') + '>' + DELVES[k].name + '</option>'; }).join(''); }
// How hard an ordinary room and the last room should be (fightRank: 1 easy, 2 fair, 3 hard, 4 deadly)
var DELVE_HARD = [['Gentle', 1, 2], ['Fair', 2, 3], ['Rough', 3, 4]];
var delvePick = { who: '', hard: 1 };

function askDelve() {
  if (combatActive) { showToast('End the fight first', 'info'); return; }
  if (!party.length) { showToast('Add the heroes on the Party page first, so the monsters suit them', 'info'); return; }
  popup('delve-modal', 440, 1200, '<h3>Make a dungeon</h3><p class="note" style="margin-bottom:12px;">Rooms, doors, traps, treasure and monsters to suit your party. Players see nothing until their heroes get there.</p>' +
    '<div class="field-group"><label for="delve-who">Who lives there</label><select id="delve-who">' + delveOptions(false, delvePick.who) + '</select></div>' +
    '<div class="field-group"><label>How dangerous</label><div class="chips" id="delve-hard">' + DELVE_HARD.map(function(h, i) { return '<button type="button" class="chip" aria-pressed="' + (i === delvePick.hard) + '" onclick="delvePick.hard=' + i + ';this.parentNode.querySelectorAll(\'button\').forEach(function(b){b.setAttribute(\'aria-pressed\',b===this)},this)">' + h[0] + '</button>'; }).join('') + '</div></div>' +
    '<div class="modal-btns"><button class="btn btn-gold grow" onclick="delvePick.who=document.getElementById(\'delve-who\').value;shut(\'delve-modal\');makeDelve(delvePick.who,delvePick.hard)">Make it</button><button class="btn btn-ghost" onclick="shut(\'delve-modal\')">Cancel</button></div>');
}

function delveCr(name) { return crNumber((knownMonster(name) || {}).cr); }
// The group that comes closest to being `want` hard. `cap`: nobody stronger than this
function delveFoes(kind, want, cap, boss) {
  var ok = function(n) { return knownMonster(n) && delveCr(n) <= cap; }, some = function(a) { return a[Math.floor(Math.random() * a.length)]; };
  var folk = kind.folk.filter(ok), lead = kind.lead.filter(ok); if (!folk.length) folk = kind.folk.slice(0, 1); if (!lead.length) lead = folk.slice(-1);
  var fits = lead.filter(function(n) { return fightRank([{ name: n }]) <= want; }); if (fits.length) lead = fits;
  var top = Math.max.apply(null, lead.map(delveCr)); lead = lead.filter(function(n) { return delveCr(n) >= top * 0.55; }); // a leader worth the name
  var best = null;
  for (var i = 0; i < 90; i++) {
    var out = boss ? [some(lead)] : [], a = some(folk), b = some(folk), n = boss ? Math.floor(Math.random() * 6) : 1 + Math.floor(Math.random() * 6), m = Math.random() < 0.4 ? 1 + Math.floor(Math.random() * 2) : 0;
    while (n-- > 0) out.push(a); while (m-- > 0) out.push(b);
    var off = Math.abs(fightRank(out.map(function(x) { return { name: x }; })) - want) * 10 + Math.max(0, out.length - 5) * 2 + Math.max(0, Math.ceil(hereHeroes().length / 2) - out.length) * 4 + Math.random() * 3; if (!best || off < best.off) best = { off: off, list: out };
  }
  return best.list;
}

// A single fight to suit the party, from the Add panel. Asking again swaps the group for another
var quickLast = null;
function quickFight(again) {
  if (!party.length) { showToast('Add the heroes on the Party page first, so the monsters suit them', 'info'); return; }
  if (again && quickLast && undoStack[undoStack.length - 1] === quickLast) undoLastAction();
  var who = document.getElementById('quick-who').value || delveAny(true), want = parseInt(document.getElementById('quick-hard').value) || 2, level = partyLevel(), boss = want > 2 || Math.random() < 0.4;
  var list = delveFoes(DELVES[who], want, boss ? level + 2 : Math.max(0.5, level * 0.7), boss), said = [];
  snapshotBeforeAction('adding a fight'); quickLast = undoStack[undoStack.length - 1];
  list.forEach(function(name) { addCreature({ name: name, type: 'enemy', init: kinInit(name, (knownMonster(name) || {}).init) }, { batch: true }); if (said.indexOf(name) < 0) said.push(name); });
  finishRosterChange(); renderOdds();
  document.getElementById('quick-said').innerHTML = cap(sayNames(said.map(function(n) { var k = list.filter(function(x) { return x === n; }).length; return k > 1 ? k + ' ' + low(manyOf(n)) : low(anA(n)); }))) + '. <button class="btn btn-ghost btn-sm" style="margin-left:6px;" onclick="quickFight(true)">Give me others</button>';
}

function makeDelve(who, hard) {
  var level = partyLevel(), h = DELVE_HARD[hard] || DELVE_HARD[1];
  if (!DELVES[who]) who = delveAny(false);
  var kind = DELVES[who];
  snapshotBeforeAction('making a dungeon', true); if (sceneById(mapState.sceneId)) sceneStow(); delete mapState.sceneId;
  var gone = combatants.filter(function(c) { return c.type !== 'ally'; }); combatants = combatants.filter(function(c) { return c.type === 'ally'; }); forgetAsking(gone); entrance = null;
  delete mapState.start; delete mapState.bgImage; mapState.cols = 26; mapState.rows = 17;
  hereHeroes().forEach(function(p) { if (!combatants.some(function(c) { return c.name === p.name; })) addHero(p, 0); });
  var rooms = mapGenDungeon(), n = 0, boss = ''; startExploring();
  rooms.forEach(function(r, i) {
    var last = i === rooms.length - 1; if (!i || !last && i > 1 && Math.random() < 0.25) return;
    var spots = []; for (var y = r.y; y < r.y + r.h; y++) for (var x = r.x; x < r.x + r.w; x++) if (!mapState.props.some(function(p) { return p.x === x && p.y === y; }) && mapState.fog.indexOf(x + ',' + y) >= 0) spots.push({ x: x, y: y });
    spots = shuffleArray(spots).sort(function(a, b) { return Math.hypot(a.x - r.cx, a.y - r.cy) - Math.hypot(b.x - r.cx, b.y - r.cy) + (Math.random() - 0.5) * 2; });
    delveFoes(kind, last ? h[2] : h[1], last ? level + 2 : Math.max(0.5, level * 0.7), last).forEach(function(name, k) {
      if (!spots.length) return; var db = knownMonster(name), c = addCreature({ name: name, type: 'enemy', init: kinInit(name, db.init) }, { batch: true });
      mapState.tokens[c.id] = spots.shift(); n++; if (last && !k) { boss = name; c.leads = true; }
    });
  });
  // Now and then a chest on the way that isn't one
  var mid = rooms.slice(1, -1), r = level > 1 && mid.length && Math.random() < 0.25 && mid[Math.floor(Math.random() * mid.length)], mimic = r && !mapState.props.some(function(p) { return p.x === r.cx && p.y === r.cy; }) && !combatants.some(function(c) { var t = mapState.tokens[c.id]; return t && t.x === r.cx && t.y === r.cy; });
  if (mimic) mapState.props.push({ id: uniqueId(), x: r.cx, y: r.cy, icon: 'chest', size: 0.8, mimic: true });
  finishRosterChange(); renderMap(); syncMapState(); switchTab('initiative'); playSide('order');
  showToast(kind.name + ': ' + rooms.length + ' rooms and ' + n + ' monsters. ' + cap(anA(boss)) + ' waits in the last room.' + (mimic ? ' One of the chests is a mimic.' : ''), 'success', 9000);
}
