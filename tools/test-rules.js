#!/usr/bin/env node
/* test-rules.js — small checks of js/rules.js and js/score.js. No dependencies: node tools/test-rules.js */
'use strict';
var a = require('assert'), path = require('path'), J = function (f) { require(path.join(__dirname, '..', 'js', f)); };
J('rules.js'); J('solver.js'); J('score.js');
var R = globalThis.RULES, S = globalThis.SOLVER, W = { hero: { hp: 10, atk: 2, def: 0 }, potion: 5, foes: [{ name: 'a', hp: 4, atk: 3, def: 0 }, { name: 'b', hp: 4, atk: 3, def: 2 }, { name: 'eye', hp: 2, atk: 1, def: 0, gaze: 4 }] };
var n = 0; function room(rows, hero) { var P = R.parse({ grid: rows, hero: hero }, W); a.deepStrictEqual(P.errs, []); return P; }
function play(P, dirs) { var s = R.initial(P), o; dirs.split('').forEach(function (d) { o = R.step(P, s, { U: 'up', D: 'down', L: 'left', R: 'right' }[d]); if (o.state) s = o.state; }); return { s: s, last: o }; }
function test(name, f) { f(); n++; console.log('ok  ' + name); }
test('a fight costs (hits needed - 1) x (foe attack - your defence)', function () { var P = room(['#####', '#S1X#', '#####']); a.strictEqual(R.cost(P, R.initial(P), '1'), 3); a.strictEqual(play(P, 'R').s.hp, 7); });
test('a foe you cannot hurt refuses you', function () { a.strictEqual(play(room(['#####', '#S2X#', '#####']), 'R').last.refused, 'armoured'); });
test('a fight that would kill you is refused', function () { a.strictEqual(play(room(['#####', '#S1X#', '#####'], { hp: 3, atk: 2, def: 0 }), 'R').last.refused, 'tooStrong'); });
test('doors take the matching key only', function () { var P = room(['######', '#SkMX#', '######']); a.strictEqual(play(P, 'RR').last.refused, 'locked'); a.strictEqual(play(room(['######', '#SkDX#', '######']), 'RRR').s.done, true); });
test('a current carries you for one step', function () { var r = play(room(['########', '#S>>>.X#', '########']), 'R'); a.strictEqual(r.s.at % 8, 5); a.strictEqual(r.s.steps, 1); });
test('you cannot walk against a current until a lever turns it', function () { a.strictEqual(play(room(['#######', '#S<<.X#', '#######']), 'R').last.refused, 'current'); a.strictEqual(play(room(['########', '#SL<<.X#'.slice(0, 8), '########']), 'RR').s.at % 8, 5); });
test('a gaze that would kill you mid-current refuses the whole step', function () { var P = room(['########', '#S>>>.X#', '####3###', '########'], { hp: 4, atk: 2, def: 0 }); var r = play(P, 'R'); a.strictEqual(r.last.refused, 'gaze'); a.strictEqual(r.s.at, P.start); });
test('gaze stops at walls and closed doors', function () { var P = room(['#######', '#SkD.3#', '#..#.X#', '#######']); a.strictEqual(R.gaze(P, R.initial(P), P.start), 0); a.strictEqual(play(P, 'RR').s.hp, 6); });
test('crust breaks when you leave it, and the bell mends it', function () { var P = room(['######', '#Scb.#', '#X####', '######']); a.strictEqual(play(P, 'RRRL').s.at % 6, 3); a.strictEqual(play(P, 'RRL').last.refused, undefined); P = room(['######', '#Sc..#', '#X####', '######']); a.strictEqual(play(P, 'RRL').last.refused, 'lava'); a.strictEqual(S.solve(P, play(P, 'RR').s).solvable, false); });
test('step never changes the state it was given', function () { var P = room(['#####', '#SkX#', '#####']), s = R.initial(P), c = JSON.stringify(s); R.step(P, s, 'right'); a.strictEqual(JSON.stringify(s), c); });
test('every bar of music is 4 beats, and starts on a note of its chord', function () { for (var k in globalThis.SCORE) { var t = globalThis.SCORE[k]; a.strictEqual(t.lead.length, 8); a.strictEqual(t.chords.length, 8); a.strictEqual(t.bass.length, 8);
  t.lead.forEach(function (b, i) { var sum = 0, names = t.chords[i].split(' ').map(function (x) { return x.replace(/\d/, ''); }); b.split(' ').forEach(function (x) { sum += +x.split(':')[1]; }); a.strictEqual(sum, 4, k + ' bar ' + (i + 1)); a.ok(names.indexOf(b.split(':')[0].replace(/\d/, '')) >= 0, k + ' bar ' + (i + 1) + ' starts off the chord'); }); } });
console.log(n + ' passed');
