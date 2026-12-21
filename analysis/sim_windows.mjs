#!/usr/bin/env node
/* Headless balance/render smoke test for the Windows (Electron) build.
 * Runs the real game scripts in Node with a minimal DOM/canvas stub
 * (no dependencies), then plays a full campaign with a heuristic bot:
 *  - deploys the best affordable card into the most threatened lane
 *  - evolves in the lab, upgrades the fort when hurt, then next wave
 * Asserts the bot wins wave 15 and that save/load round-trips.
 * Run:  node analysis/sim_windows.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

// ---------- DOM / canvas stubs ----------
function makeCtxStub() {
  const grad = { addColorStop() {} };
  const base = {
    measureText: (t) => ({ width: String(t).length * 8 }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
  };
  return new Proxy(base, {
    get(t, p) { if (p in t) return t[p]; return () => undefined; },
    set(t, p, v) { t[p] = v; return true; },
  });
}

class El {
  constructor(tag) {
    this.tagName = (tag || 'div').toUpperCase();
    this.children = [];
    this.style = {};
    this._text = '';
    this._html = '';
    this._classes = new Set();
    this._listeners = {};
    this._evolveBtn = null;
    const self = this;
    this.classList = {
      add: (...cs) => cs.forEach((c) => self._classes.add(c)),
      remove: (...cs) => cs.forEach((c) => self._classes.delete(c)),
      toggle: (c, force) => {
        const on = force != null ? !!force : !self._classes.has(c);
        if (on) self._classes.add(c); else self._classes.delete(c);
        return on;
      },
      contains: (c) => self._classes.has(c),
    };
  }
  get className() { return [...this._classes].join(' '); }
  set className(v) { this._classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); }
  get innerHTML() { return this._html; }
  set innerHTML(v) {
    this._html = String(v);
    if (v === '') { this.children = []; this._evolveBtn = null; }
    else if (String(v).includes('data-act="evolve"')) {
      this._evolveBtn = new El('button');
    }
  }
  appendChild(child) { this.children.push(child); return child; }
  addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); }
  querySelector(sel) {
    if (sel.includes('evolve')) return this._evolveBtn;
    return null;
  }
  querySelectorAll(sel) {
    if (sel.includes('.card')) return this.children.filter((c) => c._classes.has('card'));
    return [];
  }
  getBoundingClientRect() { return { width: 1280, height: 720, top: 0, left: 0, right: 1280, bottom: 720 }; }
  getContext() { if (!this._ctx) this._ctx = makeCtxStub(); return this._ctx; }
}

const byId = new Map();
const keydownHandlers = [];
function makeWindow() {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const document = {
    getElementById(id) {
      if (!byId.has(id)) byId.set(id, new El(id === 'cv' ? 'canvas' : 'div'));
      return byId.get(id);
    },
    createElement(tag) { return new El(tag); },
    querySelectorAll() { return []; },
  };
  const g = globalThis;
  g.window = g;
  g.document = document;
  g.localStorage = localStorage;
  g.location = { protocol: 'file:' };
  g.devicePixelRatio = 1;
  g.__SIM__ = true;
  g.addEventListener = (type, fn) => { if (type === 'keydown') keydownHandlers.push(fn); };
  return { localStorage, dispatchKey(code) {
    for (const fn of keydownHandlers) fn({ code, preventDefault() {} });
  } };
}

const env = makeWindow();
// deterministic RNG so runs are reproducible (SIM_SEED env to vary)
{
  let a = (parseInt(process.env.SIM_SEED || '20261221', 10) >>> 0) || 1;
  Math.random = function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
for (const f of ['js/config.js', 'js/audio.js', 'js/sprites.js', 'js/save.js', 'js/game.js']) {
  (0, eval)(read(f));
}
const D = globalThis.__dbg;
if (!D) throw new Error('game did not expose __dbg');

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERT FAILED: ' + msg);
}

// ---------- test 1: save/load round-trip ----------
{
  D.newGame();                       // -> lab, auto-saves checkpoint
  D.poke(0.1);                       // draw() smoke (lab backdrop + fort)
  assert(D.state === 'lab', 'new game enters lab');
  assert(D.coins === 40, 'start coins 40, got ' + D.coins);
  D.labEvolve(0);                    // slime tier1->2 costs 18
  assert(D.trayTiers[0] === 2, 'evolve applied');
  assert(D.coins === 22, 'coins after evolve = 22, got ' + D.coins);
  const saved = JSON.parse(env.localStorage.getItem('fortconquer_save_v1'));
  assert(saved && saved.tray[0].tier === 2, 'save persisted evolved tier');
  D.continueGame();                  // reload from localStorage
  assert(D.trayTiers[0] === 2 && D.coins === 22, 'continue restored save');
  console.log('[sim] save/load round-trip: OK');
}

// ---------- test 2: keyboard deploy path ----------
{
  D.newGame();
  D.startWaveNow();
  assert(D.state === 'playing', 'wave started');
  const n0 = D.ents.length;
  env.dispatchKey('Digit1');
  assert(D.sel === 0, 'Digit1 selects card 0, sel=' + D.sel);
  env.dispatchKey('Space');
  assert(D.ents.length === n0 + 1, 'Space deployed selected card');
  D.poke(0.1);                       // draw creatures incl. sprite art
  console.log('[sim] keyboard controls: OK');
}

// ---------- test 3: full campaign bot ----------
{
  D.newGame();

  function botDeploy() {
    // Smart bot v2: reinforce threatened lanes (tank first if empty, damage
    // if contested), push only when every lane is held and not outnumbered.
    const TANK_PREF = [4, 3, 1, 5, 0, 2];
    const DMG_PREF = [5, 4, 3, 0, 1, 2];
    for (let iter = 0; iter < 10; iter++) {
      const per = [0, 1, 2].map((l) => ({ lane: l, enemyHp: 0, enemyMinX: Infinity, enemyCount: 0, playerCount: 0 }));
      for (const e of D.ents) {
        if (e.dead) continue;
        const p = per[e.lane];
        if (e.side === 'enemy') { p.enemyHp += e.hp; p.enemyCount++; if (e.x < p.enemyMinX) p.enemyMinX = e.x; }
        else p.playerCount++;
      }
      const costs = D.trayCosts;
      const afford = (pref) => {
        for (const i of pref) if (i < costs.length && costs[i] <= D.energy) return i;
        return -1;
      };
      const urgent = per.filter((p) => p.enemyCount > 0)
        .sort((a, b) => (a.enemyMinX - b.enemyMinX) || (b.enemyHp - a.enemyHp));
      let acted = false;
      for (const p of urgent) {
        const needTank = p.playerCount === 0;
        const needHelp = p.enemyCount > p.playerCount && p.enemyMinX < D.W * 0.6;
        if (!needTank && !needHelp) continue;
        const idx = afford(needTank ? TANK_PREF : DMG_PREF);
        if (idx >= 0) { D.deployIdx(idx, p.lane); acted = true; break; }
      }
      if (acted) continue;
      const totalE = per.reduce((a, p) => a + p.enemyCount, 0);
      const totalP = per.reduce((a, p) => a + p.playerCount, 0);
      if (D.energy >= 13 && totalP >= totalE && per.every((p) => p.playerCount >= 2)) {
        const idx = afford(DMG_PREF);
        if (idx >= 0) {
          const lane = per.reduce((a, p) => (p.enemyHp + p.playerCount * 50 < per[a].enemyHp + per[a].playerCount * 50 ? p.lane : a), 0);
          D.deployIdx(idx, lane);
          continue;
        }
      }
      break;
    }
  }

  function labTurn() {
    let guard = 0;
    while (guard++ < 80) {
      // evolve cheapest-evolvable card first, until broke or all tier 3
      const tiers = D.trayTiers;
      let cand = -1, candCost = Infinity;
      tiers.forEach((t, i) => {
        if (t < 3 && 18 * t < candCost) { cand = i; candCost = 18 * t; }
      });
      if (cand >= 0 && D.coins >= candCost) { D.labEvolve(cand); continue; }
      // all evolved (or broke): fort upgrade if hurt or rich
      if (D.fortLvl < 12 && D.coins >= 40 + D.fortLvl * 25) {
        const before = D.coins;
        D.fortUp();
        if (D.coins !== before) continue;
      }
      break;
    }
  }

  let total = 0;
  const waveLog = [];
  let guardWaves = 0;
  while (D.state !== 'win') {
    if (++guardWaves > 40) throw new Error('bot stuck, state=' + D.state + ' wave=' + D.wave);
    if (D.state === 'lab') { labTurn(); D.startWaveNow(); continue; }
    if (D.state === 'over') throw new Error('bot LOST at wave ' + D.wave);
    if (D.state !== 'playing') throw new Error('unexpected state ' + D.state);
    const t0 = total;
    let sliceGuard = 0;
    while (D.state === 'playing') {
      if (++sliceGuard > 4000) throw new Error('wave ' + D.wave + ' never ended');
      botDeploy();
      D.step(0.25);
      total += 0.25;
    }
    if (D.state === 'over') throw new Error('bot LOST at wave ' + D.wave);
    console.log(`   wave ${D.wave} cleared in ${(total - t0).toFixed(0)}s | fort ${Math.round(D.pf.hp)}/${D.pf.max} fortLvl ${D.fortLvl} coins ${D.coins} tiers ${D.trayTiers.join(',')}`);
    waveLog.push(`wave ${D.wave}: ${(total - t0).toFixed(0)}s, player fort ${Math.round(D.pf.hp)}/${D.pf.max}, coins ${D.coins}`);
    D.poke(0.05);
  }
  assert(D.wave === 15, 'campaign ends at wave 15');
  console.log('[sim] campaign bot WIN in ' + total.toFixed(0) + 's sim time');
  for (const line of waveLog) console.log('   ' + line);
  assert(!env.localStorage.getItem('fortconquer_save_v1'), 'save cleared after win');
  console.log('[sim] ALL TESTS PASSED');
}
