// ============================================================
// ROAD — something happens on the way. Asked for with the trip (askTrip in time.js) or from the clock menu.
//   say    to read out      dm   what's really going on, only for the DM
//   foe    who it could come to blows with (a key of DELVES), hard 1 to 3, sly: they're hiding
//   job    who the party meets (FOLK_JOBS), story: [what they want, what they hide]
//   at     the map if it's played out: 'draw:road', 'draw:forest', 'place:swamp'...   only: climates it belongs to
// Written by hand. Keep new ones short, with a choice in them and more than one way to go.
// ============================================================
var ROAD = [
  { say: 'A wagon lies on its side across the road. One wheel is still turning. There is nobody to be seen.', dm: 'It hasn\'t been robbed yet. They heard you coming and are waiting in the bushes to see how many you are.', foe: 'bandits', sly: true, at: 'draw:road' },
  { say: 'Someone is coming the other way at a run, looking back over one shoulder.', dm: 'What they\'re running from is about two minutes behind.', job: 'Farmer', story: ['Wants to keep running, and wants you to run too', 'Threw the first stone'], foe: 'giants', at: 'draw:road' },
  { say: 'You smell the campfire before you see it. Meat on a spit, four bedrolls, and nobody home. The meat isn\'t burnt.', dm: 'They went for water, all four of them, and they\'ll be back in the time it takes to eat. They won\'t mind sharing if they\'re asked.', job: 'Hunter', story: ['Wants news from the road ahead', 'They were sent to find somebody who looks a lot like one of you'], at: 'draw:forest' },
  { say: 'The bridge is out. An old hand-drawn sign says there is a ford upstream. A newer one says there isn\'t.', dm: 'There is a ford. The person who wrote the new sign lost somebody there, to something under the water.', foe: 'deep', hard: 2, sly: true, at: 'place:swamp' },
  { say: 'A single goat stands in the middle of the road and will not move. It has a bell, a ribbon and a very bad temper.', dm: 'There\'s a prize for this goat in the next village. The ribbon says so, if anyone gets close enough to read it.', job: 'Child', story: ['Wants the goat back, please', 'Let it out on purpose, because of what happens to prize goats'] },
  { say: 'Two merchants are shouting at each other over a wagon with a broken axle. They both turn to you at the same moment. "You there! You decide!"', dm: 'They own the wagon together. One of them sawed the axle, to be late for a delivery that would have ruined the other.', job: 'Merchant', story: ['Wants you to say the other one is wrong', 'Sawed through the axle to save them both, and can\'t say so'] },
  { say: 'It\'s your last watch, and the birds have stopped.', dm: 'They have circled the camp twice. They want the food or the horses more than a fight, and a big fire might be enough.', foe: 'wild', at: 'draw:forest' },
  { say: 'A stone tower stands a little way from the road. It wasn\'t there on the way out. A lamp burns in the top window.', dm: 'It moves every new moon. The one inside is lonely, and very old, and will trade a true answer for a good story.', job: 'Mage', story: ['Wants a story they\'ve never heard', 'Can\'t leave the tower. Has forgotten why, and is afraid to find out'] },
  { say: 'Soldiers have closed the road. They\'re checking everyone\'s left hand.', dm: 'They\'re looking for someone with a burn in the palm. It\'s the one behind you in the line, who has just put gloves on.', job: 'Guard', story: ['Wants to see everybody\'s left hand and go home', 'Was told what the burn means, and hopes not to find it'] },
  { say: 'You find a boot. A little later, the other one. Then a coat, a belt, a shirt.', dm: 'Freezing people feel hot at the end and undress. The trail ends under a fallen tree, and there is still a heartbeat.', only: ['arctic', 'mountain'], job: 'Scholar', story: ['Wants to go back for the others', 'There were no others. They left alone, against everyone\'s advice'] },
  { say: 'A funeral comes toward you, six people and a coffin. They step aside to let you pass. From inside the coffin comes a very quiet sneeze.', dm: 'Someone is being smuggled out of town. The mourners are bad actors, and one of them is already reaching for a knife.', foe: 'bandits', hard: 1, job: 'Thief', story: ['Wants you to have heard nothing', 'The one in the coffin didn\'t agree to this'], at: 'draw:road' },
  { say: 'The road is covered in frogs. Thousands of them, all going the same way, and it isn\'t your way.', dm: 'They\'re leaving the marsh. Something has moved in, and by tomorrow it will be hungry.', foe: 'vermin', only: ['temperate', 'coast', 'tropical'], at: 'place:swamp' },
  { say: 'A knight sits by the road in full armor, drinking tea. "Nobody passes," says the knight, rather hopefully, "without a duel."', dm: 'Has been here nine days and nobody has said yes. Fights fair, stops at first blood, and carries a letter for the place you\'re going to.', job: 'Noble', story: ['Wants one honest duel', 'Lost the last one on purpose, for money, and somebody died of it'] },
  { say: 'Something enormous has crossed the road here. The trees are down on both sides, in a line as wide as a house.', dm: 'It went by this morning. Anyone who follows the line will find it asleep, and what it carried away beside it.', foe: 'giants', hard: 3, at: 'draw:forest' },
  { say: 'There\'s a table by the road, laid for as many as you are. The soup is hot. There are little cards with your names on them.', dm: 'A fey has taken a liking to the party. Eating is safe. Taking the spoons isn\'t.', job: 'Servant', story: ['Wants you to enjoy the meal and say so out loud', 'If you don\'t, they have to take your place at another table'], only: ['temperate', 'coast', 'tropical'] },
  { say: 'You come to a village at noon. Doors open, bread on the tables, nobody at all. A dog looks at you from a step.', dm: 'They hid when they saw you. The last armed strangers came for the harvest. It takes one kind word, said loudly.', job: 'Priest', story: ['Wants to know who sent you', 'Has promised the next strangers something that isn\'t theirs to give'], at: 'draw:town' },
  { say: 'A rider passes at full gallop, drops a leather tube, and doesn\'t turn round.', dm: 'It wasn\'t dropped by accident. There\'s a sealed letter in it, and whoever is found carrying it will be stopped at the gate.' },
  { say: 'The sea has gone out much too far. There are fish on the sand, and an old ship you could walk to.', dm: 'You have about a quarter of an hour. Then all of it comes back at once.', only: ['coast'], foe: 'undead', at: 'place:ship' },
  { say: 'The dune to your left has a door in it.', dm: 'The wind uncovered it last night, and will cover it again by evening. Somebody locked it from the outside.', only: ['desert'], foe: 'undead', at: 'place:crypt' },
  { say: 'You hear water, and there is a pool with clear green edges. Around it lie bones, all of them pointing the same way: out.', dm: 'The water is good. What lives in the reeds comes out only when somebody has drunk and is slow.', only: ['desert', 'tropical'], foe: 'wild', sly: true, at: 'draw:field' },
  { say: 'High above, something passes in front of the sun. A moment later its shadow reaches you, and goes on, and on.', dm: 'It has eaten today. It turns once, and looks at whoever is wearing the most gold.', only: ['mountain', 'arctic', 'desert'] },
  { say: 'The path goes along the cliff, one behind the other. Halfway, there\'s a bell on a hook, and a sign: RING FIRST.', dm: 'It\'s for whoever comes from the other side, where the path is even narrower. If they don\'t ring, they meet a mule train head on.', only: ['mountain'], job: 'Merchant', story: ['Wants you to walk backwards, since you didn\'t ring', 'The mules carry silver from a mine that\'s officially empty'] },
  { say: 'The vines over the path have been cut, not long ago. After a while the cuts are on your side of the vines, too.', dm: 'You\'re walking in a circle. Somebody in the trees is moving the markers and enjoying it.', only: ['tropical'], foe: 'goblins', sly: true, at: 'draw:forest' },
  { say: 'An old woman sells apples at a crossroads where nobody has gone by all day. "One each," she says. "And one for the one who isn\'t here yet."', dm: 'The spare apple stays fresh for as long as they keep it. It will be wanted, and she wasn\'t guessing.' },
  { say: 'A line of people in grey walks past you without a word. The last one stops and holds out a hood in your size.', dm: 'They walk to a shrine two days off, to be rid of one memory each. It works. They won\'t say that it isn\'t you who chooses.', job: 'Priest', story: ['Wants you to put the hood on', 'Has made this walk before. They only know because it\'s written on their arm'], foe: 'cult', at: 'draw:road' },
  { say: 'A gallows at the crossroads, and someone in it, talking. "Morning. Don\'t suppose one of you has a ladder?"', dm: 'Hanged yesterday for something they really did. The rope hasn\'t noticed. By nightfall it will.', job: 'Thief', story: ['Wants to be cut down', 'The amulet that keeps them talking is what they were hanged for'] },
  { say: 'Rain, all day. In the evening there\'s a barn, dry straw, and a light already burning inside.', dm: 'Three others had the same idea. Two of them are looking for the third, and don\'t know it yet.', job: 'Sailor', story: ['Wants to sleep with their back to the wall', 'Is the one the other two are looking for'], only: ['temperate', 'coast', 'mountain'] },
  { say: 'At a mile stone somebody has scratched your names. Under them, a date. It\'s tomorrow\'s.', dm: 'It\'s an invitation, badly put. A small group of fanatics thinks the party is in a prophecy, and has come to help.', foe: 'cult', hard: 1, job: 'Scholar', story: ['Wants to carry your bags, and to see you do the thing from the prophecy', 'The prophecy doesn\'t end well for you. They haven\'t decided whether to say so'], at: 'draw:road' }
];
var roadOn = true; try { roadOn = localStorage.getItem('dm_road') !== '0'; } catch (e) {}
var _roadNow = null, _roadSeen = [];
function setRoad(on) { roadOn = on; try { localStorage.setItem('dm_road', on ? '1' : '0'); } catch (e) {} }

