// What a hero can look like in 3D. Shared by the DM app and the phones; the drawing
// lives in js/world3d/figures.js (fromAvatar) and the editor in js/world3d/creator.js.
// Every value a phone sends is checked against these lists (cleanAvatar), nothing else gets in.
var AVATAR = {
  body: [['knight', 'Plate armor'], ['barbarian', 'Furs'], ['mage', 'Robes'], ['rogue', 'Leathers'], ['hooded', 'Hooded']],
  build: [['normal', 'Average'], ['tall', 'Tall'], ['slim', 'Slim'], ['stout', 'Stout'], ['small', 'Small'], ['big', 'Huge']],
  head: [['person', 'Person'], ['lizard', 'Dragonborn'], ['cat', 'Cat'], ['dog', 'Wolf'], ['bird', 'Bird'], ['owl', 'Owl'], ['bear', 'Bear'], ['bull', 'Bull'], ['goat', 'Goat'], ['frog', 'Frog'], ['snake', 'Snake'], ['boar', 'Boar'], ['elephant', 'Elephant'], ['skull', 'Skull']],
  skin: [['s1', '#ffe0cc'], ['s2', '#f9cfae'], ['s3', '#e8b58d'], ['s4', '#c98f62'], ['s5', '#a86a43'], ['s6', '#7d4d33'], ['s7', '#533020'], ['green', '#8fb56c'], ['teal', '#5fa79c'], ['blue', '#7fa3d8'], ['purple', '#a184c4'], ['red', '#d0564a'], ['grey', '#a9a6ab'], ['white', '#ece9e4'], ['gold', '#d6ab4e'], ['copper', '#b9683c'], ['black', '#3b3a44']],
  hair: [['short', 'As it comes'], ['long', 'Long and wild'], ['shaved', 'Shaved']],
  hairColor: [['black', '#221d22'], ['brown', '#5a3822'], ['chestnut', '#8a4a26'], ['ginger', '#c9602a'], ['blonde', '#e2bd6a'], ['white', '#ece8e0'], ['grey', '#8d8b90'], ['red', '#a82a2a'], ['blue', '#3d6fc4'], ['green', '#3f8f56'], ['pink', '#dd77a8'], ['purple', '#7a4bb0']],
  beard: [['none', 'None'], ['short', 'Short'], ['long', 'Long']],
  eyes: [['none', 'Normal'], ['red', '#ff4a2a'], ['gold', '#ffc44a'], ['green', '#6dff7a'], ['blue', '#5ac8ff'], ['violet', '#c07aff']],
  ears: [['none', 'Round'], ['pointed', 'Pointed']],
  hat: [['none', 'Nothing'], ['helmet', 'Helmet'], ['wizard', 'Wizard hat'], ['bear', 'Bear hood'], ['crown', 'Crown'], ['halo', 'Halo']],
  outfit: [['red', '#b93a34'], ['orange', '#c9702c'], ['gold', '#c9a02c'], ['green', '#3f8a4a'], ['teal', '#2f8a86'], ['blue', '#3565b0'], ['purple', '#6d44a8'], ['pink', '#c0508f'], ['brown', '#7a5638'], ['white', '#d9d5cc'], ['grey', '#77767c'], ['black', '#2b2a31']],
  cape: [['yes', 'Cape'], ['no', 'No cape']],
  weapon: [['auto', "What I'm holding"], ['sword', 'Sword'], ['greatsword', 'Greatsword'], ['axe', 'Axe'], ['greataxe', 'Greataxe'], ['dagger', 'Dagger'], ['crossbow', 'Crossbow'], ['staff', 'Staff'], ['wand', 'Wand'], ['mug', 'Mug of ale'], ['none', 'Bare hands']],
  shield: [['none', 'No shield'], ['round', 'Round'], ['tall', 'Tall'], ['spiked', 'Spiked'], ['badge', 'Crest']],
  horns: [['none', 'None'], ['small', 'Small'], ['devil', 'Curved'], ['ram', 'Ram'], ['bull', 'Bull'], ['antler', 'Antlers']],
  wings: [['none', 'None'], ['feather', 'Feathered'], ['dark', 'Black feathers'], ['bat', 'Bat'], ['dragon', 'Dragon']],
  tail: [['none', 'None'], ['yes', 'Tail']]
};
function cleanAvatar(raw) {
  if (!raw || typeof raw !== 'object') return null;
  var out = {};
  Object.keys(AVATAR).forEach(function(k) { var v = String(raw[k]); out[k] = AVATAR[k].some(function(o) { return o[0] === v; }) ? v : AVATAR[k][0][0]; });
  return out;
}
// The small head shot the creator takes, used where there is no uploaded portrait
function cleanFace(s) { s = String(s || ''); return s.length < 20000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(s) ? s : ''; }
// A sensible starting point from the character sheet
function guessAvatar(pc) {
  var cls = String(pc.cls || '').toLowerCase(), race = String(pc.race || '').toLowerCase(), h = 7, n = String(pc.name || ''), i;
  for (i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
  var pick = function(list, s) { return list[(h >>> s) % list.length]; };
  var a = cleanAvatar({});
  a.body = /barb/.test(cls) ? 'barbarian' : /wiz|sorc|warl|druid/.test(cls) ? 'mage' : /rogue|bard|monk/.test(cls) ? 'rogue' : /ranger/.test(cls) ? 'hooded' : 'knight';
  a.hat = a.body === 'mage' ? 'wizard' : a.body === 'barbarian' ? 'bear' : a.body === 'knight' ? 'helmet' : 'none';
  a.shield = a.body === 'knight' ? (/cleric|paladin/.test(cls) ? 'round' : 'tall') : 'none';
  a.skin = pick(['s2', 's3', 's4', 's5', 's6'], 0); a.hairColor = pick(['black', 'brown', 'chestnut', 'ginger', 'blonde'], 4); a.outfit = pick(['red', 'green', 'blue', 'purple', 'teal', 'gold'], 8);
  if (/dwarf/.test(race)) { a.build = 'stout'; a.beard = 'long'; } else if (/halfling|gnome|goblin|kobold/.test(race)) a.build = 'small'; else if (/goliath|orc|firbolg|bugbear/.test(race)) a.build = 'tall'; else if (/elf/.test(race)) { a.build = 'slim'; a.ears = 'pointed'; }
  if (/orc|goblin/.test(race)) { a.skin = 'green'; a.ears = 'pointed'; }
  if (/tiefling/.test(race)) { a.skin = 'red'; a.horns = 'devil'; a.tail = 'yes'; a.hat = 'none'; }
  if (/dragonborn|kobold/.test(race)) { a.head = 'lizard'; a.skin = pick(['red', 'gold', 'blue', 'green', 'copper', 'white', 'black'], 2); a.tail = 'yes'; a.hat = 'none'; }
  if (/tabaxi|leonin|cat/.test(race)) { a.head = 'cat'; a.skin = 'gold'; a.tail = 'yes'; a.hat = 'none'; }
  if (/aarakocra|kenku/.test(race)) { a.head = 'bird'; a.skin = /kenku/.test(race) ? 'black' : 'blue'; a.hat = 'none'; if (/aara/.test(race)) a.wings = 'feather'; }
  if (/minotaur/.test(race)) { a.head = 'bull'; a.skin = 's6'; a.hat = 'none'; } if (/loxodon/.test(race)) { a.head = 'elephant'; a.skin = 'grey'; a.hat = 'none'; }
  if (/yuan|lizardfolk|grung|tortle/.test(race)) { a.head = /yuan/.test(race) ? 'snake' : /grung/.test(race) ? 'frog' : 'lizard'; a.skin = 'green'; a.hat = 'none'; }
  if (/aasimar/.test(race)) a.hat = 'halo';
  return a;
}
