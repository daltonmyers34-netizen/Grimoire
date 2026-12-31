# The Dungeon Master's Grimoire

A D&D 5e companion web app: DM screen + live player views on phones. Vanilla JS, no build step, no framework.

- **Live site:** https://daltonmyers34-netizen.github.io/Grimoire/ (GitHub Pages serves `main`)
- **Player view:** `player-view.html?dm=<uid>` (share link from the app); `&table=1` = shared table screen that follows the current turn
- **TV view:** `world.html?dm=<uid>` — the 3D Living Table, normally opened from Play → 3D table on the DM's own laptop
- **Firebase project:** `dm-grimoire-20df0` (Firestore for sync; Storage optional — falls back to inline dataURLs if not enabled)

## Product philosophy (do not violate)

- **Players roll REAL dice** and type the raw d20 into their phone. The app adds modifiers with a visible +X animation. Never auto-roll a player's d20 for them.
- **The DM has ultimate authority**: players *request* actions; the DM app validates and resolves them. DM gets overrides everywhere (undo, act-as, +1 action, refresh turn, economy is advisory for DM-sourced actions).
- **DM rolls via the roll modal** (`requestRolls`) — manual entry per row, per-row roll, roll all, skippable rows. No forced auto-rolls.
- House rule: drinking a potion is a bonus action **only in combat**.
- Rejections must reach the player's phone (`rejectPlayer(c, msg, title)` → `lastRejection` in pvSnap → popup), never just a DM toast.

## Look and wording

- Dark, warm, one gold. Flat panels: no gradients, glows, ornaments or emoji. Colour means something: `--foe` enemies, `--ally` heroes, gold = the one thing to press or whose turn it is.
- Alegreya Sans for everything (`--ui`); Cinzel (`--display`) only for the app title, page headings and names of people, creatures and places.
- Sentence case, words instead of mystery icons, nothing under 14px, tap targets 34px or more (44px on phones).
- Write like a person talking at the table: short, no slogans, no dashes strung together, no shouting in capitals. No sound anywhere.

## Architecture

Classic `<script>` tags in `Index.html` (order matters — see bottom of Index.html). All top-level `let`/`var` in `js/app.js` are shared globals visible to every later script (NOT on `window`); function declarations ARE on `window`. `player-view.html` is one page with one `<script type="module">`; its styles are in `css/phone.css`.

XP is per hero (`pc.xp`, `heroXP`, `canLevelUp`, `giveXP` in world.js). Weather is `weatherNow`. `logCombat(text, type, detail)`: `text` is plain past tense and players read it; numbers like rolls, AC, DC and HP go in `detail`, which only the DM sees.

Key globals (js/app.js): `party`, `combatants`, `currentTurn`, `round` (NOT `currentRound` — that name only exists in the pvSnap), `combatActive`, `mapState`, `worldMap`, `partyInventory`, `quests`, `savedMaps`, `homebrewSpells`, `battlefieldLoot` (play.js).

### File map

