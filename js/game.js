/*
 * game.js — owns the state of play and the loop. Rules live in js/rules.js, pictures in js/scene.js, the page
 * around the canvas in js/ui.js. The logical state `s` changes at once; `vis` is the state being shown, which
 * catches up event by event while the hero is animated.
 */
(function () {
  'use strict';
  var A = window.Arcade, RU = window.RULES, UI = window.UI, SCENE = window.SCENE, T = 32;
  var STEP_MS = 130, SWEEP_MS = 62;    // one tile on foot; one tile carried by a current
  var SWING_MS = 300;                  // sword up, down, through
  var PUSH_MS = 110;                   // a door starts to swing before he steps through
  var HOLD_MS = 180;                   // a press shorter than this is always exactly one step
  var KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  var LETTER = { up: 'U', down: 'D', left: 'L', right: 'R' }, WORD = { U: 'up', D: 'down', L: 'left', R: 'right' }, ALL = ['up', 'down', 'left', 'right'];
  var ROOMS = [];   // flat list: { world, ix, room, id, label }
  WORLDS.forEach(function (w, i) { w.rooms.forEach(function (r) { ROOMS.push({ world: w, ix: i, room: r, id: r.id, label: r.id.slice(1).replace('-', '.') + ' ' + r.name }); }); });

  // Phones held upright see 9 of the 15 columns. The canvas can't change size later, so turning the phone reloads the page.
  var upright = window.matchMedia('(orientation: portrait)');
  function tall() { return upright.matches && A.touch.isCoarse(); }
  var narrow = tall(), VIEW = { cols: narrow ? 9 : 15, rows: 11 }, W = 15 * T, H = 11 * T;

  var cur = null, view = null, P = null, s = null, vis = null, hist = [], dirs = '', clock = 0, leaving = 0;
  var anim = null, buffer = null, travel = [], nudge = null, stuck = null, face = 'down';
  var stride = 0, hurt = 0, slow = { n: 0, ms: 0, low: false }, still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var cam = 0, zoom = 0, zoomTo = 0;
  var buf = document.createElement('canvas'); buf.width = W; buf.height = H;
  var bufCtx = buf.getContext('2d');

  // ------------------------------------------------------------ rooms and the saved run
  function find(id) { id = String(id); if (/^\d\.\d$/.test(id)) id = 'w' + id.replace('.', '-'); return ROOMS.filter(function (r) { return r.id === id; })[0]; }
  function load(entry, path) {
    cur = entry; view = new SCENE.View(cur.ix, cur.room, cur.world); P = view.P; view.low = slow.low; hist = []; dirs = ''; leaving = 0; s = RU.initial(P); face = 'down'; calm();
    (path || '').split('').every(function (d) {      // replaying the steps rebuilds the position and every undo
      var o = WORD[d] ? RU.step(P, s, WORD[d]) : {}; if (!o.state || o.state.done) return false;
      hist.push(s); s = o.state; dirs += d; face = WORD[d]; return true;
    });
    UI.title(cur.label); UI.theme(SCENE.LOOK[cur.world.id].page); UI.announce(cur.label); settle(); cam = camGoal(); save();
  }
  function restart() { if (cur) load(cur); }
  function next() { load(ROOMS[(ROOMS.indexOf(cur) + 1) % ROOMS.length]); }
  function save() { A.store.set('run', { room: cur.id, dirs: s.done ? '' : dirs }); }

  // ------------------------------------------------------------ play
  function step(dir, instant) {
    if (s.done) return false;
    face = dir;
    var o = RU.step(P, s, dir);
    if (o.refused) { refuse(o, dir); return false; }
    var from = s; hist.push(s); s = o.state; dirs += LETTER[dir]; UI.hush(); save(); nudge = null; stuck = null;
    if (instant) settle(); else { anim = script(o.events); vis = copy(from); UI.enable('undo', true); }
    return true;
  }
  function undo() { calm(); if (!hist.length) return; s = hist.pop(); dirs = dirs.slice(0, -1); leaving = 0; UI.hush(); save(); settle(); }
  function calm() { if (view) view.acts = {}; hurt = 0; anim = null; buffer = null; travel = []; nudge = null; stuck = null; }

  function refuse(o, dir) {
    var ch = P.cells[o.at], why = { locked: ch === 'M' ? 'Needs a moon key' : 'Needs a brass key', armoured: 'Your blade can\u2019t hurt it yet', gaze: 'That step would kill you',
      current: 'The current is too strong', lava: 'That is lava now' }[o.refused];
    if (o.refused === 'tooStrong') why = 'It would kill you: costs ' + RU.cost(P, s, ch) + ', you have ' + s.hp;
    nudge = { dir: dir, t: 0 }; travel = []; buffer = null; if (why) sayAtHero(why);
  }
  function sayAtHero(text) {
    var x = s.at % P.cols * T + 16, y = Math.floor(s.at / P.cols); UI.say(text, (x - (narrow ? cam : 0)) / (VIEW.cols * T), (y + 1.1) / VIEW.rows);
  }

  // ------------------------------------------------------------ showing a step
  function copy(a) { var b = {}; for (var k in a) b[k] = a[k]; return b; }
  // Events become legs: each move is one leg, and whatever follows it happens on arrival. A swing or a push comes before its step.
  function script(events) {
    var legs = [], early = [], first = true, opened = null;
    events.forEach(function (e, n) {
      if (e.t === 'move') {
        var fight = events[n + 1] && events[n + 1].t === 'fight' ? [events[n + 1]] : null;
        if (fight) { legs.push({ from: e.from, to: e.from, dir: e.dir, ms: SWING_MS, swing: true, start: early, hit: fight, end: [] }); early = []; }
        if (first && /[DM]/.test(P.cells[e.to]) && events[n + 1] && events[n + 1].t === 'take') { legs.push({ from: e.from, to: e.from, dir: e.dir, ms: PUSH_MS, still: true, start: early.concat(events[n + 1]), end: [] }); early = []; opened = events[n + 1]; }
        legs.push({ from: e.from, to: e.to, dir: e.dir, ms: first ? STEP_MS : SWEEP_MS, swept: !first, start: early, end: [] }); early = []; first = false;
      } else if (e.t === 'fight' || e === opened) return;            // already played, before the step
      else if (legs.length && e.t !== 'crumble') legs[legs.length - 1].end.push(e); else early.push(e);
    });
    return { legs: legs, i: 0, t: 0 };
  }
  function happen(e) {
    var bit = e.i === undefined ? -1 : P.bit[e.i];
    if (bit >= 0 && (e.t === 'take' || e.t === 'fight' || e.t === 'crumble') && !RU.has(P, vis.mask, bit)) vis.mask += P.pow[bit];
    if (e.t === 'take') {
      ['k', 'm', 'atk', 'def', 'wards'].forEach(function (n) { vis[n] = s[n]; }); if (e.ch === 'h') vis.hp += P.potion;
      if (e.ch === 'b') P.objs.forEach(function (o) { if (o.ch === 'c' && RU.has(P, vis.mask, o.bit) && !RU.has(P, s.mask, o.bit)) vis.mask -= P.pow[o.bit]; });
    }
    if (e.t === 'fight' || e.t === 'gaze') vis.hp -= e.cost;
    if (e.t === 'lever') vis.flip = 1 - vis.flip;
    if (e.t === 'gaze') hurt = 240;
    view.happen(e); view.s = vis; UI.hud(vis, cur.room.par);
  }
  // Moves the animation on by ms. Returns the time left over once it has ended, or -1 while it is still running.
  function advance(ms) {
    while (anim) {
      var leg = anim.legs[anim.i];
      if (!anim.t) { face = leg.dir; leg.start.forEach(happen); vis.steps = s.steps; UI.hud(vis, cur.room.par); }
      anim.t += ms;
      if (leg.hit && anim.t >= leg.ms * 0.4) { leg.hit.forEach(happen); leg.hit = null; }
      if (anim.t < leg.ms) return -1;
      ms = anim.t - leg.ms; anim.t = 0; vis.at = leg.to; leg.end.forEach(happen);
      if (!leg.swing && !leg.still) { stride ^= 1; view.happen({ t: leg.swept ? 'sweep' : 'step', from: leg.to, x: leg.to % P.cols * T, y: Math.floor(leg.to / P.cols) * T }); }
      if (++anim.i >= anim.legs.length) settle();
    }
    return ms;
  }
  // The picture catches up with the truth.
  function settle() {
    anim = null; vis = s; view.s = s; UI.hud(s, cur.room.par); UI.enable('undo', hist.length > 0);
    if (s.done && !leaving) { leaving = 1000; UI.announce('Room cleared in ' + s.steps + ' steps'); }
  }
  // Where the hero is drawn, and how: { x, y, face, walk, swing, pose, relic, gear }
  function heroAt() {
    var h = { face: face, gear: cur.ix }, at = vis.at, x = at % P.cols * T, y = Math.floor(at / P.cols) * T;
    if (anim) {
      var leg = anim.legs[anim.i], k = Math.min(1, anim.t / leg.ms), a = leg.from, b = leg.to;
      if (leg.swing) { h.swing = k < 0.36 ? 1 : k < 0.66 ? 2 : 3; k = still.matches ? 0 : Math.sin(Math.min(1, k * 1.25) * Math.PI) * 0.3; b = a + RU.DIRS[leg.dir][0] + RU.DIRS[leg.dir][1] * P.cols; }
      else if (!leg.swept && !leg.still) h.walk = Math.floor((stride + k) * 2) % 4;
      if (!leg.swing && anim.legs.length === 1 && !walkingOn()) k = 1 - (1 - k) * (1 - k * 0.35);     // a single step slows as it lands
      x = (a % P.cols + (b % P.cols - a % P.cols) * k) * T; y = (Math.floor(a / P.cols) + (Math.floor(b / P.cols) - Math.floor(a / P.cols)) * k) * T;
    } else if (nudge) { var n = Math.sin(nudge.t / 110 * Math.PI) * 2; x += RU.DIRS[nudge.dir][0] * n; y += RU.DIRS[nudge.dir][1] * n; }
    if (hurt > 0) h.pose = 'hurt';
    if (!anim && s.done) { h.pose = 'win'; h.face = 'down'; h.relic = P.relicBit >= 0 && RU.has(P, s.mask, P.relicBit); }
    h.x = x; h.y = y; return h;
  }

  // ------------------------------------------------------------ input: presses, holds, swipes, taps
  var held = [];      // codes held down, latest last: { code, dir, t }
  function playing() { return cur && !A.isPaused() && !A.ui.overlayVisible(); }
  function press(dir) {
    travel = [];
    if (anim) {
      if (buffer) { advance(1e4); step(buffer); }     // two presses ahead: hurry, so that no press is ever lost
      buffer = dir;
      if (!anim) { buffer = null; step(dir); }
    } else step(dir);
  }
  function hold(code, dir) { held = held.filter(function (h) { return h.code !== code; }); held.push({ code: code, dir: dir, t: performance.now() }); stuck = null; }
  function release(code) { held = held.filter(function (h) { return h.code !== code; }); stuck = null; }
  function walkingOn() { var h = held[held.length - 1]; return !!(buffer || travel.length || (h && performance.now() - h.t > HOLD_MS - STEP_MS)); }

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || !playing()) return;
    var dir = KEYS[e.code];
    if (dir) { e.preventDefault(); if (!e.repeat) { hold(e.code, dir); press(dir); } }
    else if (e.code === 'KeyZ' || e.code === 'KeyU') undo();
  });
  document.addEventListener('keyup', function (e) { release(e.code); });
  window.addEventListener('blur', function () { held = []; });

  var touch = null;   // the pointer being followed: { id, x, y, t, dir }
  function pointerDown(p, id) { if (!playing() || touch || zoom > 0.01) return; touch = { id: id, x: p.x, y: p.y, t: performance.now(), dir: null }; }
  function pointerMove(p, id) {
    if (!touch || touch.id !== id) return;
    var dx = p.x - touch.x, dy = p.y - touch.y, far = 24 * UI.scale();
    if (Math.max(Math.abs(dx), Math.abs(dy)) < far) return;
    var dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    touch.x = p.x; touch.y = p.y;
    if (dir !== touch.dir) { touch.dir = dir; hold('touch', dir); press(dir); }
  }
  function pointerUp(p, id) {
    if (!touch || touch.id !== id) return;
    var was = touch; touch = null; release('touch');
    if (!was.dir && playing() && performance.now() - was.t < 400) tap(Math.floor((p.x / 2 + (narrow ? cam : 0)) / T), Math.floor(p.y / 2 / T));
  }

  // ------------------------------------------------------------ tap to travel
  // Walks only where nothing is spent, taken, lost or switched. Things are walked up to; tapping a thing beside you commits.
  function tap(c, r) {
    if (c < 0 || r < 0 || c >= P.cols || r >= P.rows) return;
    if (anim) advance(1e4);
    travel = []; buffer = null;
    var i = r * P.cols + c, ch = P.cells[i], dx = c - s.at % P.cols, dy = r - Math.floor(s.at / P.cols);
    if (i === s.at || ch === '#' || ch === '_') return;
    if (Math.abs(dx) + Math.abs(dy) === 1) { step(dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up'); return; }
    var thing = ch === 'X' || ch === 'L' || (P.bit[i] >= 0 && !RU.has(P, s.mask, P.bit[i])), path = way(i, thing);
    if (path) travel = path; else sayAtHero('No free way there');
  }
  function way(goal, thing) {
    var leavingCrust = P.cells[s.at] === 'c' && !RU.has(P, s.mask, P.bit[s.at]) ? P.pow[P.bit[s.at]] : 0, known = {}, seen = {}, q = [{ s: s, path: [] }];
    hist.forEach(function (h) { known[h.at] = true; }); seen[s.at] = true;
    for (var n = 0; n < q.length; n++) for (var d = 0; d < 4; d++) {
      var a = q[n], o = RU.step(P, a.s, ALL[d]), path = a.path.concat(ALL[d]), hits = false;
      if (thing) { var j = a.s.at + RU.DIRS[ALL[d]][0] + RU.DIRS[ALL[d]][1] * P.cols; if (j === goal && o.refused !== 'current') return a.path; }
      if (!o.state || o.state.done || o.state.mask !== s.mask + leavingCrust || o.state.hp !== s.hp || o.state.flip !== s.flip) continue;
      o.events.forEach(function (e) { if (e.t === 'move' && e.to === goal) hits = true; });
      if (hits && !thing) return path;
      if (seen[o.state.at] || (P.cells[o.state.at] === ',' && !known[o.state.at])) continue;     // never gives a secret away
      seen[o.state.at] = true; q.push({ s: o.state, path: path });
    }
    return null;
  }

  // ------------------------------------------------------------ loop
  function decide() {   // what to do now that the hero stands still
    if (buffer) { var b = buffer; buffer = null; return step(b); }
    if (travel.length) return step(travel.shift());
    var h = held[held.length - 1];
    if (h && stuck !== h.dir && performance.now() - h.t >= HOLD_MS) {
      var o = RU.step(P, s, h.dir);
      if (o.refused === 'wall') { stuck = h.dir; face = h.dir; return false; }     // walked up to a wall: just stop
      var ok = step(h.dir); if (!ok) stuck = h.dir; return ok;
    }
    return false;
  }
  function update(dt) {
    var ms = dt * 1000;
    if (nudge && (nudge.t += ms) > 110) nudge = null;
    if (hurt > 0) hurt -= ms;
    if (leaving && !anim) { if ((leaving -= ms) <= 0) { leaving = 0; next(); } return; }
    if (A.ui.overlayVisible()) return;
    for (var guard = 0; guard < 8; guard++) { if (anim) ms = advance(ms); if (anim || ms < 0 || s.done || !decide()) break; }
  }
  function camGoal() { return Math.max(0, Math.min(W - VIEW.cols * T, heroAt().x + 16 - VIEW.cols * T / 2)); }
  function draw(ctx, dt) {
    var w = VIEW.cols * T * 2, h = VIEW.rows * T * 2;
    var t0 = performance.now();
    clock += dt * 1000; view.hero = heroAt(); view.calm = still.matches; view.draw(bufCtx, clock); present(ctx, dt, w, h);
    slow.ms += performance.now() - t0;               // too slow for this machine? do without bloom and half the particles
    if (++slow.n === 60) { slow.last = slow.ms / 60; if (slow.last > 14) view.low = slow.low = true; slow.n = slow.ms = 0; }
  }
  function present(ctx, dt, w, h) {
    ctx.imageSmoothingEnabled = false;
    if (!narrow) { ctx.drawImage(buf, 0, 0, w, h); return; }
    cam += (camGoal() - cam) * (1 - Math.exp(-dt * 9)); zoom += (zoomTo - zoom) * (1 - Math.exp(-dt * 16)); if (Math.abs(zoomTo - zoom) < 0.004) zoom = zoomTo;
    if (!zoom) { ctx.drawImage(buf, -Math.round(cam * 2), 0, W * 2, H * 2); return; }
    var k = 2 + (w / W - 2) * zoom;                 // from 2x down to the whole room, smoothed because the pixels no longer line up
    ctx.fillStyle = SCENE.LOOK[cur.world.id].page; ctx.fillRect(0, 0, w, h); ctx.imageSmoothingEnabled = true; ctx.drawImage(buf, -cam * k * (1 - zoom), (h - H * k) / 2, W * k, H * k);
  }

  // ------------------------------------------------------------ boot
  A.init({ game: 'warrior', title: 'Warrior Legends', width: VIEW.cols * T * 2, height: VIEW.rows * T * 2, onRestart: restart, onPauseChange: function () { held = []; touch = null; zoomTo = 0; } });
  A.input.capture(Object.keys(KEYS)); A.input.onPointerDown(pointerDown); A.input.onPointerMove(pointerMove); A.input.onPointerUp(pointerUp);
  var buttons = [
    { id: 'undo', label: 'Undo', key: 'Z', onClick: undo },
    { id: 'restart', label: 'Restart', key: 'R', onClick: function () { A.restart(); } }
  ];
  if (narrow) buttons.push({ id: 'room', label: 'Whole room', onHold: function (on) { zoomTo = on ? 1 : 0; } });
  UI.init({ width: VIEW.cols * T * 2, height: VIEW.rows * T * 2, buttons: buttons });
  (upright.addEventListener ? upright.addEventListener.bind(upright, 'change') : upright.addListener.bind(upright))(function () { if (tall() !== narrow) { save(); location.reload(); } });

  var run = A.store.get('run', null), saved = run && typeof run === 'object' && find(run.room);
  load(saved || ROOMS[0], saved && typeof run.dirs === 'string' ? run.dirs : '');
  A.loop(update, draw);

  // For testing from the console: WarriorLegends.goto('2.4'), .play('RRUL'), .debug()
  function debug() {
    return { room: cur.id, c: s.at % P.cols, r: Math.floor(s.at / P.cols), hp: s.hp, atk: s.atk, def: s.def, k: s.k, m: s.m, steps: s.steps, wards: s.wards, flip: s.flip, mask: s.mask, done: s.done,
      relic: P.relicBit >= 0 && RU.has(P, s.mask, P.relicBit), dirs: dirs, history: hist.length, busy: !!anim, face: face, cam: cam, frameMs: slow.last, low: slow.low };
  }
  window.WarriorLegends = {
    debug: debug,
    goto: function (id) { var r = find(id); if (!r) return 'No room ' + id; load(r); return debug(); },
    play: function (path) { calm(); path.toUpperCase().split('').forEach(function (d) { if (WORD[d]) step(WORD[d], true); }); return debug(); }
  };
})();
