// ============================================================
// PATHS: every subclass the app knows, shared with the phones. What each power does is said in our own
// words, in a line or two. The one each class has in the free rules (`srd`) keeps its powers in classes.js.
//   say      one line for choosing        gets    [level, name, what it does]
//   spells   always prepared, by class level        more    may be learned, by class level
//   casts    a fighter or rogue who learns wizard spells
// What they do by themselves is in js/paths.js
// ============================================================
var PATHS = {
  Barbarian: {
    'Berserker': { srd: true, say: 'Rage harder: one more swing every turn, and it wears you out.' },
    'Totem Warrior': { say: 'An animal spirit fights with you. The bear shrugs off nearly everything.', gets: [
      [3, 'Spirit Seeker', 'You can speak with animals, and look through their eyes, as rituals.'],
      [3, 'Totem Spirit', 'Pick an animal. While you rage, the bear halves all damage except psychic, the eagle is hard to hit as it runs past and can dash as a bonus action, and the wolf gives friends advantage against whoever you stand next to.'],
      [6, 'Aspect of the Beast', 'The bear carries twice as much and breaks things with advantage. The eagle sees a mile away clearly. The wolf tracks at a fast pace.'],
      [10, 'Spirit Walker', 'You can ask nature itself about the land around you, as a ritual.'],
      [14, 'Totemic Attunement', 'While you rage: enemies next to the bear have disadvantage against anyone else, the eagle can fly, and the wolf knocks people over with a bonus action after a hit.']] },
    'Zealot': { say: 'A god feeds your rage. Extra damage, and very hard to keep dead.', gets: [
      [3, 'Divine Fury', 'While you rage, your first hit each turn does 1d6 more, plus half your level.'],
      [3, 'Warrior of the Gods', 'Magic that brings you back from the dead needs no materials.'],
      [6, 'Fanatical Focus', 'Once per rage, roll a failed save again.'],
      [10, 'Zealous Presence', 'Once a day, a shout as a bonus action. Up to ten friends within 60 ft have advantage on attacks and saves until your next turn.'],
      [14, 'Rage Beyond Death', 'While you rage, 0 HP doesn\'t knock you out. You only fall when the rage ends.']] }
  },
  Bard: {
    'Lore': { srd: true, say: 'Knows a bit of everything, and ruins enemies\' rolls with a word.' },
    'Valor': { say: 'Sings in the front line, in better armor, and swings twice.', gets: [
      [3, 'Bonus Proficiencies', 'Medium armor, shields and every weapon.'],
      [3, 'Combat Inspiration', 'Whoever has your die can also add it to damage, or to their AC against one attack.'],
      [6, 'Extra Attack', 'You attack twice with your action.'],
      [14, 'Battle Magic', 'After casting a spell with your action, one weapon attack as a bonus action.']] },
    'Swords': { say: 'A blade dancer: flourishes that hurt, guard or push.', gets: [
      [3, 'Bonus Proficiencies', 'Medium armor and scimitars, and a weapon can stand in for your instrument.'],
      [3, 'Fighting Style', 'Dueling or two-weapon fighting.'],
      [3, 'Blade Flourish', 'When you attack you walk 10 ft faster that turn. Once a turn, a hit can spend an inspiration die: more damage, and with it better AC, a second target, or a shove.'],
      [6, 'Extra Attack', 'You attack twice with your action.'],
      [14, 'Master\'s Flourish', 'Flourish with a d6 instead of spending a die.']] }
  },
  Cleric: {
    'Life': { srd: true, say: 'The best healer there is.', spells: { 1: ['Bless', 'Cure Wounds'], 3: ['Lesser Restoration', 'Spiritual Weapon'], 5: ['Beacon of Hope', 'Revivify'], 7: ['Death Ward', 'Guardian of Faith'], 9: ['Mass Cure Wounds', 'Raise Dead'] } },
    'Knowledge': { say: 'Learns anything, and looks into people\'s heads.', spells: { 1: ['Command', 'Identify'], 3: ['Augury', 'Suggestion'], 5: ['Nondetection', 'Speak with Dead'], 7: ['Arcane Eye', 'Confusion'], 9: ['Legend Lore', 'Scrying'] }, gets: [
      [1, 'Blessings of Knowledge', 'Two more languages, and twice as good in two of Arcana, History, Nature and Religion.'],
      [2, 'Knowledge of the Ages', 'Channel Divinity: be trained in any one skill or tool for ten minutes.'],
      [6, 'Read Thoughts', 'Channel Divinity: someone within 60 ft makes a Wisdom save or you hear what\'s on their mind for a minute. You can end it to plant a Suggestion, with no save.'],
      [8, 'Potent Spellcasting', 'Your cleric cantrips do more damage, by your Wisdom.'],
      [17, 'Visions of the Past', 'Hold something, or sit still somewhere, and see what happened around it.']] },
    'Light': { say: 'Fire and sunlight. Burns whole rooms.', spells: { 1: ['Burning Hands', 'Faerie Fire'], 3: ['Flaming Sphere', 'Scorching Ray'], 5: ['Daylight', 'Fireball'], 7: ['Guardian of Faith', 'Wall of Fire'], 9: ['Flame Strike', 'Scrying'] }, cantrips: ['Light'], gets: [
      [1, 'Bonus Cantrip', 'You know Light.'],
      [1, 'Warding Flare', 'When someone you can see within 30 ft attacks you, a flash in their eyes as your reaction gives them disadvantage.'],
      [2, 'Radiance of the Dawn', 'Channel Divinity: darkness made by magic goes out, and enemies within 30 ft take 2d10 radiant plus your level. Constitution save for half.'],
      [6, 'Improved Flare', 'Warding Flare works for your friends too.'],
      [8, 'Potent Spellcasting', 'Your cleric cantrips do more damage, by your Wisdom.'],
      [17, 'Corona of Light', 'An action: for a minute you shine, and enemies in your light have disadvantage on saves against fire and radiant spells.']] },
    'Nature': { say: 'A druid\'s friend in heavy armor.', spells: { 1: ['Animal Friendship', 'Speak with Animals'], 3: ['Barkskin', 'Spike Growth'], 5: ['Plant Growth', 'Wind Wall'], 7: ['Dominate Beast', 'Grasping Vine'], 9: ['Insect Plague', 'Tree Stride'] }, gets: [
      [1, 'Acolyte of Nature', 'One druid cantrip, and training in Animal Handling, Nature or Survival.'],
      [1, 'Bonus Proficiency', 'Heavy armor.'],
      [2, 'Charm Animals and Plants', 'Channel Divinity: beasts and plants within 30 ft make a Wisdom save or are charmed for a minute, until they\'re hurt.'],
      [6, 'Dampen Elements', 'When you or a friend within 30 ft takes acid, cold, fire, lightning or thunder damage, your reaction halves it.'],
      [8, 'Divine Strike', 'Once a turn a weapon hit does 1d8 more cold damage, 2d8 from level 14.'],
      [17, 'Master of Nature', 'The beasts and plants you charmed do what you say.']] },
    'Tempest': { say: 'Thunder, lightning and heavy armor.', spells: { 1: ['Fog Cloud', 'Thunderwave'], 3: ['Gust of Wind', 'Shatter'], 5: ['Call Lightning', 'Sleet Storm'], 7: ['Control Water', 'Ice Storm'], 9: ['Destructive Wave', 'Insect Plague'] }, gets: [
      [1, 'Bonus Proficiencies', 'Heavy armor and every weapon.'],
      [1, 'Wrath of the Storm', 'When someone next to you hits you, your reaction strikes back for 2d8 lightning or thunder. Dexterity save for half.'],
      [2, 'Destructive Wrath', 'Channel Divinity: your next lightning or thunder damage is as high as it can be, no dice.'],
      [6, 'Thunderbolt Strike', 'Your lightning throws anything up to Large back 10 ft.'],
      [8, 'Divine Strike', 'Once a turn a weapon hit does 1d8 more thunder damage, 2d8 from level 14.'],
      [17, 'Stormborn', 'Under the open sky you can fly as fast as you walk.']] },
    'Trickery': { say: 'Lies, disguises and a double of yourself.', spells: { 1: ['Charm Person', 'Disguise Self'], 3: ['Mirror Image', 'Pass Without Trace'], 5: ['Blink', 'Dispel Magic'], 7: ['Dimension Door', 'Polymorph'], 9: ['Dominate Person', 'Modify Memory'] }, gets: [
      [1, 'Blessing of the Trickster', 'Touch a friend: advantage on Stealth for an hour.'],
      [2, 'Invoke Duplicity', 'Channel Divinity: a perfect double of you for a minute. You have advantage on attacks against anyone you both stand next to.'],
      [6, 'Cloak of Shadows', 'Channel Divinity: invisible until the end of your next turn, or until you attack or cast.'],
      [8, 'Divine Strike', 'Once a turn a weapon hit does 1d8 more poison damage, 2d8 from level 14.'],
      [17, 'Improved Duplicity', 'Four doubles instead of one.']] },
    'War': { say: 'Fights like a soldier, with a god on call.', spells: { 1: ['Divine Favor', 'Shield of Faith'], 3: ['Magic Weapon', 'Spiritual Weapon'], 5: ['Crusader\'s Mantle', 'Spirit Guardians'], 7: ['Freedom of Movement', 'Stoneskin'], 9: ['Flame Strike', 'Hold Monster'] }, gets: [
      [1, 'Bonus Proficiencies', 'Heavy armor and every weapon.'],
      [1, 'War Priest', 'After you attack with your action, one more weapon attack as a bonus action. As many times a day as your Wisdom.'],
      [2, 'Guided Strike', 'Channel Divinity: +10 on an attack roll, after you see the die.'],
      [6, 'War God\'s Blessing', 'Your reaction gives that +10 to a friend within 30 ft.'],
      [8, 'Divine Strike', 'Once a turn a weapon hit does 1d8 more damage of its own kind, 2d8 from level 14.'],
      [17, 'Avatar of Battle', 'Ordinary weapons do only half damage to you.']] }
  },
  Druid: {
    'Land': { srd: true, say: 'More spells, from the land you come from.' },
    'Moon': { say: 'Turns into bears, and worse. The one who fights as a beast.', gets: [
      [2, 'Combat Wild Shape', 'Change as a bonus action. As a beast, a bonus action and a spell slot heal you for 1d8 per level of the slot.'],
      [2, 'Circle Forms', 'You can become much stronger beasts.'],
      [6, 'Primal Strike', 'As a beast, your attacks count as magical.'],
      [10, 'Elemental Wild Shape', 'Spend two uses of Wild Shape to become an air, earth, fire or water elemental.'],
      [14, 'Thousand Forms', 'Alter Self as often as you like.']] }
  },
  Fighter: {
    'Champion': { srd: true, say: 'Simple and strong. Crits more often, nothing to keep track of.' },
    'Battle Master': { say: 'Tricks with every hit: trip them, scare them, hit harder.', gets: [
      [3, 'Combat Superiority', 'You have superiority dice and know a few maneuvers. Each one uses a die. They come back on any rest.'],
      [3, 'Student of War', 'You\'re good with one kind of artisan\'s tools.'],
      [7, 'Know Your Enemy', 'Watch someone for a minute, and your DM tells you how two things about them compare to you.'],
      [10, 'Improved Combat Superiority', 'Your dice get bigger: d10, and d12 from level 18.'],
      [15, 'Relentless', 'When a fight starts and you have no dice left, you get one back.']] },
    'Eldritch Knight': { casts: true, say: 'A fighter who learned some magic: shields, fire, and steel.', gets: [
      [3, 'Spellcasting', 'You learn wizard spells, mostly ones that protect or burn. Intelligence is behind them.'],
      [3, 'Weapon Bond', 'Nobody can disarm you, and your weapon comes to your hand when you call it.'],
      [7, 'War Magic', 'After a cantrip with your action, one weapon attack as a bonus action.'],
      [10, 'Eldritch Strike', 'Whoever your weapon hits has disadvantage on the next save against one of your spells, until the end of your next turn.'],
      [15, 'Arcane Charge', 'When you use Action Surge, you can also teleport 30 ft.'],
      [18, 'Improved War Magic', 'The bonus attack works after any spell.']] },
    'Samurai': { say: 'Never gives up. A burst of attacks with advantage when it matters.', gets: [
      [3, 'Bonus Proficiency', 'One more skill or language.'],
      [3, 'Fighting Spirit', 'A bonus action: advantage on your weapon attacks this turn, and 5 temporary HP, 10 from level 10 and 15 from level 15.'],
      [7, 'Elegant Courtier', 'Your Wisdom helps with Persuasion, and you\'re good at Wisdom saves.'],
      [10, 'Tireless Spirit', 'When a fight starts and you have no Fighting Spirit left, you get one back.'],
      [15, 'Rapid Strike', 'Once a turn, give up advantage on an attack to make one more.'],
      [18, 'Strength Before Death', 'Once a day, when you drop to 0 HP, take a whole turn right then.']] }
  },
  Monk: {
    'Open Hand': { srd: true, say: 'Punches that throw, trip and stun.' },
    'Shadow': { say: 'A ninja: darkness, silence, and stepping from shadow to shadow.', gets: [
      [3, 'Shadow Arts', 'Spend 2 ki to cast Darkness, Darkvision, Pass Without Trace or Silence. You know Minor Illusion.'],
      [6, 'Shadow Step', 'From one dark place to another up to 60 ft away, as a bonus action. Your next melee attack this turn has advantage.'],
      [11, 'Cloak of Shadows', 'In the dark, an action makes you invisible until you attack, cast, or step into bright light.'],
      [17, 'Opportunist', 'When someone next to you is hit by a friend, your reaction hits them too.']] },
    'Four Elements': { say: 'Bends fire, water, air and earth with ki.', gets: [
      [3, 'Disciple of the Elements', 'You know a few elemental disciplines. They cost ki, and work like spells.'],
      [3, 'Elemental Attunement', 'Small tricks with the elements: light a candle, chill a drink, shape a handful of mud.']] }
  },
  Paladin: {
    'Devotion': { srd: true, say: 'The knight in shining armor.', spells: { 3: ['Protection from Evil and Good', 'Sanctuary'], 5: ['Lesser Restoration', 'Zone of Truth'], 9: ['Beacon of Hope', 'Dispel Magic'], 13: ['Freedom of Movement', 'Guardian of Faith'], 17: ['Commune', 'Flame Strike'] } },
    'Ancients': { say: 'Guards life and light. Shields friends from magic.', spells: { 3: ['Ensnaring Strike', 'Speak with Animals'], 5: ['Misty Step', 'Moonbeam'], 9: ['Plant Growth', 'Protection From Energy'], 13: ['Ice Storm', 'Stoneskin'], 17: ['Commune With Nature', 'Tree Stride'] }, gets: [
      [3, 'Nature\'s Wrath', 'Channel Divinity: vines grab someone within 10 ft. Strength or Dexterity save, or they\'re restrained until they get free.'],
      [3, 'Turn the Faithless', 'Channel Divinity: fey and fiends within 30 ft make a Wisdom save or have to run.'],
      [7, 'Aura of Warding', 'Spells do half damage to you and friends within 10 ft, 30 from level 18.'],
      [15, 'Undying Sentinel', 'Once a day, 1 HP instead of 0. And you never grow old and weak.'],
      [20, 'Elder Champion', 'Once a day, for a minute: 10 HP back every turn, paladin spells as a bonus action, and enemies within 10 ft have disadvantage on saves against you.']] },
    'Vengeance': { say: 'Hunts down one enemy and doesn\'t let go.', spells: { 3: ['Bane', 'Hunter\'s Mark'], 5: ['Hold Person', 'Misty Step'], 9: ['Haste', 'Protection From Energy'], 13: ['Banishment', 'Dimension Door'], 17: ['Hold Monster', 'Scrying'] }, gets: [
      [3, 'Abjure Enemy', 'Channel Divinity: someone within 60 ft makes a Wisdom save, or is frightened for a minute and can\'t move. Fiends and undead have disadvantage.'],
      [3, 'Vow of Enmity', 'Channel Divinity, a bonus action: advantage on every attack against one creature within 10 ft, for a minute.'],
      [7, 'Relentless Avenger', 'When you hit someone who walks away from you, go after them: half your speed, and nobody gets a swing at you for it.'],
      [15, 'Soul of Vengeance', 'When the one you swore against attacks, your reaction hits them if you can reach.'],
      [20, 'Avenging Angel', 'Once a day, for an hour: wings, and enemies who come within 30 ft make a Wisdom save or are frightened.']] }
  },
  Ranger: {
    'Hunter': { srd: true, say: 'Knows how to bring down anything.' },
    'Beast Master': { say: 'An animal fights at your side.', gets: [
      [3, 'Ranger\'s Companion', 'A beast that stays with you, fights on your turn and grows with you. Your DM adds it.'],
      [7, 'Exceptional Training', 'Your animal\'s attacks count as magical, and when it doesn\'t attack, it can dash, disengage or help with your bonus action.'],
      [11, 'Bestial Fury', 'Your animal attacks twice.'],
      [15, 'Share Spells', 'A spell you cast on yourself works on your animal too, within 30 ft.']] },
    'Gloom Stalker': { say: 'Strikes first, out of the dark.', spells: { 3: ['Disguise Self'], 5: ['Rope Trick'], 9: ['Fear'], 13: ['Greater Invisibility'], 17: ['Seeming'] }, gets: [
      [3, 'Dread Ambusher', 'Your Wisdom helps your initiative. In the first round you walk 10 ft further and attack once more, and that one does 1d8 extra.'],
      [3, 'Umbral Sight', 'You see 60 ft in the dark, or 30 further than you did. Creatures that see in the dark don\'t see you there.'],
      [7, 'Iron Mind', 'You\'re good at Wisdom saves.'],
      [11, 'Stalker\'s Flurry', 'Once a turn, when you miss, attack again.'],
      [15, 'Shadowy Dodge', 'When someone attacks you without advantage, your reaction gives them disadvantage.']] }
  },
  Rogue: {
    'Thief': { srd: true, say: 'Quick hands, quick feet, gets in anywhere.' },
    'Assassin': { say: 'The first strike is the one that kills.', gets: [
      [3, 'Bonus Proficiencies', 'The disguise kit and the poisoner\'s kit.'],
      [3, 'Assassinate', 'Advantage against anyone who hasn\'t had a turn yet, and every hit on somebody surprised is a crit.'],
      [9, 'Infiltration Expertise', 'With a week and 25 gold you can become somebody else, papers and all.'],
      [13, 'Impostor', 'You can copy how someone talks, writes and walks.'],
      [17, 'Death Strike', 'When you hit somebody surprised, they make a Constitution save or take double damage.']] },
    'Arcane Trickster': { casts: true, say: 'A thief with an invisible hand and a few spells.', cantrips: ['Mage Hand'], gets: [
      [3, 'Spellcasting', 'You learn wizard spells, mostly tricks for the mind and the eyes. Intelligence is behind them.'],
      [3, 'Mage Hand Legerdemain', 'Your Mage Hand is invisible. It picks pockets and locks from 30 ft away, and you move it with a bonus action.'],
      [9, 'Magical Ambush', 'Cast from hiding, and they have disadvantage on the save.'],
      [13, 'Versatile Trickster', 'A bonus action: your Mage Hand distracts someone next to it, and you have advantage against them this turn.'],
      [17, 'Spell Thief', 'Once a day, when a spell hits you, your reaction can steal it for eight hours.']] },
    'Swashbuckler': { say: 'A duelist with style: in, one good hit, and away.', gets: [
      [3, 'Fancy Footwork', 'Whoever you attack can\'t swing at you as you walk away that turn.'],
      [3, 'Rakish Audacity', 'Your Charisma helps your initiative. You get Sneak Attack one on one, when nobody else is next to you.'],
      [9, 'Panache', 'An action: Persuasion against their Insight. An enemy only has eyes for you for a minute, and anyone else is charmed.'],
      [13, 'Elegant Maneuver', 'A bonus action: advantage on your next Acrobatics or Athletics check this turn.'],
      [17, 'Master Duelist', 'Once per rest, when you miss, roll again with advantage.']] }
  },
  Sorcerer: {
    'Draconic': { srd: true, say: 'Dragon blood: tough skin, and one element you excel in.' },
    'Wild Magic': { say: 'Your magic does what it wants. Lucky, and never boring.', gets: [
      [1, 'Wild Magic Surge', 'After a spell with a slot your DM can have you roll a d20. On a 1, something strange happens.'],
      [1, 'Tides of Chaos', 'Advantage on one attack, check or save. Once a day, or again after a surge.'],
      [6, 'Bend Luck', 'Your reaction and 2 points: add or take off a d4 when someone else rolls.'],
      [14, 'Controlled Chaos', 'Roll twice for a surge and pick.'],
      [18, 'Spell Bombardment', 'Once a turn, a damage die that shows its highest number can be rolled again and added.']] }
  },
  Warlock: {
    'Fiend': { srd: true, say: 'A devil\'s bargain: fire, and strength from every kill.', more: { 1: ['Burning Hands', 'Command'], 3: ['Blindness/Deafness', 'Scorching Ray'], 5: ['Fireball', 'Stinking Cloud'], 7: ['Fire Shield', 'Wall of Fire'], 9: ['Flame Strike', 'Hallow'] } },
    'Archfey': { say: 'A lord of the fey: charm, fear and slipping away.', more: { 1: ['Faerie Fire', 'Sleep'], 3: ['Calm Emotions', 'Phantasmal Force'], 5: ['Blink', 'Plant Growth'], 7: ['Dominate Beast', 'Greater Invisibility'], 9: ['Dominate Person', 'Seeming'] }, gets: [
      [1, 'Fey Presence', 'An action: everyone in a 10 ft cube next to you makes a Wisdom save, or is charmed or frightened (you pick) until the end of your next turn.'],
      [6, 'Misty Escape', 'When something hurts you, your reaction makes you invisible and takes you up to 60 ft away, until your next turn.'],
      [10, 'Beguiling Defenses', 'Nothing can charm you.'],
      [14, 'Dark Delirium', 'An action: someone within 60 ft makes a Wisdom save, or is lost in a dream for a minute while you concentrate.']] },
    'Great Old One': { say: 'Something vast and strange whispers to you. You whisper back.', more: { 1: ['Dissonant Whispers', 'Hideous Laughter'], 3: ['Detect Thoughts', 'Phantasmal Force'], 5: ['Clairvoyance', 'Sending'], 7: ['Black Tentacles', 'Dominate Beast'], 9: ['Dominate Person', 'Telekinesis'] }, gets: [
      [1, 'Awakened Mind', 'You can speak into the head of anyone you see within 30 ft.'],
      [6, 'Entropic Ward', 'Your reaction gives an attack on you disadvantage. If it misses, you have advantage against them on your next turn. Once per rest.'],
      [10, 'Thought Shield', 'Nobody reads your mind. Psychic damage is halved, and whoever dealt it takes as much.'],
      [14, 'Create Thrall', 'Touch someone who can\'t fight back, and they\'re charmed by you until a Remove Curse.']] },
    'Hexblade': { say: 'A pact with a cursed blade. Fights with Charisma.', more: { 1: ['Shield', 'Wrathful Smite'], 3: ['Blur', 'Branding Smite'], 5: ['Blink', 'Elemental Weapon'], 7: ['Phantasmal Killer', 'Staggering Smite'], 9: ['Banishing Smite', 'Cone of Cold'] }, gets: [
      [1, 'Hexblade\'s Curse', 'A bonus action: for a minute you do more damage to one creature, by your proficiency, and crit it on a 19. If it dies you get HP back. Once per rest.'],
      [1, 'Hex Warrior', 'Medium armor, shields and every weapon. You swing your weapon with Charisma.'],
      [6, 'Accursed Specter', 'Once a day, raise somebody you killed as a specter that serves you until your next long rest.'],
      [10, 'Armor of Hexes', 'When the one you cursed hits you, your reaction and a d6: on a 4 or more, it misses.'],
      [14, 'Master of Hexes', 'When the one you cursed dies, move the curse to somebody else within 30 ft.']] }
  },
  Wizard: {
    'Evocation': { srd: true, say: 'Fire and lightning, and your friends never get burned.' },
    'Abjuration': { say: 'A shield of magic that takes the hits for you.', gets: [
      [2, 'Abjuration Savant', 'Protective spells cost you half to copy into your book.'],
      [2, 'Arcane Ward', 'Your first protective spell of the day puts a ward around you that takes damage instead of you: twice your level plus your Intelligence. More of them fill it up again.'],
      [6, 'Projected Ward', 'Your reaction lets your ward take the damage for a friend within 30 ft.'],
      [10, 'Improved Abjuration', 'You\'re better at countering and dispelling, by your proficiency.'],
      [14, 'Spell Resistance', 'Advantage on saves against spells, and they do half damage to you.']] },
    'Bladesinging': { say: 'A wizard with a sword, almost impossible to hit.', gets: [
      [2, 'Training in War and Song', 'Light armor, one kind of one-handed weapon, and Performance.'],
      [2, 'Bladesong', 'A bonus action, for a minute: your Intelligence is added to your AC and to concentration, you walk 10 ft further, and have advantage on Acrobatics. Not in heavier armor or with a shield.'],
      [6, 'Extra Attack', 'You attack twice with your action, and one of them can be a cantrip.'],
      [10, 'Song of Defense', 'While you sing, your reaction and a slot take 5 damage off a hit for every level of the slot.'],
      [14, 'Song of Victory', 'While you sing, your melee hits do more damage, by your Intelligence.']] },
    'Conjuration': { say: 'Things out of thin air, and a hop across the room.', gets: [
      [2, 'Conjuration Savant', 'Summoning spells cost you half to copy into your book.'],
      [2, 'Minor Conjuration', 'Make any small thing you\'ve seen, for an hour. It glows a little, and breaks when it\'s used to hurt.'],
      [6, 'Benign Transposition', 'An action: teleport 30 ft, or swap places with a friend. It comes back with a long rest, or when you cast a summoning spell.'],
      [10, 'Focused Conjuration', 'Damage can\'t break your concentration on a summoning spell.'],
      [14, 'Durable Summons', 'What you summon has 30 temporary HP.']] },
    'Divination': { say: 'You\'ve seen this roll before. Changes fate with dice from this morning.', gets: [
      [2, 'Divination Savant', 'Seeing spells cost you half to copy into your book.'],
      [2, 'Portent', 'After a long rest, roll two d20s and write them down. Each can replace one roll that day, by anyone you see, before it\'s rolled.'],
      [6, 'Expert Divination', 'When you cast a seeing spell with a slot, a smaller slot comes back.'],
      [10, 'The Third Eye', 'An action: see in the dark, see what\'s invisible, or read anything, until you rest.'],
      [14, 'Greater Portent', 'Three dice instead of two.']] },
    'Enchantment': { say: 'Gets into people\'s heads. Nobody wants to hit you.', gets: [
      [2, 'Enchantment Savant', 'Charm spells cost you half to copy into your book.'],
      [2, 'Hypnotic Gaze', 'An action: someone next to you makes a Wisdom save, or stands there dazed for as long as you keep looking.'],
      [6, 'Instinctive Charm', 'When someone within 30 ft attacks you, your reaction and a Wisdom save make them hit whoever else is closest.'],
      [10, 'Split Enchantment', 'Your charm spells for one creature can catch a second.'],
      [14, 'Alter Memories', 'The one you charmed doesn\'t know it, and forgets a few hours.']] },
    'Illusion': { say: 'Nothing is what it looks like, and some of it turns real.', cantrips: ['Minor Illusion'], gets: [
      [2, 'Illusion Savant', 'Illusion spells cost you half to copy into your book.'],
      [2, 'Improved Minor Illusion', 'You know Minor Illusion, and it can be seen and heard at once.'],
      [6, 'Malleable Illusions', 'An action changes an illusion you\'ve made.'],
      [10, 'Illusory Self', 'Your reaction puts a double in the way, and an attack on you misses. Once per rest.'],
      [14, 'Illusory Reality', 'A bonus action makes one thing in your illusion real for a minute: a bridge, a door, a wall.']] },
    'Necromancy': { say: 'Life from death. Your undead are better than most.', gets: [
      [2, 'Necromancy Savant', 'Death spells cost you half to copy into your book.'],
      [2, 'Grim Harvest', 'Kill with a spell and heal twice its level, or three times for a death spell. Once a turn, not from undead or constructs.'],
      [6, 'Undead Thralls', 'You know Animate Dead and raise one more with it. Yours are tougher, by your level, and hit harder, by your proficiency.'],
      [10, 'Inured to Undeath', 'Necrotic damage is halved, and nothing lowers your maximum HP.'],
      [14, 'Command Undead', 'An action: an undead within 60 ft makes a Charisma save, or it\'s yours.']] },
    'Transmutation': { say: 'Turns one thing into another, and carries a stone that helps.', gets: [
      [2, 'Transmutation Savant', 'Changing spells cost you half to copy into your book.'],
      [2, 'Minor Alchemy', 'Turn wood, stone, iron, copper or silver into one another for an hour.'],
      [6, 'Transmuter\'s Stone', 'A stone for you or a friend: darkvision, 10 ft more speed, good Constitution saves, or half damage from one element.'],
      [10, 'Shapechanger', 'Polymorph yourself into a small beast once per rest, no slot.'],
      [14, 'Master Transmuter', 'Use up the stone for something big: heal fully, take back years, or bring back the dead.']] }
  }
};
// The land a druid comes from, and what it teaches
var LANDS = {
  arctic: { name: 'Arctic', spells: { 3: ['Hold Person', 'Spike Growth'], 5: ['Sleet Storm', 'Slow'], 7: ['Freedom of Movement', 'Ice Storm'], 9: ['Commune With Nature', 'Cone of Cold'] } },
  coast: { name: 'Coast', spells: { 3: ['Mirror Image', 'Misty Step'], 5: ['Water Breathing', 'Water Walk'], 7: ['Control Water', 'Freedom of Movement'], 9: ['Conjure Elemental', 'Scrying'] } },
  desert: { name: 'Desert', spells: { 3: ['Blur', 'Silence'], 5: ['Create Food and Water', 'Protection From Energy'], 7: ['Blight', 'Hallucinatory Terrain'], 9: ['Insect Plague', 'Wall of Stone'] } },
  forest: { name: 'Forest', spells: { 3: ['Barkskin', 'Spider Climb'], 5: ['Call Lightning', 'Plant Growth'], 7: ['Divination', 'Freedom of Movement'], 9: ['Commune With Nature', 'Tree Stride'] } },
  grassland: { name: 'Grassland', spells: { 3: ['Invisibility', 'Pass Without Trace'], 5: ['Daylight', 'Haste'], 7: ['Divination', 'Freedom of Movement'], 9: ['Dream', 'Insect Plague'] } },
  mountain: { name: 'Mountain', spells: { 3: ['Spider Climb', 'Spike Growth'], 5: ['Lightning Bolt', 'Meld into Stone'], 7: ['Stone Shape', 'Stoneskin'], 9: ['Passwall', 'Wall of Stone'] } },
  swamp: { name: 'Swamp', spells: { 3: ['Acid Arrow', 'Darkness'], 5: ['Stinking Cloud', 'Water Walk'], 7: ['Freedom of Movement', 'Locate Creature'], 9: ['Insect Plague', 'Scrying'] } },
  underdark: { name: 'Underdark', spells: { 3: ['Spider Climb', 'Web'], 5: ['Gaseous Form', 'Stinking Cloud'], 7: ['Greater Invisibility', 'Stone Shape'], 9: ['Cloudkill', 'Insect Plague'] } }
};

