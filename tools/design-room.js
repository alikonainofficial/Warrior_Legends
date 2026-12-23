#!/usr/bin/env node
/*
 * design-room.js — places keys, doors and foes in a map you drew, and keeps the placement with the best decisions.
 * You draw the walls and mark slots; the search tries thousands of placements and scores them with the real solver.
 *   node tools/design-room.js tools/example-room.json [seconds] [seed]
 * In the grid: ? = a gate slot (door, foe or nothing), * = an item slot. Everything else is fixed.
 * "bag" lists what to place: D M 1 2 3 go to gates; k m h a d R go to items. "luck" is the target range for the
 * share of random players who finish (high = gentle, low = hard). Paste the result into js/rooms.js and run check-rooms.
 */
'use strict';
var fs = require('fs'), path = require('path');
['rules.js', 'solver.js', 'rooms.js'].forEach(function (f) { require(path.join(__dirname, '..', 'js', f)); });
var R = globalThis.RULES, S = globalThis.SOLVER, D = ['up', 'down', 'left', 'right'];
var t = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), secs = +(process.argv[3] || 20), world = globalThis.WORLDS.filter(function (w) { return w.id === t.world; })[0];
function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var x = Math.imul(a ^ a >>> 15, 1 | a); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }; }
var rand = rng(+(process.argv[4] || 1));
function randomWin(P, r) { var s = R.initial(P); for (var n = 0; n < 80; n++) { var seen = {}, q = [s], picks = []; seen[s.at * 2 + s.flip] = 1;
  for (var i = 0; i < q.length; i++) for (var d = 0; d < 4; d++) { var o = R.step(P, q[i], D[d]).state; if (!o) continue; if (o.done || o.mask !== q[i].mask) { picks.push(o); continue; } var k = o.at * 2 + o.flip; if (!seen[k]) { seen[k] = 1; q.push(o); } }
  if (!picks.length) return false; s = picks[Math.floor(r() * picks.length)]; if (s.done) return true; } return false; }
var slots = t.grid.join('').replace(/[^?*]/g, '').split(''), gates = [], items = [];
slots.forEach(function (c, i) { (c === '?' ? gates : items).push(i); });
var isGate = function (c) { return 'DM123'.indexOf(c) >= 0; }, gb = t.bag.filter(isGate), ib = t.bag.filter(function (c) { return !isGate(c); });
if (gb.length > gates.length || ib.length > items.length) { console.error('Not enough slots: gates ' + gates.length + ' for ' + gb.length + ', items ' + items.length + ' for ' + ib.length); process.exit(2); }
function build(a) { var k = 0; return t.grid.map(function (r) { return r.replace(/[?*]/g, function () { return a[k++]; }); }); }
function score(a, n) {
  var grid = build(a), P = R.parse({ grid: grid, boss: t.boss }, world); if (P.errs.length) { console.error(P.errs.join('\n')); process.exit(2); }
  var s = S.solve(P, R.initial(P), { max: 150000 }); if (!s.solvable) return { score: -1000 };
  if (t.boss) { var Q = R.parse({ grid: grid.map(function (r) { return r.replace('B', '#'); }), boss: t.boss }, world); if (S.solve(Q, R.initial(Q), { max: 150000 }).solvable !== false) return { score: -800 }; }
  var q = P.relicBit >= 0 ? S.solve(P, R.initial(P), { relic: true, max: 150000 }) : null; if (q && !q.solvable) return { score: -500 };
  var used = {}, st = R.initial(P); s.path.forEach(function (d) { var o = R.step(P, st, d); st = o.state; o.events.forEach(function (e) { if (e.t === 'take' || e.t === 'fight') used[e.i] = 1; }); });
  var r = rng(7), w = 0; for (var i = 0; i < n; i++) if (randomWin(P, r)) w++; var L = 100 * w / n, pen = L < t.luck[0] ? (t.luck[0] - L) * 3 : L > t.luck[1] ? (L - t.luck[1]) * 2 : 0;
  return { score: Object.keys(used).length * 6 + Math.min(s.steps, 60) * 0.6 + (q ? Math.min(20, q.steps - s.steps) : 0) - pen, luck: L, steps: s.steps, relic: q && q.steps, states: s.states, grid: grid };
}
function shuffled(x) { x = x.slice(); for (var i = x.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)), y = x[i]; x[i] = x[j]; x[j] = y; } return x; }
function start() { var a = []; [[gates, gb], [items, ib]].forEach(function (p) { var s = shuffled(p[0].map(function (_, i) { return p[1][i] || '.'; })); p[0].forEach(function (k, i) { a[k] = s[i]; }); }); return a; }
var best = { score: -1e9 }, t0 = Date.now(), tried = 0;
while (Date.now() - t0 < secs * 1000) { var a = start(), c = score(a, 60), stale = 0;
  while (stale < 60 && Date.now() - t0 < secs * 1000) { var g = rand() < 0.5 ? gates : items, i = g[Math.floor(rand() * g.length)], j = g[Math.floor(rand() * g.length)]; if (i === undefined || a[i] === a[j]) { stale += 0.3; continue; }
    var b = a.slice(); b[i] = a[j]; b[j] = a[i]; var e = score(b, 60); tried++; if (e.score >= c.score) { stale = e.score > c.score ? 0 : stale + 1; a = b; c = e; } else stale++; }
  if (c.score > best.score) { best = c; best.a = a; } }
if (!best.grid) { console.log('No solvable placement found in ' + tried + ' tries. Loosen the map or the bag.'); process.exit(1); }
var f = score(best.a, 600);
console.log('tried ' + tried + '  steps ' + f.steps + '  par ' + Math.round(f.steps * 1.1) + '  relic ' + f.relic + '  luck ' + f.luck.toFixed(1) + '%  states ' + f.states + '\n' + f.grid.map(function (r) { return "            '" + r + "'"; }).join(',\n'));
