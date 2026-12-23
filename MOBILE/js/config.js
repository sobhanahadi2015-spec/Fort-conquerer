/* Fort Conquer – config & balance
 * Plain globals (no ES modules) so the game also runs from file://.
 */
window.SPECIES = {
  slime:         { name: 'اسلایم',       cost: 2, hp: 44,  atk: 9,  speed: 54,  range: 60,  atkRate: 1.1,  r: 14, color: '#7ed957' },
  wolf:          { name: 'گرگ',          cost: 3, hp: 60,  atk: 13, speed: 98,  range: 32,  atkRate: 0.8,  r: 14, color: '#cfcfcf' },
  mushroom:      { name: 'قارچ جنگجو',   cost: 4, hp: 100, atk: 17, speed: 68,  range: 30,  atkRate: 1.0,  r: 16, color: '#4caf50' },
  shadow_knight: { name: 'شوالیه سایه',  cost: 5, hp: 180, atk: 24, speed: 45,  range: 50,  atkRate: 1.35, r: 21, color: '#5b8def' },
  ninja:         { name: 'نینجا',        cost: 3, hp: 42,  atk: 12, speed: 118, range: 24,  atkRate: 0.55, r: 13, color: '#6a7bd8' },
  orc:           { name: 'اورک',         cost: 4, hp: 108, atk: 19, speed: 64,  range: 36,  atkRate: 1.0,  r: 16, color: '#6aa84f' },
  giant_crab:    { name: 'خرچنگ غول',    cost: 4, hp: 96,  atk: 15, speed: 60,  range: 46,  atkRate: 1.15, r: 17, color: '#d96c4f' },
  minotaur:      { name: 'مینوتور',      cost: 5, hp: 142, atk: 26, speed: 56,  range: 42,  atkRate: 1.25, r: 19, color: '#c17b4a' },
  elven_mage:    { name: 'جادوگر الف',   cost: 4, hp: 56,  atk: 17, speed: 74,  range: 150, atkRate: 1.2,  r: 14, color: '#4fd1c5' },
  human_mage:    { name: 'جادوگر انسان', cost: 5, hp: 72,  atk: 19, speed: 68,  range: 165, atkRate: 1.25, r: 15, color: '#8a6fd6' },
  giant_robot:   { name: 'ربات غول',     cost: 6, hp: 155, atk: 30, speed: 68,  range: 54,  atkRate: 1.3,  r: 20, color: '#b08968' },
};

// per-tier stat multiplier (index = tier-1)
window.TIER_MUL = [1, 1.75, 2.9];

window.GAME_CONFIG = {
  startCoins: 40,
  energyMax: 16,
  energyRegen: 1.6,       // per second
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
  enemyAtkMul: 0.85,      // enemies hit a bit softer than player equivalents
};

// which enemy species unlock at which wave
window.ENEMY_UNLOCK = [
  { wave: 1, species: ['slime', 'wolf'] },
  { wave: 3, species: ['ninja'] },
  { wave: 5, species: ['mushroom'] },
  { wave: 7, species: ['orc', 'shadow_knight'] },
  { wave: 9, species: ['minotaur'] },
  { wave: 11, species: ['giant_crab', 'elven_mage'] },
  { wave: 13, species: ['human_mage', 'giant_robot'] },
];

window.ENEMY_BUDGET = function (wave) { return 18 + wave * 11; };
window.ENEMY_FORT_HP = function (wave, isBoss) {
  return Math.round((450 + wave * 120 + wave * wave * 9) * (isBoss ? 1.35 : 1));
};
window.ENEMY_TIER = function (wave) { return Math.min(3, 1 + Math.floor((wave - 1) / 5)); };

