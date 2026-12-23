/*
 * solver.js — breadth-first search over RULES. Used by the page (hints, "this room is lost") and by
 * tools/check-rooms.js. Exact: states with the same tile + mask are pruned only when a state reached in
 * no more steps already had at least as much health. Defines the global SOLVER.
 */
(function (root) {
  'use strict';
  var R = root.RULES, D = ['up', 'down', 'left', 'right'];

  // opts: { relic: true → must also hold the relic at the exit, max: state limit }
  // → { solvable, steps, path: [dir…], hp, states, capped }
  function solve(P, from, opts) {
    opts = opts || {};
    var relicBit = opts.relic ? P.relicBit : -1, max = opts.max || 3e6;
    var relicPow = P.relicBit >= 0 ? P.pow[P.relicBit] : 0;
    var N = P.cols * P.rows * 2, best = new Map();
    var q = [from], par = [-1], via = [null];
    function key(s) {
      var m = s.mask;
      if (relicPow && relicBit < 0 && R.has(P, m, P.relicBit)) m -= relicPow;   // relic is irrelevant here
      return m * N + s.at * 2 + s.flip;
    }
    best.set(key(from), from.hp);
    for (var i = 0; i < q.length; i++) {
      if (q.length > max) return { solvable: null, states: q.length, capped: true };
      var s = q[i];
      for (var d = 0; d < 4; d++) {
        var o = R.step(P, s, D[d]);
        if (!o.state) continue;
        var n = o.state;
        if (n.done) {
          if (relicBit >= 0 && !R.has(P, n.mask, relicBit)) continue;
          var path = [D[d]];
          for (var p = i; par[p] >= 0; p = par[p]) path.push(via[p]);
          return { solvable: true, steps: n.steps - from.steps, path: path.reverse(), hp: n.hp, states: q.length };
        }
        var k = key(n), b = best.get(k);
        if (b !== undefined && b >= n.hp) continue;
        best.set(k, n.hp);
        q.push(n); par.push(i); via.push(D[d]);
      }
    }
    return { solvable: false, states: q.length };
  }
  root.SOLVER = { solve: solve };
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
