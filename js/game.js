/* Fort Conquer – Windows desktop edition (Electron / browser)
 * Canvas battlefield with procedural creature artwork (js/sprites.js).
 * Balance/combat rules are unchanged from the tested web recreation:
 * 3 lanes, energy-based card summoning, auto-walking melee creatures,
 * lab evolution & fusion between waves, boss every 5 waves, 15 waves.
 * Controls: mouse (click card, click lane) + keyboard (1-6, arrows, space).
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
  let fortLvl = 0;
  let spawnQueue = [];
  let spawnTimer = 0;
  let labSel = -1;
  let hoverLane = -1;
  let aimLane = 1;
  let helpFrom = null;
  let lastTime = 0;
  let running = false;
  let hitCd = 0, fortCd = 0;
  let speedMul = 1;
  let bgTime = 0;
  let bgSeedData = null;         // mountains/speckles/clouds (rebuilt on resize)
  const deployStats = [0, 0, 0];
  const SPEEDS = [1, 2, 3];
  let speedIdx = 0;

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
  function rng32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  let toastTimer = null;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1400);
  }

  // ---------- geometry / background scenery data ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const r = stage.getBoundingClientRect();
    W = Math.max(320, r.width); H = Math.max(240, r.height);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    computeLayout();
    buildScenery();
  }
  function computeLayout() {
    const fortW = Math.max(38, Math.min(64, W * 0.07));
    const top = Math.round(H * 0.34), bottom = 10;
    const laneH = (H - top - bottom) / 3;
    layout = {
      fortW, top, bottom, laneH,
      laneY: [top + laneH * 0.5, top + laneH * 1.5, top + laneH * 2.5],
      playLeft: fortW,
      playRight: W - fortW,
    };
  }
  function buildScenery() {
    const rnd = rng32(1337);
    const ridge = function (n, base, amp) {
      const pts = [];
      for (let i = 0; i <= n; i++) pts.push({ x: (i / n) * W, y: base + (rnd() - 0.5) * amp - (rnd() < 0.3 ? amp * 0.45 : 0) });
      return pts;
    };
    const speckles = [];
    for (let i = 0; i < 160; i++) {
      speckles.push({ x: rnd() * W, y: layout.top + rnd() * (H - layout.top - 6), r: 1 + rnd() * 2.2, a: 0.05 + rnd() * 0.12, dark: rnd() < 0.6 });
    }
    const clouds = [];
    for (let i = 0; i < 6; i++) clouds.push({ f: rnd(), y: 14 + rnd() * H * 0.16, s: 0.6 + rnd() * 0.9, v: 0.006 + rnd() * 0.012 });
    bgSeedData = {
      ridgeFar: ridge(9, H * 0.3, H * 0.05),
      ridgeNear: ridge(11, H * 0.345, H * 0.035),
      speckles: speckles, clouds: clouds,
    };
  }

  // ---------- cards ----------
  function baseCard(species) { return { species, tier: 1, hybrid: false }; }
  function stat(card, key) { return card.hybrid ? card[key] : SPECIES[card.species][key]; }
  function cardStats(card) {
    if (card.hybrid) {
      return { hp: card.hp, atk: card.atk, speed: card.speed, r: card.r, range: card.range, color: card.color, name: card.name, cost: card.cost };
    }
    const s = SPECIES[card.species];
    const m = TIER_MUL[card.tier - 1];
    return {
      hp: Math.round(s.hp * m),
      atk: Math.round(s.atk * m),
      speed: s.speed * (1 + (card.tier - 1) * 0.06),
      r: s.r, range: s.range, color: s.color, name: s.name, cost: s.cost,
    };
  }
  function cardColor(card) { return card.hybrid ? card.color : SPECIES[card.species].color; }
  function cardSpec(card) {
    return {
      species: card.species, species2: card.species2 || null, hybrid: !!card.hybrid,
      tier: card.tier, color: cardColor(card),
    };
  }
  function drawPortraitInto(parentEl, card) {
    const c = document.createElement('canvas');
    c.className = 'pcv'; c.width = 96; c.height = 64;
    parentEl.appendChild(c);
    try { SpriteArt.portrait(c, cardSpec(card)); } catch (e) {}
  }

  function renderTray() {
    const wrap = $('tray'); wrap.innerHTML = '';
    tray.forEach((card, i) => {
      const st = cardStats(card);
      const div = document.createElement('div');
      div.className = 'card' + (selectedTray === i ? ' sel' : '');
      div.innerHTML =
        '<div class="keyhint">' + (i + 1) + '</div>' +
        '<div class="stars">' + '★'.repeat(card.tier) + '</div>' +
        '<div class="nm">' + card.name + '</div>' +
        '<div class="ct">⚡' + st.cost + '</div>';
      drawPortraitInto(div, card);
      div.addEventListener('click', () => { Sound.init(); selectTray(i); });
      wrap.appendChild(div);
    });
    stage.classList.toggle('armed', selectedTray >= 0);
    updateHUD();
  }
  function selectTray(i) {
    selectedTray = (selectedTray === i) ? -1 : i;
    renderTray();
  }

  function fortUpgradeCost() { return 40 + fortLvl * 25; }
  function renderLab() {
    const wrap = $('labCards'); wrap.innerHTML = '';
    tray.forEach((card, idx) => {
      const st = cardStats(card);
      const div = document.createElement('div');
      div.className = 'labcard' + (labSel === idx ? ' sel' : '');
      div.innerHTML =
        '<div class="stars">' + '★'.repeat(card.tier) + '</div>' +
        '<div class="nm">' + card.name + '</div>' +
        '<div class="mini">❤' + st.hp + ' ⚔' + st.atk + ' ⚡' + st.cost + '</div>' +
        '<div class="acts"><button data-act="evolve">تکامل</button></div>';
      drawPortraitInto(div, card);
      div.addEventListener('click', () => onLabCard(idx));
      div.querySelector('[data-act=evolve]').addEventListener('click', (e) => { e.stopPropagation(); evolveCard(idx); });
      wrap.appendChild(div);
    });
    $('labCoins').textContent = coins;
    $('labHint').textContent = labSel >= 0
      ? 'کارت انتخاب شده؛ روی خودش بزن برای تکامل یا روی کارت دیگه برای ادغام.'
      : 'روی یه کارت بزن تا انتخاب شه.';
    const fu = $('btnFortUp');
    if (fu) {
      const cost = fortUpgradeCost();
      fu.textContent = '🏰 تقویت قلعه (سطح ' + fortLvl + ' ← ' + (fortLvl + 1) + ') — ' + cost + ' سکه';
      fu.disabled = coins < cost;
      fu.classList.toggle('poor', coins < cost);
    }
    const fh = $('fortHpLabel');
    if (fh) fh.textContent = 'جان قلعه: ' + Math.round(playerFort.hp) + ' / ' + playerFort.max;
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
    Sound.evolve(); renderLab(); saveNow();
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
      species: tray[a].species, species2: tray[b].species,
      hp, atk, speed, r, range, cost: cost2, tier: 1,
    };
    const lo = Math.min(a, b), hi = Math.max(a, b);
    tray.splice(hi, 1); tray.splice(lo, 1);
    tray.push(hybrid);
    Sound.fuse(); renderLab(); saveNow();
  }
  function fortUpgrade() {
    const cost = fortUpgradeCost();
    if (coins < cost) { toast('سکه کمه برای تقویت قلعه'); return; }
    coins -= cost; fortLvl++;
    playerFort.max = GAME_CONFIG.playerFortHP + fortLvl * 150;
    playerFort.hp += 150;
    Sound.evolve(); renderLab(); saveNow();
  }

  // ---------- save / load ----------
  function saveNow() {
    if (typeof Save === 'undefined') return;
    if (state !== 'lab') return; // only persist between-wave (lab) checkpoints
    Save.write({
      wave: wave, coins: coins, tray: tray, fortLvl: fortLvl,
      playerFort: { hp: Math.round(playerFort.hp), max: playerFort.max },
      speedIdx: speedIdx, muted: Sound.isMuted(),
    });
  }
  function loadSaveData() {
    if (typeof Save === 'undefined') return null;
    return Save.read();
  }
  function applySave(d) {
    wave = d.wave || 0;
    coins = d.coins != null ? d.coins : GAME_CONFIG.startCoins;
    tray = (d.tray && d.tray.length) ? d.tray : Object.keys(SPECIES).map(baseCard);
    fortLvl = d.fortLvl || 0;
    playerFort.max = GAME_CONFIG.playerFortHP + fortLvl * 150;
    playerFort.hp = d.playerFort ? Math.min(d.playerFort.hp, playerFort.max) : playerFort.max;
    if (playerFort.hp <= 0) playerFort.hp = playerFort.max;
    speedIdx = Math.min(SPEEDS.length - 1, Math.max(0, d.speedIdx || 0));
    speedMul = SPEEDS[speedIdx];
    energyMax = GAME_CONFIG.energyMax; energy = GAME_CONFIG.energyStart;
    enemyFort = { hp: 0, max: 0 };
    entities = []; spawnQueue = [];
    selectedTray = -1; labSel = -1; helpFrom = null;
    if (d.muted) { Sound.setMuted(true); const mb = $('btnMute'); if (mb) mb.textContent = '🔇'; }
    syncSpeedBtn();
    renderTray();
  }

  // ---------- waves ----------
  function buildSpawnQueue(w) {
    const isBoss = (w % GAME_CONFIG.bossEvery) === 0;
    const allowed = [];
    ENEMY_UNLOCK.forEach((u) => { if (w >= u.wave) allowed.push.apply(allowed, u.species); });
    let budget = ENEMY_BUDGET(w);
    const q = [];
    let t = 0.6;
    if (isBoss) { q.push({ t: 0.8, species: 'ogre', tier: ENEMY_TIER(w), boss: true }); t = 3.0; budget -= 8; }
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
    if (typeof Save !== 'undefined') Save.clear();
    wave = 0; coins = GAME_CONFIG.startCoins;
    fortLvl = 0;
    energyMax = GAME_CONFIG.energyMax; energy = GAME_CONFIG.energyStart;
    playerFort.max = GAME_CONFIG.playerFortHP; playerFort.hp = playerFort.max;
    enemyFort = { hp: 0, max: 0 };
    entities = []; spawnQueue = [];
    tray = Object.keys(SPECIES).map(baseCard);
    selectedTray = -1; labSel = -1; helpFrom = null;
    renderTray();
    showLab();
  }
  function continueGame() {
    const d = loadSaveData();
    if (!d) { startGame(); return; }
    applySave(d);
    showLab();
  }
  function showLab() {
    state = 'lab'; labSel = -1;
    renderLab();
    show('ovLab');
    updateHUD();
    saveNow();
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
    stage.classList.remove('armed');
    state = 'playing';
    hideAll();
    Sound.wave();
    toast(isBoss ? '⚠ غول آخر این موج است!' : 'موج ' + wave + ' — قلعه دشمن را نابود کن!');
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
      side, species, species2: null, tier, boss: !!boss, name: s.name, color,
      x, y: layout.laneY[lane], lane,
      hp, maxHp: hp, atk, speed, r, range,
      facing: side === 'player' ? 1 : -1,
      dead: false, looted: false, deathT: 0, hitFlash: 0, engaged: false, fortHit: false,
      phase: rand(0, 6), atkT: 0,
    };
  }
  function deploy(card, lane) {
    if (state !== 'playing') return;
    const st = cardStats(card);
    if (energy < st.cost) { toast('انرژی کمه!'); return; }
    energy -= st.cost;
    if (lane >= 0 && lane < 3) deployStats[lane]++;
    entities.push({
      side: 'player', species: card.species, species2: card.species2 || null, name: card.name, color: cardColor(card),
      tier: card.tier, hybrid: card.hybrid,
      x: layout.playLeft + st.r + 2, y: layout.laneY[lane], lane,
      hp: st.hp, maxHp: st.hp, atk: st.atk, speed: st.speed, r: st.r, range: st.range,
      facing: 1, dead: false, looted: false, deathT: 0, hitFlash: 0, engaged: false, fortHit: false,
      phase: rand(0, 6), atkT: 0,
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

    for (const e of entities) {
      if (e.dead) continue;
      if (e.engaged || e.fortHit) { e.atkT += dt / 0.5; e.phase += dt * 1.6; }
      else { e.atkT = 0; e.phase += dt * e.speed * 0.055; }
    }

    for (let i = entities.length - 1; i >= 0; i--) {
      const e = entities[i];
      if (!e.dead) continue;
      if (!e.looted) {
        e.looted = true;
        if (e.side === 'enemy') coins += e.boss ? GAME_CONFIG.bossCoin : GAME_CONFIG.killCoin;
      }
      e.deathT += dt;
      if (e.deathT > 0.5) entities.splice(i, 1);
    }

    if (playerFort.hp <= 0) { playerFort.hp = 0; lose(); return; }
    if (enemyFort.hp <= 0 && !entities.some((e) => e.side === 'enemy' && !e.dead)) { clearWave(); return; }
  }

  function combat(dt) {
    for (const e of entities) { e.engaged = false; e.fortHit = false; if (e.hitFlash > 0) e.hitFlash -= dt; }
    let fought = false;
    for (let i = 0; i < entities.length; i++) {
      const a = entities[i]; if (a.dead) continue;
      for (let j = i + 1; j < entities.length; j++) {
        const b = entities[j]; if (b.dead) continue;
        if (a.side === b.side) continue;
        if (a.lane !== b.lane) continue;
        if (Math.abs(b.x - a.x) <= a.r + b.r) {
          a.engaged = true; b.engaged = true; fought = true;
          a.hp -= b.atk * dt; b.hp -= a.atk * dt;
          a.hitFlash = 0.10; b.hitFlash = 0.10;
          if (a.hp <= 0) a.dead = true;
          if (b.hp <= 0) b.dead = true;
        }
      }
    }
    if (fought && hitCd <= 0) { Sound.hit(); hitCd = 0.18; }

    for (const e of entities) {
      if (e.dead || e.engaged) continue;
      if (e.side === 'player') {
        if (enemyFort.hp > 0 && e.x >= layout.playRight - e.r - 2) {
          e.x = layout.playRight - e.r - 2;
          enemyFort.hp -= e.atk * dt; e.hitFlash = 0.10; e.fortHit = true;
          if (fortCd <= 0) { Sound.fort(); fortCd = 0.2; }
          continue;
        }
        e.x += e.speed * dt;
        if (e.x > layout.playRight - e.r) e.x = layout.playRight - e.r;
      } else {
        if (playerFort.hp > 0 && e.x <= layout.playLeft + e.r + 2) {
          e.x = layout.playLeft + e.r + 2;
          playerFort.hp -= e.atk * dt; e.hitFlash = 0.10; e.fortHit = true;
          if (fortCd <= 0) { Sound.fort(); fortCd = 0.2; }
          continue;
        }
        e.x -= e.speed * dt;
        if (e.x < layout.playLeft + e.r) e.x = layout.playLeft + e.r;
      }
    }
  }

  // ---------- draw ----------
  function skyColors() {
    const isBoss = wave > 0 && (wave % GAME_CONFIG.bossEvery) === 0;
    if (isBoss) return ['#8f4a3a', '#e09a66', '#ffd9a0'];
    if (wave >= 10) return ['#2e4470', '#6f8cbd', '#bcd6f5'];
    return ['#5db3e8', '#a5dcf7', '#e8f8ff'];
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    drawBackground();
    if (selectedTray >= 0 && state === 'playing') drawLaneHint();
    drawFortArt(true);
    drawFortArt(false);
    for (const e of entities) drawEntity(e);
  }
  function drawBackground() {
    const sc = skyColors();
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.45);
    sky.addColorStop(0, sc[0]); sky.addColorStop(0.7, sc[1]); sky.addColorStop(1, sc[2]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H * 0.45);
    // sun / moon
    const bossWave = wave > 0 && (wave % GAME_CONFIG.bossEvery) === 0;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.arc(W * 0.78, H * 0.11, Math.min(W, H) * 0.045, 0, 7);
    ctx.fillStyle = bossWave ? '#ff9a5c' : (wave >= 10 ? '#e8eef8' : '#fff3b0'); ctx.fill();
    ctx.restore();
    if (!bgSeedData) return;
    // clouds
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const c of bgSeedData.clouds) {
      const x = (((c.f + bgTime * c.v) % 1.25) - 0.12) * W;
      const s = c.s;
      ctx.beginPath();
      ctx.ellipse(x, c.y, 34 * s, 11 * s, 0, 0, 7);
      ctx.ellipse(x + 22 * s, c.y + 2 * s, 24 * s, 9 * s, 0, 0, 7);
      ctx.ellipse(x - 24 * s, c.y + 3 * s, 22 * s, 8 * s, 0, 0, 7);
      ctx.fill();
    }
    // mountain ridges
    const ridge = function (pts, col) {
      ctx.beginPath(); ctx.moveTo(-4, H * 0.45);
      for (const p of pts) ctx.lineTo(p.x, p.y);
      ctx.lineTo(W + 4, H * 0.45); ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
    };
    ridge(bgSeedData.ridgeFar, 'rgba(90,110,150,0.55)');
    ridge(bgSeedData.ridgeNear, 'rgba(70,92,86,0.75)');
    // ground
    const gg = ctx.createLinearGradient(0, layout.top - 14, 0, H);
    gg.addColorStop(0, '#7fa653'); gg.addColorStop(0.25, '#6d9b45'); gg.addColorStop(1, '#4e7a34');
    ctx.fillStyle = gg; ctx.fillRect(0, layout.top - 14, W, H - layout.top + 14);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, layout.top - 14, W, 3);
    // lane bands + dirt paths
    for (let i = 0; i < 3; i++) {
      const y = layout.top + i * layout.laneH;
      ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.045)';
      ctx.fillRect(layout.playLeft, y, layout.playRight - layout.playLeft, layout.laneH);
      const cy = layout.laneY[i];
      ctx.fillStyle = 'rgba(146,110,66,0.35)';
      ctx.beginPath(); ctx.ellipse((layout.playLeft + layout.playRight) / 2, cy + layout.laneH * 0.16, (layout.playRight - layout.playLeft) / 2, layout.laneH * 0.13, 0, 0, 7); ctx.fill();
    }
    // lane separators
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
    for (let i = 1; i < 3; i++) {
      const y = layout.top + i * layout.laneH;
      ctx.beginPath(); ctx.moveTo(layout.playLeft, y); ctx.lineTo(layout.playRight, y); ctx.stroke();
    }
    ctx.setLineDash([]);
    // speckles (grass texture)
    for (const s of bgSeedData.speckles) {
      ctx.globalAlpha = s.a;
      ctx.fillStyle = s.dark ? '#2f5520' : '#b9d98a';
      ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r * 1.6, s.r, 0, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawLaneHint() {
    const lane = hoverLane >= 0 ? hoverLane : aimLane;
    const y = layout.top + lane * layout.laneH;
    ctx.fillStyle = 'rgba(255,204,77,0.13)';
    ctx.fillRect(layout.playLeft, y, layout.playRight - layout.playLeft, layout.laneH);
    ctx.strokeStyle = 'rgba(255,204,77,0.85)'; ctx.lineWidth = 2.5;
    ctx.strokeRect(layout.playLeft + 2, layout.top + aimLane * layout.laneH + 2, layout.playRight - layout.playLeft - 4, layout.laneH - 4);
  }
  function drawFortArt(player) {
    const f = player ? playerFort : enemyFort;
    if (f.max <= 0) return;
    const w = layout.fortW * 1.35, x = player ? 0 : W - w;
    const topY = H * 0.06, botY = H - 4;
    const frac = Math.max(0, Math.min(1, f.hp / f.max));
    const stone = player ? '#8b93a8' : '#a88b8b';
    const stoneD = player ? '#5d6579' : '#795d5d';
    // body
    const grad = ctx.createLinearGradient(x, topY, x + w, botY);
    grad.addColorStop(0, stone); grad.addColorStop(1, stoneD);
    ctx.fillStyle = grad; ctx.fillRect(x, topY, w, botY - topY);
    // brick lines
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1.4;
    const rowH = 15;
    for (let y = topY + rowH, r = 0; y < botY; y += rowH, r++) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
      const off = (r % 2) * (w / 4);
      for (let vx = x + off; vx < x + w; vx += w / 2) {
        ctx.beginPath(); ctx.moveTo(vx, y); ctx.lineTo(vx, Math.min(y + rowH, botY)); ctx.stroke();
      }
    }
    // battlements
    ctx.fillStyle = stoneD;
    const mer = w / 5;
    for (let i = 0; i < 5; i += 2) ctx.fillRect(x + i * mer, topY - 11, mer * 0.82, 12);
    ctx.fillStyle = stone; ctx.fillRect(x, topY - 2, w, 5);
    // gate (facing the field)
    const gateW = w * 0.42, gateH = (botY - topY) * 0.3;
    const gateX = player ? x + w - gateW - 3 : x + 3;
    const gateY = botY - gateH - 6;
    ctx.fillStyle = '#4a3421';
    ctx.beginPath();
    ctx.moveTo(gateX, botY - 6); ctx.lineTo(gateX, gateY + gateW / 2);
    ctx.quadraticCurveTo(gateX + gateW / 2, gateY - 4, gateX + gateW, gateY + gateW / 2);
    ctx.lineTo(gateX + gateW, botY - 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2c1e11'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(gateX + gateW * 0.5, gateY + 6); ctx.lineTo(gateX + gateW * 0.5, botY - 6); ctx.stroke();
    // window
    ctx.fillStyle = '#2c3444';
    ctx.fillRect(x + w * 0.18, topY + (botY - topY) * 0.34, w * 0.2, (botY - topY) * 0.1);
    // banner with emblem
    const bX = player ? x + 4 : x + w - w * 0.3 - 4;
    const bY = topY + 8, bW = w * 0.3, bH = (botY - topY) * 0.22;
    ctx.fillStyle = player ? '#2a52a0' : '#8f2a2a';
    ctx.beginPath(); ctx.moveTo(bX, bY); ctx.lineTo(bX + bW, bY); ctx.lineTo(bX + bW, bY + bH); ctx.lineTo(bX + bW / 2, bY + bH - 8); ctx.lineTo(bX, bY + bH); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd86b';
    const cx = bX + bW / 2, cy2 = bY + bH * 0.42;
    if (player) { // star
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const ang = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 3.4 : 8;
        const px = cx + Math.cos(ang) * rr, py = cy2 + Math.sin(ang) * rr;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    } else { // horns emblem
      ctx.beginPath(); ctx.arc(cx, cy2, 6, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(cx - 6, cy2 - 6, 4.4, Math.PI * 0.8, Math.PI * 2); ctx.strokeStyle = '#ffd86b'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + 6, cy2 - 6, 4.4, Math.PI, Math.PI * 1.2 + Math.PI); ctx.stroke();
    }
    // damage cracks + scorch
    ctx.strokeStyle = 'rgba(20,16,12,0.55)'; ctx.lineWidth = 1.8;
    const crack = function (sx, sy, len, ang) {
      ctx.beginPath(); ctx.moveTo(sx, sy);
      let px = sx, py = sy, a = ang;
      for (let sIdx = 0; sIdx < 4; sIdx++) { px += Math.cos(a) * len / 4; py += Math.sin(a) * len / 4; a += (sIdx % 2 ? 0.5 : -0.4); ctx.lineTo(px, py); }
      ctx.stroke();
    };
    if (frac < 0.66) crack(x + w * (player ? 0.8 : 0.2), topY + 16, 44, 1.1);
    if (frac < 0.4) { crack(x + w * (player ? 0.3 : 0.7), topY + (botY - topY) * 0.45, 58, 1.9); crack(x + w * 0.5, botY - 30, 40, -2.2); }
    if (frac < 0.2) { ctx.fillStyle = 'rgba(30,26,22,0.35)'; ctx.fillRect(x, topY + (botY - topY) * 0.55, w, (botY - topY) * 0.45); }
    // flag (waving; droops when heavily damaged)
    const poleX = x + w / 2, poleTop = topY - 26, poleBot = topY + 2;
    ctx.strokeStyle = '#3a3f4a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(poleX, poleBot); ctx.lineTo(poleX, poleTop); ctx.stroke();
    const droop = frac < 0.25 ? 9 : 0;
    const wavePh = Math.sin(bgTime * 5 + (player ? 0 : 2)) * 3;
    const dir = player ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(poleX, poleTop + droop);
    ctx.quadraticCurveTo(poleX + dir * 13, poleTop - 2 + wavePh + droop, poleX + dir * 24, poleTop + 3 + wavePh * 0.6 + droop);
    ctx.quadraticCurveTo(poleX + dir * 12, poleTop + 7 + droop, poleX, poleTop + 10 + droop);
    ctx.closePath();
    ctx.fillStyle = player ? '#3b6fd4' : '#c23b3b'; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    // HP bar (top)
    const bw = w * 0.92, bx = x + (w - bw) / 2, by = Math.max(4, poleTop - 14);
    ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fillRect(bx - 2, by - 2, bw + 4, 10);
    ctx.fillStyle = frac < 0.3 ? '#ff5a5a' : (player ? '#5b8def' : '#ff8a5a');
    ctx.fillRect(bx, by, bw * frac, 6);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1; ctx.strokeRect(bx - 2, by - 2, bw + 4, 10);
  }
  function drawEntity(e) {
    const feetY = e.y + e.r * 0.95;
    // shadow
    ctx.save();
    ctx.globalAlpha = e.species === 'bat' ? 0.16 : 0.27;
    ctx.fillStyle = '#12300e';
    ctx.beginPath(); ctx.ellipse(e.x, feetY + 2, e.r * 1.18, e.r * 0.3, 0, 0, 7); ctx.fill();
    ctx.restore();
    const spec = { species: e.species, species2: e.species2 || null, hybrid: !!e.hybrid, tier: e.tier, color: e.color };
    SpriteArt.drawCreature(ctx, spec, {
      x: e.x, y: feetY, r: e.r * (e.boss ? 1.12 : 1), facing: e.facing,
      phase: e.phase,
      atk: (e.engaged || e.fortHit) && !e.dead ? (e.atkT % 1) : null,
      boss: e.boss,
      flash: e.hitFlash > 0 && !e.dead ? e.hitFlash : 0,
      dying: e.dead ? Math.min(1, e.deathT / 0.5) : null,
      alpha: e.dead ? Math.max(0, 1 - e.deathT / 0.5) : 1,
    });
    if (!e.dead) {
      const w = e.r * 2.3, hpx = e.x - w / 2, hpy = feetY - e.r * 3.05;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(hpx - 1, hpy - 1, w + 2, 6);
      const frac = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = e.side === 'player' ? '#5fd86b' : '#ff5a5a';
      ctx.fillRect(hpx, hpy, w * frac, 4);
      if (e.boss) { ctx.strokeStyle = '#ffcc4d'; ctx.lineWidth = 1.4; ctx.strokeRect(hpx - 1, hpy - 1, w + 2, 6); }
    }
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
  function syncSpeedBtn() {
    const b = $('btnSpeed');
    if (b) b.textContent = '⏩ ×' + speedMul;
  }
  function cycleSpeed() {
    speedIdx = (speedIdx + 1) % SPEEDS.length;
    speedMul = SPEEDS[speedIdx];
    syncSpeedBtn();
    toast('سرعت بازی ×' + speedMul);
  }

  // ---------- end states ----------
  function score() { return coins + wave * 100; }
  function lose() {
    state = 'over'; Sound.lose();
    $('overText').textContent = 'قلعه‌ت در موج ' + wave + ' سقوط کرد. امتیاز: ' + score();
    show('ovOver');
  }
  function win() {
    state = 'win'; Sound.win();
    if (typeof Save !== 'undefined') Save.clear();
    $('winText').textContent = 'همهٔ ' + GAME_CONFIG.maxWave + ' موج رو شکستی! امتیاز خودت: ' + score();
    show('ovWin');
  }

  // ---------- loop ----------
  function step(dt) {
    if (state === 'playing') { update(dt); updateHUD(); }
  }
  function frame(t) {
    if (!running) return;
    const raw = Math.min(0.05, (t - lastTime) / 1000 || 0);
    lastTime = t;
    bgTime += raw;
    let dt = raw * speedMul;
    while (dt > 0) { const s = Math.min(0.05, dt); step(s); dt -= s; }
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
    aimLane = dbgLane;
    if (state !== 'playing') return;
    Sound.init();
    if (selectedTray < 0) { toast('اول یه کارت از پایین انتخاب کن (یا کلید ۱ تا ۶)'); return; }
    deploy(tray[selectedTray], dbgLane);
  });
  cv.addEventListener('pointermove', (ev) => {
    if (state === 'playing' && selectedTray >= 0) {
      hoverLane = canvasLaneAt(ev.clientY);
      aimLane = hoverLane;
    }
  });
  cv.addEventListener('pointerleave', () => { hoverLane = -1; });

  window.addEventListener('keydown', (ev) => {
    const code = ev.code;
    if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || code === 'Space') ev.preventDefault();
    if (code.startsWith('Digit')) {
      const n = parseInt(code.slice(5), 10);
      if (n >= 1 && n <= tray.length && state === 'playing') { Sound.init(); selectTray(n - 1); }
      return;
    }
    switch (code) {
      case 'ArrowUp': case 'KeyW': aimLane = Math.max(0, aimLane - 1); break;
      case 'ArrowDown': case 'KeyS': aimLane = Math.min(2, aimLane + 1); break;
      case 'Space': case 'Enter':
        if (state === 'playing' && selectedTray >= 0) { Sound.init(); deploy(tray[selectedTray], aimLane); }
        else if (state === 'lab') { startWave(); }
        break;
      case 'KeyP': case 'Escape':
        if (state === 'playing') { state = 'paused'; show('ovPause'); }
        else if (state === 'paused') { state = 'playing'; hideAll(); }
        break;
      case 'KeyF': toggleFullscreen(); break;
      case 'KeyM': toggleMute(); break;
      case 'Equal': case 'NumpadAdd': cycleSpeed(); break;
    }
  });
  function toggleFullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    } catch (e) {}
    setTimeout(resize, 60);
  }
  function toggleMute() {
    const m = !Sound.isMuted(); Sound.setMuted(m);
    $('btnMute').textContent = m ? '🔇' : '🔊';
    saveNow();
  }

  // ---------- buttons ----------
  $('btnPlay').onclick = () => { Sound.init(); startGame(); };
  $('btnContinue').onclick = () => { Sound.init(); continueGame(); };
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
  $('btnFortUp').onclick = () => { Sound.init(); fortUpgrade(); };
  $('btnPause').onclick = () => { if (state === 'playing') { state = 'paused'; show('ovPause'); } };
  $('btnResume').onclick = () => { state = 'playing'; hideAll(); };
  $('btnQuit').onclick = () => { state = 'menu'; show('ovMenu'); refreshMenu(); };
  $('btnRetry').onclick = () => { Sound.init(); startGame(); };
  $('btnWinAgain').onclick = () => { Sound.init(); startGame(); };
  $('btnMenu').onclick = () => { state = 'menu'; show('ovMenu'); refreshMenu(); };
  $('btnWinMenu').onclick = () => { state = 'menu'; show('ovMenu'); refreshMenu(); };
  $('btnMute').onclick = () => { Sound.init(); toggleMute(); };
  $('btnSpeed').onclick = () => { Sound.init(); cycleSpeed(); };

  function refreshMenu() {
    const has = typeof Save !== 'undefined' && Save.exists();
    const b = $('btnContinue');
    if (b) b.style.display = has ? '' : 'none';
    const p = $('btnPlay');
    if (p) p.textContent = has ? 'بازی جدید (پاک کردن ذخیره) ▶' : 'شروع بازی ▶';
  }

  // ---------- boot ----------
  window.addEventListener('resize', resize);
  resize();
  syncSpeedBtn();
  refreshMenu();
  if (!window.__SIM__) {
    running = true;
    requestAnimationFrame(frame);
  }
  if (!window.Capacitor && (location.protocol === 'http:' || location.protocol === 'https:')) {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
    }
  }

  // debug/testing hook (also used by the headless balance bot)
  window.__dbg = {
    get state() { return state; }, get wave() { return wave; },
    get pf() { return playerFort; }, get ef() { return enemyFort; },
    get ents() { return entities; }, get coins() { return coins; }, get energy() { return energy; },
    get tray() { return tray; }, get fortLvl() { return fortLvl; },
    get speedMul() { return speedMul; },
    get spawnsLeft() { return spawnQueue.length; },
    get stateName() { return state; },
    laneOf: function (y) { return canvasLaneAt(y); },
    deployStats: deployStats,
    get dbgY() { return dbgClientY; }, get dbgL() { return dbgLane; },
    get trayCosts() { return tray.map((c) => cardStats(c).cost); },
    get trayTiers() { return tray.map((c) => c.tier); },
    get sel() { return selectedTray; }, get layout() { return layout; },
    get W() { return W; }, get H() { return H; },
    step: function (sec) {
      if (state !== 'playing') return;
      let dt = sec;
      let guard = 0;
      while (dt > 0 && guard++ < 20000) { const s = Math.min(0.05, dt); update(s); dt -= s; if (state !== 'playing') break; }
    },
    poke: function (sec) { // advance time without gameplay (menu bg etc.)
      let dt = sec;
      while (dt > 0) { const s = Math.min(0.05, dt); bgTime += s; dt -= s; }
      draw();
    },
    newGame: function () { startGame(); },
    continueGame: function () { continueGame(); },
    startWaveNow: function () { startWave(); },
    deployIdx: function (i, lane) { if (tray[i]) deploy(tray[i], lane); },
    select: function (i) { selectTray(i); },
    labEvolve: function (i) { evolveCard(i); },
    labFuse: function (a, b) { fuseCards(a, b); },
    fortUp: function () { fortUpgrade(); },
    saveNow: function () { saveNow(); },
    setSpeedIdx: function (i) { speedIdx = Math.max(0, Math.min(SPEEDS.length - 1, i)); speedMul = SPEEDS[speedIdx]; syncSpeedBtn(); },
    dump() { return entities.map((e) => ({ s: e.side, l: e.lane, x: Math.round(e.x), hp: Math.round(e.hp), eng: e.engaged })); },
  };
})();
