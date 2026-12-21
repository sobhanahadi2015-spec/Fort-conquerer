/* Tiny WebAudio sound engine – no external files, works offline. */
window.Sound = (function () {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
      catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(gain || 0.12, c.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g); g.connect(c.destination);
    o.start(); o.stop(c.currentTime + dur + 0.02);
  }

  return {
    init: ensure,
    setMuted: function (m) { muted = m; },
    isMuted: function () { return muted; },
    deploy: function () { tone(420, 0.12, 'triangle', 0.10, 620); },
    hit:    function () { tone(180, 0.05, 'square', 0.05); },
    fort:   function () { tone(110, 0.10, 'sawtooth', 0.06, 80); },
    evolve: function () { tone(520, 0.18, 'triangle', 0.12, 880); },
    fuse:   function () { tone(300, 0.22, 'sine', 0.12, 720); },
    win:    function () { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.12), i * 130)); },
    lose:   function () { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sawtooth', 0.10), i * 160)); },
    wave:   function () { tone(660, 0.15, 'triangle', 0.10, 440); },
  };
})();
