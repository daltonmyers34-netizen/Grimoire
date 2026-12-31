// Spell slots per class per level [L1..L9]
// 0 = no slots at that level
const FULL_CASTER = [[2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2,1],[4,3,3,3,2,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]];
const HALF_CASTER = [[],[2],[3],[3],[4,2],[4,2],[4,3],[4,3],[4,3,2],[4,3,2],[4,3,3],[4,3,3],[4,3,3,1],[4,3,3,1],[4,3,3,2],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2]];
// A warlock's slots are few and all of one level: a 5th-level warlock has two 3rd-level slots.
const WARLOCK_SLOT_LEVEL = [1,1,2,2,3,3,4,4,5,5,5,5,5,5,5,5,5,5,5,5];
const WARLOCK = WARLOCK_SLOT_LEVEL.map((lv, i) => Array(lv - 1).fill(0).concat(i === 0 ? 1 : i < 10 ? 2 : i < 16 ? 3 : 4));
// Fighters and rogues who learn magic get their slots typed in on the sheet.
const SPELL_SLOT_TABLE = { Wizard: FULL_CASTER, Sorcerer: FULL_CASTER, Bard: FULL_CASTER, Druid: FULL_CASTER, Cleric: FULL_CASTER, Paladin: HALF_CASTER, Ranger: HALF_CASTER, Warlock: WARLOCK };
// Warlocks saved before this had every slot stored as 1st level
function fixWarlockSlots(pc) {
  const lv = WARLOCK_SLOT_LEVEL[(parseInt(pc.level) || 1) - 1];
  if (pc.cls === 'Warlock' && !pc.also && lv > 1 && pc.spellSlots && pc.spellSlots.length === 1) pc.spellSlots = Array.from({ length: lv - 1 }, () => ({ max: 0, used: 0 })).concat(pc.spellSlots);
}
// Slots by the book for a hero with one class or two. A warlock's pact slots sit among the others
function heroSlots(pc) {
  const two = halves(pc); if (two.length < 2) return getDefaultSlots(pc.cls, hLevel(pc));
  const cast = two.filter(h => SPELL_SLOT_TABLE[h.cls] && h.cls !== 'Warlock'), full = h => SPELL_SLOT_TABLE[h.cls] === FULL_CASTER ? h.level : Math.floor(h.level / 2);
  const row = (cast.length > 1 ? getDefaultSlots('Wizard', Math.max(1, full(cast[0]) + full(cast[1]))) : cast.length ? getDefaultSlots(cast[0].cls, cast[0].level) : []) || [], p = pactSlots(pc);
  if (p) { while (row.length < p.lv) row.push({ max: 0, used: 0 }); row[p.lv - 1].max += p.n; }
  return row.length ? row : null;
}
function pactSlots(pc) { const lv = classLv(pc, 'Warlock'), row = lv && getDefaultSlots('Warlock', lv); return row ? { lv: row.length, n: row[row.length - 1].max } : null; }
// A short rest gives a warlock their pact slots back, and only those
function restPact(pc) { const p = pactSlots(pc), s = p && (pc.spellSlots || []); if (!s) return; if (halves(pc).length < 2) s.forEach(x => { x.used = 0; }); else if (s[p.lv - 1]) s[p.lv - 1].used = Math.max(0, s[p.lv - 1].used - p.n); }
function getDefaultSlots(cls, level) {
  const table = SPELL_SLOT_TABLE[cls];
  if (!table) return null; // no spell slots (Barbarian, Monk)
  const lvlData = table[level - 1];
  if (!lvlData || lvlData.length === 0) return null;
  // Return array of {max, used} per spell level
  return lvlData.map(max => ({ max, used: 0 }));
}
