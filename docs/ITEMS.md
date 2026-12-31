# Magic items: every field

What an item does is kept in optional fields on the item. You never have to write them by
hand: open a hero's bag (Party, then Bag), press **Change** next to an item, and tick what it
does. This page says what each field means.

> **Quickest way:** in the bag, press **Browse magic items**, take something close, then
> **Change** it. The library (`js/data/item-library.js`) also has a working example of nearly
> every field below.

Everything here **applies automatically while the item is equipped** (weapons: while the
weapon's attack is used). The DM can change anything at any time; players only ever *use* what
you give them.

---

## The worked example

> *"An oozy poison hatchet of death that does normal hatchet damage, but also 2d10 poison, and
> a save to avoid being poisoned."*

```js
{
  name: "Oozy Poison Hatchet of Death", slot: "weapon",
  dice: "1d6", damageType: "slashing", magicBonus: 1,     // a hatchet, +1
  riderDamage: [{ dice: "2d10", type: "poison" }],         // +2d10 poison every hit
  onHitSave: { ability: "con", dc: 13, condition: "Poisoned", duration: 2 }
}
```

On a hit it rolls `1d6 + STR + 1` slashing **and** `2d10` poison, then auto-prompts the
target's **DC 13 CON save** (a player gets asked on their phone, a monster rolls in the DM's roll box). A fail means
**Poisoned for 2 rounds**. In the library as *"Oozy Poison Hatchet of Death."*

---

## Weapon fields

