// ============================================================
// READY-MADE EVENINGS: a whole adventure for a DM who has nothing prepared.
// One press puts its scenes under Tonight, its people under World, its letter with the handouts,
// and four heroes in the party if they're wanted. After that it's ordinary campaign stuff: change anything.
// Scenes are the same lines a DM types (readPlan), with what to read out and what to know.
// `more` changes a scene after it's read, `props` lie there ready, `at` is where somebody stands (squares as text, see sceneSpot), `job` is a quest the DM can hand out from the scene.
// ============================================================
var EVENINGS = [
  { id: 'rent', name: 'Dead Man\'s Rent', level: 2, hours: 'About three hours',
    pitch: 'The village of Pell pays its rent every autumn. This year the dead come to collect it.',
    truth: 'Sir Aldous Pell died in his sleep six winters ago. His steward, Corwin Hask, buried him at night, told nobody, and went on collecting the rent. Sir Aldous doesn\'t know he\'s dead. He only knows it\'s cold, that nobody answers the bell, and that no rent has come in for six years. So he sends whoever he has left.',
    people: [
      { name: 'Bess Tolley', role: 'Innkeeper', race: 'Human', desc: 'Broad and fast, flour up to the elbows. Talks while she carries things.', personality: 'Keeps the Dry Goose, and holds the whole village\'s rent for safekeeping.\nHasn\'t seen Sir Aldous in six years and has started to wonder about it out loud.\nPays 40 gold to have it stop.' },
      { name: 'Jory Tolley', role: 'Child', race: 'Human', desc: 'Eleven, missing two teeth, always under a table.', personality: 'Bess\'s boy. Has seen the steward walk to the Pell crypt on Sundays, with a lamp and a broom.\nSaid so once and was told not to make up stories.\nWill show anybody the way for a turn with a real sword.' },
      { name: 'Corwin Hask', role: 'Steward', race: 'Human', desc: 'Thin and tidy. A very good coat, worn at the elbows.', personality: 'Six years of lying have made him jumpy. Tells everything as soon as somebody shows him his own letter.\nIf the city had heard that Sir Aldous was dead, a nephew would have sold Pell to a mill owner. That\'s true.\nHe also bought himself the coat. That\'s true as well.' },
      { name: 'Sir Aldous Pell', role: 'Landlord', race: '', base: 'Specter', hp: 22, ac: 12, desc: 'An old man in a nightshirt and a nightcap. You can see the wall through him.', personality: 'Polite, hard of hearing, very cold.\nThinks it\'s the winter he fell asleep in.\nAsks everybody to do something about the fire.' } ],
    letter: { title: 'The steward\'s letter', text: 'Rudd,\n\nThere are strangers in the village. If they come up the road, turn them round. I don\'t want them hurt, I want them gone. Ten gold now, ten more when it\'s quiet.\n\nNobody goes near the crypt. That means you too.\n\nBurn this.\n\nC. Hask' },
    scenes: [
      { line: 'The Dry Goose: tavern at night, rain outside, Bess Tolley, Jory Tolley', at: { 'Bess Tolley': ['8,6'], 'Jory Tolley': ['14,6'] },
        say: 'It has rained since noon, and all of Pell is in the Dry Goose, because the Dry Goose has a fire. Nobody says much. By the door stands a row of small sacks, each with a name pinned to it.\n\nA woman with flour on her arms puts down four mugs. She sees you looking.\n\n"Rent day," she says. "Drink up. You may want to be upstairs by nine."',
        notes: 'Let them settle in, then let them ask. What people here know:\n\nThe rent goes to Sir Aldous at Pell House. His steward, Corwin Hask, comes for it with a cart. Nobody has seen Sir Aldous himself in six years.\n\nLast night three dead men knocked at the mill and held out a sack. The miller paid. Tonight it\'s the Goose\'s turn.\n\nJory, under the table, has seen the steward go to the Pell crypt with a lamp and a broom.\n\nWhen it gets quiet, bring in the next scene.' },
      { line: 'The rent is due: 3 skeletons', stay: true, at: { Skeleton: ['10,11', '11,12', '10,13'] },
        say: 'Three knocks, slow and even. The door opens by itself.\n\nThree skeletons stand in the rain, in what\'s left of good green coats. The one in front holds out an open sack. It doesn\'t speak. It shakes the sack, and waits.',
        notes: 'They only fight if somebody stops them, or if nobody has paid after a minute.\n\nIf the rent goes in the sack, they bow and walk off into the rain. Anybody can follow them, all the way to the crypt.\n\nTheir buttons have a heron on them. Everyone in the room knows it from the rent book: it\'s the Pell crest.\n\nAfterwards Bess asks them to find out who is sending the dead, and make it stop. She\'ll pay 40 gold. Pell House is an hour up the road.',
        job: { title: 'Find out who sends the dead for the rent', giver: 'Bess Tolley', notes: 'Bess pays 40 gold when it stops. Pell House is an hour up the road.' } },
      { line: 'The Pell road: road in the morning, thin mist, 3 bandits, ambush', letter: true, props: [['14,road,-1', 'log'], ['14,road,0', 'log'], ['14,road,1', 'log'], ['14,road,2', 'log'], ['11,road,-2', 'bush'], ['12,road,-2', 'bush'], ['13,road,-2', 'bush'], ['11,road,3', 'bush'], ['12,road,3', 'bush']], at: { Rudd: ['15,road,0'], Bandit: ['12,road,-3', '13,road,-3', '12,road,4'] }, more: function(s) { s.foes.push({ name: 'Rudd', count: 1, seen: true, c: { base: 'Thug', type: 'enemy', hp: 32, maxHp: 32, ac: 11, cr: '1/2', size: 'Medium' } }); },
        say: 'The road to Pell House runs uphill between wet hedges. Somebody has dragged a tree across it, and the cut is fresh.\n\nA big man sits on the trunk, eating an apple.\n\n"House is closed," he says. "Village is that way."',
        notes: 'The big man is Rudd. Three friends are in the hedge. Anyone with a passive Perception of 12 or more sees a boot.\n\nRudd was paid to send people home, not to die for it. He gives up when he\'s badly hurt or two of his friends are down, and he can be bought for more than 20 gold.\n\nThe steward\'s letter is in his coat. He didn\'t burn it, because he can\'t read.' },
      { line: 'Pell House: field at dusk, Corwin Hask', houses: [{ x: 11, y: 1, w: 5, h: 4, type: 'house' }, { x: 16, y: 1, w: 5, h: 4, type: 'house' }], props: [['14,6', 'statue'], ['18,6', 'statue'], ['13,8', 'bush'], ['19,8', 'bush'], ['16,11', 'fountain']], at: { 'Corwin Hask': ['16,7'] },
        say: 'Pell House has forty windows, and one of them is lit. Nobody has cut the grass in years.\n\nA thin man comes out with a lamp before you can knock. He looks at your boots, your weapons, your faces.\n\n"Sir Aldous is not receiving visitors," he says. The lamp shakes.',
        notes: 'There\'s no fight here unless they want one. Corwin is no good at it.\n\nHe says Sir Aldous is ill. Insight, DC 12: he\'s frightened, and not of them. If they show him his letter he sits down on the steps and tells all of it.\n\nIn the house there\'s 140 gold of rent in a strongbox, and the key to the crypt on a hook by the door.\n\nHe\'ll come along if they make him. He very much doesn\'t want to. The crypt is behind the house, past the yew trees.' },
      { line: 'The Pell crypt: crypt at night, 2 skeletons', at: { 'Sir Aldous Pell': ['10,3'], Skeleton: ['9,2', '12,2'] }, props: [['11,2', 'chest', { loot: ['Ring of Warmth'], gp: 60 }]], more: function(s) { s.foes.unshift({ name: 'Sir Aldous Pell', count: 1, c: { base: 'Specter', look: 'Specter', type: 'enemy', hp: 22, maxHp: 22, ac: 12, cr: '1' } }); },
        say: 'Somebody has swept down here.\n\nOn the steps at the far end sits an old man in a nightshirt, with an account book on his knees. You can see the wall through him. Two skeletons stand behind him like footmen.\n\n"You\'re late," he says. "And where is Hask? My fire has gone out."',
        notes: 'Sir Aldous doesn\'t attack anyone who is polite. If it comes to a fight, press Start the fight. If not, don\'t.\n\nHe has no idea he\'s dead. Saying it to his face: Persuasion, DC 15. With proof (the date, his own coffin, Corwin) it\'s DC 10.\n\nOr give him the rent. He holds out his hands and the coins fall straight through them. He looks at them on the floor for a long time. Then he knows.\n\nWhat he does then is up to them. He might let the village off, since the money is no use to him. He might want Corwin to go on, honestly this time. Either way he lies down, and the skeletons with him, and it\'s quiet. For the XP: open his row, press Whose side, then Nobody\'s.\n\nIf they insult him or go for the chest, he rings for the footmen. In the chest: 60 gold and the ring he always wore against the cold.' } ] },

  { id: 'egg', name: 'The Wrong Egg', level: 5, hours: 'Three to four hours',
    pitch: 'An innkeeper bought a griffon\'s egg to draw a crowd. It isn\'t a griffon\'s, and the family has noticed.',
    truth: 'Two weeks ago three trappers climbed to a ledge and took an egg. They sold it to Hetty Crumb in Tarn as a griffon\'s, for 30 gold. It\'s a copper dragon\'s. Skarn, the brother, was out hunting, and has been looking ever since. Skarn is young, clever, fond of jokes, and not joking now. Since then the trappers have found out what a dragon\'s egg is worth.',
    people: [
      { name: 'Hetty Crumb', role: 'Innkeeper', race: 'Halfling', desc: 'Stands on a crate behind the bar. Apron with a griffon stitched on it, brand new.', personality: 'Keeps the Pike and Barrel in Tarn. Two coppers a look at the egg, five to touch it.\nHas already named it Gerald.\nGives it up if somebody tells her plainly what\'s coming. Cries a little.' },
      { name: 'Ansel Voss', role: 'Hunter', race: 'Human', base: 'Veteran', hp: 58, ac: 17, desc: 'Burn scars on one side of the neck, from something that wasn\'t fire.', personality: 'Leads the trappers. Has a buyer in the city who pays 2,000 gold.\nOffers 100 first, and is friendly about it.\nKnows exactly whose egg it is, and has told his men it\'s fine.' },
      { name: 'Skarn', role: 'Copper dragon', race: '', base: 'Young Copper Dragon', hp: 119, ac: 17, desc: 'The color of an old kettle. As big as a hay cart, and lands like a cat.', personality: 'Young for a dragon, about the age of somebody\'s grandmother.\nCan\'t resist a good riddle, even now.\nBlames the trappers more than the village, but it\'s the village that\'s down there.' } ],
    scenes: [
      { line: 'The Pike and Barrel: tavern at night, Hetty Crumb', props: [['15,4', 'egg']], at: { 'Hetty Crumb': ['14,4'] },
        say: 'You can hear the Pike and Barrel from the other end of Tarn. Inside there\'s a line of people going all the way round the room, and it ends at the stove.\n\nOn the stove, in a nest of dish towels, sits an egg the size of a bucket. A halfling stands next to it on a crate.\n\n"Two coppers a look, five to touch!" she shouts. "A real live griffon, any day now!"',
        notes: 'Let them have a look at it. It\'s warm, and it has a green shine when the light hits it.\n\nNature or Arcana, DC 13: griffon eggs are white and half this size. This is a dragon\'s, and a copper one.\n\nHetty bought it from three trappers two weeks ago. One of them was here this afternoon, looking at the windows.\n\nWhen they\'ve had their fun, bring in the next scene.' },
      { line: 'The trappers: 3 scouts', stay: true, at: { 'Ansel Voss': ['10,10'], Scout: ['11,11', '10,12', '11,13'] }, more: function(s) { s.foes.unshift({ name: 'Ansel Voss', count: 1, c: { base: 'Veteran', type: 'enemy', hp: 58, maxHp: 58, ac: 17, cr: '3' } }); },
        say: 'The door bangs open, and the line goes quiet from the back to the front.\n\nFour people in leather, with mud to their knees. The one in front has scars down his neck. He puts a purse on the bar.\n\n"We sold you that by mistake," he tells the halfling. "Here\'s a hundred. Hand it over."',
        notes: 'Hetty looks at the party. She really doesn\'t want to.\n\nIf nobody steps in, Ansel takes the egg and they meet him again at the bridge. If there\'s a fight, one scout goes straight for the egg.\n\nThe egg has AC 13 and 20 HP. Whoever carries it needs both hands. If it drops: a Dexterity save, DC 12, to catch it.\n\nAnyone they catch will tell them where it\'s from: a ledge above the High Bridge, half a day up. And that there was another dragon\'s bed beside it.' },
      { line: 'Tarn: village street in the morning', at: { Skarn: ['13,7'] }, more: function(s) { s.foes.push({ name: 'Skarn', count: 1, c: { base: 'Young Copper Dragon', look: 'Young Copper Dragon', type: 'neutral', hp: 119, maxHp: 119, ac: 17, cr: '7', size: 'Large' } }); },
        say: 'In the morning a shadow goes over the market, and then over it again.\n\nEverybody looks up. Something the color of an old kettle folds its wings and comes down in the middle of the street, so lightly that the eggs on the next stall don\'t roll.\n\n"Good morning," says the dragon. "I had a brother. He\'s about this big, and he doesn\'t talk yet. I\'d like him back."',
        notes: 'This is Skarn, and this is a talk. Skarn is on nobody\'s side yet. If it goes wrong, open Skarn\'s row and press Whose side.\n\nSkarn can smell that the egg was here. If they\'re honest, Skarn wants it carried home by somebody with hands: "I have claws. He has a shell. You see the problem."\n\nIf they lie, Skarn gives them until tomorrow noon, and then takes the roofs off one by one to look.\n\nGood jokes help. Skarn will pay for the trouble. The ledge is above the High Bridge.',
        job: { title: 'Bring the egg home', giver: 'Skarn', notes: 'To the ledge above the High Bridge, before tomorrow noon. Don\'t drop it.' } },
      { line: 'The High Bridge: rope bridge at dusk, hill giant',
        say: 'The path ends at a gorge, and a rope bridge goes across it. It\'s old, it\'s long, and it\'s moving a little, though there\'s no wind.\n\nOn the far side a boulder scratches its stomach and stands up.\n\n"Egg," it says, very pleased.',
        notes: 'The hill giant hasn\'t had breakfast, or lunch. It wants the egg and doesn\'t want anything else.\n\nIt\'s easy to trick. A big cheese would do, or a rock in a dish towel. Deception is at advantage.\n\nIt\'s too heavy for the bridge. If it steps on, a rope snaps: the buttons for that are under Play, 3D table.\n\nIf Ansel got the egg, he\'s on the bridge with it when they get here, and the giant has seen him.' },
      { line: 'Skarn\'s ledge: dragon\'s lair, Skarn', at: { Skarn: ['15,4'] }, props: [['17,2', 'chest', { loot: ['Cloak of Protection'], gp: 400 }]], more: function(s) { s.foes = [{ name: 'Skarn', count: 1, c: { base: 'Young Copper Dragon', look: 'Young Copper Dragon', type: 'neutral', hp: 119, maxHp: 119, ac: 17, cr: '7', size: 'Large' } }]; },
        say: 'The cave is warm, and it smells of hot metal. There\'s gold in it, and also a great many spoons, a weathervane and half a church bell.\n\nIn the corner is a hollow in the coins, just the size of a bucket.\n\nSkarn is lying around it, and doesn\'t look at you. Skarn looks at the egg.',
        notes: 'If the egg is whole, somebody puts it in the hollow. It rocks. It cracks. A wet copper snout comes out, sneezes acid on the nearest boot, and looks at whoever carried it.\n\n"Oh, wonderful," says Skarn. "Now he likes you."\n\nSkarn opens the chest for them: 400 gold and a cloak. And one favor, any time.\n\nIf the egg broke, or Ansel has it, then it\'s a fight, or a very good apology. Open Skarn\'s row, press Whose side, then start the fight.\n\nIf they fight, you can bring the roof down and the lava up under Play, 3D table.' } ] }
];
// Who comes along if the players bring nobody. The numbers are worked out by the character maker
var EVENING_HEROES = [
  { name: 'Dorrit Flint', race: 'Hill dwarf', cls: 'Cleric', sub: 'Life', roll: { str: 13, dex: 10, con: 14, int: 8, wis: 15, cha: 12 }, skills: ['medicine', 'religion', 'insight', 'persuasion'], look: { body: 'knight', build: 'stout', skin: 's3', hair: 'long', hairColor: 'white', outfit: 'black', shield: 'round' }, about: 'I bury people for a living, and I do it properly. I take it personally when they get up again.' },
  { name: 'Wat Carter', race: 'Human', cls: 'Fighter', style: 'Defense', sub3: 'Champion', roll: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 }, skills: ['athletics', 'perception', 'animal_handling', 'intimidation'], look: { body: 'knight', hat: 'helmet', skin: 's5', outfit: 'orange', shield: 'tall' }, about: 'I drove a cart until somebody stole it. I\'d like a better one.' },
  { name: 'Tansy Burrows', race: 'Lightfoot halfling', cls: 'Rogue', sub3: 'Thief', roll: { str: 8, dex: 15, con: 14, int: 12, wis: 10, cha: 13 }, skills: ['stealth*', 'sleight_of_hand*', 'perception', 'investigation', 'acrobatics', 'deception'], look: { body: 'rogue', build: 'small', skin: 's2', hairColor: 'ginger', outfit: 'green' }, about: 'One of eleven children. I learned early to eat fast and pick locks.' },
  { name: 'Ilven Marsh', race: 'High elf', cls: 'Wizard', sub2: 'Evocation', roll: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 }, skills: ['arcana', 'history', 'investigation', 'nature'], look: { body: 'mage', build: 'slim', skin: 's4', hair: 'long', hairColor: 'black', ears: 'pointed', outfit: 'purple' }, about: 'Two schools asked me to leave, both because of the same experiment. It would have worked.' }
];
function eveningHero(h, lv) {
  var ch = { name: h.name, race: h.race, cls: h.cls, level: lv, sub: h.sub || lv >= 2 && h.sub2 || lv >= 3 && h.sub3 || '', style: h.style || '', kit: 0, roll: Object.assign({}, h.roll), skills: {} }, top = CLASSES[h.cls].order[0];
  if (lv >= 4) ch.roll[top] += 2; h.skills.forEach(function(k) { ch.skills[k.replace('*', '')] = /\*/.test(k) ? 2 : 1; });
  ch.spells = pickSpells(h.cls, [], heroLimits(ch)); var pc = buildHero(ch); pc.journal = pc.about = h.about; pc.avatar = cleanAvatar(h.look); return pc;
}