// ── Asking about them. `h` is a hero, half a hero (halves) or the maker's choices: { cls, sub, level }
function pathName(h) { // the name as it stands in PATHS, or ''
  var n = h && h.sub ? subName(h.sub).replace(/^(the )?great old one.*/, 'great old one').replace(/^totem$/, 'totem warrior').replace(/^(wild)$/, 'wild magic').replace(/^bladesing(er|ing)$/, 'bladesinging').replace(/^(the )?four elements?$/, 'four elements').replace(/^draconic( bloodline)?$/, 'draconic') : '';
  return n && Object.keys(PATHS[h.cls] || {}).filter(function(k) { return k.toLowerCase() === n; })[0] || '';
}
function pathOf(h) { var k = pathName(h); return k ? PATHS[h.cls][k] : null; }
function onPath(pc, cls, name) { var h = halfOf(pc, cls); return !!h && pathName(h) === name; }
// Fighters and rogues with a bit of wizard in them
function halfMage(h) { var p = pathOf(h); return !!(p && p.casts); }
function castsWith(h) { return CASTS_WITH[h.cls] || (halfMage(h) ? 'int' : ''); }
function listFor(h) { return halfMage(h) ? 'Wizard' : h.cls; }
function byLevel(o, lv) { return Object.keys(o || {}).reduce(function(out, k) { return +k <= lv ? out.concat(o[k]) : out; }, []); }
// What the path teaches on top of what they picked. Cantrips come along
function pathSpells(pc) {
  return halves(pc).reduce(function(out, h) {
    var p = pathOf(h), lv = hLevel(h), land = h.cls === 'Druid' && pathName(h) === 'Land' && LANDS[pc.land]; if (!p || lv < CLASSES[h.cls].sub[0]) return out;
    return out.concat(byLevel(p.spells, lv), p.cantrips || [], land ? byLevel(land.spells, lv) : []);
  }, []);
}
// What they may pick although it isn't on the class's own list
function moreToLearn(h) { var p = pathOf(h); return p ? byLevel(p.more, hLevel(h)) : []; }
// A third of a wizard: [cantrips, spells, highest level]
function mageLimits(h) {
  var lv = hLevel(h), step = function(l) { return l.reduce(function(n, x) { return lv >= x[0] ? x[1] : n; }, 0); }; if (lv < 3) return [0, 0, 0];
  return [lv >= 10 ? 3 : 2, step([[3, 3], [4, 4], [7, 5], [8, 6], [10, 7], [11, 8], [13, 9], [14, 10], [16, 11], [19, 12], [20, 13]]), Math.floor((lv - 1) / 6) + 1];
}
// The powers of a path, each with its own line as text
function pathText(key) { var m = /^path\/([^/]+)\/([^/]+)\/(.+)$/.exec(key), p = m && (PATHS[m[1]] || {})[m[2]], g = p && (p.gets || []).filter(function(x) { return x[1] === m[3]; })[0]; return g ? g[2] : ''; }
function twiceByPath(pc) { return halves(pc).some(function(h) { var p = pathOf(h); return p && (p.gets || []).some(function(g) { return g[1] === 'Extra Attack' && hLevel(h) >= g[0]; }); }); }
// Choosing one: [{ name, say }]
function pathChoices(cls) { return Object.keys(PATHS[cls] || {}).map(function(k) { return { name: k, say: PATHS[cls][k].say }; }); }
