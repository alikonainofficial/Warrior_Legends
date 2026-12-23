/*
 * scene.js — draws a room. What never moves is baked once per room, liquid is redrawn 12 times a second into its
 * own canvas, light that stands still is cached until the room changes, and only the rest is drawn every frame.
 * View.draw(ctx, ms) paints a 480x352 buffer. It shows a state; it never decides rules. Defines the global SCENE.
 *   view.s     the state to show            view.hero  { x, y, face, walk, swing, pose, relic, cape, gear }, or nothing: stand at s.at
 *   view.duel  { i, x, y, hit, white } moves the foe on tile i while it fights; view.pulse(i) shakes a price that was refused
 *   view.mark  a tile to point at     view.route { tiles, warm } dots on the floor     view.lost  his lantern gutters
 *   view.window [x, width]: the part of the room that will be seen, or null for all of it
 *   view.happen(event)  play the effect of a RULES event        view.low / view.calm  fewer effects / reduced motion
 */
(function (root) {
'use strict';
var A = root.ART, T = 32, RU = root.RULES, C = A.R, TAU = Math.PI * 2;
function cv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rgb(a) { return 'rgb(' + a[0] + ',' + a[1] + ',' + a[2] + ')'; }
function hash(x, y, s) { var h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function noise(x, y, s) { var a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  var p = hash(a, b, s), q = hash(a + 1, b, s), r = hash(a, b + 1, s), t = hash(a + 1, b + 1, s); return (p + (q - p) * u) * (1 - v) + (r + (t - r) * u) * v; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }

var LOOK = {
  crypt: { page: '#0b0918', floor: ['#2a2740', '#37334f', '#454060', '#544e70', '#686182'], wall: ['#1d1830', '#332b4c', '#4a3f66', '#655880', '#8a7ba0'], cap: ['#0f0c1c', '#171329', '#221c38'], ambient: [112, 106, 164], hero: [255, 214, 150], lamp: [255, 158, 74], liquid: ['#07060f', '#0b0918', '#100d20', '#171230'], glow: null },
  deep: { page: '#04111a', floor: ['#16303a', '#1f414a', '#2b565b', '#3a6d6c', '#54877e'], wall: ['#0e222e', '#1a3a44', '#28545a', '#3e7470', '#669a88'], cap: ['#071219', '#0c1d26', '#133039'], ambient: [84, 134, 150], hero: [255, 226, 170], lamp: [92, 255, 214], liquid: ['#0a2d4a', '#0f4569', '#1a6a8c', '#5cc8d2'], glow: [40, 150, 170] },
  forge: { page: '#0f0709', floor: ['#1f1720', '#2d222b', '#3d2f38', '#504047', '#6b575a'], wall: ['#20131a', '#3a2229', '#573239', '#7a4a48', '#a86f5c'], cap: ['#0e080c', '#170d12', '#24141a'], ambient: [140, 96, 102], hero: [255, 224, 176], lamp: [255, 120, 40], liquid: ['#a51c14', '#e24a12', '#ff8a1e', '#ffe27a'], glow: [255, 92, 20] }
};
function solid(ch) { return ch === '#' || ch === ','; }
function look2(P) { return function (x, y) { return x < 0 || y < 0 || x >= P.cols || y >= P.rows ? '#' : P.cells[y * P.cols + x]; }; }

// ---------------------------------------------------------------- the world outside the walls: faint, and only where no room is near
function beyond(kind, x, y, phase, seed, look) {
  var cp = look.cp, wl = look.wl, u, v, n, k;
  if (kind === 'crypt') {                                       // a hall of arches, going on for ever
    var row = Math.floor(y / 62); u = x % 48 - 24; v = y - row * 62; n = noise(x / 19, y / 19, seed + 31);
    var d = v < 26 ? Math.hypot(u / 16, (v - 26) / 19) : Math.abs(u) / 16, base = v > 56;
    if (!base && d < 1) return mix(cp[0], cp[1], clamp((v - 8) / 90, 0, 1) * .5);
    if (!base && d < 1.12) return mix(wl[1], wl[2], .25 + n * .3);
    if (base && v < 58) return mix(cp[2], wl[1], .7);
    return mix(cp[1], wl[0], .5 + (n - .5) * .8 + (hash(x, y, seed) - .5) * .12);
  }
  if (kind === 'deep') {                                        // open water, with light moving slowly through it
    var a = phase * TAU; n = Math.abs(noise(x / 21 + Math.cos(a) * .55, y / 12 + Math.sin(a) * .55, seed + 40) - .5); k = noise(x / 60, y / 50, seed + 41);
    var line = clamp(1 - n / .06, 0, 1) * clamp(k * 2.6 - .6, 0, 1);
    return mix(mix(cp[0], [10, 38, 54], k * .8), [44, 120, 132], (line > .62 ? .72 : line > .28 ? .36 : 0));
  }
  row = Math.floor((y + 6) / 45); u = (x + 16) % 64 - 32; v = y + 6 - row * 45; var col = Math.floor((x + 16) / 64), id = hash(col, row, seed + 50);   // furnaces, far off
  var m = v < 26 ? Math.hypot(u / 9, (v - 26) / 9) : Math.abs(u) / 9, glow = .5 + .5 * Math.sin((phase + id) * TAU);
  if (id > .3 && v < 35 && m < 1) return mix([70, 20, 14], [214, 92, 30], clamp((v - 14) / 20, 0, 1) * (.45 + glow * .4) + (m < .6 && v > 25 ? .16 : 0));
  if (id > .3 && v < 36 && m < 1.3) return mix(cp[2], wl[1], .75);
  k = clamp(1 - Math.hypot(u / 30, (v - 28) / 24), 0, 1); n = (Math.abs(u) > 26 && Math.abs(u) < 30) ? .5 : 0;
  return mix(mix(cp[0], cp[2], noise(x / 15, y / 15, seed + 51) * .8 + n), [96, 30, 18], id > .3 ? k * (.22 + glow * .16) : 0);
}

// ---------------------------------------------------------------- static layers: baked once per room
function bake(P, look, seed, kind, lamps) {
  var W = P.cols * T, H = P.rows * T, c = cv(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data, frames = kind === 'crypt' ? 1 : 4, back = [], at = look2(P);
  var fl = look.floor.map(A.hex), wl = look.wall.map(A.hex), cp = look.cap.map(A.hex), L3 = { cp: cp, wl: wl }, pg = A.hex(look.page), edge = pg.map(function (v, i) { return Math.min(255, v / look.ambient[i] * 255); });
  for (var fr = 0; fr < frames; fr++) back.push(g.createImageData(W, H));
  function set(x, y, q) { var i = (y * W + x) * 4; d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; d[i + 3] = 255; }
  function pick(r, v) { return r[Math.max(0, Math.min(r.length - 1, Math.round(v * (r.length - 1))))]; }
  function away(x, y, tx, ty) {                                 // pixels to the nearest open tile
    var best = 99; for (var j = -2; j < 3; j++) for (var i = -2; i < 3; i++) if (!solid(at(tx + i, ty + j))) { var ex = Math.max((tx + i) * T - x, 0, x - (tx + i) * T - 31), ey = Math.max((ty + j) * T - 23 - y, 0, y - (ty + j) * T - 31); best = Math.min(best, Math.hypot(ex, ey)); } return best; }
  for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
    var tx = x >> 5, ty = y >> 5, ch = at(tx, ty), px = x & 31, py = y & 31, n = noise(x / 5, y / 5, seed), n2 = noise(x / 23, y / 23, seed + 5), g1 = hash(x, y, seed);
    if (ch === '_') continue;
    if (solid(ch)) {
      var below = at(tx, ty + 1), front = !solid(below);
      if (front && py >= 9) {                                   // wall face: courses of stone, lit at the top
        var fy = py - 9, bh = kind === 'deep' ? 6 : 8, row = Math.floor(fy / bh), bw = kind === 'forge' ? 32 : kind === 'deep' ? 12 : 16, off = (row & 1) * bw / 2;
        var bx = ((x + off) % bw + bw) % bw, by = fy % bh, id = hash(Math.floor((x + off) / bw), row + ty * 7, seed), v = 0.5 + (id - 0.5) * 0.28 + (n - 0.5) * 0.3 - fy / 23 * 0.22;
        if (bx < 1 || by < 1) v = 0.08; else if (by === 1 || bx === 1) v += 0.24; else if (by === bh - 1 || bx === bw - 1) v -= 0.16;
        if (ch === ',') { var jag = 15 + Math.round(Math.sin(py * 0.9) * 1.6 + Math.sin(py * 0.37) * 2.2); if (py > 10 && px === jag) v = 0; else if (py > 10 && px === jag + 1) v += .3; else if (py > 17 && py < 24 && px === jag + 27 - py) v = 0; }   // the tell-tale crack
        if (ch !== ',' && kind === 'deep' && noise(x / 7, y / 11, seed + 9) > 0.62) { set(x, y, C.moss[Math.max(0, Math.min(4, Math.round(v * 4)))]); continue; }
        if (kind === 'forge' && (bx === 4 || bx === 27) && by === 4) v = 0.95;
        set(x, y, pick(wl, v));
      } else {                                                  // wall top
        var e = 0.35 + (n2 - 0.5) * 0.9 + (g1 - 0.5) * 0.12;
        var rim = (front && py >= 6) || (!solid(at(tx, ty - 1)) && py < 2) || (!solid(at(tx - 1, ty)) && px < 2) || (!solid(at(tx + 1, ty)) && px > 29);
        set(x, y, rim ? wl[front && py === 8 ? 4 : 3] : pick(cp, e)); if (rim && front && py < 8) set(x, y, wl[2]);
        if (ch === ',') { var my = 15 + Math.round(Math.sin(px * .8) * 1.7 + Math.sin(px * .31) * 2); if (Math.abs(py - my) < 9 && !rim) set(x, y, mix(cp[2], wl[1], .55 - Math.abs(py - my) / 18)); if (py === my) set(x, y, wl[4]); else if (py === my + 1) set(x, y, [4, 3, 8]); else if (px > 18 && px < 24 && py === my + px - 18) set(x, y, wl[3]); }
        else if (!rim) { var far = away(x, y, tx, ty), al = clamp((far - 9) / 16, 0, 1); if (al > 0) for (fr = 0; fr < frames; fr++) { var q = beyond(kind, x, y, fr / frames, seed, L3), z = (y * W + x) * 4, b = back[fr].data; b[z] = q[0]; b[z + 1] = q[1]; b[z + 2] = q[2]; b[z + 3] = al * 255; } }
      }
    } else {                                                    // floor
      var v2 = 0.45 + (n - 0.5) * 0.34 + (n2 - 0.5) * 0.5;
      if (kind === 'crypt') { var sx = px, sy = py, cut = hash(tx, ty, seed + 3); if (cut > 0.45) { sx = px & 15; } if (cut > 0.7 || cut < 0.2) sy = py & 15; v2 += (hash(tx * 2 + (cut > .45 ? px >> 4 : 0), ty * 2 + (cut > .7 || cut < .2 ? py >> 4 : 0), seed) - .5) * .3; if (sx === 0 || sy === 0) v2 = 0.02; else if (sx === 1 || sy === 1) v2 += 0.2; }
      if (kind === 'deep') { var q2 = 10, ox = (Math.floor(y / 8) & 1) * 5, bx2 = (x + ox) % q2, by2 = y % 8; v2 += (hash(Math.floor((x + ox) / q2), Math.floor(y / 8), seed) - .5) * .5; if (!bx2 || !by2) v2 -= 0.4; else if (bx2 === 1 || by2 === 1) v2 += 0.16; }
      if (kind === 'forge') { if (px === 0 || py === 0) v2 = 0; else if (px === 1 || py === 1) v2 += 0.24; else if (((px === 4 || px === 27) && (py === 4 || py === 27))) v2 = 1; else if (hash(tx, ty, seed + 8) > .62 && (px + py) % 8 < 2 && px > 5 && px < 27 && py > 5 && py < 27) v2 -= .3; }
      var sh = 1; if (solid(at(tx, ty - 1))) sh *= 0.42 + 0.58 * Math.min(1, py / 11); if (solid(at(tx - 1, ty))) sh *= 0.68 + 0.32 * Math.min(1, px / 7); if (solid(at(tx + 1, ty))) sh *= 0.84 + 0.16 * Math.min(1, (31 - px) / 5);
      var fc = pick(fl, v2); set(x, y, [fc[0] * sh, fc[1] * sh, fc[2] * sh]);
    }
  }
  [im].concat(back).forEach(function (m, k) {                   // the picture melts into the page at its edges
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) { var s = Math.min(x, W - 1 - x, y * 2.2, H - 1 - y); if (s >= 20) continue; var i = (y * W + x) * 4, u = 1 - s / 20; u *= u; for (var j = 0; j < 3; j++) m.data[i + j] += (edge[j] - m.data[i + j]) * u; }
  });
  g.putImageData(im, 0, 0);
  var R = { base: c, back: back.map(function (m) { var b = cv(W, H); b.getContext('2d').putImageData(m, 0, 0); return b; }), lights: [], drips: [], flames: [] };
  dress(g, P, look, seed, kind, lamps, R); return R;
}

// ---------------------------------------------------------------- dressing: small, dim, against walls, and never on or above an object
function dress(g, P, look, seed, kind, lamps, R) {
  var at = look2(P), lit = {}; lamps.forEach(function (l) { lit[(l[0] >> 5) + ',' + (l[1] >> 5)] = 1; });
  var bossAt = P.cells.indexOf('B'), bc = bossAt < 0 ? -9 : bossAt % P.cols, br = Math.floor(bossAt / P.cols);
  function draw(s, x, y, a) { g.globalAlpha = a || 1; g.drawImage(s.render(), x, y); g.globalAlpha = 1; }
  for (var r = 0; r < P.rows - 1; r++) for (var c = 1; c < P.cols - 1; c++) {
    var ch = at(c, r), X = c * T, Y = r * T, h = Math.abs(c - bc) < 2 && r <= br && r > br - 3 ? .5 : hash(c, r, seed + 77), h2 = hash(c, r, seed + 78), s, i;
    if (ch === '#' && !solid(at(c, r + 1)) && '._^v<>'.indexOf(at(c, r + 1)) >= 0 && !lit[c + ',' + r]) {      // on a wall face
      if (kind === 'crypt' && h < .2) {                         // a tomb set into the wall
        g.fillStyle = '#0b0815'; g.fillRect(X + 5, Y + 13, 22, 13); g.fillStyle = look.wall[3]; g.fillRect(X + 4, Y + 12, 24, 1); g.fillRect(X + 4, Y + 26, 24, 1); g.fillStyle = look.wall[1]; g.fillRect(X + 4, Y + 13, 1, 13); g.fillRect(X + 27, Y + 13, 1, 13);
        s = new A.Sprite(22, 13); if (h2 < .5) s.ball(5, 9, 2.6, 2.4, C.bone, -.28).limb(9, 11, .9, 18, 11, .9, C.bone, -.34).limb(10, 9, .8, 16, 9.4, .8, C.bone, -.4).dot(4, 9, '#120c1c', 1, 1).dot(6, 9, '#120c1c', 1, 1); else s.poly([[2, 7], [20, 7], [21, 13], [1, 13]], C.iron, .5, .2).limb(11, 8, .7, 11, 12, .7, C.bone, -.25).limb(9, 9.5, .7, 13, 9.5, .7, C.bone, -.25);
        g.drawImage(s.render('#0b0815'), X + 5, Y + 13);
      }
      if (kind === 'deep' && h < .34) {                         // weed hanging from the wall top
        s = new A.Sprite(30, 26); for (i = 0; i < 3 + h2 * 3; i++) { var q = 3 + hash(c, i, seed) * 24, len = 7 + hash(r, i, seed + 1) * 15; s.limb(q, 1, 1.5, q + Math.sin(i * 2) * 1.5, len * .6, 1.3, C.moss, -.16).limb(q + Math.sin(i * 2) * 1.5, len * .6, 1.3, q, len, .7, C.moss, -.08); } draw(s, X + 1, Y + 7, .92);
      }
      if (kind === 'forge' && h < .15) {                        // chains
        for (i = 0; i < 2; i++) { var cx = X + 9 + i * 13 + (h2 * 4 | 0), n = 5 + (hash(c, i, seed) * 5 | 0); for (var k = 0; k < n; k++) { g.fillStyle = '#0e080c'; g.fillRect(cx - 1, Y + 8 + k * 3, 4, 4); g.fillStyle = k & 1 ? '#6d5a5c' : '#8f7a78'; g.fillRect(cx, Y + 8 + k * 3, k & 1 ? 1 : 2, 3); } }
      } else if (kind === 'forge' && h < .3) {                  // a vent, breathing heat
        g.fillStyle = '#12090c'; g.fillRect(X + 8, Y + 14, 16, 11); for (i = 0; i < 3; i++) { g.fillStyle = ['#7c2412', '#c04a18', '#e87a28'][i]; g.fillRect(X + 10, Y + 16 + i * 3, 12, 1); } g.fillStyle = look.wall[3]; g.fillRect(X + 7, Y + 13, 18, 1); g.fillStyle = look.wall[2]; g.fillRect(X + 7, Y + 25, 18, 1); g.fillRect(X + 7, Y + 14, 1, 11); g.fillRect(X + 24, Y + 14, 1, 11);
        R.lights.push([X + 16, Y + 22, 30, [255, 104, 34], .5]);
      }
      if (kind === 'deep' && h > .8 && !solid(at(c, r + 1)) && at(c, r + 1) === '.') R.drips.push({ x: X + 6 + (h2 * 20 | 0), y0: Y + 12, y1: Y + 32 + 6 + (h * 50 % 8 | 0), off: h2 * 4000, every: 2600 + h * 2600 });
    }
    if (ch !== '.') continue;
    var up = solid(at(c, r - 1)), le = solid(at(c - 1, r)), ri = solid(at(c + 1, r)), near = up || le || ri, corner = up && (le || ri);
    if (kind === 'crypt') {
      if (corner && h < .55) web(g, le ? X : X + 32, Y - 23, le ? 1 : -1);
      if (corner && h >= .55 && h < .85) { var bxx = le ? X + 3 : X + 19; s = new A.Sprite(12, 12); s.ball(6, 10.6, 5.6, 1.5, C.bone, -.42).limb(2.5, 10, 1.1, 2.5, 7.6, 1, C.bone, -.3).limb(6.5, 10, 1.3, 6.5, 5.4, 1.2, C.bone, -.24).limb(10, 10.4, 1.1, 10, 8.8, 1, C.bone, -.34); draw(s, bxx, Y - 1); [[2.5, 6], [6.5, 4], [10, 7]].forEach(function (f, i) { R.flames.push([bxx + f[0], Y - 1 + f[1], i + c]); }); R.lights.push([bxx + 6, Y + 3, 38, [255, 170, 84], .62]); }
      if (near && !corner && h < .1) { s = new A.Sprite(18, 10); s.ball(5, 6, 3, 2.7, C.bone, -.26).dot(4, 6, '#1a1220', 1, 1).dot(6, 6, '#1a1220', 1, 1).limb(9, 8, .9, 15, 6, .9, C.bone, -.3); if (h2 > .5) s.limb(10, 5, .8, 14, 8.6, .8, C.bone, -.34); draw(s, X + 6, Y + (up ? 6 : 18), .85); }
      if (h > .95) { g.fillStyle = '#4c1030'; g.globalAlpha = .4; g.beginPath(); g.ellipse(X + 16, Y + 17, 8, 4, .3, 0, 7); g.fill(); g.fillRect(X + 24, Y + 22, 2, 1); g.fillRect(X + 6, Y + 12, 2, 2); g.globalAlpha = 1; }
      if (h > .3 && h < .42 && !near) { g.strokeStyle = 'rgba(12,9,24,.6)'; g.lineWidth = 1; g.beginPath(); var a = X + 6.5, b = Y + 8.5 + h2 * 10; g.moveTo(a, b); for (i = 0; i < 5; i++) { a += 4; b += (hash(i, c, r) - .45) * 7; g.lineTo(Math.round(a) + .5, Math.round(b) + .5); } g.stroke(); }
    }
    if (kind === 'deep') {
      if (near && h < .3) for (i = 0; i < (h2 > .5 ? 3 : 2); i++) { s = new A.Sprite(12, 14); var sz = 2.4 + hash(i, c, r) * 1.5; s.limb(6, 13, 1.1, 6, 8, 1, C.bone, -.2).ball(6, 6.6, sz + .8, sz, C.ghost, .02); g.drawImage(s.render(), (ri && !le ? X + 12 : X - 1) + i * 6, Y + (up ? -2 : 8) + (i & 1) * 5); if (!i) R.lights.push([(ri && !le ? X + 22 : X + 9), Y + 10, 24, [80, 170, 220], .4]); }
      if (h > .82) { g.fillStyle = 'rgba(92,200,210,.2)'; g.beginPath(); g.ellipse(X + 16, Y + 18, 8 + h2 * 5, 4 + h2 * 3, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(200,250,245,.35)'; g.fillRect(X + 11, Y + 16, 6, 1); }
    }
    if (kind === 'forge') {
      if (near && h < .13) { s = new A.Sprite(20, 11); s.ball(6, 7.6, 4.4, 3, C.slag, -.06).ball(12.6, 7, 4.8, 3.6, C.slag, 0).limb(9, 6, .7, 12, 8, .7, C.ember, -.05); draw(s, X + (ri ? 9 : 3), Y + (up ? 1 : 16)); }
      if (h > .9) { g.fillStyle = 'rgba(10,5,8,.35)'; g.beginPath(); g.ellipse(X + 16, Y + 16, 11, 7, .4, 0, 7); g.fill(); }
    }
  }
  if (kind === 'deep') for (r = 0; r < P.rows - 1; r++) for (c = 1; c < P.cols - 1; c++) {        // pipes along long walls
    var from = c; while (c < P.cols - 1 && at(c, r) === '#' && !solid(at(c, r + 1)) && !/[DMXB]/.test(at(c, r + 1))) c++;
    if (c - from < 3 || hash(from, r, seed + 90) > .62) continue; var x0 = from * T, x1 = c * T, py = r * T + 14;
    [['#071219', 0, 6], ['#2f4a4c', 1, 4], ['#7d9a86', 1, 1], ['#4f7068', 2, 1], ['#1c3338', 4, 1]].forEach(function (q) { g.fillStyle = q[0]; g.fillRect(x0, py + q[1], x1 - x0, q[2]); });
    for (var jx = x0 + 10; jx < x1 - 6; jx += 38) { g.fillStyle = '#071219'; g.fillRect(jx - 1, py - 1, 7, 8); g.fillStyle = '#8a5426'; g.fillRect(jx, py, 5, 6); g.fillStyle = '#c98a35'; g.fillRect(jx, py, 5, 1); }
  }
}
function web(g, x, y, k) { g.save(); g.translate(x, y); g.scale(k, 1); g.fillStyle = 'rgba(190,182,220,.34)'; for (var i = 0; i < 15; i++) { g.fillRect(i, 0, 1, 1); g.fillRect(0, i, 1, 1); if (i < 12) g.fillRect(i, i, 1, 1); if (i < 13) { g.fillRect(i, Math.round(i * .42), 1, 1); g.fillRect(Math.round(i * .42), i, 1, 1); } }
  [5, 9, 13].forEach(function (q) { for (var a = 0; a <= 8; a++) { var t = a / 8 * Math.PI / 2, m = q * (1 - .16 * Math.sin(a / 2 * Math.PI) * Math.sin(a / 2 * Math.PI)); g.fillRect(Math.round(Math.cos(t) * m), Math.round(Math.sin(t) * m), 1, 1); } }); g.restore(); }

// ---------------------------------------------------------------- liquid: 4 colours pushed about by two looping noises, 12 times a second
var N1 = null, N2 = null, NS = 128;
function loops(cx, cy, s) { var f = new Float32Array(NS * NS); function v(a, b) { return hash((a + cx) % cx, (b + cy) % cy, s); }
  for (var y = 0; y < NS; y++) for (var x = 0; x < NS; x++) { var X = x / NS * cx, Y = y / NS * cy, a = X | 0, b = Y | 0, u = X - a, w = Y - b; u = u * u * (3 - 2 * u); w = w * w * (3 - 2 * w); f[y * NS + x] = (v(a, b) * (1 - u) + v(a + 1, b) * u) * (1 - w) + (v(a, b + 1) * (1 - u) + v(a + 1, b + 1) * u) * w; } return f; }
function pour(g, P, look, ms, kind, tiles, wet) {
  if (!N1) { N1 = loops(10, 14, 3); N2 = loops(26, 26, 4); }
  var pal = look.liquid.map(A.hex), t = ms / 1000, ax = Math.round(t * 4.5), ay = Math.round(t * -1.8), bx = Math.round(t * -2.5), by = Math.round(t * 1.5), im = g.createImageData(T, T), D = im.data, M = NS - 1;
  tiles.forEach(function (i) {
    var c = i % P.cols, r = Math.floor(i / P.cols), X = c * T, Y = r * T, up = !wet[i - P.cols], le = !wet[i - 1], ri = !wet[i + 1], dn = !wet[i + P.cols];
    for (var y = 0; y < T; y++) for (var x = 0; x < T; x++) {
      var v = N1[((Y + y + ay) & M) * NS + ((X + x + ax) & M)] * .65 + N2[((Y + y + by) & M) * NS + ((X + x + bx) & M)] * .45, k = kind === 'crypt' ? (v > .66 ? 2 : v > .45 ? 1 : 0) : v > .74 ? 3 : v > .58 ? 2 : v > .38 ? 1 : 0;
      if (up && y < 5) k = kind === 'forge' ? (y < 2 ? 0 : 1) : 0; if (up && y === 5 && kind !== 'crypt') k = 3;
      if (((le && x < 2) || (ri && x > 29) || (dn && y > 29)) && !(up && y < 6)) k = kind === 'forge' ? ((x ^ y) & 3 ? 3 : 2) : 0;
      var q = pal[k], j = (y * T + x) * 4; D[j] = q[0]; D[j + 1] = q[1]; D[j + 2] = q[2]; D[j + 3] = 255; }
    g.putImageData(im, X, Y);
  });
}
function current(g, X, Y, dir, ms, look) {
  var pal = look.liquid; g.save(); g.translate(X + 16, Y + 16); g.rotate({ right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[dir]);
  g.fillStyle = pal[1]; g.fillRect(-16, -13, 32, 26); g.fillStyle = pal[0]; g.fillRect(-16, -15, 32, 3); g.fillRect(-16, 12, 32, 3);
  var o = Math.floor(ms / 45) % 16; g.fillStyle = pal[2]; for (var r = -9; r < 11; r += 6) for (var k = -2; k < 3; k++) { var x = k * 16 + (o + r * 3 + 60) % 16 - 8; if (x < 16 && x + 7 > -16) { var l = Math.max(-16, x); g.fillRect(l, r, Math.min(16, x + 7) - l, 1); } }
  g.fillStyle = pal[3]; for (k = -1; k < 2; k++) { x = k * 16 + o - 8; for (var a = 0; a < 6; a++) { if (x - a >= -16 && x - a < 15) { g.fillRect(x - a, -a, 2, 1); g.fillRect(x - a, a, 2, 1); } } } g.restore();
}

// ---------------------------------------------------------------- fittings
function sprite(w, h, f) { var s = new A.Sprite(w, h); f(s); return s.render(); }
function crust(seed) {
  var c = cv(32, 32), g = c.getContext('2d'); g.fillStyle = '#ff7a1e'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#ffc24a'; g.fillRect(3, 14, 26, 3);
  [[1, 1, 13, 11], [16, 1, 14, 8], [1, 14, 9, 16], [12, 12, 11, 9], [25, 11, 6, 11], [12, 23, 8, 8], [22, 24, 9, 7]].forEach(function (q, i) { var v = hash(i, seed, 2); g.fillStyle = v > .5 ? '#3a2a30' : '#30222a'; g.fillRect(q[0], q[1], q[2], q[3]); g.fillStyle = '#5c454a'; g.fillRect(q[0], q[1], q[2], 1); g.fillRect(q[0], q[1], 1, q[3]); g.fillStyle = '#1e141a'; g.fillRect(q[0] + 2 + (v * 5 | 0), q[1] + 3, 2, 1); }); return c;
}
var INNER = [[4, 15], [7, 8], [12, 4], [20, 4], [25, 8], [28, 15], [28, 43], [4, 43]];
function wood(kind) { return kind === 'forge' ? C.iron : kind === 'deep' ? C.moss : C.wood; }
function doorFrame() { var s = new A.Sprite(32, 44), t = new A.Sprite(32, 44); s.poly([[1, 14], [4, 6], [11, 1], [21, 1], [28, 6], [31, 14], [31, 43], [1, 43]], C.iron, .75, .35).poly([[14, 0], [18, 0], [18, 5], [14, 5]], C.iron, 1, .6); t.poly(INNER, C.iron, 1, 1); t.p.forEach(function (q, i) { if (q) s.p[i] = undefined; }); return s.render(); }
function doorLeaf(kind, moon) { return sprite(32, 44, function (s) { var M = moon ? C.ghost : C.brass, B = wood(kind); s.poly(INNER, B, .7, .3); for (var i = 0; i < 3; i++) s.dot(9 + i * 7, 6, B[0], 1, 36);
  s.poly([[4, 13], [28, 13], [28, 16], [4, 16]], M, .85, .4).poly([[4, 34], [28, 34], [28, 37], [4, 37]], M, .85, .4).ball(16, 25, 5.6, 6, M, .08).ball(16, 23.6, 1.8, 1.8, C.violet, -.9).dot(15, 24, '#120a18', 2, 5); if (moon) s.ball(18, 22.6, 1.7, 1.7, M, -.2); }); }
function doorSide(kind, moon) { return sprite(32, 44, function (s) { var M = moon ? C.ghost : C.brass, B = wood(kind); s.poly([[10, 4], [22, 4], [22, 42], [10, 42]], B, .62, .3); for (var i = 0; i < 4; i++) s.poly([[9, 8 + i * 9], [23, 8 + i * 9], [23, 11 + i * 9], [9, 11 + i * 9]], M, .8, .4); s.ball(16, 24, 5, 5, M, .1).dot(15, 22, '#120a18', 2, 5); }); }
function jambs(kind, moon) { return sprite(32, 56, function (s) { var B = wood(kind), M = moon ? C.ghost : C.brass;       // what is left of an open side door: the posts at each end of the gap
  s.poly([[11, 2], [21, 2], [21, 17], [11, 17]], B, .66, .3).poly([[10, 1], [22, 1], [22, 4], [10, 4]], M, .7, .4).poly([[10, 13], [22, 13], [22, 16], [10, 16]], M, .7, .4).poly([[11, 48], [21, 48], [21, 55], [11, 55]], B, .6, .3).poly([[10, 48], [22, 48], [22, 50], [10, 50]], M, .7, .4); }); }
function exit() { return sprite(32, 42, function (s) {           // a stair climbing into daylight
  s.poly([[1, 41], [1, 13], [7, 3], [13, 0], [19, 0], [25, 3], [31, 13], [31, 41]], C.steel, .82, .3).poly([[6, 41], [6, 14], [10, 7], [22, 7], [26, 14], [26, 41]], C.brass, 1.25, 1.02);
  for (var i = 0; i < 5; i++) { var y = 37 - i * 5, k = i * 1.5; s.poly([[6 + k, y], [26 - k, y], [26 - k, y + 1.6], [6 + k, y + 1.6]], C.brass, 1.15, 1.1).poly([[6 + k, y + 1.6], [26 - k, y + 1.6], [26 - k, y + 4], [6 + k, y + 4]], C.brass, .52 + i * .11, .44 + i * .11); }
  [[2, 18], [2, 28], [27, 18], [27, 28]].forEach(function (q) { s.dot(q[0], q[1], '#45485a', 3, 1); }); s.poly([[13, 1], [19, 1], [18, 6], [14, 6]], C.brass, .9, .6); }); }
function lever(k) { return sprite(32, 32, function (s) { var a = (-.6 + 1.2 * k), x = 16 + Math.sin(a) * 15, y = 21 - Math.cos(a) * 15; s.ball(16, 23, 10, 6, C.iron, .06).poly([[13, 20], [19, 20], [19, 24], [13, 24]], C.iron, .1, 0).limb(16, 21, 1.6, x, y, 1.4, C.brass, .1).ball(x, y - 1, 3.4, 3.4, C.red, .15); }); }
function bell(k, used) { return sprite(36, 40, function (s) { var M = used ? C.iron : C.brass, a = k * .34, co = Math.cos(a), si = Math.sin(a); function q(x, y) { return [18 + (x - 16) * co - (y - 8) * si, 8 + (x - 16) * si + (y - 8) * co]; }
  s.limb(7, 38, 1.8, 7, 6, 1.8, C.wood).limb(29, 38, 1.8, 29, 6, 1.8, C.wood).limb(5, 5, 1.8, 31, 5, 1.8, C.wood, .1); var b = q(16 - k * 3, 28.5); if (!used) s.ball(b[0], b[1], 2.4, 2.4, C.brass, -.1);
  s.poly([q(12, 9), q(20, 9), q(22, 20), q(26, 27), q(6, 27), q(10, 20)], M, used ? .6 : 1, used ? .2 : .45); if (used) s.limb(16, 15, .6, 19, 20, .6, C.iron, -.6).limb(19, 20, .6, 17, 26, .6, C.iron, -.6); }); }
function ward(kind, out, t) { return sprite(32, 40, function (s) { var F = kind === 'deep' ? C.ghost : kind === 'forge' ? C.ember : C.violet, w = Math.sin(t * TAU) * .9; s.ball(16, 35, 9, 4, C.iron, .05).limb(16, 34, 3, 16, 24, 4, C.iron, .05).ball(16, 22, 8, 4, C.brass, out ? -.25 : .05);
  if (out) { s.ball(16, 20.6, 5, 1.8, C.iron, -.1).poly([[12, 20], [14, 16], [15, 20]], F, .3, .1).poly([[18, 21], [20, 17], [21, 20]], F, .25, .1); return; } s.ball(16, 14, 5, 7, F, .22).ball(16 + w * .4, 16, 2.4, 3.6, F, .7).limb(16, 9, 2, 17 + w, 3 - Math.abs(w), .8, F, .2); }); }

function torch(g, x, y, f, look, kind) {                         // a lamp for each world: torch, glass lantern, iron basket
  var l = rgb(look.lamp), up = f > .3 ? 1 : 0;
  g.fillStyle = '#0b0a14'; g.fillRect(x - 4, y + 2, 8, 3); g.fillRect(x - 3, y + 5, 6, 5); g.fillStyle = kind === 'crypt' ? '#8a5426' : kind === 'deep' ? '#c98a35' : '#6d7285'; g.fillRect(x - 3, y + 3, 6, 1); g.fillRect(x - 2, y + 4, 4, 5);
  if (kind === 'deep') { g.fillStyle = '#0b1a20'; g.fillRect(x - 5, y - 8, 10, 11); g.fillStyle = l; g.fillRect(x - 4, y - 6, 8, 8); g.fillStyle = '#e8fff6'; g.fillRect(x - 2, y - 4 - up, 4, 5); g.fillStyle = '#c98a35'; g.fillRect(x - 5, y - 9, 10, 2); g.fillRect(x - 5, y + 2, 10, 1); g.fillRect(x - 1, y - 11, 2, 2); return; }
  g.fillStyle = '#c8341a'; g.fillRect(x - 4, y - 3, 8, 6); g.fillStyle = l; g.fillRect(x - 3, y - 5, 6, 8); g.fillRect(x - 2, y - 8 - up, 4, 5); g.fillRect(x - 1 + (f > 0 ? 1 : -1), y - 10 - up, 1, 3); g.fillStyle = '#ffd98a'; g.fillRect(x - 2, y - 4, 4, 6); g.fillStyle = '#fff6d0'; g.fillRect(x - 1, y - 2, 2, 4);
  if (kind === 'forge') { g.fillStyle = '#1b1016'; g.fillRect(x - 4, y - 1, 1, 4); g.fillRect(x, y, 1, 3); g.fillRect(x + 3, y - 1, 1, 4); }
}
// Numbers in the picture: 5x7 pixel figures. A heart means health it will cost; a skull, that it would kill; a shield, that no blow gets through.
var FIG = { 0: [14, 17, 17, 17, 17, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [14, 17, 1, 6, 1, 17, 14], 4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 4, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12], '-': [0, 0, 0, 14, 0, 0, 0], '+': [0, 4, 4, 31, 4, 4, 0] };
var MARK = { heart: [['#f2545b', [54, 127, 127, 127, 62, 28, 8]], ['#ffb0a8', [32, 64, 0, 0, 0, 0, 0]]], skull: [['#fff2e0', [62, 127, 127, 127, 62, 62, 42]], ['#5a0f1c', [0, 0, 54, 54, 8, 0, 0]]], shield: [['#aebccd', [127, 127, 127, 127, 62, 28, 8]], ['#465069', [0, 62, 62, 62, 28, 8, 0]]] };
function bits(g, rows, wide, x, y) { rows.forEach(function (b, r) { for (var k = 0; k < wide; k++) if (b >> (wide - 1 - k) & 1) g.fillRect(x + k, y + r, 1, 1); }); }
function figures(g, str, x, y, col) { g.fillStyle = col; str.split('').forEach(function (c, i) { bits(g, FIG[c], 5, x + i * 6, y); }); }
function tag(str, mark, col, bg) { var w = (str ? str.length * 6 + 1 : 0) + 7, c = cv(w + 4, 11), g = c.getContext('2d'); g.fillStyle = bg || '#0b0a14'; g.fillRect(1, 0, w + 2, 11); g.fillRect(0, 1, w + 4, 9); figures(g, str, 2, 2, col); MARK[mark].forEach(function (m) { g.fillStyle = m[0]; bits(g, m[1], 7, w - 5, 2); }); return c; }

// ---------------------------------------------------------------- light: each colour of pool is painted once, then stamped
var POOLS = {};
function pool(k, x, y, r, col, a) {
  var key = col.join(','), p = POOLS[key]; if (!p) { p = POOLS[key] = cv(128, 128); var q = p.getContext('2d'), gr = q.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(' + key + ',1)'); gr.addColorStop(.45, 'rgba(' + key + ',.5)'); gr.addColorStop(1, 'rgba(' + key + ',0)'); q.fillStyle = gr; q.fillRect(0, 0, 128, 128); }
  k.globalAlpha = Math.min(1, a); k.drawImage(p, x - r, y - r, r * 2, r * 2); k.globalAlpha = 1;
}

// ---------------------------------------------------------------- the hero's frames, shared by every room
var FRAMES = {};
function heroFrame(h) {
  var side = h.face === 'left' || h.face === 'right', key = [A.look, h.face, h.walk == null ? 'i' + (h.idle || 0) : 'w' + h.walk, h.swing || 0, h.pose || '', h.relic ? 1 : 0, h.cape || '', h.gear || 0].join(), f = FRAMES[key]; if (f) return f;
  var a = { face: side ? 'side' : h.face, swing: h.swing, pose: h.pose, relic: h.relic, gear: h.gear, cape: h.cape && A.CAPES ? A.CAPES[h.cape] : undefined }; if (h.walk != null) { a.walk = true; a.t = h.walk / 4; } else { a.t = (h.idle || 0) / 4; a.b = [0, .45, .9, .45][h.idle || 0]; }
  f = A.hero(a); if (h.face === 'left') f = flip(f); return (FRAMES[key] = f);
}
function flip(c) { var o = cv(c.width, c.height), g = o.getContext('2d'); g.scale(-1, 1); g.drawImage(c, -c.width, 0); o.flipped = true; if (c.glow) o.glow = flip(c.glow); return o; }

// ---------------------------------------------------------------- a room on screen
var LASTS = { D: 200, M: 200, k: 420, m: 420, h: 420, a: 420, d: 420, R: 900, L: 260, b: 1500, w: 500 };
var TINT = { k: ['#fff0b0', '#f0c25e', '#c98a35'], m: ['#f0fdff', '#a5daf2', '#5f9ed6'], h: ['#ffc0a0', '#f26a5c', '#cc3440'], a: ['#ffffff', '#eef6fb', '#aebccd'], d: ['#a5f2d3', '#45c2ab', '#eef6fb'], R: ['#ffffff', '#e6c2ff', '#ab74d6'] };
var GLOW = { k: [255, 220, 140], m: [140, 210, 255], h: [255, 110, 110], a: [255, 220, 140], d: [255, 220, 140], R: [210, 130, 255] };
function View(worldIx, room, world) {
  var P = this.P = RU.parse(room, world), kind = this.kind = world.id, look = this.look = LOOK[kind], seed = this.seed = room.id.charCodeAt(1) * 31 + room.id.charCodeAt(3), W = P.cols * T, H = P.rows * T;
  this.s = RU.initial(P); this.hero = null; this.low = false; this.calm = false; this.cache = {}; this.parts = []; this.acts = {}; this.floats = []; this.beams = []; this.duel = null; this.shook = null; this.mark = -1; this.route = null; this.lost = false; this.dim = 0; this.snaps = []; this.reel = -1e9; this.fall = null; this.flashed = -1e9; this.throne = P.cells.indexOf('B'); this.now = 0;
  var lamps = this.lamps = []; for (var r = 0; r < P.rows - 1; r++) for (var c = 1; c < P.cols - 1; c++) if (P.cells[r * P.cols + c] === '#' && !solid(P.cells[(r + 1) * P.cols + c]) && !/[DMB123]/.test(P.cells[(r + 1) * P.cols + c]) && (c * 3 + r * 5 + seed) % 7 === 0) lamps.push([c * T + 16, r * T + 19]);
  this.baked = bake(P, look, seed, kind, lamps); this.base = this.baked.base;
  this.ground = cv(W, H); this.liquid = cv(W, H); this.still = cv(W, H); this.bloom = cv(W, H); this.light = cv(W, H); this.tint = cv(W, H); this.key = null; this.beat = -1;
  this.pools = P.cells.map(function (ch, i) { return ch === '_' ? i : -1; }).filter(function (i) { return i >= 0; });
}
View.prototype.spr = function (k, f) { return this.cache[k] || (this.cache[k] = f()); };
View.prototype.has = function (i) { return this.P.bit[i] >= 0 && RU.has(this.P, this.s.mask, this.P.bit[i]); };

// Everything that only changes when the room does: which things stand where, watched ground, and light that stands still.
View.prototype.refresh = function () {
  var P = this.P, s = this.s, me = this, kind = this.kind, look = this.look, lights = this.baked.lights.slice(); this.key = s.mask + '|' + s.flip; this.beat = -1;
  this.wet = {}; this.pour = this.pools.slice(); this.flows = []; this.crusts = []; this.stand = [];
  P.cells.forEach(function (ch, i) {
    var X = i % P.cols * T, Y = Math.floor(i / P.cols) * T, gone = me.has(i), f = RU.flowDir(P, s, i), r = Math.floor(i / P.cols), c = i % P.cols;
    if (ch === 'c') { if (gone) { me.pour.push(i); lights.push([X + 16, Y + 16, 62, look.glow, .5]); } else { me.crusts.push(i); lights.push([X + 16, Y + 16, 30, [255, 110, 30], .45]); } }
    if (f) { me.flows.push([X, Y, f]); if ((c + r) % 2) lights.push([X + 16, Y + 16, 34, [50, 150, 170], .5]); }
    if (ch === '_' && look.glow) lights.push([X + 16, Y + 16, kind === 'forge' ? 62 : 40, look.glow, kind === 'forge' ? .5 : .32]);
    if (ch === 'X') lights.push([X + 16, Y + 8, 74, [255, 214, 120], .95]);
    if (ch === 'w' && !gone) lights.push([X + 16, Y + 2, 56, kind === 'deep' ? [120, 210, 255] : kind === 'forge' ? [255, 130, 40] : [190, 110, 255], .9]);
    if (ch === 'B' && !gone) lights.push([X + 16, Y - 10, 80, kind === 'deep' ? [130, 220, 235] : kind === 'forge' ? [255, 150, 70] : [190, 130, 255], .7]);
    if (ch >= '1' && ch <= '3' && !gone) { lights.push([X + 16, Y + 6, 30, [190, 180, 200], .5]); if (kind === 'forge' && ch !== '2') lights.push([X + 16, Y + 8, 36, [255, 120, 40], .6]); if (kind === 'crypt' && ch === '3') lights.push([X + 16, Y + 8, 36, [120, 190, 255], .6]); if (kind === 'deep' && ch === '3') lights.push([X + 16, Y + 6, 34, [190, 255, 120], .5]); }
    if (GLOW[ch] && !gone) lights.push([X + 16, Y + 14, 26, GLOW[ch], .5]);
    if ('DMXLbwBkmhadR123'.indexOf(ch) >= 0) me.stand.push({ ch: ch, i: i, X: X, Y: Y, gone: gone, side: solid(P.cells[i - P.cols]) && solid(P.cells[i + P.cols]) });
  });
  this.pour.forEach(function (i) { me.wet[i] = 1; });
  this.lamps.forEach(function (l) { lights.push([l[0], l[1] + 6, 84, look.lamp, .72]); });
  var l = this.still.getContext('2d'), b = this.bloom.getContext('2d'), W = this.still.width, H = this.still.height;
  l.globalCompositeOperation = 'source-over'; l.fillStyle = rgb(look.ambient); l.fillRect(0, 0, W, H); l.globalCompositeOperation = 'lighter';
  b.globalCompositeOperation = 'source-over'; b.fillStyle = '#000'; b.fillRect(0, 0, W, H); b.globalCompositeOperation = 'lighter';
  lights.forEach(function (q) { pool(l, q[0], q[1], q[2], q[3], q[4] * .85); pool(b, q[0], q[1], q[2] * .7, q[3], q[4] * .16); });
  var t = this.tint.getContext('2d'); t.clearRect(0, 0, W, H); this.watched = false;       // every tile a living watcher can see, so the price of a step is never a surprise
  P.cells.forEach(function (ch, i) { if (solid(ch) || ch === '_' || !RU.gaze(P, s, i)) return; me.watched = true; t.fillStyle = kind === 'forge' ? 'rgb(255,130,40)' : 'rgb(170,255,90)'; t.fillRect(i % P.cols * T + 2, Math.floor(i / P.cols) * T + 2, 28, 28); });
};

// ---------------------------------------------------------------- effects
View.prototype.spark = function (n, x, y, o) {          // o: { c, sp, up, g, life, size, spread, cone: [angle, width] }
  if (this.low) n = Math.ceil(n / 2);
  for (var i = 0; i < n && this.parts.length < (this.low ? 75 : 150); i++) { var a = o.cone ? o.cone[0] + (Math.random() - .5) * o.cone[1] : Math.random() * TAU, v = (o.sp || 40) * (.35 + Math.random() * .8);
    this.parts.push({ x: x + (Math.random() - .5) * (o.spread || 4), y: y + (Math.random() - .5) * (o.spread || 4), vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0), g: o.g || 0, age: 0, life: (o.life || .4) * (.6 + Math.random() * .7), size: o.size || 1, c: o.c, to: o.to }); }
};
View.prototype.happen = function (e) {
  var P = this.P, i = e.i === undefined ? e.from : e.i, X = i % P.cols * T + 16, Y = Math.floor(i / P.cols) * T + 16, me = this, kind = this.kind;
  if (e.t === 'take' || e.t === 'lever') this.acts[i] = this.now;
  if (e.t === 'step') { var wet = kind === 'deep'; if (!this.calm) this.spark(2, e.x + 16, e.y + 27, { c: wet ? ['rgba(150,220,225,.55)'] : kind === 'forge' ? ['rgba(120,96,96,.6)'] : ['rgba(130,122,160,.55)'], sp: 14, up: 7, g: 30, life: .3, spread: 9 }); }
  if (e.t === 'sweep') this.spark(3, e.x + 16, e.y + 24, { c: ['#a5daf2', '#5cc8d2', '#f0fdff'], sp: 34, up: 24, g: 130, life: .35, spread: 14 });
  if (e.t === 'crumble') { this.spark(9, X, Y, { c: ['#3a2a30', '#5c454a', '#30222a'], sp: 34, up: 30, g: 190, life: .45, size: 3, spread: 22 }); this.spark(8, X, Y, { c: ['#ffe27a', '#ff8a1e', '#ff5a1a'], sp: 30, up: 34, g: 60, life: .6, spread: 20 }); }
  if (e.t === 'fight') { this.spark(14, X, Y - 2, { c: ['#ffffff', '#ffe27a', '#ff8a1e'], sp: 120, g: 60, life: .35 }); if (e.foe === 'B') { this.fall = { i: i, t: this.now, left: null }; this.spark(26, X, Y - 20, { c: LINK[kind].concat('#ffffff'), sp: 150, g: 90, life: .7, size: 2 }); } else this.shatter(e.foe, X, Y, e.dir); }
  if (e.t === 'strike') this.spark(e.back ? 4 : 7, X + (e.dx || 0), Y - 4 + (e.dy || 0), { c: e.back ? ['#ffb0a8', '#f2545b'] : ['#ffffff', '#ffe27a', '#ff8a1e'], sp: 90, g: 80, life: .28 });
  if (e.t === 'gaze') { this.watchers(i).forEach(function (j) { me.beams.push({ a: j, b: i, t: me.now }); }); this.float('-' + e.cost, X, Y - 34); }
  if (e.t === 'exit') this.spark(26, X, Y - 6, { c: ['#fff6c4', '#ffd86e', '#ffffff'], sp: 60, up: 20, life: .8 });
  if (e.t === 'take' && TINT[e.ch]) this.spark(e.ch === 'R' ? 26 : 10, X, Y - 4, { c: TINT[e.ch], sp: e.ch === 'R' ? 80 : 50, life: e.ch === 'R' ? .8 : .4 });
  if (e.t === 'take' && (e.ch === 'D' || e.ch === 'M')) this.spark(10, X, Y + 6, { c: [e.ch === 'M' ? '#a5daf2' : '#f0c25e', '#9a6a42', '#8a86a0'], sp: 40, up: 10, g: 120, life: .4, spread: 16 });
  if (e.t === 'take' && e.ch === 'w' && this.throne >= 0 && !this.has(this.throne)) { this.snaps.push({ i: i, t: this.now }); this.reel = this.now; }
  if (e.t === 'take' && e.ch === 'w') this.spark(30, X, Y - 14, { c: kind === 'deep' ? ['#f0fdff', '#5f9ed6', '#a5daf2'] : kind === 'forge' ? ['#fff0a0', '#ffa632', '#e85c20'] : ['#ffffff', '#e6c2ff', '#7442a3'], sp: 95, g: 130, life: .7, size: 2 });
  if (e.t === 'take' && e.ch === 'b') P.objs.forEach(function (o) { if (o.ch === 'c' && RU.has(P, me.s.mask, o.bit)) me.spark(5, o.i % P.cols * T + 16, Math.floor(o.i / P.cols) * T + 16, { c: ['#5c454a', '#ffc24a', '#fff0b0'], sp: 30, up: 14, life: .5, spread: 24 }); });
  if (e.t === 'lever') this.flows.forEach(function (f) { me.spark(1, f[0] + 16, f[1] + 16, { c: ['#f0fdff', '#5cc8d2'], sp: 40, up: 14, g: 110, life: .4, spread: 22 }); });
};
View.prototype.float = function (str, x, y, col) { this.floats.push({ s: str, x: x, y: y, c: col || '#ffb3a8', t: this.now }); };
View.prototype.pulse = function (i) { this.shook = { i: i, t: this.now }; };
// Which living watchers see tile i? Ask the rules: take one away and see whether the harm drops.
View.prototype.watchers = function (i) { var P = this.P, s = this.s, all = RU.gaze(P, s, i); return !all ? [] : P.objs.filter(function (o) { return o.ch >= '1' && o.ch <= '3' && !RU.has(P, s.mask, o.bit) && RU.gaze(P, { mask: s.mask + P.pow[o.bit] }, i) < all; }).map(function (o) { return o.i; }); };
// A boss goes down slowly: he shakes, and crumbles from the crown to the ground. His pieces join the others on the floor.
var LINK = { crypt: ['#e6c2ff', '#ab74d6', '#7442a3'], deep: ['#f0fdff', '#a5daf2', '#5f9ed6'], forge: ['#fff0a0', '#ffa632', '#e85c20'] };
View.prototype.crumble = function (things) {
  var f = this.fall, X = f.i % this.P.cols * T, Y = Math.floor(f.i / this.P.cols) * T, k = (this.now - f.t) / (this.calm ? 500 : 1300), im = this.spr('Bu', this.boss.bind(this, { hurt: true })), z = 8, me = this; if (k >= 1 || k < 0) { this.fall = null; return; }
  if (this.calm) { things.push([Y + 2, im, X - 32, Y - 62, 0, 96, 96, 1 - k]); return; }
  if (!f.left) { f.left = []; var px = im.getContext('2d').getImageData(0, 0, 96, 96).data; for (var b = 0; b < 96; b += z) for (var a = 0; a < 96; a += z) { var n = 0; for (var q = 0; q < z; q += 2) for (var p = 0; p < z; p += 2) if (px[((b + q) * 96 + a + p) * 4 + 3]) n++; if (n > 1) f.left.push([a, b, .12 + b / 96 * .5 + hash(a, b, 5) * .3]); } f.pic = cv(96, 96); }
  var g = f.pic.getContext('2d'), sh = k < .9 ? Math.round(Math.sin(this.now / 23) * 2) : 0; g.clearRect(0, 0, 96, 96);
  f.left = f.left.filter(function (c) { if (k < c[2]) { g.drawImage(im, c[0], c[1], z, z, c[0], c[1], z, z); return true; } if (me.parts.length < (me.low ? 60 : 130)) me.parts.push({ img: im, sx: c[0], sy: c[1], size: z, x: X - 32 + c[0], y: Y - 62 + c[1], vx: (c[0] - 44) * .9 + (Math.random() - .5) * 40, vy: -30 - Math.random() * 50, g: 420, age: 0, life: .5 + Math.random() * .3, floor: Y + 26 }); return false; });
  things.push([Y + 2, f.pic, X - 32 + sh, Y - 62]);
};
View.prototype.boss = function (a) { return A.bosses[this.kind](a); };
// The bond between a ward and its boss: a thread of light, with sparks running along it to him. Broken, it snaps back to both ends.
View.prototype.threads = function (g, ms) {
  if (this.throne < 0) return; var P = this.P, me = this, bx = this.throne % P.cols * T + 16, by = Math.floor(this.throne / P.cols) * T - 12, c = LINK[this.kind], dead = this.has(this.throne);
  function thread(i, from, to, col, a, w) { var x = i % P.cols * T + 16, y = Math.floor(i / P.cols) * T + 4, n = Math.ceil(Math.hypot(bx - x, by - y) / 3); g.fillStyle = col; g.globalAlpha = a; for (var s = Math.ceil(n * from); s < n * to; s++) { var u = s / n; g.fillRect(Math.round(x + (bx - x) * u), Math.round(y + (by - y) * u + Math.sin(u * Math.PI) * 5), w, w); } }
  g.globalCompositeOperation = 'lighter';
  if (!dead) this.stand.forEach(function (o) { if (o.ch !== 'w' || o.gone) return; thread(o.i, .03, .94, c[1], .5, 1); if (!me.calm) { var u = (ms / 1700 + o.i * .37) % 1; thread(o.i, Math.max(.03, u - .05), Math.min(.94, u + .02), c[0], .8, 2); } });
  this.snaps = this.snaps.filter(function (s) { var k = (ms - s.t) / 480; if (k >= 1 || k < 0) return false; if (me.calm) thread(s.i, .03, .94, c[1], .4 * (1 - k), 1); else { thread(s.i, .5 + k * .46, .96, c[0], 1 - k, 2); thread(s.i, .02, .5 - k * .48, c[0], 1 - k, 2); } return true; });
  g.globalAlpha = 1;
};
// A foe comes apart in pieces of its own picture.
View.prototype.shatter = function (ch, x, y, dir) {
  var im = A.foes[this.kind][+ch - 1]({ t: 0 }), z = 8, d = dir ? RU.DIRS[dir] : [0, 0], ox = x - im.width / 2, oy = y - 29, px = im.getContext('2d').getImageData(0, 0, im.width, im.height).data;
  for (var b = 0; b < im.height; b += z) for (var a = 0; a < im.width; a += z) { var n = 0; for (var q = 0; q < z; q += 2) for (var p = 0; p < z; p += 2) if (px[((b + q) * im.width + a + p) * 4 + 3]) n++; if (n < 5 || (this.low && (a + b) / z % 2)) continue;
    var ux = (a + z / 2 - im.width / 2) / im.width, uy = (b + z / 2) / im.height; this.parts.push({ img: im, sx: a, sy: b, size: z, x: ox + a, y: oy + b, vx: ux * 210 + d[0] * 70 + (Math.random() - .5) * 60, vy: -70 - (1 - uy) * 110 + d[1] * 50 + (Math.random() - .5) * 50, g: 520, age: 0, life: .45 + Math.random() * .25, floor: oy + im.height - z * .6 }); }
};
View.prototype.act = function (i, ch) { var t = this.acts[i]; if (t === undefined) return 1; var k = (this.now - t) / LASTS[ch]; if (k >= 1 || k < 0) { delete this.acts[i]; return 1; } return k; };

// Everything flat, put together 12 times a second at most and copied once a frame: floor, far background, liquid, crust, watched ground.
View.prototype.floor = function (ms) {
  var P = this.P, me = this, kind = this.kind, still = this.calm, beat = Math.floor(ms / 83), bk = this.baked.back, W = this.ground.width, H = this.ground.height, wet = this.pour.length || this.flows.length;
  if (this.beat >= 0 && (beat === this.beat || !(wet || bk.length > 1 || this.watched))) return; var fresh = this.beat < 0; this.beat = beat;
  var g = this.ground.getContext('2d'); g.globalAlpha = 1; g.drawImage(this.base, 0, 0);
  if (bk.length === 1) g.drawImage(bk[0], 0, 0); else { var ph = still ? 0 : ms / (kind === 'deep' ? 2600 : 900) % bk.length, a0 = ph | 0; g.drawImage(bk[a0], 0, 0); if (ph - a0 > .03) { g.globalAlpha = ph - a0; g.drawImage(bk[(a0 + 1) % bk.length], 0, 0); g.globalAlpha = 1; } }
  if (wet) { var q = this.liquid.getContext('2d'); if (fresh) q.clearRect(0, 0, W, H); pour(q, P, this.look, ms, kind, this.pour, this.wet); this.flows.forEach(function (f) { current(q, f[0], f[1], f[2], ms, me.look); }); g.drawImage(this.liquid, 0, 0); }
  this.crusts.forEach(function (i) { g.drawImage(me.spr('c' + i, function () { return crust(i); }), i % P.cols * T, Math.floor(i / P.cols) * T); });
  if (this.watched) { g.globalAlpha = still ? .27 : .27 + .06 * Math.sin(ms / 300); g.drawImage(this.tint, 0, 0); g.globalAlpha = 1; }
};

// ---------------------------------------------------------------- one frame
View.prototype.draw = function (g, ms) {
  var P = this.P, s = this.s, look = this.look, kind = this.kind, me = this, W = P.cols * T, H = P.rows * T, things = [], dt = clamp((ms - this.now) / 1000, 0, .05), still = this.calm, glows = [], dots = [];
  g.save(); if (this.window) { g.beginPath(); g.rect(this.window[0], 0, this.window[1], H); g.clip(); }     // a phone sees part of the room: leave out the rest
  this.now = ms; if (this.key !== s.mask + '|' + s.flip) this.refresh();
  g.imageSmoothingEnabled = false; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; this.floor(ms); g.drawImage(this.ground, 0, 0);
  if (this.route) { var rt = this.route.tiles, wave = Math.floor(ms / 110); g.fillStyle = this.route.warm ? '#ffb347' : '#fff0b0'; dots = rt.map(function (i, n) { return [i % P.cols * T + 16, Math.floor(i / P.cols) * T + 17, still ? 1 : (n - wave % (rt.length + 5)) === 0 ? 2 : 1]; }); }
  if (!still) this.baked.drips.forEach(function (d) { var t = (ms + d.off) % d.every, f = t / 420; if (f < 1) { g.fillStyle = '#a5daf2'; g.fillRect(d.x, Math.round(d.y0 + (d.y1 - d.y0) * f * f), 1, 2); } else if (t < 1100) { var k = (t - 420) / 680; g.strokeStyle = 'rgba(165,218,242,' + (.6 * (1 - k)).toFixed(2) + ')'; g.lineWidth = 1; g.beginPath(); g.ellipse(d.x + .5, d.y1 + .5, 1 + k * 8, .6 + k * 3.6, 0, 0, TAU); g.stroke(); } });

  var h = this.hero || {}, hx = h.x === undefined ? s.at % P.cols * T : Math.round(h.x), hy = h.y === undefined ? Math.floor(s.at / P.cols) * T : Math.round(h.y), idle = Math.floor(ms / 160) % 4, behind = Math.round(hy / T - 1) * P.cols + Math.round(hx / T), over = Math.round(hy / T) * P.cols + Math.round(hx / T);
  this.stand.forEach(function (o) {
    var ch = o.ch, X = o.X, Y = o.Y, k = o.gone || ch === 'L' ? me.act(o.i, ch) : 1, sp;
    if (ch === 'D' || ch === 'M') {
      if (!o.gone) { things.push(o.side ? [Y + 30, me.spr(ch + 's', function () { return doorSide(kind, ch === 'M'); }), X, Y - 11] : [Y + 30, me.spr(ch + 'f', function () { var c = cv(32, 44), q = c.getContext('2d'); q.drawImage(doorLeaf(kind, ch === 'M'), 0, 0); q.drawImage(doorFrame(), 0, 0); return c; }), X, Y - 11]); return; }
      var leaf = me.spr(ch + 'l', function () { return doorLeaf(kind, ch === 'M'); }), e = still ? 1 : 1 - (1 - k) * (1 - k);
      if (o.side) { if (e < 1) things.push([Y + 30, me.spr(ch + 's', function () { return doorSide(kind, ch === 'M'); }), X + 16 - Math.round(16 * (1 - e)), Y - 11, 0, Math.round(32 * (1 - e)) || 1, 44]); things.push([Y - 2, me.spr(ch + 'j', function () { return jambs(kind, ch === 'M'); }), X, Y - 23]); }    
      else { things.push([Y + 2, leaf, X + 3, Y - 11, 0, Math.max(7, Math.round(29 - 22 * e)), 44], [Y + 3, me.spr('frame', doorFrame), X, Y - 11]); }
    } else if (TINT[ch]) {
      var im = me.spr(ch, function () { return A.item(ch); }), lift = o.i === behind ? 17 : 0;       // an item right behind the hero floats above his helm
      if (o.gone) { if (k < 1) things.push([Y + 40, im, X + 4, Y - 6 - Math.round((1 - (1 - k) * (1 - k)) * (ch === 'R' ? 26 : 16)), 0, 24, 24, 1 - k * k]); }
      else { things.push([Y + 20, im, X + 4, Y + 2 + (still ? 0 : Math.round(Math.sin(ms / 420 + o.i) * 1.4)) - lift, 1]); var gl = (ms / 9 + o.i * 77) % 420; if (gl < 30 && !still) things.push([Y + 21, me.spr('glint' + (gl / 8 | 0), function () { return glint(gl / 8 | 0); }), X + 9, Y + 1 - lift]); }
    } else if (ch === 'X') things.push([Y + 24, me.spr('X', exit), X, Y - 11]);
    else if (ch === 'L') { var to = s.flip, p = still || k >= 1 ? to : to ? k : 1 - k; p = Math.round(p * 4); things.push([o.i === over ? Y + 31 : Y + 20, me.spr('L' + p, function () { return lever(p / 4); }), X, o.i === over ? Y + 5 : Y - 2, 4]); }
    else if (ch === 'b') { var sw = o.gone && k < 1 && !still ? Math.round(Math.sin(k * 22) * (1 - k) * 3) : 0, used = o.gone && k >= 1; things.push([Y + 26, me.spr('b' + sw + used, function () { return bell(sw / 3, used); }), X - 2, Y - 9 - (o.i === over ? 27 : 0)]); }
    else if (ch === 'w') things.push([Y + 24, me.spr('w' + o.gone + (o.gone ? 0 : idle), function () { return ward(kind, o.gone, idle / 4); }), X, Y - 9]);
    else if (ch === 'B') {
      if (o.gone) return; var db = me.duel && me.duel.i === o.i ? me.duel : null, rk = (ms - me.reel) / 560, reel = rk >= 0 && rk < 1, pose = db && db.hit ? 'h' : (db && db.x + db.y !== 0) || reel ? 'u' : String(idle);      // a broken ward staggers him
      var bi = me.spr('B' + pose, function () { return me.boss(pose === 'h' ? { hit: true } : pose === 'u' ? { hurt: true } : { t: idle / 4 }); }), jig = reel && !still ? Math.round(Math.sin(rk * 34) * 3 * (1 - rk)) : 0, bxx = X + 16 - bi.width / 2 + jig + (db ? db.x * .5 : 0), byy = Y - 62 + (db ? db.y * .5 : 0);
      if (bi.glow) glows.push([bi.glow, bxx, byy]); things.push([Y + 28, db && db.white && me.blink(ms) ? me.spr('B' + pose + 'w', function () { return whiten(bi, .6); }) : bi, bxx, byy, bi.width > 96 ? 6 : 2]);
    }
    else if (!o.gone) {
      var du = me.duel && me.duel.i === o.i ? me.duel : null, ex = hx - X, ey = hy - Y, turn = Math.abs(ex) > 8 && Math.abs(ex) + Math.abs(ey) <= 3 * T, left = ex < 0, hit = !!(du && du.hit), fk = ch + (hit ? 'h' : idle) + (turn || hit ? (left ? 'l' : 'r') : '');      // it turns to face him when he is near
      var fim = me.spr(fk, function () { var c = A.foes[kind][+ch - 1]({ t: hit ? 0 : idle / 4, turn: turn || hit, hit: hit }); return left && (turn || hit) ? flip(c) : c; }), fxx = X + 16 - fim.width / 2 + (du ? du.x : 0), fy2 = Y - 13 + (du ? du.y : 0);
      if (fim.glow) glows.push([fim.glow, fxx, fy2]);
      things.push([Y + 28, du && du.white && me.blink(ms) ? me.spr(fk + 'w', function () { return whiten(fim); }) : fim, fxx, fy2, fim.width > 40 ? 5 : 1]);
    }
  });
  this.baked.flames.forEach(function (f) { var u = still ? 0 : Math.sin(ms / 100 + f[2] * 2) > 0 ? 1 : 0; var x = Math.round(f[0]); g.fillStyle = '#ff8a2c'; g.fillRect(x - 1, f[1] - 2, 3, 3); g.fillRect(x, f[1] - 4 - u, 1, 3); g.fillStyle = '#ffe9a0'; g.fillRect(x, f[1] - 2, 1, 2); });
  this.lamps.forEach(function (l, i) { torch(g, l[0], l[1], still ? 0 : Math.sin(ms / 90 + i) + Math.sin(ms / 57 + i * 3), look, kind); });
  var fr = heroFrame({ face: h.face || 'down', walk: h.walk, idle: still ? 0 : Math.floor(ms / 360) % 4, swing: h.swing, pose: h.pose, relic: h.relic, cape: h.cape, gear: h.gear }), fx = hx + 16 - (fr.flipped ? fr.width - A.HERO.x : A.HERO.x), fyy = hy + 28 - A.HERO.y;
  var bq = this.throne >= 0 && !this.has(this.throne) ? Math.floor(this.throne / P.cols) * T : -999; things.push([Math.abs(bq - hy) <= 2 * T && Math.abs(this.throne % P.cols * T - hx) <= 2 * T ? Math.max(hy, bq) + 29 : hy + 29, fr, fx, fyy, 3]);      // never behind a boss
  if (this.fall) this.crumble(things);
  this.parts.forEach(function (p) { if (!p.img) return; g.globalAlpha = Math.min(1, (1 - p.age / p.life) * 2.2); g.drawImage(p.img, p.sx, p.sy, p.size, p.size, Math.round(p.x), Math.round(p.y), p.size, p.size); }); g.globalAlpha = 1;     // the fallen lie behind the living
  things.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (t) {
    if (t[4]) { g.fillStyle = 'rgba(5,4,12,.42)'; g.beginPath(); if (t[4] === 3) g.ellipse(hx + 16, hy + 28, 13, 4, 0, 0, 7); else if (t[4] === 6) g.ellipse(t[2] + t[1].width / 2, t[3] + 92, 34, 6, 0, 0, 7); else if (t[4] === 5) g.ellipse(t[2] + t[1].width / 2, t[3] + 41, 13, 3.6, 0, 0, 7); else if (t[4] === 4) g.ellipse(t[2] + 16, t[3] + 27, 11, 4, 0, 0, 7); else g.ellipse(t[2] + t[1].width / 2, t[3] + t[1].height - (t[1].width === 24 ? -2 : 3), t[1].width * .3, 3.6, 0, 0, 7); g.fill(); }
    if (t[7] !== undefined) g.globalAlpha = t[7]; if (t[5]) g.drawImage(t[1], t[2], t[3], t[5], t[6]); else g.drawImage(t[1], t[2], t[3]); g.globalAlpha = 1;
  });

  // light: ambient colour and pools, multiplied over the picture, then a faint additive bloom
  var l = this.light.getContext('2d'); l.save(); if (this.window) { l.beginPath(); l.rect(this.window[0], 0, this.window[1], H); l.clip(); } l.globalCompositeOperation = 'source-over'; l.drawImage(this.still, 0, 0); l.globalCompositeOperation = 'lighter';
  this.lamps.forEach(function (q, i) { pool(l, q[0], q[1] + 6, 84 + (still ? 0 : Math.sin(ms / 130 + i * 2) * 3), look.lamp, still ? .1 : .1 + .06 * Math.sin(ms / 170 + i * 5)); });
  this.dim += ((this.lost ? 1 : 0) - this.dim) * Math.min(1, dt * 3); var dim = this.dim, gut = dim < .02 ? 0 : still ? .5 : .45 + .3 * Math.sin(ms / 61) * Math.sin(ms / 143) + .2 * Math.sin(ms / 37);     // a lost room: his lantern gutters
  pool(l, hx + 16, hy + 8, 118 - dim * 44 - dim * gut * 14, dim > .5 ? [120, 134, 190] : look.hero, .85 - dim * (.3 + gut * .25)); if (h.swing > 1) pool(l, hx + 16, hy, 70, [255, 150, 60], .5);
  l.restore(); g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(this.light, 0, 0); g.globalCompositeOperation = 'lighter';
  if (!this.low) { g.drawImage(this.bloom, 0, 0); pool(g, hx + 16, hy + 8, 82, look.hero, .16); }
  g.globalAlpha = .45; glows.forEach(function (q) { g.drawImage(q[0], q[1], q[2]); });
  if (fr.glow) { g.globalAlpha = .75; g.drawImage(fr.glow, fx, fyy); }        // his eyes and the core of his sword burn through the dark
  g.globalAlpha = 1; this.threads(g, ms); if (this.fall) { var fk = 1 - (ms - this.fall.t) / 1300; if (fk > 0) pool(g, this.fall.i % P.cols * T + 16, Math.floor(this.fall.i / P.cols) * T - 14, 110, kind === 'deep' ? [130, 220, 235] : kind === 'forge' ? [255, 150, 70] : [190, 130, 255], .26 * fk * fk); }
  this.motes(g, ms, dt, W, H); g.restore();

  // the way he would walk, and what a hint points at
  dots.forEach(function (d) { g.fillStyle = '#0b0a14'; g.fillRect(d[0] - d[2] - 1, d[1] - d[2] - 1, d[2] * 2 + 3, d[2] * 2 + 3); g.fillStyle = me.route.warm ? '#ffb347' : '#fff0b0'; g.fillRect(d[0] - d[2], d[1] - d[2], d[2] * 2 + 1, d[2] * 2 + 1); });
  if (this.mark >= 0) { var mx = this.mark % P.cols * T, my = Math.floor(this.mark / P.cols) * T, mp = still ? 0 : Math.round(Math.sin(ms / 170) * 1.5), mo = 1 - mp; [[0, 0, 1, 1], [31, 0, -1, 1], [0, 31, 1, -1], [31, 31, -1, -1]].forEach(function (q) { [['#0b0a14', 3], ['#ffe27a', 1]].forEach(function (z) { g.fillStyle = z[0]; var x = mx + q[0] + q[2] * mo, y = my + q[1] + q[3] * mo, w = z[1], o = (w - 1) / 2; g.fillRect(Math.min(x, x + q[2] * 7) - o, y - o, 8 + o * 2, w); g.fillRect(x - o, Math.min(y, y + q[3] * 7) - o, w, 8 + o * 2); }); }); }

  // prices over foes and bosses, drawn after the light so they are always readable
  this.tags = {}; this.stand.forEach(function (o) {
    if (o.gone || !(o.ch === 'B' || (o.ch >= '1' && o.ch <= '3')) || (me.duel && me.duel.i === o.i)) return;
    var k = RU.cost(P, s, o.ch), no = k === Infinity, dead = !no && k >= s.hp, str = no ? '' : String(k), im = me.spr('tag' + str + no + dead + (k > s.hp / 2), function () { return tag(str, no ? 'shield' : dead ? 'skull' : 'heart', dead ? '#ff8a80' : k > s.hp / 2 ? '#ffd166' : '#9df0b0', no || dead ? '#3a0c16' : 0); }), sh = 0;
    if (me.shook && me.shook.i === o.i) { var u = (ms - me.shook.t) / 320; if (u < 1) sh = still ? 0 : Math.round(Math.sin(u * 20) * 3 * (1 - u)); else me.shook = null; }
    me.tags[o.i] = no ? '!' : str; g.drawImage(im, Math.round(o.X + 16 - im.width / 2) + sh, o.ch === 'B' ? o.Y - 3 : o.Y - 24);
  });
  if (this.duel && this.duel.bar !== undefined) { var qx = this.duel.i % P.cols * T + 16 - 34, qy = Math.floor(this.duel.i / P.cols) * T - 4, full = Math.round(64 * this.duel.bar); g.fillStyle = '#0b0a14'; g.fillRect(qx, qy, 68, 9); g.fillStyle = '#4a1420'; g.fillRect(qx + 2, qy + 2, 64, 5); g.fillStyle = '#f2545b'; g.fillRect(qx + 2, qy + 2, full, 5); g.fillStyle = '#ffb0a8'; g.fillRect(qx + 2, qy + 2, full, 1); }
  // a watcher's stare, and numbers flying off
  this.beams = this.beams.filter(function (b) { var k = (ms - b.t) / 260; if (k >= 1) return false; var x0 = b.a % P.cols * T + 16, y0 = Math.floor(b.a / P.cols) * T + 6, x1 = b.b % P.cols * T + 16, y1 = Math.floor(b.b / P.cols) * T + 6, w = Math.max(1, Math.round((1 - k) * 5)); g.save(); g.globalCompositeOperation = 'lighter';
    [[kind === 'forge' ? '#ff7a1e' : '#7cff5a', w + 2, .35], ['#ffffff', Math.max(1, w - 2), .8]].forEach(function (q) { g.fillStyle = q[0]; g.globalAlpha = q[2] * (1 - k); g.fillRect(Math.min(x0, x1) - (x0 === x1 ? q[1] / 2 : 0), Math.min(y0, y1) - (y0 === y1 ? q[1] / 2 : 0), x0 === x1 ? q[1] : Math.abs(x1 - x0), y0 === y1 ? q[1] : Math.abs(y1 - y0)); }); g.restore(); return true; });
  this.floats = this.floats.filter(function (f) { var k = (ms - f.t) / 800; if (k >= 1) return false; var x = Math.round(f.x - f.s.length * 3), y = Math.max(2, Math.round(f.y - (1 - (1 - k) * (1 - k)) * 18)); g.globalAlpha = Math.min(1, (1 - k) * 2.5); [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (o) { figures(g, f.s, x + o[0], y + o[1], '#1a0710'); }); figures(g, f.s, x, y, f.c); g.globalAlpha = 1; return true; });
  g.restore();
};
// White flashes come at most three times a second, for everyone. A flash that began goes on; a new one waits its turn.
View.prototype.blink = function (ms) { if (ms - this.flashed < 90 && ms >= this.flashed) return true; if (ms - this.flashed < 340 && ms >= this.flashed) return false; this.flashed = ms; return true; };
function whiten(c, part) { var o = cv(c.width, c.height), g = o.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = part || 1; g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); return o; }
function glint(k) { var c = cv(9, 9), g = c.getContext('2d'), r = [1, 3, 4, 2][k] || 1; g.fillStyle = '#ffffff'; g.fillRect(4 - r, 4, r * 2 + 1, 1); g.fillRect(4, 4 - r, 1, r * 2 + 1); return c; }
View.prototype.motes = function (g, ms, dt, W, H) {
  var kind = this.kind, me = this, P = this.P; if (!this.calm) for (var i = 0; i < (this.low ? 22 : 46); i++) { var t = ms / 1000 * (.3 + hash(i, 1, 9) * .5), x = (hash(i, 2, 9) * W + Math.sin(t + i) * 9 + W) % W, y = kind === 'crypt' ? (hash(i, 3, 9) * H + t * 5) % H : H - (hash(i, 3, 9) * H + t * (kind === 'forge' ? 26 : 9)) % H; g.fillStyle = kind === 'forge' ? 'rgba(255,150,60,.75)' : kind === 'deep' ? 'rgba(120,255,225,.4)' : 'rgba(200,190,255,.28)'; g.fillRect(x | 0, y | 0, 1 + (i % 9 === 0), 1 + (i % 9 === 0)); }
  if (!this.calm && Math.random() < dt * 9) P.exits.forEach(function (i) { var a = Math.random() * TAU, r = 24 + Math.random() * 10, x = i % P.cols * T + 16, y = Math.floor(i / P.cols) * T + 8; me.parts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: -Math.cos(a) * r * 1.3, vy: -Math.sin(a) * r * 1.3, g: 0, age: 0, life: .7, size: 1, c: ['#fff0b0', '#ffd86e'] }); });     // the way out draws the dust in
  if (!this.calm && this.pour.length && Math.random() < dt * Math.min(5, this.pour.length * .4)) { i = this.pour[Math.random() * this.pour.length | 0]; this.spark(kind === 'forge' ? 3 : 1, i % P.cols * T + 6 + Math.random() * 20, Math.floor(i / P.cols) * T + 10 + Math.random() * 16, kind === 'forge' ? { c: ['#ffe27a', '#ff8a1e'], sp: 12, up: 34, g: 50, life: .7 } : { c: ['#a5daf2'], sp: 2, up: 9, life: .8 }); }
  for (i = this.parts.length - 1; i >= 0; i--) { var p = this.parts[i]; p.age += dt; if (p.age >= p.life) { this.parts.splice(i, 1); continue; } p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.floor && p.y > p.floor) { p.y = p.floor; p.vy *= -.35; p.vx *= .6; } }
  g.globalCompositeOperation = 'source-over'; this.parts.forEach(function (p) { var k = p.age / p.life; if (p.img) return; g.globalAlpha = Math.min(1, (1 - k) * 1.8, p.age * 12 + .3); g.fillStyle = p.c[Math.min(p.c.length - 1, k * p.c.length | 0)]; var z = p.size > 1 && k > .6 ? p.size - 1 : p.size; g.fillRect(Math.round(p.x), Math.round(p.y), z, z); }); g.globalAlpha = 1;
};

