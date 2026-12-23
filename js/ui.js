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
  // buttons: [{ id, label, key, onClick }], or onHold(true | false) for one that acts while it is held down
  function init(opts) {
    view = { w: opts.width, h: opts.height };
    el.frame = document.querySelector('.arcade-frame'); el.canvas = el.frame.querySelector('canvas'); el.stage = document.querySelector('.arcade-stage');
    el.hud = make('div', 'wl-hud'); el.stage.insertBefore(el.hud, el.frame);
    ICONS.forEach(function (i) {
      var s = make('span', 'wl-stat', el.hud); s.title = i[1]; s.appendChild(i[2]()).setAttribute('aria-hidden', 'true');
      make('span', 'wl-sr', s).textContent = i[1]; stats[i[0]] = { box: s, val: make('b', '', s) };
    });
    var t = make('span', 'wl-stat', el.hud); make('span', '', t).textContent = 'Steps'; stats.steps = { box: t, val: make('b', '', t) }; stats.par = make('span', '', t);
    el.tip = make('div', 'wl-tip', el.frame);
    el.lost = make('div', 'wl-lost', el.frame); el.lost.setAttribute('role', 'status'); make('span', '', el.lost).textContent = 'This path is lost.';
    [['Rewind', opts.onRewind], ['Restart', opts.onRestart]].forEach(function (q) { var b = make('button', 'wl-btn', el.lost); b.type = 'button'; b.textContent = q[0]; b.tabIndex = -1; b.addEventListener('click', q[1]); });
    el.bar = make('div', 'wl-bar'); el.frame.after(el.bar); el.buttons = {};
    opts.buttons.forEach(function (b) {
      var x = make('button', 'wl-btn', el.bar); x.type = 'button'; x.textContent = b.label; if (b.key) make('kbd', '', x).textContent = b.key;
      if (b.onHold) holdable(x, b.onHold); else x.addEventListener('click', b.onClick);
      el.buttons[b.id] = x;
    });
    el.say = make('div', 'wl-say', el.frame); el.card = make('div', 'wl-card', el.frame); el.live = make('div', 'wl-sr', el.stage); el.live.setAttribute('aria-live', 'polite');
    root.addEventListener('resize', layout); layout();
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

  function hud(s, par) {
    ['hp', 'atk', 'def', 'k', 'm'].forEach(function (n) { if (stats[n].val.textContent !== String(s[n])) stats[n].val.textContent = s[n]; });
    stats.k.box.classList.toggle('wl-none', !s.k); stats.m.box.classList.toggle('wl-none', !s.m);
    stats.steps.val.textContent = s.steps; stats.par.textContent = par ? '/ par ' + par : '';
  }
  function scale() { return view.w / el.canvas.clientWidth; }     // canvas units per CSS pixel
  function title(text) { document.querySelector('.arcade-title').textContent = text; }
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
  // Never blocks anything: it lies over the bottom wall, which every room has.
  function lost(on) {
    if (el.lost.classList.contains('wl-on') === !!on) return; el.lost.classList.toggle('wl-on', !!on);
    Array.prototype.forEach.call(el.lost.querySelectorAll('button'), function (b) { b.tabIndex = on ? 0 : -1; });
  }
  function hush() { clearTimeout(sayTimer); el.say.classList.remove('wl-on'); }
  function announce(text) { el.live.textContent = text; }

  root.UI = { init: init, layout: layout, scale: scale, hud: hud, title: title, theme: theme, enable: enable, say: say, card: card, tip: tip, lost: lost, hush: hush, announce: announce };
})(window);