// ── Putting one in the campaign ──────────────────────────────
function eveningIn(e, heroes) {
  e.people.slice().reverse().forEach(function(p) {
    if (npcs.some(function(n) { return n.name === p.name; })) return;
    npcs.unshift(Object.assign({ id: uniqueId(), alignment: '', base: 'Commoner', hp: 4, ac: 10, cr: String((knownMonster(p.base || 'Commoner') || {}).cr || 0), tags: [], traits: [], stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 } }, p));
  });
  var hand = e.letter && { id: uniqueId(), to: [], pic: '', thumb: '', title: e.letter.title, text: e.letter.text }; if (hand) handouts.unshift(hand);
  e.scenes.forEach(function(x) {
    var s = readPlan(x.line); if (x.stay) s.map = 'stay'; if (x.more) x.more(s);
    s.say = x.say; s.notes = x.notes; if (x.letter && hand) s.hand = hand.id; if (x.job) s.job = x.job; if (x.props) s.props = x.props.map(function(p) { return { at: p[0], icon: p[1], more: p[2] || {} }; }); if (x.houses) s.houses = x.houses; if (x.at) s.foes.forEach(function(f) { if (x.at[f.name]) f.at = x.at[f.name]; });
    tonight.list.push(s);
  });
  if (heroes) EVENING_HEROES.forEach(function(h) { if (!party.some(function(p) { return p.name === h.name; })) party.push(eveningHero(h, e.level)); });
}
function eveningStart(id, fresh) {
  var e = EVENINGS.find(function(x) { return x.id === id; }), t = document.getElementById('eve-heroes'), heroes = (!t || t.checked) && (fresh || !party.length);
  var done = function() {
    if (fresh) { worldTotalHours = 19; updateWorldDisplay(); } // it starts in the evening
    eveningIn(e, heroes); savePartyStorage(); renderParty(); renderNPCs(); renderHandouts(); scenesSaved(); shut('eve-modal'); shut('camp-modal'); switchTab('tonight'); if (window.cloudSaveNow) window.cloudSaveNow();
    showToast(fresh ? e.name + ' is ready. Send the players their link, then press Go on the first scene.' : e.name + ' is at the bottom of Tonight', 'success', 9000);
  };
  if (!fresh) { done(); return; }
  campSwap(async function() { return null; }, { id: String(uniqueId()), name: e.name }, done);
}

