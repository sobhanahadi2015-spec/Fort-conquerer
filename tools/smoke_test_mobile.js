#!/usr/bin/env node
/* Headless smoke test for the Fantasy Realms sprite layer.
 * Stubs DOM/Canvas/Image, boots the real game scripts, starts a wave,
 * deploys a slime, runs frames, and asserts the sprite path draws.
 * Run:  node tools/smoke_test_mobile.js   (exit 0 = pass)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..', 'MOBILE');

const drawCalls = [];
const ctx = {
  clearRect() {}, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
  stroke() {}, fill() {}, arc() {}, ellipse() {}, closePath() {},
  save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, setTransform() {},
  drawImage(img) { drawCalls.push(img && img.src ? img.src : String(img)); },
  createRadialGradient() { return { addColorStop() {} }; },
};

class El {
  constructor(tag) {
    this.tagName = tag; this.children = []; this.style = {};
    this._cls = new Set(); this._listeners = {}; this._html = '';
    this.classList = {
      add: (...c) => c.forEach((x) => this._cls.add(x)),
      remove: (...c) => c.forEach((x) => this._cls.delete(x)),
      toggle: (c, f) => { if (f) this._cls.add(c); else this._cls.delete(c); },
      contains: (c) => this._cls.has(c),
    };
  }
  addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); }
  appendChild(ch) { this.children.push(ch); return ch; }
  querySelector() { return new El('button'); }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { width: 900, height: 520, top: 0, left: 0 }; }
  set innerHTML(v) { this._html = v; }
  get innerHTML() { return this._html; }
}

const byId = {};
global.document = {
  getElementById(id) {
    if (!byId[id]) {
      byId[id] = new El(id === 'cv' ? 'canvas' : 'div');
      if (id === 'cv') byId[id].getContext = () => ctx;
    }
    return byId[id];
  },
  createElement(tag) { return new El(tag); },
  querySelectorAll() { return []; },
};

const IMG_DIMS = {
  slime_base: [365, 512], wolf_base: [843, 528], wolf_walk: [1068, 667], wolf_attack: [1111, 694],
  mushroom_warrior_base: [379, 512], shadow_knight_base: [501, 640],
  battlefield_meadow_16x9: [1920, 1080],
};
global.Image = class {
  set src(v) {
    this._src = v; this.complete = true;
    const key = Object.keys(IMG_DIMS).find((k) => v.includes(k));
    const d = key ? IMG_DIMS[key] : [100, 100];
    this.naturalWidth = d[0]; this.naturalHeight = d[1];
  }
  get src() { return this._src; }
};

global.window = global;
global.devicePixelRatio = 1;
let rafCb = null;
global.requestAnimationFrame = (cb) => { rafCb = cb; };
const winListeners = {};
window.addEventListener = (t, f) => { winListeners[t] = f; };

for (const f of ['js/config.js', 'js/audio.js', 'js/game.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f });
}

let now = 1000;
function stepFrames(n) {
  for (let i = 0; i < n; i++) {
    const cb = rafCb; rafCb = null;
    if (!cb) throw new Error('rAF chain broken');
    now += 16;
    cb(now);
  }
}

// boot -> menu Play -> Lab -> Start wave
byId.btnPlay.onclick();
byId.btnStartWave.onclick();

// tray cards were rendered as element stubs appended to #tray
const trayEl = byId.tray;
const cardEls = trayEl.children;
if (!cardEls.length) throw new Error('no tray cards rendered');
const artHTML = cardEls.map((c) => c.innerHTML).join(' ');
const artCount = (artHTML.match(/<img class="art"/g) || []).length;
console.log('tray cards:', cardEls.length, '| sprite <img class=art> count:', artCount);
if (artCount < 4) throw new Error('expected sprite art on slime/wolf/goblin/ogre cards');

// select slime card (first) and deploy via canvas pointerdown on lane 2
cardEls[0]._listeners.click[0]();
const cv = byId.cv;
const pd = cv._listeners.pointerdown[0];
const maxEnt = { n: 0 };
let dbgSel = 0; // slime card selected above
for (let waveT = 0; waveT < 12; waveT++) {
  if ((waveT === 3 || waveT === 8) && dbgSel !== 1) { cardEls[1]._listeners.click[0](); dbgSel = 1; }
  else if ((waveT === 6 || waveT === 10) && dbgSel !== 0) { cardEls[0]._listeners.click[0](); dbgSel = 0; }
  pd({ clientY: [430, 300, 170][waveT % 3] });
  stepFrames(60); // ~1s per burst, 12 bursts: energy regen + enemy spawns + wolf deploys
  maxEnt.n = Math.max(maxEnt.n, window.__dbg.ents.length);
}
const dbg = window.__dbg;
console.log('state:', dbg.state, '| wave:', dbg.wave, '| max entities alive at once:', maxEnt.n);
console.log('entity dump:', JSON.stringify(dbg.dump()));

const spriteDraws = (k) => drawCalls.filter((s) => s.includes(k)).length;
console.log('drawImage slime_base:', spriteDraws('slime_base'),
  '| wolf_base:', spriteDraws('wolf_base'),
  '| battlefield:', spriteDraws('battlefield'));
const wolfWalkSrcs = drawCalls.filter((s) => s.includes('wolf_walk'));
const wolfWalkDistinct = new Set(wolfWalkSrcs).size;
console.log('wolf walk frames drawn:', wolfWalkSrcs.length, '| distinct walk frames:', wolfWalkDistinct,
  '| wolf attack frames drawn:', spriteDraws('wolf_attack'));
if (spriteDraws('slime_base') < 5) throw new Error('slime sprite was never drawn');
if (spriteDraws('wolf_base') < 3) throw new Error('wolf sprite was never drawn');
if (wolfWalkSrcs.length < 5) throw new Error('wolf walk animation frames were never drawn');
if (wolfWalkDistinct < 3) throw new Error('wolf walk cycle did not cycle through its frames');
if (spriteDraws('wolf_attack') < 1) throw new Error('wolf attack sequence was never drawn');
if (dbg.state !== 'playing' && dbg.state !== 'lab') throw new Error('unexpected state ' + dbg.state);
console.log('SMOKE TEST PASSED');
