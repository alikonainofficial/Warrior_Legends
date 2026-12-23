/*
 * rules.js — the whole rulebook of Warrior Legends as pure functions. No DOM, no drawing, no sound.
 * The page (js/game.js), the solver (js/solver.js) and tools/check-rooms.js all use this file, so what the
 * checker proves is exactly what the player plays. Defines the global RULES.
 *
 * Grid characters
 *   #  wall            .  floor             S  start            X  exit
 *   ,  secret passage (drawn as a cracked wall, walkable)       _  chasm / deep water / lava (never walkable)
 *   k  brass key       D  brass door        m  moon key         M  moon door
 *   h  potion          a  whetstone (+1 attack)                 d  shield shard (+1 defence)
 *   R  relic           1 2 3  the world's foes                  B  boss      w  boss ward
 *   ^ v < >  current (World 2)              L  lever: reverses every current
 *   c  crust (World 3): turns to lava when you step off it      b  bell: re-forms all broken crust, once
 */
(function (root) {
  'use strict';
  var DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  var FLOW = { '^': 'up', v: 'down', '<': 'left', '>': 'right' };
  var OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
  var ONCE = 'kmDMhad123BwbcR';   // characters that get one bit in state.mask

  function parse(room, world) {
    var g = room.grid, P = {
      rows: g.length, cols: g[0].length, cells: [], bit: [], start: -1, exits: [], objs: [], bits: 0,
      foes: world.foes, boss: room.boss || null, potion: world.potion,
      hero: room.hero || world.hero, relicBit: -1, bellBit: -1, crustMask: 0, errs: []
    };
    g.forEach(function (row, r) {
      if (row.length !== P.cols) P.errs.push('row ' + r + ' is ' + row.length + ' wide, expected ' + P.cols);
      row.split('').forEach(function (ch, c) {
        var i = r * P.cols + c;
        P.cells[i] = ch; P.bit[i] = -1;
        if ('#.,_SXLkmDMhadR123Bwbc^v<>'.indexOf(ch) < 0) P.errs.push('unknown character ' + ch + ' at ' + c + ',' + r);
        if ((!r || !c || r === P.rows - 1 || c === P.cols - 1) && ch !== '#') P.errs.push('border must be wall at ' + c + ',' + r);
        if (ch === 'S') P.start = i;
        if (ch === 'X') P.exits.push(i);
        if (ONCE.indexOf(ch) >= 0) {
          P.bit[i] = P.bits; P.objs.push({ i: i, ch: ch, bit: P.bits });
          if (ch === 'R') P.relicBit = P.bits;
          if (ch === 'b') P.bellBit = P.bits;
          P.bits++;
        }
      });
    });
    if (P.start < 0) P.errs.push('no start');
    if (!P.exits.length) P.errs.push('no exit');
    if (P.bits > 44) P.errs.push('too many objects (' + P.bits + ', limit 44)');
    P.pow = []; for (var b = 0; b <= P.bits; b++) P.pow[b] = Math.pow(2, b);
    P.objs.forEach(function (o) { if (o.ch === 'c') P.crustMask += P.pow[o.bit]; });
    return P;
  }

  function has(P, mask, bit) { return Math.floor(mask / P.pow[bit]) % 2 === 1; }

  function initial(P) {
    return { at: P.start, mask: 0, flip: 0, hp: P.hero.hp, atk: P.hero.atk, def: P.hero.def, k: P.hero.k || 0, m: P.hero.m || 0, steps: 0, wards: 0, done: false };
  }

  function foeAt(P, s, ch) {
    if (ch !== 'B') return P.foes[+ch - 1];
    var b = P.boss, w = s.wards;
    return { name: b.name, hp: b.hp, atk: Math.max(0, b.atk - w * (b.wardAtk || 0)), def: Math.max(0, b.def - w * (b.wardDef || 0)) };
  }
  // The number shown over a foe's head. Infinity = your blade can't hurt it yet.
  function cost(P, s, ch) {
    var f = foeAt(P, s, ch), dmg = s.atk - f.def;
    if (dmg <= 0) return Infinity;
    return (Math.ceil(f.hp / dmg) - 1) * Math.max(0, f.atk - s.def);
  }

  // Damage for standing on tile i: every living watcher with a clear straight line to it.
  function gaze(P, s, i) {
    var total = 0;
    if (!P.foes.some(function (f) { return f && f.gaze; })) return 0;
    for (var d in DIRS) {
      var c = i % P.cols + DIRS[d][0], r = Math.floor(i / P.cols) + DIRS[d][1];
      while (c >= 0 && r >= 0 && c < P.cols && r < P.rows) {
        var j = r * P.cols + c, ch = P.cells[j], gone = P.bit[j] >= 0 && has(P, s.mask, P.bit[j]);
        if (ch === '#' || ch === ',' || ((ch === 'D' || ch === 'M') && !gone)) break;
        if (ch >= '1' && ch <= '3' && !gone) { if (P.foes[+ch - 1].gaze) total += P.foes[+ch - 1].gaze; break; }
        c += DIRS[d][0]; r += DIRS[d][1];
      }
    }
    return total;
  }

  function flowDir(P, s, i) { var f = FLOW[P.cells[i]]; return f ? (s.flip ? OPP[f] : f) : null; }

  // Try to enter tile j. Returns why it was refused (wall, lava, current, locked, armoured, tooStrong, gaze), or applies it to n and pushes events.
  function enter(P, n, j, dir, ev) {
    var ch = P.cells[j], bit = P.bit[j], gone = bit >= 0 && has(P, n.mask, bit);
    if (ch === '#' || ch === '_') return 'wall';
    if (ch === 'c' && gone) return 'lava';
    var flow = flowDir(P, n, j);
    if (flow && flow === OPP[dir]) return 'current';
    var hpCost = 0, foe = !gone && (ch === 'B' || (ch >= '1' && ch <= '3'));
    if (!gone && ch === 'D' && !n.k) return 'locked';
    if (!gone && ch === 'M' && !n.m) return 'locked';
    if (foe) hpCost = cost(P, n, ch);
    if (hpCost === Infinity) return 'armoured';
    if (hpCost >= n.hp) return 'tooStrong';
    var after = n.mask + (foe ? P.pow[bit] : 0);
    var g = gaze(P, { mask: after }, j);
    if (hpCost + g >= n.hp) return 'gaze';
    // accepted
    if (P.cells[n.at] === 'c' && !has(P, n.mask, P.bit[n.at])) { n.mask += P.pow[P.bit[n.at]]; ev.push({ t: 'crumble', i: n.at }); }
    ev.push({ t: 'move', from: n.at, to: j, dir: dir });
    n.at = j;
    if (foe) { n.mask += P.pow[bit]; n.hp -= hpCost; ev.push({ t: 'fight', i: j, foe: ch, cost: hpCost }); }
    else if (!gone && bit >= 0 && ch !== 'c') {
      n.mask += P.pow[bit];
      if (ch === 'k') n.k++; else if (ch === 'm') n.m++;
      else if (ch === 'D') n.k--; else if (ch === 'M') n.m--;
      else if (ch === 'h') n.hp += P.potion;
      else if (ch === 'a') n.atk++; else if (ch === 'd') n.def++;
      else if (ch === 'w') n.wards++;
      else if (ch === 'b') { for (var x = 0; x < P.objs.length; x++) { var o = P.objs[x]; if (o.ch === 'c' && has(P, n.mask, o.bit)) n.mask -= P.pow[o.bit]; } }
      ev.push({ t: 'take', i: j, ch: ch });
    }
    if (g) { n.hp -= g; ev.push({ t: 'gaze', i: j, cost: g }); }
    if (ch === 'L') { n.flip = 1 - n.flip; ev.push({ t: 'lever', i: j }); }
    if (ch === 'X') { n.done = true; ev.push({ t: 'exit', i: j }); }
    return null;
  }

  // One player step. Returns { state, events } or { refused: reason }. Never changes the state passed in.
  function step(P, s, dir) {
    if (s.done) return { refused: 'done' };
    var n = { at: s.at, mask: s.mask, flip: s.flip, hp: s.hp, atk: s.atk, def: s.def, k: s.k, m: s.m, steps: s.steps + 1, wards: s.wards, done: false };
    var ev = [], j = n.at + DIRS[dir][0] + DIRS[dir][1] * P.cols;
    var no = enter(P, n, j, dir, ev);
    if (no) return { refused: no, at: j };
    for (var guard = 0; guard < 200; guard++) {     // carried by the current: free, no steps counted
      var f = flowDir(P, n, n.at);
      if (!f) break;
      var why = enter(P, n, n.at + DIRS[f][0] + DIRS[f][1] * P.cols, f, ev);
      if (why === 'gaze') return { refused: 'gaze', at: j };   // the water would carry you to your death: refuse the whole step
      if (why) break;                                          // something solid is in the way: you stop against it
    }
    return { state: n, events: ev };
  }

  root.RULES = { DIRS: DIRS, parse: parse, initial: initial, step: step, cost: cost, gaze: gaze, foeAt: foeAt, has: has, flowDir: flowDir };
})(typeof window !== 'undefined' ? window : (typeof self !== 'undefined' ? self : globalThis));
