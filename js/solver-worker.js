/*
 * solver-worker.js — answers "can this room still be won, and how?" away from the page, so that thinking never stutters.
 * Message: { id, room: 'w1-2', dirs: 'RRUL', easy, relic }. Replies: { id, solvable, path }, and for a lost room a second
 * one, { id, keep }: how many of the steps to keep to be able to win again. The page loads this file too, as the global
 * ASK, for browsers that will not start a worker (a page opened from disk).
 */
(function (root) {
  'use strict';
  var alone = typeof window === 'undefined' && typeof importScripts === 'function';
  if (alone) importScripts('rules.js', 'solver.js', 'rooms.js');
  var R = root.RULES, WORD = { U: 'up', D: 'down', L: 'left', R: 'right' };

  // Easy mode is one changed number: half as much health again to start with.
  function roomFor(room, world, easy) {
    if (!easy) return room;
    var o = {}, h = {}, from = room.hero || world.hero, k; for (k in room) o[k] = room[k]; for (k in from) h[k] = from[k];
    h.hp = Math.round(from.hp * 1.5); o.hero = h; return o;
  }
  function answer(m, reply) {
    var world, room; root.WORLDS.forEach(function (w) { w.rooms.forEach(function (r) { if (r.id === m.room) { world = w; room = r; } }); });
    var P = R.parse(roomFor(room, world, m.easy), world), s = R.initial(P), all = [s];
    m.dirs.split('').forEach(function (d) { var o = R.step(P, s, WORD[d]); if (o.state) { s = o.state; all.push(s); } });
    if (s.done) { reply({ id: m.id, solvable: true, path: [] }); return; }
    var a = root.SOLVER.solve(P, s, { relic: m.relic }); reply({ id: m.id, solvable: a.solvable !== false, path: a.path || [] });
    if (a.solvable !== false) return;
    for (var n = all.length - 2; n >= 0; n--) {      // walk back over the steps that changed something until one can still be won
      var p = all[n], q = all[n + 1], far = Math.abs(p.at % P.cols - q.at % P.cols) + Math.abs(Math.floor(p.at / P.cols) - Math.floor(q.at / P.cols)) > 1;
      if (n && p.mask === q.mask && p.flip === q.flip && p.hp === q.hp && !far) continue;
      if (root.SOLVER.solve(P, p, { relic: m.relic }).solvable !== false) { reply({ id: m.id, keep: n }); return; }
    }
    reply({ id: m.id, keep: 0 });
  }
  root.ASK = { answer: answer, roomFor: roomFor };
  if (alone) root.onmessage = function (e) { answer(e.data, function (r) { root.postMessage(r); }); };
})(typeof window !== 'undefined' ? window : self);
