// ============================================================
// MORE SPELLS: popular ones that aren't in the SRD. Only what they do at the table, in our own words, never the book's.
// One line each, shared with the phones: it fills SPELL_LISTS, SPELL_SAYS, SPELL_AIMS, SPELL_ALSO and (DM side) SPELL_DB.
// What needs more than numbers is in js/more-spells.js.
// name: [level and class letters, the plain line, numbers for SPELL_DB, { aim, also, d: how long, t: more to read }]
// ============================================================
var MORE_SPELLS = {
  // Cantrips
  'Blade Ward': ['0BSLW', 'Weapons do half damage to you until the end of your next turn', { kind: 'buff' }, { d: 'A round' }],
  'Booming Blade': ['0SLW', 'Swing a melee weapon right away. If you hit, they take thunder the moment they walk', { kind: 'buff' }, { d: 'A round', t: 'Cast it, then attack someone within 5 ft with the melee weapon in your hand. On a hit they hum with thunder: 1d8 if they walk anywhere before your next turn. From level 5 the hit itself does 1d8 more and the walking 2d8, and both grow again at levels 11 and 17.' }],
  'Green-Flame Blade': ['0SLW', 'Swing a melee weapon right away. If you hit, fire jumps to someone next to them', { kind: 'buff' }, { d: 'Right away', t: 'Cast it, then attack someone within 5 ft with the melee weapon in your hand. On a hit, fire jumps to a second enemy next to the first for as much as your casting modifier. From level 5 the hit does 1d8 more and so does the jump, and both grow again at levels 11 and 17.' }],
  'Mind Sliver': ['0SLW', '', { kind: 'save', saveAbility: 'int', dice: '1d6', damageType: 'psychic', range: 60, halfOnSave: false }, { also: 'and makes their next save worse' }],
  'Sword Burst': ['0SLW', '', { kind: 'save', saveAbility: 'dex', dice: '1d6', damageType: 'force', range: 0, aoeFt: 5, halfOnSave: false }, {}],
  'Thunderclap': ['0BDSLW', '', { kind: 'save', saveAbility: 'con', dice: '1d6', damageType: 'thunder', range: 0, aoeFt: 5, halfOnSave: false }, {}],
  'Lightning Lure': ['0SLW', '', { kind: 'save', saveAbility: 'str', dice: '1d8', damageType: 'lightning', range: 15, halfOnSave: false }, { also: 'and pulls them 10 ft closer' }],
  'Create Bonfire': ['0DSLW', '', { kind: 'save', saveAbility: 'dex', dice: '1d8', damageType: 'fire', range: 60, aoeFt: 5, aoeShape: 'sphere', concentration: true, halfOnSave: false }, { also: 'and it keeps burning there', d: 'Up to a minute' }],
  'Frostbite': ['0DSLW', '', { kind: 'save', saveAbility: 'con', dice: '1d6', damageType: 'cold', range: 60, halfOnSave: false }, { also: 'and disadvantage on their next attack' }],
  'Infestation': ['0DSLW', '', { kind: 'save', saveAbility: 'con', dice: '1d6', damageType: 'poison', range: 30, halfOnSave: false }, { also: 'and they stumble 5 ft some way or other' }],
  'Primal Savagery': ['0D', '', { kind: 'attack', dice: '1d10', damageType: 'acid', range: 5 }, {}],
  'Mold Earth': ['0DSW', 'Move, shape or color 5 ft of loose earth', { kind: 'buff' }, { d: 'Up to an hour' }],
  'Shape Water': ['0DSW', 'Move, shape, color or freeze 5 ft of water', { kind: 'buff' }, { d: 'Up to an hour' }],
  'Control Flames': ['0DSW', 'Grow, put out, color or shape a small fire', { kind: 'buff' }, { d: 'Up to an hour' }],
  'Gust': ['0DSW', 'A puff of wind: moves a small thing, or nudges someone 5 ft', { kind: 'buff' }, {}],
  // Level 1
  'Absorb Elements': ['1DRW', 'When acid, cold, fire, lightning or thunder hits you: half of it, and your next melee hit does 1d6 more', { kind: 'buff', upcastDice: '1d6' }, { d: 'A round', t: 'Your phone asks by itself when something like that hurts you. You take half of it, you keep taking half from that kind until your next turn, and your next melee hit carries 1d6 of it. One more d6 for every bigger slot.' }],
  'Armor of Agathys': ['1L', '5 temporary HP. While they last, whoever hits you up close takes 5 cold', { kind: 'buff', upcastDice: '' }, { d: 'An hour', t: 'Both numbers go up by 5 for every bigger slot.' }],
  'Arms of Hadar': ['1L', '', { kind: 'save', saveAbility: 'str', dice: '2d6', damageType: 'necrotic', range: 0, aoeFt: 10, halfOnSave: true, upcastDice: '1d6' }, { also: 'and no reactions until their turn' }],
  'Catapult': ['1SW', '', { kind: 'save', saveAbility: 'dex', dice: '3d8', damageType: 'bludgeoning', range: 90, halfOnSave: false, upcastDice: '1d8' }, { t: 'Something of 1 to 5 pounds flies off at them.' }],
  'Ceremony': ['1CP', 'A blessing for a wedding, a funeral, a coming of age or holy water', { kind: 'buff' }, {}],
  'Chaos Bolt': ['1S', '', { kind: 'attack', dice: '2d8', damageType: 'force', range: 120, upcastDice: '1d6' }, { also: 'and 1d6 more. One of your d8s picks the kind', t: 'Roll 2d8 and 1d6 and add them up. One of the two d8s, your pick, says what kind of damage it is: 1 acid, 2 cold, 3 fire, 4 force, 5 lightning, 6 poison, 7 psychic, 8 thunder. If both d8s are the same it jumps to somebody else within 30 ft: tell your DM.' }],
  'Compelled Duel': ['1P', 'Wisdom save, or they have disadvantage against anyone but you', { kind: 'save', saveAbility: 'wis', range: 30, concentration: true }, { aim: 2, d: 'Up to a minute' }],
  'Dissonant Whispers': ['1B', '', { kind: 'save', saveAbility: 'wis', dice: '3d6', damageType: 'psychic', range: 60, halfOnSave: true, upcastDice: '1d6' }, { also: 'and they run from you right away' }],
  'Earth Tremor': ['1BDSW', '', { kind: 'save', saveAbility: 'dex', dice: '1d6', damageType: 'bludgeoning', range: 0, aoeFt: 10, halfOnSave: false, upcastDice: '1d6', applyCondition: 'Prone' }, {}],
  'Ensnaring Strike': ['1R', 'Your next weapon hit grows vines: Strength save, or held fast and 1d6 piercing every turn', { kind: 'buff', concentration: true, upcastDice: '1d6' }, { d: 'Up to a minute' }],
  'Hail of Thorns': ['1R', 'Your next hit with a bow bursts: 1d10 piercing to them and everyone next to them, Dexterity save for half', { kind: 'buff', concentration: true, upcastDice: '1d10' }, { d: 'Up to a minute' }],
  'Ray of Sickness': ['1SW', '', { kind: 'attack', dice: '2d8', damageType: 'poison', range: 60, upcastDice: '1d8' }, { also: 'and a Constitution save, or poisoned for a turn' }],
  'Searing Smite': ['1P', 'Your next melee hit does 1d6 more fire and sets them burning', { kind: 'buff', concentration: true, upcastDice: '1d6' }, { d: 'Up to a minute', t: 'At the start of each of their turns they make a Constitution save. A bad one is 1d6 more fire, a good one puts it out.' }],
  'Silvery Barbs': ['1BSW', 'When an enemy hits: they roll again and take the lower one, and a friend gets advantage once', { kind: 'buff' }, { t: 'Your phone asks by itself when it can help: when you or a friend within 60 ft is hit.' }],
  'Thunderous Smite': ['1P', 'Your next melee hit does 2d6 more thunder. Strength save, or thrown back 10 ft and off their feet', { kind: 'buff', concentration: true }, { d: 'Up to a minute' }],
  'Wrathful Smite': ['1P', 'Your next melee hit does 1d6 more psychic. Wisdom save, or frightened of you', { kind: 'buff', concentration: true }, { d: 'Up to a minute' }],
  'Zephyr Strike': ['1R', 'Nobody gets a swing at you as you go. One attack with advantage and 1d8 more force', { kind: 'buff', concentration: true }, { d: 'Up to a minute' }],
  // Level 2
  'Beast Sense': ['2DR', 'See and hear through a friendly animal', { kind: 'buff', concentration: true }, { d: 'Up to an hour' }],
  'Cordon of Arrows': ['2R', 'Four arrows guard a spot: 1d6 piercing to whoever comes within 30 ft', { kind: 'buff' }, { d: 'Eight hours' }],
  'Crown of Madness': ['2BSLW', 'Wisdom save, or charmed: they attack whoever you point at', { kind: 'save', saveAbility: 'wis', range: 120, concentration: true, applyCondition: 'Charmed' }, { aim: 2, d: 'Up to a minute', t: 'They have to spend their action hitting somebody you choose before they walk. Your own action every turn keeps it going.' }],
  'Dragon\'s Breath': ['2SW', 'Give a friend a dragon\'s breath: an action for 3d6 in a 15 ft cone, every turn', { kind: 'buff', range: 5, concentration: true, upcastDice: '1d6' }, { aim: 1, d: 'Up to a minute' }],
  'Healing Spirit': ['2DR', '', { kind: 'heal', dice: '1d6', range: 60, concentration: true, upcastDice: '1d6' }, { d: 'Up to a minute', t: 'A spirit that heals whoever passes through it. Once a turn for free, as often as 1 plus your casting modifier, twice at least.' }],
  'Mind Spike': ['2SLW', '', { kind: 'save', saveAbility: 'wis', dice: '3d8', damageType: 'psychic', range: 60, halfOnSave: true, concentration: true, upcastDice: '1d8' }, { also: 'and you know where they are', d: 'Up to an hour' }],
  'Mind Whip': ['2SW', '', { kind: 'save', saveAbility: 'int', dice: '3d6', damageType: 'psychic', range: 90, halfOnSave: true }, { also: 'and they only move or act on their turn, not both' }],
  'Phantasmal Force': ['2BSW', 'Intelligence save, or something that isn\'t there hurts them: 1d6 psychic every turn', { kind: 'save', saveAbility: 'int', range: 60, concentration: true }, { aim: 2, d: 'Up to a minute', t: 'They believe in it completely. Looking into it is an action and an Investigation check against your spell DC.' }],
  'Shadow Blade': ['2SLW', 'A blade of shadow in your hand, 2d8 psychic', { kind: 'buff', concentration: true, upcastDice: '' }, { d: 'Up to a minute', t: 'It works like a sword you know how to use, with Strength or Dexterity, and can be thrown 20 ft. In dim light or darkness you have advantage with it. 3d8 from a level 3 slot, 4d8 from level 5, 5d8 from level 7.' }],
  'Skywrite': ['2BDW', 'Up to ten words in clouds', { kind: 'buff', concentration: true }, { d: 'Up to an hour' }],
  'Summon Beast': ['2DR', 'A spirit beast of land, sea or air fights beside you', { kind: 'buff', concentration: true, upcastDice: '' }, { d: 'Up to an hour' }],
  'Warding Wind': ['2BDSW', 'Wind around you: arrows have disadvantage and the ground is slow for enemies', { kind: 'buff', concentration: true }, { d: 'Up to ten minutes' }],
  // Level 3
  'Aura of Vitality': ['3CDP', '', { kind: 'heal', dice: '2d6', range: 30, concentration: true }, { d: 'Up to a minute', t: 'Casting it takes your action and your bonus action heals somebody. After that it\'s 2d6 with a bonus action, every turn.' }],
  'Catnap': ['3BSW', 'Three friends sleep ten minutes and wake as if they had a short rest', { kind: 'buff' }, { d: 'Ten minutes' }],
  'Conjure Barrage': ['3R', '', { kind: 'save', saveAbility: 'dex', dice: '3d8', damageType: 'piercing', range: 0, aoeFt: 60, aoeShape: 'cone', halfOnSave: true }, {}],
  'Crusader\'s Mantle': ['3P', 'Weapon hits by friends within 30 ft do 1d4 more radiant', { kind: 'buff', concentration: true }, { d: 'Up to a minute' }],
  'Elemental Weapon': ['3DPR', 'A weapon gets +1 to hit and 1d4 more of an element', { kind: 'buff', range: 5, concentration: true, upcastDice: '' }, { aim: 1, d: 'Up to an hour', t: '+2 and 2d4 with a level 5 slot, +3 and 3d4 from level 7.' }],
  'Enemies Abound': ['3BSLW', 'Intelligence save, or they can\'t tell friend from enemy', { kind: 'save', saveAbility: 'int', range: 120, concentration: true }, { aim: 2, d: 'Up to a minute', t: 'When they attack, chance decides at whom, out of everyone they can see. Being hurt gives them a new save.' }],
  'Feign Death': ['3BCDW', 'A willing friend looks dead to everyone', { kind: 'buff' }, { d: 'An hour' }],
  'Hunger of Hadar': ['3L', 'A cold black hole. 2d6 cold at the start of a turn in it, 2d6 acid at the end, and nobody sees inside', { kind: 'save', saveAbility: 'dex', dice: '2d6', damageType: 'cold', range: 150, aoeFt: 20, concentration: true }, { d: 'Up to a minute' }],
  'Life Transference': ['3CW', 'You take 4d8 and a friend heals twice that', { kind: 'heal', dice: '4d8', range: 30, upcastDice: '1d8' }, { aim: 1 }],
  'Meld into Stone': ['3C', 'Step into a stone wall and stay there', { kind: 'buff' }, { d: 'Eight hours' }],
  'Spirit Shroud': ['3CPLW', 'Your hits on anyone within 10 ft do 1d8 more, and they can\'t heal', { kind: 'buff', concentration: true, upcastDice: '' }, { d: 'Up to a minute', t: '2d8 with a level 5 slot, 3d8 with level 7, 4d8 with level 9.' }],
  'Summon Fey': ['3DRLW', 'A fey spirit fights beside you', { kind: 'buff', concentration: true, upcastDice: '' }, { d: 'Up to an hour' }],
  'Summon Undead': ['3LW', 'A dead spirit fights beside you', { kind: 'buff', concentration: true, upcastDice: '' }, { d: 'Up to an hour' }],
  'Thunder Step': ['3SLW', 'Be up to 90 ft away. Everyone within 10 ft of where you stood takes 3d10 thunder, Constitution save for half', { kind: 'buff', upcastDice: '1d10' }, {}],
  'Tidal Wave': ['3DSW', '', { kind: 'save', saveAbility: 'dex', dice: '4d8', damageType: 'bludgeoning', range: 120, aoeFt: 15, halfOnSave: true, applyCondition: 'Prone' }, {}],
  'Tiny Servant': ['3W', 'A small thing grows arms and legs and does as you say', { kind: 'buff', upcastDice: '' }, { d: 'Eight hours' }],
  // Level 4
  'Aura of Life': ['4P', 'Friends within 30 ft take half from necrotic', { kind: 'buff', concentration: true }, { d: 'Up to ten minutes', t: 'A friend at 0 HP who starts a turn near you gets 1 HP back.' }],
  'Aura of Purity': ['4P', 'Friends within 30 ft take half from poison and shrug off bad effects', { kind: 'buff', concentration: true }, { d: 'Up to ten minutes', t: 'Advantage on saves against being blinded, charmed, deafened, frightened, paralyzed, poisoned or stunned: remind your DM.' }],
  'Grasping Vine': ['4DR', 'Dexterity save, or a vine pulls them 20 ft. Again every turn with a bonus action', { kind: 'save', saveAbility: 'dex', range: 30, concentration: true }, { aim: 2, d: 'Up to a minute' }],
  'Shadow of Moil': ['4L', 'Shadows hide you, radiant does half, and whoever hits you up close takes 2d8 necrotic', { kind: 'buff', concentration: true }, { d: 'Up to a minute' }],
  'Sickening Radiance': ['4SLW', '', { kind: 'save', saveAbility: 'con', dice: '4d10', damageType: 'radiant', range: 120, aoeFt: 30, concentration: true, halfOnSave: false }, { also: 'and a level of exhaustion', d: 'Up to ten minutes' }],
  'Staggering Smite': ['4P', 'Your next melee hit does 4d6 more psychic. Wisdom save, or a turn of fighting badly without reactions', { kind: 'buff', concentration: true }, { d: 'Up to a minute' }],
  'Vitriolic Sphere': ['4SW', '', { kind: 'save', saveAbility: 'dex', dice: '10d4', damageType: 'acid', range: 150, aoeFt: 20, halfOnSave: true, upcastDice: '2d4' }, { also: 'and 5d4 more at the end of their next turn' }],
  // Level 3 and 5 smites, and up
  'Blinding Smite': ['3P', 'Your next melee hit does 3d8 more radiant. Constitution save, or blinded', { kind: 'buff', concentration: true }, { d: 'Up to a minute' }],
  'Banishing Smite': ['5P', 'Your next weapon hit does 5d10 more force. At 50 HP or less they\'re gone', { kind: 'buff', concentration: true }, { d: 'Up to a minute' }],
  'Circle of Power': ['5P', 'Friends within 30 ft have advantage on saves against magic', { kind: 'buff', concentration: true }, { d: 'Up to ten minutes' }],
  'Conjure Volley': ['5R', '', { kind: 'save', saveAbility: 'dex', dice: '8d8', damageType: 'piercing', range: 150, aoeFt: 40, halfOnSave: true }, {}],
  'Far Step': ['5SLW', 'Be up to 60 ft away, and again every turn with a bonus action', { kind: 'buff', concentration: true }, { d: 'Up to a minute' }],
  'Holy Weapon': ['5CP', 'A weapon does 2d8 more radiant with every hit', { kind: 'buff', range: 5, concentration: true }, { aim: 1, d: 'Up to an hour' }],
  'Skill Empowerment': ['5BSW', 'A friend gets twice as good at one skill they know', { kind: 'buff', range: 5, concentration: true }, { aim: 1, d: 'Up to an hour' }],
  'Steel Wind Strike': ['5RW', '', { kind: 'attack', dice: '6d10', damageType: 'force', range: 30 }, { also: 'five times, each on somebody else' }],
  'Arcane Gate': ['6SLW', 'Two doors up to 500 ft apart. Walk in one, out the other', { kind: 'buff', concentration: true }, { d: 'Up to ten minutes' }],
  'Crown of Stars': ['7SLW', '', { kind: 'attack', dice: '4d12', damageType: 'radiant', range: 120 }, { also: 'for each of seven stars, one a turn with a bonus action', d: 'An hour' }],
  'Telepathy': ['8W', 'Talk mind to mind with a friend, however far away', { kind: 'buff' }, { d: 'A day' }],
  'Power Word Heal': ['9BC', 'Someone you touch is whole again: all their HP, and back on their feet', { kind: 'buff', range: 5 }, { aim: 1 }]
};
Object.keys(MORE_SPELLS).forEach(function(n) {
  var m = MORE_SPELLS[n], s = m[2], o = m[3]; if (SPELL_LISTS[n]) return;
  SPELL_LISTS[n] = m[0]; if (o.aim) SPELL_AIMS[n] = o.aim; if (o.also) SPELL_ALSO[n.toLowerCase()] = o.also; if (m[1]) SPELL_SAYS[n] = m[1];
  if (typeof SPELL_DB !== 'undefined') SPELL_DB.push(Object.assign({ name: n, level: +m[0][0] }, s));
});
// What there is to read about one of these (js/spell-text.js)
function moreSpellText(name) {
  var n = Object.keys(MORE_SPELLS).find(function(x) { return x.toLowerCase() === String(name || '').toLowerCase().trim(); }), m = MORE_SPELLS[n]; if (!m) return null;
  var s = m[2], o = m[3], ab = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' }[s.saveAbility], up = s.upcastDice;
  var line = m[1] || (s.kind === 'heal' ? 'Heals ' + s.dice : (s.kind === 'save' ? ab + ' save, ' : 'Attack, ') + s.dice + ' ' + s.damageType + (s.halfOnSave ? ', half if they make it' : '') + (o.also ? ' ' + o.also : ''));
  return { t: line + '.' + (s.applyCondition && !m[1] ? '\nOn a bad save they are ' + s.applyCondition.toLowerCase() + ' too.' : '') + (o.t ? '\n' + o.t : ''), r: s.aoeFt && !s.range ? s.aoeFt + ' ft around you' : s.range ? s.range === 5 ? 'Touch' : s.range + ' ft' + (s.aoeFt ? ', and ' + s.aoeFt + ' ft around that spot' : '') : 'You', d: (o.d || 'Right away') + (s.concentration ? ', as long as you concentrate' : ''), h: up ? up + ' more for every level above ' + m[0][0] + '.' : '' };
}
