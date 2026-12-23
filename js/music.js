/*
 * music.js — plays js/score.js. A timer looks 120 ms ahead and books notes on the audio clock, so the beat never depends
 * on drawing. A tune has five layers (pad, bass, pulse, drums, lead); each joins or leaves over one bar, and only at a bar line.
 *   MUSIC.tune(name, boss)                    'map' | 'crypt' | 'deep' | 'forge' | null
 *   MUSIC.mood({ pulse, drums, lead, lost })  what the room feels like now
 *   MUSIC.resolve()                           the home chord and a rising flourish, then silence
 *   MUSIC.measure(name, boss, layer)          renders 8 bars offline; resolves to { peak, buffer }
 */
(function (root) {
  'use strict';
  var SEMI = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  function hz(n) { var m = /^([A-G][#b]?)(\d)$/.exec(n); return 440 * Math.pow(2, (SEMI[m[1]] - 9) / 12 + (+m[2] - 4)); }
  var LAYERS = ['pad', 'bass', 'pulse', 'drums', 'lead'], ECHO = { pad: 0.35, bass: 0.05, pulse: 0.3, drums: 0.14, lead: 0.42 };

  // ---------------------------------------------------------------- instruments: (ctx, to, pitch, time, length, volume)
  function osc(c, type, f, t, d, cents) { var o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = cents || 0; o.start(t); o.stop(t + d); return o; }
  function swell(c, t, a, hold, r, v) { var g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + Math.max(a, hold)); g.gain.linearRampToValueAtTime(0, t + Math.max(a, hold) + r); return g; }
  function pluck(c, t, d, v) { var g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d); return g; }
  function filt(c, type, f, q) { var l = c.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q || 0.7; return l; }
  function chain() { for (var i = 0; i + 1 < arguments.length; i++) arguments[i].connect(arguments[i + 1]); }
  var PAD = {
    map: function (c, to, f, t, d, v) { var g = swell(c, t, d * 0.25, d * 0.85, d * 0.35, v * 1.25), l = filt(c, 'lowpass', 1100); [-5, 5].forEach(function (n) { chain(osc(c, 'triangle', f, t, d * 1.3, n), l); }); chain(l, g, to); },
    crypt: function (c, to, f, t, d, v) {        // voices without words: two vowels' worth of resonance
      var g = swell(c, t, d * 0.28, d * 0.85, d * 0.4, v * 1.5), a = filt(c, 'bandpass', 420, 2.2), b = filt(c, 'bandpass', 820, 4), e = filt(c, 'lowpass', 330); [-9, 0, 8].forEach(function (n) { var o = osc(c, 'sawtooth', f, t, d * 1.35, n); o.connect(a); o.connect(b); o.connect(e); }); a.frequency.linearRampToValueAtTime(560, t + d); [a, b, e].forEach(function (x) { x.connect(g); }); g.connect(to); },
    deep: function (c, to, f, t, d, v) { var g = swell(c, t, d * 0.3, d * 0.85, d * 0.4, v * 1.1), l = filt(c, 'lowpass', 420, 3); l.frequency.setValueAtTime(420, t); l.frequency.linearRampToValueAtTime(1300, t + d * 0.55); l.frequency.linearRampToValueAtTime(480, t + d * 1.25); chain(osc(c, 'sawtooth', f, t, d * 1.35, -7), l); chain(osc(c, 'triangle', f, t, d * 1.35, 7), l); chain(l, g, to); },
    forge: function (c, to, f, t, d, v) { var g = swell(c, t, d * 0.08, d * 0.8, d * 0.25, v * 0.95), l = filt(c, 'lowpass', 760, 1.2); [-11, 11].forEach(function (n) { chain(osc(c, 'sawtooth', f, t, d * 1.1, n), l); }); chain(l, g, to); }
  };
  var BASS = {
    map: function (c, to, f, t, d, v) { var g = pluck(c, t, d * 1.6, v); chain(osc(c, 'sine', f, t, d * 1.7), g, to); },
    crypt: function (c, to, f, t, d, v) { var g = pluck(c, t, d * 1.3, v * 1.1); chain(osc(c, 'sine', f, t, d * 1.4), g); var o = osc(c, 'triangle', f * 2, t, d * 1.4), q = c.createGain(); q.gain.value = 0.25; chain(o, q, g, to); },
    deep: function (c, to, f, t, d, v) { var g = pluck(c, t, d * 1.2, v), l = filt(c, 'lowpass', 500); chain(osc(c, 'triangle', f, t, d * 1.3), l, g, to); chain(osc(c, 'sine', f, t, d * 1.3), g); },
    forge: function (c, to, f, t, d, v) { var g = pluck(c, t, d * 0.95, v * 0.8), l = filt(c, 'lowpass', 900, 5); l.frequency.setValueAtTime(1300, t); l.frequency.exponentialRampToValueAtTime(240, t + d * 0.8); chain(osc(c, 'sawtooth', f, t, d), l); chain(osc(c, 'square', f, t, d, 6), l); chain(l, g, to); }
  };
  var PULSE = {
    map: function (c, to, f, t, d, v) { chain(osc(c, 'triangle', f, t, d), pluck(c, t, d, v), to); },
    crypt: function (c, to, f, t, d, v) { var l = filt(c, 'lowpass', 1200); chain(osc(c, 'triangle', f, t, d * 1.2), l, pluck(c, t, d * 1.1, v * 1.2), to); },
    deep: function (c, to, f, t, d, v) { var g = pluck(c, t, d * 1.2, v); chain(osc(c, 'sine', f * 2, t, d * 1.3), g, to); },
    forge: function (c, to, f, t, d, v) { var l = filt(c, 'lowpass', 1500, 2); chain(osc(c, 'sawtooth', f, t, d * 0.6), l, pluck(c, t, d * 0.55, v * 0.8), to); }
  };
  var LEAD = {
    map: function (c, to, f, t, d, v) { var g = pluck(c, t, 0.9 + d * 0.3, v * 1.2), l = filt(c, 'lowpass', 3200); l.frequency.setValueAtTime(3200, t); l.frequency.exponentialRampToValueAtTime(700, t + 0.5); chain(osc(c, 'triangle', f, t, 1.6 + d * 0.3), l, g, to); chain(osc(c, 'sawtooth', f, t, 0.08), pluck(c, t, 0.06, v * 0.5), to); },
    crypt: function (c, to, f, t, d, v) { [[1, 1, 2.4], [2.76, 0.32, 1.1], [5.4, 0.14, 0.5]].forEach(function (p) { chain(osc(c, 'sine', f * p[0], t, p[2] + 0.1), pluck(c, t, p[2], v * p[1] * 1.15), to); }); },
    deep: function (c, to, f, t, d, v) { [[1, 1, 1.5], [3.01, 0.22, 0.7], [2, 0.18, 1.1]].forEach(function (p) { chain(osc(c, 'sine', f * p[0], t, p[2] + 0.1), pluck(c, t, p[2], v * p[1] * 1.1), to); }); },
    forge: function (c, to, f, t, d, v) { var g = swell(c, t, 0.035, d * 0.82, 0.09, v * 0.62), l = filt(c, 'lowpass', 700, 1.4); l.frequency.setValueAtTime(650, t); l.frequency.linearRampToValueAtTime(2700, t + 0.09); l.frequency.linearRampToValueAtTime(1500, t + Math.max(0.12, d)); [-7, 7].forEach(function (n) { chain(osc(c, 'sawtooth', f, t, d + 0.2, n), l); }); chain(l, g, to); }
  };
  function thump(c, to, t, f, d, v) { var o = c.createOscillator(), g = pluck(c, t, d, v); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.45, t + d * 0.6); o.start(t); o.stop(t + d + 0.02); chain(o, g, to); }
  function brush(c, to, t, f, d, v, type) { var s = c.createBufferSource(), l = filt(c, type || 'highpass', f, 0.8), g = pluck(c, t, d, v); s.buffer = root.SOUND.noise(c); s.start(t, Math.random() * 2); s.stop(t + d + 0.02); chain(s, l, g, to); }
  function anvil(c, to, t, v) { [1, 1.47, 2.09, 2.56, 3.9].forEach(function (m, i) { chain(osc(c, i ? 'sine' : 'triangle', 587 * m, t, 0.7), pluck(c, t, 0.5 / (1 + i * 0.4), v / (1 + i * 0.6)), to); }); brush(c, to, t, 4000, 0.03, v * 0.7); }
  var DRUMS = {        // e: which eighth of the bar
    map: function () {},
    crypt: function (c, to, t, e, v) { if (e === 0 || e === 4) thump(c, to, t, 76, 0.34, v * 1.5); if (e === 1 || e === 5) thump(c, to, t, 62, 0.28, v * 0.95); },
    deep: function (c, to, t, e, v) { if (e === 0 || e === 5) thump(c, to, t, 84, 0.3, v * 1.25); if (e === 4) brush(c, to, t, 1500, 0.16, v * 0.32, 'bandpass'); if (e & 1) brush(c, to, t, 6500, 0.05, v * 0.13); },
    forge: function (c, to, t, e, v) { if (e === 0 || e === 3 || e === 6) thump(c, to, t, 98, 0.2, v * 1.25); if (e === 2 || e === 6) anvil(c, to, t, v * 0.24); brush(c, to, t, 7500, 0.035, v * (e & 1 ? 0.09 : 0.15)); }
  };
  var LEVEL = { map: { pad: 0.032, bass: 0.15, pulse: 0.04, drums: 0, lead: 0.2 }, crypt: { pad: 0.032, bass: 0.18, pulse: 0.15, drums: 0.27, lead: 0.17 }, deep: { pad: 0.036, bass: 0.14, pulse: 0.13, drums: 0.26, lead: 0.19 }, forge: { pad: 0.034, bass: 0.14, pulse: 0.2, drums: 0.25, lead: 0.13 } };

  // ---------------------------------------------------------------- one tune being played
  function Player(desk, name, boss, at) {
    var c = this.c = desk.ctx, S = this.score = root.SCORE[name], me = this; this.name = name; this.boss = !!boss; this.beat = 60 / (boss ? S.bossBpm : S.bpm); this.bar = this.beat * 4; this.tick = 0; this.at = at; this.log = []; this.voice = LEVEL[name];
    this.chords = S.chords.map(function (x) { return x.split(' ').map(hz); }); this.lead = S.lead.map(function (b) { var e = 0; return b.split(' ').map(function (x) { var p = x.split(':'), n = { e: e, f: hz(p[0]), d: +p[1] }; e += n.d * 2; return n; }); });
    this.bus = c.createGain(); this.bus.gain.setValueAtTime(0, Math.max(0, at - 0.02)); this.bus.gain.linearRampToValueAtTime(1, at + 0.5); this.bus.connect(desk.duck); this.verb = root.SOUND.wet(desk, name, 'music');
    this.send = c.createGain(); this.send.connect(this.verb); this.sent = c.createGain(); this.sent.gain.setValueAtTime(0, Math.max(0, at - 0.02)); this.sent.gain.linearRampToValueAtTime(1, at + 0.5); this.sent.connect(this.send);
    this.veil = filt(c, 'lowpass', 9000, 0.5); this.gain = {}; this.on = {}; this.quietAt = {};
    LAYERS.forEach(function (n) { var g = me.gain[n] = c.createGain(), w = c.createGain(); g.gain.value = 0; w.gain.value = ECHO[n]; me.on[n] = false; me.quietAt[n] = 0; if (n === 'pad') chain(g, me.veil, me.bus); else g.connect(me.bus); chain(g, w, me.sent); });
    if (name === 'deep') { var dl = c.createDelay(1), fb = c.createGain(), dg = c.createGain(); dl.delayTime.value = this.beat * 0.75; fb.gain.value = 0.36; dg.gain.value = 0.4; chain(this.gain.lead, dl, dg, this.bus); chain(dl, fb, dl); }
    this.want = { pulse: false, drums: false, lead: false, lost: false }; this.sangAt = -1;
  }
  Player.prototype.wish = function (n, bar) {        // should this layer sound from this bar on?
    var w = this.want; if (n === 'pad') return true; if (w.lost) return false; if (n === 'bass') return true; if (this.name === 'map') return n === 'lead' && Math.floor(bar / 8) % 2 === 0; if (this.boss) return true;
    if (n !== 'lead') return w[n]; if (!w.lead) { this.sangAt = -1; return false; } if (this.sangAt < 0) this.sangAt = bar; return Math.floor((bar - this.sangAt) / 8) % 2 === 0;      // sings for eight bars, rests for eight
  };
  Player.prototype.step = function () {
    var c = this.c, me = this, t = this.at, e = this.tick % 8, bar = Math.floor(this.tick / 8), b = bar % 8, half = this.beat / 2, ch = this.chords[b], v = this.voice, nm = this.name;
    if (e === 0) {
      LAYERS.forEach(function (n) { var on = me.wish(n, bar); if (on === me.on[n]) return; var g = me.gain[n].gain, first = bar === 0 && (n === 'pad' || n === 'bass' || me.boss); g.cancelScheduledValues(t); g.setValueAtTime(on ? 0 : 1, t); g.linearRampToValueAtTime(on ? 1 : 0, t + (first ? 0.05 : me.bar)); me.on[n] = on; if (!on) me.quietAt[n] = t + me.bar; me.log.push({ layer: n, on: on, bar: bar, at: t }); });
      var lost = this.want.lost; if (lost !== this.veiled) { if (this.veiled !== undefined || lost) { this.veil.frequency.cancelScheduledValues(t); this.veil.frequency.setValueAtTime(lost ? 9000 : 380, t); this.veil.frequency.exponentialRampToValueAtTime(lost ? 380 : 9000, t + this.bar); } this.veiled = lost; }
      ch.forEach(function (f, i) { PAD[nm](c, me.gain.pad, f, t, me.bar, v.pad * (i ? 0.9 : 1)); });
    }
    function live(n) { return me.on[n] || t < me.quietAt[n]; }
    if (live('bass') && this.score.bass[e] === 'x') BASS[nm](c, this.gain.bass, ch[0] / 2, t, half * (this.score.bass.indexOf('x', e + 1) < 0 ? 8 - e : this.score.bass.indexOf('x', e + 1) - e), v.bass);
    if (live('pulse') && v.pulse) PULSE[nm](c, this.gain.pulse, ch[[0, 1, 2, 1, 0, 2, 1, 2][e]] * 2, t, half, v.pulse * (e % 4 ? 0.8 : 1.1));
    if (live('drums') && v.drums) { DRUMS[nm](c, this.gain.drums, t, e, v.drums); if (this.boss && (e === 0 || e === 3 || e === 6)) thump(c, this.gain.drums, t, e === 0 ? 130 : e === 3 ? 164 : 110, 0.36, v.drums * 0.95); }      // toms on beats 1, 2.5 and 4
    if (live('lead')) this.lead[b].forEach(function (n) { if (n.e === e) LEAD[nm](c, me.gain.lead, n.f, t, n.d * me.beat, v.lead); });
    this.tick++; this.at += half;
  };
  Player.prototype.stop = function (s) { var t = this.c.currentTime, me = this; [this.bus, this.sent].forEach(function (g) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + s); }); this.done = true; setTimeout(function () { me.bus.disconnect(); me.send.disconnect(); }, (s + 4) * 1000); };
  function flourish(c, to, verb, P, t) {
    var g = c.createGain(), w = c.createGain(); g.connect(to); w.gain.value = 0.5; g.connect(w); w.connect(verb); var home = P.chords[0], v = P.voice, s = P.beat / 4;
    home.concat(home[0] * 2).forEach(function (f) { PAD[P.name](c, g, f, t, 2.6, v.pad * 1.25); }); BASS[P.name](c, g, home[0] / 2, t, 2.4, v.bass);
    [home[0] * 2, home[1] * 2, home[2] * 2, home[0] * 4, home[1] * 4, home[2] * 4, home[0] * 8].forEach(function (f, i) { LEAD[P.name](c, g, f, t + i * s, i === 6 ? 1.4 : s * 1.6, v.lead * (0.6 + i * 0.07)); }); return g;
  }

  // ---------------------------------------------------------------- the game's side
  var desk = null, now = null, next = null, mood = { pulse: false, drums: false, lead: false, lost: false };
  function begin() { if (!desk || !next) return; var gap = now && !now.done ? 0.35 : 0.05; if (now && !now.done) now.stop(0.6); now = next.name ? new Player(desk, next.name, next.boss, desk.ctx.currentTime + gap) : null; if (now) now.want = mood; next = null; }
  function tune(name, boss) { if (next ? next.name === name && next.boss === !!boss : now && !now.done && now.name === name && now.boss === !!boss) return; next = { name: name, boss: !!boss }; begin(); }
  function setMood(m) { mood = { pulse: !!m.pulse, drums: !!m.drums, lead: !!m.lead, lost: !!m.lost }; if (now) now.want = mood; }
  function resolve() { if (!now || now.done) return; var t = desk.ctx.currentTime, P = now; P.stop(0.3); flourish(desk.ctx, desk.duck, P.verb, P, t + 0.08); }
  function look() { if (!desk) return; root.SOUND.tend(); if (!now || now.done || desk.ctx.state !== 'running') return; var t = desk.ctx.currentTime; if (now.at < t - 0.2) { var skip = Math.ceil((t - now.at) / (now.beat / 2)); now.at += skip * now.beat / 2; now.tick += skip; while (now.tick % 8) { now.tick++; now.at += now.beat / 2; } }      // after a stall, come back in on a bar line
    while (now.at < t + 0.12) now.step(); }
  function start(d) { desk = d; begin(); setInterval(look, 25); }

  function measure(name, boss, layer, opts) {
    opts = opts || {}; var C = root.OfflineAudioContext || root.webkitOfflineAudioContext, S = root.SCORE[name], bar = 240 / (boss ? S.bossBpm : S.bpm), bars = opts.bars || 9, ctx = new C(2, Math.ceil(44100 * (bar * bars + 2.5 + (opts.end ? 3 : 0))), 44100), d = root.SOUND.build(ctx); d.music.gain.value = root.SOUND.curve(opts.level === undefined ? 10 : opts.level);
    var P = new Player(d, name, boss, 0.05), plan = opts.plan || { 0: { pulse: true, drums: true, lead: true, lost: false } }; if (layer) LAYERS.forEach(function (n) { if (n !== layer) { P.gain[n].disconnect(); } });
    for (var i = 0; i < bars * 8; i++) { if (i % 8 === 0 && plan[i / 8]) P.want = plan[i / 8]; P.step(); }
    if (opts.raw) { d.squash.ratio.value = 1; d.squash.threshold.value = 0; } if (opts.busy) opts.busy(d, bar);
    if (opts.end) { P.bus.gain.setValueAtTime(1, P.at); P.bus.gain.linearRampToValueAtTime(0, P.at + 0.3); flourish(ctx, d.duck, P.verb, P, P.at + 0.08); }
    return ctx.startRendering().then(function (b) { return { peak: root.SOUND.peak(b), buffer: b, log: P.log, bar: bar }; });
  }
  root.MUSIC = { start: start, tune: tune, mood: setMood, resolve: resolve, measure: measure, LAYERS: LAYERS, playing: function () { return now && !now.done ? { name: now.name, boss: now.boss, on: now.on, log: now.log, bar: now.bar, tick: now.tick, at: now.at } : null; } };
})(window);
