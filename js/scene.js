/*
 * scene.js — draws a room: baked floor and walls, animated liquid, depth-sorted things, then light.
 * Prototype for the look of the three worlds. draw(ctx, view, ms) paints a 480x352 buffer.
 */
(function (root) {
'use strict';
var A = root.ART, T = 32, RU = root.RULES, C = A.R;
function cv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rgb(a) { return 'rgb(' + a[0] + ',' + a[1] + ',' + a[2] + ')'; }
function hash(x, y, s) { var h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function noise(x, y, s) { var a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  var p = hash(a, b, s), q = hash(a + 1, b, s), r = hash(a, b + 1, s), t = hash(a + 1, b + 1, s); return (p + (q - p) * u) * (1 - v) + (r + (t - r) * u) * v; }

var LOOK = {
  crypt: { page: '#0b0918', floor: ['#2a2740', '#37334f', '#454060', '#544e70', '#686182'], wall: ['#1d1830', '#332b4c', '#4a3f66', '#655880', '#8a7ba0'], cap: ['#0f0c1c', '#171329', '#221c38'], ambient: [112, 106, 164], hero: [255, 214, 150], lamp: [255, 158, 74], liquid: ['#07060f', '#0b0918', '#100d20', '#171230'], glow: null },
  deep: { page: '#04111a', floor: ['#16303a', '#1f414a', '#2b565b', '#3a6d6c', '#54877e'], wall: ['#0e222e', '#1a3a44', '#28545a', '#3e7470', '#669a88'], cap: ['#071219', '#0c1d26', '#133039'], ambient: [84, 134, 150], hero: [255, 226, 170], lamp: [92, 255, 214], liquid: ['#0a2d4a', '#0f4569', '#1a6a8c', '#5cc8d2'], glow: [40, 150, 170] },
  forge: { page: '#0f0709', floor: ['#1f1720', '#2d222b', '#3d2f38', '#504047', '#6b575a'], wall: ['#20131a', '#3a2229', '#573239', '#7a4a48', '#a86f5c'], cap: ['#0e080c', '#170d12', '#24141a'], ambient: [140, 96, 102], hero: [255, 224, 176], lamp: [255, 120, 40], liquid: ['#a51c14', '#e24a12', '#ff8a1e', '#ffe27a'], glow: [255, 92, 20] }
};
function solid(ch) { return ch === '#' || ch === ','; }

// ---- static layer: baked once per room
function bake(P, look, seed, kind) {
  var W = P.cols * T, H = P.rows * T, c = cv(W, H), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data;
  var fl = look.floor.map(A.hex), wl = look.wall.map(A.hex), cp = look.cap.map(A.hex);
  function at(x, y) { return x < 0 || y < 0 || x >= P.cols || y >= P.rows ? '#' : P.cells[y * P.cols + x]; }
  function set(x, y, q) { var i = (y * W + x) * 4; d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; d[i + 3] = 255; }
  function pick(r, v) { return r[Math.max(0, Math.min(r.length - 1, Math.round(v * (r.length - 1))))]; }
  for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
    var tx = x >> 5, ty = y >> 5, ch = at(tx, ty), px = x & 31, py = y & 31, n = noise(x / 5, y / 5, seed), n2 = noise(x / 23, y / 23, seed + 5), g1 = hash(x, y, seed);
    if (ch === '_' ) { continue; }
    if (solid(ch)) {
      var below = at(tx, ty + 1), front = !solid(below);
      if (front && py >= 9) {                                   // wall face: courses of stone, lit at the top
        var fy = py - 9, bh = kind === 'deep' ? 6 : 8, row = Math.floor(fy / bh), bw = kind === 'forge' ? 32 : kind === 'deep' ? 12 : 16, off = (row & 1) * bw / 2;
        var bx = ((x + off) % bw + bw) % bw, by = fy % bh, id = hash(Math.floor((x + off) / bw), row + ty * 7, seed), v = 0.5 + (id - 0.5) * 0.28 + (n - 0.5) * 0.3 - fy / 23 * 0.22;
        if (bx < 1 || by < 1) v = 0.08; else if (by === 1 || bx === 1) v += 0.24; else if (by === bh - 1 || bx === bw - 1) v -= 0.16;
        if (kind === 'deep' && noise(x / 7, y / 11, seed + 9) > 0.62) { set(x, y, C.moss[Math.max(0, Math.min(4, Math.round(v * 4)))]); continue; }
        if (kind === 'forge' && (bx === 4 || bx === 27) && by === 4) v = 0.95;
        if (ch === ',' && Math.abs(px - 15 - Math.sin(py * 0.7) * 3) < 1 && py > 12) v = 0;                 // the tell-tale crack
        set(x, y, pick(wl, v));
      } else {                                                  // wall top
        var e = 0.35 + (n2 - 0.5) * 0.9 + (g1 - 0.5) * 0.12, lim = front ? 8 : 31;
        var rim = (front && py >= 6) || (!solid(at(tx, ty - 1)) && py < 2) || (!solid(at(tx - 1, ty)) && px < 2) || (!solid(at(tx + 1, ty)) && px > 29);
        set(x, y, rim ? wl[front && py === 8 ? 4 : 3] : pick(cp, e)); if (rim && front && py < 8) set(x, y, wl[2]);
      }
    } else {                                                    // floor
      var v2 = 0.45 + (n - 0.5) * 0.34 + (n2 - 0.5) * 0.5;
      if (kind === 'crypt') { var sx = px, sy = py, cut = hash(tx, ty, seed + 3); if (cut > 0.45) { sx = px & 15; } if (cut > 0.7 || cut < 0.2) sy = py & 15; v2 += (hash(tx * 2 + (cut > .45 ? px >> 4 : 0), ty * 2 + (cut > .7 || cut < .2 ? py >> 4 : 0), seed) - .5) * .3; if (sx === 0 || sy === 0) v2 = 0.02; else if (sx === 1 || sy === 1) v2 += 0.2; }
      if (kind === 'deep') { var q = 10, ox = (Math.floor(y / 8) & 1) * 5, bx2 = (x + ox) % q, by2 = y % 8; v2 += (hash(Math.floor((x + ox) / q), Math.floor(y / 8), seed) - .5) * .5; if (!bx2 || !by2) v2 -= 0.4; else if (bx2 === 1 || by2 === 1) v2 += 0.16; }
      if (kind === 'forge') { if (px === 0 || py === 0) v2 = 0; else if (px === 1 || py === 1) v2 += 0.24; else if (((px === 4 || px === 27) && (py === 4 || py === 27))) v2 = 1; else if (hash(tx, ty, seed + 8) > .62 && (px + py) % 8 < 2 && px > 5 && px < 27 && py > 5 && py < 27) v2 -= .3; }
      var sh = 1; if (solid(at(tx, ty - 1))) sh *= 0.42 + 0.58 * Math.min(1, py / 11); if (solid(at(tx - 1, ty))) sh *= 0.68 + 0.32 * Math.min(1, px / 7); if (solid(at(tx + 1, ty))) sh *= 0.84 + 0.16 * Math.min(1, (31 - px) / 5);
      var fc = pick(fl, v2); set(x, y, [fc[0] * sh, fc[1] * sh, fc[2] * sh]);
    }
  }
  g.putImageData(im, 0, 0);
  // dressing: small things that make each world its own place. Never on a tile that holds an object.
  for (var r = 1; r < P.rows - 1; r++) for (var k = 1; k < P.cols - 1; k++) {
    var h = hash(k, r, seed + 77), X = k * T, Y = r * T; if (at(k, r) !== '.') continue;
    if (kind === 'crypt' && h < .1) { var s = new A.Sprite(20, 12); s.ball(6, 6, 4, 3.6, C.bone, -.1).dot(4, 5, '#1a1220', 1, 2).dot(7, 5, '#1a1220', 1, 2).limb(11, 9, 1, 18, 6, 1, C.bone, -.1); g.drawImage(s.render(), X + 5, Y + 14); }
    if (kind === 'crypt' && h > .9) { g.fillStyle = '#5b1230'; g.globalAlpha = .55; g.beginPath(); g.ellipse(X + 16, Y + 17, 9, 5, .3, 0, 7); g.fill(); g.globalAlpha = 1; }
    if (kind === 'deep' && h < .16) { for (var m = 0; m < 3; m++) { var f = new A.Sprite(12, 14); f.limb(6, 13, 1.2, 6, 6, 1.1, C.bone, -.1).ball(6, 5, 4, 3, C.ghost, .1); g.drawImage(f.render(), X + 3 + m * 7, Y + 9 + (m & 1) * 6); } }
    if (kind === 'deep' && h > .84) { g.fillStyle = 'rgba(92,200,210,.22)'; g.beginPath(); g.ellipse(X + 16, Y + 18, 12, 7, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(200,250,245,.4)'; g.fillRect(X + 10, Y + 15, 7, 1); }
    if (kind === 'forge' && h < .12) { var o = new A.Sprite(22, 14); o.ball(7, 9, 5, 4, C.slag).ball(14, 8, 5.4, 5, C.slag, .06).ball(11, 6, 2, 1.6, C.ember, .1); g.drawImage(o.render(), X + 5, Y + 12); }
  }
  return c;
}

function liquid(g, P, look, ms, kind, only) {      // chasm, water or lava: 4 colours pushed about by two noises
  var pal = look.liquid.map(A.hex), W = P.cols * T;
  P.cells.forEach(function (ch, i) {
    if (only ? only.indexOf(i) < 0 : ch !== '_') return; var X = i % P.cols * T, Y = Math.floor(i / P.cols) * T, im = g.createImageData(T, T), up = Math.floor(i / P.cols) ? P.cells[i - P.cols] : '#';
    for (var y = 0; y < T; y++) for (var x = 0; x < T; x++) { var wx = X + x, wy = Y + y, t = ms / 1000;
      var v = noise(wx / 13 + t * .35, wy / 9 - t * .2, 3) * .65 + noise(wx / 5 - t * .5, wy / 5 + t * .3, 4) * .45, k = kind === 'crypt' ? (v > .66 ? 2 : v > .45 ? 1 : 0) : v > .74 ? 3 : v > .58 ? 2 : v > .38 ? 1 : 0;
      if (up !== '_' && y < 5) k = kind === 'forge' ? (y < 2 ? 0 : 1) : 0; if (up !== '_' && y === 5 && kind !== 'crypt') k = 3;
      var q = pal[k], j = (y * T + x) * 4; im.data[j] = q[0]; im.data[j + 1] = q[1]; im.data[j + 2] = q[2]; im.data[j + 3] = 255; }
    g.putImageData(im, X, Y);
  });
}
function current(g, X, Y, dir, ms, look) {
  var pal = look.liquid; g.save(); g.translate(X + 16, Y + 16); g.rotate({ right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[dir]);
  g.fillStyle = pal[1]; g.fillRect(-16, -13, 32, 26); g.fillStyle = pal[0]; g.fillRect(-16, -15, 32, 3); g.fillRect(-16, 12, 32, 3);
  var o = Math.floor(ms / 45) % 16; g.fillStyle = pal[2]; for (var r = -9; r < 11; r += 6) for (var k = -2; k < 3; k++) { var x = k * 16 + (o + r * 3 + 60) % 16 - 8; g.fillRect(Math.max(-16, x), r, Math.min(7, 16 - x), 1); }
  g.fillStyle = pal[3]; for (k = -1; k < 2; k++) { x = k * 16 + o - 8; for (var a = 0; a < 6; a++) { if (x - a >= -16 && x - a < 15) { g.fillRect(x - a, -a, 2, 1); g.fillRect(x - a, a, 2, 1); } } } g.restore();
}
function crust(g, X, Y, ms, seed) {
  g.fillStyle = '#ff7a1e'; g.fillRect(X, Y, 32, 32); g.fillStyle = '#ffc24a'; g.fillRect(X + 3, Y + 14, 26, 3);
  [[1, 1, 13, 11], [16, 1, 14, 8], [1, 14, 9, 16], [12, 12, 11, 9], [25, 11, 6, 11], [12, 23, 8, 8], [22, 24, 9, 7]].forEach(function (q, i) { var v = hash(i, seed, 2); g.fillStyle = v > .5 ? '#3a2a30' : '#30222a'; g.fillRect(X + q[0], Y + q[1], q[2], q[3]); g.fillStyle = '#5c454a'; g.fillRect(X + q[0], Y + q[1], q[2], 1); g.fillRect(X + q[0], Y + q[1], 1, q[3]); });
}
function door(kind, moon, side) {
  var s = new A.Sprite(32, 44), M = moon ? C.ghost : C.brass, B = kind === 'forge' ? C.iron : kind === 'deep' ? C.moss : C.wood;
  if (side) { s.poly([[10, 4], [22, 4], [22, 42], [10, 42]], B, .62, .3); for (var i = 0; i < 4; i++) s.poly([[9, 8 + i * 9], [23, 8 + i * 9], [23, 11 + i * 9], [9, 11 + i * 9]], M, .8, .4); s.ball(16, 24, 5, 5, M, .1).dot(15, 22, '#120a18', 2, 5); return s.render(); }
  s.poly([[1, 14], [4, 6], [11, 1], [21, 1], [28, 6], [31, 14], [31, 43], [1, 43]], C.iron, .75, .35); s.poly([[4, 15], [7, 8], [12, 4], [20, 4], [25, 8], [28, 15], [28, 43], [4, 43]], B, .7, .3);
  for (i = 0; i < 3; i++) s.dot(9 + i * 7, 6, B[0], 1, 36); s.poly([[4, 13], [28, 13], [28, 16], [4, 16]], M, .85, .4); s.poly([[4, 34], [28, 34], [28, 37], [4, 37]], M, .85, .4);
  s.ball(16, 25, 5.6, 6, M, .08); s.ball(16, 23.6, 1.8, 1.8, C.violet, -.9).dot(15, 24, '#120a18', 2, 5); return s.render();
}
function exit() { var s = new A.Sprite(32, 40); s.poly([[2, 39], [2, 12], [8, 3], [24, 3], [30, 12], [30, 39]], C.steel, .8, .35).poly([[6, 39], [6, 13], [10, 7], [22, 7], [26, 13], [26, 39]], C.brass, 1.2, .9); for (var i = 0; i < 4; i++) s.poly([[7 + i, 36 - i * 5], [25 - i, 36 - i * 5], [25 - i, 39 - i * 5], [7 + i, 39 - i * 5]], C.brass, .9 - i * .02, .45); return s.render(); }
function lever(flip) { var s = new A.Sprite(32, 32); s.ball(16, 23, 10, 6, C.iron, .06).limb(16, 21, 1.6, flip ? 24 : 8, 8, 1.4, C.brass, .1).ball(flip ? 24 : 8, 7, 3.4, 3.4, C.red, .15); return s.render(); }
function bell() { var s = new A.Sprite(32, 40); s.limb(5, 38, 1.8, 5, 6, 1.8, C.wood).limb(27, 38, 1.8, 27, 6, 1.8, C.wood).limb(3, 5, 1.8, 29, 5, 1.8, C.wood, .1).poly([[12, 9], [20, 9], [22, 20], [26, 27], [6, 27], [10, 20]], C.brass, 1, .45).ball(16, 28.5, 2.4, 2.4, C.brass, -.1); return s.render(); }
function ward(kind) { var s = new A.Sprite(32, 40), F = kind === 'deep' ? C.ghost : kind === 'forge' ? C.ember : C.violet; s.ball(16, 35, 9, 4, C.iron, .05).limb(16, 34, 3, 16, 24, 4, C.iron, .05).ball(16, 22, 8, 4, C.brass, .05).ball(16, 14, 5, 7, F, .22).ball(16, 16, 2.4, 3.6, F, .7).limb(16, 9, 2, 17, 3, .8, F, .2); return s.render(); }

function torch(g, x, y, ms, seed, look) { // wall lamp: bracket + 3-shape flame
  g.fillStyle = '#0b0a14'; g.fillRect(x - 3, y + 2, 6, 7); g.fillStyle = '#8a5426'; g.fillRect(x - 2, y + 3, 4, 5); var f = Math.sin(ms / 90 + seed) + Math.sin(ms / 57 + seed * 3), l = look.lamp;
  g.fillStyle = rgb(l); g.fillRect(x - 3, y - 4, 6, 7); g.fillRect(x - 2, y - 7 - (f > .3 ? 1 : 0), 4, 4); g.fillStyle = '#fff6d0'; g.fillRect(x - 1, y - 2, 3, 4);
}
function digit(g, str, x, y, col) {   // 3x5 pixel digits with outline
  var F = { 0: '757', 1: '262', 2: '', 3: '', '-': '' }, G = { 0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [7, 1, 7, 4, 7], 3: [7, 1, 7, 1, 7], 4: [5, 5, 7, 1, 1], 5: [7, 4, 7, 1, 7], 6: [7, 4, 7, 5, 7], 7: [7, 1, 1, 2, 2], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 7], '!': [2, 2, 2, 0, 2] }, w = str.length * 4 + 7;
  x = Math.round(x - w / 2); g.fillStyle = '#0b0a14'; g.fillRect(x - 2, y - 2, w + 3, 9); g.fillStyle = col; str.split('').forEach(function (c, i) { G[c].forEach(function (b, r) { for (var k = 0; k < 3; k++) if (b >> (2 - k) & 1) g.fillRect(x + i * 4 + k, y + r, 1, 1); }); });
  var hx = x + str.length * 4 + 1; g.fillStyle = '#f2545b'; g.fillRect(hx, y, 2, 3); g.fillRect(hx + 3, y, 2, 3); g.fillRect(hx, y + 1, 5, 2); g.fillRect(hx + 1, y + 3, 3, 1); g.fillRect(hx + 2, y + 4, 1, 1);
}

function View(worldIx, room, world) {
  this.P = RU.parse(room, world); this.s = RU.initial(this.P); this.kind = world.id; this.look = LOOK[world.id]; this.seed = room.id.charCodeAt(1) * 31 + room.id.charCodeAt(3);
  this.base = bake(this.P, this.look, this.seed, this.kind); this.light = cv(this.P.cols * T, this.P.rows * T); this.vig = cv(this.P.cols * T, this.P.rows * T); this.cache = {};
  var P = this.P, lamps = this.lamps = []; for (var r = 0; r < P.rows - 1; r++) for (var c = 1; c < P.cols - 1; c++) if (solid(P.cells[r * P.cols + c]) && P.cells[r * P.cols + c] !== ',' && !solid(P.cells[(r + 1) * P.cols + c]) && P.cells[(r + 1) * P.cols + c] !== 'D' && (c * 3 + r * 5 + this.seed) % 7 === 0) lamps.push([c * T + 16, r * T + 19]);
}
View.prototype.spr = function (k, f) { return this.cache[k] || (this.cache[k] = f()); };
View.prototype.draw = function (g, ms) {
  var P = this.P, s = this.s, look = this.look, kind = this.kind, me = this, W = P.cols * T, H = P.rows * T, lights = [], things = [], ph = Math.floor(ms / 160) % 4 / 4;
  g.imageSmoothingEnabled = false; liquid(g, P, look, ms, kind); g.drawImage(this.base, 0, 0);
  var broken = P.objs.filter(function (o) { return o.ch === 'c' && RU.has(P, s.mask, o.bit); }).map(function (o) { return o.i; });
  if (broken.length) { liquid(g, P, look, ms, kind, broken); broken.forEach(function (i) { lights.push([i % P.cols * T + 16, Math.floor(i / P.cols) * T + 16, 62, look.glow, .5]); }); }
  // watched ground: every tile a living watcher can see is tinted, so the price of a step is never a surprise
  if (this.gazeKey !== s.mask) { this.gazeKey = s.mask; this.gazed = P.cells.map(function (ch, i) { return solid(ch) || ch === '_' ? 0 : RU.gaze(P, s, i); }); }
  this.gazed.forEach(function (n, i) { if (!n) return; var X = i % P.cols * T, Y = Math.floor(i / P.cols) * T; g.fillStyle = (kind === 'forge' ? 'rgba(255,130,40,' : 'rgba(170,255,90,') + (.2 + .06 * Math.sin(ms / 300)).toFixed(3) + ')'; g.fillRect(X + 2, Y + 2, 28, 28); });
  P.cells.forEach(function (ch, i) {
    var c = i % P.cols, r = Math.floor(i / P.cols), X = c * T, Y = r * T, gone = P.bit[i] >= 0 && RU.has(P, s.mask, P.bit[i]), f = RU.flowDir(P, s, i);
    if (f) { current(g, X, Y, f, ms, look); if ((c + r) % 2) lights.push([X + 16, Y + 16, 34, [50, 150, 170], .5]); }
    if (ch === 'c' && !gone) { crust(g, X, Y, ms, i); lights.push([X + 16, Y + 16, 30, [255, 110, 30], .45]); }
    if (ch === '_' && look.glow) lights.push([X + 16, Y + 16, kind === 'forge' ? 62 : 40, look.glow, kind === 'forge' ? .5 : .32]);
    if (gone) return;
    var bob = Math.round(Math.sin(ms / 420 + i) * 1.4) - (i === s.at - P.cols ? 17 : 0);   // an item right behind the hero floats above his helm
    if (ch === 'D' || ch === 'M') { var side = solid(P.cells[i - P.cols]) && solid(P.cells[i + P.cols]); things.push([Y + 30, me.spr(ch + side, function () { return door(kind, ch === 'M', side); }), X, Y - 11]); }
    else if ('kmhadR'.indexOf(ch) >= 0) { things.push([Y + 20, me.spr(ch, function () { return A.item(ch); }), X + 4, Y + 2 + bob, 1]); lights.push([X + 16, Y + 14, 26, ch === 'm' ? [140, 210, 255] : ch === 'R' ? [210, 130, 255] : ch === 'h' ? [255, 110, 110] : [255, 220, 140], .5]); }
    else if (ch === 'X') { things.push([Y + 24, me.spr('X', exit), X, Y - 9]); lights.push([X + 16, Y + 8, 74, [255, 214, 120], .95]); }
    else if (ch === 'L') things.push([Y + 20, me.spr('L' + s.flip, function () { return lever(s.flip); }), X, Y - 2]);
    else if (ch === 'b') things.push([Y + 26, me.spr('b', bell), X, Y - 9]);
    else if (ch === 'w') { things.push([Y + 24, me.spr('w', function () { return ward(kind); }), X, Y - 9]); lights.push([X + 16, Y + 2, 56, kind === 'deep' ? [120, 210, 255] : kind === 'forge' ? [255, 130, 40] : [190, 110, 255], .9]); }
    else if (ch === 'B') { var b = A.bosses[kind]; things.push([Y + 40, me.spr('B' + ph, function () { return b({ t: ph }); }), X - 32, Y - 62, 2]); lights.push([X + 16, Y - 10, 80, kind === 'deep' ? [130, 220, 235] : kind === 'forge' ? [255, 150, 70] : [190, 130, 255], .7]); }
    else if (ch >= '1' && ch <= '3') { var n = +ch - 1; things.push([Y + 28, me.spr(ch + ph, function () { return A.foes[kind][n]({ t: ph }); }), X - 4, Y - 13, 1]); lights.push([X + 16, Y + 6, 30, [190, 180, 200], .5]); if (kind === 'forge' && n !== 1) lights.push([X + 16, Y + 8, 36, [255, 120, 40], .6]); if (kind === 'crypt' && n === 2) lights.push([X + 16, Y + 8, 36, [120, 190, 255], .6]); }
  });
  this.lamps.forEach(function (l, i) { torch(g, l[0], l[1], ms, i, look); lights.push([l[0], l[1] + 6, 84 + Math.sin(ms / 130 + i * 2) * 3, look.lamp, .85]); });
  var hx = this.hero ? Math.round(this.hero.x) : s.at % P.cols * T, hy = this.hero ? Math.round(this.hero.y) : Math.floor(s.at / P.cols) * T; things.push([hy + 29, this.spr('hero' + A.look, function () { return A.hero({ t: 0 }); }), hx + 16 - A.HERO.x, hy + 28 - A.HERO.y, 3]); lights.push([hx + 16, hy + 8, 118, look.hero, 1]);
  things.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (t) { if (t[4]) { g.fillStyle = 'rgba(5,4,12,.42)'; g.beginPath(); g.ellipse(t[4] === 3 ? t[2] + A.HERO.x : t[2] + t[1].width / 2, t[3] + (t[4] === 3 ? A.HERO.y : t[1].height - (t[1].width === 24 ? -2 : 3)), t[4] === 3 ? 12 : t[1].width * .3, 3.6, 0, 0, 7); g.fill(); } g.drawImage(t[1], t[2], t[3]); });
  // light: ambient colour + additive pools, multiplied over the picture, then a faint additive bloom
  var l = this.light.getContext('2d'); l.globalCompositeOperation = 'source-over'; l.fillStyle = rgb(look.ambient); l.fillRect(0, 0, W, H); l.globalCompositeOperation = 'lighter';
  function pool(q, k, a) { var gr = k.createRadialGradient(q[0], q[1], 0, q[0], q[1], q[2]); var c = q[3].join(','); gr.addColorStop(0, 'rgba(' + c + ',' + q[4] * a + ')'); gr.addColorStop(.45, 'rgba(' + c + ',' + q[4] * a * .5 + ')'); gr.addColorStop(1, 'rgba(' + c + ',0)'); k.fillStyle = gr; k.fillRect(q[0] - q[2], q[1] - q[2], q[2] * 2, q[2] * 2); }
  lights.forEach(function (q) { pool(q, l, .85); });
  g.save(); g.globalCompositeOperation = 'multiply'; g.drawImage(this.light, 0, 0); g.globalCompositeOperation = 'lighter'; lights.forEach(function (q) { pool([q[0], q[1], q[2] * .7, q[3], q[4]], g, .16); }); g.restore();
  // floating motes
  g.save(); g.globalCompositeOperation = 'lighter'; for (var i = 0; i < 46; i++) { var t = ms / 1000 * (.3 + hash(i, 1, 9) * .5), x = (hash(i, 2, 9) * W + Math.sin(t + i) * 9) % W, y = kind === 'crypt' ? (hash(i, 3, 9) * H + t * 5) % H : H - (hash(i, 3, 9) * H + t * (kind === 'forge' ? 26 : 9)) % H; g.fillStyle = kind === 'forge' ? 'rgba(255,150,60,.75)' : kind === 'deep' ? 'rgba(120,255,225,.4)' : 'rgba(200,190,255,.28)'; g.fillRect(x | 0, y | 0, 1 + (i % 9 === 0), 1 + (i % 9 === 0)); } g.restore();
  // prices over foes and bosses, drawn after the light so they are always readable
  P.cells.forEach(function (ch, i) { if (!(ch === 'B' || (ch >= '1' && ch <= '3')) || RU.has(P, s.mask, P.bit[i])) return; var k = RU.cost(P, s, ch), X = i % P.cols * T + 16, Y = Math.floor(i / P.cols) * T; digit(g, k === Infinity ? '!' : String(k), X, ch === 'B' ? Y + 27 : Y - 21 < 1 ? Y + 24 : Y - 21, k === Infinity || k >= s.hp ? '#ff6b6b' : k > s.hp / 2 ? '#ffd166' : '#9df0b0'); });
};
root.SCENE = { View: View, LOOK: LOOK, W: 480, H: 352 };
})(typeof window !== 'undefined' ? window : globalThis);
