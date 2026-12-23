/*
 * sound.js — the mixing desk, the effects and the ambience, all made with Web Audio: no audio files. Defines the global SOUND.
 *   music, ambience and effects each have a gain → compressor → master → speakers. One reverb, with a room for each world.
 *   SOUND.wake()          start, on the first key or pointer press         SOUND.play(name, n)   one effect; see FX below
 *   SOUND.place(world)    'crypt' | 'deep' | 'forge' | null                SOUND.near = 0..1     how close running water is
 *   SOUND.levels({ music, ambience, effects })  0..10 each                 SOUND.frame(paused)   every frame: mute and pause
 *   SOUND.measure(name)   renders an effect offline and resolves to its peak
 */
(function (root) {
  'use strict';
  var desk = null, level = { music: 7, ambience: 6, effects: 8 }, ROOM = { map: 1.2, crypt: 2.2, deep: 1.6, forge: 0.9 }, noises = {};
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function curve(v) { return Math.pow(v / 10, 1.6) * 1.5; }

  // ---------------------------------------------------------------- the desk. The same one serves the game and the offline tests
  function build(ctx) {
    var d = { ctx: ctx }, c = d.squash = ctx.createDynamicsCompressor(); c.threshold.value = -16; c.knee.value = 12; c.ratio.value = 5; c.attack.value = 0.004; c.release.value = 0.18;
    d.master = ctx.createGain(); d.master.gain.value = 0.82; c.connect(d.master); d.master.connect(ctx.destination);
    ['music', 'ambience', 'effects'].forEach(function (n) { d[n] = ctx.createGain(); d[n].gain.value = curve(level[n]); d[n].connect(c); });
    d.duck = ctx.createGain(); d.duck.connect(d.music);            // music goes in here, so that a pause can turn it down
    d.verbs = {}; return d;
  }
  // A reverb is a burst of noise dying away. wet(desk, place, 'music' | 'ambience' | 'effects') is where to send sound to be echoed.
  function wet(d, place, bus) {
    var k = place + bus; if (d.verbs[k]) return d.verbs[k];
    var ctx = d.ctx, len = Math.floor(ctx.sampleRate * ROOM[place]), b = ctx.createBuffer(2, len, ctx.sampleRate), low = place === 'deep' ? 0.35 : place === 'crypt' ? 0.5 : 0.7;
    for (var ch = 0; ch < 2; ch++) { var x = b.getChannelData(ch), y = 0; for (var i = 0; i < len; i++) { var u = i / len; y += ((Math.random() * 2 - 1) - y) * low; x[i] = y * Math.pow(1 - u, 2.6) * (i < 200 ? i / 200 : 1); } }
    var v = ctx.createConvolver(); v.buffer = b; v.connect(bus === 'music' ? d.duck : d[bus]); return (d.verbs[k] = v);
  }
  function noise(ctx, brown) {
    var k = (brown ? 'b' : 'w') + ctx.sampleRate; if (noises[k]) return noises[k];
    var n = ctx.sampleRate * 3, b = ctx.createBuffer(1, n, ctx.sampleRate), x = b.getChannelData(0), y = 0, i; for (i = 0; i < n; i++) { var w = Math.random() * 2 - 1; if (brown) { y = (y + 0.03 * w) / 1.03; x[i] = y * 4; } else x[i] = w; }
    for (i = 0; i < 2000; i++) x[i] = x[i] * i / 2000 + x[n - 2000 + i] * (1 - i / 2000); return (noises[k] = b);      // so that the loop has no seam
  }

  // ---------------------------------------------------------------- three kinds of sound: a tone, a hiss, and struck metal
  function env(g, t, a, d, v) { g.setValueAtTime(0.0001, t); g.exponentialRampToValueAtTime(Math.max(0.0002, v), t + a); g.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function out(o, g) { g.connect(o.to); if (o.wet && o.verb) { var s = o.ctx.createGain(); s.gain.value = o.wet; g.connect(s); s.connect(o.verb); } }
  function tone(o, t, f, d, v, q) {          // q: { type, to: end pitch, a: attack, bend: seconds for the slide }
    q = q || {}; var s = o.ctx.createOscillator(), g = o.ctx.createGain(); s.type = q.type || 'sine'; f *= o.p; s.frequency.setValueAtTime(f, t); if (q.to) s.frequency.exponentialRampToValueAtTime(q.to * o.p, t + (q.bend || d));
    env(g.gain, t, q.a || 0.004, d, v); s.connect(g); out(o, g); s.start(t); s.stop(t + (q.a || 0.004) + d + 0.03);
  }
  function hiss(o, t, f, d, v, q) {          // q: { type: filter, q, to, a, brown }
    q = q || {}; var s = o.ctx.createBufferSource(), l = o.ctx.createBiquadFilter(), g = o.ctx.createGain(); s.buffer = noise(o.ctx, q.brown); l.type = q.type || 'bandpass'; l.Q.value = q.q || 1; l.frequency.setValueAtTime(f * o.p, t); if (q.to) l.frequency.exponentialRampToValueAtTime(q.to * o.p, t + d);
    env(g.gain, t, q.a || 0.003, d, v); s.connect(l); l.connect(g); out(o, g); s.start(t, Math.random() * 2); s.stop(t + (q.a || 0.003) + d + 0.03);
  }
  function metal(o, t, f, d, v, parts) { (parts || [1, 1.48, 2.09, 2.67, 3.4]).forEach(function (m, i) { tone(o, t, f * m, d / (1 + i * 0.5), v / (1 + i * 0.7), { type: i ? 'sine' : 'triangle', a: 0.002 }); }); }

  // ---------------------------------------------------------------- the effects
  var FX = {
    stone: function (o, t) { hiss(o, t, 520, 0.05, 0.16, { type: 'lowpass' }); tone(o, t, 105, 0.05, 0.12, { to: 60 }); },
    wet: function (o, t) { hiss(o, t, 1100, 0.07, 0.1, { to: 500, q: 1.4 }); tone(o, t, 420, 0.05, 0.035, { to: 760 }); },
    iron: function (o, t) { metal(o, t, 310, 0.06, 0.035, [1, 2.3, 3.9]); hiss(o, t, 700, 0.04, 0.12, { type: 'lowpass' }); },
    crust: function (o, t) { hiss(o, t, 1800, 0.04, 0.12); hiss(o, t + 0.03, 900, 0.06, 0.1); },
    key: function (o, t) { [880, 1318, 1760].forEach(function (f, i) { tone(o, t + i * 0.055, f, 0.16, 0.13, { type: 'triangle' }); }); metal(o, t, 2600, 0.12, 0.03); },
    moonkey: function (o, t) { [784, 1175, 1568, 2349].forEach(function (f, i) { tone(o, t + i * 0.06, f, 0.34, 0.09); }); },
    potion: function (o, t) { [330, 440, 554, 659].forEach(function (f, i) { tone(o, t + i * 0.07, f, 0.14, 0.13, { to: f * 1.3 }); }); hiss(o, t, 900, 0.25, 0.05, { to: 2400, q: 3 }); },
    whetstone: function (o, t) { hiss(o, t, 3200, 0.16, 0.13, { to: 5600, q: 2.5, a: 0.03 }); hiss(o, t + 0.17, 3600, 0.2, 0.14, { to: 6800, q: 2.5, a: 0.03 }); tone(o, t + 0.34, 1568, 0.3, 0.1, { type: 'triangle' }); },
    shield: function (o, t) { metal(o, t, 392, 0.34, 0.12); tone(o, t + 0.09, 587, 0.26, 0.12, { type: 'triangle' }); },
    relic: function (o, t) { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(o, t + i * 0.09, f, 0.7, 0.1, { type: 'triangle' }); tone(o, t + i * 0.09, f * 2, 0.5, 0.03); }); },
    door: function (o, t) { metal(o, t, 1900, 0.05, 0.08); hiss(o, t + 0.05, 260, 0.26, 0.3, { type: 'lowpass', a: 0.05 }); tone(o, t + 0.06, 88, 0.2, 0.09, { type: 'sawtooth', to: 124, a: 0.03 }); tone(o, t + 0.26, 70, 0.14, 0.3, { to: 42 }); },
    moondoor: function (o, t) { FX.door(o, t); [1175, 1568, 2093].forEach(function (f, i) { tone(o, t + 0.08 + i * 0.07, f, 0.5, 0.05); }); },
    hit: function (o, t, n) { var f = [1, 1.16, 0.88][n % 3]; hiss(o, t, 2400 * f, 0.09, 0.26, { to: 700, q: 0.8 }); metal(o, t, 640 * f, 0.13, 0.1, [1, 1.7, 2.6, 4.1]); tone(o, t, 170 * f, 0.09, 0.3, { to: 70 }); },
    back: function (o, t) { tone(o, t, 150, 0.14, 0.34, { to: 52 }); hiss(o, t, 700, 0.1, 0.24, { type: 'lowpass' }); tone(o, t, 230, 0.1, 0.06, { type: 'square', to: 110 }); },
    stare: function (o, t) { tone(o, t, 1500, 0.24, 0.07, { type: 'sawtooth', to: 220 }); hiss(o, t, 3000, 0.2, 0.09, { to: 800, q: 2 }); tone(o, t + 0.03, 140, 0.14, 0.22, { to: 60 }); },
    crypt1: function (o, t) { for (var i = 0; i < 7; i++) { hiss(o, t + i * i * 0.011, rnd(1500, 2900), 0.035, 0.24, { q: 5 }); tone(o, t + i * i * 0.011, rnd(620, 1150), 0.045, 0.1, { type: 'triangle' }); } },
    crypt2: function (o, t) { metal(o, t, 210, 0.4, 0.15); metal(o, t + 0.12, 280, 0.3, 0.1); hiss(o, t, 300, 0.24, 0.32, { type: 'lowpass' }); tone(o, t + 0.05, 72, 0.24, 0.3, { to: 38 }); },
    crypt3: function (o, t) { tone(o, t, 620, 0.6, 0.12, { to: 150 }); tone(o, t, 632, 0.6, 0.1, { to: 158 }); hiss(o, t, 1400, 0.55, 0.12, { to: 300, q: 2 }); },
    deep1: function (o, t) { hiss(o, t, 1700, 0.05, 0.3, { q: 2 }); hiss(o, t + 0.05, 2300, 0.05, 0.22, { q: 3 }); tone(o, t + 0.04, 300, 0.18, 0.18, { to: 85, type: 'triangle' }); },
    deep2: function (o, t) { metal(o, t, 165, 0.7, 0.16, [1, 1.5, 2.4, 3.1]); for (var i = 0; i < 6; i++) tone(o, t + 0.12 + i * 0.06, rnd(280, 520), 0.06, 0.09, { to: 900 }); },
    deep3: function (o, t) { [1, 1.5, 2.02, 2.7].forEach(function (m, i) { tone(o, t + i * 0.03, 980 * m, 0.4, 0.08, { to: 420 * m }); }); hiss(o, t, 4200, 0.16, 0.18, { q: 1.5 }); },
    forge1: function (o, t) { tone(o, t, 900, 0.2, 0.09, { type: 'square', to: 300 }); hiss(o, t, 1800, 0.36, 0.22, { to: 400, q: 0.8 }); },
    forge2: function (o, t) { hiss(o, t, 260, 0.45, 0.5, { type: 'lowpass', brown: true }); for (var i = 0; i < 5; i++) tone(o, t + i * 0.06, rnd(70, 130), 0.1, 0.22, { to: 40 }); },
    forge3: function (o, t) { FX.deep3(o, t); hiss(o, t, 900, 0.4, 0.2, { to: 300 }); },
    cryptB: function (o, t) { tone(o, t, 98, 1.5, 0.3, { type: 'triangle', to: 36 }); hiss(o, t, 500, 1.2, 0.3, { type: 'lowpass', to: 90 }); for (var i = 0; i < 12; i++) hiss(o, t + 0.1 + i * 0.075, rnd(1200, 2600), 0.05, 0.16, { q: 4 }); },
    deepB: function (o, t) { metal(o, t, 82, 1.6, 0.26, [1, 1.5, 2.4, 3.1]); hiss(o, t + 0.1, 700, 1.4, 0.26, { to: 160 }); for (var i = 0; i < 12; i++) tone(o, t + 0.2 + i * 0.08, rnd(200, 520), 0.08, 0.07, { to: 900 }); },
    forgeB: function (o, t) { hiss(o, t, 420, 1.6, 0.7, { type: 'lowpass', brown: true, to: 70 }); metal(o, t + 0.1, 130, 1, 0.16); tone(o, t, 80, 1.3, 0.34, { to: 28 }); },
    bosshurt: function (o, t) { FX.hit(o, t, 2); tone(o, t, 116, 0.26, 0.24, { type: 'sawtooth', to: 62 }); },
    ward: function (o, t) { [2093, 1568, 1175, 784].forEach(function (f, i) { tone(o, t + i * 0.045, f, 0.5, 0.1, { type: 'triangle' }); }); hiss(o, t, 5200, 0.3, 0.2, { to: 1800, q: 1.2 }); tone(o, t + 0.1, 110, 0.5, 0.24, { to: 44 }); },
    lever: function (o, t) { hiss(o, t, 900, 0.05, 0.26, { q: 2 }); metal(o, t + 0.09, 420, 0.14, 0.09); tone(o, t + 0.12, 120, 0.12, 0.26, { to: 62 }); },
    sweep: function (o, t) { hiss(o, t, 500, 0.5, 0.26, { to: 1700, q: 0.9, a: 0.12 }); },
    crack: function (o, t) { for (var i = 0; i < 4; i++) hiss(o, t + i * 0.035, rnd(700, 2200), 0.05, 0.22, { q: 2 }); hiss(o, t + 0.1, 240, 0.4, 0.28, { type: 'lowpass', brown: true }); },
    bell: function (o, t) { [1, 2, 2.4, 3, 4.2, 5.4].forEach(function (m, i) { tone(o, t, 262 * m, 2.4 / (1 + i * 0.5), 0.17 / (1 + i * 0.6)); }); hiss(o, t, 3000, 0.03, 0.14); },
    refused: function (o, t) { tone(o, t, 96, 0.09, 0.3, { to: 58 }); hiss(o, t, 300, 0.05, 0.16, { type: 'lowpass' }); },
    undo: function (o, t) { tone(o, t, 420, 0.09, 0.09, { type: 'triangle', to: 300 }); hiss(o, t, 1600, 0.09, 0.045, { to: 700, a: 0.04 }); },
    lost: function (o, t) { [330, 294, 247, 208].forEach(function (f, i) { tone(o, t + i * 0.2, f, 0.55, 0.11, { type: 'triangle' }); }); },
    star: function (o, t, n) { var f = 659 * Math.pow(2, [0, 4, 7][n || 0] / 12); tone(o, t, f, 0.4, 0.15, { type: 'triangle' }); tone(o, t + 0.05, f * 2, 0.5, 0.08); },
    move: function (o, t) { tone(o, t, 540, 0.035, 0.05, { type: 'triangle' }); },
    select: function (o, t) { tone(o, t, 440, 0.06, 0.1, { type: 'triangle' }); tone(o, t + 0.05, 660, 0.1, 0.1, { type: 'triangle' }); }
  };
  var ECHO = { stone: 0.12, wet: 0.14, iron: 0.12, move: 0, select: 0.08, refused: 0.06, relic: 0.5, bell: 0.55, ward: 0.45, star: 0.35 };
  function put(d, name, n, t, place) { FX[name]({ ctx: d.ctx, to: d.effects, verb: wet(d, place || 'crypt', 'effects'), wet: ECHO[name] === undefined ? 0.24 : ECHO[name], p: rnd(0.96, 1.04) }, t, n || 0); }
  var last = {};
  function play(name, n) { if (!desk || !FX[name] || !level.effects || root.Arcade.sfx.isMuted()) return; var t = desk.ctx.currentTime; if (last[name] !== undefined && t - last[name] < 0.03) return; last[name] = t; put(desk, name, n, t + 0.005, here || 'map'); }

  // ---------------------------------------------------------------- ambience: beds that never stop, and small things at odd times
  var here = null, bed = null;
  function hum(d, brown, type, f, q, v) { var s = d.ctx.createBufferSource(), l = d.ctx.createBiquadFilter(), g = d.ctx.createGain(); s.buffer = noise(d.ctx, brown); s.loop = true; l.type = type; l.frequency.value = f; l.Q.value = q; g.gain.value = v; s.connect(l); l.connect(g); s.start(); return { src: s, filter: l, gain: g }; }
  var BED = {
    crypt: { beds: function (d) { return [hum(d, true, 'bandpass', 240, 1.1, 0.34)]; },
      stir: function (b, t) { b[0].filter.frequency.setTargetAtTime(rnd(150, 380), t, 1.6); b[0].gain.gain.setTargetAtTime(rnd(0.14, 0.42), t, 1.8); },
      odd: [[2, 7, function (o, t) { var f = rnd(900, 1700); tone(o, t, f, 0.12, 0.07, { to: f * 0.7 }); if (Math.random() < 0.4) tone(o, t + 0.16, f * 0.8, 0.1, 0.035, { to: f * 0.5 }); }],
        [18, 44, function (o, t) { for (var i = 0; i < 6; i++) metal(o, t + i * rnd(0.05, 0.1), rnd(900, 1700), 0.12, 0.022); }]] },
    deep: { beds: function (d) { return [hum(d, true, 'lowpass', 420, 0.6, 0.26), hum(d, false, 'bandpass', 900, 0.8, 0.012)]; },
      stir: function (b, t) { b[0].filter.frequency.setTargetAtTime(rnd(300, 600), t, 1.4); b[1].filter.frequency.setTargetAtTime(rnd(700, 1200), t, 0.9); },
      odd: [[1.2, 4.5, function (o, t) { for (var i = 0, n = 2 + Math.random() * 4; i < n; i++) { var f = rnd(300, 700); tone(o, t + i * rnd(0.05, 0.12), f, 0.06, 0.04, { to: f * 1.9 }); } }],
        [22, 50, function (o, t) { var f = rnd(58, 76); tone(o, t, f, 3.2, 0.13, { type: 'triangle', to: f * 0.72, a: 1.2 }); tone(o, t + 0.3, f * 1.51, 2.6, 0.05, { to: f, a: 1.4 }); }]] },
    forge: { beds: function (d) { return [hum(d, true, 'lowpass', 130, 0.8, 0.55)]; },
      stir: function (b, t) { b[0].filter.frequency.setTargetAtTime(rnd(95, 190), t, 1.2); b[0].gain.gain.setTargetAtTime(rnd(0.36, 0.62), t, 1.4); },
      odd: [[0.12, 0.9, function (o, t) { hiss(o, t, rnd(1400, 4200), rnd(0.008, 0.03), rnd(0.03, 0.1), { q: 3 }); }],
        [6, 15, function (o, t) { var f = rnd(500, 640), n = Math.random() < 0.5 ? 2 : 3; for (var i = 0; i < n; i++) metal(o, t + i * rnd(0.52, 0.6), f, 0.4, 0.022); }]] }
  };
  function place(world) {
    here = world; if (!desk || (bed && bed.name === world)) return; var t = desk.ctx.currentTime;
    if (bed) { var old = bed; bed = null; old.gain.gain.cancelScheduledValues(t); old.gain.gain.setTargetAtTime(0, t, 0.4); setTimeout(function () { old.beds.forEach(function (b) { b.src.stop(); }); old.gain.disconnect(); }, 2600); }
    if (!world) return; var q = BED[world], g = desk.ctx.createGain(); g.gain.value = 0; g.connect(desk.ambience); g.gain.setTargetAtTime(1, t, 0.8);
    bed = { name: world, gain: g, beds: q.beds(desk), next: q.odd.map(function (o) { return t + rnd(o[0], o[1]); }), stir: t + 1 }; bed.beds.forEach(function (b) { b.gain.connect(g); });
  }
  function tend() {        // called by the music's timer
    if (!desk || !bed) return; var t = desk.ctx.currentTime, q = BED[bed.name], o = { ctx: desk.ctx, to: bed.gain, verb: wet(desk, bed.name, 'ambience'), wet: 0.6, p: 1 };
    if (t > bed.stir) { q.stir(bed.beds, t); bed.stir = t + rnd(1.5, 4); }
    if (bed.name === 'deep') bed.beds[1].gain.gain.setTargetAtTime(0.012 + 0.075 * SOUND.near * SOUND.near, t, 0.25);
    q.odd.forEach(function (w, i) { if (t < bed.next[i]) return; if (t - bed.next[i] < 1 && level.ambience) w[2](o, t + 0.02); bed.next[i] = t + rnd(w[0], w[1]); });
  }

  // ---------------------------------------------------------------- switches
  function wake() {
    if (desk) { if (desk.ctx.state === 'suspended' && !document.hidden) desk.ctx.resume(); return; }
    var ctx = root.Arcade.sfx.context(); if (!ctx) return; desk = build(ctx); desk.master.gain.value = 0; if (here) place(here); if (root.MUSIC) root.MUSIC.start(desk);
  }
  function levels(v) { ['music', 'ambience', 'effects'].forEach(function (n) { if (v[n] === undefined) return; level[n] = v[n]; if (desk) desk[n].gain.setTargetAtTime(curve(v[n]), desk.ctx.currentTime, 0.03); }); }
  var loud = null, ducked = null;
  function ramp(p, v, s) { var t = desk.ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + s); }
  function frame(paused) {
    if (!desk) return; var on = !root.Arcade.sfx.isMuted() && !document.hidden; if (on !== loud) { loud = on; ramp(desk.master.gain, on ? 0.82 : 0, 0.1); }
    if (!!paused !== ducked) { ducked = !!paused; ramp(desk.duck.gain, ducked ? 0.35 : 1, 0.25); }
  }
  // A hidden tab draws no frames, so this one is told directly: fade out, then stop the clock until it is seen again.
  document.addEventListener('visibilitychange', function () { if (!desk) return; if (document.hidden) { frame(ducked); setTimeout(function () { if (document.hidden && desk.ctx.suspend) desk.ctx.suspend(); }, 160); } else { desk.ctx.resume(); frame(ducked); } });

  function measure(name, n) {
    var C = root.OfflineAudioContext || root.webkitOfflineAudioContext, ctx = new C(2, 44100 * 3, 44100), d = build(ctx); d.effects.gain.value = curve(10); put(d, name, n, 0.01, 'crypt');
    return ctx.startRendering().then(function (b) { return peak(b); });
  }
  function peak(b) { var m = 0; for (var c = 0; c < b.numberOfChannels; c++) { var x = b.getChannelData(c); for (var i = 0; i < x.length; i++) { var v = Math.abs(x[i]); if (v > m) m = v; } } return m; }

  var SOUND = root.SOUND = { wake: wake, play: play, place: place, near: 0, tend: tend, levels: levels, frame: frame, measure: measure, put: put, peak: peak, build: build, wet: wet, noise: noise, curve: curve, names: Object.keys(FX), desk: function () { return desk; } };
})(window);