| Field | Type | What it does |
|---|---|---|
| `dice` | `"1d8"` | Base damage dice. Auto-filled for known weapon names (even `"+1 Longsword"` → 1d8). |
| `damageType` | `"slashing"` | Base damage type. |
| `magicBonus` | `1`–`3` | **+X to both the attack roll and damage** (5e RAW). Also parsed from a `+N` in the name. |
| `toHitBonus` | number | Extra to-hit for **this weapon only** (on top of magic). |
| `damageBonus` | number | Extra flat damage for **this weapon only**. |
| `critRange` | `19` | Crit on this number or higher (`19` = crit on 19–20). |
| `riderDamage` | array | Extra typed dice on every hit — see below. |
| `onHitSave` | object | Save-or-suffer-a-condition — see below. |
| `vsType` | `{undead:"2d6"}` | Bonus dice vs a tagged creature type (needs the monster's `creatureType` set). |

### `riderDamage` — extra damage of another type
```js
riderDamage: [
  { dice: "2d6", type: "fire" },                 // +2d6 fire every hit
  { dice: "1d10", type: "necrotic", onCrit: true } // +1d10 necrotic ONLY on a crit
]
```
- Each rider is typed **separately**, so the target's own resistance/immunity to that type
  applies independently (a fire-immune creature shrugs off the fire rider but still takes the rest).
- Weapon dice **double on a crit** (a trailing flat `+N` does not).
- `onCrit: true` makes that rider land only on critical hits. Those dice are not doubled again.

### `onHitSave` — save or suffer a condition
```js
onHitSave: { ability: "con", dc: 13, condition: "Poisoned", duration: 2 }
```
- `ability`: `str|dex|con|int|wis|cha` · `dc`: the save DC · `condition`: any condition name
  (Poisoned, Prone, Frightened, Restrained, Stunned, Blinded, Grappled, …).
- `duration` (optional): rounds the condition lasts (ticks down automatically). Blank = until removed.
- The save auto-routes to whoever owns the target — the player rolls on their phone (or in
  person, or the DM auto-rolls); a monster target rolls at the DM's table. Condition immunity is respected.

---

## Passive fields (while equipped)

| Field | Type | What it does |
|---|---|---|
| `acBonus` | number | + AC (armor, shields, rings, cloaks). |
| `speedBonus` | number (ft) | Added to walking speed. |
| `fly` | number (ft) | They can fly, at least this fast. In the air: over water, bushes, webs, other creatures and the gorge. |
| (the name) | "Silvered dagger", "Adamantine mace" | Gets through to werewolves, devils or golems that shrug off ordinary weapons. Anything magic does too, without a field of its own. |
| `swim`, `sure` | true | Water, or any slow ground, doesn't slow them. |
| `statBonuses` | `{str:2}` | **Adds** to ability scores (affects mods, attacks, saves, everything). |
| `statSet` | `{str:19}` | **Sets** a score (highest wins) — Gauntlets of Ogre Power (STR 19), Headband of Intellect (INT 19), Belt of Giant Strength (STR 21–29), Amulet of Health (CON 19). |
| `allAttackBonus` | number | + to-hit on **every** attack (e.g. a Ring of Protection is `acBonus:1` + `saveBonus:1`). |
| `allDamageBonus` | number | + damage on **every** attack. |
| `saveBonus` | number | + to **all** saving throws. |
| `skillBonus` | `{stealth:2}` | + to a skill. **Automated**: folds into the skill value on the sheet and into any check the DM requests (`{all:2}` bonuses every skill). |
| `grantsExtraAttack` | `true` | Grants a second attack per Action. |
| `lightFt` | number | Emits light (torch/lantern). |

> Weapon-only bonuses (`toHitBonus`/`damageBonus`) ride just that weapon. The "all" versions
> come from **non-weapon** gear and buff every attack — so a sword's own +damage and a ring's
> +damage stack correctly without double-counting.

---

## Defense fields

| Field | Type | What it does |
|---|---|---|
| `grantResist` | `["fire"]` | Half damage from these types. |
| `grantImmune` | `["poison"]` | No damage from these types. |
| `grantVuln` | `["cold"]` | Double damage — great for **cursed** items. |
| `conditionImmune` | `["Frightened"]` | Can't suffer these conditions (on-hit saves against them auto-fizzle). |

---

## Spells, powers and charges

```js
grantSpell: { name: "Fireball", saveDC: 15 }        // a spell we know: casts the real spell
grantSpell: { name: "Lightning Bolt", dice: "4d6", saveDC: 13 }   // same, with its own dice
grantSpell: { name: "Scorching Ray", bonus: 5 }     // for spells that roll to hit
grantAction: { name: "Ram (ring)", kind: "attack", dice: "2d10", range: 60, bonus: 7, damageType: "force" }
charges: { max: 10, per: "dawn" }   // "short", "long", "dawn", or "" for never
```

- A `grantSpell` whose name is in the spell list (or the homebrew spells) is cast like any spell:
  the player aims it on the map, everyone caught saves, and it uses a charge instead of a slot.
  It shows under Spells, "from your Staff of Fire, 9 left". Anyone can use it, magic class or not.
- A name we don't know ("Paralyze") becomes an attack-list entry with the `dice`, `range`,
  `saveAbility`, `saveDC` and `condition` given here.
- The item has to be held or worn. At 0 charges it can't be used. A short rest refills
  `per: "short"`, a long rest refills everything except `per: ""`.
- `edge: "magic"` gives advantage on saves against magic, `edge: "stealth"` (or any skill) on that check.
- `spellBonus: 2` adds to the wearer's own spell attacks and save DC.

## Asking for a skill or ability roll

Press **Ask for a roll** on anyone in the turn order, then pick a skill or ability and a DC. A
player rolls on their phone, a monster in the DM's roll box. The bonus is worked out for you:
ability modifier (with item bonuses), proficiency for the skill (none, proficient or
expertise), and the item's `skillBonus`.

---

## Three ways to add an item

1. **From the library:** Bag, **Browse magic items**, pick one, **Change** what you like, **Save**.
2. **From nothing:** Bag, type a name, **Add**, then **Change**.
3. **By its name:** type `+2 Greatsword` or `Flame Tongue Longsword`, and the dice and the bonus
   are filled in for you.

### Adding to the permanent library
Append an object to `ITEM_LIBRARY` in `js/data/item-library.js` using any of the fields above,
plus a short `desc`. It shows up under **Browse magic items** for everyone.

```js
{ name: "Dagger of Venom", slot: "weapon", dice: "1d4", damageType: "piercing", magicBonus: 1, range: 20,
  onHitSave: { ability: "con", dc: 15, condition: "Poisoned", duration: 2 },
  desc: "+1. The blade sweats poison, and whoever it cuts may be poisoned." }
```

Players see what an item does in their bag, and what it does happens by itself when they use it.

## Attunement and secrets

| Field | What it does |
|---|---|
| `attune: true` | The magic only works for a hero attuned to it. In the library `NEEDS_ATTUNING` marks them by name |
| `attuned: true` | The one carrying it is. At most three each |
| `asleep: {...}` | The powers of an item nobody is attuned to. Set by `settleMagic`, never by hand |
| `truly: {...}` | What a strange item really is. Set by `veil(item, 'Rusty sword')`, undone by `unveil(item)` |
