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
  slime_base: [365, 512], wolf_base: [843, 528],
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
for (let waveT = 0; waveT < 8; waveT++) {
  pd({ clientY: 430 });
  stepFrames(60); // ~1s per burst, 8 bursts: energy regen + enemy spawns
  maxEnt.n = Math.max(maxEnt.n, window.__dbg.ents.length);
}
const dbg = window.__dbg;
console.log('state:', dbg.state, '| wave:', dbg.wave, '| max entities alive at once:', maxEnt.n);
console.log('entity dump:', JSON.stringify(dbg.dump()));

const spriteDraws = (k) => drawCalls.filter((s) => s.includes(k)).length;
console.log('drawImage slime_base:', spriteDraws('slime_base'),
  '| wolf_base:', spriteDraws('wolf_base'),
  '| battlefield:', spriteDraws('battlefield'));
if (spriteDraws('slime_base') < 5) throw new Error('slime sprite was never drawn');
if (spriteDraws('wolf_base') < 3) throw new Error('wolf sprite was never drawn');
if (dbg.state !== 'playing' && dbg.state !== 'lab') throw new Error('unexpected state ' + dbg.state);
console.log('SMOKE TEST PASSED');
