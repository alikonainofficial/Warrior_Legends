/*
 * game.js — owns the state of play and the loop. Rules live in js/rules.js, pictures in js/scene.js, the page
 * around the canvas in js/ui.js. The logical state `s` changes at once; `vis` is the state being shown, which
 * catches up event by event while the hero is animated.
 */
(function () {
  'use strict';
  var A = window.Arcade, RU = window.RULES, ART = window.ART, UI = window.UI, SOUND = window.SOUND, MUSIC = window.MUSIC, SCENE = window.SCENE, ASK = window.ASK, T = 32;
  var STEP_MS = 130, SWEEP_MS = 62;    // one tile on foot; one tile carried by a current
  var PUSH_MS = 110;                   // a door starts to swing before he steps through
  var HOLD_MS = 180, SWIPE_MS = 320;   // a press, or a swipe, shorter than this is always exactly one step
  var KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  var LETTER = { up: 'U', down: 'D', left: 'L', right: 'R' }, WORD = { U: 'up', D: 'down', L: 'left', R: 'right' }, ALL = ['up', 'down', 'left', 'right'];
  var ROOMS = [];   // flat list: { world, ix, room, id, label }
  WORLDS.forEach(function (w, i) { w.rooms.forEach(function (r) { ROOMS.push({ world: w, ix: i, room: r, id: r.id, label: r.id.slice(1).replace('-', '.') + ' ' + r.name }); }); });

  // Phones held upright see 9 of the 15 columns. The canvas can't change size later, so turning the phone reloads the page.
  var upright = window.matchMedia('(orientation: portrait)');
  function tall() { return upright.matches && A.touch.isCoarse(); }
  var narrow = tall(), VIEW = { cols: narrow ? 9 : 15, rows: 11 }, W = 15 * T, H = 11 * T;

  var mode = 'title', sheet = 0, pick = 0;      // mode: title, map, room, result, journal, settings. sheet, pick: the map's world and room
  var runEasy = false, hinted = false;
  var cur = null, view = null, P = null, s = null, vis = null, hist = [], dirs = '', clock = 0, leaving = 0;
  var anim = null, buffer = null, travel = [], nudge = null, stuck = null, face = 'down';
  var stride = 0, hurt = 0, slow = { n: 0, ms: 0, low: false }, still = window.matchMedia('(prefers-reduced-motion: reduce)');
  var cam = 0, zoom = 0, zoomTo = 0;
  var buf = document.createElement('canvas'); buf.width = W; buf.height = H;
  var bufCtx = buf.getContext('2d');

  // ------------------------------------------------------------ what is remembered
  // arcade.warrior.save2. Whatever is stored, what comes out of here is whole: anything missing or damaged is left out.
  var RELICS = {
    'w1-1': ['Burnt Match', 'Someone lit the first torch and never came back for it.'], 'w1-2': ['Spare Key Ring', 'Empty. It had two keys on it once.'], 'w1-3': ['Painted Fish', 'It points the wrong way on purpose.'],
    'w1-4': ['Vault Ledger', 'Every page says the same thing: \u201cStill here.\u201d'], 'w1-5': ['Keeper\u2019s Whistle', 'It makes no sound. The bones still turn to look.'], 'w1-6': ['Milk Tooth', 'Even kings were small.'],
    'w2-1': ['Paper Boat', 'Dry, somehow.'], 'w2-2': ['Worn Map', 'The short way is crossed out in red.'], 'w2-3': ['Bent Fork', 'A joke by the masons, eight hundred years old.'],
    'w2-4': ['Valve Handle', 'It fits nothing down here. Not any more.'], 'w2-5': ['Blue Lens', 'Look through it and the eyes look away.'], 'w2-6': ['Warden\u2019s Locket', 'Two faces. Both of them smiling.'],
    'w3-1': ['Glass Footprint', 'Someone ran, and very nearly made it.'], 'w3-2': ['Cracked Mirror', 'The furnace eyes hate it.'], 'w3-3': ['Toll Coin', 'Paid once. Never collected.'],
    'w3-4': ['Candle Stub', 'It has burned for longer than the forge has.'], 'w3-5': ['Bell Clapper', 'So that is why the other bell is silent.'], 'w3-6': ['The Last Ember', 'Warm. Not hot. Waiting.'] };
  var CLOAKS = [['crimson', 'Crimson', 'The one he came in.'], ['teal', 'Teal', 'For 9 stars.', 9], ['violet', 'Violet', 'For 27 stars.', 27], ['gold', 'Gold', 'For all 54 stars.', 54],
    ['bone', 'Bone', 'Taken from the Bone King.', 'w1-6'], ['sea', 'Sea', 'Taken from the Drowned Warden.', 'w2-6'], ['ember', 'Ember', 'Taken from the Forge Titan.', 'w3-6'], ['steel', 'Old Guard', 'For those who cleared the old dungeon, all eight rooms of it.', 'old']];
  var book = null;
  function tidy(raw) {
    var b = { v: 2, rooms: {}, foes: [], cloak: 'crimson', settings: { music: 7, ambience: 6, effects: 8, easy: false, shake: true, dpad: false } }, r = raw && typeof raw === 'object' ? raw : {};
    ROOMS.forEach(function (e) { var q = r.rooms && r.rooms[e.id]; if (!q || typeof q !== 'object' || !Array.isArray(q.stars) || !q.stars[0]) return; b.rooms[e.id] = { best: q.best > 0 && q.best < 1e6 ? Math.floor(q.best) : null, stars: [true, q.stars[1] === true, q.stars[2] === true], hinted: q.hinted === true }; });
    if (Array.isArray(r.foes)) r.foes.forEach(function (f) { if (/^(crypt|deep|forge)[123B]$/.test(f) && b.foes.indexOf(f) < 0) b.foes.push(f); });
    var t = r.settings && typeof r.settings === 'object' ? r.settings : {}; Object.keys(b.settings).forEach(function (k) { if (typeof t[k] !== typeof b.settings[k] || t[k] !== t[k]) return; b.settings[k] = typeof t[k] === 'number' ? Math.max(0, Math.min(10, Math.round(t[k]))) : t[k]; });
    book = b; if (typeof r.cloak === 'string' && earned(r.cloak)) b.cloak = r.cloak; return b;
  }
  function keep() { A.store.set('save2', book); }
  function cleared(id) { return !!book.rooms[id]; }
  function stars(id) { return cleared(id) ? book.rooms[id].stars : [false, false, false]; }
  function count(ix) { var n = 0; ROOMS.forEach(function (e) { if (stars(e.id)[ix]) n++; }); return n; }
  function allStars() { return count(0) + count(1) + count(2); }
  function oldGuard() { var p = A.store.get('progress', null); if (!p || typeof p !== 'object') return false; for (var i = 1; i <= 8; i++) if (!(p.bests && p.bests[i]) && !(p.deadlineBests && p.deadlineBests[i])) return false; return true; }
  function earned(key) { var c = CLOAKS.filter(function (c) { return c[0] === key; })[0]; if (!c) return false; var need = c[3]; return need === undefined || (need === 'old' ? oldGuard() : typeof need === 'number' ? allStars() >= need : cleared(need)); }
  // Clearing a room opens the next two; four of a world's first five open its boss; the boss opens the next world.
  function open(e) {
    var w = e.world.rooms, n = w.indexOf(e.room); if (cleared(e.id)) return true;
    if (e.ix && !cleared(WORLDS[e.ix - 1].rooms[5].id)) return false;
    if (n === 5) return w.slice(0, 5).filter(function (r) { return cleared(r.id); }).length >= 4;
    return n === 0 || cleared(w[n - 1].id) || (n > 1 && cleared(w[n - 2].id));
  }
  function onward(from) { var i = ROOMS.indexOf(from), list = ROOMS.slice(i + 1).concat(ROOMS.slice(0, i)); return list.filter(function (e) { return open(e) && !cleared(e.id); })[0] || null; }
  function knowsPar() { return cleared('w1-2') || count(0) > 1; }      // par and stars are first met on the result of 1.2

  // ------------------------------------------------------------ rooms and the saved run
  function find(id) { id = String(id); if (/^\d\.\d$/.test(id)) id = 'w' + id.replace('.', '-'); return ROOMS.filter(function (r) { return r.id === id; })[0]; }
  function load(entry, path, was) {      // was: the saved run being resumed, or 'stage' for a room that is only a backdrop
    cur = entry; runEasy = was ? !!was.easy : book.settings.easy; hinted = !!(was && was.hinted); view = new SCENE.View(cur.ix, ASK.roomFor(cur.room, cur.world, runEasy), cur.world); P = view.P; view.low = slow.low; hist = []; dirs = ''; leaving = 0; s = RU.initial(P); face = 'down'; calm();
    (path || '').split('').every(function (d) {      // replaying the steps rebuilds the position and every undo
      var o = WORD[d] ? RU.step(P, s, WORD[d]) : {}; if (!o.state || o.state.done) return false;
      hist.push(s); s = o.state; dirs += d; face = WORD[d]; return true;
    });
    UI.name(cur.label); UI.theme(SCENE.LOOK[cur.world.id].page); UI.announce(cur.label); forget(); settle(); cam = camGoal(); if (was !== 'stage') { save(); think(); }
  }
  function restart() { if (mode === 'room') { load(cur); score(); SOUND.play('undo'); } }
  // From one place to the next: a circle closes on where he was and opens on where he is. 350 ms, and it never holds up a key.
  var wipe = null;
  function cut(at, f) {
    if (still.matches) { f(); return; } var g = document.getElementById('gameCanvas'), pic = document.createElement('canvas'); pic.width = g.width; pic.height = g.height; pic.getContext('2d').drawImage(g, 0, 0); f(); wipe = { t: 0, pic: pic, at: at };
  }
  function onScreen() { var h = heroAt(); return { x: (h.x + 16 - (narrow ? cam : 0)) * 2, y: (h.y + 10) * 2 }; }
  function drawWipe(ctx, dt, w, h) {
    if (!wipe) return; wipe.t += dt * 1000; var k = wipe.t / 350, shut = k < 0.42, c = shut ? wipe.at : onScreen(), r = Math.hypot(w, h) * (shut ? 1 - k / 0.42 : (k - 0.42) / 0.58); if (k >= 1) { wipe = null; return; }
    if (shut) ctx.drawImage(wipe.pic, 0, 0); ctx.fillStyle = SCENE.LOOK[cur.world.id].page; ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.arc(c.x, c.y, Math.max(0, r), 0, Math.PI * 2, true); ctx.fill('evenodd');
  }
  function play(entry, path, was) { mode = 'room'; UI.mode('room'); load(entry, path, was); score(); if (P.boss && !path) speaks(0); document.getElementById('gameCanvas').focus({ preventScroll: true }); }
  function save() { A.store.set('run', { room: cur.id, dirs: s.done ? '' : dirs, easy: runEasy, hinted: hinted && !s.done }); }

  // ------------------------------------------------------------ play
  function step(dir, instant) {
    if (s.done) return false;
    face = dir;
    var o = RU.step(P, s, dir);
    if (o.refused) { refuse(o, dir); return false; }
    card(-1); var from = s; hist.push(s); s = o.state; dirs += LETTER[dir]; UI.hush(); save(); nudge = null; stuck = null;
    follow(dir); if (o.events.length > 1 || s.hp !== from.hp) think();
    if (instant) settle(); else { anim = script(o.events); vis = copy(from); UI.enable('undo', true); }
    return true;
  }
  function undo() { calm(); if (!hist.length) return; UI.speak(''); SOUND.play('undo'); s = hist.pop(); dirs = dirs.slice(0, -1); leaving = 0; UI.hush(); clearHint(); save(); settle(); think(); }
  function calm() { if (view) { view.acts = {}; view.fall = null; view.snaps = []; } hurt = 0; anim = null; buffer = null; travel = []; nudge = null; stuck = null; }

  function refuse(o, dir) {
    var ch = P.cells[o.at], why = { locked: ch === 'M' ? 'Needs a moon key' : 'Needs a brass key', armoured: 'Your blade can\u2019t hurt it yet', gaze: 'That step would kill you',
      current: 'The current is too strong', lava: 'That is lava now' }[o.refused];
    if (o.refused === 'tooStrong') why = 'It would kill you: costs ' + RU.cost(P, s, ch) + ', you have ' + s.hp;
    SOUND.play('refused'); if (/armoured|tooStrong/.test(o.refused)) view.pulse(o.at);
    nudge = { dir: dir, t: 0 }; travel = []; buffer = null; if (why) sayAtHero(why);
  }
  function sayAtHero(text) {
    var x = s.at % P.cols * T + 16, y = Math.floor(s.at / P.cols); UI.say(text, (x - (narrow ? cam : 0)) / (VIEW.cols * T), (y + 1.1) / VIEW.rows);
  }

  // ------------------------------------------------------------ thinking help: is the room lost, and what next?
  // verdict: the last answer from the solver, for the steps in verdict.dirs. hint: { level 1 | 2, i: the thing to go for, dirs: the way there }
  var asked = 0, verdict = null, hint = null, wanted = 0, rewinding = false, worker = null, waiting = null;
  try { worker = new Worker('js/solver-worker.js'); worker.onmessage = function (e) { hear(e.data); }; worker.onerror = function (e) { e.preventDefault(); worker = null; think(); }; } catch (e) { worker = null; }
  function think() {
    asked++; verdict = null; rewinding = false;
    var m = { id: asked, room: cur.id, dirs: dirs, easy: runEasy, relic: false };
    if (worker) worker.postMessage(m); else waiting = m;          // no worker (opened from disk): done on the page once he stands still
  }
  function hear(r) {
    if (r.id !== asked) return;                                   // about a room that has moved on
    if (r.keep !== undefined) { if (verdict) verdict.keep = r.keep; if (rewinding) rewind(); return; }
    verdict = { solvable: r.solvable, path: r.path, dirs: dirs, keep: null }; if (wanted) { var w = wanted; wanted = 0; point(w); }
  }
  function isLost() { return !!(verdict && !verdict.solvable && !s.done); }
  function rewind() {
    if (!isLost()) return; if (verdict.keep === null) { rewinding = true; return; }
    var keep = verdict.keep; calm(); while (hist.length > keep) { s = hist.pop(); dirs = dirs.slice(0, -1); }
    UI.hush(); UI.announce('Back to the last moment that can still be won'); clearHint(); save(); settle(); think();
  }
  function forget() { hint = null; wanted = 0; verdict = null; }
  function clearHint() { hint = null; wanted = 0; }
  function askHint() {
    if (!cur || s.done) return; if (anim) advance(1e4);
    if (isLost()) { sayAtHero('Lost from here. Rewind first'); return; }
    if (!hinted) { hinted = true; save(); }
    point(hint ? 2 : 1);
  }
  function point(level) {
    if (!verdict || verdict.dirs !== dirs) { wanted = level; if (!verdict || verdict.dirs !== dirs) { if (verdict) think(); } return; }
    var t = s, way = '', i = -1; verdict.path.some(function (d) {      // the first thing on the way that is taken, fought, switched or left by
      var o = RU.step(P, t, d); way += LETTER[d]; t = o.state;
      return o.events.some(function (e) { if (e.t === 'take' || e.t === 'fight' || e.t === 'lever' || e.t === 'exit') { i = e.i; return true; } });
    });
    hint = { level: level, i: i, dirs: way }; UI.announce('Hint: ' + nameOf(i) + (level > 1 ? '. Way: ' + way.split('').map(function (c) { return WORD[c]; }).join(', ') : ''));
  }
  function nameOf(i) { var ch = P.cells[i]; return { k: 'the brass key', m: 'the moon key', D: 'the brass door', M: 'the moon door', h: 'the potion', a: 'the whetstone', d: 'the shield shard', R: 'the relic', L: 'the lever', b: 'the bell', w: 'the ward', X: 'the way out', B: P.boss && P.boss.name }[ch] || 'the ' + (P.foes[+ch - 1] || {}).name; }
  function follow(dir) {      // keep a hint in step with him; stray from it and it is worked out again
    if (!hint) return; if (hint.dirs[0] !== LETTER[dir]) { var l = hint.level; hint = null; think(); wanted = l; return; }
    hint.dirs = hint.dirs.slice(1); if (!hint.dirs) hint = null;
  }
  function tilesOf(way) { var t = s, out = []; way.split('').forEach(function (c) { var o = RU.step(P, t, WORD[c]); if (!o.state) return; o.events.forEach(function (e) { if (e.t === 'move') out.push(e.to); }); t = o.state; }); return out; }

  // ------------------------------------------------------------ showing a step
  function copy(a) { var b = {}; for (var k in a) b[k] = a[k]; return b; }
  // Events become legs: each move is one leg, and whatever follows it happens on arrival. A swing or a push comes before its step.
  function script(events) {
    var legs = [], early = [], first = true, opened = null;
    events.forEach(function (e, n) {
      if (e.t === 'move') {
        var fight = events[n + 1] && events[n + 1].t === 'fight' ? [events[n + 1]] : null;
        if (fight) { legs.push({ from: e.from, to: e.from, at: e.to, dir: e.dir, ms: 700, fight: fight[0], start: early, end: [] }); early = []; }
        if (first && /[DM]/.test(P.cells[e.to]) && events[n + 1] && events[n + 1].t === 'take') { legs.push({ from: e.from, to: e.from, dir: e.dir, ms: PUSH_MS, still: true, start: early.concat(events[n + 1]), end: [] }); early = []; opened = events[n + 1]; }
        legs.push({ from: e.from, to: e.to, dir: e.dir, ms: first ? STEP_MS : SWEEP_MS, swept: !first, start: early, end: [] }); early = []; first = false;
      } else if (e.t === 'fight' || e === opened) return;            // already played, before the step
      else if (legs.length && e.t !== 'crumble') legs[legs.length - 1].end.push(e); else early.push(e);
    });
    return { legs: legs, i: 0, t: 0 };
  }
  // A fight is a list of beats: he strikes, it strikes back, and so on until his last blow. Long fights are told in at most
  // four rounds, so that none takes more than 0.7 s (a boss: 1.6 s); the numbers that fly off him still add up to the price.
  function duel(leg) {
    var ch = leg.fight.foe, f = RU.foeAt(P, vis, ch), hits = Math.ceil(f.hp / (vis.atk - f.def)), boss = ch === 'B', rounds = Math.min(hits, boss ? 6 : 4), left = leg.fight.cost, t = 0, beats = [];
    for (var r = 1; r <= rounds; r++) {
      var last = r === rounds, len = last ? (hits === 1 ? 260 : 200) : boss ? 105 : [0, 0, 105, 68, 52][rounds];
      beats.push({ t0: t, t1: t += len, last: last });
      if (!last) { var part = Math.round(left / (rounds - r)); left -= part; beats.push({ t0: t, t1: t += len, back: true, lose: part }); }
    }
    leg.beats = beats; leg.ms = t; leg.hp = vis.hp;
  }
  function beat(leg, b, hurry) {
    b.done = true;
    var d = RU.DIRS[leg.dir], x = leg.from % P.cols * T + 16, y = Math.floor(leg.from / P.cols) * T;
    if (!hurry) SOUND.play(b.back ? 'back' : leg.fight.foe === 'B' && !b.last ? 'bosshurt' : 'hit', leg.beats.indexOf(b) >> 1);
    if (b.back) { vis.hp -= b.lose; hurt = still.matches || hurry ? 0 : 110; if (b.lose && !hurry) view.float('-' + b.lose, x - d[0] * 8 + (d[1] ? (leg.beats.indexOf(b) & 2 ? 22 : -22) : 0), y - 18 + Math.abs(d[1]) * 12); view.happen({ t: 'strike', i: leg.from, back: true }); UI.hud(vis, knowsPar() && cur.room.par); return; }
    if (b.last) { vis.hp = leg.hp; happen(leg.fight); if (hurry && leg.fight.cost) view.float('-' + leg.fight.cost, x, y - 18); } else view.happen({ t: 'strike', i: leg.at });
    if (!hurry && !still.matches) { A.fx.hitstop(b.last ? 60 : 42); if (book.settings.shake) A.fx.shake(b.last ? 5 : 2, b.last ? 140 : 80); }
  }
  // One line as he comes in and one as he falls. A caption over the bottom wall; nothing waits for it.
  var SAYS = { crypt: ['Kneel. Everyone does, in time.', 'Then carry the crown. It is heavier than it looks.'], deep: ['The water keeps what I give it.', 'Let it out. Let it all out.'], forge: ['I held the fire so that you would never need to.', 'Your turn, small one.'] };
  function speaks(n) { UI.speak(P.boss.name, SAYS[cur.world.id][n]); }
  var TAKE = { k: 'key', m: 'moonkey', h: 'potion', a: 'whetstone', d: 'shield', R: 'relic', D: 'door', M: 'moondoor', w: 'ward', b: 'bell' };
  function noise(e) {
    if (e.t === 'take') { SOUND.play(TAKE[e.ch]); if (e.ch === 'w' && P.boss && !RU.has(P, vis.mask, P.bit[view.throne])) SOUND.play('bosshurt'); } else if (e.t === 'fight') SOUND.play(cur.world.id + e.foe); else if (e.t === 'lever') SOUND.play('lever'); else if (e.t === 'crumble') SOUND.play('crack'); else if (e.t === 'gaze') SOUND.play('stare');
  }
  function happen(e) {
    noise(e);
    var bit = e.i === undefined ? -1 : P.bit[e.i];
    if (bit >= 0 && (e.t === 'take' || e.t === 'fight' || e.t === 'crumble') && !RU.has(P, vis.mask, bit)) vis.mask += P.pow[bit];
    if (e.t === 'take') {
      ['k', 'm', 'atk', 'def', 'wards'].forEach(function (n) { vis[n] = s[n]; }); if (e.ch === 'h') vis.hp += P.potion;
      if (e.ch === 'b') P.objs.forEach(function (o) { if (o.ch === 'c' && RU.has(P, vis.mask, o.bit) && !RU.has(P, s.mask, o.bit)) vis.mask -= P.pow[o.bit]; });
    }
    if (e.t === 'fight' || e.t === 'gaze') vis.hp -= e.cost;
    if (e.t === 'take' && e.ch === 'h') view.float('+' + P.potion, e.i % P.cols * T + 16, Math.floor(e.i / P.cols) * T - 18, '#9df0b0');
    if (e.t === 'lever') vis.flip = 1 - vis.flip;
    if (e.t === 'fight') { var id = cur.world.id + e.foe; if (book.foes.indexOf(id) < 0) { book.foes.push(id); keep(); } }
    if (e.t === 'fight' && e.foe === 'B') speaks(1);
    if (e.t === 'gaze') hurt = 240;
    view.happen(e); view.s = vis; UI.hud(vis, knowsPar() && cur.room.par);
  }
  // Moves the animation on by ms. Returns the time left over once it has ended, or -1 while it is still running.
  function advance(ms) {
    while (anim) {
      var leg = anim.legs[anim.i];
      if (!anim.t) { if (leg.swept && !anim.rode) { anim.rode = true; SOUND.play('sweep'); } if (leg.fight) duel(leg); face = leg.dir; leg.start.forEach(happen); vis.steps = s.steps; UI.hud(vis, knowsPar() && cur.room.par); }
      anim.t += ms;
      if (leg.beats) leg.beats.forEach(function (b) { if (!b.done && anim.t >= b.t0 + (b.t1 - b.t0) * (b.last ? 0.42 : 0.5)) beat(leg, b, anim.t >= leg.ms + 50); });
      if (anim.t < leg.ms) return -1;
      ms = anim.t - leg.ms; anim.t = 0; vis.at = leg.to; leg.end.forEach(happen);
      if (!leg.fight && !leg.still) { if (!leg.swept) SOUND.play(P.cells[leg.to] === 'c' ? 'crust' : { crypt: 'stone', deep: 'wet', forge: 'iron' }[cur.world.id]); stride ^= 1; view.happen({ t: leg.swept ? 'sweep' : 'step', from: leg.to, x: leg.to % P.cols * T, y: Math.floor(leg.to / P.cols) * T }); }
      if (++anim.i >= anim.legs.length) settle();
    }
    return ms;
  }
  // The picture catches up with the truth.
  function settle() {
    anim = null; vis = s; view.s = s; UI.hud(s, knowsPar() && cur.room.par); UI.enable('undo', hist.length > 0);
    if (s.done && !leaving) { leaving = 1000; MUSIC.resolve(); }
  }
  // Mid-fight: poses him, moves the foe, and returns how far he leans toward it (0..1 of a tile).
  function spar(leg, h) {
    if (!leg.beats) return 0;
    var b = leg.beats.filter(function (b) { return anim.t < b.t1; })[0] || leg.beats[leg.beats.length - 1], k = Math.min(1, (anim.t - b.t0) / (b.t1 - b.t0)), d = RU.DIRS[leg.dir], calm = still.matches;
    var bar = leg.fight.foe === 'B' ? 1 - leg.beats.filter(function (q) { return q.done && !q.back; }).length / leg.beats.filter(function (q) { return !q.back; }).length : undefined;
    if (b.back) { var r = calm ? 0 : Math.sin(k * Math.PI) * 9; view.duel = { i: leg.at, x: -d[0] * r, y: -d[1] * r, hit: true, bar: bar }; h.swing = 0; return k > 0.5 && !calm ? -0.07 : 0; }
    h.swing = k < (b.last ? 0.38 : 0.42) ? 1 : k < 0.74 ? 2 : 3;
    var struck = k >= (b.last ? 0.42 : 0.5); if (!(b.last && struck)) view.duel = { i: leg.at, x: struck && !calm ? d[0] * 3 : 0, y: struck && !calm ? d[1] * 3 : 0, white: struck && k < 0.8, bar: bar };
    return calm ? 0 : Math.sin(Math.min(1, k * 1.2) * Math.PI) * (b.last ? 0.34 : 0.24);
  }
  // Where the hero is drawn, and how: { x, y, face, walk, swing, pose, relic, gear }
  function heroAt() {
    view.duel = null;
    var h = { face: face, gear: Math.min(2, cur.ix + (view.throne >= 0 && RU.has(P, vis.mask, P.bit[view.throne]) ? 1 : 0)), cape: book.cloak }, at = vis.at, x = at % P.cols * T, y = Math.floor(at / P.cols) * T;
    if (anim) {
      var leg = anim.legs[anim.i], k = Math.min(1, anim.t / leg.ms), a = leg.from, b = leg.to;
      if (leg.fight) { k = spar(leg, h); b = leg.at; }
      else if (!leg.swept && !leg.still) h.walk = Math.floor((stride + k) * 2) % 4;
      if (!leg.fight && anim.legs.length === 1 && !walkingOn()) k = 1 - (1 - k) * (1 - k * 0.35);     // a single step slows as it lands
      x = (a % P.cols + (b % P.cols - a % P.cols) * k) * T; y = (Math.floor(a / P.cols) + (Math.floor(b / P.cols) - Math.floor(a / P.cols)) * k) * T;
    } else if (nudge) { var n = Math.sin(nudge.t / 110 * Math.PI) * 2; x += RU.DIRS[nudge.dir][0] * n; y += RU.DIRS[nudge.dir][1] * n; }
    if (hurt > 0 && !(h.swing > 0)) h.pose = 'hurt';
    if (!anim && s.done) { h.pose = 'win'; h.face = 'down'; h.relic = P.relicBit >= 0 && RU.has(P, s.mask, P.relicBit); }
    h.x = x; h.y = y; return h;
  }

  // ------------------------------------------------------------ input: presses, holds, swipes, taps
  var held = [];      // codes held down, latest last: { code, dir, t }
  function playing() { return mode === 'room' && !A.isPaused() && !A.ui.overlayVisible(); }
  function press(dir) {
    travel = []; card(-1);
    if (anim && anim.legs[anim.i].fight) { advance(1e4); if (buffer) { var was = buffer; buffer = null; step(was); } }     // any key finishes a fight, and no press is lost
    if (anim) {
      if (buffer) { advance(1e4); step(buffer); }     // two presses ahead: hurry, so that no press is ever lost
      buffer = dir;
      if (!anim) { buffer = null; step(dir); }
    } else step(dir);
  }
  function hold(code, dir) { held = held.filter(function (h) { return h.code !== code; }); held.push({ code: code, dir: dir, t: performance.now() + (code === 'touch' ? SWIPE_MS - HOLD_MS : 0) }); stuck = null; }
  function release(code) { held = held.filter(function (h) { return h.code !== code; }); stuck = null; }
  function walkingOn() { var h = held[held.length - 1]; return !!(buffer || travel.length || (h && performance.now() - h.t > HOLD_MS - STEP_MS)); }

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || !playing()) return;
    var dir = KEYS[e.code];
    if (!dir && anim && anim.legs[anim.i].fight) advance(1e4);
    if (dir) { e.preventDefault(); if (!e.repeat) { hold(e.code, dir); press(dir); } }
    else if (e.code === 'KeyZ' || e.code === 'KeyU') undo();
    else if (e.code === 'KeyH' && !e.repeat) askHint();
    else if (e.code === 'KeyM' && !e.repeat) showMap();
  });
  document.addEventListener('keyup', function (e) { release(e.code); });
  window.addEventListener('blur', function () { held = []; });

  var touch = null;   // the pointer being followed: { id, x, y, t, dir }
  function pointerDown(p, id) { if (!playing() || touch || zoom > 0.01) return; if (anim && anim.legs[anim.i].fight) { advance(1e4); return; } touch = { id: id, x: p.x, y: p.y, t: performance.now(), dir: null }; }
  function tileAt(p) { var c = Math.floor((p.x / 2 + (narrow ? cam : 0)) / T), r = Math.floor(p.y / 2 / T); return c < 0 || r < 0 || c >= P.cols || r >= P.rows ? -1 : r * P.cols + c; }
  function pointerMove(p, id) {
    if (!touch && !zoom && !A.touch.isCoarse()) { card(tileAt(p)); over = tileAt(p); }
    if (!touch || touch.id !== id) return;
    var dx = p.x - touch.x, dy = p.y - touch.y, far = 24 * UI.scale();
    if (Math.max(Math.abs(dx), Math.abs(dy)) < far) return;
    var dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    touch.x = p.x; touch.y = p.y;
    if (dir !== touch.dir) { touch.dir = dir; hold('touch', dir); press(dir); }
  }
  function pointerUp(p, id) {
    if (!touch || touch.id !== id) return;
    var was = touch; touch = null; release('touch'); if (was.card) { card(-1); return; }
    if (!was.dir && playing() && performance.now() - was.t < 400) tap(Math.floor((p.x / 2 + (narrow ? cam : 0)) / T), Math.floor(p.y / 2 / T));
  }

  // ------------------------------------------------------------ the foe card: hover, or press and hold on a phone
  var shown = -1, over = -1, plan = null;      // plan: the walk to the tile under the mouse
  function card(i) {
    if (i === shown) return; shown = i;
    var ch = i < 0 ? '' : P.cells[i]; if (!cur || !(ch === 'B' || (ch >= '1' && ch <= '3')) || RU.has(P, s.mask, P.bit[i])) { shown = -1; UI.card(null); return; }
    var f = RU.foeAt(P, s, ch), cost = RU.cost(P, s, ch), dmg = s.atk - f.def, hits = dmg > 0 ? Math.ceil(f.hp / dmg) : 0, back = Math.max(0, f.atk - s.def), times = hits - 1, note = [];
    var sum = !hits ? 'Your attack of ' + s.atk + ' can\u2019t get past its defence of ' + f.def + '.' : !times ? 'One hit, and it never strikes back: free.' : hits + ' hits, ' + (back ? 'takes ' + back + ' back ' + (['', 'once', 'twice'][times] || (['', '', '', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][times] || times) + ' times') + ': ' + cost + '.' : 'and it can\u2019t hurt you: free.');
    if (hits && cost >= s.hp) note.push('You have ' + s.hp + ', so it would kill you.');
    if (f.gaze) note.push('Its stare costs ' + f.gaze + ' health for every step in its line.');
    if (ch === 'B') { var b = P.boss, less = [b.wardAtk && 'attack by ' + b.wardAtk, b.wardDef && 'defence by ' + b.wardDef].filter(Boolean).join(' and '); note.push('Each ward you break lowers its ' + less + '.'); }
    UI.card({ name: f.name, hp: f.hp, atk: f.atk, def: f.def, sum: sum, notes: note }, ((i % P.cols + 0.5) * T - (narrow ? cam : 0)) / (VIEW.cols * T), Math.floor(i / P.cols) / VIEW.rows, 1 / VIEW.rows);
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
    if (path) { travel = path; return; }
    var dear = costly(i, thing); sayAtHero(dear ? 'That way costs ' + dear.lost + ' health: walk it yourself' : 'No free way there');
  }
  // The walk to a tile past the stare of a watcher: the one that loses least health, then the shortest.
  function costly(goal, thing) {
    var best = {}, q = [{ s: s, path: [] }], win = null; best[s.at] = s.hp;
    for (var n = 0; n < q.length; n++) for (var d = 0; d < 4; d++) {
      var a = q[n], j = a.s.at + RU.DIRS[ALL[d]][0] + RU.DIRS[ALL[d]][1] * P.cols, o = RU.step(P, a.s, ALL[d]);
      if (thing && j === goal && o.refused !== 'current') { if (!win || a.s.hp > win.hp) win = { hp: a.s.hp, path: a.path }; continue; }
      if (!o.state || o.state.done || o.state.mask !== s.mask || o.state.flip !== s.flip || P.cells[o.state.at] === ',') continue;
      if (!thing && o.state.at === goal && (!win || o.state.hp > win.hp)) win = { hp: o.state.hp, path: a.path.concat(ALL[d]) };
      if (best[o.state.at] >= o.state.hp) continue; best[o.state.at] = o.state.hp; q.push({ s: o.state, path: a.path.concat(ALL[d]) });
    }
    return win && win.hp < s.hp ? { path: win.path, lost: s.hp - win.hp } : null;
  }
  // Hovering a tile: the way there and what it takes. Worked out again only when the tile or the room has changed.
  function preview() {
    var key = over + '|' + dirs; if (anim || over < 0 || !playing()) { if (plan) { plan = null; UI.tip(''); } return; }
    if (plan && plan.key === key) return; plan = { key: key }; UI.tip('');
    var ch = P.cells[over], thing = ch === 'X' || ch === 'L' || (P.bit[over] >= 0 && !RU.has(P, s.mask, P.bit[over])); if (over === s.at || ch === '#' || ch === '_' || (ch === ',' && !hist.some(function (h) { return h.at === over; }))) return;
    var path = way(over, thing), dear = path ? null : costly(over, thing); if (!path && !dear) return;
    var steps = (path || dear.path).map(function (d) { return LETTER[d]; }).join(''), n = steps.length + (thing ? 1 : 0), next = null, end = s; plan.tiles = tilesOf(steps); plan.warm = !!dear;
    if (thing) { steps.split('').forEach(function (c) { end = RU.step(P, end, WORD[c]).state; }); ALL.forEach(function (d) { if (end.at + RU.DIRS[d][0] + RU.DIRS[d][1] * P.cols === over) next = RU.step(P, end, d); }); }
    var lost = s.hp - (next && next.state ? next.state.hp - (ch === 'h' ? P.potion : 0) : end.hp); if (!thing && dear) lost = dear.lost;
    var x = ((over % P.cols + .5) * T - (narrow ? cam : 0)) / (VIEW.cols * T), y = (Math.floor(over / P.cols) + 1) / VIEW.rows; if (shown >= 0) return;
    UI.tip(n + (n === 1 ? ' step' : ' steps') + (lost > 0 ? ', ' + lost + ' health' : '') + (ch === 'D' && thing ? ', 1 brass key' : ch === 'M' && thing ? ', 1 moon key' : ''), x, y);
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

  // ------------------------------------------------------------ what the music hears
  function score() { SOUND.place(cur.world.id); MUSIC.tune(cur.world.id, cur.world.rooms[5] === cur.room); }
  function feel() {      // a foe near, or one fallen: the pulse. Health at a third: drums. The first key, fight or relic: the melody
    var x = vis.at % P.cols, y = Math.floor(vis.at / P.cols), near = false, fell = false, got = false, water = 9;
    P.objs.forEach(function (o) { var foe = o.ch === 'B' || (o.ch >= '1' && o.ch <= '3'), gone = RU.has(P, vis.mask, o.bit); if (foe && gone) fell = got = true; else if (foe && Math.abs(o.i % P.cols - x) + Math.abs(Math.floor(o.i / P.cols) - y) <= 3) near = true; if (gone && (o.ch === 'k' || o.ch === 'm' || o.ch === 'R')) got = true; });
    if (cur.world.id === 'deep') P.cells.forEach(function (ch, i) { if ('^v<>'.indexOf(ch) >= 0) water = Math.min(water, Math.abs(i % P.cols - x) + Math.abs(Math.floor(i / P.cols) - y)); });
    SOUND.near = Math.max(0, 1 - water / 6); MUSIC.mood({ pulse: near || fell, drums: vis.hp <= P.hero.hp / 3, lead: got, lost: view.lost });
  }
  // The first minute: three short words, in the room itself and only when they are needed. Never again once 1.1 is cleared.
  function prompts() {
    if (cur.id !== 'w1-1' || cleared('w1-1') || s.done || (anim && s.steps > 1)) { UI.prompt(''); return; }
    var door = P.cells.indexOf('D'), foe = P.cells.indexOf('1'), near = function (i, n) { return Math.abs(i % P.cols - s.at % P.cols) + Math.abs(Math.floor(i / P.cols) - Math.floor(s.at / P.cols)) <= n; }, shut = !RU.has(P, s.mask, P.bit[door]);
    function say(text, i) { UI.prompt(text, ((i % P.cols + 0.5) * T - (narrow ? cam : 0)) / (VIEW.cols * T), (Math.floor(i / P.cols) + 1.12) / VIEW.rows); }
    if (!s.steps) say(A.touch.isCoarse() ? 'Swipe to move, or tap a tile' : 'Move with the arrow keys or WASD', s.at);
    else if (shut && s.k && near(door, 4)) say('Doors cost a key', door); else if (!shut && !RU.has(P, s.mask, P.bit[foe]) && near(foe, 4)) say('The number is what a fight will cost you', foe + P.cols); else UI.prompt('');
  }

  // ------------------------------------------------------------ the end of a room
  function finish() {
    var id = cur.id, had = ROOMS.filter(open), cloaks = CLOAKS.filter(function (c) { return earned(c[0]); }), gem = P.relicBit >= 0 && RU.has(P, s.mask, P.relicBit), par = s.steps <= cur.room.par, was = book.rooms[id], now = [true, par && !hinted, gem], boss = cur.world.rooms[5] === cur.room;
    book.rooms[id] = { best: was && was.best ? Math.min(was.best, s.steps) : s.steps, stars: now.map(function (b, i) { return b || !!(was && was.stars[i]); }), hinted: hinted && (!was || was.hinted) };
    keep(); A.store.set('best', count(0)); A.store.bumpPlays();
    var fresh = ROOMS.filter(function (e) { return e !== cur && open(e) && had.indexOf(e) < 0; }), wear = CLOAKS.filter(function (c) { return earned(c[0]) && cloaks.indexOf(c) < 0; }), to = onward(cur), news = [], here = cur, steps = s.steps, kept = book.rooms[id].stars;
    A.store.set('run', { room: (to || cur).id, dirs: '', easy: book.settings.easy, hinted: false });
    if (boss && !was) news.push(['The King\u2019s gilding is yours: +4 health, +1 attack, +1 defence.', 'The Warden\u2019s spark is in your blade: +4 health, +1 attack, +1 defence.', 'The last ember is yours to keep.'][cur.ix]);
    if (fresh.length) news.push('Now open: ' + fresh.map(function (e) { return e.label; }).join(' and ') + '.'); wear.forEach(function (c) { news.push('New cloak in the journal: ' + c[1] + '.'); });
    if (count(0) === 18 && !was) news.push('Every room is cleared. ' + allStars() + ' of 54 stars.');
    var share = '\u2694\uFE0F Warrior Legends \u00B7 ' + cur.label + ' \u00B7 ' + now.map(function (b) { return b ? '\u2605' : '\u2606'; }).join('') + ' \u00B7 ' + steps + ' steps (par ' + cur.room.par + ')', worlds = WORLDS.filter(function (w) { return cleared(w.rooms[5].id); }).length;
    if (boss) share += '\n\u2694\uFE0F Warrior Legends \u00B7 ' + worlds + (worlds === 1 ? ' world' : ' worlds') + ' cleared \u00B7 ' + allStars() + '/54 \u2605';
    var spot = onScreen(), buttons = [['Again', function () { cut(spot, function () { play(here); }); }], ['Copy', function () { A.share.copy(share, 'Copied'); }], ['Map', function () { showMap(to || here); }]]; if (to) buttons.unshift(['Next: ' + to.label.slice(0, 3), function () { cut(spot, function () { play(to); }); }]);
    mode = 'result'; kept.forEach(function (b, i) { if (b && knowsPar()) setTimeout(function () { if (mode === 'result') SOUND.play('star', i); }, 250 + i * 220); }); totals(); UI.result({ label: cur.label, buttons: buttons, onBack: function () { showMap(to || here); }, lines: news,
      stars: knowsPar() ? [{ on: kept[0], text: 'Cleared' }, { on: kept[1], text: par && hinted && !kept[1] ? 'Par, but with a hint' : 'Par ' + cur.room.par + ', no hint' }, { on: kept[2], text: 'With the relic' }] : null,
      steps: steps + ' steps' + (was && was.best ? steps < was.best ? '. Your best was ' + was.best : '. Your best is ' + book.rooms[id].best : ''), gear: boss && !was && cur.ix < 2 ? ART.hero({ face: 'side', cape: ART.CAPES[book.cloak], gear: cur.ix + 1 }) : null, relic: gem ? { pic: ART.relic(id), name: RELICS[id][0], line: RELICS[id][1] } : null }); UI.announce('Room cleared in ' + steps + ' steps');
  }
  function totals() { UI.tally(knowsPar() ? allStars() : '-', count(2), count(0)); }

  // ------------------------------------------------------------ title, map, journal, settings
  function savedRun() { var run = A.store.get('run', null), at = run && typeof run === 'object' && find(run.room); return at ? { at: at, dirs: typeof run.dirs === 'string' ? run.dirs : '', easy: run.easy === true, hinted: run.hinted === true } : null; }
  function showTitle() {
    var run = savedRun(); if (run && !run.dirs && !open(run.at)) run = null; var first = !count(0) && !(run && run.dirs), on = onward(ROOMS[17]); if (!run && on) run = { at: on, dirs: '', easy: book.settings.easy };
    mode = 'title'; UI.mode('title'); load(ROOMS[0], '', 'stage'); SOUND.place('crypt'); MUSIC.tune('map'); var b = first ? [['Begin', function () { play(ROOMS[0]); }]] : [];
    if (!first && run) b.push([(run.dirs ? 'Continue: ' : 'Next: ') + run.at.label, function () { play(run.at, run.dirs, run); }]);
    if (!first) b.push(['Map', function () { showMap(run && run.at); }], ['Journal', function () { showJournal(showTitle); }]); b.push(['Settings', function () { showSettings(showTitle); }]);
    UI.title({ first: first, buttons: b, lines: first ? ['Three wardens were set to guard the last ember.', 'They have forgotten why.', 'Go and remind them.'] : null, foot: first ? 'Press any key' : '' });
  }
  var DEEPER = ['', 'Water runs under the crypt, and it is going somewhere. Beat the Bone King to follow it.', 'The water down there is warm. Beat the Drowned Warden to learn why.'];
  function showMap(entry) {
    if (mode === 'room') { if (anim) advance(1e4); if (s.done) { finish(); return; } save(); calm(); }
    entry = entry && entry.world ? entry : cur && mode !== 'title' ? cur : onward(ROOMS[17]) || ROOMS[0];
    SOUND.place(null); MUSIC.tune('map'); mode = 'map'; sheet = entry.ix; pick = entry.world.rooms.indexOf(entry.room); drawSheet();
  }
  function nodesOf(w) { return ROOMS.filter(function (e) { return e.ix === w; }).map(function (e) { return { open: open(e), stars: knowsPar() && open(e) ? stars(e.id) : null }; }); }
  function drawSheet() {
    var w = WORLDS[sheet], list = ROOMS.filter(function (e) { return e.ix === sheet; }), shut = sheet && !cleared(WORLDS[sheet - 1].rooms[5].id);
    function turn(n) { return function () { sheet = n; pick = 0; drawSheet(); }; }
    UI.map({ name: w.name, wide: VIEW.cols * T, spots: SCENE.spots(narrow), pick: pick, onBack: showTitle, prev: sheet > 0 ? turn(sheet - 1) : null, next: sheet < 2 ? turn(sheet + 1) : null,
      nodes: list.map(function (e) { var q = stars(e.id).filter(Boolean).length, o = open(e); return { label: e.label.slice(0, 3), open: o, stars: knowsPar() && o, say: (o ? e.label : 'Room ' + e.label.slice(0, 3) + ', locked') + (cleared(e.id) && knowsPar() ? ', ' + q + ' of 3 stars' : '') }; }),
      onPick: function (n) { pick = n; }, onGo: function (n) { var run = savedRun(), e = list[n], q = SCENE.spots(narrow)[n]; cut({ x: q[0] * 2, y: q[1] * 2 }, function () { if (run && run.at === e && run.dirs) play(e, run.dirs, run); else play(e); }); },
      tell: function (n) {      // a cleared room: its record. An open one: a word about what is in there. A shut one: how to open it
        var e = list[n], b = book.rooms[e.id]; if (shut) return [w.name, DEEPER[sheet]];
        if (!open(e)) { var more = 4 - list.slice(0, 5).filter(function (r) { return cleared(r.id); }).length; return n === 5 ? [e.label, 'Something is waiting. Clear ' + more + ' more ' + (more === 1 ? 'room' : 'rooms') + ' here.'] : ['Not yet', 'Clear ' + list[Math.max(0, n - 2)].label + (n > 1 ? ' or ' + list[n - 1].label : '') + ' to open this.']; }
        return [e.label, b ? 'Best ' + b.best + (knowsPar() ? ', par ' + e.room.par + (b.stars[2] ? '. ' + RELICS[e.id][0] + ' found.' : '. Something was left behind.') : ' steps') : e.room.teaches + '.'];
      } }); totals(); UI.name('Warrior Legends'); UI.theme(SCENE.LOOK[w.id].page);
  }
  function showJournal(back) {
    mode = 'journal'; UI.name('Journal'); UI.journal(pages(), 0, back); totals();
    function pages() {
      return [
        { name: 'Relics', count: count(2) + '/18', about: 'One in every room, always off the shortest way.', slots: ROOMS.map(function (e) { var on = stars(e.id)[2]; return { pic: ART.relic(e.id), z: narrow ? 1.5 : 3, on: on, title: on ? RELICS[e.id][0] : 'Room ' + e.label.slice(0, 3), text: on ? RELICS[e.id][1] : 'Something is still in there.' }; }) },
        { name: 'Foes', count: book.foes.length + '/12', about: 'Everything he has beaten so far.', slots: [].concat.apply([], WORLDS.map(function (w) { return ['1', '2', '3', 'B'].map(function (c) {
          var on = book.foes.indexOf(w.id + c) >= 0, b = c === 'B', f = b ? w.rooms[5].boss : w.foes[+c - 1]; return { pic: b ? ART.bosses[w.id]({ t: 0 }) : ART.foes[w.id][+c - 1]({ t: 0 }), z: (b ? 1 : 2) * (narrow ? .75 : 1), on: on, title: on ? f.name : 'Not met yet', text: on ? 'Health ' + f.hp + ', attack ' + f.atk + ', defence ' + f.def + (f.gaze ? '. Its stare costs ' + f.gaze + ' a step.' : b ? '. Broken wards make it weaker.' : '.') : 'Somewhere in ' + w.name + '.' }; }); })) },
        { name: 'Cloaks', count: CLOAKS.filter(function (c) { return earned(c[0]); }).length + '/' + (oldGuard() ? 8 : 7), about: 'Only for looks. Choose one to wear it.', slots: CLOAKS.filter(function (c) { return c[3] !== 'old' || oldGuard(); }).map(function (c) {
          var on = earned(c[0]); return { pic: ART.hero({ face: 'up', cape: ART.CAPES[c[0]] }), z: narrow ? 1 : 2, on: on, chosen: book.cloak === c[0], title: c[1], text: on && book.cloak === c[0] ? 'He is wearing it.' : c[2], act: on ? function () { book.cloak = c[0]; keep(); return pages(); } : null }; }) }
      ];
    }
  }
  function showSettings(back) {
    mode = 'settings'; UI.name('Settings'); var q = book.settings;
    function row(k, label, note) { return { label: label, note: note, value: q[k], set: function (v) { q[k] = v; keep(); if (k === 'dpad') UI.dpad(v); if (typeof v === 'number') { SOUND.levels(q); if (k === 'effects') SOUND.play('key'); } } }; }
    var rows = [row('music', 'Music'), row('ambience', 'Ambience'), row('effects', 'Effects'), row('easy', 'Easy mode', 'Start each room with half as much health again. Everything still counts.'), row('shake', 'Screen shake')];
    if (A.touch.isCoarse()) rows.push(row('dpad', 'Direction buttons', 'Arrows under the room, as well as swiping.')); UI.settings(rows, back); totals();
  }
  function backToRoom() { var run = savedRun(); play(run.at, run.dirs, run); }
  function pauseMenu() {      // the shell's own pause screen, with a few ways out of it
    function leave(f) { return function () { A.pause(false); f(); }; }
    A.ui.overlay({ title: 'Paused', lines: [cur.label], buttons: [{ label: 'Go on', onClick: leave(function () {}) }, { label: 'Settings', onClick: leave(function () { save(); showSettings(backToRoom); }) }, { label: 'Map', onClick: leave(function () { showMap(); }) }] });
    var b = document.querySelector('.arcade-overlay .arcade-btn'); if (b) b.focus();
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
  // The shell's direction buttons only set key codes, so they are read here, every frame.
  function pad() { ALL.forEach(function (d) { var c = 'Pad-' + d; if (A.input.wasPressed(c) && playing()) { hold(c, d); press(d); } if (A.input.wasReleased(c)) release(c); }); }
  function update(dt) {
    var ms = dt * 1000; if (mode !== 'room') return;
    if (waiting && !anim) { var m = waiting; waiting = null; if (m.id === asked) ASK.answer(m, hear); }
    var gone = isLost() && !anim; if (gone && !view.lost) SOUND.play('lost'); UI.lost(gone); view.lost = gone; feel(); prompts(); view.mark = hint && !anim ? hint.i : -1; preview();
    view.route = hint && hint.level > 1 && !anim ? { tiles: tilesOf(hint.dirs).slice(0, -1) } : plan && plan.tiles ? plan : null;
    if (nudge && (nudge.t += ms) > 110) nudge = null;
    if (hurt > 0) hurt -= ms;
    if (touch && !touch.dir && !touch.card && performance.now() - touch.t > 400) { var on = tileAt(touch); if (on >= 0) { card(on); touch.card = shown >= 0; } }
    if (leaving && !anim) { if ((leaving -= ms) <= 0) { leaving = 0; finish(); } return; }
    if (A.ui.overlayVisible()) return;
    for (var guard = 0; guard < 8; guard++) { if (anim) ms = advance(ms); if (anim || ms < 0 || s.done || !decide()) break; }
  }
  function camGoal() { return Math.max(0, Math.min(W - VIEW.cols * T, heroAt().x + 16 - VIEW.cols * T / 2)); }
  function draw(ctx, dt) {
    var w = VIEW.cols * T * 2, h = VIEW.rows * T * 2;
    var t0 = performance.now(); pad(); SOUND.frame(A.isPaused());
    clock += dt * 1000;
    if (mode === 'map') { ctx.imageSmoothingEnabled = false; bufCtx.clearRect(0, 0, W, H); SCENE.map(bufCtx, VIEW.cols * T, WORLDS[sheet], nodesOf(sheet), pick, clock, still.matches); ctx.drawImage(buf, 0, 0, W * 2, H * 2); return; }
    view.hero = heroAt(); view.calm = still.matches; view.window = narrow && !zoom && !zoomTo ? [Math.max(0, Math.floor(cam) - 24), VIEW.cols * T + 48] : null; view.draw(bufCtx, clock); if (mode === 'title') SCENE.title(bufCtx, narrow ? Math.round(camGoal()) : 0, VIEW.cols * T, clock, still.matches); present(ctx, dt, w, h); drawWipe(ctx, dt, w, h);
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
  A.init({ game: 'warrior', title: 'Warrior Legends', width: VIEW.cols * T * 2, height: VIEW.rows * T * 2, onRestart: restart, onPauseChange: function (on) { held = []; touch = null; zoomTo = 0; if (on) { if (mode === 'room') pauseMenu(); else A.pause(false); } } });
  ['keydown', 'pointerdown', 'touchend'].forEach(function (n) { window.addEventListener(n, SOUND.wake, true); });      // browsers allow sound only after a first press
  A.input.capture(Object.keys(KEYS)); document.getElementById('gameCanvas').addEventListener('pointerleave', function () { card(-1); over = -1; }); A.input.onPointerDown(pointerDown); A.input.onPointerMove(pointerMove); A.input.onPointerUp(pointerUp);
  var buttons = [
    { id: 'play', on: 'map', label: 'Play', onClick: function () { var b = document.querySelectorAll('.wl-node')[pick]; if (b) b.click(); } },
    { id: 'journal', on: 'map', label: 'Journal', onClick: function () { showJournal(function () { showMap(ROOMS[sheet * 6 + pick]); }); } }, { id: 'settings', on: 'map', label: 'Settings', onClick: function () { showSettings(function () { showMap(ROOMS[sheet * 6 + pick]); }); } },
    { id: 'title', on: 'map', label: 'Title', onClick: showTitle },
    { id: 'undo', on: 'room', label: 'Undo', key: 'Z', onClick: undo },
    { id: 'hint', on: 'room', label: 'Hint', key: 'H', onClick: askHint },
    { id: 'restart', on: 'room', label: 'Restart', key: 'R', onClick: function () { A.restart(); } },
    { id: 'map', on: 'room', label: 'Map', key: 'M', onClick: function () { showMap(); } }
  ];
  if (narrow) buttons.push({ id: 'room', on: 'room', label: 'Zoom out', onHold: function (on) { zoomTo = on ? 1 : 0; } });
  UI.init({ width: VIEW.cols * T * 2, height: VIEW.rows * T * 2, buttons: buttons, onRewind: rewind, onRestart: function () { A.restart(); }, onPause: function () { if (mode === 'room') A.pause(true); } });
  (upright.addEventListener ? upright.addEventListener.bind(upright, 'change') : upright.addListener.bind(upright))(function () { if (tall() === narrow) return; if (mode === 'room') { save(); try { sessionStorage.setItem('warrior.turned', '1'); } catch (e) {} } location.reload(); });

  tidy(A.store.get('save2', null)); UI.dpad(book.settings.dpad); SOUND.levels(book.settings);
  var turned = false; try { turned = sessionStorage.getItem('warrior.turned') === '1'; sessionStorage.removeItem('warrior.turned'); } catch (e) {}
  if (turned && savedRun()) backToRoom(); else showTitle();
  A.loop(update, draw);

  // For testing from the console: WarriorLegends.goto('2.4'), .play('RRUL'), .debug()
  function debug() {
    return { mode: mode, book: book, room: cur.id, c: s.at % P.cols, r: Math.floor(s.at / P.cols), hp: s.hp, atk: s.atk, def: s.def, k: s.k, m: s.m, steps: s.steps, wards: s.wards, flip: s.flip, mask: s.mask, done: s.done,
      relic: P.relicBit >= 0 && RU.has(P, s.mask, P.relicBit), dirs: dirs, history: hist.length, busy: !!anim, face: face, cam: cam, frameMs: slow.last, low: slow.low, prices: view.tags, shownWards: vis.wards, lost: isLost(), hint: hint, hinted: hinted, easy: runEasy, thinking: !verdict, worker: !!worker };
  }
  window.WarriorLegends = {
    debug: debug,
    easy: function (on) { book.settings.easy = !!on; play(cur); return debug(); },
    goto: function (id) { var r = find(id); if (!r) return 'No room ' + id; play(r); return debug(); },
    play: function (path) { calm(); path.toUpperCase().split('').forEach(function (d) { if (WORD[d]) step(WORD[d], true); }); return debug(); }
  };
})();
