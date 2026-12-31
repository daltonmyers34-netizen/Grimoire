// What the sky can do, by where they are. `say` is what anyone would notice, `rule` what it does to them.
// sky: what the TV shows (rain, storm, snow). not: seasons it never comes in (0 spring, 1 summer, 2 autumn, 3 winter)
var MOON_NAMES = ['New moon', 'Thin new moon', 'Half moon', 'Nearly full moon', 'Full moon', 'Just past full moon', 'Half moon', 'Thin old moon'];
var SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
var WINDY = 'Shots, and listening for anything, have disadvantage. Flying creatures have to land at the end of their turn.', WET = 'Perception by sight has disadvantage, and open flames go out.',
  FREEZING = 'Without warm clothes: a Constitution save every hour, DC 10, or one level of exhaustion.', BAKING = 'Without water: a Constitution save every hour, DC 5 and 1 more each time, or one level of exhaustion.';
var WEATHER_TABLES = {
  temperate: [
    { desc: 'Clear and sunny', temp: [60, 80], say: 'Blue sky, and you can see for miles.', not: [3] },
    { desc: 'Cold and clear', temp: [22, 38], say: 'Frost on the grass, breath in the air.', not: [0, 1, 2] },
    { desc: 'A few clouds', temp: [52, 72], say: 'Good weather for walking.', not: [3] },
    { desc: 'Grey sky', temp: [40, 58], say: 'It looks like rain, but it stays dry.' },
    { desc: 'Light rain', temp: [42, 60], sky: 'rain', say: 'A steady drizzle. The road turns to mud.' },
    { desc: 'Heavy rain', temp: [42, 58], sky: 'rain', say: 'It\'s pouring. You\'re soaked in a minute.', rule: WET },
    { desc: 'Thunderstorm', temp: [50, 68], sky: 'storm', say: 'Lightning, and wind that bends the trees.', rule: WINDY, not: [3] },
    { desc: 'Snow', temp: [18, 32], sky: 'snow', say: 'Thick flakes, and every step leaves a track.', rule: WET, not: [0, 1, 2] }
  ],
  coast: [
    { desc: 'A good wind', temp: [58, 74], say: 'Salt air and full sails.' },
    { desc: 'Sea fog', temp: [48, 60], say: 'You can\'t see the end of the pier.', rule: 'Nobody sees further than 60 ft.' },
    { desc: 'Rain off the sea', temp: [46, 60], sky: 'rain', say: 'It comes in sideways.', rule: WET },
    { desc: 'Storm at sea', temp: [46, 62], sky: 'storm', say: 'Waves over the harbour wall. Nobody is sailing today.', rule: WINDY }
  ],
  mountain: [
    { desc: 'Clear and cold', temp: [28, 48], say: 'You can see twenty miles of peaks.' },
    { desc: 'Hard wind', temp: [24, 42], say: 'It pushes you around on the narrow parts.', rule: WINDY },
    { desc: 'Clouds on the path', temp: [30, 45], say: 'You\'re walking inside them.', rule: 'Nobody sees further than 60 ft.' },
    { desc: 'Snow on the pass', temp: [8, 28], sky: 'snow', say: 'Knee deep, and still coming down.', rule: 'Every step costs double. ' + WET },
    { desc: 'Thunder in the peaks', temp: [32, 48], sky: 'storm', say: 'It rolls from one side of the valley to the other.', rule: WINDY }
  ],
  arctic: [
    { desc: 'Clear and freezing', temp: [-20, 0], say: 'So quiet you hear the ice crack.', rule: FREEZING },
    { desc: 'Snowfall', temp: [-10, 20], sky: 'snow', say: 'White above, white below.', rule: FREEZING + ' Every step costs double.' },
    { desc: 'Blizzard', temp: [-30, -5], sky: 'snow', say: 'You can\'t see the hand in front of your face.', rule: FREEZING + ' ' + WINDY + ' Nobody sees further than 15 ft.' }
  ],
  desert: [
    { desc: 'Burning hot', temp: [100, 118], say: 'The air shakes over the sand.', rule: BAKING },
    { desc: 'Warm and still', temp: [75, 92], say: 'Not a cloud, not a sound.' },
    { desc: 'Sandstorm', temp: [82, 98], say: 'A brown wall comes over the dunes.', rule: WINDY + ' Nobody sees further than 15 ft.' }
  ],
  tropical: [
    { desc: 'Hot and damp', temp: [84, 98], say: 'Your shirt sticks to your back.' },
    { desc: 'A warm shower', temp: [75, 88], sky: 'rain', say: 'It\'s over almost before it starts.' },
    { desc: 'Monsoon', temp: [72, 85], sky: 'rain', say: 'The path is a stream now.', rule: 'Every step costs double. ' + WET }
  ]
};