// Fantasy Realms Phase 2: canonical six-element sprite registry (data only).
// Elements: HYDRO, ELECTRO, PYRO, CRYO, GEO, LIGHT, ANEMO. Base form = neutral ref.
// Elemental forms are produced per creature; gameplay currently renders the
// approved base forms (see SPRITE_DEFS in game.js). No merge/combat logic
// consumes this table yet - it is the asset foundation for the element phase.
// Missing entries = forms scheduled in upcoming generation rounds.
window.ELEMENT_SPRITES = {
  slime: { hydro: 'assets/characters/mini_monsters/slime_hydro.png', electro: 'assets/characters/mini_monsters/slime_electro.png', pyro: 'assets/characters/mini_monsters/slime_pyro.png', cryo: 'assets/characters/mini_monsters/slime_cryo.png', geo: 'assets/characters/mini_monsters/slime_geo.png', light: 'assets/characters/mini_monsters/slime_light.png', anemo: 'assets/characters/mini_monsters/slime_anemo.png' },
  wolf: { hydro: 'assets/characters/animals/wolf_hydro.png', electro: 'assets/characters/animals/wolf_electro.png', pyro: 'assets/characters/animals/wolf_pyro.png', cryo: 'assets/characters/animals/wolf_cryo.png', geo: 'assets/characters/animals/wolf_geo.png', light: 'assets/characters/animals/wolf_light.png', anemo: 'assets/characters/animals/wolf_anemo.png' },
  shadow_knight: { hydro: 'assets/characters/infantry/shadow_knight_hydro.png', electro: 'assets/characters/infantry/shadow_knight_electro.png', pyro: 'assets/characters/infantry/shadow_knight_pyro.png', cryo: 'assets/characters/infantry/shadow_knight_cryo.png', geo: 'assets/characters/infantry/shadow_knight_geo.png', light: 'assets/characters/infantry/shadow_knight_light.png', anemo: 'assets/characters/infantry/shadow_knight_anemo.png' },
  mushroom: { hydro: 'assets/characters/infantry/mushroom_hydro.png', electro: 'assets/characters/infantry/mushroom_electro.png', pyro: 'assets/characters/infantry/mushroom_pyro.png', cryo: 'assets/characters/infantry/mushroom_cryo.png', geo: 'assets/characters/infantry/mushroom_geo.png', light: 'assets/characters/infantry/mushroom_light.png', anemo: 'assets/characters/infantry/mushroom_anemo.png' },
  giant_robot: { hydro: 'assets/characters/infantry/robots/giant_robot_hydro.png', electro: 'assets/characters/infantry/robots/giant_robot_electro.png', pyro: 'assets/characters/infantry/robots/giant_robot_pyro.png', cryo: 'assets/characters/infantry/robots/giant_robot_cryo.png', geo: 'assets/characters/infantry/robots/giant_robot_geo.png', light: 'assets/characters/infantry/robots/giant_robot_light.png', anemo: 'assets/characters/infantry/robots/giant_robot_anemo.png' },
  minotaur: { hydro: 'assets/characters/infantry/minotaurs/minotaur_hydro.png', electro: 'assets/characters/infantry/minotaurs/minotaur_electro.png', pyro: 'assets/characters/infantry/minotaurs/minotaur_pyro.png', cryo: 'assets/characters/infantry/minotaurs/minotaur_cryo.png', geo: 'assets/characters/infantry/minotaurs/minotaur_geo.png', light: 'assets/characters/infantry/minotaurs/minotaur_light.png', anemo: 'assets/characters/infantry/minotaurs/minotaur_anemo.png' },
  giant_crab: { hydro: 'assets/characters/animals/giant_crabs/giant_crab_hydro.png', electro: 'assets/characters/animals/giant_crabs/giant_crab_electro.png', pyro: 'assets/characters/animals/giant_crabs/giant_crab_pyro.png', cryo: 'assets/characters/animals/giant_crabs/giant_crab_cryo.png', geo: 'assets/characters/animals/giant_crabs/giant_crab_geo.png', light: 'assets/characters/animals/giant_crabs/giant_crab_light.png', anemo: 'assets/characters/animals/giant_crabs/giant_crab_anemo.png' },
  orc: { hydro: 'assets/characters/infantry/orcs/orc_hydro.png', electro: 'assets/characters/infantry/orcs/orc_electro.png', pyro: 'assets/characters/infantry/orcs/orc_pyro.png', cryo: 'assets/characters/infantry/orcs/orc_cryo.png', geo: 'assets/characters/infantry/orcs/orc_geo.png', light: 'assets/characters/infantry/orcs/orc_light.png', anemo: 'assets/characters/infantry/orcs/orc_anemo.png' },
  ninja: { hydro: 'assets/characters/infantry/ninjas/ninja_hydro.png', electro: 'assets/characters/infantry/ninjas/ninja_electro.png', pyro: 'assets/characters/infantry/ninjas/ninja_pyro.png', cryo: 'assets/characters/infantry/ninjas/ninja_cryo.png', geo: 'assets/characters/infantry/ninjas/ninja_geo.png', light: 'assets/characters/infantry/ninjas/ninja_light.png', anemo: 'assets/characters/infantry/ninjas/ninja_anemo.png' },
  elven_mage: { hydro: 'assets/characters/mages/elven/elven_mage_hydro.png', electro: 'assets/characters/mages/elven/elven_mage_electro.png', pyro: 'assets/characters/mages/elven/elven_mage_pyro.png', cryo: 'assets/characters/mages/elven/elven_mage_cryo.png', geo: 'assets/characters/mages/elven/elven_mage_geo.png', light: 'assets/characters/mages/elven/elven_mage_light.png', anemo: 'assets/characters/mages/elven/elven_mage_anemo.png' },
  human_mage: { hydro: 'assets/characters/mages/human/human_mage_hydro.png', electro: 'assets/characters/mages/human/human_mage_electro.png', pyro: 'assets/characters/mages/human/human_mage_pyro.png', cryo: 'assets/characters/mages/human/human_mage_cryo.png', geo: 'assets/characters/mages/human/human_mage_geo.png', light: 'assets/characters/mages/human/human_mage_light.png', anemo: 'assets/characters/mages/human/human_mage_anemo.png' },
  // legacy mushroom_nature/shadow are archived, non-playable
};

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
