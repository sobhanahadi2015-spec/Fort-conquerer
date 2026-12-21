/* Fort Conquer – procedural creature artwork (canvas, no external assets).
 * Each creature is drawn in a local space: origin at the feet centre,
 * facing +x (right), designed for a body-radius unit where r=16 -> 1.
 * Animation is driven by `phase` (walk cycle) and `atk` (0..1 strike).
 */
window.SpriteArt = (function () {
  'use strict';

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, Math.round(r * f)));
    g = Math.max(0, Math.min(255, Math.round(g * f)));
    b = Math.max(0, Math.min(255, Math.round(b * f)));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  function lighten(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.min(255, r + amt); g = Math.min(255, g + amt); b = Math.min(255, b + amt);
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  function mix(c1, c2, t) {
    const p = function (c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const a = p(c1), b = p(c2);
    return 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',') + ')';
  }

  // base palettes per species (tier shifts applied in palFor)
  const BASE = {
    slime:  { body: '#7ed957', belly: '#c9f7ae', accent: '#e5484d' },
    wolf:   { body: '#aeb9c6', belly: '#eef1f6', accent: '#546e7a' },
    bat:    { body: '#9b6dff', belly: '#c4a8ff', accent: '#5b32b8' },
    goblin: { body: '#4caf50', belly: '#c8e6c9', accent: '#8d6e63' },
    ogre:   { body: '#5b8def', belly: '#c7dbfc', accent: '#8d6e63' },
    dragon: { body: '#ff5a5a', belly: '#ffe0b2', accent: '#ad1457' },
  };
  const TIER_BODY = {
    slime:  ['#7ed957', '#a5e06b', '#cde77e'],
    wolf:   ['#aeb9c6', '#97a5b6', '#828fa3'],
    bat:    ['#9b6dff', '#8a5cf0', '#7a4fe0'],
    goblin: ['#4caf50', '#43a047', '#388e3c'],
    ogre:   ['#5b8def', '#4a7de0', '#3d6cd2'],
    dragon: ['#ff5a5a', '#fb8c00', '#e53935'],
  };

  function palFor(spec) {
    const sp = spec.species || 'slime';
    const tier = Math.max(1, Math.min(3, spec.tier || 1));
    let body = (TIER_BODY[sp] || BASE.slime.body)[tier - 1];
    if (spec.color && spec.hybrid) body = spec.color; // blended hybrid colour
    const base = BASE[sp] || BASE.slime;
    return {
      body: body,
      dark: shade(body.startsWith('#') ? body : '#888888', 0.68),
      darker: shade(body.startsWith('#') ? body : '#888888', 0.5),
      light: lighten(body.startsWith('#') ? body : '#888888', 46),
      belly: base.belly,
      accent: base.accent,
      tier: tier,
    };
  }

  // ---- tiny path helpers ----
  function ell(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2); }
  function circ(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); }
  function fill(g, col) { g.fillStyle = col; g.fill(); }
  function stroke(g, col, w) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); }
  function limb(g, x1, y1, x2, y2, w, col) {
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); stroke(g, col, w);
  }
  function poly(g, pts) {
    g.beginPath(); g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
  }
  function eye(g, x, y, r, pupilCol) {
    ell(g, x, y, r, r * 1.08); fill(g, '#ffffff');
    circ(g, x + r * 0.3, y + r * 0.1, r * 0.45); fill(g, pupilCol || '#1b1b22');
    circ(g, x + r * 0.45, y - r * 0.2, r * 0.16); fill(g, '#ffffff');
  }
  function crown(g, x, y, s, tilt) {
    g.save(); g.translate(x, y); g.rotate(tilt || -0.12); g.scale(s, s);
    poly(g, [-8, 0, -6, -6, -3, -1.5, 0, -7, 3, -1.5, 6, -6, 8, 0]);
    fill(g, '#ffcf3f'); stroke(g, '#a86e00', 1.1);
    circ(g, -3, -1.2, 1.1); fill(g, '#e5484d');
    circ(g, 3, -1.2, 1.1); fill(g, '#3f8fe5');
    g.restore();
  }
  function legPair(g, hipX, hipY, len, swing, w, colDark, colLight, footCol) {
    // far leg (darker), then near leg
    leg(g, hipX - 1, hipY, len, swing + Math.PI, w, colDark, footCol);
    leg(g, hipX + 1, hipY, len, swing, w, colLight, footCol);
  }
  function leg(g, x, y, len, swing, w, col, footCol) {
    const fx = x + Math.sin(swing) * len * 0.42;
    const fy = y + len - Math.max(0, Math.cos(swing)) * len * 0.16;
    limb(g, x, y, fx, fy, w, col);
    ell(g, fx + w * 0.35, fy + 0.6, w * 0.85, w * 0.42); fill(g, footCol || col);
  }
  function wingShape(g, sx, sy, len, flap, colMembrane, colEdge) {
    const tx = sx + len, ty = sy - len * 0.62 * flap - len * 0.18;
    const mx = sx + len * 0.45, my = sy - len * 0.5 * flap + len * 0.05;
    g.beginPath();
    g.moveTo(sx, sy);
    g.quadraticCurveTo(mx, my, tx, ty);
    g.quadraticCurveTo(tx - len * 0.28, ty + len * 0.34, sx + len * 0.34, sy + len * 0.3);
    g.quadraticCurveTo(sx + len * 0.16, sy + len * 0.42, sx, sy + len * 0.34);
    g.closePath();
    fill(g, colMembrane); stroke(g, colEdge, 1.6);
  }

  // ---------- rigs (local space: feet at y=0, facing +x) ----------

  function drawSlime(g, P, ph, atk) {
    const sq = Math.sin(ph * 2) * 0.07 + (atk != null ? Math.sin(atk * Math.PI) * 0.12 : 0);
    g.save(); g.scale(1 + sq, 1 - sq * 0.8);
    // dome body
    g.beginPath();
    g.moveTo(-17, 0);
    g.bezierCurveTo(-17, -12, -10, -20, 0, -20);
    g.bezierCurveTo(10, -20, 17, -12, 17, 0);
    g.quadraticCurveTo(0, 2.6, -17, 0);
    g.closePath();
    const grad = g.createLinearGradient(0, -20, 0, 2);
    grad.addColorStop(0, P.light); grad.addColorStop(0.55, P.body); grad.addColorStop(1, P.dark);
    fill(g, grad); stroke(g, P.darker, 1.6);
    // gloss
    ell(g, -6, -13, 5.5, 3.2, -0.5); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fill();
    // face (biased toward facing dir)
    eye(g, -1.5, -10.5, 3.1); eye(g, 6.5, -10.5, 2.7);
    g.beginPath(); g.arc(4.5, -6.4, 3.4, 0.15 * Math.PI, 0.9 * Math.PI); stroke(g, '#1e4d16', 1.7);
    ell(g, -8.5, -7, 2.6, 1.6); g.fillStyle = 'rgba(255,120,130,0.5)'; g.fill();
    ell(g, 11.5, -7, 2.6, 1.6); g.fillStyle = 'rgba(255,120,130,0.5)'; g.fill();
    if (P.tier >= 2) { // berry sprout
      limb(g, -7, -18, -9, -23, 1.6, '#2e7d32');
      ell(g, -9, -21, 3.4, 1.6, -0.6); fill(g, '#43a047');
      circ(g, -10, -24.5, 3.1); fill(g, P.accent); stroke(g, shade('#e5484d', 0.6), 1);
      circ(g, -11, -25.5, 1); fill(g, 'rgba(255,255,255,0.7)');
    }
    g.restore();
    if (P.tier >= 3) crown(g, 1, -21.5, 0.95);
  }

  function drawWolf(g, P, ph, atk) {
    const bob = Math.abs(Math.sin(ph)) * 1.4;
    const wag = Math.sin(ph * 2) * 3.2;
    const pounce = atk != null ? Math.sin(atk * Math.PI) : 0;
    g.save(); g.translate(0, -bob); g.rotate(-pounce * 0.1);
    // tail
    g.beginPath(); g.moveTo(-14, -17);
    g.quadraticCurveTo(-23, -20 - wag * 0.4, -25, -13 - wag);
    stroke(g, P.dark, 5.5);
    g.beginPath(); g.moveTo(-14, -17);
    g.quadraticCurveTo(-22, -19 - wag * 0.3, -24, -14 - wag * 0.9);
    stroke(g, P.body, 3.4);
    // far legs
    leg(g, -9, -13, 12.5, ph + Math.PI, 4.6, P.darker);
    leg(g, 10, -13, 12.5, ph, 4.6, P.darker);
    // body
    ell(g, 0, -17, 17.5, 9.8); 
    const bg = g.createLinearGradient(0, -27, 0, -8);
    bg.addColorStop(0, P.light); bg.addColorStop(1, P.body);
    fill(g, bg); stroke(g, P.darker, 1.7);
    ell(g, 1, -12.5, 12, 4.6); fill(g, P.belly);
    // near legs
    leg(g, -11, -13, 12.5, ph, 4.8, P.body);
    leg(g, 12, -13, 12.5, ph + Math.PI, 4.8, P.body);
    // mane (tier3) / cheek tuft
    if (P.tier >= 3) {
      poly(g, [8, -27, 13, -30, 13, -24, 17, -27, 16, -20, 19, -21, 15, -15, 10, -18]);
      fill(g, P.darker);
    }
    // head
    g.save(); g.translate(15, -22); g.rotate(pounce * 0.16);
    // far ear
    poly(g, [-3, -5, 0, -12, 4, -5]); fill(g, P.darker);
    // skull
    ell(g, 0, 0, 8.6, 7.6); fill(g, P.body); stroke(g, P.darker, 1.6);
    // snout
    poly(g, [4, -3.4, 13.5, -1.2, 13.8, 1.8, 6, 3.4]); fill(g, P.light); stroke(g, P.darker, 1.3);
    ell(g, 12.6, -1, 2.1, 1.5); fill(g, '#23232c'); // nose
    g.beginPath(); g.moveTo(6, 3); g.quadraticCurveTo(10, 4.6, 12.8, 3); stroke(g, P.darker, 1.2); // mouth
    // ear (near)
    poly(g, [-6, -4, -3, -12.5, 2.5, -5.5]); fill(g, P.body); stroke(g, P.darker, 1.3);
    poly(g, [-4.2, -5.5, -3, -10, 0.6, -5.8]); fill(g, '#f3b8c6');
    // eye + brow
    eye(g, 3.4, -1.6, 2.1);
    limb(g, 0.8, -4.4, 5.6, -3.6, 1.5, P.darker);
    if (P.tier >= 3) limb(g, 9.5, -3.4, 11.5, -0.6, 1.3, '#e5484d'); // scar
    g.restore();
    // back spikes (tier2+)
    if (P.tier >= 2) {
      g.fillStyle = P.darker;
      [[-10, -25], [-4, -26.6], [2, -26.6]].forEach(function (p) {
        poly(g, [p[0] - 2.4, p[1] + 3, p[0], p[1] - 3.4, p[0] + 2.4, p[1] + 3]); fill(g, P.darker);
      });
    }
    g.restore();
    if (P.tier >= 3) crown(g, 16, -33, 0.8, 0.1);
  }

  function drawBat(g, P, ph, atk) {
    const flap = 0.5 + 0.5 * Math.sin(ph * 4);
    const swoop = atk != null ? Math.sin(atk * Math.PI) : 0;
    g.save(); g.translate(0, -6 - Math.sin(ph * 4 + 0.6) * 1.6 - swoop * 3);
    // far wing
    g.save(); g.translate(-3, -17); g.scale(-1, 1); wingShape(g, 0, 0, 19, flap * 0.85 + 0.1, P.darker, P.darker); g.restore();
    // feet dangling
    limb(g, -3, -6, -4.5, -0.5, 2, P.darker); limb(g, 3, -6, 4.5, -0.5, 2, P.darker);
    // body
    ell(g, 0, -13, 8.2, 9.4); fill(g, P.body); stroke(g, P.darker, 1.6);
    ell(g, 1.5, -10.5, 5, 6); fill(g, P.belly);
    // near wing
    wingShape(g, 4, -17, 20, flap, P.accent, P.darker);
    // ears
    poly(g, [-7, -19, -5, -27, -1, -20]); fill(g, P.body); stroke(g, P.darker, 1.2);
    poly(g, [1, -21, 5, -28, 7, -19]); fill(g, P.body); stroke(g, P.darker, 1.2);
    if (P.tier >= 2) { // little horns
      g.beginPath(); g.arc(-6, -21, 3.4, Math.PI * 0.9, Math.PI * 1.9); stroke(g, '#f2e4c8', 2.4);
      g.beginPath(); g.arc(6, -22, 3.4, Math.PI * 1.1, Math.PI * 2.1); stroke(g, '#f2e4c8', 2.4);
    }
    // face
    eye(g, 0.5, -15.5, 2.3, '#c11414'); eye(g, 5.5, -15.2, 2, '#c11414');
    g.beginPath(); g.arc(4.2, -10.5, 3.2, 0.1 * Math.PI, 0.85 * Math.PI); stroke(g, P.darker, 1.4);
    poly(g, [3.2, -9.6, 4.3, -7.2, 5.4, -9.8]); fill(g, '#ffffff'); // fang
    poly(g, [6.4, -9.8, 7.3, -7.8, 8.2, -10]); fill(g, '#ffffff');
    g.restore();
    if (P.tier >= 3) crown(g, 1, -26.5, 0.8);
  }

  function drawGoblin(g, P, ph, atk) {
    const lunge = atk != null ? Math.sin(atk * Math.PI) : 0;
    const bob = Math.abs(Math.sin(ph)) * 1.2;
    g.save(); g.translate(lunge * 4, -bob);
    // far arm + far leg
    limb(g, -2, -20, -4 + Math.sin(ph + Math.PI) * 4, -11, 4.2, P.darker);
    leg(g, -3, -12, 11.5, ph + Math.PI, 4.2, P.darker, '#6d4c41');
    // body
    ell(g, 0, -17, 7.6, 9); fill(g, P.body); stroke(g, P.darker, 1.6);
    ell(g, 1.2, -14.5, 4.6, 5.4); fill(g, P.belly);
    // loincloth + belt
    poly(g, [-5, -12.5, 6, -12.5, 3.5, -6.5, -2.5, -6.5]); fill(g, P.accent);
    g.fillStyle = shade('#8d6e63', 0.8); g.fillRect(-6.5, -13.6, 13, 2.6);
    // near leg
    leg(g, 3, -12, 11.5, ph, 4.4, P.body, '#6d4c41');
    // spear arm (front)
    const handX = 8 + lunge * 6, handY = -14 - lunge * 2 + Math.sin(ph) * 1.2;
    limb(g, 3, -20, handX, handY, 4.4, P.light);
    // spear
    g.save(); g.translate(handX, handY); g.rotate(-0.9 + lunge * 0.75);
    limb(g, 0, 7, 0, -13, 2.2, '#8d6e63');
    poly(g, [-2.2, -13, 0, -19.5, 2.2, -13]); fill(g, '#cfd8dc'); stroke(g, '#78909c', 1);
    g.restore();
    // head
    g.save(); g.translate(3, -26 + bob * 0.4);
    // back ear (big, pointing back)
    poly(g, [-4, -2, -15, -5.5, -5, 3.5]); fill(g, P.dark); stroke(g, P.darker, 1.2);
    poly(g, [-5.5, -0.8, -12.5, -3.6, -5.8, 2]); fill(g, '#f3b8c6');
    // skull
    ell(g, 0, 0, 8.4, 7.8); fill(g, P.body); stroke(g, P.darker, 1.6);
    // long nose
    poly(g, [6, -1.5, 12.5, 0.6, 6.2, 2.4]); fill(g, P.light); stroke(g, P.darker, 1.1);
    // front ear
    poly(g, [5, -4, 13, -5, 7, 1]); fill(g, P.body); stroke(g, P.darker, 1.1);
    // eyes (angry)
    eye(g, 1.2, -0.8, 2); eye(g, 5.4, -0.8, 1.8);
    limb(g, -1, -3.6, 3.4, -2.4, 1.5, P.darker); limb(g, 3.6, -2.4, 7.6, -3.4, 1.5, P.darker);
    // grin + fang
    g.beginPath(); g.arc(2.6, 2.6, 3.6, 0.1 * Math.PI, 0.8 * Math.PI); stroke(g, P.darker, 1.4);
    poly(g, [1.2, 3.6, 2.2, 5.6, 3.2, 3.8]); fill(g, '#fff');
    if (P.tier >= 2) { // cap helmet
      g.beginPath(); g.arc(0, -1, 8.6, Math.PI, Math.PI * 2); fill(g, '#90a4ae'); stroke(g, '#546e7a', 1.3);
      ell(g, 1, -0.8, 9.4, 2.2); fill(g, '#78909c');
    }
    if (P.tier >= 3) { // feathers
      [[-3, '#e5484d'], [0, '#ffcc4d'], [3, '#3f8fe5']].forEach(function (f, i) {
        g.save(); g.translate(f[0], -8.5); g.rotate((i - 1) * 0.35);
        ell(g, 0, -3.4, 1.7, 3.8); fill(g, f[1]); g.restore();
      });
    }
    g.restore();
    g.restore();
  }

  function drawOgre(g, P, ph, atk) {
    const bob = Math.abs(Math.sin(ph)) * 0.9;
    const swing = atk != null ? atk : 0; // 0 raise -> 1 strike... use sin curve
    const raise = atk != null ? Math.sin(Math.min(1, atk * 1.15) * Math.PI) : 0;
    g.save(); g.translate(0, -bob);
    // far leg + arm
    leg(g, -7, -15, 14.5, ph + Math.PI, 6.4, P.darker, '#5d4037');
    limb(g, -8, -25, -11 + Math.sin(ph) * 3, -14, 6, P.darker);
    // torso
    ell(g, 0, -23, 13.5, 12.5, 0.12);
    const tg = g.createLinearGradient(0, -36, 0, -11);
    tg.addColorStop(0, P.light); tg.addColorStop(1, P.body);
    fill(g, tg); stroke(g, P.darker, 1.8);
    ell(g, 2.5, -18, 8.6, 8); fill(g, P.belly);
    // strap
    g.save(); g.rotate(0.5); g.fillStyle = P.accent; g.fillRect(-16, -30, 32, 4.6); g.restore();
    // near leg
    leg(g, 6, -15, 14.5, ph, 6.8, P.body, '#5d4037');
    // club arm: fist swings overhead -> down
    const shoulderX = 9, shoulderY = -28;
    const armAng = -2.1 + raise * 2.3 + Math.sin(ph) * 0.18; // radians-ish path
    const fistX = shoulderX + Math.sin(armAng) * 13 + 4;
    const fistY = shoulderY - Math.cos(armAng) * 10 - 2;
    limb(g, shoulderX, shoulderY, fistX, fistY, 7, P.body);
    circ(g, fistX, fistY, 4.2); fill(g, P.light);
    // club
    g.save(); g.translate(fistX, fistY); g.rotate(armAng + 2.6);
    poly(g, [-3.4, 2, -2.2, -17, 2.2, -17, 3.4, 2]); fill(g, '#8d6e63'); stroke(g, '#5d4037', 1.4);
    ell(g, 0, -18, 3.4, 2.4); fill(g, '#a1887f');
    g.restore();
    // shoulder spikes (tier2+)
    if (P.tier >= 2) {
      g.fillStyle = '#b0bec5';
      [[2, -35], [7, -36], [12, -34]].forEach(function (p) {
        poly(g, [p[0] - 2, p[1] + 3, p[0], p[1] - 4.4, p[0] + 2, p[1] + 3]); fill(g, '#b0bec5'); stroke(g, '#607d8b', 0.9);
      });
    }
    // head (small, underbite)
    g.save(); g.translate(5, -35.5);
    ell(g, 0, 0, 7, 6.4); fill(g, P.body); stroke(g, P.darker, 1.7);
    // jaw
    poly(g, [-2, 3.4, 7.5, 3.2, 6.4, 6.4, -1, 6.2]); fill(g, P.dark);
    poly(g, [3.4, 3.2, 4.4, 0.8, 5.4, 3.2]); fill(g, '#fff'); // tusk
    poly(g, [6.4, 3.4, 7.2, 1.6, 8, 3.6]); fill(g, '#fff');
    // angry eyes + unibrow
    eye(g, 1, -1.5, 1.9); eye(g, 5, -1.5, 1.7);
    limb(g, -2, -4.4, 7.4, -3.4, 2.2, P.darker);
    circ(g, -3, -3, 2.6); fill(g, P.light); // floppy ear
    if (P.tier >= 3) { // horned helmet
      g.beginPath(); g.arc(0, -0.5, 7.2, Math.PI * 1.02, Math.PI * 1.98); fill(g, '#78909c'); stroke(g, '#455a64', 1.2);
      g.beginPath(); g.arc(-6.4, -4.5, 4.6, Math.PI * 0.7, Math.PI * 1.7); stroke(g, '#f2e4c8', 2.8);
      g.beginPath(); g.arc(6.6, -4.5, 4.6, Math.PI * 1.3, Math.PI * 2.3); stroke(g, '#f2e4c8', 2.8);
    }
    g.restore();
    g.restore();
  }

  function drawDragon(g, P, ph, atk) {
    const bob = Math.abs(Math.sin(ph)) * 1.1;
    const flap = 0.5 + 0.5 * Math.sin(ph * 1.6);
    const sway = Math.sin(ph * 1.3) * 3;
    const bite = atk != null ? Math.sin(atk * Math.PI) : 0;
    const wingScale = P.tier >= 3 ? 1.28 : 1;
    g.save(); g.translate(0, -bob);
    // tail
    g.beginPath(); g.moveTo(-14, -16);
    g.quadraticCurveTo(-25, -14 + sway * 0.5, -31, -8 + sway);
    stroke(g, P.dark, 5);
    // spade tail tip
    g.save(); g.translate(-31, -8 + sway); g.rotate(0.7 + sway * 0.04);
    poly(g, [0, -5, 3.4, 0, 0, 5, -3.4, 0]); fill(g, P.accent); stroke(g, P.darker, 1);
    g.restore();
    // far wing
    g.save(); g.translate(-4, -24); g.scale(-0.8, 0.8);
    wingShape(g, 0, 0, 20 * wingScale, flap * 0.8, P.darker, P.darker);
    g.restore();
    // far legs
    leg(g, -9, -13, 12.5, ph + Math.PI, 5, P.darker);
    leg(g, 11, -13, 12.5, ph, 5, P.darker);
    // body
    ell(g, 0, -17, 17, 10, -0.04);
    const dg = g.createLinearGradient(0, -27, 0, -7);
    dg.addColorStop(0, P.light); dg.addColorStop(1, P.body);
    fill(g, dg); stroke(g, P.darker, 1.7);
    // belly plates
    g.save();
    ell(g, 2, -11.5, 11.5, 5); fill(g, P.belly);
    g.clip();
    g.strokeStyle = shade('#c98a4b', 0.85); g.lineWidth = 1.4;
    [-6, -1, 4, 9].forEach(function (bx) { g.beginPath(); g.moveTo(bx, -18); g.lineTo(bx, -6); g.stroke(); });
    g.restore();
    // near wing
    wingShape(g, -2, -24, 23 * wingScale, flap, P.accent, P.darker);
    // near legs
    leg(g, -11, -13, 12.5, ph, 5.4, P.body);
    leg(g, 13, -13, 12.5, ph + Math.PI, 5.4, P.body);
    // spine spikes
    g.fillStyle = '#f2e4c8';
    [[-12, -24.5, 3.6], [-6, -26.5, 4.2], [0, -27, 4.4], [6, -26.5, 4.2], [11, -25, 3.6]].forEach(function (s) {
      if (P.tier === 1 && s[2] < 4) return;
      poly(g, [s[0] - s[2] * 0.55, s[1] + 3, s[0], s[1] - s[2], s[0] + s[2] * 0.55, s[1] + 3]);
      fill(g, '#f2e4c8'); stroke(g, '#b08968', 0.9);
    });
    // neck + head
    g.save(); g.translate(14, -21); g.rotate(-0.12 - bite * 0.22);
    limb(g, -4, 3, 4, -2, 9, P.body);
    g.translate(7, -4);
    // horns sweeping back
    g.beginPath(); g.arc(-1, -2, 6, Math.PI * 0.95, Math.PI * 1.65); stroke(g, '#f2e4c8', 3);
    g.beginPath(); g.arc(-4.5, -0.5, 4.6, Math.PI * 0.9, Math.PI * 1.6); stroke(g, '#e8d5b0', 2.4);
    // skull + snout
    ell(g, 2, 0, 8.6, 6.2, 0.08); fill(g, P.body); stroke(g, P.darker, 1.5);
    poly(g, [6, -2.6, 15, -0.6, 14.6, 2.6, 7, 3.2]); fill(g, P.light); stroke(g, P.darker, 1.2);
    circ(g, 13.4, -0.8, 1.1); fill(g, P.darker); // nostril
    // jaw w/ teeth
    poly(g, [5, 3, 14, 2.8, 13.4, 4.8, 6.5, 5]); fill(g, P.dark);
    poly(g, [12.6, 2.6, 13.4, 4.6, 14.2, 2.8]); fill(g, '#fff');
    poly(g, [9.4, 2.8, 10.2, 4.4, 11, 3]); fill(g, '#fff');
    // eye (amber, slit)
    ell(g, 3.2, -1.8, 2.4, 2.6); fill(g, '#ffb300');
    ell(g, 3.2, -1.8, 0.9, 2); fill(g, '#1b1b22');
    circ(g, 2.6, -2.8, 0.7); fill(g, '#fff');
    // ear frill spikes
    poly(g, [-5, 1, -8.5, 2.6, -5.4, 4]); fill(g, P.accent);
    poly(g, [-4, 3.4, -7, 6, -3.4, 6.2]); fill(g, P.accent);
    if (bite > 0.6 && P.tier >= 2) { // fire glow in mouth
      ell(g, 12.5, 1.6, 3.4 * bite, 2.4 * bite);
      g.fillStyle = 'rgba(255,140,40,0.75)'; g.fill();
    }
    g.restore();
    g.restore();
  }

  const RIGS = { slime: drawSlime, wolf: drawWolf, bat: drawBat, goblin: drawGoblin, ogre: drawOgre, dragon: drawDragon };

  // hybrid extras: wings/horns/ears borrowed from the second parent
  function drawHybridExtras(g, P, spec, ph) {
    const second = spec.species2;
    if (!second) return;
    if ((second === 'bat' || second === 'dragon') && spec.species !== 'dragon' && spec.species !== 'bat') {
      const flap = 0.5 + 0.5 * Math.sin(ph * 4);
      wingShape(g, -6, -24, 15, flap, P.accent, P.darker);
    }
    if (second === 'dragon' || second === 'ogre') {
      g.beginPath(); g.arc(6, -29, 4.4, Math.PI * 1.05, Math.PI * 1.95); stroke(g, '#f2e4c8', 2.6);
      g.beginPath(); g.arc(11, -29, 4, Math.PI * 1.1, Math.PI * 2); stroke(g, '#f2e4c8', 2.2);
    }
    if (second === 'wolf' || second === 'goblin') {
      poly(g, [2, -32, 4, -39, 8, -33]); fill(g, P.body); stroke(g, P.darker, 1.1);
      poly(g, [9, -32, 12, -38, 14, -31]); fill(g, P.body); stroke(g, P.darker, 1.1);
    }
  }

  /**
   * Draw a creature.
   * spec: {species, tier, hybrid, species2, color}
   * opts: {x, y(feet), r, facing, phase, atk(0..1|null), boss, flash(0..1), alpha}
   */
  function drawCreature(g, spec, opts) {
    const P = palFor(spec);
    const rig = RIGS[spec.species] || drawSlime;
    const s = (opts.r || 16) / 16;
    g.save();
    g.globalAlpha = opts.alpha != null ? opts.alpha : 1;
    g.translate(opts.x, opts.y);
    if (opts.dying != null) g.rotate(-opts.facing * opts.dying * 1.35);
    g.scale(opts.facing * s, s);
    rig(g, P, opts.phase || 0, opts.atk != null ? opts.atk : null);
    if (spec.hybrid) drawHybridExtras(g, P, spec, opts.phase || 0);
    const crownY = { wolf: -33, bat: -29, goblin: -36, ogre: -44, dragon: -32 }[spec.species];
    if (opts.boss && crownY) crown(g, 2, crownY, 1.05, 0.08);
    g.restore();
    if (opts.flash && opts.flash > 0) {
      g.save();
      g.globalAlpha = Math.min(0.65, opts.flash * 2.4);
      g.translate(opts.x, opts.y);
      ell(g, 0, -opts.r * 1.05, opts.r * 1.25, opts.r * 1.15); fill(g, '#ffffff');
      g.restore();
    }
  }

  // static portrait into a small canvas (tray / lab cards)
  function portrait(canvas, spec) {
    const g = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    g.clearRect(0, 0, w, h);
    const bossy = (spec.tier || 1) >= 3;
    drawCreature(g, spec, {
      x: w / 2 - (spec.species === 'dragon' || spec.species === 'wolf' ? 2 : 0),
      y: h - 4, r: Math.min(w, h) * 0.34, facing: 1,
      phase: 0.7, atk: bossy ? 0.35 : null, boss: false,
    });
  }

  return { drawCreature: drawCreature, portrait: portrait, palFor: palFor };
})();