// ── Choosing one ─────────────────────────────────────────────
function openEvening(id) {
  var e = EVENINGS.find(function(x) { return x.id === id; }), b = '<div class="modal-btns"><button class="btn btn-ghost" onclick="' + (e ? 'openEvening()' : 'shut(\'eve-modal\')') + '">' + (e ? 'Back' : 'Close') + '</button>';
  document.querySelectorAll('header .pop').forEach(function(p) { p.hidden = true; });
  if (!e) {
    popup('eve-modal', 560, 2620, '<h3>Ready-made evenings</h3><p class="note">A whole adventure: where it happens, who is there, what to read out and what to know.</p>' + EVENINGS.map(function(x) {
      return '<div class="item-row"><div class="grow"><b class="name">' + esc(x.name) + '</b><small>' + esc(x.pitch) + ' For level ' + x.level + '.</small></div><button class="btn btn-ghost btn-sm" onclick="openEvening(\'' + x.id + '\')">Look at it</button></div>'; }).join('') + b + '</div>', function() { shut('eve-modal'); });
    return;
  }
  popup('eve-modal', 560, 2620, '<h3 class="name">' + esc(e.name) + '</h3><p>' + esc(e.pitch) + '</p><p class="note mt-2">' + esc(e.hours) + ', for four heroes of level ' + e.level + '. ' + cap(numberWord(e.scenes.length)) + ' scenes, ' + numberWord(e.people.length) + ' people' + (e.letter ? ' and a letter to hand out' : '') + '.</p>' +
    '<div class="act-head mt-3">What\'s really going on</div><p>' + esc(e.truth) + '</p>' +
    '<label class="eve-who mt-3"><input type="checkbox" id="eve-heroes" checked><span>Bring four ready-made heroes<small>' + EVENING_HEROES.map(function(h) { return esc(h.name) + ', ' + esc(low(h.race).replace('lightfoot ', '').replace(/^(hill|high) /, '')) + ' ' + esc(low(h.cls)); }).join('. ') + '. Each player picks one on their phone.' + (party.length ? ' Only for a new campaign: here you have your own.' : '') + '</small></span></label>' +
    b + '<span class="grow"></span>' + (campEmpty() ? '' : '<button class="btn btn-ghost" onclick="eveningStart(\'' + e.id + '\')">Add it to this campaign</button>') + '<button class="btn btn-gold" onclick="eveningStart(\'' + e.id + '\',true)">Start it as a new campaign</button></div>', function() { shut('eve-modal'); });
}