| File | Owns |
|---|---|
| `Index.html` | All DM tabs/markup, modals, script load order |
| `js/app.js` | Globals, the shell: `AREAS` (Play, Party, World, Story, Loot, Look up, each with its pages), `switchTab`, `openArea`, `togglePop` (Menu, Dice), `esc()`, toasts, `popup(id,width,z,html,onOutside)`/`shut(id)`, `askText(title, {value,note,ok,long,picks,number}, done)` (never `prompt()`), `toggleFold`, `signed(n)` |
| `js/initiative.js` | Turn order, `startCombat`/`nextTurn`/`endCombat`, death saves, concentration checks, rests, condition modal, `renderCombatants` |
| `js/player-actions.js` | **The rules engine** (~2000 lines): action economy, `resolveCombatAction`, attack context (adv/dis, cover, Bless/Bane), saves + proficiencies, conditions (`CONDITION_EFFECTS`), reactions/smite/inspire, `processPlayerAction` dispatcher, `requestRolls` modal, AoE targeting, opportunity attacks, inventory presets (`ITEM_PRESETS`, `itemPresetFor`, `recomputePcCombat`), monster knowledge, `dmGrantAction`/`dmResetEconomy` |
| `js/monster-turn.js` | The DM's side of a creature's turn. `statsFor(c)` finds its real stat block (by `c.base`, else by name), `learnStats(c)` puts it on the creature, `monsterSave`/`monsterCheck` its bonuses. The Act menu (`dmOpenActMenu`, attacks, spells with slots, legendary), `dmAimArea`/`dmFireArea` for anything several people save against (heroes on their phones, monsters in the roll box), recharge and per-day use (`c.used`, `c.castUsed`), `dmSuggestTactics`, `statBlock` (for reading), the editor (`dmEditActions`: it keeps fields it doesn't show) |
| `js/grapple.js` | Grab, shove, drag along, break free. `contest(c, t, what, total)`: the other side rolls (a hero by `promptCheck` with `contest`, a creature in the roll box), then `settle`. `condMeta.Grappled = {by, dc}` says who holds them; `tidyGrips` (before every `renderCombatants`) ends grips that make no sense any more |
| `js/shapes.js` | Wild Shape and Polymorph. `shapeOf(c)` is the beast someone is right now (`pc.shape` for heroes, `c.shape` for creatures): anything that reads HP, AC, speed, size, scores, attacks or resistances asks it first. `takeShape`/`dropShape` change and change back, `shapeSoak` (inside `applyHpDamage`) takes the beast's HP first and passes on the rest, `wildLimit(pc)` says what a druid may become, `askPolymorph` lets the DM pick. The DM can do it by hand from a creature's row |
| `js/party.js` | Character CRUD, character sheet window (`pmSwitchTab`: basics/combat/skills), `PC_FEATS` (the one list of feature checkboxes; features without a box are kept as they are), `addCharacter()` (opens the character maker), bag (`renderInventoryModal`, `itemLine`), `newItem(name, qty)` (any item from just its name: use it everywhere), item powers (`editItemEffects`), library, level up (`HIT_DIE`), invite window with QR code |
| `js/newhero.js`, `css/maker.css`, `js/data/classes.js`, `js/data/class-text.json` | The step-by-step character maker (`openHeroMaker`), shared by the DM app and the phones. `heroScores/heroHP/heroKit/heroAC/heroLimits` work out the numbers, `buildHero(ch)` (DM side) turns the choices into a character, `heroPowers(pc)` + `readPower(key)` give every class and race power with its text. The data is SRD 5.1 (CC-BY): `CLASSES`, `HERO_RACES`, `SPELL_LISTS` (level + class letters), `SPELL_SAYS` (one plain line per spell, written by hand), `SPELL_AIMS` (DM-settled spells that need a target). A new spell in spell-db.js needs a line in the last three |
| `js/spellwork.js` | What a spell does beyond its dice. `SPELL_WORK`: `many`/`more` (how many it reaches), `again` (use it again without a slot: Spiritual Weapon, Moonbeam, Hex), `pool` (Sleep), `spare`, `me`. `SPELL_GIVES`: what it leaves behind (Mage Armor, Aid, Hex…), as timed effects in `c.buffs`; ones with a `link` end with concentration. `sneakDice`, `showYourself` (Invisibility ends), and `dmCastFor` (the DM casts for a hero from the Act menu) |
| `js/powers.js` | Powers that run out (Rage, Ki, Channel Divinity, Lay on Hands, Sorcery points, Hit Dice…). `limitedPowers(pc)` is the one list, by class and level, with `ways` to use each; `pc.spent[key]` counts, `usesLeft`/`spendUse`/`restPowers`. Phones get it as `pc.sheet.powers` and send `usePower`. `BENDS` is metamagic (`pc.bends` are the ones picked; the phone sends `bend` with `castSpell`, `bendsKnown` and the points are checked there), `breathSpell(pc)` a dragonborn's breath, cast like a spell without a slot (`pc.dragon` = the ancestor). A way with `ask: 'pick'` is a choice from a list. `shortRest()` lives here: `restAsk` makes every hurt hero's phone offer their Hit Dice |
| `js/traits.js` | Powers that are always on, from class, race or invocations. `knows(pc, name)` asks if a hero has one, `edgeOn(c, 'save:dex' or 'check:stealth' or 'initiative', o)` gives `{n, why}` for advantage (the phone shows `why`), `critDiceFor`, `alwaysRiders`, `onKill`, `auraSave`, `skillRank`/`halfProf`, `lostSave` (the helpless fail Strength and Dexterity saves). `heroSpells(pc)` is their spell list plus the ones they need no slot for (`atWill`, `paidBy`); `spellTraits` is the last step of `castReady`. Choices are `pc.pacts` (`PACTS`, warlock invocations) and `pc.prey` (`PREY`, hunters); an open choice shows as a strip on the You page |
| `js/gear.js` | Ordinary gear that does something, by item name (`GEAR`, `gearOf`): flasks to throw (`throwables`, one gone per throw), healer's kit and Medicine for the dying (`steady`), the Burning condition (`askBurn` at the start of a turn, `douse`). `withHeroes(run)`: heroes who aren't in the turn order step in while `run` happens and out again, so potions, powers and spells work between fights |
| `js/walls.js` | What a wall means, shared by the DM app, phones and TV: `walkFrom(m, from, ft, mover, folk)` (feet to every square, around walls and enemies), `walkSteps`, `wallBetween` (nobody aims or blasts through one). Each page has its own `wallIn(a, b)`. The DM can still drag anyone anywhere. Between fights phones may walk freely (`canWalk`, `quiet`), but not into fog. `seenFrom(m, from, ft, lamps)` is everything somebody sees: with `mapState.autoReveal` on, `carveFogAroundParty(who, way)` lifts the fog by it (`sightOf(c)`: light carried, darkvision, daylight on grass), and a hero strolling stops where an enemy comes into view (`together` on a `move`: the others follow, `gatherRound`). `startExploring()` hides the map and puts the party at the door. Enemies nobody has seen yet (`lurks(c)`) take no turns. A drawn map may set `mapState.start`: heroes come in there, together |
| `js/doors.js` | Doors: a prop `{icon: 'door', shut, locked: DC, secret, tried}`. Shut ones count as wall (`shutDoors` in walls.js). The DM clicks one for its menu (`doorMenu`), players tap it (`openDoor` on the phone, request `door`, `processDoor`): walk up, open, pick the lock (`lockBonus`, needs thieves' tools) or break it. The DC never reaches phones, and a secret door is plain wall to them until found |
| `js/traps.js` | Chests `{icon: 'chest', loot, gp, locked, opened, mimic}` (`mimicWakes`: a mimic turns into the creature when opened, and phones only ever see a chest) and traps `{icon: 'trap', kind, dc, secret, done}`. `thingMenu(id)` is the DM's menu for both (and doors), `processThing` a player at one (request `thing`), `walkUpTo` brings them there between fights. `spotTraps` is passive Perception within 15 ft; a hidden trap underfoot opens `fireTrap`, where the DM decides. `searchRound(c, total)`: any Perception or Investigation roll by a hero (the phone's Search button, a skill they tap, or one the DM asked for) is held against secret doors and traps within 30 ft, and the DM says whether they find it. Contents and DCs never reach phones |
| `js/delve.js` | Make a dungeon (Change map, the empty Turn order, 3D table): `makeDelve(who, hard)` draws one with `mapGenDungeon` (which returns its rooms, the door first and the longest walk last), hides it, and fills it. `DELVES` lists who can live there (`folk`, `lead`: names from monster-stats), `delveFoes` finds the group that `fightRank` calls as hard as wanted. Creatures out of sight fold away at the bottom of the turn order (`showLurkers`) |
| `js/map.js` | Battle map engine (tokens, fog, walls, generators, AoE ghosts, uploads), the map generators (call them through `drawNewMap` so Undo works), saved maps (`saveMapAs`/`useSavedMap`: the whole map minus tokens; an uploaded picture goes to its own document `pic-map-<id>`; `squaresAcross(img)` counts the grid printed on an uploaded map, up to 60 squares) |
| `js/play.js` | The Play screen's side column (`playSide('order', 'add', 'loot' or 'log')`), enemy drop loot (`generateDropLoot` runs by itself on a death unless `autoLoot` is off, kept per device; `battlefieldLoot` → give/split, or players take it from "On the ground" in their Bag), auto XP banking (`cvCheckEnemyXP` → `bankMonsterXP` in world.js). Wraps `renderCombatants` and `endCombat` at load |
| `js/find.js` | Find (Ctrl+K) and the Rules page: `RULES`, `findIndex`, `powerIndex`, `findIn`, plus the shared `ABILITY` names, `cap()`, `para()` |
| `js/boss.js` | Boss mechanics: `maybeLegendaryResist` (spend to turn a failed enemy save into a success — hooked in player-actions.js save sites), `checkLairActions` (initiative-20 modal on round start, from initiative.js), `checkBossPhases` (HP-threshold banners, from the renderCombatants wrapper), `resetBossState` (startCombat), and the entrance: `makeEntrance(id)` (reveals a hidden creature), `isBoss(c)`. `entrance = {id, n, roar}` is a passing moment sent to the TV through `stageForPlayers().enter`, never saved; set by hand from the creature's row, by itself when a fight starts with a boss, when one is added mid-fight, and (`roar`) when a phase fires. Config on the combatant: `legendaryResist{max,left}`, `lairActions[]`, `phases[{pct,note,fired}]` — set in the monster action editor (`dmEditActions`/`dmSaveActions`). |
| `js/firebase.js` | Module: auth, `cloudSave` (800ms debounce) / `cloudSaveNow`, `doCloudWrite` builds the **pvSnap**, `listenForPlayerActions`, `uploadToStorage`, homebrew save/load |
| `js/session.js` | `collectState`/`applyState` (every persisted field lives here — add new globals to BOTH), `newCampaign` |
| `js/data/spell-db.js` | 329 spells (SRD 5.1 CC-BY + curated); `findSpell` checks `homebrewSpells` first |
| `js/data/monster-stats.js` | `MONSTER_STATS`: 433 full stat blocks (SRD 5.1, CC-BY, plus our own numbers for creatures the SRD lacks). Fills `MONSTER_DB` at the end; `extra: true` ones only match typed scenes when counted or plural |
| `js/data/spell-text.json`, `js/spell-text.js` | What each spell says (SRD 5.1, CC-BY), fetched on first use: `readSpell(name)`, `spellTextHTML`. Phones (tap a spell's name) and Find |
| `js/data/item-library.js` | `ITEM_LIBRARY` — prebuilt magic items for the picker + living examples of every item field. See `docs/ITEMS.md` for the full field reference |
| `js/loot.js`, `js/quests.js`, `js/ai.js` | Loot generator/party inventory, quests, AI sheet import + encounter gen. All AI calls go through `askClaude` in `js/ai.js`; works with an Anthropic (`sk-ant-`) or OpenRouter (`sk-or-`) key, kept only in localStorage `dm_api_key` (never in campaign state or pvSnap) |
| `js/sync-core.js` | Pure sync rules: `changedParts`/`mergeCampaign` (two devices), `looksWiped`, `projectForPlayers` (the ONLY thing phones/TV get), `sanitizeRequest` |
| `js/roster.js` | `addCreature` (`countedName`: "3 wolves"), `addHero`, `removeCombatant`, `sortInitiative`: always use these, never push to `combatants` directly |
| `js/stage.js` | Living Table, DM side: `stage` global (`liveId`, `camera`, `scenes{}`, `prevMap`), typed-scene reader (`readScene`, keywords, no AI), director panel, rope cuts, fall rulings, `tvView`/`tvPush`. Wraps `renderCombatants` and `renderMap` at load, so load it last |
| `js/story.js` | "Last time" (Story area). `watchStory()` compares the campaign with its last look (after every `renderCombatants` and every 2 s) and `remember`s moments as `story.beats`; `writeRecap(beats)` turns them into plain sentences; the DM edits, then `showRecap()` puts `story.recap` on the phones (`pvSnap.recap`) and `tellOnTV()` on the TV. After swapping in state from elsewhere call `storyBaseline()`, or old news is noted again. Anything the watcher can't see: `remember('scene', { text })`, past tense, only what players know |
| `js/handouts.js` | Handouts (Story area): `handouts = [{id, title, text, pic, thumb, to, at}]`, `to` is `'all'` or a list of hero ids. A picture is a storage link, or `'own'`: its own document `users/{uid}/data/pic-hand-<id>` (`storePicture`/`loadPicture` in firebase.js), copied into the phones' snapshot only while someone has it (`publicHandouts`, at most `HAND_ROOM`). `telling.hand` puts one on the TV |
| `js/worldmap.js`, `js/worldpaint.js`, `css/pins.css` | The world map. `worldMap = {image or seed, name, pins[], party, at}`: a painted world is only a number (`planWorld(seed)` → `paintWorld(P)`, whole-number noise so every screen agrees), names are pins laid over it (`worldPins`), percent positions. `worldmap.js` is the DM's page (tap, drag, hide, the flag, notes, battle map); phones get `publicWorld(w)` without hidden pins. `worldpaint.js` is shared with the phones, so it can't use the DM app's helpers |
| `js/places.js` | The ready-made places (`PLACES`: tavern, town, crypt, lair, ship, swamp, forest), shared by the DM map, phones and TV: grid, props, start spots, and `steps[]` (the big moments: button, title, damage, save, `area`). `placeMap(k)`, `placeSolid`, `drawPlace2D(ctx,m,step)` (what has happened there, over the ground), `THING_NAMES` and `thingKind(prop)` (props are words, `icon: 'tree'`; older saves hold emoji). No regex lookbehind in here (old iPhones) |
| `js/avatar.js`, `js/world3d/creator.js` | "Design your 3D look". `AVATAR` lists every option, `cleanAvatar` is the whitelist for what phones send, `guessAvatar(pc)` the starting point. The editor (`openCreator({pc,onSave})`) opens from the phone's character card and the DM's party cards. Saved as `pc.avatar` + `pc.avatarFace` (small head shot, used when there is no portrait). Drawn by `fromAvatar` in `figures.js`: a new option needs an entry in both files |
| `js/board2d.js` | Paints the flat map for the DM and the phones: `drawBoard(ctx, m, {cuts, step, pic})` (ground, walls, houses, props, what happened there), kept as a picture until something changes. `THINGS` has one small drawing per prop (units of one square). `tokenRadius(m, c)`: big creatures are drawn big. Never use emoji for map art |
| `js/tokens2d.js` | Token names on the flat map (steady size on screen, never overlapping) and the cross over the fallen, shared by the DM map and phones |
| `js/gorge2d.js` | Gorge + bridge on the flat map, shared by the DM map and phones (`drawGorge2D`, `gorgeBlocks`) |
| `world.html`, `css/world.css`, `js/world3d/` | The TV. ES modules: `world.js` (snapshot in → scene in step), `bridge.js` (Rapier physics), `gorge.js` (sky, cliffs, plus `buildBoard` for any other battle map: walls cut away like a doll's house, `place.sync(map)` for fog, walls and props that change live, `place.steep` = look down over walls, `place.peek` = roofs and trees in the way turn to glass), `places.js` (3D side of `js/places.js`; set pieces are `piece(step, delay, dur, f(k), land)` so a reload lands on the same end state), `bestiary.js` (`castMonster(name,type,look)`: add monsters there, first matching rule wins), `bodies.js` (`PLANS`: dragon, beast, serpent, fish, spider, ooze...), `sculpt.js` (shape kit), `figures.js` (KayKit people, dressing, animation), `effects.js` (particles, lights), `spells.js` (what each kind of magic looks like: `lookOf(name, type)` picks the kind, then `fly`/`touch`/`blast`/`sweep`/`bless`; `Zones` keeps concentration areas on the ground), `camera.js`, `hud.js`, `feed.js` (BroadcastChannel first, Firestore fallback) |
| `vendor/`, `assets/3d/`, `assets/fonts/`, `css/fonts.css` | three.js, Rapier, qrcode, KayKit CC0 models, OFL fonts. Licences sit beside them |
| `player-view.html`, `css/phone.css` | The player's phone. `renderRoot(d)` draws the top bar (`renderTop`, with the Action/Bonus/Move chips), the tabs (`renderNav`: You, Fight or Map, Bag, Trade, Party) and one page (`renderYou`, `renderFight`, `renderBag`, `renderShop`, `renderParty`). Pop-ups are `showOverlay` with `head`, `pick`, `btn`; a d20 is entered with `rollSheet` (tap the number), damage with `amountSheet`; a passing line is `note(text)`. Requests go through `ask(type, fields)`. The phone does not work out rules numbers: it reads `pc.sheet`, `pc.computedActions` and each item's `line`, `worth`, `spot`, all made by `publicCharacter` in sync-core.js |

The phone page keeps the screen on while there is a fight (`awake()`), and can live on the home screen: icon and link preview are in `assets/icon/` and the head of `player-view.html`.

### Living Table rules

- The 3D view is **output only**. Physics never changes HP or conditions; the DM applies the fall from the ruling panel. The one thing the TV window may send back is a rope cut, over BroadcastChannel, never from the cloud.
- Off the cliff while the bridge still stands (shoved, or dragged there by the DM): `overTheEdge()` in stage.js, run before every `renderMap`. `s.over` = who is down there, `s.fallen.edge` marks this kind of fall, the ruling pops up as `dm-fall`; the TV plays `pushedOff`.
- One truth for the bridge: `liveScene().bridge.cuts` (ordered). Second cut = broken. `mapState.gorge` only says where the gorge is.
- `stage.scenes[id].map` keeps each place; `stage.prevMap` holds the DM's own map while a gorge is on stage. Never drop it.
- A place's moment is `scene.step` (0 = untouched). `scene.hit = {ids, done}` drives the ruling panel; damage lands only when the DM presses Apply. `mapState.place` says which place the map is; `mapState` minus secrets reaches phones.
- Anything that swaps the whole map must call `snapshotBeforeAction(label, true)` so undo restores the map and the scene together.
- `c.look` (monster editor, "Looks like") is the 3D shape for homebrew or a disguise. It is public. Creature type is not.
- `world.html` also runs on phones (portrait, landscape, pinch to zoom); test at 390x844 and 844x390.
- Every big moment asks for its saves by itself (`stageAskSaves`): heroes on their phones, the rest in the DM roll box. A new moment only needs `save`/`dc`/`area` in its step. Never put saves behind a button.
- Camera `auto` must keep every hero and living enemy on screen (`fit()` in camera.js). Hidden enemies never reach the TV. Phone and DM maps frame everyone too (`fitPvMap`, `fitMapCanvas`).
- Firestore returns object keys in another order. Compare snapshots with `same()` in world.js, never plain `JSON.stringify`, or the TV rebuilds the whole place.
- Spells: `World.cast` acts out `actionFeed` items of `kind:'spell'` (`shape`, `radius` in feet, `aim`, `at` = names still rolling saves, `after` = only the results). A lingering area is a `mapState.props` entry `{kind:'aoe', hold, type, spell}`; `hold` names the caster, so players only get `true`. An `aoe` prop must never rebuild the place.
- `W.enter(f)` may leave people out of the picture for five seconds; only that, the bridge fall and Close-ups may.
- `stageForPlayers()` must not include the DM's typed text. No sound (the DM asked for none).
- Firestore rejects arrays inside arrays, and one of those stops every save. The phone snapshot is cleaned (`noNesting`), the campaign is not: use a list of objects. A failed save shows in the top bar and is tried again every 15 seconds.

### Sync model

- Campaign state: `users/{uid}/data/state`. Only changed top-level parts are written; nothing is written until the cloud copy has loaded (`cloudReady`). Changes from another device merge by content (`takeRemote`). Backups: `users/{uid}/backups/` (`before-living-table`, `day-0..6`). localStorage backup `dm_grimoire_session`.
- Player snapshot: `playerView/{uid}` — written by `doCloudWrite` with the **pvSnap**: `party`, `combatants`, `currentRound/currentTurn/combatActive`, `mapState` (null when `hiddenFromPlayers`), `worldMap`, `partyInventory`, `pvMessages`, `pvPartyMessage`, `actionFeed`, `pendingReaction`, `pendingSmite`, `pendingSave`, `pendingCheck`, `lastRejection`, `recentLog` (25).
- Player requests: `playerActions/{uid}/requests` docs → `processPlayerAction(req)` dispatcher. Types: `move, action, castSpell, endTurn, addCharacter, deathSave, toggleFeature, equipItem, journal, useItem, setLook, reaction, smite, inspire, standUp, help, ready, saveRoll, skillCheck, damageRoll, roll, setSpells, recategorize, dropItem, tradeOffer, tradeAccept, tradeDecline, useInspiration, initiative, levelUp, usePower, pickupLoot, changeBack, wrestle` (`what`: grapple, down, push, escape, release), `steady, douse, door, thing`.
- Between fights the phone names heroes as `pc:<id>` (`partyFolk`, `quietCast`), and `processQuietCast` turns those into creatures for a moment. Rituals (`RITUALS`, `asRitual`) cost no slot then.
- Trading (`js/trade.js`): `shops` (merchant inventories, open ones sync in pvSnap) + `trades` (offers). Player builds a cart → `tradeOffer` → DM inbox `acceptTrade`/`declineTrade` → `executeTrade` (atomic gold+item swap). DM push: `dmPushOffer` → status `awaiting-player` → player `tradeAccept` auto-executes. `pileValue` prices trade-ins × shop buyback (phones get it as `item.worth`); handing in more than the goods cost pays gold back (`payGold` below 0), so selling is a trade with nothing bought. `shop.quick`: the asking price goes through without the DM. `SHOP_KINDS`/`shopShelf(kind)` stock a new shop. `bagIt(pc, item, qty)` is the one way to put something in a bag (it stacks); on a shelf `per: 20` means sold by the twenty. Things a player hands over are `[{id, qty}]`: `pickedFrom` checks them, `takeOut` splits the pile; on the phone `pickList`/`picks`/`handing`. After processing a batch, `cloudSaveNow()` flushes so player latency stays ~1s.
- Saving throws route to whoever rolls: `promptSave(target, ability, dc, meta)` sets `pendingSave` for a player ally (they roll on their phone → `saveRoll` → `processPlayerSaveRoll` → `resolveSaveOutcome`) or opens the DM roll modal for a monster. DM fallback bar: `dmRollPendingSave`.
- DM monster attacks are two-step: `dmExecuteAction` → to-hit modal → `dmShowHitReveal` (neutral then HIT/MISS) → `dmShowDamageStep` (manual or `dmDamageAuto` animated; when the app rolled the hit it fills in the damage too, but the DM still presses Deal). Targets in reach are buttons under each attack (`inReach`) → `resolveCombatAction(..., {damageRoll})`. `resolveCombatAction` uses `opts.damageRoll` verbatim (crit dice already folded in).
- Account-level homebrew spellbook: `users/{uid}/data/homebrew` (survives `newCampaign`).

### Rules engine cheat sheet

- Economy per turn: `c.turnUsed = { actions: <count>, bonus: bool, movedFt, attacksMade, sneakUsed }`; `maxActionsFor(c) = 1 + c._surgeExtra + condition extraAction`; `attacksPerActionFor(c)` = 2 with the `Extra Attack` feature, or `c.multiattack` for mobs. An Action is only *spent* when `attacksMade` reaches the per-action count.
- Players roll all their own dice, also the small ones: a flaming sword's fire, Hex, a smite, a potion. `ridersFor(attacker, target, a, crit)` lists the extra dice of a hit, the phone shows one box for each (`amountSheet` with `parts`) and sends `extra`, `rolledRiders` clamps what comes back.
- Heroes caught in a hero's own area spell save on their phones (`heroSaves` in `processCastSpell`); everyone else is in the DM's roll box.
- A hit's `result.amount` is everything it did, extra dice too; `mixed` means more than one kind, and the first note says what it was made of. A spell only asks which slot when `s.grows` (a bigger one does more).
- What the phones are being asked right now (`ASKING`: saves, checks, damage, reactions) is not in the campaign. `keepAsking`/`resumeAsking` hold it in the browser tab, so a DM refresh in the middle of a roll loses nothing. Add a new kind of question to `ASKING`.
- `spellCost` is `action`, `bonus` or `reaction` (`ON_ANY_TURN`: Counterspell, Feather Fall...). Reaction spells can be cast on anybody's turn. In `SPELL_AIMS`, 1 lists friends first, 2 only enemies.
- `castReady(pc, spell)` is the one place a hero's spell gets its real numbers (cantrips grow with level, healing adds the modifier, rays, `SPELL_WORK` fields). Phones get the result. `c.ongoing` holds spells that can be used again; `turnUsed.rays` the rest of a Scorching Ray.
- Levelling up: the player does it on their phone (`_pvLevelUp`), the DM can too (`levelUp`). Both end in `applyLevel(pc, o)`; `levelAsks(pc, lv)` in newhero.js says what a new level asks for and is used to check the phone's answer.
- "Start the fight" (`fightGo`) rolls initiative first when a hero has none (`addPartyToInitiative(true)`, `initAsk.start`: the fight begins after the last roll). `endCombat` clears the heroes' numbers, so every fight is rolled anew. The TV shows the totals as they land (`initAsk.got`, `hud.rolls`). Whoever leaves the turn order goes through `forgetAsking`, so nobody waits for a roll by or against them.
- Initiative: `initAsk` (pvSnap `pendingInit`) makes every phone ask for the roll; `processInitiativeRoll` fills the DM's box and closes it after the last one. `turnLeft(c)` says what somebody still has this turn, `showReactBar()` that someone can answer with a reaction.
- Starting a fight clears away the last one's bodies. On open ground the two sides start about 40 ft apart. `combatLog` (last 60) is saved.
- `pc.acAuto`: AC follows Dexterity and the armor worn. Without it (older characters) `pc.ac` is what the DM typed. Always read `effectiveAC(pc)`.
- A hero's concentration check goes to their phone (`promptSave` with `kind: 'focus'`), and ends by itself at 0 HP or when they can't act.
- How hard a fight is: `fightRank(foes)` (0 to 4, `FIGHT_SAYS`), shown live under the Add form by `renderOdds`.
- `payFor(attacker, action, source)` is the one place an action is paid for (action, swing, legendary, charge, slot). `sufferCondition(c, cond, {ability, dc, duration, link})` is the one way to put a condition on someone: immunity, repeat saves, rounds, and ending with the caster's concentration all follow from it. Blast shapes: `markBlast`, gone next turn or when concentration ends.
- `FEATURE_TOGGLES` (Rage/Reckless/Dodge/Action Surge/Second Wind/Disengage) — stances add a condition; costs go through `actionAvailable`/`spendActionFor` (never set `turnUsed` flags directly).
- Phone turn buttons: `pvTurnOptions(d, 'action'|'bonus'|'move')` in player-view.html lists what is possible now and why the rest isn't. Dash is a real action (`turnUsed.dashed` count, `dashFactor(c)`); rogues get Dash/Disengage/Hide as a bonus (`featureCost`, `req.asBonus`); bonus-action spells cost the bonus (`spellCost`).
- `CONDITION_EFFECTS` drives everything (attackersAdv, selfDis, autoCritMelee, cantAct, speed mods, acMod, saveMod, resistAll, extraAction, ...). Add new mechanics as conditions where possible. Includes `Hidden`/`Helped` (selfAdv, consumed on attack in resolveCombatAction).
- **All combat damage flows through `applyHpDamage(target, taken, opts)`** (player-actions.js) — temp HP soak (`target.tempHp`), downed-target auto death-save fails (crit → 2), and massive-damage instant death. Call it at every new damage site; pass `{crit}` from attacks, `{riderDamage:true}` for same-hit add-ons (Smite). `grantTempHp` for temp HP (no stack).
- **Rich items** (see `docs/ITEMS.md`): weapons carry `magicBonus` (+X hit & dmg), `toHitBonus`/`damageBonus`/`critRange`, `riderDamage[]` (extra typed dice per hit — applied via `applyRiderDamage`, each type through its own defenses, dice double on crit), `onHitSave{ability,dc,condition,duration}` (→ existing `promptSave` save-or-condition path), `vsType`. Passive equip (`equipmentMods(pc)`): `acBonus`/`statBonuses` (additive)/`statSet` (sets a score, highest wins — Gauntlets of Ogre Power → STR 19, applied in `effectiveAbility`)/`speedBonus` (applied in `combatantSpeedFt`)/`saveBonus` (in `saveBonusFor`)/`allAttackBonus`/`allDamageBonus`/`skillBonus` (in `checkBonusFor` + `buildSkillsCardHTML`)/`grantsExtraAttack` (in `attacksPerActionFor`)/`grantResist/Immune/Vuln`/`conditionImmune`/`grantAction`/`grantSpell`/`charges`. `weaponToAction` puts these fields on the action; phones get the result as `pc.computedActions`. Item-granted actions/spells (`itemGrantedActions`) carry `sourceItemId`; using one calls `spendItemCharge` (blocks at 0). `hydrateWeaponStats` fills base dice from the name; `migratePartyWeapons` fixes old saves on load. Charges refill in `restoreItemCharges` (short/long rest). Builder UI: `editItemEffects`/`saveItemEffects` + `ITEM_LIBRARY` picker (`openItemLibrary`/`applyLibraryItem`) in party.js.
- **Ability/skill checks** (`promptCheck(target, skillOrAbilityKey, dc, meta)`): mirrors `promptSave` — a player ally rolls on their phone (`pendingCheck` → `skillCheck` req → `processPlayerSkillCheck` → `resolveCheckOutcome`), a monster rolls in the DM modal. `checkBonusFor` = ability mod (with item stat bonuses) + prof × skill rank (`pc.skills[key]` 0/1/2) + item `skillBonus`. A player can also tap any skill, score or save and send a roll unasked (`roll` request, `processPlayerRoll`); if the DM was waiting for that very roll it answers it. DM entry: "Ask for a roll" on a hero's row (`dmRequestCheck`/`dmFireCheck`).
- Dice a player adds by hand to their own d20 (Bless, Bane, a bard's die, Guidance, Resistance): `TABLE_DICE`. The phone gets them as `me.dice`, shows a small row under the d20 and sends `extra: {Blessed: 3}`; `addTableDice(c, kind, extra)` checks and uses them up. Not rolled: `flat` counts.
- Exhaustion: `c.exhaustion` 0–6 via `exhaustionLevel(c)` (L2 half speed, L3 attack+save disadvantage, L4 `effectiveMaxHp` halved, L5 speed 0, L6 death). Long rest removes one level. Timed conditions: `condMeta[cond].rounds` ticks down in `endTurnProcessing`. Surprise: `c.surprised` (skipped round 1 in `skipInTurnOrder`/startCombat).
- Movement: 5-10-5 diagonals. `dmDistFt` is flat; between two creatures use `gapFt(a, b)` (phone too), which counts the 40 ft drop into the gorge. A hero's walking speed is `heroBaseSpeed(c)`, never `c.speed`. AoE: sphere/cone(~28° half-angle)/line(5ft wide) via `aoeTargetsFor`/`pvShapeHits` (duplicated logic in player-view.html — change both).
- DM act menu z-indexes: base modals 1000, damage wait bar 990, act menus 2600–2700, roll modal 2700, toasts 9999. Make new ones with `popup()`.

## Dev workflow

No build. Test with Playwright against a static server:

```bash
(python3 -m http.server 8811 >/dev/null 2>&1 &)   # repo root
node sometest.mjs                                  # chromium at /opt/pw-browsers/chromium
```

Test pattern (see git history for examples named `p*test.mjs`): goto `Index.html`, then in `page.evaluate` — remove `#login-screen`, stub `window.cloudSave/cloudSaveNow`, set `window.uploadToStorage = null`, seed `party`/`combatants`/`mapState.tokens` directly, call engine functions, return an assertions object. `page.on('dialog', d => d.accept())` for confirms. Keep tests OUT of the repo (scratchpad).

**Player-view tests:** generate a `pv-test.html` copy with Firebase stubbed (replace the two firebase imports with no-op consts + `addDoc` pushing to `window.__sentRequests`; neutralize `initializeApp({...})`; append `window.__renderRoot = renderRoot;` before the final `</script>`). Drive it with `window.__renderRoot(pvSnapObject)`. Delete `pv-test.html` before committing.

Verify visually too: `.screenshot()` and read the PNG — CSS bugs (e.g. `.modal label` has `!important` uppercase Cinzel styling that mangles nested labels; give custom labels a class that overrides with `!important`) don't show up in logic asserts.

### Ship

Work on the designated `claude/...` branch, then fast-forward main (Pages serves main):

```bash
git add -A && git commit -m "..." && git push -u origin <branch>
git checkout main && git merge <branch> --no-edit && git push origin main
git checkout <branch>
```

`gh`/GitHub API are typically unavailable — pushing to main IS the deploy.

## Gotchas

- All scripts share one set of names: a second top-level `var` or `function` with the same name silently replaces the first. Grep before naming something.
- `Date.now()` for IDs collides in loops — use `uniqueId()`.
- New persistent globals must be added to `collectState` AND `applyState` in js/session.js, and to the pvSnap in js/firebase.js if players need them.
- When patching files with python heredocs, the script writes at the END — a failed `assert` anchor means NO patches landed. Prefer the Edit tool.
- `switchTab` matches nav tabs by the quoted name (`switchTab('world')` ≠ `worldmap`).
- PC `speed`/numbers from inputs may be stale strings in old saves — `parseInt` with fallback (see `pvSpeedFt`).
- Undo is always visible (top bar, Ctrl+Z) and says what it will undo (`renderUndo`, any `[data-undo]` button). It never reverts journals or `avatar`.
- Undo is a labelled stack: `snapshotBeforeAction('label')` / `dropSnapshot()`. Take it BEFORE mutating (spell slots burned before snapshot = unrestorable).
- Don't scrape D&D Beyond (ToS) — SRD 5.1 content via 5e-bits/5e-database is CC-BY and fine.
- Pictures: always go through `shrinkPicture(file, maxDim, room, cb)` or `keepPicture` (map.js). Campaign and snapshot are each limited to 1 MB, all pictures in them together.
- Firebase Storage may not be enabled (Blaze plan) — always keep the inline dataURL fallback path.

## Approved roadmap (user said yes — build these next)

1. ~~**XP auto-award on kill**~~ ✅ DONE — CR-based XP (`XP_BY_CR`, world.js) banks to `pendingXP` on enemy death; one button (`awardPendingXP`) splits to party. Shown on the Experience page and in the Play screen's Loot column.
2. ~~**Boss mechanics**~~ ✅ DONE — legendary resistances, lair actions on initiative 20, HP-threshold phase prompts. See `js/boss.js`.
3. ~~**Session recap**~~ ✅ DONE — `js/story.js`, no AI needed (an AI rewrite is offered when there is a key).
4. ~~Ambient sound~~ removed: the DM asked for no sound at all.
5. ~~**Clickable towns on the world map**~~ ✅ DONE — `js/worldmap.js`.
6. ~~**Death-save drama on Table Mode**~~ ✅ DONE — `renderTableDeathDrama(d)` in player-view.html shows dying allies' portraits + ●●○ save/fail pips on the shared table screen (`?table=1`); private per-phone death card suppressed in table mode.
7. ~~**Monster tactics hint**~~ ✅ DONE — `dmSuggestTactics` (player-actions.js): "Suggest a move" in the act menu scores actions×targets (focus-fire lowest-HP in reach, finish kills, stay ranged when kited, heal a hurt ally) and offers a one-click "Do it" that still routes through the DM roll modal.

Test each with the Playwright pattern above and ship via branch → main.