// ---------------------------------------------------------------- the map: a sheet of old paper for each world, inked by hand
var PAPER = { crypt: [[190, 172, 158], [58, 34, 62]], deep: [[158, 180, 164], [18, 52, 62]], forge: [[208, 164, 122], [74, 24, 22]] };
var SPOTS = { wide: [[78, 112], [152, 198], [232, 108], [306, 204], [372, 112], [408, 212]], tall: [[72, 92], [208, 112], [80, 172], [210, 192], [82, 250], [212, 266]] };
function spots(tall) { return tall ? SPOTS.tall : SPOTS.wide; }
function ink(g, im, x, y, col, a) { var c = cv(im.width, im.height), q = c.getContext('2d'); q.drawImage(im, 0, 0); var d = q.getImageData(0, 0, c.width, c.height), D = d.data; for (var i = 0; i < D.length; i += 4) { if (!D[i + 3]) continue; var l = (D[i] * .3 + D[i + 1] * .6 + D[i + 2] * .1) / 255; D[i] = col[0]; D[i + 1] = col[1]; D[i + 2] = col[2]; D[i + 3] = l < .16 ? 255 : l < .36 ? 150 : l < .55 ? 60 : 0; } q.putImageData(d, 0, 0); g.globalAlpha = a; g.drawImage(c, x, y); g.globalAlpha = 1; }
function mini(room, kind, col) {          // a room as the map-maker saw it: 2 px to a tile
  var c = cv(34, 26), g = c.getContext('2d'), R2 = room.grid; g.fillStyle = 'rgba(255,248,226,.55)'; g.fillRect(0, 0, 34, 26);
  R2.forEach(function (row, r) { row.split('').forEach(function (ch, k) { var f = ch === '_' ? (kind === 'forge' ? '#d0481c' : '#2f6f92') : '^v<>'.indexOf(ch) >= 0 ? '#4d93ae' : ch === 'c' ? '#c0803c' : ch === 'X' ? '#e0a020' : 'DM'.indexOf(ch) >= 0 ? '#8a5426' : null;
    if (solid(ch)) { var near = false; for (var y = -1; y < 2; y++) for (var x = -1; x < 2; x++) if (R2[r + y] && R2[r + y][k + x] && !solid(R2[r + y][k + x])) near = true; f = near ? rgb(col) : 'rgba(' + col + ',.16)'; } if (f) { g.fillStyle = f; g.fillRect(2 + k * 2, 2 + r * 2, 2, 2); } }); }); return c;
}
function sheet(wide, world, kind, nodes, tall) {
  var c = cv(wide, 352), g = c.getContext('2d'), im = g.createImageData(wide, 352), D = im.data, pal = PAPER[kind], seed = kind.length * 7 + 3, look = LOOK[kind], pg = A.hex(look.page), cp = { cp: look.cap.map(A.hex), wl: look.wall.map(A.hex) };
  for (var y = 0; y < 352; y++) for (var x = 0; x < wide; x++) {
    var i = (y * wide + x) * 4, rag = 7 + noise(x / 9, y / 9, seed) * 7 + (noise(x / 3, y / 3, seed + 1) - .5) * 3, e = Math.min(x, y, wide - 1 - x, 351 - y) - rag, q;
    if (e < 0) q = mix(pg, beyond(kind, x, y, 0, seed, cp), .5);
    else { var n = noise(x / 26, y / 26, seed + 2), m = noise(x / 6, y / 6, seed + 3), k = .8 + n * .24 + (m - .5) * .1 + (hash(x, y, seed) - .5) * .05; if (Math.abs(x - wide / 2) < 1 || Math.abs(y - 176) < 1) k *= .9; else if (Math.abs(x - wide / 2 - 1.5) < 1) k *= 1.05; k *= .5 + .5 * Math.min(1, e / 16); q = [pal[0][0] * k, pal[0][1] * k, pal[0][2] * k]; if (e < 1.4) q = mix(q, pal[1], .7); }
    D[i] = q[0]; D[i + 1] = q[1]; D[i + 2] = q[2]; D[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  var col = pal[1], at = spots(tall), f = A.foes[kind];
  (tall ? [[f[0], 122, 48], [f[2], 126, 208]] : [[f[0], 136, 78], [f[1], 218, 176], [f[2], 296, 78]]).forEach(function (d) { ink(g, d[0]({ t: 0 }), d[1], d[2], col, .34); });
  for (var s = 0; s < 5; s++) {              // the way from room to room, in dashes
    var a = at[s], b = at[s + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), side = s & 1 ? -1 : 1, open = nodes[s + 1].open;
    for (var o = 0; o < len; o += 1) { var u = o / len, w = Math.sin(u * Math.PI) * 14 * side + Math.sin(u * 11 + s) * 2.4; if (o % 10 > 5 || (b[1] > a[1] ? o < 44 : len - o < 44) && Math.abs(b[1] - a[1]) > 60) continue; g.fillStyle = 'rgba(' + col + ',' + (open ? .85 : .3) + ')'; g.fillRect(Math.round(a[0] + (b[0] - a[0]) * u - (b[1] - a[1]) / len * w) - 1, Math.round(a[1] + (b[1] - a[1]) * u + (b[0] - a[0]) / len * w) - 1, 2, 2); }
  }
  nodes.forEach(function (nd, n) {
    var boss = n === 5, w2 = boss ? 46 : 38, h2 = boss ? 40 : 30, X = at[n][0] - w2 / 2, Y = at[n][1] - h2 / 2; g.fillStyle = rgb(mix(pal[0], [255, 250, 232], .35)); g.fillRect(X, Y, w2, h2);
    if (boss) { var face = A.bosses[kind]({ t: 0 }), fc = cv(42, 36), fg = fc.getContext('2d'); fg.fillStyle = rgb(mix(col, [0, 0, 0], .3)); fg.fillRect(0, 0, 42, 36); fg.drawImage(face, -27, kind === 'deep' ? -6 : 0); if (nd.open) g.drawImage(fc, X + 2, Y + 2); else { g.fillStyle = rgb(mix(col, pal[0], .25)); g.fillRect(X + 2, Y + 2, 42, 36); g.save(); g.beginPath(); g.rect(X + 2, Y + 2, 42, 36); g.clip(); g.globalAlpha = .5; g.drawImage(shade(face, rgb(mix(col, [0, 0, 0], .5))), X - 25, Y + 2 + (kind === 'deep' ? -6 : 0)); g.restore(); } }
    else if (nd.open) g.drawImage(mini(world.rooms[n], kind, col), X + 2, Y + 2);
    else { g.fillStyle = 'rgba(' + col + ',.2)'; for (var hy = 0; hy < h2 - 4; hy++) for (var hx = 0; hx < w2 - 4; hx++) if ((hx + hy) % 5 === 0) g.fillRect(X + 2 + hx, Y + 2 + hy, 1, 1); }
    if (!nd.open) { var lx = at[n][0], ly = at[n][1]; g.fillStyle = rgb(boss ? pal[0] : col); g.fillRect(lx - 6, ly - 1, 12, 9); g.fillRect(lx - 4, ly - 7, 2, 7); g.fillRect(lx + 2, ly - 7, 2, 7); g.fillRect(lx - 3, ly - 8, 6, 2); g.fillStyle = rgb(boss ? col : pal[0]); g.fillRect(lx - 1, ly + 2, 2, 3); }
    g.fillStyle = 'rgba(' + col + ',' + (nd.open ? 1 : .5) + ')'; [[0, 0, w2, 1], [0, h2 - 1, w2, 1], [0, 0, 1, h2], [w2 - 1, 0, 1, h2]].concat(nd.open ? [[1, h2, w2, 1], [w2, 1, 1, h2]] : []).forEach(function (q) { g.fillRect(X + q[0], Y + q[1], q[2], q[3]); });
    if (nd.stars) for (var st = 0; st < 3; st++) g.drawImage(A.star(nd.stars[st], true), at[n][0] - 17 + st * 12, Y + h2 + 2);
  });
  return c;
}
function shade(c, col) { var o = cv(c.width, c.height), g = o.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height); return o; }
var SHEETS = {};
// nodes: six of { open, stars: [bool, bool, bool] or null }. pick: the one being looked at. Returns nothing; draws wide x 352.
function map(g, wide, world, nodes, pick, ms, still) {
  var tall = wide < 400, key = wide + world.id + JSON.stringify(nodes), im = SHEETS[key]; if (!im) { SHEETS = {}; im = SHEETS[key] = sheet(wide, world, world.id, nodes, tall); }
  g.drawImage(im, 0, 0); if (pick < 0) return; var q = spots(tall)[pick], w = pick === 5 ? 46 : 38, h = pick === 5 ? 40 : 30, b = still ? 0 : Math.round(Math.sin(ms / 180) * 1.5), x = q[0] - w / 2 - 4, y = q[1] - h / 2 - 4;
  g.fillStyle = '#c23a1c'; [[0, 0, 1, 1], [w + 8, 0, -1, 1], [0, h + 8, 1, -1], [w + 8, h + 8, -1, -1]].forEach(function (c) { var cx = x + c[0] - c[2] * b, cy = y + c[1] - c[3] * b; g.fillRect(Math.min(cx, cx + c[2] * 9), cy - (c[3] < 0 ? 2 : 0), 9, 2); g.fillRect(cx - (c[2] < 0 ? 2 : 0), Math.min(cy, cy + c[3] * 9), 2, 9); });
}
var LOGO = null;
// The title over a live room: darkness rising from below, and the name in hot iron.
function title(g, x, wide, ms, still) {
  if (!LOGO) LOGO = [A.word('WARRIOR', 4), A.word('LEGENDS', 4)];
  var d = g.createLinearGradient(0, 96, 0, 176); d.addColorStop(0, 'rgba(7,5,14,0)'); d.addColorStop(1, 'rgba(7,5,14,.86)'); g.fillStyle = d; g.fillRect(x, 96, wide, 256);
  LOGO.forEach(function (l, i) { var lx = Math.round(x + wide / 2 - l.width / 2), ly = 116 + i * 46; g.drawImage(l, lx, ly); if (l.glow) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = still ? .2 : .2 + .14 * Math.sin(ms / 420 + i) + .05 * Math.sin(ms / 90); g.drawImage(l.glow, lx, ly); g.restore(); } });
}
root.SCENE = { tag: tag, map: map, spots: spots, title: title, View: View, LOOK: LOOK, W: 480, H: 352 };
})(typeof window !== 'undefined' ? window : globalThis);