// Something that fits the country they're in, and that hasn't come up this evening
function roadPick() {
  var land = weatherNow && weatherNow.climate || 'temperate', fit = ROAD.filter(function(r) { return !r.only || r.only.indexOf(land) >= 0; }), fresh = fit.filter(function(r) { return _roadSeen.indexOf(r) < 0; });
  if (!fresh.length) { _roadSeen = []; fresh = fit; }
  var own = fresh.filter(function(r) { return r.only; }), r = own.length && Math.random() < 0.35 ? anyOf(own) : anyOf(fresh); _roadSeen.push(r); return r;
}
function openRoad(name) {
  var r = _roadNow = roadPick(), b = function(js, t, gold) { return '<button class="btn ' + (gold ? 'btn-gold' : 'btn-ghost') + '" onclick="' + js + '">' + t + '</button>'; }; window._roadTo = name || '';
  popup('road-modal', 480, 2500, '<h3>' + (name ? 'On the way to ' + esc(name) : 'On the road') + '</h3><p class="road-say">' + esc(r.say) + '</p><p class="note mt-3"><b>Only you know:</b> ' + esc(r.dm) + '</p>' +
    '<div class="chips mt-3">' + (r.foe && party.length ? b('roadFight()', r.sly || !r.job ? 'Put it on the map' : 'It comes to a fight') : '') + (r.job ? b('roadMeet()', 'Who is it?') : '') + '</div>' +
    '<div class="modal-btns">' + b('shut(\'road-modal\');goOnward()', 'Go on', true) + b('openRoad(_roadTo)', 'Something else') + '</div>', function() {});
}
function roadMeet() { openSomebody(_roadNow.job); somebody.story = _roadNow.story; drawSomebody(); }
// A scene like any other: the table they had is kept, and it stands in Tonight
function roadFight() {
  stayHere();
  var r = _roadNow, level = partyLevel(), hard = r.hard || 2, foes = [], list = delveFoes(DELVES[r.foe], hard, hard > 2 ? level + 2 : Math.max(0.5, level * 0.7), hard > 2);
  list.forEach(function(n) { var f = foes.find(function(x) { return x.name === n; }); if (f) f.count++; else foes.push({ name: n, count: 1 }); });
  var s = readPlan('road'); Object.assign(s, { name: window._roadTo ? 'On the way to ' + window._roadTo : 'On the road', text: r.say, map: r.at || 'draw:road', time: 'day', foes: foes, hide: !!r.sly, say: r.say, notes: r.dm }); if (r.at === 'place:ship' || r.at === 'place:crypt') s.step = 0;
  shut('road-modal'); tonight.list.push(s); sceneGo(s.id);
}
