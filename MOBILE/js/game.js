/* Fort Conquer – modern HTML5/Canvas recreation
 * Pure vanilla JS, no build step, runs offline as a PWA.
 */
(function () {
  'use strict';

  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');
  let dbgClientY = null, dbgLane = null;

  // ---------- state ----------
  let state = 'menu';            // menu | playing | lab | paused | over | win
  let W = 0, H = 0, dpr = 1;
  let layout = {};
  let entities = [];
  let tray = [];                 // player cards
  let selectedTray = -1;
  let wave = 0, coins = 0, energy = 0, energyMax = 1;
  let playerFort = { hp: 0, max: 0 };
  let enemyFort = { hp: 0, max: 0 };
  let spawnQueue = [];
  let spawnTimer = 0;
  let labSel = -1;
  let hoverLane = -1;
  let helpFrom = null;
  let lastTime = 0;
  let running = false;
  let hitCd = 0, fortCd = 0;
  const deployStats = [0, 0, 0];

  // ---------- helpers ----------
  const $ = (id) => document.getElementById(id);
  const overlays = ['ovMenu', 'ovHow', 'ovLab', 'ovOver', 'ovWin', 'ovPause'];
  function hideAll() { overlays.forEach((id) => $(id).classList.remove('show')); }
  function show(id) { hideAll(); $(id).classList.add('show'); }

  function lighten(hex) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.min(255, r + 60); g = Math.min(255, g + 60); b = Math.min(255, b + 60);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  let toastTimer = null;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1400);
  }

  // ---------- Fantasy Realms sprite assets (isolated rendering layer) ----------
  // Presentation only: PNG battle sprites replace the procedural circle
  // drawing when the image is loaded. If an image is missing/unloaded the
  // original procedural drawing below is used unchanged, so gameplay,
  // spawning, combat maths and the two-card merge are never affected.
  // Anchor convention: bottom-center of each PNG = ground contact point;
  // sprites face RIGHT and are flipped horizontally for enemies.
  const SPRITE_DEFS = {
    slime:         { src: 'assets/characters/mini_monsters/slime_base.png', atk: 'assets/characters/mini_monsters/slime_attack.png', hMul: 4.2 },
    mushroom:      { src: 'assets/characters/infantry/mushroom_warrior_base.png', atk: 'assets/characters/infantry/mushroom_attack.png', hMul: 4.1 },
    shadow_knight: { src: 'assets/characters/infantry/shadow_knight_base.png', atk: 'assets/characters/infantry/shadow_knight_attack.png', hMul: 4.5 },
    wolf:          { src: 'assets/characters/animals/wolf_base.png', wMul: 7.3,
      walk: ['assets/characters/animals/wolf_walk1.png', 'assets/characters/animals/wolf_walk2.png',
             'assets/characters/animals/wolf_walk3.png', 'assets/characters/animals/wolf_walk4.png'],
      atkSeq: ['assets/characters/animals/wolf_attack1.png', 'assets/characters/animals/wolf_attack2.png',
               'assets/characters/animals/wolf_attack3.png', 'assets/characters/animals/wolf_attack4.png'] },
    giant_robot:   { src: 'assets/characters/infantry/robots/giant_robot_base.png', atk: 'assets/characters/infantry/robots/giant_robot_attack.png', hMul: 4.4 },
    minotaur:      { src: 'assets/characters/infantry/minotaurs/minotaur_base.png', atk: 'assets/characters/infantry/minotaurs/minotaur_attack.png', hMul: 4.3 },
    giant_crab:    { src: 'assets/characters/animals/giant_crabs/giant_crab_base.png', atk: 'assets/characters/animals/giant_crabs/giant_crab_attack.png', wMul: 7.6 },
    orc:           { src: 'assets/characters/infantry/orcs/orc_base.png', atk: 'assets/characters/infantry/orcs/orc_attack.png', hMul: 4.2 },
    ninja:         { src: 'assets/characters/infantry/ninjas/ninja_base.png', atk: 'assets/characters/infantry/ninjas/ninja_attack.png', hMul: 4.4 },
    elven_mage:    { src: 'assets/characters/mages/elven/elven_mage_base.png', atk: 'assets/characters/mages/elven/elven_mage_attack.png', hMul: 4.3 },
    human_mage:    { src: 'assets/characters/mages/human/human_mage_base.png', atk: 'assets/characters/mages/human/human_mage_attack.png', hMul: 4.3 },
    // hybrids: procedural fallback art (mixed creatures have no single sprite)
  };
  const spriteCache = {};
  const attackCache = {};
  const wolfWalkCache = [];
  const wolfAtkCache = [];
  // Wolf pounce timeline (seconds): crouch 0-.14, leap .14-.28,
  // bite .28-.40 (damage lands at .28), landing .40-.58.
  const WOLF_STRIKE_T = 0.28, WOLF_ATK_END = 0.58;
  const WOLF_ATK_TOP = [0.41, 0.45, 0.45, 0.30]; // transparent band above wolf in attack canvases (HP-bar offset)
  (SPRITE_DEFS.wolf.walk || []).forEach((s) => { const im = new Image(); im.src = s; wolfWalkCache.push(im); });
  (SPRITE_DEFS.wolf.atkSeq || []).forEach((s) => { const im = new Image(); im.src = s; wolfAtkCache.push(im); });
  Object.keys(SPRITE_DEFS).forEach((k) => {
    const im = new Image();
    im.src = SPRITE_DEFS[k].src;
    spriteCache[k] = im;
    if (SPRITE_DEFS[k].atk) {
      const am = new Image();
      am.src = SPRITE_DEFS[k].atk;
      attackCache[k] = am;
    }
  });
  const battlefieldImg = new Image();
  battlefieldImg.src = 'assets/environments/battlefield/battlefield_meadow_16x9.png';

  // ---------- animation helpers (visual only; gameplay maths unchanged) ----------
  let animT = 0;
  const sparks = [];
  const projectiles = [];
  function spriteDims(e, def, img) {
    const asp = img.naturalWidth / img.naturalHeight;
    let dw, dh;
    if (def.wMul) { dw = e.r * def.wMul; dh = dw / asp; }
    else { dh = e.r * def.hMul; dw = dh * asp; }
    const maxDh = Math.max(30, layout.laneH ? layout.laneH * 0.95 : 9999);
    if (dh > maxDh) { dh = maxDh; dw = dh * asp; }
    return { dw: dw, dh: dh };
  }
  function visHalf(e) {
    const def = !e.hybrid && SPRITE_DEFS[e.species];
    const img = def && spriteCache[e.species];
    if (def && img && img.complete && img.naturalWidth > 0) return spriteDims(e, def, img).dw * 0.5;
    return e.r;
  }
  function meleeRange(a, b) { return (visHalf(a) + visHalf(b)) * 0.82; }
  function spawnDust(e) {
    if (sparks.length > 160) return;
    sparks.push({ x: e.x - e.facing * e.r * 0.5 + (Math.random() - 0.5) * e.r, y: e.y + e.r * 0.88, vx: -e.facing * (12 + Math.random() * 22), vy: -8 - Math.random() * 18, life: 0.4, max: 0.4, color: '#cbb590', size: 2.2 + Math.random() * 2.2 });
  }
  function spawnImpact(x, y, color) {
    for (let i = 0; i < 8; i++) {
      if (sparks.length > 140) break;
      const ang = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 110;
      const L = 0.32 + Math.random() * 0.22;
      sparks.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 30, life: L, max: L, color: color || '#ffd86b', size: 2 + Math.random() * 2.6 });
    }
  }

  // ---------- wolf frame animation (hero creature: real walk + pounce) ----------
  function isWolf(e) { return e.species === 'wolf' && !e.hybrid; }
  function atFortStop(e) {
    return e.side === 'player'
      ? (enemyFort.hp > 0 && e.x >= layout.playRight - e.r - 2)
      : (playerFort.hp > 0 && e.x <= layout.playLeft + e.r + 2);
  }
  function wolfWalkFrame(e) {
    if (!wolfWalkCache.length) return -1;
    const idx = Math.floor((e.walkPh || 0) / (Math.PI / 2)) % 4;
    const im = wolfWalkCache[idx];
    return (im && im.complete && im.naturalWidth > 0) ? idx : -1;
  }
  // Advance the pounce timeline; onStrike fires at the bite frame
  // (t=0.28s) so damage timing and DPS match the previous model exactly.
  function wolfAttackStep(e, dt, onStrike) {
    const cycle = e.atkRate || 0.8;
    if (e.wolfAtkT === undefined || e.wolfAtkT < 0) {
      e.atkT = (e.atkT || 0) + dt;
      if (e.atkT >= cycle - WOLF_STRIKE_T) { e.wolfAtkT = 0; e.wolfStruck = false; }
      return;
    }
    e.wolfAtkT += dt;
    if (!e.wolfStruck && e.wolfAtkT >= WOLF_STRIKE_T) {
      e.wolfStruck = true;
      e.atkT = 0;
      onStrike();
    }
    if (e.wolfAtkT >= WOLF_ATK_END) e.wolfAtkT = -1;
  }
  function wolfCancelAttack(e) { e.wolfAtkT = -1; e.wolfStruck = false; }

  function updateProjectiles(dt) {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      if (p.target && !p.target.dead) { p.tx = p.target.x; p.ty = p.target.y - p.target.r * 0.35; }
      else if (p.target && p.target.dead) { p.target = null; }
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy) || 1;
      const step = p.speed * dt;
      if (d <= step + 7) {
        if (p.target && !p.target.dead) { p.target.hp -= p.dmg; p.target.hitFlash = 0.12; if (p.target.hp <= 0) p.target.dead = true; }
        else if (p.fort === 'enemy') enemyFort.hp -= p.dmg;
        else if (p.fort === 'player') playerFort.hp -= p.dmg;
        spawnImpact(p.tx, p.ty, p.color);
        projectiles.splice(i, 1);
      } else { p.x += dx / d * step; p.y += dy / d * step; p.vx = dx / d; p.vy = dy / d; }
    }
  }
  function drawProjectiles() {
    for (const p of projectiles) {
      const vx = p.vx || 1, vy = p.vy || 0;
      ctx.globalAlpha = 0.35; ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x - vx * 14, p.y - vy * 14, 5, 0, 7); ctx.fill();
      ctx.globalAlpha = 0.6;
      ctx.beginPath(); ctx.arc(p.x - vx * 7, p.y - vy * 7, 6.5, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, 7); ctx.fill();
    }
  }

  // ---------- geometry ----------
  function resize() {
    // Mobile perf: cap DPR at 2 on small screens (fill-rate), 2.5 on desktop.
    const _scw = Math.min((window.screen && window.screen.width) || 9999, (window.screen && window.screen.height) || 9999);
    dpr = Math.min(window.devicePixelRatio || 1, _scw <= 820 ? 2 : 2.5);
    const r = stage.getBoundingClientRect();
    W = Math.max(320, r.width); H = Math.max(240, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    computeLayout();
  }
  function computeLayout() {
    const fortW = Math.max(38, Math.min(64, W * 0.07));
    const top = 12, bottom = 12;
    const laneH = (H - top - bottom) / 3;
    layout = {
      fortW, top, bottom, laneH,
      laneY: [top + laneH * 0.5, top + laneH * 1.5, top + laneH * 2.5],
      playLeft: fortW,
      playRight: W - fortW,
    };
  }

  // ---------- cards ----------
  function baseCard(species) { return { species, tier: 1, hybrid: false }; }
  function stat(card, key) { return card.hybrid ? card[key] : SPECIES[card.species][key]; }
  function cardStats(card) {
    if (card.hybrid) {
      return { hp: card.hp, atk: card.atk, speed: card.speed, r: card.r, range: card.range, atkRate: card.atkRate || 1, color: card.color, name: card.name, cost: card.cost };
    }
    const s = SPECIES[card.species];
    const m = TIER_MUL[card.tier - 1];
    return {
      hp: Math.round(s.hp * m),
      atk: Math.round(s.atk * m),
      speed: s.speed * (1 + (card.tier - 1) * 0.06),
      r: s.r, range: s.range, atkRate: s.atkRate || 1, color: s.color, name: s.name, cost: s.cost,
    };
  }
  function cardColor(card) { return card.hybrid ? card.color : SPECIES[card.species].color; }
  function cardArtHTML(card, cls) {
    const def = !card.hybrid && SPRITE_DEFS[card.species];
    return def
      ? '<img class="' + cls + '" src="' + def.src + '" alt="">'
      : '<div class="dot" style="background:' + cardColor(card) + '"></div>';
  }

  function renderTray() {
    const wrap = $('tray'); wrap.innerHTML = '';
    tray.forEach((card, i) => {
      const st = cardStats(card);
      const div = document.createElement('div');
      div.className = 'card' + (selectedTray === i ? ' sel' : '');
      div.innerHTML =
        cardArtHTML(card, 'art') +
        '<div class="nm">' + card.name + '</div>' +
        '<div class="stars">' + '★'.repeat(card.tier) + '</div>' +
        '<div class="ct">⚡' + st.cost + '</div>';
      div.addEventListener('click', () => { Sound.init(); selectTray(i); });
      wrap.appendChild(div);
    });
    updateHUD();
  }
  function selectTray(i) {
    selectedTray = (selectedTray === i) ? -1 : i;
    renderTray();
  }

  function renderLab() {
    const wrap = $('labCards'); wrap.innerHTML = '';
    tray.forEach((card, idx) => {
      const st = cardStats(card);
      const div = document.createElement('div');
      div.className = 'labcard' + (labSel === idx ? ' sel' : '');
      div.innerHTML =
        cardArtHTML(card, 'art') +
        '<div class="nm">' + card.name + '</div>' +
        '<div class="stars">' + '★'.repeat(card.tier) + '</div>' +
        '<div class="mini">❤' + st.hp + ' ⚔' + st.atk + '</div>' +
        '<div class="acts"><button data-act="evolve">تکامل</button></div>';
      div.addEventListener('click', () => onLabCard(idx));
      div.querySelector('[data-act=evolve]').addEventListener('click', (e) => { e.stopPropagation(); evolveCard(idx); });
      wrap.appendChild(div);
    });
    $('labCoins').textContent = coins;
    $('labHint').textContent = labSel >= 0
      ? 'کارت انتخاب شده؛ روی خودش بزن برای تکامل یا روی کارت دیگه برای ادغام.'
      : 'روی یه کارت بزن تا انتخاب شه.';
  }
  function onLabCard(idx) {
    if (labSel === -1) labSel = idx;
    else if (labSel === idx) labSel = -1;
    else { fuseCards(labSel, idx); labSel = -1; }
    renderLab();
  }
  function evolveCard(idx) {
    const c = tray[idx];
    if (c.tier >= 3) { toast('قبلاً حداکثر تکامل یافته'); return; }
    const cost = GAME_CONFIG.evolveCost(c.tier);
    if (coins < cost) { toast('سکه کمه برای تکامل'); return; }
    coins -= cost; c.tier++;
    if (c.hybrid) { c.hp = Math.round(c.hp * 1.7); c.atk = Math.round(c.atk * 1.7); }
    Sound.evolve(); renderLab();
  }
  function fuseCards(a, b) {
    const cost = GAME_CONFIG.fuseCost;
    if (coins < cost) { toast('سکه کمه برای ادغام'); return; }
    coins -= cost;
    const hp = Math.round((stat(tray[a], 'hp') + stat(tray[b], 'hp')) * 0.75 + 24);
    const atk = Math.round((stat(tray[a], 'atk') + stat(tray[b], 'atk')) * 0.72 + 8);
    const speed = Math.round((stat(tray[a], 'speed') + stat(tray[b], 'speed')) / 2 * 0.95);
    const r = Math.round((stat(tray[a], 'r') + stat(tray[b], 'r')) / 2);
    const range = Math.round((stat(tray[a], 'range') + stat(tray[b], 'range')) / 2);
    const cost2 = Math.max(stat(tray[a], 'cost'), stat(tray[b], 'cost')) + 1;
    const color = blend(cardColor(tray[a]), cardColor(tray[b]));
    const hybrid = {
      hybrid: true, name: tray[a].name + '·' + tray[b].name, color,
      hp, atk, speed, r, range, atkRate: (stat(tray[a], 'atkRate') + stat(tray[b], 'atkRate')) / 2, cost: cost2, tier: 1,
    };
    const lo = Math.min(a, b), hi = Math.max(a, b);
    tray.splice(hi, 1); tray.splice(lo, 1);
    tray.push(hybrid);
    Sound.fuse(); renderLab();
  }

  // ---------- waves ----------
  function buildSpawnQueue(w) {
    const isBoss = (w % GAME_CONFIG.bossEvery) === 0;
    const allowed = [];
    ENEMY_UNLOCK.forEach((u) => { if (w >= u.wave) allowed.push.apply(allowed, u.species); });
    let budget = ENEMY_BUDGET(w);
    const q = [];
    let t = 0.6;
    if (isBoss) { q.push({ t: 0.8, species: 'shadow_knight', tier: ENEMY_TIER(w), boss: true }); t = 3.0; budget -= 8; }
    let guard = 0;
    while (budget > 1 && guard++ < 200) {
      const pool = allowed.filter((sp) => SPECIES[sp].cost <= budget);
      if (!pool.length) break;
      const sp = pick(pool);
      const tier = Math.min(3, ENEMY_TIER(w) + (Math.random() < 0.18 ? 1 : 0));
      q.push({ t, species: sp, tier });
      budget -= SPECIES[sp].cost;
      t += rand(1.0, 1.8);
    }
    q.sort((a, b) => a.t - b.t);
    return q;
  }

  function startGame() {
    wave = 0; coins = GAME_CONFIG.startCoins;
    energyMax = GAME_CONFIG.energyMax; energy = GAME_CONFIG.energyStart;
    playerFort.max = GAME_CONFIG.playerFortHP; playerFort.hp = playerFort.max;
    enemyFort = { hp: 0, max: 0 };
    entities = []; spawnQueue = []; projectiles.length = 0; sparks.length = 0;
    tray = Object.keys(SPECIES).map(baseCard);
    selectedTray = -1; labSel = -1; helpFrom = null;
    renderTray();
    showLab();
  }
  function showLab() {
    state = 'lab'; labSel = -1;
    renderLab();
    show('ovLab');
    updateHUD();
  }
  function startWave() {
    wave++;
    entities = []; // fresh battlefield each wave (no camping carry-over)
    spawnQueue = buildSpawnQueue(wave);
    spawnTimer = 0;
    const isBoss = (wave % GAME_CONFIG.bossEvery) === 0;
    enemyFort.max = ENEMY_FORT_HP(wave, isBoss);
    enemyFort.hp = enemyFort.max;
    selectedTray = -1;
    state = 'playing';
    hideAll();
    Sound.wave();
    updateHUD();
  }
  function clearWave() {
    coins += GAME_CONFIG.waveClearBase + wave * 3;
    playerFort.hp = Math.min(playerFort.max, playerFort.hp + GAME_CONFIG.fortHealPerWave);
    if (wave >= GAME_CONFIG.maxWave) { win(); return; }
    showLab();
  }

  // ---------- entities ----------
  function mkCreature(side, species, tier, boss) {
    const s = SPECIES[species];
    const m = TIER_MUL[tier - 1];
    let hp = s.hp * m, atk = s.atk * m * GAME_CONFIG.enemyAtkMul, speed = s.speed, r = s.r, range = s.range, color = s.color;
    if (boss) { hp *= 2.3; atk *= 1.45; r *= 1.7; speed *= 0.8; }
    const lane = randi(0, 2);
    const x = side === 'player' ? layout.playLeft + r + 2 : layout.playRight - r - 2;
    return {
      side, species, tier, boss: !!boss, name: s.name, color,
      x, y: layout.laneY[lane], lane,
      hp, maxHp: hp, atk, speed, r, range, atkRate: s.atkRate || 1, atkT: Math.random() * 0.4 * (s.atkRate || 1),
      facing: side === 'player' ? 1 : -1,
      dead: false, hitFlash: 0, engaged: false, spawnT: 0.28, walkPh: Math.random() * 6.28, dustT: 0, atkT: 0, lunge: 0, wolfAtkT: -1, wolfStruck: false, lastWalkFrame: -1,
    };
  }
  function deploy(card, lane) {
    if (state !== 'playing') return;
    const st = cardStats(card);
    if (energy < st.cost) { toast('انرژی کمه!'); return; }
    energy -= st.cost;
    if (lane >= 0 && lane < 3) deployStats[lane]++;
    entities.push({
      side: 'player', species: card.species, name: card.name, color: cardColor(card),
      tier: card.tier, hybrid: card.hybrid,
      x: layout.playLeft + st.r + 2, y: layout.laneY[lane], lane,
      hp: st.hp, maxHp: st.hp, atk: st.atk, speed: st.speed, r: st.r, range: st.range, atkRate: st.atkRate || 1, atkT: Math.random() * 0.4,
      facing: 1, dead: false, hitFlash: 0, engaged: false, spawnT: 0.28, walkPh: Math.random() * 6.28, dustT: 0, atkT: 0, lunge: 0, wolfAtkT: -1, wolfStruck: false, lastWalkFrame: -1,
    });
    Sound.deploy();
  }

  // ---------- update ----------
  function update(dt) {
    energy = Math.min(energyMax, energy + GAME_CONFIG.energyRegen * dt);
    hitCd -= dt; fortCd -= dt;

    if (spawnQueue.length) {
      spawnTimer += dt;
      while (spawnQueue.length && spawnTimer >= spawnQueue[0].t) {
        const s = spawnQueue.shift();
        entities.push(mkCreature('enemy', s.species, s.tier, s.boss));
      }
    }

    combat(dt);
    updateProjectiles(dt);

    for (let i = entities.length - 1; i >= 0; i--) {
      const e = entities[i];
      if (e.dead && !e.dyingPaid) { // death animation starts; reward paid once
        e.dyingPaid = true; e.dying = 0.45;
        if (e.side === 'enemy') coins += e.boss ? GAME_CONFIG.bossCoin : GAME_CONFIG.killCoin;
        spawnImpact(e.x, e.y - e.r * 0.3, e.color);
      }
      if (e.dying !== undefined) {
        e.dying -= dt;
        if (e.dying <= 0) entities.splice(i, 1);
      }
    }

    if (playerFort.hp <= 0) { playerFort.hp = 0; lose(); return; }
    if (enemyFort.hp <= 0 && !entities.some((e) => e.side === 'enemy')) { clearWave(); return; }
  }

  function combat(dt) {
    for (const e of entities) {
      e.engaged = false;
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.lunge > 0) e.lunge = Math.max(0, e.lunge - dt * 2.6);
      if (e.castT > 0) e.castT = Math.max(0, e.castT - dt * 2.9);
      if (e.spawnT > 0) e.spawnT -= dt;
    }
    // per-attacker targeting: every unit stops at its OWN attack range.
    // Mages (150-165) cast from afar, ninja (24) dives in close; damage per
    // hit = atk * cycle, so overall DPS matches the previous continuous model.
    for (const e of entities) {
      if (e.dead) continue;
      const cycle = e.atkRate || 1;
      const ranged = e.range >= 55;
      let target = null, best = 1e9;
      for (const o of entities) {
        if (o === e || o.dead || o.side === e.side || o.lane !== e.lane) continue;
        const d = Math.abs(o.x - e.x);
        if (d < best) { best = d; target = o; }
      }
      if (isWolf(e) && e.wolfAtkT >= 0 && !atFortStop(e) && (!target || best > e.range + visHalf(target) * 0.55)) wolfCancelAttack(e);
      if (target && best <= e.range + visHalf(target) * 0.55) {
        e.engaged = true;
        if (isWolf(e)) {
          wolfAttackStep(e, dt, () => {
            if (target.dead) return;
            target.hp -= e.atk * cycle;
            target.hitFlash = 0.12;
            if (target.hp <= 0) target.dead = true;
            spawnImpact(target.x - e.facing * visHalf(target) * 0.45, target.y - target.r * 0.55, '#7df9ff');
            if (hitCd <= 0) { Sound.hit(); hitCd = 0.18; }
          });
          continue;
        }
        e.atkT = (e.atkT || 0) + dt;
        if (e.atkT >= cycle) {
          e.atkT = 0; e.castT = 1; e.lunge = 1;
          if (ranged) {
            projectiles.push({ x: e.x + e.facing * e.r * 1.1, y: e.y - e.r * 0.55, tx: target.x, ty: target.y - target.r * 0.35, vx: e.facing, vy: 0, speed: e.species === 'slime' ? 250 : (e.species === 'human_mage' ? 430 : 390), dmg: e.atk * cycle, side: e.side, target: target, fort: null, color: e.color });
            spawnImpact(e.x + e.facing * e.r * 1.3, e.y - e.r * 0.6, e.color);
          } else {
            target.hp -= e.atk * cycle;
            target.hitFlash = 0.12;
            if (target.hp <= 0) target.dead = true;
            spawnImpact((e.x + target.x) / 2, target.y - target.r * 0.4, target.color);
            if (hitCd <= 0) { Sound.hit(); hitCd = 0.18; }
          }
        }
        continue;
      }
      if (e.side === 'player') {
        const stopX = layout.playRight - (ranged ? e.range * 0.62 : e.r + 2);
        if (enemyFort.hp > 0 && e.x >= stopX) {
          e.x = stopX; e.engaged = true;
          if (isWolf(e)) {
            wolfAttackStep(e, dt, () => {
              enemyFort.hp -= e.atk * cycle;
              spawnImpact(layout.playRight - 4, e.y - e.r * 0.4, '#ffb27d');
              if (fortCd <= 0) { Sound.fort(); fortCd = 0.2; }
            });
            continue;
          }
          e.atkT = (e.atkT || 0) + dt;
          if (e.atkT >= cycle) {
            e.atkT = 0; e.castT = 1; e.lunge = 1;
            if (ranged) projectiles.push({ x: e.x + e.facing * e.r, y: e.y - e.r * 0.55, tx: layout.playRight, ty: e.y - e.r * 0.4, vx: 1, vy: 0, speed: 400, dmg: e.atk * cycle, side: e.side, target: null, fort: 'enemy', color: e.color });
            else { enemyFort.hp -= e.atk * cycle; spawnImpact(layout.playRight - 4, e.y - e.r * 0.4, '#ffb27d'); if (fortCd <= 0) { Sound.fort(); fortCd = 0.2; } }
          }
          continue;
        }
        e.x += e.speed * dt;
        e.walkPh += dt * e.speed * (isWolf(e) ? 0.125 : 0.11);
        if (isWolf(e)) {
          const wf = Math.floor(e.walkPh / (Math.PI / 2)) % 4;
          if (wf !== e.lastWalkFrame) { if (wf === 0 || wf === 2) spawnDust(e); e.lastWalkFrame = wf; }
        } else { e.dustT -= dt; if (e.dustT <= 0) { e.dustT = 0.17; spawnDust(e); } }
        if (e.x > layout.playRight - e.r) e.x = layout.playRight - e.r;
      } else {
        const stopX = layout.playLeft + (ranged ? e.range * 0.62 : e.r + 2);
        if (playerFort.hp > 0 && e.x <= stopX) {
          e.x = stopX; e.engaged = true;
          if (isWolf(e)) {
            wolfAttackStep(e, dt, () => {
              playerFort.hp -= e.atk * cycle;
              spawnImpact(layout.playLeft + 4, e.y - e.r * 0.4, '#ffb27d');
              if (fortCd <= 0) { Sound.fort(); fortCd = 0.2; }
            });
            continue;
          }
          e.atkT = (e.atkT || 0) + dt;
          if (e.atkT >= cycle) {
            e.atkT = 0; e.castT = 1; e.lunge = 1;
            if (ranged) projectiles.push({ x: e.x + e.facing * e.r, y: e.y - e.r * 0.55, tx: layout.playLeft, ty: e.y - e.r * 0.4, vx: -1, vy: 0, speed: 400, dmg: e.atk * cycle, side: e.side, target: null, fort: 'player', color: e.color });
            else { playerFort.hp -= e.atk * cycle; spawnImpact(layout.playLeft + 4, e.y - e.r * 0.4, '#ffb27d'); if (fortCd <= 0) { Sound.fort(); fortCd = 0.2; } }
          }
          continue;
        }
        e.x -= e.speed * dt;
        e.walkPh += dt * e.speed * (isWolf(e) ? 0.125 : 0.11);
        if (isWolf(e)) {
          const wf = Math.floor(e.walkPh / (Math.PI / 2)) % 4;
          if (wf !== e.lastWalkFrame) { if (wf === 0 || wf === 2) spawnDust(e); e.lastWalkFrame = wf; }
        } else { e.dustT -= dt; if (e.dustT <= 0) { e.dustT = 0.17; spawnDust(e); } }
        if (e.x < layout.playLeft + e.r) e.x = layout.playLeft + e.r;
      }
    }
    // same-side spacing: allies queue up instead of stacking into one blob
    for (let i = 0; i < entities.length; i++) {
      const a = entities[i]; if (a.dead || a.engaged) continue;
      for (let j = i + 1; j < entities.length; j++) {
        const b = entities[j]; if (b.dead || b.engaged) continue;
        if (a.side !== b.side || a.lane !== b.lane) continue;
        const need = (visHalf(a) + visHalf(b)) * 0.78;
        const d = b.x - a.x;
        if (Math.abs(d) < need) {
          const push = (need - Math.abs(d)) / 2 || 1;
          const dir = d >= 0 ? 1 : -1;
          a.x -= dir * push; b.x += dir * push;
          a.x = Math.min(Math.max(a.x, layout.playLeft + a.r), layout.playRight - a.r);
          b.x = Math.min(Math.max(b.x, layout.playLeft + b.r), layout.playRight - b.r);
        }
      }
    }
  }

  // ---------- draw ----------
  function draw() {
    ctx.clearRect(0, 0, W, H);
    drawBackground();
    if (selectedTray >= 0 && state === 'playing' && hoverLane >= 0) drawLaneHint(hoverLane);
    if (playerFort.max > 0) drawFort(true);
    if (enemyFort.max > 0) drawFort(false);
    for (const e of entities) drawCreature(e);
    drawSparks();
    drawProjectiles();
  }
  function drawSparks() {
    for (const p of sparks) {
      const a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a + 0.6, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawBackground() {
    // Fantasy Realms battlefield backdrop (cover-cropped, anchored to the
    // bottom so the painted ground line stays near the lowest lane).
    // Falls through to the original lane stripes until the image exists.
    if (battlefieldImg.complete && battlefieldImg.naturalWidth > 0) {
      const iw = battlefieldImg.naturalWidth, ih = battlefieldImg.naturalHeight;
      const sc = Math.max(W / iw, H / ih);
      const dw = iw * sc, dh = ih * sc;
      ctx.drawImage(battlefieldImg, (W - dw) / 2, H - dh, dw, dh);
      ctx.fillStyle = 'rgba(8,12,24,0.18)';
      ctx.fillRect(0, 0, W, H);
    }
    for (let i = 0; i < 3; i++) {
      const y = layout.top + i * layout.laneH;
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(layout.playLeft, y, layout.playRight - layout.playLeft, layout.laneH);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 2;
    for (let i = 1; i < 3; i++) {
      const y = layout.top + i * layout.laneH;
      ctx.beginPath(); ctx.moveTo(layout.playLeft, y); ctx.lineTo(layout.playRight, y); ctx.stroke();
    }
  }
  function drawLaneHint(lane) {
    const y = layout.top + lane * layout.laneH;
    ctx.fillStyle = 'rgba(255,204,77,0.12)';
    ctx.fillRect(layout.playLeft, y, layout.playRight - layout.playLeft, layout.laneH);
  }
  function drawFort(player) {
    const w = layout.fortW, h = H - 24;
    const x = player ? 0 : W - w;
    const baseY = 12;
    ctx.fillStyle = player ? '#3b6fd4' : '#c23b3b';
    ctx.fillRect(x, baseY, w, h);
    ctx.fillStyle = player ? '#2a52a0' : '#8f2a2a';
    const cr = w / 4;
    for (let i = 0; i < 4; i++) if (i % 2 === 0) ctx.fillRect(x + i * cr, baseY - 8, cr, 10);
    const fx = player ? w - 8 : x + 8;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(fx, baseY - 8); ctx.lineTo(fx, baseY - 28); ctx.stroke();
    ctx.fillStyle = '#ffd86b';
    ctx.beginPath();
    ctx.moveTo(fx, baseY - 28);
    if (player) ctx.lineTo(fx + 16, baseY - 23); else ctx.lineTo(fx - 16, baseY - 23);
    ctx.lineTo(fx, baseY - 18);
    ctx.closePath(); ctx.fill();
    const f = player ? playerFort : enemyFort;
    const fy = baseY - 36;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x, fy, w, 6);
    const frac = Math.max(0, f.hp / f.max);
    ctx.fillStyle = player ? '#5b8def' : '#ff5a5a';
    ctx.fillRect(x, fy, w * frac, 6);
  }
  function drawSpriteCreature(e, def, img) {
    const atkImg = e.castT > 0 && def.atk ? attackCache[e.species] : null;
    let useImg = (atkImg && atkImg.complete && atkImg.naturalWidth > 0) ? atkImg : img;
    // Wolf hero animation: real walk frames while moving; full pounce
    // sequence (crouch -> leap -> bite -> land) while attacking.
    let wolfMod = null;
    if (isWolf(e)) {
      if (e.wolfAtkT >= 0 && wolfAtkCache.length) {
        const t = e.wolfAtkT;
        let fi, lift, pitch, fwd, sq = 1;
        if (t < 0.14) { const k = t / 0.14; fi = 0; lift = 0.01 + 0.02 * k; pitch = 0.04 + 0.05 * k; fwd = -0.03 * k; sq = 1 - 0.05 * k; }
        else if (t < WOLF_STRIKE_T) { const k = (t - 0.14) / 0.14; fi = 1; lift = 0.03 - 0.14 * k; pitch = 0.09 - 0.07 * k; fwd = -0.03 + 0.19 * k; }
        else if (t < 0.40) { const k = (t - WOLF_STRIKE_T) / 0.12; fi = 2; lift = -0.11 + 0.05 * k; pitch = 0.02 + 0.04 * k; fwd = 0.16 + 0.04 * k; }
        else { const k = Math.min(1, (t - 0.40) / 0.18); fi = 3; lift = -0.06 * (1 - k); pitch = 0.06 - 0.03 * k; fwd = 0.20 - 0.16 * k; sq = 0.97 + 0.03 * k; }
        const im = wolfAtkCache[fi];
        if (im && im.complete && im.naturalWidth > 0) { useImg = im; wolfMod = { lift: lift, pitch: pitch, fwd: fwd, sq: sq, top: WOLF_ATK_TOP[fi] }; }
      } else if (!e.engaged && !e.dead) {
        const fi = wolfWalkFrame(e);
        if (fi >= 0) useImg = wolfWalkCache[fi];
      }
    }
    const dims = spriteDims(e, def, useImg);
    const dw = dims.dw, dh = dims.dh;
    const shadowY = e.y + e.r * 0.92;
    let groundY = shadowY;
    const moving = !e.engaged && !e.dead;
    let bobY = 0, tilt = 0, squash = 1;
    if (def.fly) {
      groundY -= dh * 0.34;
      const flap = Math.sin(animT * 9 + e.x * 0.05);
      bobY = flap * dh * 0.045 + (moving ? -Math.abs(Math.sin(e.walkPh || 0)) * dh * 0.03 : 0);
      squash = 1 + flap * 0.05;
      tilt = flap * 0.03;
    } else if (moving) {
      const ph = e.walkPh || 0;
      bobY = -Math.abs(Math.sin(ph)) * Math.min(4.5, dh * 0.08);
      tilt = Math.sin(ph) * 0.055 + 0.035;
      squash = 1 - Math.abs(Math.sin(ph)) * 0.035;
    } else if (!e.dead) {
      squash = 1 + Math.sin(animT * 2.4 + e.x * 0.11) * 0.016;
      tilt = Math.sin(animT * 1.7 + e.x * 0.13) * 0.012;
    }
    // wind-up: pull back as the attack cycle completes
    let offX = 0;
    if (e.engaged && !e.dead && e.atkRate) {
      const prog = (e.atkT || 0) / e.atkRate;
      if (prog > 0.7) offX -= e.facing * dh * 0.055 * ((prog - 0.7) / 0.3);
    }
    // strike: fast forward thrust (attack pose is shown via castT window)
    if (e.lunge > 0) {
      const t = 1 - e.lunge;
      if (t < 0.35) offX += e.facing * 0.20 * dh * (t / 0.35);
      else { const k = (t - 0.35) / 0.65; offX += e.facing * 0.20 * dh * (1 - k) * (1 - k); }
    }
    if (e.castT > 0) tilt += Math.sin(Math.min(1, 1 - e.castT) * Math.PI) * 0.08;
    if (wolfMod) { bobY += wolfMod.lift * dh; tilt = wolfMod.pitch; squash = wolfMod.sq; offX += e.facing * wolfMod.fwd * dh; }
    else if (isWolf(e) && e.engaged && !e.dead) {
      // anticipation: sink nose-down as the pounce is about to start
      const cyc = e.atkRate || 0.8, prog = (e.atkT || 0) / cyc;
      if (prog > 0.6) { const k = Math.min(1, (prog - 0.6) / 0.4); tilt += 0.05 * k; bobY += 2 * k; }
    }
    if (e.hitFlash > 0) offX += (Math.random() - 0.5) * e.hitFlash * 26;
    let pop = 1;
    if (e.spawnT > 0) {
      const pp = Math.min(1, 1 - e.spawnT / 0.28);
      pop = pp < 0.7 ? 0.25 + 0.75 * (pp / 0.7) : 1.12 - 0.12 * ((pp - 0.7) / 0.3);
    }
    const dying = e.dying !== undefined && e.dying >= 0;
    const deathP = dying ? 1 - Math.max(0, e.dying) / 0.45 : 0;
    ctx.save();
    ctx.globalAlpha = 0.28; ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(e.x + offX, shadowY + 2, dw * 0.32 * pop, Math.max(3, dh * 0.07), 0, 0, 7); ctx.fill();
    ctx.globalAlpha = dying ? Math.max(0, 1 - deathP) : 1;
    ctx.translate(e.x + offX, groundY);
    if (e.facing < 0) ctx.scale(-1, 1);
    if (dying) ctx.rotate(-deathP * 1.25);
    else if (tilt) ctx.rotate(tilt);
    ctx.scale(pop, pop * squash);
    if (e.hitFlash > 0) { try { ctx.filter = 'brightness(1.9) saturate(1.15)'; } catch (err) { /* older canvas */ } }
    ctx.drawImage(useImg, -dw / 2, -dh + bobY, dw, dh);
    ctx.restore();
    const topY = groundY - dh * pop * (wolfMod ? (1 - wolfMod.top) : 1) + bobY;
    const bx = e.x + offX;
    if (!e.dead) {
      if (e.tier > 1 && !e.boss) {
        ctx.fillStyle = '#ffcc4d';
        for (let k = 0; k < e.tier; k++) { ctx.beginPath(); ctx.arc(bx - e.r * 0.3 + k * e.r * 0.3, topY - 14, e.r * 0.08, 0, 7); ctx.fill(); }
      }
      if (e.boss) { ctx.fillStyle = '#ffcc4d'; ctx.fillRect(bx - e.r * 0.4, topY - 16, e.r * 0.8, e.r * 0.18); }
      const w = Math.max(e.r * 2, dw * 0.55), hpx = bx - w / 2, hpy = topY - 8;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(hpx, hpy, w, 4);
      const frac = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = e.side === 'player' ? '#5fd86b' : '#ff5a5a';
      ctx.fillRect(hpx, hpy, w * frac, 4);
    }
  }

  function drawCreature(e) {
    // Fantasy Realms PNG sprite path (see SPRITE_DEFS). Falls back to the
    // original procedural drawing below when no sprite is loaded.
    const sDef = !e.hybrid && SPRITE_DEFS[e.species];
    const sImg = sDef && spriteCache[e.species];
    if (sImg && sImg.complete && sImg.naturalWidth > 0) {
      drawSpriteCreature(e, sDef, sImg);
      return;
    }
    const x = e.x, y = e.y, r = e.r;
    ctx.save();
    if (e.dying !== undefined) ctx.globalAlpha = Math.max(0, e.dying / 0.45);
    if (!e.engaged && !e.dead) ctx.translate(0, -Math.abs(Math.sin(e.walkPh || 0)) * 3);
    ctx.globalAlpha = 0.25; ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.85, r * 0.9, r * 0.35, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
    const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
    grad.addColorStop(0, lighten(e.color)); grad.addColorStop(1, e.color);
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = e.side === 'player' ? '#ffffff' : '#3a0d0d';
    ctx.stroke();
    if (e.hitFlash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (e.hitFlash * 4) + ')'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    const ex = e.facing * r * 0.28;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x - ex - r * 0.22, y - r * 0.15, r * 0.2, 0, 7); ctx.arc(x - ex + r * 0.22, y - r * 0.15, r * 0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(x - ex - r * 0.22 + e.facing * r * 0.05, y - r * 0.15, r * 0.1, 0, 7); ctx.arc(x - ex + r * 0.22 + e.facing * r * 0.05, y - r * 0.15, r * 0.1, 0, 7); ctx.fill();
    ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x + e.facing * r * 0.05, y + r * 0.28, r * 0.22, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    if (e.tier > 1 && !e.boss) {
      ctx.fillStyle = '#ffcc4d';
      for (let k = 0; k < e.tier; k++) { ctx.beginPath(); ctx.arc(x - r * 0.3 + k * r * 0.3, y - r * 0.62, r * 0.08, 0, 7); ctx.fill(); }
    }
    if (e.boss) { ctx.fillStyle = '#ffcc4d'; ctx.fillRect(x - r * 0.4, y - r * 1.15, r * 0.8, r * 0.18); }
    const w = r * 2, hpx = x - w / 2, hpy = y - r - 8;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(hpx, hpy, w, 4);
    const frac = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = e.side === 'player' ? '#5fd86b' : '#ff5a5a';
    ctx.fillRect(hpx, hpy, w * frac, 4);
    ctx.restore();
  }

  // ---------- HUD ----------
  function updateHUD() {
    $('hudWave').textContent = wave === 0 ? 1 : wave;
    $('hudCoins').textContent = coins;
    $('energyFill').style.width = (100 * energy / energyMax) + '%';
    if (state === 'playing') {
      const cards = document.querySelectorAll('#tray .card');
      cards.forEach((el, i) => {
        if (i < tray.length) el.classList.toggle('poor', energy < cardStats(tray[i]).cost);
      });
    }
  }

  // ---------- end states ----------
  function score() { return coins + wave * 100; }
  function lose() { state = 'over'; Sound.lose(); $('overText').textContent = 'قلعه‌ت در موج ' + wave + ' سقوط کرد. امتیاز: ' + score(); show('ovOver'); }
  function win() { state = 'win'; Sound.win(); $('winText').textContent = 'همهٔ ' + GAME_CONFIG.maxWave + ' موج رو شکستی! امتیاز: ' + score(); show('ovWin'); }

  // ---------- loop ----------
  function frame(t) {
    if (!running) return;
    const dt = Math.min(0.05, (t - lastTime) / 1000 || 0);
    lastTime = t;
    animT += dt;
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]; p.life -= dt;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt;
    }
    if (state === 'playing') { update(dt); updateHUD(); }
    draw();
    requestAnimationFrame(frame);
  }

  // ---------- input ----------
  function canvasLaneAt(clientY) {
    const r = cv.getBoundingClientRect();
    const y = clientY - r.top;
    if (y < layout.top) return 0;
    if (y > layout.top + 3 * layout.laneH) return 2;
    return Math.min(2, Math.max(0, Math.floor((y - layout.top) / layout.laneH)));
  }
  cv.addEventListener('pointerdown', (ev) => {
    dbgClientY = ev.clientY;
    dbgLane = canvasLaneAt(ev.clientY);
    if (state !== 'playing') return;
    Sound.init();
    if (selectedTray < 0) { toast('اول یه کارت از پایین انتخاب کن'); return; }
    deploy(tray[selectedTray], dbgLane);
  });
  cv.addEventListener('pointermove', (ev) => {
    if (state === 'playing' && selectedTray >= 0) hoverLane = canvasLaneAt(ev.clientY);
  });
  cv.addEventListener('pointerleave', () => { hoverLane = -1; });
  cv.addEventListener('contextmenu', (ev) => ev.preventDefault()); // no long-press menu on touch

  // ---------- buttons ----------
  $('btnPlay').onclick = () => { Sound.init(); startGame(); };
  $('btnHow').onclick = () => { $('ovHow').classList.add('show'); };
  $('btnHelp').onclick = () => {
    if (state === 'playing' || state === 'lab') { helpFrom = state; state = 'paused'; }
    $('ovHow').classList.add('show');
  };
  $('btnHowClose').onclick = () => {
    $('ovHow').classList.remove('show');
    if (helpFrom) {
      const f = helpFrom; helpFrom = null;
      if (f === 'lab') { state = 'lab'; show('ovLab'); } else { state = 'playing'; }
    }
  };
  $('btnStartWave').onclick = () => { Sound.init(); startWave(); };
  $('btnPause').onclick = () => { if (state === 'playing') { state = 'paused'; show('ovPause'); } };
  $('btnResume').onclick = () => { state = 'playing'; hideAll(); };
  $('btnQuit').onclick = () => { state = 'menu'; show('ovMenu'); };
  $('btnRetry').onclick = () => { Sound.init(); startGame(); };
  $('btnWinAgain').onclick = () => { Sound.init(); startGame(); };
  $('btnMenu').onclick = () => { state = 'menu'; show('ovMenu'); };
  $('btnWinMenu').onclick = () => { state = 'menu'; show('ovMenu'); };
  $('btnMute').onclick = () => {
    const m = !Sound.isMuted(); Sound.setMuted(m);
    $('btnMute').textContent = m ? '🔇' : '🔊';
  };

  // ---------- boot ----------
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 80)); // Android rotation settle
  resize();
  running = true;
  requestAnimationFrame(frame);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }

  // debug hook (harmless; handy for headless testing)
  window.__dbg = {
    get state() { return state; }, get wave() { return wave; },
    get pf() { return playerFort; }, get ef() { return enemyFort; },
    get ents() { return entities; }, get coins() { return coins; }, get energy() { return energy; },
    laneOf: function (y) { return canvasLaneAt(y); },
    deployStats: deployStats,
    get dbgY() { return dbgClientY; }, get dbgL() { return dbgLane; },
    get trayCosts() { return tray.map((c) => cardStats(c).cost); },
    get trayTiers() { return tray.map((c) => c.tier); },
    get sel() { return selectedTray; }, get layout() { return layout; },
    get W() { return W; }, get H() { return H; },
    dump() { return entities.map((e) => ({ s: e.side, l: e.lane, x: Math.round(e.x), hp: Math.round(e.hp), eng: e.engaged })); },
  };
})();
