// ============================================================
// SPELLS WITH WORDS: Augury, Sending, Scrying, a wish. The player writes what they ask, say or make before they cast,
// and it waits in the corner of the DM's screen with what the spell allows and, where it fits, answers to press.
// Shared with the phones: `ask` is the question, `like` an example, `max` the words it may have.
// `dm` is for the DM only, `says` are answers that go back with one press.
// ============================================================
var SPELL_WORDS = {
  'augury': { ask: 'What are you about to do?', like: 'Open the tomb tonight', dm: 'How the next half hour would go. From the second time before a long rest, one in four is a random answer.', says: ['It goes well', 'It goes badly', 'Some good, some bad', 'Nothing special'] },
  'divination': { ask: 'What do you ask? Something within a week', like: 'Will the duke keep his word?', dm: 'A true answer: a short phrase, a rhyme or an omen. From the second time before a long rest, one in four is a random answer.' },
  'commune': { ask: 'Three questions, to answer with yes or no', like: 'Is the heir alive? Is she in the city?', dm: 'Yes, no, or a few words when that would be misleading.' },
  'commune with nature': { ask: 'What do you want to know about the land?', like: 'Is anything undead near here?', dm: 'Up to three facts about the land within 3 miles, or 300 ft underground.' },
  'contact other plane': { ask: 'What do you ask? Up to five questions', like: 'Where is the third key?', dm: 'First an Intelligence save, DC 15. If it fails: 6d6 psychic damage, and out of their mind until a long rest. Then one word for each question.' },
  'speak with dead': { ask: 'What do you ask the dead?', like: 'Who did this to you?', dm: 'Five questions in all. It only knows what it knew alive, and it doesn\'t have to be honest.' },
  'speak with animals': { ask: 'What do you ask, and who?', like: 'I ask the rats who came through here', dm: 'Beasts know what\'s near them and what they saw in the last day.' },
  'speak with plants': { ask: 'What do you ask, and who?', like: 'I ask the old oak who camped here', dm: 'They tell what happened within 30 ft in the last day.' },
  'sending': { ask: 'To whom, and what do you say?', like: 'To Captain Brandt: we found your brother. He is safe.', max: 25, dm: 'They know who it is and can answer right away, in 25 words.' },
  'animal messenger': { ask: 'Who gets it, and what does it say?', like: 'The miller with the red beard: bring rope.', max: 25, dm: 'A day\'s trip: 50 miles if it flies, 25 if it doesn\'t.' },
  'locate object': { ask: 'What are you looking for?', like: 'The silver key we saw on the guard', dm: 'If it\'s within 1,000 ft, they know which way, and if it moves. Lead hides it.' },
  'locate creature': { ask: 'Who are you looking for?', like: 'The guard who ran', dm: 'If they\'re within 1,000 ft, they know which way, and if they move. Running water blocks it.' },
  'locate animals or plants': { ask: 'Which kind are you looking for?', like: 'Horses', dm: 'The nearest within 5 miles: which way and how far.' },
  'find the path': { ask: 'Where do you want to go?', like: 'The abbey on the hill', dm: 'A place they know, on this plane. For a day they know how far it is and which way to turn.' },
  'legend lore': { ask: 'Who, what or where do you want to know about?', like: 'The sword with the broken crown on it', dm: 'What the stories say, if there are any worth telling. The more they know already, the clearer.' },
  'scrying': { ask: 'Who or what place do you want to see?', like: 'The duke\'s steward', dm: 'A person saves with Wisdom: +5 if they only heard of them, -5 if they know them well, and -2 to -10 with something of theirs.' },
  'detect thoughts': { ask: 'Whose thoughts do you read?', like: 'The innkeeper, while I ask about the cellar', dm: 'What\'s on top of their mind. Going deeper takes a Wisdom save, and they notice.' },
  'disguise self': { ask: 'What do you look like now?', like: 'A tired guard with a grey moustache', dm: 'Touching gives it away, and so does an Investigation check against their spell DC.' },
  'alter self': { ask: 'What do you change?', like: 'My face, to look like the steward', dm: 'Another look, gills and fins, or claws for 1d6.' },
  'seeming': { ask: 'Who do you change, and into what?', like: 'All of us, into monks', dm: 'Touching gives it away, and so does an Investigation check against their spell DC.' },
  'minor illusion': { ask: 'What do they see or hear?', like: 'Footsteps behind the door', dm: 'A sound or a still picture, 5 ft at most. Looking closely is an Investigation check against their spell DC.' },
  'silent image': { ask: 'What do they see?', like: 'A wall where the tunnel goes on', dm: 'Up to 15 ft, no sound. Looking closely is an Investigation check against their spell DC.' },
  'major image': { ask: 'What do they see, hear and smell?', like: 'A troll, and it hasn\'t eaten', dm: 'Up to 20 ft. Looking closely is an Investigation check against their spell DC.' },
  'programmed illusion': { ask: 'What do they see, and when does it start?', like: 'A burning library, when someone opens the door', dm: 'Plays for five minutes, then waits ten.' },
  'suggestion': { ask: 'What do you suggest?', like: 'Go home and sleep, you\'ve earned it', dm: 'It has to sound reasonable. Nothing that plainly hurts them.' },
  'mass suggestion': { ask: 'What do you suggest?', like: 'Put the torches down and go home', dm: 'It has to sound reasonable. Nothing that plainly hurts them.' },
  'geas': { ask: 'What do you command?', like: 'Never set foot in this valley again', dm: '5d10 psychic damage when they go against it, once a day.' },
  'dream': { ask: 'To whom, and what do they dream?', like: 'The duke: his brother stands at the door', dm: 'They have to be asleep, and they remember it. A nightmare is a Wisdom save, or no rest and 3d6 psychic damage.' },
  'modify memory': { ask: 'What do they remember now?', like: 'We were never here', dm: 'Ten minutes from the last day. Something silly doesn\'t stick.' },
  'magic mouth': { ask: 'What does it say, and when?', like: 'Turn back! When someone touches the gate', max: 25 },
  'planar ally': { ask: 'What do you ask, and what do you offer?', like: 'Guard this door until dawn. I give you the ruby', dm: 'Minutes cost about 100 gold each, hours 1,000, days 10,000. Less if it likes the cause.' },
  'teleport': { ask: 'Where to?', like: 'The square in front of the castle', dm: 'Roll a d100. The better they know the place, the closer they land.' },
  'plane shift': { ask: 'Where to?', like: 'The City of Brass' },
  'gate': { ask: 'Where does it open, or who do you call by name?', like: 'The Feywild, by the queen\'s lake' },
  'wish': { ask: 'What do you wish for?', like: 'That none of this had happened', dm: 'Any spell up to level 8 just works. Anything else is up to you, hurts them, and one in three never wishes again.' }
};
function wordsFor(name) { return SPELL_WORDS[String(name || '').toLowerCase()] || null; }
function countWords(t) { return String(t || '').trim().split(/\s+/).filter(Boolean).length; }

