#!/usr/bin/env node
/*
 * check-rooms.js — proves every room and measures how hard it is. No dependencies.
 *   node tools/check-rooms.js [--paths] [--only w1-2]
 * "luck" is the share of 400 random players who finish: each walks to a random reachable thing it can afford.
 */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var ctx = { console: console }; ctx.self = ctx; vm.createContext(ctx);
['rules.js', 'solver.js', 'rooms.js'].forEach(function (f) { var p = path.join(__dirname, '..', 'js', f); vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: p }); });
var R = ctx.RULES, S = ctx.SOLVER, D = ['up', 'down', 'left', 'right'];
var args = process.argv.slice(2), only = args.indexOf('--only') >= 0 ? args[args.indexOf('--only') + 1] : null;

function rng(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function randomPlayer(P, rand) {
  var s = R.initial(P);
  for (var turn = 0; turn < 80; turn++) {
    var seen = {}, q = [s], picks = []; seen[s.at + '|' + s.flip] = 1;
    for (var i = 0; i < q.length; i++) for (var d = 0; d < 4; d++) {
      var o = R.step(P, q[i], D[d]); if (!o.state) continue;
      if (o.state.done) { picks.push(o.state); continue; }
      if (o.state.mask !== q[i].mask) { picks.push(o.state); continue; }
      var k = o.state.at + '|' + o.state.flip; if (seen[k]) continue; seen[k] = 1; q.push(o.state);
    }
    if (!picks.length) return false;
    s = picks[Math.floor(rand() * picks.length)];
    if (s.done) return true;
  }
  return false;
}

var bad = 0;
ctx.WORLDS.forEach(function (w) {
  w.rooms.forEach(function (room) {
    if (only && room.id !== only) return;
    var P = R.parse(room, w), out = [];
    if (P.errs.length) { console.log(room.id + ' INVALID ' + P.errs.join('; ')); bad++; return; }
    var t = Date.now(), a = S.solve(P, R.initial(P)), ms = Date.now() - t;
    var b = P.relicBit >= 0 ? S.solve(P, R.initial(P), { relic: true }) : null;
    var rand = rng(7), wins = 0; for (var i = 0; i < 400; i++) if (randomPlayer(P, rand)) wins++;
    var par = a.solvable ? Math.round(a.steps * 1.1) : null;
    if (!a.solvable || (b && !b.solvable)) bad++;
    if (room.boss) {            // the exit must be impossible to reach without beating the boss
      var P2 = R.parse({ boss: room.boss, grid: room.grid.map(function (g) { return g.replace('B', '#'); }) }, w);
      if (S.solve(P2, R.initial(P2)).solvable !== false) { out.push('BOSS CAN BE SKIPPED'); bad++; }
    }
    if (a.states > 150000) { out.push('TOO MANY STATES for the live hint'); bad++; }
    if (b && b.solvable && b.steps - a.steps < 4) { out.push('relic is not a detour'); bad++; }
    if (a.solvable && room.par !== par) { out.push('par should be ' + par); bad++; }
    console.log([room.id.padEnd(6), room.name.padEnd(22), a.solvable ? 'steps ' + a.steps + ' par ' + par + ' hp ' + a.hp : 'UNSOLVABLE', b ? 'relic ' + (b.solvable ? b.steps : 'NO') : 'no relic', 'luck ' + (wins / 4).toFixed(1) + '%', a.states + ' states ' + ms + ' ms'].concat(out).join('  '));
    if (args.indexOf('--paths') >= 0 && a.path) console.log('   ' + a.path.map(function (x) { return x[0].toUpperCase(); }).join('') + (b && b.path ? '\n   relic ' + b.path.map(function (x) { return x[0].toUpperCase(); }).join('') : ''));
  });
});
process.exit(bad ? 1 : 0);
