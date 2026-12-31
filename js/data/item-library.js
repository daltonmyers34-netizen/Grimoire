// ── Magic Item Library ───────────────────────────────────────────────────────
// A big set of iconic SRD 5.1 (CC-BY) items, each fully specified so it drops into
// a character and automates into their stats and combat. Pick one in the effects
// editor ("Load from library") to stamp its properties onto an item, then tweak.
//
// See docs/ITEMS.md for the complete field reference. Quick map:
//   WEAPON:  dice, damageType, magicBonus(+X hit&dmg), toHitBonus, damageBonus,
//            critRange(19=crit on 19-20), riderDamage[{dice,type,onCrit}],
//            vsType{undead:'2d6'} (needs monster.creatureType), onHitSave{ability,dc,condition,duration}
//   PASSIVE: acBonus, speedBonus, statBonuses{str:2} (adds), statSet{str:19} (sets, higher wins),
//            saveBonus, allAttackBonus, allDamageBonus, grantsExtraAttack, skillBonus{stealth:2},
//            lightFt
//   DEFENSE: grantResist[], grantImmune[], grantVuln[], conditionImmune[]
//   GRANTED: grantAction{name,dice,range,bonus,damageType}, grantSpell{name,dice,range,damageType,saveAbility,saveDC,condition,duration},
//            charges{max,per:'short'|'long'|'dawn'}
var ITEM_LIBRARY = [
  // ─────────── WEAPONS: generic plusses ───────────
  { name: '+1 Longsword', slot: 'weapon', dice: '1d8', damageType: 'slashing', magicBonus: 1, desc: '+1 to hit and damage.' },
  { name: '+2 Longsword', slot: 'weapon', dice: '1d8', damageType: 'slashing', magicBonus: 2, desc: '+2 to hit and damage.' },
  { name: '+3 Longsword', slot: 'weapon', dice: '1d8', damageType: 'slashing', magicBonus: 3, desc: '+3 to hit and damage.' },
  { name: '+1 Greatsword', slot: 'weapon', dice: '2d6', damageType: 'slashing', magicBonus: 1, desc: '+1 to hit and damage.' },
  { name: '+1 Dagger', slot: 'weapon', dice: '1d4', damageType: 'piercing', magicBonus: 1, range: 20, desc: '+1 to hit and damage.' },
  { name: '+1 Longbow', slot: 'weapon', dice: '1d8', damageType: 'piercing', magicBonus: 1, range: 150, desc: '+1 to hit and damage.' },
  { name: '+2 Shortbow', slot: 'weapon', dice: '1d6', damageType: 'piercing', magicBonus: 2, range: 80, desc: '+2 to hit and damage.' },
  { name: '+1 Ammunition (20)', slot: 'ammo', magicBonus: 1, desc: '+1 to hit and damage. Each one is gone once it hits.' },
  { name: '+2 Ammunition (20)', slot: 'ammo', magicBonus: 2, desc: '+2 to hit and damage. Each one is gone once it hits.' },
  { name: '+3 Ammunition (20)', slot: 'ammo', magicBonus: 3, desc: '+3 to hit and damage. Each one is gone once it hits.' },

  // ─────────── WEAPONS: elemental / rider ───────────
  { name: 'Flame Tongue Longsword', slot: 'weapon', dice: '1d8', damageType: 'slashing',
    riderDamage: [{ dice: '2d6', type: 'fire' }], lightFt: 40, desc: 'Say the word and the blade burns: 2d6 fire on every hit, and light to see by.' },
  { name: 'Frost Brand Sword', slot: 'weapon', dice: '1d8', damageType: 'slashing',
    riderDamage: [{ dice: '1d6', type: 'cold' }], grantResist: ['fire'], desc: '1d6 cold on every hit. Fire hurts you half as much.' },
  { name: 'Flame Tongue Scimitar', slot: 'weapon', dice: '1d6', damageType: 'slashing',
    riderDamage: [{ dice: '2d6', type: 'fire' }], lightFt: 40, desc: 'Say the word and the blade burns: 2d6 fire on every hit, and light to see by.' },
  { name: 'Sun Blade', slot: 'weapon', dice: '1d8', damageType: 'radiant', magicBonus: 2, range: 5,
    vsType: { undead: '1d8' }, lightFt: 30, desc: 'A hilt with a blade of sunlight. +2, and 1d8 more against undead.' },
  { name: 'Mace of Smiting', slot: 'weapon', dice: '1d6', damageType: 'bludgeoning', magicBonus: 1,
    vsType: { construct: '2d6' }, desc: '+1, and 2d6 more against constructs.' },
  { name: 'Mace of Disruption', slot: 'weapon', dice: '1d6', damageType: 'bludgeoning', magicBonus: 1, vsType: { undead: '2d6', fiend: '2d6' }, lightFt: 20, desc: 'Glows softly. 2d6 more against undead and fiends.' },
  { name: 'Mace of Terror', slot: 'weapon', dice: '1d6', damageType: 'bludgeoning', charges: { max: 3, per: 'dawn' }, grantSpell: { name: 'Fear', saveDC: 15 }, desc: 'Raise it and those in front of you may run in fear.' },
  { name: 'Warhammer of Thunderbolts', slot: 'weapon', dice: '1d8', damageType: 'bludgeoning', magicBonus: 1,
    riderDamage: [{ dice: '2d6', type: 'thunder' }], onHitSave: { ability: 'con', dc: 15, condition: 'Stunned', duration: 1 },
    statSet: { str: 20 }, desc: '+1 and 2d6 thunder on every hit, which can stun. Your Strength becomes 20 while you hold it.' },
  { name: 'Sword of Wounding', slot: 'weapon', dice: '1d8', damageType: 'slashing', magicBonus: 1,
    riderDamage: [{ dice: '1d4', type: 'necrotic' }], onHitSave: { ability: 'con', dc: 15, condition: 'Poisoned', duration: 2 }, desc: '+1. The wounds keep bleeding for 1d4 and can leave someone sick with pain.' },
  { name: 'Sword of Life Stealing', slot: 'weapon', dice: '1d8', damageType: 'slashing', magicBonus: 1,
    riderDamage: [{ dice: '3d6', type: 'necrotic', onCrit: true }], desc: '+1. A critical hit does 3d6 more, taken from their life.' },
  { name: 'Javelin of Lightning', slot: 'weapon', dice: '1d6', damageType: 'piercing', range: 30, charges: { max: 1, per: 'dawn' }, grantSpell: { name: 'Lightning Bolt', dice: '4d6', saveDC: 13 }, desc: 'Once a day it turns into a bolt of lightning as you throw it.' },
  { name: 'Trident of Fish Command', slot: 'weapon', dice: '1d6', damageType: 'piercing', magicBonus: 1, range: 20, desc: '+1. Beasts that swim may do what you ask.' },

  // ─────────── WEAPONS: slayers & special ───────────
  { name: 'Dragon Slayer Sword', slot: 'weapon', dice: '1d8', damageType: 'slashing', magicBonus: 1,
    vsType: { dragon: '3d6' }, desc: '+1, and 3d6 more against dragons.' },
  { name: 'Giant Slayer Greataxe', slot: 'weapon', dice: '1d12', damageType: 'slashing', magicBonus: 1,
    vsType: { giant: '2d6' }, onHitSave: { ability: 'str', dc: 15, condition: 'Prone', duration: 0 }, desc: '+1, and 2d6 more against giants. A hit can knock someone down.' },
  { name: 'Dwarven Thrower', slot: 'weapon', dice: '1d8', damageType: 'bludgeoning', magicBonus: 3, range: 20,
    vsType: { giant: '2d8' }, desc: '+3. Throw it and it flies back to your hand. 2d8 more against giants.' },
  { name: 'Vorpal Sword', slot: 'weapon', dice: '1d8', damageType: 'slashing', magicBonus: 3, riderDamage: [{ dice: '6d8', type: 'slashing', onCrit: true }], desc: '+3. A critical hit does 6d8 more, and takes the head off anything the DM says it can.' },
  { name: 'Sword of Sharpness', slot: 'weapon', dice: '1d8', damageType: 'slashing', magicBonus: 1,
    riderDamage: [{ dice: '4d6', type: 'slashing', onCrit: true }], desc: '+1. A critical hit does 4d6 more.' },
  { name: 'Nine Lives Stealer', slot: 'weapon', dice: '1d8', damageType: 'slashing', magicBonus: 2, desc: '+2. On a critical hit your DM may ask for a Constitution save, DC 15, or the soul is gone.' },
  { name: 'Berserker Axe', slot: 'weapon', dice: '1d12', damageType: 'slashing', magicBonus: 1, damageBonus: 2, desc: '+1, and 2 more damage. Cursed: once you start swinging it is hard to stop.' },
  { name: 'Oozy Poison Hatchet of Death', slot: 'weapon', dice: '1d6', damageType: 'slashing', magicBonus: 1, range: 20,
    riderDamage: [{ dice: '2d10', type: 'poison' }], onHitSave: { ability: 'con', dc: 13, condition: 'Poisoned', duration: 2 }, desc: 'Drips with something green. 2d10 poison on every hit, and it can leave them poisoned.' },
  { name: 'Dagger of Venom', slot: 'weapon', dice: '1d4', damageType: 'piercing', magicBonus: 1, range: 20, onHitSave: { ability: 'con', dc: 15, condition: 'Poisoned', duration: 2 }, desc: '+1. The blade sweats poison, and whoever it cuts may be poisoned.' },
  { name: 'Scimitar of Speed', slot: 'weapon', dice: '1d6', damageType: 'slashing', magicBonus: 2,
    grantsExtraAttack: true, desc: '+2, and one more attack each turn.' },
  { name: 'Luck Blade', slot: 'weapon', dice: '1d8', damageType: 'slashing', magicBonus: 1, saveBonus: 1, desc: '+1, and +1 to all your saves.' },

  // ─────────── ARMOR & SHIELDS ───────────
  { name: '+1 Leather Armor', slot: 'armor', acBonus: 2, desc: 'Leather, one better.' },
  { name: '+1 Studded Leather', slot: 'armor', acBonus: 3, desc: 'Studded leather, one better.' },
  { name: '+1 Chain Mail', slot: 'armor', acBonus: 7, desc: 'Chain mail, one better.' },
  { name: '+1 Half Plate', slot: 'armor', acBonus: 6, desc: 'Half plate, one better.' },
  { name: '+1 Plate Armor', slot: 'armor', acBonus: 9, desc: 'Plate, one better.' },
  { name: '+2 Plate Armor', slot: 'armor', acBonus: 10, desc: 'Plate, two better.' },
  { name: '+3 Plate Armor', slot: 'armor', acBonus: 11, desc: 'Plate, three better.' },
  { name: '+1 Shield', slot: 'shield', acBonus: 3, desc: 'A shield, one better.' },
  { name: '+2 Shield', slot: 'shield', acBonus: 4, desc: 'A shield, two better.' },
  { name: 'Armor of Fire Resistance (Plate)', slot: 'armor', acBonus: 8, grantResist: ['fire'], desc: 'Plate. Fire hurts you half as much.' },
  { name: 'Armor of Cold Resistance (Half Plate)', slot: 'armor', acBonus: 5, grantResist: ['cold'], desc: 'Half plate. Cold hurts you half as much.' },
  { name: 'Dragon Scale Mail (Red)', slot: 'armor', grantResist: ['fire'], saveBonus: 1, acBonus: 5, desc: 'Made of what a red dragon left behind. Fire hurts you half as much.' },
  { name: 'Dragon Scale Mail (White)', slot: 'armor', grantResist: ['cold'], saveBonus: 1, acBonus: 5, desc: 'Made of what a white dragon left behind. Cold hurts you half as much.' },
  { name: 'Dragon Scale Mail (Black)', slot: 'armor', grantResist: ['acid'], saveBonus: 1, acBonus: 5, desc: 'Made of what a black dragon left behind. Acid hurts you half as much.' },
  { name: 'Dwarven Plate', slot: 'armor', acBonus: 10, desc: 'Plate, two better, and very hard to push around in.' },
  { name: 'Elven Chain', slot: 'armor', acBonus: 4, desc: 'A shirt of rings so fine that anyone can wear it.' },
  { name: 'Glamoured Studded Leather', slot: 'armor', acBonus: 3, desc: 'Studded leather, one better. It can look like any clothes you want.' },
  { name: 'Spellguard Shield', slot: 'shield', acBonus: 2, edge: 'magic', desc: 'You have advantage on saves against magic.' },
  { name: 'Mariner’s Armor (Scale)', slot: 'armor', acBonus: 4, desc: 'Scale mail you can swim in. It keeps you afloat.' },
  { name: 'Adamantine Plate', slot: 'armor', acBonus: 8, critImmune: true, desc: 'Plate. Critical hits on you are only hits.' },
  { name: 'Adamantine Half Plate', slot: 'armor', acBonus: 5, critImmune: true, desc: 'Half plate. Critical hits on you are only hits.' },
  { name: 'Armor of Invulnerability', slot: 'armor', acBonus: 8, critImmune: true, grantResist: ['slashing', 'piercing', 'bludgeoning'], desc: 'Plate. Weapons hurt you half as much, and critical hits are only hits.' },
  { name: 'Demon Armor', slot: 'armor', acBonus: 9, desc: 'Plate, one better, with clawed gauntlets. Cursed: it does not want to come off.' },

  // ─────────── RINGS ───────────
  { name: 'Ring of Protection', slot: 'wearable', acBonus: 1, saveBonus: 1, desc: '+1 AC and +1 to all your saves.' },
  { name: 'Ring of Fire Resistance', slot: 'wearable', grantResist: ['fire'], desc: 'Fire hurts you half as much.' },
  { name: 'Ring of Cold Resistance', slot: 'wearable', grantResist: ['cold'], desc: 'Cold hurts you half as much.' },
  { name: 'Ring of Lightning Resistance', slot: 'wearable', grantResist: ['lightning'], desc: 'Lightning hurts you half as much.' },
  { name: 'Ring of Poison Resistance', slot: 'wearable', grantResist: ['poison'], desc: 'Poison hurts you half as much.' },
  { name: 'Ring of Free Action', slot: 'wearable', sure: true, conditionImmune: ['Grappled', 'Restrained', 'Paralyzed'], desc: 'Nothing can grab, hold or paralyze you, and slow ground doesn\'t slow you.' },
  { name: 'Ring of the Ram', slot: 'wearable', grantAction: { name: 'Ram (ring)', kind: 'attack', dice: '2d10', range: 60, damageType: 'force', bonus: 7 }, charges: { max: 3, per: 'dawn' }, desc: "A ghostly ram's head charges someone within 60 ft, three times a day." },
  { name: 'Ring of Feather Falling', slot: 'wearable', desc: 'You float down. Falling never hurts you.' },
  { name: 'Ring of Jumping', slot: 'wearable', grantSpell: { name: 'Jump' }, desc: 'You can cast Jump as often as you like.' },
  { name: 'Ring of Swimming', slot: 'wearable', swim: true, desc: 'You swim 40 ft a turn.' },
  { name: 'Ring of Warmth', slot: 'wearable', grantResist: ['cold'], desc: 'Cold hurts you half as much, and no weather bothers you.' },
  { name: 'Ring of Regeneration', slot: 'wearable', desc: 'You get 1d6 HP back every ten minutes while you are up. Lost fingers grow again.' },

  // ─────────── CLOAKS & CAPES (back slot) ───────────
  { name: 'Cloak of Protection', slot: 'wearable', acBonus: 1, saveBonus: 1, desc: '+1 AC and +1 to all your saves.' },
  { name: 'Cloak of Displacement', slot: 'wearable', acBonus: 2, desc: 'You are never quite where they think you are. +2 AC.' },
  { name: 'Cloak of Elvenkind', slot: 'wearable', edge: 'stealth', desc: 'Hood up, you are hard to see. Advantage on Stealth.' },
  { name: 'Cloak of the Bat', slot: 'wearable', edge: 'stealth', desc: 'Advantage on Stealth, and in the dark you can glide.' },
  { name: 'Cloak of the Manta Ray', slot: 'wearable', swim: true, desc: 'Breathe under water and swim 60 ft a turn.' },
  { name: 'Mantle of Spell Resistance', slot: 'wearable', edge: 'magic', desc: 'You have advantage on saves against magic.' },

  // ─────────── AMULETS & NECKLACES (neck slot) ───────────
  { name: 'Amulet of Health', slot: 'wearable', statSet: { con: 19 }, desc: 'Your Constitution becomes 19.' },
  { name: 'Periapt of Health', slot: 'wearable', desc: "You can't catch a disease." },
  { name: 'Periapt of Proof against Poison', slot: 'wearable', grantImmune: ['poison'], conditionImmune: ['Poisoned'], desc: 'Poison does nothing to you.' },
  { name: 'Periapt of Wound Closure', slot: 'wearable', desc: "When you're dying you stop bleeding by yourself, and Hit Dice heal you double. Tell your DM." },
  { name: 'Necklace of Adaptation', slot: 'wearable', desc: 'You can breathe anywhere, even in smoke or under water.' },
  { name: 'Amulet of Proof against Detection', slot: 'wearable', desc: "Magic can't find you or watch you." },
  { name: 'Scarab of Protection', slot: 'wearable', saveBonus: 1, desc: '+1 to all your saves. The dead find it hard to drain you.' },
  { name: 'Brooch of Shielding', slot: 'wearable', grantResist: ['force'], desc: 'Force hurts you half as much.' },
  { name: 'Necklace of Fireballs', slot: 'wearable', grantSpell: { name: 'Fireball', saveDC: 15 }, charges: { max: 3, per: '' }, desc: 'Pull off a bead and throw it. Three beads, each works once.' },

  // ─────────── BELTS (waist slot) ───────────
  { name: 'Belt of Hill Giant Strength', slot: 'wearable', statSet: { str: 21 }, desc: 'Your Strength becomes 21.' },
  { name: 'Belt of Stone Giant Strength', slot: 'wearable', statSet: { str: 23 }, desc: 'Your Strength becomes 23.' },
  { name: 'Belt of Frost Giant Strength', slot: 'wearable', statSet: { str: 23 }, desc: 'Your Strength becomes 23.' },
  { name: 'Belt of Fire Giant Strength', slot: 'wearable', statSet: { str: 25 }, desc: 'Your Strength becomes 25.' },
  { name: 'Belt of Cloud Giant Strength', slot: 'wearable', statSet: { str: 27 }, desc: 'Your Strength becomes 27.' },
  { name: 'Belt of Storm Giant Strength', slot: 'wearable', statSet: { str: 29 }, desc: 'Your Strength becomes 29.' },
  { name: 'Belt of Dwarvenkind', slot: 'wearable', statBonuses: { con: 2 }, grantResist: ['poison'], saveBonus: 2, desc: '+2 Constitution, +2 to saves, and poison hurts you half as much. You may grow a beard.' },

  // ─────────── GLOVES / BRACERS (hands / arms) ───────────
  { name: 'Gauntlets of Ogre Power', slot: 'wearable', statSet: { str: 19 }, desc: 'Your Strength becomes 19.' },
  { name: 'Bracers of Defense', slot: 'wearable', acBonus: 2, desc: '+2 AC, if you wear no armor and no shield.' },
  { name: 'Bracers of Archery', slot: 'wearable', allDamageBonus: 2, desc: 'Your bow does 2 more damage.' },
  { name: 'Gloves of Missile Snaring', slot: 'wearable', desc: 'As a reaction, catch an arrow and take less from it. Tell your DM.' },
  { name: 'Gloves of Swimming and Climbing', slot: 'wearable', swim: true, skillBonus: { athletics: 2 }, desc: 'Swim and climb at full speed. +2 Athletics.' },

  // ─────────── HEADWEAR (head / eyes) ───────────
  { name: 'Headband of Intellect', slot: 'wearable', statSet: { int: 19 }, desc: 'Your Intelligence becomes 19.' },
  { name: 'Circlet of Blasting', slot: 'wearable', charges: { max: 1, per: 'dawn' }, grantSpell: { name: 'Scorching Ray', bonus: 5 }, desc: 'Cast Scorching Ray once a day.' },
  { name: 'Helm of Brilliance', slot: 'wearable', grantResist: ['fire'], charges: { max: 3, per: 'dawn' }, grantSpell: { name: 'Fireball', saveDC: 15 }, desc: 'Set with fire opals. Throw a Fireball, and fire hurts you half as much.' },
  { name: 'Eyes of the Eagle', slot: 'wearable', edge: 'perception', desc: 'You see like a hawk. Advantage on Perception.' },
  { name: 'Goggles of Night', slot: 'wearable', desc: 'See 60 ft in the dark.' },
  { name: 'Cap of Water Breathing', slot: 'wearable', desc: 'Breathe under water.' },

  // ─────────── BOOTS (feet) ───────────
  { name: 'Boots of Speed', slot: 'wearable', speedBonus: 30, desc: 'Click your heels: 30 ft faster.' },
  { name: 'Boots of Striding and Springing', slot: 'wearable', speedBonus: 0, desc: 'You are never slower than 30 ft, and you jump three times as far.' },
  { name: 'Boots of Elvenkind', slot: 'wearable', edge: 'stealth', desc: 'Your steps make no sound. Advantage on Stealth.' },
  { name: 'Broom of Flying', slot: 'wearable', fly: 50, desc: 'Sit on it and it goes where you say. It comes back when you call.' },
  { name: 'Winged Boots', slot: 'wearable', fly: 30, desc: 'Fly as fast as you walk, for up to four hours a day.' },
  { name: 'Boots of the Winterlands', slot: 'wearable', grantResist: ['cold'], desc: "Cold hurts you half as much, and ice doesn't slow you." },

  // ─────────── WANDS / STAVES / RODS (weapon slot for granted actions) ───────────
  { name: 'Wand of Magic Missiles', slot: 'weapon', dice: '', charges: { max: 7, per: 'dawn' }, grantSpell: { name: 'Magic Missile' }, desc: 'Casts Magic Missile. It never misses.' },
  { name: 'Wand of Fireballs', slot: 'weapon', dice: '', charges: { max: 7, per: 'dawn' }, grantSpell: { name: 'Fireball', saveDC: 15 }, desc: 'Casts Fireball.' },
  { name: 'Wand of Lightning Bolts', slot: 'weapon', dice: '', charges: { max: 7, per: 'dawn' }, grantSpell: { name: 'Lightning Bolt', saveDC: 15 }, desc: 'Casts Lightning Bolt.' },
  { name: 'Wand of Paralysis', slot: 'weapon', dice: '', grantSpell: { name: 'Paralyze (wand)', dice: '', range: 60, saveAbility: 'con', saveDC: 15, condition: 'Paralyzed', duration: 2 }, charges: { max: 7, per: 'dawn' }, desc: "Point it at someone. They save or they can't move." },
  { name: 'Wand of Fear', slot: 'weapon', dice: '', charges: { max: 7, per: 'dawn' }, grantSpell: { name: 'Fear', saveDC: 15 }, desc: 'Casts Fear on everyone in front of you.' },
  { name: 'Staff of Fire', slot: 'weapon', dice: '1d6', damageType: 'bludgeoning', charges: { max: 10, per: 'dawn' }, grantResist: ['fire'], grantSpell: { name: 'Fireball', saveDC: 15 }, desc: 'Casts Fireball. Fire hurts you half as much.' },
  { name: 'Staff of Frost', slot: 'weapon', dice: '1d6', damageType: 'bludgeoning', charges: { max: 10, per: 'dawn' }, grantResist: ['cold'], grantSpell: { name: 'Cone of Cold', saveDC: 15 }, desc: 'Casts Cone of Cold. Cold hurts you half as much.' },
  { name: 'Staff of Lightning', slot: 'weapon', dice: '1d6', damageType: 'bludgeoning', charges: { max: 10, per: 'dawn' }, grantResist: ['lightning'], grantSpell: { name: 'Lightning Bolt', saveDC: 15 }, desc: 'Casts Lightning Bolt. Lightning hurts you half as much.' },
  { name: 'Staff of Striking', slot: 'weapon', dice: '1d6', damageType: 'bludgeoning', magicBonus: 3, riderDamage: [{ dice: '1d6', type: 'force' }], desc: '+3, and 1d6 force on every hit.' },
  { name: 'Rod of the Pact Keeper +2', slot: 'wearable', spellBonus: 2, desc: "+2 to hit with your spells, and they're harder to resist." },

  // ─────────── POTIONS ───────────
  { name: 'Potion of Healing', slot: 'potion', healDice: '2d4+2', desc: 'Heals 2d4+2 HP.' },
  { name: 'Potion of Greater Healing', slot: 'potion', healDice: '4d4+4', desc: 'Heals 4d4+4 HP.' },
  { name: 'Potion of Superior Healing', slot: 'potion', healDice: '8d4+8', desc: 'Heals 8d4+8 HP.' },
  { name: 'Potion of Supreme Healing', slot: 'potion', healDice: '10d4+20', desc: 'Heals 10d4+20 HP.' },
  { name: 'Potion of Fire Resistance', slot: 'potion', buff: 'Fire Warded', desc: 'Fire hurts you half as much for an hour.' },
  { name: 'Potion of Cold Resistance', slot: 'potion', buff: 'Cold Warded', desc: 'Cold hurts you half as much for an hour.' },
  { name: 'Potion of Giant Strength (Hill)', slot: 'potion', buff: 'Giant Might', desc: 'You hit much harder for a while.' },
  { name: 'Potion of Heroism', slot: 'potion', buff: 'Heroic', desc: '10 extra HP, and nothing scares you.' },
  { name: 'Potion of Speed', slot: 'potion', buff: 'Hasted (Speed)', desc: 'Twice as fast, +2 AC and one more action a turn.' },
  { name: 'Potion of Invisibility', slot: 'potion', buff: 'Invisible', desc: 'Nobody sees you until you attack or cast.' },
  { name: 'Potion of Flying', slot: 'potion', buff: 'Flying', desc: 'You can fly for a while.' }
];

if (typeof window !== 'undefined') window.ITEM_LIBRARY = ITEM_LIBRARY;
// The ones that only work for somebody attuned to them (SRD 5.1)
var NEEDS_ATTUNING = /^(Flame Tongue|Frost Brand|Sun Blade|Mace of (Disruption|Terror)|Warhammer of Thunderbolts|Sword of (Wounding|Life|Sharpness)|Trident of|Dwarven Thrower|Vorpal|Nine Lives|Berserker|Scimitar of Speed|Luck Blade|Armor of|Dragon Scale|Spellguard|Demon Armor|Ring of (?!Swimming)|Cloak of (?!the Manta)|Mantle of|Amulet of|Periapt of Wound|Necklace of Adaptation|Scarab|Brooch|Belt of|Gauntlets of|Bracers of|Gloves of|Headband|Helm of|Eyes of|Boots of (?!Elvenkind)|Winged Boots|Wand of (?!Magic Missiles)|Staff of|Rod of)/;
ITEM_LIBRARY.forEach(function(t) { if (NEEDS_ATTUNING.test(t.name)) t.attune = true; });
