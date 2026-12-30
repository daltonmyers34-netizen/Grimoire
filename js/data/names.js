// ============================================================
// NAME DATA & GENERATORS
// ============================================================
const NAME_PARTS = {
  human: {
    male:   ['Aldric','Brennan','Cade','Doren','Fynn','Gareth','Hadley','Ivor','Kael','Lyle','Maren','Nolan','Oryn','Quinn','Rael','Tomas','Vane','Wren','Zane','Edmund','Harald','Leoric','Oswin','Percival','Roland','Severin','Theron','Ulric'],
    female: ['Alara','Brynn','Cara','Elara','Gwen','Isadora','Jana','Kira','Lyra','Mira','Nessa','Petra','Rowan','Sable','Tara','Ursa','Vesna','Willa','Yara','Zara','Aelith','Brienna','Celeste','Daphne','Emara','Fiona','Helena','Ilena','Lireth'],
    last:   ['Ashford','Blackwood','Coldwell','Drake','Ember','Frost','Gale','Holt','Ironside','Lake','Marsh','Nightshade','Oakheart','Pyre','Reed','Storm','Thornwood','Ulrick','Vale','Ward','Cross','Yarrow']
  },
  elf: {
    male:   ['Aelar','Caelum','Dalwyn','Faeron','Galadwen','Heliodor','Jareth','Kael','Laucian','Nailo','Opavin','Raevin','Thalion','Uelindra','Vaelindra','Xanathos','Zylvaris','Aramil','Berrian','Carric','Edhelmir','Galinndan','Ivellios','Mindartis','Paelias','Quarion','Riardon','Soveliss'],
    female: ['Adrie','Briavel','Elariel','Liriel','Maeven','Mialee','Naivara','Quelenna','Sariel','Sylvara','Thiala','Vaenna','Wyllow','Ylva','Zalaveth','Anastrianna','Caelynn','Drusilia','Enna','Felosial','Iefyr','Keyleth','Leshanna','Miyafusei','Naeris','Peregrine','Rhoanne','Shava'],
    last:   ['Amakiir','Brightcloak','Caelamont','Dawnglow','Faernlight','Galanodel','Holimion','Ilphelkiir','Liadon','Meliamne','Nailo','Rowanmantle','Siannodel','Taurentius','Xiloscient','Yeshyrir']
  },
  dwarf: {
    male:   ['Adrik','Baern','Darrak','Eberk','Fargrim','Gardain','Harbek','Kildrak','Morgran','Orsik','Oskar','Rangrim','Rurik','Taklinn','Thordin','Tordek','Ulfgar','Veit','Brottor','Bromm','Dolgrin','Gromnir','Hulfgar','Nordak','Thordak'],
    female: ['Ilde','Kathra','Kristryd','Mardred','Riswynn','Sannl','Torbera','Vistra','Gurdis','Liftrasa','Bardryn','Diesa','Eldeth','Finellen','Gunnloda','Hlin','Katra','Liwyl','Nora','Ruqonel','Shawna','Tithmel'],
    last:   ['Balderk','Dankil','Gorunn','Holderhek','Loderr','Lutgehr','Rumnaheim','Strakeln','Torunn','Ungart','Brawnanvil','Fireforge','Frostbeard','Hammerfall','Battlehammer','Ironfist','Shieldbreaker','Stoneshaper','Stormaxe']
  },
  halfling: {
    male:   ['Andry','Beau','Cade','Eldon','Garret','Lyle','Merric','Osborn','Roscoe','Wellby','Alain','Corrin','Dannad','Errich','Finnan','Harol','Lyle','Milo','Perrin','Reed','Wendel'],
    female: ['Callie','Kithri','Lavinia','Lidda','Nedda','Jessamine','Vani','Portia','Amaryllis','Chenna','Cora','Euphemia','Jillian','Lila','Mereille','Paela','Seraphina','Shaena','Trym','Winta'],
    last:   ['Brushgather','Goodbarrel','Greenbottle','High-hill','Hilltopple','Leagallow','Quarrypeak','Sandybanks','Tossaway','Underbough','Warmwater','Woolbridge']
  },
  tiefling: {
    male:   ['Akmenos','Amnon','Barakas','Damakos','Ekemon','Iados','Kairon','Leucis','Melech','Mortlach','Pelaios','Skamos','Therai','Zagernath','Xaran','Zovath','Crius','Pheleus','Riven','Thymos'],
    female: ['Akta','Bryseis','Criella','Damaia','Ea','Kallista','Lerissa','Makaria','Nemeia','Orianna','Phelaia','Rieta','Talanthe','Ulkira','Vivex','Zelaia','Chana','Farideh','Havilar','Lorcan'],
    last:   ['Art','Carrion','Chant','Craft','Death','Despair','Doom','Fate','Fear','Glory','Hope','Mourn','Pyre','Ruin','Scorn','Storm','Torment','Valor','Vengeance','Vice','Virtue','Void','Zeal']
  },
  orc: {
    male:   ['Grom','Thrall','Garrosh','Orgrim','Durotan','Kilrogg','Fenris','Grummsh','Nazgrel','Rend','Maim','Varok','Kargath','Tagar','Ulfgar','Grun','Hakkar','Morg','Ragash','Skullcleave','Throgg','Zug'],
    female: ['Baggi','Emen','Engong','Kansif','Myev','Neega','Ovak','Ownka','Shautha','Sutha','Vola','Volen','Yevelda','Zutha','Denda','Grula','Hegga','Keth','Nulara','Ovak'],
    last:   ['Bloodfist','Darkspear','Doomhammer','Frostwolf','Hellscream','Ironforge','Necksnapper','Skullcrusher','Warcry','Warsong','Blacktooth','Bonechewer','Dragonmaw','Thunderlord']
  },
  gnome: {
    male:   ['Alston','Alvyn','Boddynock','Brocc','Burgell','Dimble','Eldon','Erky','Fonkin','Frug','Gerbo','Gimble','Glim','Jebeddo','Kellen','Namfoodle','Orryn','Roondar','Seebo','Sindri','Warryn','Zook'],
    female: ['Bimpnottin','Breena','Caramip','Carlin','Donella','Duvamil','Ella','Ellyjobell','Ellywick','Lilli','Loopmottin','Lorilla','Mardnab','Nissa','Nyx','Oda','Orla','Roywyn','Shamil','Tana','Waywocket','Zanna'],
    last:   ['Beren','Daergel','Folkor','Garrick','Nackle','Murnig','Ningel','Raulnor','Scheppen','Timbers','Turen']
  },
  dragonborn: {
    male:   ['Arjhan','Balasar','Bharash','Donaar','Ghesh','Heskan','Kriv','Medrash','Mehen','Nadarr','Pandjed','Patrin','Rhogar','Shamash','Shedinn','Tarhun','Torinn'],
    female: ['Akra','Biri','Daar','Farideh','Harann','Havilar','Jheri','Kava','Korinn','Mishann','Nala','Perra','Raiann','Sora','Surina','Thava','Uadjit'],
    last:   ['Daardendrian','Delmirev','Fenkenkabradon','Kepeshkmolik','Kerrhylon','Myastan','Nemmonis','Norixius','Prexijandilin','Shestendeliath','Yarjerit']
  },
  aasimar: {
    male:   ['Adrie','Anomen','Edalar','Faenor','Heilig','Ilmar','Jaryn','Lheris','Oghren','Pelio','Respen','Toras','Uriah','Veladiel'],
    female: ['Celestine','Dawnbringer','Gloriel','Ilmara','Kira','Muriel','Nairi','Seraphina','Tora','Wren','Xandria','Yariel','Zea','Aeryn','Brielle'],
    last:   ['Brightmantle','Celestar','Dawnfire','Goldenwing','Holyhammer','Lightborn','Morningstar','Oathkeeper','Radiantblade','Silvercloak','Truelight']
  },
  yuan_ti: {
    male:   ['Sseth','Zehir','Merrshaulk','Thessalar','Sythiss','Zaltys','Vaerix','Xerindas'],
    female: ['Varae','Sibyl','Ssevaari','Yasstri','Zassath','Ssava','Vireth','Xaviress'],
    last:   ["of the Fang","the Malison","Pureblooded","Sseth-Touched","of Seven Fangs","Viper-Crowned","the Coiled"]
  }
};

