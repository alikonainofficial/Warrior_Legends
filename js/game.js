/*
 * game.js — owns the state of play and the loop. Rules live in js/rules.js, pictures in js/scene.js, the page
 * around the canvas in js/ui.js. The logical state changes at once; drawing only shows it.
 */
(function () {
  'use strict';
  var A = window.Arcade, RU = window.RULES, UI = window.UI, SCENE = window.SCENE, T = 32;
  var VIEW = { cols: 15, rows: 11 };
  var KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  var LETTER = { up: 'U', down: 'D', left: 'L', right: 'R' }, WORD = { U: 'up', D: 'down', L: 'left', R: 'right' };
  var ROOMS = [];   // flat list: { world, ix, room, id, label }
  WORLDS.forEach(function (w, i) { w.rooms.forEach(function (r) { ROOMS.push({ world: w, ix: i, room: r, id: r.id, label: r.id.slice(1).replace('-', '.') + ' ' + r.name }); }); });

  var cur = null, view = null, P = null, s = null, hist = [], dirs = '', clock = 0, leaving = 0;
  var buf = document.createElement('canvas'); buf.width = VIEW.cols * T; buf.height = VIEW.rows * T;
  var bufCtx = buf.getContext('2d');

  // ------------------------------------------------------------ rooms
  function find(id) { id = String(id); if (/^\d\.\d$/.test(id)) id = 'w' + id.replace('.', '-'); return ROOMS.filter(function (r) { return r.id === id; })[0]; }
  function load(entry) {
    cur = entry; view = new SCENE.View(cur.ix, cur.room, cur.world); P = view.P; hist = []; dirs = ''; leaving = 0; s = RU.initial(P);
    UI.title(cur.label); UI.theme(SCENE.LOOK[cur.world.id].page); UI.announce(cur.label); show();
  }
  function restart() { if (cur) load(cur); }
  function next() { load(ROOMS[(ROOMS.indexOf(cur) + 1) % ROOMS.length]); }

  // ------------------------------------------------------------ play
  function step(dir) {
    if (s.done) return false;
    var o = RU.step(P, s, dir);
    if (o.refused) { refuse(o, dir); return false; }
    hist.push(s); s = o.state; dirs += LETTER[dir]; UI.hush();
    if (s.done) { leaving = 700; UI.announce('Room cleared in ' + s.steps + ' steps'); }
    show(); return true;
  }
  function undo() { if (!hist.length) return; s = hist.pop(); dirs = dirs.slice(0, -1); leaving = 0; UI.hush(); show(); }

  function refuse(o) {
    var ch = P.cells[o.at], why = { locked: ch === 'M' ? 'Needs a moon key' : 'Needs a brass key', armoured: 'Your blade can\u2019t hurt it yet', gaze: 'That step would kill you',
      current: 'The current is too strong', lava: 'That is lava now' }[o.refused];
    if (o.refused === 'tooStrong') why = 'It would kill you: costs ' + RU.cost(P, s, ch) + ', you have ' + s.hp;
    if (why) { var x = s.at % P.cols, y = Math.floor(s.at / P.cols); UI.say(why, (x + 0.5) / VIEW.cols, (y + 1.1) / VIEW.rows); }
  }
  function show() { view.s = s; UI.hud(s, cur.room.par); UI.enable('undo', hist.length > 0); }

  // ------------------------------------------------------------ input
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || A.isPaused()) return;
    if (KEYS[e.code]) { e.preventDefault(); if (!e.repeat) step(KEYS[e.code]); }
    else if (e.code === 'KeyZ' || e.code === 'KeyU') undo();
  });

  // ------------------------------------------------------------ loop
  function update(dt) { if (leaving && (leaving -= dt * 1000) <= 0) next(); }
  function draw(ctx, dt) {
    clock += dt * 1000; view.draw(bufCtx, clock);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(buf, 0, 0, VIEW.cols * T * 2, VIEW.rows * T * 2);
  }

  // ------------------------------------------------------------ boot
  A.init({ game: 'warrior', title: 'Warrior Legends', width: VIEW.cols * T * 2, height: VIEW.rows * T * 2, onRestart: restart });
  A.input.capture(Object.keys(KEYS));
  UI.init({ width: VIEW.cols * T * 2, height: VIEW.rows * T * 2, buttons: [
    { id: 'undo', label: 'Undo', key: 'Z', onClick: undo },
    { id: 'restart', label: 'Restart', key: 'R', onClick: function () { A.restart(); } }
  ] });
  load(ROOMS[0]);
  A.loop(update, draw);

  // For testing from the console: WarriorLegends.goto('2.4'), .play('RRUL'), .debug()
  function debug() {
    return { room: cur.id, c: s.at % P.cols, r: Math.floor(s.at / P.cols), hp: s.hp, atk: s.atk, def: s.def, k: s.k, m: s.m, steps: s.steps, wards: s.wards, flip: s.flip, mask: s.mask, done: s.done,
      relic: P.relicBit >= 0 && RU.has(P, s.mask, P.relicBit), dirs: dirs, history: hist.length };
  }
  window.WarriorLegends = {
    debug: debug,
    goto: function (id) { var r = find(id); if (!r) return 'No room ' + id; load(r); return debug(); },
    play: function (path) { path.toUpperCase().split('').forEach(function (d) { if (WORD[d]) step(WORD[d]); }); return debug(); }
  };
})();
