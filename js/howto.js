// ============================================================
// HOW DO I — everything the DM can do in this app, in plain words, with a
// button that goes there. One list: the "How do I" page under Look up, and
// Find (Ctrl+K), where typing "new campaign" or "undo" brings it up.
// ask: other words somebody might type. go: what the button does, do: what it says
// ============================================================
function toPlay(side) { switchTab('initiative'); playSide(side || 'order'); }
function toMapSetup() { switchTab('initiative'); if (!document.getElementById('tab-map').classList.contains('show-setup')) toggleMapSetup(document.querySelector('[onclick^="toggleMapSetup"]')); }
var HOWTO = [
  { at: 'Getting started', list: [
    { name: 'Start a new campaign, or open another', ask: 'new campaign start over reset switch change open old second game', text: 'Menu, then Campaigns. The one you have is put away whole, and you can open it again from the same place.', do: 'Campaigns', go: function() { openCampaigns(); } },
    { name: 'Play a ready-made adventure', ask: 'ready made adventure module one shot oneshot premade story evening session first game beginner nothing prepared example', text: 'Menu, Campaigns, Ready-made evenings. It brings the scenes, the people, what to read out and four heroes if you want them. Change whatever you like.', do: 'Ready-made evenings', go: function() { openEvening(); } },
    { name: 'Get the players on their phones', ask: 'invite share link qr code join phone connect player view', text: 'Menu, then Invite players. They scan the code or open the link, and pick or make their hero. Nobody needs an account.', do: 'Invite players', go: function() { openPlayerView(); } },
    { name: 'Make a hero', ask: 'add new character create player pc import dnd beyond sheet', text: 'Players can make their own on their phone, step by step. You can do it for them on the Party page, or paste in a sheet you already have.', do: 'Add a character', go: function() { switchTab('party'); addCharacter(); } },
    { name: 'Put the game on the TV', ask: 'tv 3d table screen second window cast living world', text: 'Open the 3D table and drag that window to the TV. It follows the fight by itself.', do: 'Open the 3D table', go: function() { openTV(); } },
    { name: 'Go back to an earlier save', ask: 'backup restore save file export import download lost copy load', text: 'Everything saves by itself. Menu, then Saves and backups, has one for each of the last seven days, and you can keep copies or download a file.', do: 'Saves and backups', go: function() { openSessionsModal(); } },
    { name: 'Take something back', ask: 'undo mistake wrong oops revert ctrl z', text: 'The Undo button at the top, or Ctrl+Z. It says what it will undo, and you can press it several times.' },
    { name: 'Roll dice for myself', ask: 'dice die d20 d6 roller secret', text: 'Dice, at the top. Only you see what you roll there.', do: 'Dice', go: function() { togglePop('dice-pop', true); } },
    { name: 'Use another computer, or sign out', ask: 'sign out log out account login settings laptop device password tablet ipad phone', text: 'Sign in with the same account and everything is there, on a tablet too. Signing out is at the bottom of the Menu.', do: 'Menu', go: function() { togglePop('menu-pop', true); } }
  ] },
  { at: 'Running a fight', list: [
    { name: 'Add monsters', ask: 'add creature enemy enemies goblin spawn combatant', text: 'In Play, press Add and start typing. "3 wolves" gives you three. Or let the app pick a whole fight that suits the party.', do: 'Add a creature', go: function() { toPlay('add'); document.getElementById('new-name').focus(); } },
    { name: 'Start a fight', ask: 'begin combat initiative roll order battle encounter random', text: 'Add the monsters, then press Start the fight. The phones ask everyone for initiative, and the fight begins after the last roll.', do: 'Go to the fight', go: function() { toPlay(); } },
    { name: 'Take a monster\'s turn', ask: 'attack act monster action enemy turn cast spell multiattack', text: 'Press Act on its row, or click it on the map. Everybody it can reach is a button under each attack. To move it, drag it.' },
    { name: 'Bend the rules', ask: 'strict are you sure rules off allow override break ignore limit', text: 'You always can: say yes when it asks. If you\'d rather not be asked, turn it off under More, next to Next turn. Cover, slow ground and attunement are in there too.' },
    { name: 'Change somebody\'s HP', ask: 'damage heal hit points hp hurt temporary fall', text: 'Damage or heal on their row. For several at once, use More, then Damage or heal several.', do: 'Several at once', go: function() { toPlay(); openAoEModal(); } },
    { name: 'Put a condition on somebody', ask: 'condition prone poisoned stunned exhaustion exhausted effect immune resistance', text: 'Open their row in the turn order and press Conditions.' },
    { name: 'Ask for a roll', ask: 'skill check saving throw save perception stealth ability request', text: 'Press Dice at the top, then Ask the players for a roll. Pick the skill or save and who has to roll. Every phone asks at once, and you see the totals come in. A DC is optional, and only you see it. For one hero, there\'s also a button on their row.', do: 'Ask now', go: function() { askAll(); } },
    { name: 'When a player tries something odd', ask: 'improvise stunt creative something else try rule of cool custom action', text: 'They press Try something on their phone and write it down. You get a window: ask for a roll, let it just work, or say no and they keep their action.' },
    { name: 'Somebody changes sides', ask: 'change side betray traitor bribe friend enemy ally neutral turn against join surrender peace charm persuade hostile', text: 'Open their row under Turn order and press Whose side: against the heroes, with them, or on nobody\'s side.' },
    { name: 'Somebody who isn\'t what they seem', ask: 'disguise doppelganger hag dragon human form shapechanger secret identity reveal impostor illusion mask rakshasa', text: 'Press Disguise on a creature\'s row and say who the players see. Everybody\'s phone and the TV show that person, you keep the real attacks. Press Show what it is for the reveal. You can also type it when you add one: green hag as an old woman.', do: 'Turn order', go: function() { openArea('play'); playSide('order'); } },
    { name: 'Keep a monster secret', ask: 'hide hidden invisible ambush surprise reveal secret monster', text: 'Press Hide from players on its row. When it shows itself, press it again, or Make an entrance if it deserves one on the TV. Surprised is there as well.' },
    { name: 'Change what a monster can do', ask: 'edit custom homebrew monster stat block actions boss legendary lair phases looks like', text: 'Press Act on its row, then Edit. You can change its attacks, give it legendary actions or phases, and pick what it looks like on the TV.' },
    { name: 'Take somebody out', ask: 'remove delete leave gone away monster hero creature', text: 'Remove on their row takes them out of the fight. To delete a hero for good, press More on their card on the Party page.' },
    { name: 'Time each turn', ask: 'timer clock slow players turn time limit', text: 'It\'s under More, next to Next turn.' },
    { name: 'End the fight', ask: 'finish stop combat over clear remove dead bodies', text: 'More, then End the fight. XP and loot from the dead are kept for you to hand out.' },
    { name: 'Bring back a dead hero', ask: 'death dead died revive resurrect raise killed', text: 'On the Party page, press What now? under their name. It shows which spells can still help.', do: 'Party', go: function() { switchTab('party'); } }
  ] },
  { at: 'The map', list: [
    { name: 'Get another map', ask: 'new map change draw generate battle map tavern forest town road', text: 'In Play, press Change map. Pick one and the app draws it.', do: 'Change map', go: toMapSetup },
    { name: 'Use my own map', ask: 'upload picture image battle map own import grid', text: 'Press Change map, then Upload. The app counts the squares printed on it and asks if that\'s right.', do: 'Change map', go: toMapSetup },
    { name: 'Make a dungeon', ask: 'dungeon random generate rooms traps delve crawl', text: 'The app draws one, fills it with monsters, traps and treasure that suit the party, and hides it until they walk in.', do: 'Make a dungeon', go: function() { toPlay(); askDelve(); } },
    { name: 'Move and zoom the map', ask: 'zoom pinch drag finger touch tablet ipad phone scroll closer bigger', text: 'Drag a creature to move it, press it to see what it can do. Zoom with two fingers, on a tablet or on your laptop\'s trackpad, or with the plus and minus above the map. See everyone brings it all back into view.' },
    { name: 'Hide or show parts of the map', ask: 'fog of war reveal dark explore vision lift', text: 'Use Hide and Reveal above the map and paint. Under Change map you can hide all of it, or let the heroes uncover what they see as they walk.', do: 'Change map', go: toMapSetup },
    { name: 'Put down walls, doors, chests and traps', ask: 'wall door lock chest trap prop furniture tree object place', text: 'Wall and Props are above the map. Click a door, chest or trap afterwards to lock it, fill it or hide it.', do: 'Go to the map', go: function() { toPlay(); } },
    { name: 'Show where a spell lands', ask: 'area aoe template radius cone measure distance range', text: 'Area marks a circle that players see. Measure gives you the distance.' },
    { name: 'Keep a map for later', ask: 'save map store reuse keep table', text: 'Press Change map, then Save this map. To keep the creatures too, use Keep it for later.', do: 'Change map', go: toMapSetup }
  ] },
  { at: 'Between fights', list: [
    { name: 'Rest', ask: 'long rest short rest sleep camp hit dice recover heal', text: 'Between fights, press the time above the map. A short rest makes the phones offer Hit Dice, a long one runs until morning.', do: 'Open the clock', go: function() { switchTab('initiative'); openClock(); } },
    { name: 'Let time pass or change the weather', ask: 'time weather rain night day morning evening hour travel snow clock calendar', text: 'Between fights, press the time above the map, or go to World, Time and weather.', do: 'Time and weather', go: function() { switchTab('world'); } },
    { name: 'Somebody can\'t make it tonight', ask: 'missing absent player away skip sit out not here late', text: 'Party, More on their card, then Not here tonight. Fights and rolls don\'t wait for them and gold is split without them. Or let another player run them: on their phone, Menu, Play another hero too. You pick if they get XP. Press Here now when they turn up.' },
    { name: 'Level up without XP', ask: 'milestone story chapter no xp everyone level whole party advance', text: 'Loot, Experience, then Everyone goes up a level. Each of them does it on their own phone. Press We don\'t count XP there and the XP goes away everywhere.', do: 'Experience', go: function() { switchTab('xp'); } },
    { name: 'Give XP and level up', ask: 'xp experience level up milestone points advance', text: 'XP from a fight waits under Loot, Experience, and one button shares it out. Players level up on their phone. To level just one of them, press More on their card on the Party page.', do: 'Experience', go: function() { switchTab('xp'); } },
    { name: 'Give a hero a companion', ask: 'pet animal wolf familiar mount horse hireling guard follower ally npc sidekick beast player controls runs', text: 'Party, More on their card, then Companions. Their player runs it from their phone, on their own turn. Somebody already on the table can join too: open their row and press Whose side. A Beast Master\'s animal gets its bonuses by itself.' },
    { name: 'Give or take gold', ask: 'gold money pay reward inn room cost price tax bribe coins everyone', text: 'The Gold button on the Party page. Give or take it from everybody at once, each the same or shared between them. Players can also pay for something themselves: they tap their gold in the Bag.', do: 'Open it', go: function() { switchTab('party'); openGold(); } },
    { name: 'Hand out loot', ask: 'loot treasure gold money coins item magic reward give drop', text: 'What the dead leave behind is under Loot in Play, where players can pick it up themselves. You can also give anyone anything.', do: 'Give someone an item', go: function() { switchTab('loot'); openGrantItemModal(); } },
    { name: 'Open a shop', ask: 'shop store merchant buy sell trade price vendor market', text: 'Under Loot, name the shop, pick a kind, and it fills its own shelves. Players shop on their phone, and you say yes or no to each deal.', do: 'Shops', go: function() { switchTab('loot'); document.getElementById('shop-new-name').focus(); } },
    { name: 'Give a feat, blessing or curse', ask: 'feat gift boon curse blessing power ability', text: 'On the Party page, press More on their card, then Feats and gifts.', do: 'Party', go: function() { switchTab('party'); } },
    { name: 'Add a spell of my own', ask: 'homebrew spell custom own made up new', text: 'Open the hero\'s sheet, then Fighting and spells, and press Add a spell. Type any name and fill in what it does.', do: 'Party', go: function() { switchTab('party'); } },
    { name: 'Give Inspiration', ask: 'inspiration inspire reward roleplay', text: 'Press Inspire on their card on the Party page, or Give inspiration on their row in a fight.', do: 'Party', go: function() { switchTab('party'); } },
    { name: 'Write to the players', ask: 'message whisper secret note text send tell private', text: 'Message on someone\'s card goes only to them. Message everyone is at the top of the Party page.', do: 'Party', go: function() { switchTab('party'); } }
  ] },
  { at: 'The story', list: [
    { name: 'Read what a player writes to me', ask: 'whisper secret message from player private answer reply', text: 'Players find Write to your DM in their phone\'s Menu. It shows up in the corner of your screen, only for you. Answer goes back to their phone alone.' },
    { name: 'Plan the evening', ask: 'tonight prepare prep plan scene session encounter agenda', text: 'Under Story, Tonight, write one line for each scene, like "Old mill: forest at night, 6 wolves". One press puts it on the table.', do: 'Tonight', go: function() { switchTab('tonight'); } },
    { name: 'Remind everyone what happened', ask: 'recap last time previously summary journal history log', text: 'The app takes notes while you play. Under Story, Last time, you fix the wording and show it on the phones and the TV.', do: 'Last time', go: function() { switchTab('story'); } },
    { name: 'Show a letter or a picture', ask: 'handout letter picture image show note clue document', text: 'Make a handout under Story, and hand it to one player or all of them.', do: 'Handouts', go: function() { switchTab('handouts'); } },
    { name: 'Make up a person on the spot', ask: 'npc somebody name improvise innkeeper villager person stranger', text: 'Menu, then Make somebody up. You get a face, a voice, something they want and something they hide.', do: 'Make somebody up', go: function() { openSomebody(); } },
    { name: 'Keep track of quests', ask: 'quest mission goal objective reward task', text: 'They\'re under Story, Quests, and you choose which ones the players see.', do: 'Quests', go: function() { switchTab('quests'); } },
    { name: 'Show the world', ask: 'world map travel region continent town city pin flag journey', text: 'Under World, Map, draw one or upload yours, and tap to add places. Move the flag and the TV shows the trip.', do: 'World map', go: function() { switchTab('worldmap'); } },
    { name: 'Write down something for myself', ask: 'notes private dm notes remember write', text: 'Story, Notes. Only you see them.', do: 'Notes', go: function() { switchTab('notes'); } },
    { name: 'Use AI to help write', ask: 'ai key anthropic openrouter api generate claude', text: 'Everything works without it. With a key of your own, the app can also write people, places and fights.', do: 'AI key', go: function() { promptAPIKey(); } }
  ] }
];
var HOWTO_ALL = HOWTO.reduce(function(a, g) { return a.concat(g.list); }, []);
function howtoGo(i) { closeModal('find-modal'); setTimeout(HOWTO_ALL[i].go, 0); } // after this click is over, or it would close what it opens
function howtoHTML(h) { return '<p>' + esc(h.text) + '</p>' + (h.go ? '<div class="chips mt-2"><button class="btn btn-gold btn-sm" onclick="howtoGo(' + HOWTO_ALL.indexOf(h) + ')">' + esc(h.do) + '</button></div>' : ''); }
// How well it fits what they typed: every word has to begin a word we know. -1 = not at all
function howtoFits(h, words) {
  var all = (h.name + ' ' + h.ask).toLowerCase().split(/[^a-z0-9]+/), small = /^(how|do|does|i|a|an|the|to|my|of|for|in|on|can|is|it|up|and|what|where|with)$/;
  var w = words.filter(function(x) { return !small.test(x); }); if (!w.length) return -1;
  return w.every(function(x) { return all.some(function(k) { return x.length > 2 ? k.indexOf(x) === 0 || x.length > 4 && x.replace(/(ing|s|ed)$/, '') === k : k === x; }); }) ? (w.every(function(x) { return h.name.toLowerCase().indexOf(x) >= 0; }) ? 0.5 : 1.5) : -1;
}
document.addEventListener('DOMContentLoaded', function() {
  document.getElementById('howto-list').innerHTML = HOWTO.map(function(g) {
    return '<section class="howto"><h2>' + esc(g.at) + '</h2>' + g.list.map(function(h) { return '<details><summary>' + esc(h.name) + '</summary>' + howtoHTML(h) + '</details>'; }).join('') + '</section>';
  }).join('');
});