function generateRandomName(race, customType, gender) {
  if (customType) return generateCreatureName(customType);
  const allRaces = Object.keys(NAME_PARTS);
  race = (race && race !== 'random') ? race : allRaces[Math.floor(Math.random()*5)];
  const parts = NAME_PARTS[race] || NAME_PARTS.human;

  // Pick first name based on gender
  let firstPool;
  if (gender === 'male' && parts.male)        firstPool = parts.male;
  else if (gender === 'female' && parts.female) firstPool = parts.female;
  else if (parts.male && parts.female)
    firstPool = Math.random() < 0.5 ? parts.male : parts.female;
  else firstPool = parts.first || parts.male || parts.female || ['Unknown'];

  const first = firstPool[Math.floor(Math.random()*firstPool.length)];
  const last  = parts.last[Math.floor(Math.random()*parts.last.length)];
  return first + ' ' + last;
}

function generateCreatureName(type) {
  const key = (type||'').toLowerCase().replace(/[^a-z]/g,'');
  const pools = {
    naga:      {v:['aa','ii','uu','ae','ei','ia'],c:['ss','sh','zz','kh','th','v','n','r'],p:['CVCV','VCVC','CVVCV']},
    dragon:    {v:['ar','or','ur','ix','ax'],c:['dr','kr','vr','thr','gr','xr','zr'],p:['CVCV','CVCVC','CVVCV']},
    demon:     {v:['az','oz','ix','ux','ek'],c:['g','k','z','x','gh','kh','tz'],p:['CVCVC','VCVCV','CVVCVC']},
    fey:       {v:['ae','ei','ia','iu','eo'],c:['l','r','n','s','f','v','ly','ny'],p:['VCVCV','CVCVC','VCVC']},
    undead:    {v:['a','e','i','o'],c:['m','r','th','sh','sk','kh','gr'],p:['CVCVC','VCVC','CVCV']},
    beholder:  {v:['az','ix','or','uu'],c:['xar','gaz','kth','bzz','rr'],p:['CVCVC','VCVC']},
    illithid:  {v:['il','ul','er','in'],c:['th','gr','mn','xl','zr','ng'],p:['VCVCV','CVCVC','VCVC']},
    kobold:    {v:['ik','ak','ok','uk'],c:['kr','sk','tz','xt','kk'],p:['CVCV','CVCVC']},
    githyanki: {v:['ith','ath','ur','ar'],c:['zr','kh','gh','th','mr'],p:['CVCVC','CVVCV','VCVC']},
    celestial: {v:['ia','ae','eu','ei'],c:['l','r','s','th','v','f','m'],p:['VCVCV','CVCVCV','VCVC']},
  };
  const pool = pools[key] || {
    v:['a','e','i','o','u','aa','ee'],
    c:['r','n','s','k','z','th','sh','kh','gr','vr'],
    p:['CVCVC','VCVCV','CVCV','CVVCV']
  };
  const pat = pool.p[Math.floor(Math.random()*pool.p.length)];
  const name = pat.split('').map(ch => {
    if(ch==='C') return pool.c[Math.floor(Math.random()*pool.c.length)];
    if(ch==='V') return pool.v[Math.floor(Math.random()*pool.v.length)];
    return ch;
  }).join('');
  return name.charAt(0).toUpperCase() + name.slice(1);
}


function refreshNamePanel() {
  // Show/hide custom input based on race selection
  const raceEl = document.getElementById('namegen-race');
  const customRow = document.getElementById('namegen-custom-row');
  if (!raceEl) return;
  if (customRow) customRow.style.display = raceEl.value === 'other' ? 'block' : 'none';
}

function rollOneName() {
  const race = document.getElementById('namegen-race').value, custom = document.getElementById('namegen-custom-type').value.trim();
  const own = race === 'other';
  document.getElementById('namegen-result-name').textContent = generateRandomName(own || race === 'random' ? null : race, own ? custom || 'other' : null, document.getElementById('namegen-gender').value);
}
function useRolledName() {
  const name = document.getElementById('namegen-result-name').textContent, race = document.getElementById('namegen-race');
  showAddNPC();
  document.getElementById('anpc-name').value = name;
  if (race.value !== 'random' && race.value !== 'other') document.getElementById('anpc-race').value = race.selectedOptions[0].textContent;
  document.getElementById('anpc-role').focus();
}