// ── The DM's side ────────────────────────────────────────────
function hearWords(pc, spell, said) {
  var W = wordsFor(spell.name), text = String(said || '').trim().slice(0, 400); if (!W || !text) return;
  window.whispers = (window.whispers || []).concat({ id: uniqueId(), pcId: pc.id, text: text, spell: spell.name }).slice(-6); drawWhispers(); keepAsking();
}
function whisperCard(x) {
  var W = x.spell && wordsFor(x.spell), b = function(t, go) { return '<button class="btn btn-ghost btn-sm" onclick="' + go + '">' + esc(t) + '</button>'; };
  return '<div class="whisper"><div class="note"><b class="ally name">' + esc(callHero(x.pcId).name) + '</b>' + (x.spell ? ' casts ' + esc(x.spell) : ', only to you') + '</div><p>' + esc(x.text) + '</p>' + (W && W.dm ? '<div class="note" style="margin-bottom:8px;">' + esc(W.dm) + '</div>' : '') +
    '<div class="chips">' + (W && W.says || []).map(function(t, i) { return b(t, 'sayWords(' + x.id + ',' + i + ')'); }).join('') + b(W && W.says ? 'Something else' : 'Answer', 'sendPlayerMessage(' + x.pcId + ',true)') + b('Seen', 'whisperSeen(' + x.pcId + ',' + x.id + ')') + '</div></div>';
}
function sayWords(id, i) {
  var x = (window.whispers || []).find(function(w) { return w.id === id; }), W = x && wordsFor(x.spell); if (!W) return;
  var msg = x.spell + ': ' + W.says[i].charAt(0).toLowerCase() + W.says[i].slice(1); if (!window.pvMessages) window.pvMessages = {};
  window.pvMessages[x.pcId] = window.pvMessages[x.pcId] === msg ? msg + '\u200b' : msg; whisperSeen(x.pcId, id); if (window.cloudSaveNow) window.cloudSaveNow(); showToast('Sent to ' + callHero(x.pcId).name, 'success');
}
