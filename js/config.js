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
  { wave: 3, species: ['bat'] },
  { wave: 5, species: ['goblin'] },
  { wave: 7, species: ['ogre'] },
  { wave: 9, species: ['dragon'] },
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
