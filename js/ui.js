/*
 * ui.js — everything in the page that is not the picture: the strip of numbers above the room, the buttons
 * below it, short messages, and how big it all is. It knows nothing about rules. Defines the global UI.
 */
(function (root) {
  'use strict';
  var ART = root.ART, el = {}, stats = {}, sayTimer = 0, view = { w: 960, h: 704 };

  function make(tag, cls, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }
  function heart() {
    var s = new ART.Sprite(24, 24), c = ART.R.red;
    s.ball(8, 9, 5.4, 5.2, c, .1).ball(16, 9, 5.4, 5.2, c, .02).poly([[3, 10.5], [21, 10.5], [12, 21]], c, .7, .35).dot(6, 6, '#ffffff', 2, 2); return s.render();
  }
  function sword() {
    var s = new ART.Sprite(24, 24);
    s.limb(9, 15, 1.7, 20, 4, 1.2, ART.R.steel, .3).limb(5.5, 12.5, 1.3, 11.5, 18.5, 1.3, ART.R.brass, .1).limb(7.5, 16.5, 1.3, 4, 20, 1.3, ART.R.leather, .15); return s.render();
  }
  var ICONS = [['hp', 'Health', heart], ['atk', 'Attack', sword], ['def', 'Defence', function () { return ART.item('d'); }],
    ['k', 'Brass keys', function () { return ART.item('k'); }], ['m', 'Moon keys', function () { return ART.item('m'); }]];

  // onRewind, onRestart: the two buttons of the "lost" bar
  // buttons: [{ id, on: the mode it shows in, label, key, onClick }], or onHold(true | false) for one that acts while it is held down
  function init(opts) {
    view = { w: opts.width, h: opts.height };
    el.frame = document.querySelector('.arcade-frame'); el.canvas = el.frame.querySelector('canvas'); el.stage = document.querySelector('.arcade-stage');
    el.hud = make('div', 'wl-hud'); el.stage.insertBefore(el.hud, el.frame);
    ICONS.forEach(function (i) {
      var s = make('span', 'wl-stat', el.hud); s.title = i[1]; s.appendChild(i[2]()).setAttribute('aria-hidden', 'true');
      make('span', 'wl-sr', s).textContent = i[1]; stats[i[0]] = { box: s, val: make('b', '', s) };
    });
    var t = make('span', 'wl-stat', el.hud); make('span', '', t).textContent = 'Steps'; stats.steps = { box: t, val: make('b', '', t) }; stats.par = make('span', '', t);
    el.tip = make('div', 'wl-tip', el.frame); el.speak = make('div', 'wl-speak', el.frame); el.prompt = make('div', 'wl-prompt', el.frame);
    el.lost = make('div', 'wl-lost', el.frame); el.lost.setAttribute('role', 'status'); make('span', '', el.lost).textContent = 'This path is lost.';
    [['Rewind', opts.onRewind], ['Restart', opts.onRestart]].forEach(function (q) { var b = make('button', 'wl-btn', el.lost); b.type = 'button'; b.textContent = q[0]; b.tabIndex = -1; b.addEventListener('click', q[1]); });
    el.bar = make('div', 'wl-bar'); el.frame.after(el.bar); el.buttons = {};
    el.tally = make('div', 'wl-hud wl-tally'); el.hud.after(el.tally);
    el.pause = make('button', 'arcade-mute wl-pause', document.querySelector('.arcade-top')); el.pause.type = 'button'; el.pause.textContent = 'Pause'; el.pause.addEventListener('click', opts.onPause);
    el.screen = make('div', 'wl-screen', el.frame);
    opts.buttons.forEach(function (b) {
      var x = make('button', 'wl-btn wl-on-' + b.on, el.bar); x.type = 'button'; x.textContent = b.label; if (b.key) make('kbd', '', x).textContent = b.key;
      if (b.onHold) holdable(x, b.onHold); else x.addEventListener('click', b.onClick);
      el.buttons[b.id] = x;
    });
    el.say = make('div', 'wl-say', el.frame); el.card = make('div', 'wl-card', el.frame); el.live = make('div', 'wl-sr', el.stage); el.live.setAttribute('aria-live', 'polite');
    sounds(); root.addEventListener('keydown', keys, true); root.addEventListener('resize', layout); layout();
  }

  function holdable(x, f) {
    x.addEventListener('pointerdown', function (e) { e.preventDefault(); x.setPointerCapture(e.pointerId); f(true); });
    ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'blur'].forEach(function (n) { x.addEventListener(n, function () { f(false); }); });
    x.addEventListener('keydown', function (e) { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); f(true); } });
    x.addEventListener('contextmenu', function (e) { e.preventDefault(); }); x.style.touchAction = 'none';
  }

  // The canvas grows to fit the window. Where it costs little, its size is rounded so that one art pixel is a whole
  // number of screen pixels; otherwise a picture shown smaller than it was drawn is smoothed.
  function layout() {
    var rest = el.stage.offsetHeight - el.frame.offsetHeight, dpr = root.devicePixelRatio || 1, ratio = view.w / view.h, art = view.w / 2;
    var w = Math.min(root.innerWidth, 1440, Math.max(180, root.innerHeight - rest) * ratio), k = Math.floor(w * dpr / art + 0.01), snap = k * art / dpr;
    if (snap >= w * 0.84) w = snap;
    document.documentElement.style.setProperty('--wl-w', w + 'px');
    el.canvas.classList.toggle('wl-smooth', w * dpr < view.w - 1);
  }

  // ------------------------------------------------------------ screens. mode: title, map, room, result, journal, settings
  var back = null;
  function mode(name) { document.body.setAttribute('data-wl', name); back = null; el.screen.textContent = ''; el.screen.className = 'wl-screen wl-' + name; card(null); tip(''); lost(false); hush(); prompt(''); speak(''); layout(); }
  function button(label, parent, f, cls) { var b = make('button', 'wl-btn' + (cls ? ' ' + cls : ''), parent); b.type = 'button'; b.textContent = label; b.addEventListener('click', f); return b; }
  function pic(c, parent, z) { c = copyOf(c); c.style.width = c.width * z + 'px'; c.style.height = c.height * z + 'px'; c.className = 'wl-pic'; c.setAttribute('aria-hidden', 'true'); parent.appendChild(c); return c; }
  function copyOf(c) { var o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0); return o; }
  // Menus answer with small sounds: a tick as you move, two notes as you choose.
  var quiet = 0;
  function sounds() {
    el.stage.addEventListener('focusin', function (e) { if (Date.now() > quiet && document.body.getAttribute('data-wl') !== 'room' && /BUTTON|INPUT/.test(e.target.tagName)) root.SOUND.play('move'); });
    el.stage.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('button'); if (b && (!el.bar.contains(b) || b.classList.contains('wl-on-map')) && b.getAttribute('aria-disabled') !== 'true') { quiet = Date.now() + 80; root.SOUND.play('select'); } }, true);
  }
  function focus(b) { if (b) b.focus({ preventScroll: true }); }

  // Menus work by arrows as well as Tab: an arrow goes to the nearest thing that way. Outside a room the shell's own keys stay out of it.
  function keys(e) {
    var m = document.body.getAttribute('data-wl'); if (m === 'room' || !m || e.ctrlKey || e.metaKey || e.altKey) return;
    var a = document.activeElement, slider = a && a.tagName === 'INPUT', way = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
    if (/^(KeyR|KeyP|Escape)$/.test(e.code)) { e.stopImmediatePropagation(); if (e.code === 'Escape' && back) { e.preventDefault(); back(); } return; }
    if (el.any && !/^(Tab|Shift|Control|Alt|Meta|CapsLock|F\d+)/.test(e.code) && !e.repeat) { var f = el.any; el.any = null; e.preventDefault(); e.stopImmediatePropagation(); f(); return; }
    if (!way || (slider && way[0])) return; e.preventDefault(); e.stopImmediatePropagation();
    if (way[0] && a && a.classList.contains('wl-node')) { var row = Array.prototype.slice.call(el.screen.querySelectorAll('.wl-node')), nx = row[row.indexOf(a) + way[0]]; if (nx) { focus(nx); return; } }     // on the map, along the path
    var all = Array.prototype.filter.call(el.stage.querySelectorAll('.wl-screen button, .wl-screen input, .wl-bar button'), function (b) { return b.offsetParent && !b.disabled; }), here = all.indexOf(a) < 0 ? null : a.getBoundingClientRect(), best = null, low = 1e9;
    if (!here) { focus(all[0]); return; }
    all.forEach(function (b) { if (b === a) return; var r = b.getBoundingClientRect(), dx = (r.left + r.right - here.left - here.right) / 2, dy = (r.top + r.bottom - here.top - here.bottom) / 2, along = dx * way[0] + dy * way[1], off = Math.abs(dx * way[1]) + Math.abs(dy * way[0]); if (along < 6) return; var d = along + off * 2.2; if (d < low) { low = d; best = b; } });
    focus(best);
  }

  // o: { first, lines: [...] or null, buttons: [[label, f]...] }. On a first visit any key at all begins.
  function title(o) {
    mode('title'); var box = make('div', 'wl-title', el.screen); if (o.lines) { var p = make('p', 'wl-premise', box); o.lines.forEach(function (l) { make('span', '', p).textContent = l; }); }
    var row = make('div', 'wl-menu', box), first = null; o.buttons.forEach(function (b, i) { var x = button(b[0], row, b[1], i ? '' : 'wl-main'); first = first || x; });
    make('div', 'wl-foot', box).textContent = o.foot; el.any = o.first ? o.buttons[0][1] : null; focus(first);
  }
  // o: { name, spots, wide, nodes: [{ label, say, open }], pick, tell(n) → [heading, line], onPick, onGo, prev, next }
  function map(o) {
    mode('map'); back = o.onBack; el.any = null; var head = make('div', 'wl-map-head', el.screen), l = button('\u25C0', head, o.prev || function () {}), h = make('h2', '', head), r = button('\u25B6', head, o.next || function () {});
    l.disabled = !o.prev; r.disabled = !o.next; l.setAttribute('aria-label', 'Previous world'); r.setAttribute('aria-label', 'Next world'); h.textContent = o.name;
    var note = make('div', 'wl-map-note'), t = make('strong', '', note), d = make('span', '', note), pick = null;
    o.nodes.forEach(function (n, i) {
      var b = make('button', 'wl-node' + (n.open ? '' : ' wl-shut'), el.screen), z = i === 5 ? [46, 40] : [38, 30]; b.type = 'button'; b.style.left = (o.spots[i][0] - z[0] / 2) / o.wide * 100 + '%'; b.style.top = (o.spots[i][1] - z[1] / 2) / 352 * 100 + '%'; b.style.width = z[0] / o.wide * 100 + '%'; b.style.height = z[1] / 352 * 100 + '%';
      b.setAttribute('aria-label', n.say); if (!n.open) b.setAttribute('aria-disabled', 'true'); var s = make('span', '', b); s.textContent = n.label; s.style.top = (n.stars ? 160 : i === 5 ? 136 : 118) - (n.stars && i === 5 ? 12 : 0) + '%';
      function look() { o.onPick(i); var w = o.tell(i); t.textContent = w[0]; d.textContent = w[1]; }
      b.addEventListener('focus', look); b.addEventListener('pointerenter', look); b.addEventListener('click', function () { look(); if (n.open) o.onGo(i); }); if (i === o.pick) pick = b;
    });
    el.screen.appendChild(note); focus(pick);
  }
  // o: { label, stars: [{ on, text }] or null, steps, lines: [...], relic: { pic, name, line } or null, buttons }
  function result(o) {
    mode('result'); var box = make('div', 'wl-panel wl-card-result', el.screen); make('div', 'wl-kicker', box).textContent = 'Room cleared'; make('h2', '', box).textContent = o.label;
    if (o.stars) { var row = make('div', 'wl-stars', box); o.stars.forEach(function (s, i) { var c = make('div', 'wl-star' + (s.on ? ' wl-won' : ''), row); c.style.setProperty('--n', i); pic(ART.star(false), c, 2); if (s.on) pic(ART.star(true), c, 2).classList.add('wl-lit'); make('span', '', c).textContent = s.text; make('span', 'wl-sr', c).textContent = s.on ? ': earned' : ': not yet'; }); }
    make('p', 'wl-steps', box).textContent = o.steps;
    if (o.gear) pic(o.gear, make('div', 'wl-gear', box), 1.5);
    if (o.relic) { var rl = make('div', 'wl-relic', box); pic(o.relic.pic, rl, 2); var tx = make('div', '', rl); make('strong', '', tx).textContent = o.relic.name; make('span', '', tx).textContent = o.relic.line; }
    o.lines.forEach(function (l) { make('p', 'wl-news', box).textContent = l; });
    var menu = make('div', 'wl-menu', box), first = null; o.buttons.forEach(function (b, i) { var x = button(b[0], menu, b[1], i ? '' : 'wl-main'); first = first || x; }); back = o.onBack; el.any = null; focus(first);
  }
  // tabs: [{ name, count, slots: [{ pic, z, on, title, text, act, chosen }] }]
  function journal(tabs, at, onBack) {
    mode('journal'); back = onBack; el.any = null; var box = make('div', 'wl-panel wl-book', el.screen), head = make('div', 'wl-tabs', box), grid = make('div', 'wl-grid', box), foot = make('div', 'wl-book-note', box), t = make('strong', '', foot), d = make('span', '', foot); foot.setAttribute('aria-live', 'polite');
    head.setAttribute('role', 'tablist');
    function open(i, keep) {
      at = i; grid.textContent = ''; grid.className = 'wl-grid wl-grid-' + tabs[i].name.toLowerCase(); Array.prototype.forEach.call(head.children, function (b, n) { if (b.getAttribute('role') === 'tab') b.setAttribute('aria-selected', n === i ? 'true' : 'false'); }); t.textContent = tabs[i].name; d.textContent = tabs[i].about;
      tabs[i].slots.forEach(function (s) { var b = make('button', 'wl-slot' + (s.on ? '' : ' wl-unknown') + (s.chosen ? ' wl-chosen' : ''), grid); b.type = 'button'; pic(s.pic, b, s.z); b.setAttribute('aria-label', s.title + '. ' + s.text); if (s.chosen !== undefined) b.setAttribute('aria-pressed', s.chosen ? 'true' : 'false');
        function look() { t.textContent = s.title; d.textContent = s.text; } b.addEventListener('focus', look); b.addEventListener('pointerenter', look); b.addEventListener('click', function () { look(); if (s.act) { var n = Array.prototype.indexOf.call(grid.children, b); tabs = s.act(); open(at, n); } }); });
      if (keep !== undefined) focus(grid.children[keep]);
    }
    tabs.forEach(function (q, i) { var b = button(q.name + ' ' + q.count, head, function () { open(i); }); b.setAttribute('role', 'tab'); }); button('Close', head, onBack, 'wl-close'); open(at); focus(head.children[at]);
  }
  // rows: [{ label, note, value 0..10 or true/false, set(v) }]
  function settings(rows, onBack) {
    mode('settings'); back = onBack; el.any = null; var box = make('div', 'wl-panel wl-set', el.screen); make('h2', '', box).textContent = 'Settings'; var first = null;
    rows.forEach(function (r, i) {
      var row = make('div', 'wl-row', box), id = 'wl-set-' + i, lab = make('label', '', row); lab.htmlFor = id; make('span', '', lab).textContent = r.label; if (r.note) make('small', '', lab).textContent = r.note;
      if (typeof r.value === 'number') { var s = make('input', 'wl-range', row), v = make('b', '', row); s.type = 'range'; s.min = 0; s.max = 10; s.step = 1; s.id = id; s.value = r.value; v.textContent = r.value; s.style.setProperty('--v', r.value * 10 + '%'); s.addEventListener('input', function () { v.textContent = s.value; s.style.setProperty('--v', s.value * 10 + '%'); r.set(+s.value); }); first = first || s; }
      else { var b = make('button', 'wl-btn wl-switch', row); b.type = 'button'; b.id = id; b.setAttribute('role', 'switch'); var show = function (on) { b.setAttribute('aria-checked', on ? 'true' : 'false'); b.textContent = on ? 'On' : 'Off'; }; show(r.value); b.addEventListener('click', function () { r.value = !r.value; show(r.value); r.set(r.value); }); first = first || b; }
    });
    button('Done', make('div', 'wl-menu', box), onBack, 'wl-main'); focus(first);
  }
  function dpad(on) { if (on && !el.pad) el.pad = root.Arcade.touch.dpad({ up: 'Pad-up', down: 'Pad-down', left: 'Pad-left', right: 'Pad-right' }); if (el.pad) el.pad.style.display = on ? '' : 'none'; layout(); }
  function tally(stars, relics, rooms) { el.tally.textContent = ''; [[ART.star(true), stars + ' / 54', 'Stars'], [ART.item('R'), relics + ' / 18', 'Relics'], [null, rooms + ' / 18', 'Rooms']].forEach(function (q) { if (q[1][0] === '-') return; var s = make('span', 'wl-stat', el.tally); s.title = q[2]; if (q[0]) pic(q[0], s, 1); make('span', q[0] ? 'wl-sr' : '', s).textContent = q[2]; make('b', '', s).textContent = q[1]; }); }

  function hud(s, par) {
    ['hp', 'atk', 'def', 'k', 'm'].forEach(function (n) { if (stats[n].val.textContent !== String(s[n])) stats[n].val.textContent = s[n]; });
    stats.k.box.classList.toggle('wl-none', !s.k); stats.m.box.classList.toggle('wl-none', !s.m);
    stats.steps.val.textContent = s.steps; stats.par.textContent = par ? '/ par ' + par : '';
  }
  function scale() { return view.w / el.canvas.clientWidth; }     // canvas units per CSS pixel
  function name(text) { document.querySelector('.arcade-title').textContent = text; }
  function theme(bg) { document.documentElement.style.setProperty('--wl-bg', bg); }
  function enable(id, on) { el.buttons[id].disabled = !on; }

  // A short line beside the hero. x, y: 0..1 across the canvas. Also read out by screen readers.
  function say(text, x, y) {
    announce(text); el.say.textContent = text; clearTimeout(sayTimer);
    if (!text) { el.say.classList.remove('wl-on'); return; }
    var W = el.frame.clientWidth, half = el.say.offsetWidth / 2 + 4;
    el.say.style.left = Math.max(half, Math.min(W - half, x * W)) + 'px'; el.say.style.top = Math.min(el.frame.clientHeight - el.say.offsetHeight - 2, y * el.frame.clientHeight) + 'px';
    el.say.classList.add('wl-on'); sayTimer = setTimeout(function () { el.say.classList.remove('wl-on'); }, 1700);
  }
  // The foe card. f: { name, hp, atk, def, sum, notes }, or null to put it away. x, y: the foe's tile, h: a tile's height, all 0..1.
  function card(f, x, y, h) {
    el.card.classList.toggle('wl-on', !!f); if (!f) return;
    el.card.textContent = ''; make('strong', '', el.card).textContent = f.name;
    var row = make('div', 'wl-card-row', el.card); [['Health', f.hp], ['Attack', f.atk], ['Defence', f.def]].forEach(function (q) { var s = make('span', '', row); s.textContent = q[0] + ' '; make('b', '', s).textContent = q[1]; });
    make('div', '', el.card).textContent = f.sum; f.notes.forEach(function (n) { make('div', 'wl-card-note', el.card).textContent = n; });
    var W = el.frame.clientWidth, H = el.frame.clientHeight, half = el.card.offsetWidth / 2 + 4, top = (y + h * 1.15) * H;
    if (top + el.card.offsetHeight > H) top = (y - h * 0.8) * H - el.card.offsetHeight;
    el.card.style.left = Math.max(half, Math.min(W - half, x * W)) + 'px'; el.card.style.top = Math.max(2, top) + 'px';
  }
  // A few words beside a tile: what the walk there would cost.
  function tip(text, x, y) {
    el.tip.classList.toggle('wl-on', !!text); if (!text) return; el.tip.textContent = text;
    var W = el.frame.clientWidth, half = el.tip.offsetWidth / 2 + 3; el.tip.style.left = Math.max(half, Math.min(W - half, x * W)) + 'px'; el.tip.style.top = y * el.frame.clientHeight + 'px';
  }
  // The first room's few words.
  function prompt(text, x, y) {
    el.prompt.classList.toggle('wl-on', !!text); if (!text) return; if (el.prompt.textContent !== text) { el.prompt.textContent = text; announce(text); }
    var W = el.frame.clientWidth, half = el.prompt.offsetWidth / 2 + 3; el.prompt.style.left = Math.max(half, Math.min(W - half, x * W)) + 'px'; el.prompt.style.top = y * el.frame.clientHeight + 'px';
  }
  // Never blocks anything: it lies over the bottom wall, which every room has.
  function lost(on) {
    if (on) speak('');
    if (el.lost.classList.contains('wl-on') === !!on) return; el.lost.classList.toggle('wl-on', !!on);
    Array.prototype.forEach.call(el.lost.querySelectorAll('button'), function (b) { b.tabIndex = on ? 0 : -1; });
  }
  // A boss speaks: a caption over the bottom wall, gone by itself.
  var speakTimer = 0;
  function speak(who, words) {
    clearTimeout(speakTimer); el.speak.classList.toggle('wl-on', !!who); if (!who) return;
    el.speak.textContent = ''; make('b', '', el.speak).textContent = who; make('span', '', el.speak).textContent = '\u201C' + words + '\u201D'; announce(who + ': ' + words); speakTimer = setTimeout(function () { el.speak.classList.remove('wl-on'); }, 4200);
  }
  function hush() { clearTimeout(sayTimer); el.say.classList.remove('wl-on'); }
  function announce(text) { el.live.textContent = text; }

  root.UI = { init: init, layout: layout, scale: scale, hud: hud, name: name, mode: mode, title: title, map: map, result: result, journal: journal, settings: settings, tally: tally, dpad: dpad, theme: theme, enable: enable, say: say, card: card, tip: tip, prompt: prompt, lost: lost, speak: speak, hush: hush, announce: announce };
})(window);
