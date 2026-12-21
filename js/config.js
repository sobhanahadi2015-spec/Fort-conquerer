/* Fort Conquer – config & balance
 * Plain globals (no ES modules) so the game also runs from file://.
 */
window.SPECIES = {
  slime:  { name: 'اسلایم', cost: 2, hp: 44,  atk: 9,  speed: 54,  range: 18, r: 14, color: '#7ed957' },
  wolf:   { name: 'گرگ',    cost: 3, hp: 60,  atk: 13, speed: 98,  range: 18, r: 14, color: '#cfcfcf' },
  bat:    { name: 'خفاش',  cost: 3, hp: 38,  atk: 11, speed: 120, range: 16, r: 12, color: '#9b6dff' },
  goblin: { name: 'گوبلین', cost: 4, hp: 100, atk: 17, speed: 68,  range: 20, r: 16, color: '#4caf50' },
  ogre:   { name: 'اُگر',   cost: 5, hp: 180, atk: 24, speed: 45,  range: 22, r: 21, color: '#5b8def' },
  dragon: { name: 'اژدها',  cost: 6, hp: 130, atk: 32, speed: 88,  range: 24, r: 18, color: '#ff5a5a' },
};

// per-tier stat multiplier (index = tier-1)
window.TIER_MUL = [1, 1.75, 2.9];

window.GAME_CONFIG = {
  startCoins: 40,
  energyMax: 16,
  energyRegen: 2.4,       // per second (tuned: parity with late-wave enemy spawn income)
  energyStart: 10,
  playerFortHP: 1300,
  fortHealPerWave: 200,
  killCoin: 2,
  bossCoin: 30,
  waveClearBase: 15,
  evolveCost: function (tier) { return 18 * tier; },   // tier -> cost to reach tier+1
  fuseCost: 25,
  maxWave: 15,            // beat this to "conquer"
  bossEvery: 5,
  enemyAtkMul: 0.75,      // enemies hit softer than player equivalents (tuned: tier-3 parity trap at wave 11+)
};

// which enemy species unlock at which wave
window.ENEMY_UNLOCK = [
  { wave: 1, species: ['slime', 'wolf'] },
  { wave: 3, species: ['bat'] },
  { wave: 5, species: ['goblin'] },
  { wave: 7, species: ['ogre'] },
  { wave: 9, species: ['dragon'] },
];

window.ENEMY_BUDGET = function (wave) { return 18 + wave * 8; };  // tuned down from *11: wave 11+ was unwinnable (tier-3 parity + budget)
window.ENEMY_FORT_HP = function (wave, isBoss) {
  return Math.round((450 + wave * 120 + wave * wave * 9) * (isBoss ? 1.2 : 1));
};
window.ENEMY_TIER = function (wave) { return Math.min(3, 1 + Math.floor((wave - 1) / 5)); };

// friendly helpers
window.clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };
window.rand = function (a, b) { return a + Math.random() * (b - a); };
window.randi = function (a, b) { return Math.floor(rand(a, b + 1)); };
window.pick = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
window.blend = function (c1, c2) {
  const h = function (c) {
    const n = parseInt(c.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const a = h(c1), b = h(c2);
  const m = a.map((v, i) => Math.round((v + b[i]) / 2));
  return '#' + m.map(v => v.toString(16).padStart(2, '0')).join('');
};
