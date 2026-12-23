/*
 * art.js — every picture in Warrior Legends, drawn in code. Prototype: sprites, tiles and light for 3 worlds.
 * Art pixels: a tile is 32x32, a room is 480x352, shown at 2x with smoothing off.
 */
(function (root) {
'use strict';
var T = 32;
function hex(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
function ramp() { return [].slice.call(arguments).map(hex); }         // dark → light, 5 steps
var R = {
  steel: ramp('#232a3d', '#465069', '#75829b', '#aebccd', '#eef6fb'), brass: ramp('#4a2a1c', '#8a5426', '#c98a35', '#f0c25e', '#fff0b0'),
  teal: ramp('#0c2b38', '#13505a', '#1f8580', '#45c2ab', '#a5f2d3'), bone: ramp('#40364a', '#7a6c74', '#b8a99c', '#e4dac2', '#fffbe8'),
  skin: ramp('#5a2c34', '#9a5548', '#d08a66', '#efb98d', '#ffe0ba'), leather: ramp('#23151a', '#45282a', '#6f4334', '#9c6845', '#c8946a'),
  iron: ramp('#14141f', '#2a2b3a', '#45485a', '#6d7285', '#a4abba'), ghost: ramp('#1d2c5c', '#3560a0', '#5f9ed6', '#a5daf2', '#f0fdff'),
  crab: ramp('#3a1430', '#7a2444', '#b8414a', '#e5795a', '#ffc08a'), moss: ramp('#122a24', '#20493a', '#3c7449', '#74a552', '#c0d675'),
  ember: ramp('#5c1020', '#a82a20', '#e85c20', '#ffa632', '#fff0a0'), slag: ramp('#17121b', '#2f2630', '#4d3e47', '#76616a', '#a89398'),
  violet: ramp('#24143f', '#47286f', '#7442a3', '#ab74d6', '#e6c2ff'), red: ramp('#4a0f22', '#8a1c30', '#cc3440', '#f26a5c', '#ffc0a0'),
  wood: ramp('#24141a', '#472a25', '#6f4630', '#9a6a42', '#c69a62')
};
var L = (function () { var v = [-0.52, -0.68, 0.52], m = Math.hypot(v[0], v[1], v[2]); return v.map(function (x) { return x / m; }); })();
var BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

// ---- sprite builder: solid parts, lit from the top left, cut to a 5-step ramp, then outlined
// Pixels drawn while `lit` is true also go to canvas.glow, which the scene adds after the light. `arc` paints a sword trail with no outline.
function Sprite(w, h) { this.w = w; this.h = h; this.p = new Array(w * h); this.e = []; this.trail = []; this.lit = false; this.ox = 0; }
Sprite.prototype = {
  put: function (x, y, rmp, lum) {
    x = (x | 0) + this.ox; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    var d = (BAYER[y & 3][x & 3] / 16 - 0.5) * 0.35;
    var i = Math.max(0, Math.min(4, Math.round(lum * 4 + d))); this.p[y * this.w + x] = rmp[i]; this.e[y * this.w + x] = this.lit;
  },
  ball: function (cx, cy, rx, ry, rmp, gain) {
    for (var y = Math.floor(cy - ry); y <= cy + ry; y++) for (var x = Math.floor(cx - rx); x <= cx + rx; x++) {
      var nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, q = nx * nx + ny * ny; if (q > 1) continue;
      var nz = Math.sqrt(1 - q); this.put(x, y, rmp, 0.18 + (gain || 0) + 0.8 * Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]));
    } return this;
  },
  limb: function (x0, y0, r0, x1, y1, r1, rmp, gain) {
    var dx = x1 - x0, dy = y1 - y0, len = dx * dx + dy * dy || 1, R0 = Math.max(r0, r1) + 1;
    for (var y = Math.floor(Math.min(y0, y1) - R0); y <= Math.max(y0, y1) + R0; y++) for (var x = Math.floor(Math.min(x0, x1) - R0); x <= Math.max(x0, x1) + R0; x++) {
      var t = Math.max(0, Math.min(1, ((x + .5 - x0) * dx + (y + .5 - y0) * dy) / len)), r = r0 + (r1 - r0) * t;
      var nx = (x + .5 - x0 - dx * t) / r, ny = (y + .5 - y0 - dy * t) / r, q = nx * nx + ny * ny; if (q > 1) continue;
      this.put(x, y, rmp, 0.18 + (gain || 0) + 0.8 * Math.max(0, nx * L[0] + ny * L[1] + Math.sqrt(1 - q) * L[2]));
    } return this;
  },
  poly: function (pts, rmp, l0, l1) {   // flat shape, l0 at its top to l1 at its bottom
    var ys = pts.map(function (p) { return p[1]; }), a = Math.min.apply(0, ys), b = Math.max.apply(0, ys);
    for (var y = Math.floor(a); y <= b; y++) { var xs = [], Y = y + .5;
      for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) { var p = pts[i], q = pts[j]; if ((p[1] > Y) !== (q[1] > Y)) xs.push(p[0] + (Y - p[1]) * (q[0] - p[0]) / (q[1] - p[1])); }
      xs.sort(function (m, n) { return m - n; });
      for (var k = 0; k + 1 < xs.length; k += 2) for (var x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) { var u = xs[k + 1] - xs[k] || 1; this.put(x, y, rmp, l0 + (l1 - l0) * (y - a) / (b - a || 1) - 0.22 * ((x - xs[k]) / u - 0.4)); }
    } return this;
  },
  dot: function (x, y, c, w, h) { for (var j = 0; j < (h || 1); j++) for (var i = 0; i < (w || 1); i++) { var n = (y + j | 0) * this.w + (x + i | 0) + this.ox; this.p[n] = typeof c === 'string' ? hex(c) : c; this.e[n] = this.lit; } return this; },
  map: function (x, y, rows, f) {          // hand-placed pixels: f(char) gives [colour, lit]
    for (var r = 0; r < rows.length; r++) for (var k = 0; k < rows[r].length; k++) if (rows[r][k] !== '.') { var q = f(rows[r][k]), n = (y + r) * this.w + x + k; this.p[n] = q[0]; this.e[n] = !!q[1]; } return this;
  },
  arc: function (cx, cy, r, a0, a1, wd) {   // a crescent from a0 to a1 degrees: thin and broken at its tail, thick and hot at the blade
    for (var y = 0; y < this.h; y++) for (var x = 0; x < this.w; x++) {
      var dx = x + .5 - cx, dy = y + .5 - cy, g = Math.atan2(dy, dx) * 57.296, u; while (g < a0) g += 360; u = (g - a0) / (a1 - a0); if (u > 1) continue;
      var v = (r - Math.hypot(dx, dy)) / (wd * Math.pow(u, .8)); if (v < 0 || v > 1 || BAYER[y & 3][x & 3] / 16 > u * 2.1 * (1 - v * .6)) continue;
      this.trail[y * this.w + x] = K.emberL[Math.max(0, Math.min(4, Math.round((u * .9 + .25 - v * .55) * 4)))];
    } return this;
  },
  render: function (outline) {
    var c = document.createElement('canvas'); c.width = this.w; c.height = this.h; var g = c.getContext('2d'), im = g.createImageData(this.w, this.h), o = hex(outline || '#0b0a14');
    for (var y = 0; y < this.h; y++) for (var x = 0; x < this.w; x++) {
      var i = y * this.w + x, q = this.p[i];
      if (!q && ((x && this.p[i - 1]) || (x < this.w - 1 && this.p[i + 1]) || (y && this.p[i - this.w]) || (y < this.h - 1 && this.p[i + this.w]))) q = o;
      if (q) { im.data[i * 4] = q[0]; im.data[i * 4 + 1] = q[1]; im.data[i * 4 + 2] = q[2]; im.data[i * 4 + 3] = 255; }
    } g.putImageData(im, 0, 0);
    if (this.trail.length || this.e.indexOf(true) >= 0) {
      var u = document.createElement('canvas'), k = u.getContext('2d'), m = g.createImageData(this.w, this.h); u.width = c.width; u.height = c.height;
      for (i = 0; i < this.p.length; i++) { q = this.p[i] ? this.e[i] && this.p[i] : this.trail[i]; if (q) { m.data[i * 4] = q[0]; m.data[i * 4 + 1] = q[1]; m.data[i * 4 + 2] = q[2]; m.data[i * 4 + 3] = 255; if (!im.data[i * 4 + 3]) { im.data.set([q[0], q[1], q[2], 255], i * 4); } } }
      k.putImageData(m, 0, 0); c.glow = u; g.putImageData(im, 0, 0);
    } return c;
  }
};

// ---- the hero. Drawn in a 72x60 space, then scaled to 0.86 so his helm does not hide the tile above him.
// His standing body fills 62x56; the sprite is 92x84 so that a full swing fits. The point between his feet is at (HERO.x, HERO.y).
var HERO = { x: 42, y: 75, k: 0.86 };
function Figure() { Sprite.call(this, 92, 84); }
Figure.prototype = Object.create(Sprite.prototype);
Figure.prototype.fx = function (x) { return x * HERO.k + 18; }; Figure.prototype.fy = function (y) { return y * HERO.k + 26; };
Figure.prototype.ball = function (x, y, rx, ry, r, g) { return Sprite.prototype.ball.call(this, this.fx(x), this.fy(y), rx * HERO.k, ry * HERO.k, r, g); };
Figure.prototype.limb = function (x, y, a, u, v, b, r, g) { return Sprite.prototype.limb.call(this, this.fx(x), this.fy(y), Math.max(0.75, a * HERO.k), this.fx(u), this.fy(v), Math.max(0.75, b * HERO.k), r, g); };
Figure.prototype.poly = function (p, r, a, b) { var t = this; return Sprite.prototype.poly.call(this, p.map(function (q) { return [t.fx(q[0]), t.fy(q[1])]; }), r, a, b); };
Figure.prototype.arc = function (x, y, r, a, b, w) { return Sprite.prototype.arc.call(this, this.fx(x), this.fy(y), r * HERO.k, a, b, w * HERO.k); };
Figure.prototype.dot = function (x, y, c, w, h) { return Sprite.prototype.dot.call(this, Math.round(this.fx(x)), Math.round(this.fy(y)), c, w, h); };
var K = {
 black:ramp('#0d0e18','#1c2033','#333a56','#5d6990','#c4d4f2'), blood:ramp('#3d0a1c','#741428','#b0222f','#e2473c','#ff9a6a'),
 emberW:ramp('#ff8a1e','#ffc24a','#fff0a0','#ffffff','#ffffff'), emberL:ramp('#a82a10','#f06a14','#ffb02e','#ffe27a','#fffbe0'), ice:ramp('#0c5a8c','#1fa0d8','#5fe0ff','#b8f6ff','#ffffff'),
 night:ramp('#101a2c','#1c2f48','#2f4d6b','#4f7d98','#a4d6dd'), fur:ramp('#2a2026','#54424a','#86706e','#bba598','#f0e2cf'),
 silver:ramp('#2a3150','#566488','#8fa0c0','#c9d6ea','#ffffff'), gold:ramp('#5a2f16','#a06420','#dd9f38','#ffd86e','#fff6c4'), blue:ramp('#101c4a','#1c3a8c','#2f66d0','#5fa0ff','#c0e4ff'),
 hood:ramp('#120f26','#221d42','#3a3168','#5f529c','#a99be4')};
function legs(s,w,y,m,kn,boot){ s.limb(24,37+y,4,21+w*2.4,47,3.4,m,-.05).limb(21+w*2.4,47,3.2,19.6+w*3,54,2.8,m,.02).limb(32,37+y,4,35-w*2.4,47,3.4,m,-.05).limb(35-w*2.4,47,3.2,36.6-w*3,54,2.8,m,.02);
 s.ball(20.8+w*2.4,46.6,3.3,3.2,kn,.12).ball(35.2-w*2.4,46.6,3.3,3.2,kn,.12).ball(18.6+w*3,55.4,4.6,2.6,boot,.05).ball(37.6-w*3,55.4,4.6,2.6,boot,.05);}
function blade(s,x0,y0,x1,y1,wd,met,core){ var dx=x1-x0,dy=y1-y0,l=Math.hypot(dx,dy),nx=-dy/l*wd,ny=dx/l*wd,tx=x1-dx/l*wd*2.2,ty=y1-dy/l*wd*2.2;
 s.poly([[x0+nx,y0+ny],[tx+nx,ty+ny],[x1,y1],[tx,ty],[x0,y0]],met,1.05,.85).poly([[x0-nx,y0-ny],[tx-nx,ty-ny],[x1,y1],[tx,ty],[x0,y0]],met,.62,.42);
 if(core){s.limb(x0+dx*.06,y0+dy*.06,.95,x0+dx*.74,y0+dy*.74,.7,core,.45);} }
// The Ember Knight: blackened plate, horned helm, burning eyes, greatsword with an ember core.
// a = { face: 'down' | 'up' | 'side', walk: true with t = 0..1 through two steps, b: breath, swing: 1 raise, 2 strike, 3 follow through,
//       pose: 'hurt' | 'win', relic: true, cape: a ramp, gear: 0..2 }. Side faces right; the scene mirrors it for left.
// Every view shares one skeleton: hips at y 37, shoulders at 20, helm 2 to 20, boots at 55, and the same wide stance.
function limbs(s,p,r0,r1,r2,m,g){ s.limb(p[0],p[1],r0,p[2],p[3],r1,m,g).limb(p[2],p[3],r1,p[4],p[5],r2,m,(g||0)+.05); }
function boot(s,x,y,m,g){ s.ball(x,y,4.7,2.7,m,.05+(g||0)); }
function legFront(s,side,up,m,kn){ var d=side<0?-1:1,hx=28+d*4,k=28+d*7.2,ft=28+d*8.6; up=up||0;
 s.limb(hx,37,4,k+d*up*.3,47-up*.7,3.4,m,-.05).limb(k+d*up*.3,47-up*.7,3.2,ft,54-up,2.8,m,.02).ball(k+d*up*.3,46.6-up*.7,3.3,3.2,kn,.12).ball(28+d*9.6,55.4-up,4.6,2.6+up*.12,m,.05); }
function sword(s,h,tip,c,wide){ var dx=tip[0]-h[0],dy=tip[1]-h[1],l=Math.hypot(dx,dy),ux=dx/l,uy=dy/l,gx=-uy,gy=ux; s.lit=false;
 blade(s,h[0]+ux*2,h[1]+uy*2,tip[0],tip[1],wide||3.7,R.steel,null); s.lit=true;
 s.limb(h[0]+ux*4,h[1]+uy*4,c.gear>1?1.35:.95,h[0]+dx*.76,h[1]+dy*.76,c.gear>1?1:.7,c.gear>1?K.emberW:K.emberL,.45); s.lit=false;
 s.limb(h[0]+ux*2.6-gx*5.6,h[1]+uy*2.6-gy*5.6,1.5,h[0]+ux*2.6+gx*5.6,h[1]+uy*2.6+gy*5.6,1.5,R.brass,.15).limb(h[0],h[1],1.3,h[0]-ux*6.6,h[1]-uy*6.6,1.2,R.leather,.1).ball(h[0]-ux*8,h[1]-uy*8,1.8,1.8,R.brass,.15); }
function horns(s,x,y){ s.limb(x-6,y+8,2.4,x-11,y+5,1.9,R.bone,-.05).limb(x-11,y+5,1.9,x-12,y+.6,.7,R.bone,.05).limb(x+6,y+8,2.4,x+11,y+5,1.9,R.bone,-.05).limb(x+11,y+5,1.9,x+12,y+.6,.7,R.bone,.05); }
function shoulders(s,y,c,back){ var t=c.gear>0?K.gold:R.brass,r=c.gear>0?1.15:.8,q=back?-.08:0;
 s.poly([[7,20+y],[14,14+y],[22,17+y],[21,25+y],[12,27+y]],K.black,1+q,.35).poly([[49,20+y],[42,14+y],[34,17+y],[35,25+y],[44,27+y]],K.black,.85+q,.3);
 s.limb(9,19.4+y,r,20,16.4+y,r,t,.3).limb(47,19.4+y,r,36,16.4+y,r,t,.3).limb(11,24+y,.7,20,22.6+y,.7,K.black,.5).limb(45,24+y,.7,36,22.6+y,.7,K.black,.3); }

function knightFront(s,a,c){ var ph=(a.t||0)*6.283,L=a.walk?Math.sin(ph):0,sw=a.swing||0,hurt=a.pose==='hurt',win=a.pose==='win',cape=c.cape;
 var y=-Math.abs(L)*1.3+(a.b||0)+(hurt?2:0)+(sw===2?1.6:0)+(sw===1?-.8:0),f=Math.sin(ph+1)*1.6,g=a.walk?Math.cos(ph)*1.1:0,q=sw===3?-1.5:sw===1?1.2:0,hx=28+q+(hurt?-1.6:0),hy=y+(hurt?1.4:0);
 // torn cape, streaming to the left
 var out=sw>1?5:hurt?-3:0; s.poly([[17,18+y],[38,18+y],[41+out*.5,36],[37+out,51-out*.4],[33+out*.6,45],[28+out*.5,54-Math.abs(out)*.4],[23,46],[16-out*.3,53+f*.4],[13,46],[6+hurt*4-g,50+f],[11,34]],cape,.5,.08);
 legFront(s,-1,Math.max(0,L)*4.4,K.black,c.gear>0?K.gold:K.black); legFront(s,1,Math.max(0,-L)*4.4,K.black,c.gear>0?K.gold:K.black);
 s.poly([[23,34+y],[33,34+y],[34-g,45+y],[28-g,49+y],[22-g,45+y]],cape,.8,.4);
 s.poly([[17+q,20+y],[39+q,20+y],[35.5,33+y],[34,38+y],[22,38+y],[20.5,33+y]],K.black,.72,.3);
 s.poly([[20+q,20.5+y],[27.4+q,20.5+y],[27.4+q*.5,30+y],[22.5,28+y]],K.black,.95,.55).poly([[28.6+q,20.5+y],[36+q,20.5+y],[33.5,28+y],[28.6+q*.5,30+y]],K.black,.78,.42);
 if(c.gear>0) s.limb(21+q,21.4+y,.8,27.6+q*.5,30.6+y,.8,K.gold,.3).limb(35+q,21.4+y,.8,28.4+q*.5,30.6+y,.8,K.gold,.15);
 s.lit=true; s.poly([[28+q,22+y],[30.4+q,25+y],[28+q,29+y],[25.6+q,25+y]],K.emberL,1,.7); s.lit=false;
 s.poly([[21,34+y],[35,34+y],[35,36.6+y],[21,36.6+y]],R.leather,.7,.4).dot(26,34+y,hex('#f0c25e'),4,3);
 // the free arm, then the sword arm: shoulder, elbow, hand
 var arm=win&&a.relic?[15,21,8.6,14,10.4,4]:hurt?[14,23,8,29,6,35]:sw===2?[15,23,9,29,12,35]:sw===3?[15,23,13,31,19,37]:[15,23,12,32,15,39];
 if(!(win&&a.relic)) { limbs(s,[arm[0],arm[1]+y,arm[2],arm[3]+y,arm[4],arm[5]+y],3.6,3,2.8,K.black); s.ball(arm[4]+.2,arm[5]+1+y,2.8,2.8,R.leather,.1); }
 var H=win&&!a.relic?[[48,16],[45,7],[49,-24]]:win?[[46,31],[47,37],[59,63]]:hurt?[[47,31],[51,37],[69,55]]:sw===1?[[49,21],[45,11],[62,-14]]:sw===2?[[44,32],[35,38],[24,64]]:sw===3?[[39,32],[24,38],[-3,52]]:[[45,30],[46,36],[61,5]], h=[H[1][0]-g*.6,H[1][1]+y], tip=[H[2][0]-g*.6,H[2][1]+y];
 if(sw===2) s.arc(37,24+y,37,-80,118,12); if(sw===3) s.arc(34,24+y,37,20,150,6);
 var up=sw===1||(win&&!a.relic); if(!up) { sword(s,h,tip,c,sw===2?4.3:0); }
 limbs(s,[41+q,23+y,H[0][0],H[0][1]+y,h[0]-1,h[1]+1],3.6,3,2.8,K.black); if(up) sword(s,h,tip,c); s.ball(h[0]-.8,h[1]+.8,2.9,2.7,R.leather,.12);
 shoulders(s,y+(q?0:0),c);
 if(win&&a.relic){ limbs(s,[arm[0],arm[1]+y,arm[2],arm[3]+y,arm[4],arm[5]+y],3.6,3,2.8,K.black); s.ball(arm[4],arm[5]-1+y,2.8,2.8,R.leather,.1); }
 s.limb(21+q*.6,18+y,2.4,35+q*.6,18+y,2.4,cape,.1);
 // helm: narrow, swept fin, burning slit
 horns(s,hx,hy); s.ball(hx,9.6+hy,7.4,7.6,K.black,.1).poly([[hx-7,10+hy],[hx+7,10+hy],[hx+5,17+hy],[hx,20.4+hy],[hx-5,17+hy]],K.black,.8,.35);
 s.poly([[hx-1,1.4+hy],[hx+1,1.4+hy],[hx+1.4,9+hy],[hx,11+hy],[hx-1.4,9+hy]],c.gear>0?K.gold:K.black,1.2,.8); s.lit=true;
 var e=hurt?.45:1; s.poly([[hx-6.4,9+hy],[hx-.6,11.6+hy],[hx-.6,13.4+hy],[hx-5.6,11.8+hy]],K.emberL,e,e-.2).poly([[hx+6.4,9+hy],[hx+.6,11.6+hy],[hx+.6,13.4+hy],[hx+5.6,11.8+hy]],K.emberL,e,e-.2); s.lit=false;
 s.dot(hx,14+hy,hex('#12131f'),1,5).dot(hx-3,15+hy,hex('#12131f'),1,2).dot(hx+3,15+hy,hex('#12131f'),1,2); }

function knightBack(s,a,c){ var ph=(a.t||0)*6.283,L=a.walk?Math.sin(ph):0,sw=a.swing||0,hurt=a.pose==='hurt',cape=c.cape;
 var y=-Math.abs(L)*1.3+(a.b||0)+(hurt?2:0)+(sw===2?-1.2:0),f=Math.sin(ph+1)*1.6,g=a.walk?Math.cos(ph)*1.1:0,hy=y+(hurt?1:0),hx=28+(hurt?1.6:0);
 // seen from behind, the sword arm is on the left
 var H=hurt?[[9,31],[5,37],[-13,54]]:sw===1?[[9,30],[8,37],[-8,60]]:sw===2?[[13,13],[19,4],[31,-25]]:sw===3?[[44,17],[46,9],[66,-9]]:[[11,30],[10,36],[-5,5]], h=[H[1][0]+g*.6,H[1][1]+y], tip=[H[2][0]+g*.6,H[2][1]+y];
 if(sw===2) s.arc(28,14+y,38,140,288,12); if(sw===3) s.arc(28,14+y,38,200,322,6);
 var S=sw===3?41:15; sword(s,h,tip,c); limbs(s,[S,22+y,H[0][0],H[0][1]+y,h[0]+(sw===3?-1:1),h[1]+1],3.6,3,2.8,K.black); s.ball(h[0]+.6,h[1]+.8,2.9,2.7,R.leather,.12);
 legFront(s,1,Math.max(0,L)*4.4,K.black,K.black); legFront(s,-1,Math.max(0,-L)*4.4,K.black,K.black);
 if(sw===3) limbs(s,[15,23+y,11,31+y,14,38+y],3.6,3,2.8,K.black); else { limbs(s,[41,23+y,44,32+y,41,39+y],3.6,3,2.8,K.black); s.ball(40.8,40+y,2.8,2.8,R.leather,.1); }
 s.poly([[17,20+y],[39,20+y],[35.5,33+y],[35,40+y],[21,40+y],[20.5,33+y]],K.black,.6,.25);
 // the cape: heavy folds, torn hem, wide enough to own the view and short enough to show the stance
 var o=sw?3:0; s.poly([[18,18.5+y],[38,18.5+y],[41,30+y],[44+o+g,42],[46+o+g,50+f],[41+g,46.5],[38.5+g,52.5],[34+g,47],[30+g,54+f*.4],[26+g,47.5],[21.5+g,53],[18+g,46.5],[12+g-o,50-f],[13+g-o,41],[15.5,30+y]],cape,.82,.2);
 [[21,22,17,45],[27,23,25.6,46],[35,22,39.5,46]].forEach(function(q){ s.limb(q[0],q[1]+y,.6,q[2]+g,q[3],1.5,cape,-.42); });
 [[23.6,22,21,46],[31,23,31.6,46],[37,24,42.4,45]].forEach(function(q){ s.limb(q[0],q[1]+y,.6,q[2]+g,q[3],.8,cape,.2); });
 shoulders(s,y,c,true);
 s.limb(20.5,18.4+y,2.6,35.5,18.4+y,2.6,cape,.16).ball(20,19+y,1.9,1.9,c.gear>0?K.gold:R.brass,.2).ball(36,19+y,1.9,1.9,c.gear>0?K.gold:R.brass,.2);
 // helm from behind: neck guard, plate seams, the fin running all the way down
 horns(s,hx,hy); s.ball(hx,9.6+hy,7.4,7.6,K.black,.06).poly([[hx-7.2,10+hy],[hx+7.2,10+hy],[hx+6.4,16+hy],[hx,19+hy],[hx-6.4,16+hy]],K.black,.68,.3);
 s.limb(hx-6.4,12.6+hy,.5,hx+6.4,12.6+hy,.5,K.black,-.3).limb(hx-5.6,15.6+hy,.5,hx+5.6,15.6+hy,.5,K.black,-.3);
 s.poly([[hx-1.1,1+hy],[hx+1.1,1+hy],[hx+1.6,13+hy],[hx,17.6+hy],[hx-1.6,13+hy]],c.gear>0?K.gold:K.black,1.2,.7); }

// His helm seen from the side, pixel by pixel. 0-4 plate, a-e horn, f g crest, B o ring, E F fire.
var HELM = [
 '......e..........',
 '.....ee......d...',
 '....dee.....dc...',
 '...cde..ffffcb...',
 '..ccde.g3344ff...',
 '..cdd2334443322g.',
 '..cddd2334433322.',
 '..bccddc33433322.',
 '...bbccddB333222.',
 '...2.abbcoB322222',
 '...22331oo2F00000',
 '...2233322FEE0002',
 '...12233220FEEE02',
 '...12233221000EF2',
 '....1223322110002',
 '....1122332111013',
 '.....112233210112',
 '.....111223321012',
 '......1112233211.',
 '........1122331..',
 '..........1122...'];
function knightSide(s,a,c){ var ph=(a.t||0)*6.283,sw=a.swing||0,hurt=a.pose==='hurt',cape=c.cape,w=a.walk;
 var y=(w?-Math.abs(Math.sin(ph))*1.4:0)+(a.b||0)+(hurt?1.6:0)+(sw===2?2:sw===3?2.6:0),f=Math.sin(ph+1)*1.8,q=(w?1.2:0)+(sw===1?-2.6:sw===2?4.5:sw===3?4:0)+(hurt?-3.2:0),hx=27.6+q*1.25,hy=y+(hurt?.8:0),trim=c.gear>0?K.gold:R.brass;
 function foot(p){ return w?[28-9.2*Math.cos(p),54-Math.max(0,Math.sin(p))*5]:null; }
 function leg(ft,g){ var up=54-ft[1],kx=(28+ft[0])/2+2.6+up*.9,ky=46.2-up*.55; s.limb(28+q*.3,37+y*.6,4,kx,ky,3.4,K.black,g-.05).limb(kx,ky,3.2,ft[0],ft[1],2.8,K.black,g+.02).ball(kx+.3,ky,3.3,3.2,c.gear>0?K.gold:K.black,g+.12).poly([[ft[0]-3.2,ft[1]-1],[ft[0]+2,ft[1]-1.4],[ft[0]+7.4,ft[1]+1.4],[ft[0]+7.4,ft[1]+3.6],[ft[0]-3.4,ft[1]+3.6]],K.black,.7+g,.35+g); }
 var far=foot(ph+Math.PI)||(sw>1?[41,54]:sw===1?[35,54]:[36,54]),near=foot(ph)||(sw>1?[15,54]:sw===1?[17,54]:[19,54]);
 // cape, streaming out behind him
 var o=(w?4:0)+(sw>1?7:0)-(hurt?7:0),lf=(w?3:0)+(sw>1?6:0); s.poly([[20+q,18+y],[31+q,18+y],[28,36+y],[24,47-lf*.4],[19.5-o*.4,43.5-lf*.6],[15-o*.6,52-lf],[11-o*.8,45-lf],[4-o,50+f-lf*1.3],[5-o*.8,40-lf*.8],[12-o*.3+q*.5,27+y]],cape,.62,.1);
 s.limb(21+q,22+y,.6,13-o*.6,45-lf,1.3,cape,-.38).limb(24+q,22+y,.6,20-o*.3,42-lf*.6,.8,cape,.14);
 leg(far,-.2);
 // far arm and far pauldron
 var FA=hurt?[39,28,44,24]:sw===1?[40,26,45,30]:sw===2?[30,31,25,35]:sw===3?[31,31,25,34]:[36.5,31,37,37.5]; limbs(s,[33+q,23+y,FA[0]+q,FA[1]+y,FA[2]+q,FA[3]+y],3.3,2.8,2.5,K.black,-.2); s.ball(FA[2]+.8+q,FA[3]+.6+y,2.6,2.6,R.leather,-.05);
 s.poly([[31+q,16+y],[38.5+q,16.6+y],[42+q,21+y],[36+q,25.4+y],[31+q,24+y]],K.black,.62,.22).limb(33+q,16.6+y,.7,40.4+q,19.6+y,.7,trim,.05);
 leg(near,0);
 s.poly([[24.5,34+y],[33.5,34+y],[35.5+(w?1:0),44+y],[31,48+y],[25,44+y]],cape,.85,.4);
 // body in profile: deep chest, narrow waist
 s.poly([[20+q,20+y],[35+q,19.6+y],[37.4+q,25+y],[34.6+q*.5,32+y],[33.6,38+y],[23,38+y],[22+q*.4,32+y]],K.black,.74,.3).poly([[27.6+q,20.4+y],[34.6+q,20.4+y],[36.4+q,25+y],[34+q*.7,29.6+y],[28.4+q*.7,30+y]],K.black,.98,.5);
 if(c.gear>0) s.limb(28.4+q,30+y,.8,35+q,28.6+y,.8,K.gold,.2);
 s.lit=true; s.poly([[34.2+q,22+y],[36.2+q,25+y],[34+q,28+y],[32.6+q,25+y]],K.emberL,1,.7); s.lit=false;
 s.poly([[22.4,34+y],[34,34+y],[34,36.6+y],[22.4,36.6+y]],R.leather,.7,.4).dot(30,34+y,hex('#f0c25e'),4,3);
 s.limb(23+q,18+y,2.4,33.6+q,18.2+y,2.4,cape,.1);
 // helm in profile
 s.lit=false; s.map(Math.round(s.fx(hx))-9,Math.round(s.fy(19.6+hy))-HELM.length+1,HELM,function(ch){ return ch==='E'?[K.emberL[hurt?1:3],1]:ch==='F'?[K.emberL[hurt?0:2],1]:ch==='f'?[c.gear>0?K.gold[3]:K.black[4]]:ch==='g'?[c.gear>0?K.gold[2]:K.black[3]]:ch==='B'?[trim[3]]:ch==='o'?[trim[2]]:ch>='a'?[R.bone['abcde'.indexOf(ch)]]:[K.black[+ch]]; });
 // sword arm, nearest to us
 var H=hurt?[[20,30],[22,38],[5,57]]:sw===1?[[17,16],[18,6],[1,-16]]:sw===2?[[37,25],[45,28],[74,33]]:sw===3?[[33,33],[41,39],[63,57]]:[[27,32.5],[37.5,35.6],[59,8.6]], g=w?Math.cos(ph)*1.6:0, h=[H[1][0]+q+g,H[1][1]+y], tip=[H[2][0]+q+g,H[2][1]+y];
 if(sw===2) s.arc(30+q,24+y,42,-132,12,13); if(sw===3) s.arc(30+q,24+y,41,-60,48,6.5);
 sword(s,h,tip,c); limbs(s,[25.6+q,23+y,H[0][0]+q+g*.5,H[0][1]+y,h[0]-1,h[1]+.8],3.7,3.1,2.8,K.black,.04); s.ball(h[0]-.6,h[1]+.8,3,2.8,R.leather,.14);
 s.poly([[14.6+q,21+y],[21+q,13.6+y],[30.6+q,16+y],[31.4+q,24.6+y],[20+q,28+y]],K.black,1,.34).limb(17+q,19.6+y,c.gear>0?1.15:.8,29+q,16.4+y,c.gear>0?1.15:.8,trim,.3).limb(18.4+q,25+y,.7,30+q,22+y,.7,K.black,.5); }

function emberKnight(a){ a=a||{}; var s=new Figure(),c={cape:a.cape||K.blood,gear:a.gear||0}; (a.face==='up'?knightBack:a.face==='side'?knightSide:knightFront)(s,a,c);
 if(a.pose==='win'&&a.relic){ var g=item('R'),x=Math.round(s.fx(10.4))-12,y=Math.round(s.fy(2+(a.b||0)))-25,cv=s.render('#07070f'); cv.getContext('2d').drawImage(g,x,y); cv.relic=[x+12,y+12]; return cv; }
 return s.render('#07070f'); }
// The Shade: hood, streaming scarf, twin frost sabres.
function shade(a){a=a||{};var s=new Figure(),w=Math.sin((a.t||0)*6.283),y=-Math.abs(w)*1.3,k=a.hit||0,f=Math.sin((a.t||0)*6.283+1)*1.8;
 s.poly([[18,18+y],[38,18+y],[43,38],[45,51],[38,47],[33,54],[27,48],[20,53],[11,51],[13,36]],K.hood,.42,.06);
 legs(s,w,y,K.night,K.night,R.leather);
 s.poly([[19,20+y],[37,20+y],[34,34+y],[36,44+y],[31,47+y],[28,41+y],[25,47+y],[20,44+y],[22,34+y]],K.night,.75,.25);
 s.limb(20,21+y,1.3,35,33+y,1.3,R.leather,.2).limb(36,21+y,1.3,21,33+y,1.3,R.leather,.1).ball(28,27+y,2.4,2.4,K.ice,.3);
 s.poly([[21,33+y],[35,33+y],[35,36+y],[21,36+y]],R.leather,.75,.4);
 // twin glowing sabres, held low and out
 blade(s,12,40+y,2,58+y-k*8,2,K.silver,K.ice);blade(s,44,40+y-k*6,54,57+y-k*40,2,K.silver,K.ice);
 s.limb(16,23+y,3,12.6,32+y,2.6,K.night).limb(12.6,32+y,2.6,12,38+y,2.4,R.leather,.05).limb(40,23+y,3,43.4,32+y,2.6,K.night).limb(43.4,32+y,2.6,44,38+y-k*4,2.4,R.leather,.05);
 s.limb(8.5,39+y,1.1,15,42+y,1.1,R.brass,.2).limb(47.5,39+y-k*5,1.1,41,42+y-k*5,1.1,R.brass,.2);
 s.poly([[11,22+y],[17,16+y],[23,19+y],[20,26+y]],K.silver,.85,.35).poly([[45,22+y],[39,16+y],[33,19+y],[36,26+y]],K.silver,.7,.3);
 // streaming scarf
 s.limb(34,19+y,2.6,46,17+y+f*.5,2.2,K.ice,-.35).limb(46,17+y+f*.5,2.2,55,22+y+f,1.1,K.ice,-.35);
 // deep hood
 s.poly([[28,-1+y+1],[37,6+y],[39,15+y],[34,21+y],[22,21+y],[17,15+y],[19,6+y]],K.hood,.95,.35);
 s.poly([[28,5+y],[34,9+y],[34,15+y],[28,19+y],[22,15+y],[22,9+y]],K.hood,-.4,-.4);
 s.poly([[22.6,11+y],[27,13+y],[27,14.6+y],[23.6,13.4+y]],K.ice,.75,.5).poly([[33.4,11+y],[29,13+y],[29,14.6+y],[32.4,13.4+y]],K.ice,.75,.5);
 s.limb(22,19+y,2.4,34,19+y,2.4,K.ice,-.35);
 return s.render('#050a12');}
// The Dawnguard: white and gold plate, winged helm, kite shield.
function dawnguard(a){a=a||{};var s=new Figure(),w=Math.sin((a.t||0)*6.283),y=-Math.abs(w)*1.3,k=a.hit||0,f=Math.sin((a.t||0)*6.283+1)*1.4;
 s.poly([[17,19+y],[39,19+y],[43,38],[41,52],[34,49],[28,54],[22,49],[14,52+f],[12,38]],K.blue,.5,.08);
 legs(s,w,y,K.silver,K.gold,K.silver);
 s.poly([[22,35+y],[34,35+y],[35,46+y],[28,50+y],[21,46+y]],K.blue,.85,.4).limb(28,37+y,.7,28,48+y,.7,K.gold,.2);
 s.poly([[17,20+y],[39,20+y],[35.5,33+y],[34,38+y],[22,38+y],[20.5,33+y]],K.silver,.85,.3);
 s.limb(19,22+y,.8,28,30+y,.8,K.gold,.2).limb(37,22+y,.8,28,30+y,.8,K.gold,.2).ball(28,26+y,2.3,2.8,K.ice,.3);
 s.poly([[21,34+y],[35,34+y],[35,36.8+y],[21,36.8+y]],K.gold,.85,.45);
 s.limb(41,23+y,3.4,44,31+y,3,K.silver);var hx=46+k*3,hy=36+y-k*5;blade(s,hx,hy-2,hx+14+k*9,4+y+k*24,2.8,K.silver,K.ice);s.limb(hx-4,hy-4.4,1.4,hx+6.4,hy+.2,1.4,K.gold,.2).limb(hx,hy,1.2,hx-3,hy+6,1.2,R.leather,.1).ball(hx-3.6,hy+7.4,1.7,1.7,K.gold,.2).limb(44,31+y,3,hx,hy+2,2.7,K.silver,.05);
 // kite shield
 s.limb(15,23+y,3.4,12,31+y,3,K.silver).poly([[4,25+y],[11.5,22+y],[19,25+y],[18,38+y],[11.5,48+y],[5,38+y]],K.gold,.95,.4).poly([[6,27+y],[11.5,24.6+y],[17,27+y],[16,37+y],[11.5,45+y],[7,37+y]],K.blue,.9,.35).poly([[11.5,27+y],[14,33+y],[11.5,40+y],[9,33+y]],K.ice,1,.6);
 s.ball(15.4,20+y,6,5,K.silver,.1).ball(40.6,20+y,6,5,K.silver,.05).limb(10,22.6+y,.8,20,22.6+y,.8,K.gold,.25).limb(36,22.6+y,.8,46,22.6+y,.8,K.gold,.2);
 // winged helm
 s.poly([[21,9+y],[14,0+y],[14.6,4+y],[12.6,4+y],[15,8+y],[13.8,9+y],[20,14+y]],K.silver,1.1,.6).poly([[35,9+y],[42,0+y],[41.4,4+y],[43.4,4+y],[41,8+y],[42.2,9+y],[36,14+y]],K.silver,1,.5);
 s.ball(28,10+y,7.4,8,K.silver,.08).poly([[21,10+y],[35,10+y],[33.4,17+y],[28,20.4+y],[22.6,17+y]],K.silver,.85,.4).poly([[21.4,8.6+y],[34.6,8.6+y],[34,10.4+y],[22,10.4+y]],K.gold,1,.6);
 s.poly([[22.4,11+y],[33.6,11+y],[32.8,13.6+y],[29,13.6+y],[29,18+y],[27,18+y],[27,13.6+y],[23.2,13.6+y]],K.blue,-.3,-.3).dot(24,11.6+y,hex('#b8f6ff'),2,2).dot(30.6,11.6+y,hex('#b8f6ff'),2,2).poly([[27,1+y],[29,1+y],[29,9+y],[27,9+y]],K.gold,1,.6);
 return s.render('#0a0c1c');}
var HEROES = { ember: emberKnight, shade: shade, dawn: dawnguard };
function hero(a) { return HEROES[(a && a.look) || root.ART.look](a); }

// ---- foes. a = { t: 0..1 idle phase, turn: true when facing the hero (right; the scene mirrors it), hit: true for the attack }
// Bodies are 40x44 with their feet at y = 41. An attack is drawn on 72x44 so that it can reach out to the right.
function body(a) { var s = new Sprite(a && a.hit ? 72 : 40, 44); if (a && a.hit) s.ox = 16; return s; }
function skeleton(a) {
  a = a || {}; var s = body(a), y = Math.sin((a.t || 0) * 6.283) * .8, v = a.turn ? 1.6 : 0, k = a.hit;
  s.limb(17, 29, 1.7, k ? 12 : 15.5, 38, 1.5, R.bone).limb(23, 29, 1.7, k ? 28 : 24.5, 38, 1.5, R.bone).ball(k ? 11.6 : 14.6, 39.6, 3.2, 1.8, R.bone).ball(k ? 29 : 25.4, 39.6, 3.2, 1.8, R.bone);
  s.ball(20, 29 + y, 5, 2.8, R.bone, -.1).limb(20 + v * .6, 18 + y, 1.4, 20, 29 + y, 1.4, R.bone, -.1);
  for (var i = 0; i < 3; i++) s.limb(14.4 + i * .5 + v * .5, 20.4 + i * 2.9 + y, 1.1, 25.6 - i * .5 + v * .5, 20.4 + i * 2.9 + y, 1.1, R.bone, .02);
  s.limb(14, 19 + y, 1.6, 9.6, k ? 23 : 26 + y, 1.4, R.bone).limb(9.6, k ? 23 : 26 + y, 1.4, k ? 6 : 11, k ? 18 : 31 + y, 1.4, R.bone);
  if (k) s.limb(26, 19, 1.6, 33, 21, 1.4, R.bone).limb(36, 21, 1.2, 50, 17, 1.7, R.iron, .3).limb(35.5, 18, 1.1, 37, 24.6, 1.1, R.leather, .2);
  else s.limb(26, 19 + y, 1.6, 30.5, 25 + y, 1.4, R.bone).limb(31, 29 + y, 1.2, 33, 10 + y, 1.6, R.iron, .15).limb(28.6, 26.4 + y, 1.1, 34, 27 + y, 1.1, R.leather, .2);
  v *= 1.2; s.ball(20 + v * .6, 11 + y, 7.2, 6.8, R.bone, .06).poly([[16 + v, 15 + y], [24 + v, 15 + y], [23 + v, (k ? 21 : 19.5) + y], [17 + v, (k ? 21 : 19.5) + y]], R.bone, .62, .4);
  v = Math.round(v); s.dot(15.5 + v, 10 + y, '#160d1c', 3, 4).dot(21.5 + v, 10 + y, '#160d1c', 3, 4); s.lit = true; s.dot(16.4 + v, 11.4 + y, '#ff6a4a', k ? 2 : 1, 2).dot(22.4 + v, 11.4 + y, '#ff6a4a', k ? 2 : 1, 2); s.lit = false; s.dot(19 + v, 14 + y, '#3a2c3c', 2, 1);
  s.dot(18 + v, 17 + y, '#40364a', 1, k ? 3 : 2).dot(20 + v, 17 + y, '#40364a', 1, k ? 3 : 2).dot(22 + v, 17 + y, '#40364a', 1, k ? 3 : 2);
  return s.render();
}
function knight(a) {
  a = a || {}; var s = body(a), y = Math.sin((a.t || 0) * 6.283) * .6, v = a.turn ? 1.6 : 0, k = a.hit, f = k ? 3 : 0;
  s.poly([[9 - f, 17 + y], [31, 17 + y], [33, 38], [20, 40], [7 - f, 38]], R.violet, .4, .08);
  s.limb(15, 30, 3.6, 14 - f, 38, 3.2, R.iron).limb(25, 30, 3.6, 26 + f, 38, 3.2, R.iron).ball(13.4 - f, 39.4, 4.4, 2.3, R.iron, .1).ball(26.6 + f, 39.4, 4.4, 2.3, R.iron, .1);
  s.ball(20, 25 + y, 9.4, 8.6, R.iron, .08).poly([[17 + v, 19 + y], [23 + v, 19 + y], [22 + v, 33 + y], [18 + v, 33 + y]], R.bone, .6, .3);
  if (k) s.limb(29, 19, 3, 35, 22, 2.8, R.iron, .1).limb(28, 27, 1.4, 46, 15, 1.4, R.leather, .1).poly([[41, 9], [49, 7], [54, 14], [52, 23], [46, 20], [46, 14]], R.steel, 1.05, .45);
  s.ball(10.4, 18.4 + y, 5.2, 4.4, R.iron, .16).ball(29.6, 18.4 + y, 5.2, 4.4, R.iron, .16).limb(8, 15 + y, 1.4, 5.5, 10.5 + y, .7, R.bone).limb(32, 15 + y, 1.4, 34.5, 10.5 + y, .7, R.bone);
  s.poly([[3, 21 + y], [14, 21 + y], [14, 31 + y], [8.5, 37 + y], [3, 31 + y]], R.iron, .75, .35).poly([[5, 23 + y], [12, 23 + y], [12, 30 + y], [8.5, 34 + y], [5, 30 + y]], R.violet, .7, .35).poly([[8.5, 24.5 + y], [11, 27.5 + y], [8.5, 31 + y], [6, 27.5 + y]], R.bone, 1, .6);
  if (!k) s.limb(32, 32 + y, 1.4, 34, 4 + y, 1.4, R.leather, .1).poly([[31, 4 + y], [38, 2 + y], [39, 9 + y], [36, 13 + y], [32, 11 + y]], R.steel, .9, .4);
  s.ball(20 + v * .6, 11 + y, 7.4, 7.6, R.iron, .18).poly([[14 + v, 10 + y], [26 + v, 10 + y], [26 + v, 13 + y], [14 + v, 13 + y]], R.iron, .02, 0); s.lit = true; s.dot(16 + Math.round(v * 1.4), 11 + y, k ? '#d8f8ff' : '#8de0ff', 2, k ? 2 : 1).dot(22 + Math.round(v * 1.4), 11 + y, k ? '#d8f8ff' : '#8de0ff', 2, k ? 2 : 1); s.lit = false; s.poly([[19 + v, 2 + y], [21 + v, 2 + y], [21 + v, 9 + y], [19 + v, 9 + y]], R.bone, .9, .5);
  return s.render();
}
function wraith(a) {
  a = a || {}; var s = body(a), t = (a.t || 0) * 6.283, k = a.hit, y = k ? -2 : Math.sin(t) * 2 - 2, v = a.turn ? 2 : 0, f = k ? 5 : 0;
  s.poly([[10, 16 + y], [30, 16 + y], [32 - f * .4, 30 + y], [29 - f * 1.4 + Math.sin(t) * 2, 38 + y], [25 - f, 33 + y], [20 - f * 1.8 + Math.cos(t) * 2, 41 + y], [15 - f, 33 + y], [10 - f * 1.6 + Math.sin(t + 1) * 2, 38 + y], [8 - f * .6, 29 + y]], R.ghost, .62, .05);
  s.ball(20 + v * .5, 14 + y, 10, 10.6, R.ghost, 0).ball(20 + v, 16 + y, 6.4, 6.6, R.ghost, -.5); s.lit = true; s.dot(16 + v, (k ? 13 : 14) + y, '#f4ffff', 3, k ? 4 : 3).dot(22 + v, (k ? 13 : 14) + y, '#f4ffff', 3, k ? 4 : 3); s.lit = false; if (k) s.ball(20.5 + v, 20.4 + y, 2.4, 2.4, R.ghost, -.9);
  if (k) { s.limb(11, 21 + y, 2.4, 24, 27 + y, 2, R.ghost, .1).limb(24, 27 + y, 2, 38, 24 + y, 1.4, R.ghost, .16).limb(29, 20 + y, 2.6, 44, 18 + y, 1.8, R.ghost, .1); [[44, 18, 51, 14], [44, 18, 52, 18], [44, 18, 50, 22], [38, 24, 45, 25], [38, 24, 44, 28]].forEach(function (q) { s.limb(q[0], q[1] + y, 1.1, q[2], q[3] + y, .6, R.ghost, .4); }); }
  else s.limb(11, 21 + y, 2.4, 5, 27 + y + Math.sin(t), 1.6, R.ghost, .1).limb(29, 21 + y, 2.4, 35, 27 + y - Math.sin(t), 1.6, R.ghost, .1);
  return s.render('#13224a');
}
function crab(a) {
  a = a || {}; var s = body(a), w = Math.sin((a.t || 0) * 6.283), v = a.turn ? 1.4 : 0, k = a.hit;
  for (var i = 0; i < 3; i++) { s.limb(11, 32 + i, 1.7, 5 - i + w * (i - 1), 37 + i, 1.1, R.crab).limb(29, 32 + i, 1.7, 35 + i - w * (i - 1), 37 + i, 1.1, R.crab); }
  s.ball(20, 29, 13, 9.4, R.crab, .02).ball(20, 25, 9.6, 4.6, R.moss, .04).ball(14, 25, 2.4, 2, R.bone).ball(26, 26, 2, 1.6, R.bone);
  s.limb(9, 27, 2.4, 6, 20 + w, 2.2, R.crab).ball(6.4, 15.6 + w, 5, 5.4, R.crab, .08).poly([[5, 8 + w], [8, 8 + w], [7, 16 + w]], R.crab, 0, 0);
  if (k) s.limb(31, 27, 2.6, 40, 24, 2.4, R.crab).ball(45, 22, 6.2, 5.6, R.crab, .1).poly([[45, 21.4], [53, 17], [53, 24]], R.crab, 0, 0).limb(45, 17, 1.8, 51.6, 17.4, .8, R.crab, .25).limb(45, 27, 1.8, 51, 25.4, .8, R.crab, .05);
  else s.limb(31, 27, 2.4, 34, 20 - w, 2.2, R.crab).ball(33.4, 15.6 - w, 5, 5.4, R.crab, .08).poly([[32, 8 - w], [35, 8 - w], [33, 16 - w]], R.crab, 0, 0);
  var ex = v * 1.4; s.limb(16, 23, 1.2, 15.5 + ex, 17, 1.2, R.crab).limb(24, 23, 1.2, 24.5 + ex, 17, 1.2, R.crab).ball(15.5 + ex, 16, 2.6, 2.6, R.bone, .15).ball(24.5 + ex, 16, 2.6, 2.6, R.bone, .15).dot(15 + Math.round(ex * 1.5), 16, '#120a18', 2, 2).dot(24 + Math.round(ex * 1.5), 16, '#120a18', 2, 2).dot(16 + v, 33, '#3a1430', 8, k ? 2 : 1);
  return s.render();
}
function guard(a) {
  a = a || {}; var s = body(a), y = Math.sin((a.t || 0) * 6.283) * .7, v = a.turn ? 1.8 : 0, k = a.hit, f = k ? 3 : 0;
  s.limb(15, 30, 3.6, 14 - f, 38, 3.4, R.teal, -.1).limb(25, 30, 3.6, 26 + f, 38, 3.4, R.teal, -.1).ball(13.4 - f, 39.4, 4.4, 2.3, R.brass, -.1).ball(26.6 + f, 39.4, 4.4, 2.3, R.brass, -.1);
  s.ball(20, 25 + y, 10.4, 9.4, R.teal, -.06).ball(20 + v, 27 + y, 5, 5, R.brass, -.05).ball(20 + v, 27 + y, 3, 3, R.ghost, .15);
  if (k) s.limb(10, 20, 3.6, 18, 29, 3, R.teal).limb(30, 20, 3.6, 36, 25, 3, R.teal).limb(8, 28.6, 1.3, 46, 24, 1.3, R.brass).limb(46, 20, 1, 53, 18.6, .8, R.brass, .25).limb(46, 24, 1, 54, 23, .8, R.brass, .25).limb(46, 28, 1, 53, 27.4, .8, R.brass, .25).limb(46, 20, 1, 46, 28, 1, R.brass);
  else s.limb(10, 20 + y, 3.6, 6, 29 + y, 3, R.teal).limb(30, 20 + y, 3.6, 34, 27 + y, 3, R.teal).limb(34.5, 38 + y, 1.3, 34.5, 6 + y, 1.3, R.brass).limb(31, 9 + y, 1, 31, 4 + y, .8, R.brass, .2).limb(38, 9 + y, 1, 38, 4 + y, .8, R.brass, .2).limb(31, 9.6 + y, 1, 38, 9.6 + y, 1, R.brass);
  s.ball(20, 11.4 + y, 9, 8.6, R.brass, .02).ball(20 + v, 12 + y, 5.8, 5.4, R.iron, .1).ball(20 + v, 12 + y, 4.4, 4, R.ghost, -.05); s.lit = true; s.dot(17 + Math.round(v * 1.3), 11 + y, '#f4ffff', 2, 3).dot(22 + Math.round(v * 1.3), 11 + y, '#f4ffff', 2, 3); s.lit = false;
  s.ball(20, 3.8 + y, 2.4, 1.8, R.brass, .15).ball(11, 12 + y, 1.8, 3, R.brass).ball(29, 12 + y, 1.8, 3, R.brass);
  return s.render();
}
function eye(a, fire) {
  a = a || {}; var s = body(a), k = a.hit, y = k ? -1 : Math.sin((a.t || 0) * 6.283) * 1.4, C = fire ? R.ember : R.moss, M = fire ? R.slag : R.brass, v = a.turn ? 2.4 : 0;
  s.ball(20, 39, 8, 2.4, M, -.1).limb(20, 38, 2.4, 20, 28 + y, 2, M).limb(12, 26 + y, 1.6, 9, 10 + y, 1.4, M).limb(28, 26 + y, 1.6, 31, 10 + y, 1.4, M).limb(9, 10 + y, 1.4, 20, 3 + y, 1.4, M).limb(31, 10 + y, 1.4, 20, 3 + y, 1.4, M).ball(20, 3 + y, 2.4, 2, M, .15);
  s.ball(20, 18 + y, 9.4, 9.4, R.bone, .06); s.lit = true; s.ball(20 + v, 18.6 + y, k ? 7.2 : 5.8, k ? 7.2 : 5.8, C, k ? .45 : .12); s.lit = false; s.ball(20 + v * 1.4, 18.6 + y, k ? 1.4 : 2.2, k ? 5.6 : 4.2, C, -.6).dot(16, 14 + y, '#ffffff', 2, 2).ball(20, 28.5 + y, 9, 2.4, M, .05);
  if (k) for (var i = 0; i < 8; i++) { var t = i / 8 * 6.283; s.lit = true; s.limb(20 + Math.cos(t) * 12, 18 + y + Math.sin(t) * 11, .8, 20 + Math.cos(t) * 16, 18 + y + Math.sin(t) * 15, .7, C, .5); s.lit = false; }
  return s.render();
}
function imp(a) {
  a = a || {}; var s = body(a), t = (a.t || 0) * 6.283, k = a.hit, y = k ? -3 : Math.sin(t), v = a.turn ? 1.6 : 0;
  s.limb(16, 32 + (k ? y : 0), 2.4, k ? 10 : 14, k ? 34 : 38, 1.8, R.ember, -.2).limb(24, 32 + (k ? y : 0), 2.4, k ? 22 : 26, k ? 37 : 38, 1.8, R.ember, -.2).limb(k ? 13 : 27, 32, 1.4, k ? 4 : 34, 28 + y * 2, 1, R.ember, -.1);
  s.ball(20, 28 + y, 7.6, 7.4, R.ember, -.08).limb(13, 25 + y, 2, k ? 9 : 7, (k ? 14 : 20) - y * (k ? 0 : 2), 1.8, R.ember);
  if (k) { s.limb(27, 25 + y, 2.1, 38, 20 + y, 1.9, R.ember); [[45, 16], [46, 20.4], [44, 24]].forEach(function (q) { s.limb(38, 20 + y, 1.3, q[0], q[1] + y, .6, R.slag, .3); }); } else s.limb(27, 25 + y, 2, 33, 20 + y * 2, 1.8, R.ember);
  s.ball(20 + v * .5, 17 + y, 9, 7.8, R.ember, .02).limb(13, 12 + y, 2.2, 8.5, 4 + y, .8, R.slag, .1).limb(27, 12 + y, 2.2, 31.5, 4 + y, .8, R.slag, .1); s.lit = true;
  s.poly([[14 + v, 14 + y], [18.5 + v, 16.5 + y], [18.5 + v, 19 + y], [14 + v, 18 + y]], R.ember, 1.2, 1.2).poly([[26 + v, 14 + y], [21.5 + v, 16.5 + y], [21.5 + v, 19 + y], [26 + v, 18 + y]], R.ember, 1.2, 1.2); s.lit = false; s.dot(16.4 + v * 1.5, 16.5 + y, '#2a0812', 1, 2).dot(23 + v * 1.5, 16.5 + y, '#2a0812', 1, 2);
  s.poly([[15 + v, 21 + y], [25 + v, 21 + y], [20 + v, (k ? 27 : 24.5) + y]], R.slag, 0, 0).dot(17 + v, 21 + y, '#fff0a0', 1, k ? 2 : 1).dot(22 + v, 21 + y, '#fff0a0', 1, k ? 2 : 1).limb(20, 9 + y, 2, 20 + (k ? -3 : y), 2, .8, R.ember, .35);
  return s.render('#260612');
}
function golem(a) {
  a = a || {}; var s = body(a), y = Math.sin((a.t || 0) * 6.283) * .6, v = a.turn ? 1.6 : 0, k = a.hit;
  s.limb(13.5, 31, 4.6, k ? 9.5 : 12.5, 38, 4.4, R.slag).limb(26.5, 31, 4.6, k ? 29.5 : 27.5, 38, 4.4, R.slag);
  s.ball(20, 23 + y, 13, 11, R.slag, .02).ball(6.6, 20 + y, 5.6, 5.6, R.slag, .06).limb(5.4, 23 + y, 4, 5, 32 + y, 5, R.slag);
  if (k) s.ball(33.4, 20, 5.8, 5.6, R.slag, .06).limb(34, 21, 4.4, 45, 23, 5.4, R.slag, .04).ball(47.6, 23, 6.6, 6.4, R.slag, .1); else s.ball(33.4, 20 + y, 5.6, 5.6, R.slag, .06).limb(34.6, 23 + y, 4, 35, 32 + y, 5, R.slag);
  s.ball(20 + v * .5, 10.6 + y, 7.4, 6.6, R.slag, .08); s.lit = true;
  [[20, 19, 16, 24], [16, 24, 21, 27], [21, 27, 18, 32], [16, 24, 10, 23], [21, 27, 28, 25], [5, 27, 8, 31]].concat(k ? [[44, 20, 48, 24], [48, 24, 52, 21], [48, 24, 47, 28]] : [[33, 26, 36, 31]]).forEach(function (q) { s.limb(q[0], q[1] + y, .8, q[2], q[3] + y, .7, R.ember, .45); });
  s.poly([[15 + v, 9 + y], [19 + v, 10.6 + y], [15 + v, 12.6 + y]], R.ember, 1.1, 1).poly([[25 + v, 9 + y], [21 + v, 10.6 + y], [25 + v, 12.6 + y]], R.ember, 1.1, 1); s.lit = false;
  return s.render('#0c0810');
}
// bosses: 96x96, feet at y = 92. hit: the weapon comes down in front of him, on 128x120. hurt: reeling, eyes dim
function bulk(a) { var s = new Sprite(a.hit ? 128 : 96, a.hit ? 120 : 96); if (a.hit) s.ox = 16; return s; }
function boneKing(a) {
  a = a || {}; var k = a.hit, u = a.hurt, s = bulk(a), y = k ? 3 : u ? 3 : Math.sin((a.t || 0) * 6.283) * 1.4, i, h = u ? 5 : 0, H = y - (u ? 2 : 0), f = k ? 5 : 0;
  s.poly([[22, 34 + y], [74, 34 + y], [88 + f, 92], [66, 88], [48, 93], [30, 88], [8 - f, 92]], R.violet, .42, .06);
  s.ball(48, 58 + y, 21, 20, R.iron, .04).poly([[40, 44 + y], [56, 44 + y], [54, 84 + y], [42, 84 + y]], R.violet, .75, .3);
  for (i = 0; i < 4; i++) s.limb(34 + i, 48 + i * 6 + y, 1.9, 62 - i, 48 + i * 6 + y, 1.9, R.bone, .02);
  s.ball(24, 40 + y, 13, 10.6, R.iron, .14).ball(72, 40 + y, 13, 10.6, R.iron, .14);
  [[14, 33, 6, 20], [22, 29, 18, 14], [74, 29, 78, 14], [82, 33, 90, 20]].forEach(function (q) { s.limb(q[0], q[1] + y, 3, q[2], q[3] + y, 1, R.bone); });
  if (!k) s.limb(18, 46 + y, 4, u ? 6 : 12, (u ? 54 : 62) + y, 3.4, R.bone).ball(u ? 5 : 12, (u ? 54 : 64) + y, 4.6, 4.6, R.bone).limb(78, 46 + y, 4, 83, 60 + y, 3.4, R.bone).ball(83, 62 + y, 4.6, 4.6, R.bone).limb(83, 90, 2, 84, 16 + y, 2, R.iron, .1).poly([[70, 16 + y], [84, 6 + y], [94, 12 + y], [95, 28 + y], [86, 22 + y], [76, 24 + y]], R.steel, 1, .35);
  s.ball(48 + h, 26 + H, 14.6, 14, R.bone, .05).poly([[40 + h, 34 + H], [56 + h, 34 + H], [54 + h, (k || u ? 48 : 44) + H], [42 + h, (k || u ? 48 : 44) + H]], R.bone, .62, .36);
  s.ball(42 + h, 26 + H, 4, 5, R.violet, -.6).ball(54.4 + h, 26 + H, 4, 5, R.violet, -.6); s.lit = true; s.ball(42 + h, 27 + H, k ? 2.8 : 1.8, k ? 3 : u ? 1.2 : 2.2, R.ghost, u ? .1 : .5).ball(54.4 + h, 27 + H, k ? 2.8 : 1.8, k ? 3 : u ? 1.2 : 2.2, R.ghost, u ? .1 : .5); s.lit = false; s.dot(47 + h, 32 + H, '#2a1c30', 3, 3);
  for (i = 0; i < 5; i++) s.dot(42 + i * 3 + h, 38 + H, '#40364a', 1, k || u ? 8 : 5);
  s.poly([[33, 17], [63, 17], [64, 11], [66, 1], [58, 9], [55, 0], [48, 8], [41, 0], [38, 9], [30, 1], [32, 11]].map(function (q) { return [q[0] + h * 1.3, q[1] + H + (u ? (q[0] - 48) * .12 : 0)]; }), R.brass, .95, .4);
  s.ball(48 + h * 1.3, 13.5 + H, 2.6, 2.4, R.red, .2).ball(38 + h * 1.3, 14 + H, 1.7, 1.7, R.ghost, .2).ball(58 + h * 1.3, 14 + H, 1.7, 1.7, R.ghost, .2);
  if (k) s.limb(58, 36, 2, 48, 104, 2, R.iron, .12).poly([[24, 92], [40, 84], [56, 86], [72, 96], [74, 108], [60, 102], [48, 114], [36, 102], [22, 106]], R.steel, 1.1, .4).limb(76, 46, 4.4, 62, 58, 3.6, R.bone).ball(57, 58, 5, 4.8, R.bone, .05).limb(20, 46, 4.4, 40, 70, 3.6, R.bone).ball(51, 72, 5, 4.8, R.bone, .05).limb(40, 70, 3.4, 49, 72, 3.2, R.bone);
  return s.render();
}

function warden(a) {
  a = a || {}; var k = a.hit, u = a.hurt, s = bulk(a), y = k ? 3 : u ? 3 : Math.sin((a.t || 0) * 6.283) * 1.4, w = Math.sin((a.t || 0) * 6.283 + 1) * 2, i, h = u ? 5 : 0, H = y - (u ? 1 : 0), f = k ? 4 : 0;
  for (i = 0; i < 7; i++) s.limb(18 + i * 10, 62 + y, 4, 12 + i * 12 + (i & 1 ? w : -w) + (i - 3) * f * .5, 91, 2, R.moss, -.08);
  s.ball(48, 60 + y, 27, 25, R.teal, -.08); if (!k) s.limb(24, 42 + y, 8, u ? 6 : 13, (u ? 58 : 66) + y, 7, R.teal, -.04).limb(72, 42 + y, 8, 82, 62 + y, 7, R.teal, -.04);
  s.ball(24, 40 + y, 11, 9, R.brass, 0).ball(72, 40 + y, 11, 9, R.brass, 0); if (!k) s.ball(u ? 7 : 12, (u ? 62 : 70) + y, 7, 6.4, R.brass, -.05).ball(83, 66 + y, 7, 6.4, R.brass, -.05);
  s.ball(48, 62 + y, 12, 12, R.brass, -.05); s.lit = !u; s.ball(48, 62 + y, 8.4, 8.4, R.ghost, u ? -.25 : .1); s.lit = false; s.limb(48, 55 + y, 1, 48, 69 + y, 1, R.iron).limb(41, 62 + y, 1, 55, 62 + y, 1, R.iron);
  if (!k) s.limb(84, 12 + y, 2.6, 84, 78 + y, 2.6, R.iron, .12).ball(84, 9 + y, 5, 5, R.iron, .15).limb(75, 21 + y, 2, 93, 21 + y, 2, R.iron, .12).limb(84, 80 + y, 3, 71, 71 + y, 2, R.iron, .12).limb(84, 80 + y, 3, 95, 71 + y, 2, R.iron, .12);
  s.ball(48 + h, 27 + H, 21, 20, R.brass, .02).ball(48 + h, 28 + H, 14, 13, R.iron, .06).ball(48 + h, 28 + H, 11.4, 10.6, R.ghost, u ? -.4 : -.22); s.lit = true; s.ball(43 + h, 28 + H, k ? 3.4 : 2.6, k ? 4.2 : u ? 1.4 : 3.4, R.ghost, u ? .2 : .8).ball(53 + h, 28 + H, k ? 3.4 : 2.6, k ? 4.2 : u ? 1.4 : 3.4, R.ghost, u ? .2 : .8); s.lit = false;
  s.limb(48 + h, 15 + H, 1.2, 48 + h, 41 + H, 1.2, R.iron, .1).ball(27.4 + h, 28 + H, 3.4, 5.6, R.brass, .08).ball(68.6 + h, 28 + H, 3.4, 5.6, R.brass, .08);
  for (i = 0; i < 8; i++) { var t = i / 8 * 6.283; s.ball(48 + h + Math.cos(t) * 17.4, 28 + H + Math.sin(t) * 16.4, 1.7, 1.7, R.brass, .3); }
  s.ball(48 + h, 6.6 + H, 7, 3.6, R.brass, .12).ball(37 + h, 12 + H, 4, 3, R.moss, .1).ball(62 + h, 14 + H, 3, 2.4, R.crab, .1).ball(34, 46 + y, 3.4, 2.6, R.moss, .1);
  if (u) s.limb(40 + h, 20 + H, .6, 46 + h, 27 + H, .6, R.ghost, .7).limb(46 + h, 27 + H, .6, 43 + h, 34 + H, .6, R.ghost, .7);
  if (k) s.limb(58, 48, 3, 48, 104, 3, R.iron, .14).limb(38, 56, 2.2, 74, 62, 2.2, R.iron, .14).limb(48, 107, 3.6, 28, 92, 2.6, R.iron, .16).limb(48, 107, 3.6, 69, 95, 2.6, R.iron, .16).poly([[22, 94], [27, 84], [34, 93]], R.iron, 1, .6).poly([[63, 95], [72, 86], [75, 98]], R.iron, .9, .5).limb(73, 44, 8, 66, 64, 7, R.teal, -.04).ball(59, 68, 7, 6.4, R.brass, 0).limb(23, 44, 8, 36, 74, 7, R.teal, -.04).ball(49, 82, 7, 6.4, R.brass, 0);
  return s.render('#061018');
}
function titan(a) {
  a = a || {}; var k = a.hit, u = a.hurt, s = bulk(a), y = k ? 3 : u ? 3 : Math.sin((a.t || 0) * 6.283) * 1.2, h = u ? 5 : 0, H = y - (u ? 2 : 0), i;
  s.limb(34, 72, 10, k ? 27 : 31, 86, 10, R.slag, -.02).limb(62, 72, 10, k ? 69 : 65, 86, 10, R.slag, -.02);
  s.ball(48, 52 + y, 31, 27, R.slag, .02).ball(48, 54 + y, 14, 14, R.iron, .1); s.lit = true; s.ball(48, 54 + y, 10.6, 10.6, R.ember, u ? -.1 : .3).ball(48, 55 + y, 5.6, 5.6, R.ember, u ? .3 : .8); s.lit = false;
  for (i = -1; i < 2; i++) s.limb(48 + i * 6, 44 + y, 1.3, 48 + i * 6, 65 + y, 1.3, R.iron, .1);
  s.ball(15, 38 + y, 13, 12, R.slag, .08).ball(81, 38 + y, 13, 12, R.slag, .08); if (!k) s.limb(12, 46 + y, 8, u ? 9 : 10, (u ? 58 : 68) + y, 10, R.slag, .02).limb(84, 46 + y, 8, 86, 66 + y, 9, R.slag, .02).limb(86, 90, 2.6, 86, 24 + y, 2.6, R.iron, .15).poly([[70, 8 + y], [95, 8 + y], [95, 27 + y], [70, 27 + y]], R.iron, 1, .45).poly([[68, 5 + y], [73, 5 + y], [73, 30 + y], [68, 30 + y]], R.brass, .9, .4);
  s.ball(48 + h, 21 + H, 15, 13, R.slag, .08).limb(35 + h, 14 + H, 4.6, 24 + h, 3 + H, 1.6, R.iron, .15).limb(61 + h, 14 + H, 4.6, 66 + h, 2 + H, 1.6, R.iron, .15); s.lit = true; var e = u ? .5 : 1.2;
  s.poly([[37 + h, 18 + H], [46 + h, 22 + H], [45 + h, 26 + H], [37 + h, 24 + H]], R.ember, e, e - .2).poly([[59 + h, 18 + H], [50 + h, 22 + H], [51 + h, 26 + H], [59 + h, 24 + H]], R.ember, e, e - .2).poly([[40 + h, 29 + H], [56 + h, 29 + H], [53 + h, (k ? 36 : 33) + H], [43 + h, (k ? 36 : 33) + H]], R.ember, .9, .6); s.lit = false;
  for (i = 0; i < 4; i++) s.dot(42 + i * 4 + h, 29 + H, '#17121b', 2, 3); s.lit = true;
  [[27, 42, 33, 50], [33, 50, 30, 60], [69, 42, 63, 50], [63, 50, 67, 62], [10, 34, 16, 41], [16, 41, 12, 47], [80, 33, 86, 42], [34, 76, 31, 84], [63, 76, 66, 84]].concat(k ? [] : [[8, 62, 14, 69]]).concat(u ? [[40, 34, 34, 44], [58, 70, 66, 76], [24, 56, 34, 66]] : []).forEach(function (q) { s.limb(q[0], q[1] + y, 1, q[2], q[3] + y, 1, R.ember, u ? .7 : .45); }); s.lit = false;
  if (k) s.limb(56, 46, 3, 49, 96, 3, R.iron, .16).poly([[24, 88], [72, 88], [72, 112], [24, 112]], R.iron, 1.05, .45).poly([[20, 85], [28, 85], [28, 115], [20, 115]], R.brass, .95, .4).poly([[68, 85], [76, 85], [76, 115], [68, 115]], R.brass, .85, .35).limb(82, 44, 8.4, 70, 62, 8, R.slag, .02).ball(60, 66, 9, 8, R.slag, .08).limb(14, 44, 8.4, 28, 70, 8, R.slag, .02).ball(44, 78, 9, 8, R.slag, .08);
  return s.render('#0c0810');
}

// ---- items, 24x24
function item(k) {
  var s = new Sprite(24, 24);
  if (k === 'k' || k === 'm') { var c = k === 'k' ? R.brass : R.ghost;
    s.ball(8, 8, 6, 6, c, .05); if (k === 'k') { for (var y = 6; y < 10; y++) for (var x = 6; x < 10; x++) s.p[y * 24 + x] = undefined; } else { for (y = 0; y < 24; y++) for (x = 0; x < 24; x++) if (Math.hypot(x - 10.5, y - 6) < 3.9) s.p[y * 24 + x] = undefined; }
    s.limb(11.5, 11.5, 1.6, 20, 20, 1.6, c, .1).limb(17, 17, 1.2, 20, 14, 1.2, c, .1).limb(19.6, 19.6, 1.2, 22, 17, 1.2, c, .1); }
  if (k === 'h') s.ball(12, 15, 7.4, 7, R.red, .08).ball(12, 10.6, 5.4, 2, R.red, .4).limb(12, 8, 2.6, 12, 4, 2.4, R.ghost, .1).ball(12, 3, 2.6, 1.8, R.wood, .1).dot(8, 13, '#ffffff', 2, 3);
  if (k === 'a') s.poly([[3, 15], [15, 15], [21, 11], [9, 11]], R.steel, .95, .7).poly([[3, 15], [15, 15], [15, 20], [3, 20]], R.steel, .55, .3).poly([[15, 15], [21, 11], [21, 16], [15, 20]], R.steel, .35, .2).limb(8, 12, 1.4, 20, 2, 1, R.steel, .35).limb(6, 13.5, 1.2, 8.6, 11.4, 1.4, R.brass, .1);
  if (k === 'd') s.poly([[4, 3], [20, 3], [20, 12], [12, 22], [4, 12]], R.steel, .9, .35).poly([[7, 6], [17, 6], [17, 11], [12, 18], [7, 11]], R.teal, .8, .4).limb(12, 6, 1, 12, 17, .9, R.brass, .2);
  if (k === 'R') s.poly([[12, 1], [20, 8], [17, 19], [12, 23], [7, 19], [4, 8]], R.violet, 1, .45).poly([[12, 4], [16, 9], [12, 19], [8, 9]], R.violet, 1.25, .8).dot(9, 7, '#ffffff', 2, 2);
  return s.render();
}
// ---- the 18 relics, 24x24: what the violet crystal turns out to hold. Keyed by room id
var RELICS = {
  'w1-1': function (s) { s.limb(6, 20, 1.2, 15, 8, 1.1, R.wood, .25).ball(16.4, 6.4, 2.6, 3, R.iron, -.1).dot(17, 5, '#e85c20', 1, 1).limb(17, 3, .6, 19, 1.6, .5, R.iron, .3); },
  'w1-2': function (s) { s.ball(12, 13, 8, 8, R.brass, .1); hole(s, 12, 13, 5.4); s.limb(12, 5, 1.4, 12, 2.6, 1.4, R.brass, .1).dot(10, 20, '#4a2a1c', 1, 1).dot(17, 17, '#4a2a1c', 1, 1); },
  'w1-3': function (s) { s.ball(10, 12, 8, 5.2, R.red, .1).poly([[16, 12], [23, 6], [22, 12], [23, 18]], R.red, .8, .4).limb(9, 7.6, 1, 14, 5, .8, R.brass, .1).dot(5, 10, '#fff6d0', 2, 2).dot(5, 11, '#120a18', 1, 1); s.limb(9, 9, .6, 9, 15, .6, R.brass, .3).limb(13, 9, .6, 13, 15, .6, R.brass, .3); },
  'w1-4': function (s) { s.poly([[4, 3], [20, 3], [20, 21], [4, 21]], R.leather, .9, .5).poly([[6, 19], [20, 19], [20, 21], [6, 21]], R.bone, .9, .8).limb(6, 4, .7, 6, 18, .7, R.leather, -.2).poly([[9, 6], [17, 6], [17, 11], [9, 11]], R.bone, .8, .65).dot(10, 8, '#40364a', 6, 1).dot(10, 10, '#40364a', 4, 1).ball(18.6, 12, 1.6, 1.6, R.brass, .2); },
  'w1-5': function (s) { s.ball(9, 14, 5.6, 5.4, R.bone, .02).poly([[9, 9], [22, 9], [22, 13], [13, 14]], R.bone, .95, .6).ball(9, 14, 2, 2, R.bone, -.8).dot(15, 9, '#40364a', 2, 2).limb(4, 10, .8, 2, 5, .6, R.leather, .2).limb(2, 5, .6, 7, 3, .6, R.leather, .2); },
  'w1-6': function (s) { s.ball(12, 9, 6.4, 5.8, R.bone, .12).limb(8.4, 11, 2.8, 8, 19, 1.3, R.bone, .05).limb(15.6, 11, 2.8, 16, 19, 1.3, R.bone, 0).ball(12, 5.6, 2, 1, R.bone, -.2); },
  'w2-1': function (s) { s.poly([[2, 13], [22, 13], [18, 20], [6, 20]], R.bone, 1, .6).poly([[12, 2], [18, 13], [6, 13]], R.bone, 1.05, .75).limb(12, 3, .5, 12, 13, .5, R.bone, -.35).limb(2, 13, .5, 22, 13, .5, R.bone, -.3); },
  'w2-2': function (s) { s.poly([[3, 5], [9, 3], [15, 5], [21, 3], [21, 19], [15, 21], [9, 19], [3, 21]], R.bone, .85, .55).limb(9, 4, .5, 9, 19, .5, R.bone, -.4).limb(15, 5, .5, 15, 20, .5, R.bone, -.4).limb(5, 17, .6, 8, 12, .6, R.leather).limb(8, 12, .6, 13, 14, .6, R.leather).limb(13, 14, .6, 18, 8, .6, R.leather).limb(6, 8, .8, 11, 12, .8, R.red, .3).limb(11, 8, .8, 6, 12, .8, R.red, .3); },
  'w2-3': function (s) { s.limb(5, 21, 1.4, 11, 13, 1.3, R.steel, .1).limb(11, 13, 1.3, 13, 10, 2.2, R.steel, .1).limb(12, 9, .9, 9, 3, .7, R.steel, .2).limb(13, 9, .9, 13, 2, .7, R.steel, .2).limb(14, 9, .9, 18, 4, .7, R.steel, .2).limb(18, 4, .7, 21, 6, .7, R.steel, .1); },
  'w2-4': function (s) { s.ball(12, 12, 9, 9, R.red, .08); hole(s, 12, 12, 6); s.limb(12, 4, 1.4, 12, 20, 1.4, R.red, .05).limb(4, 12, 1.4, 20, 12, 1.4, R.red, .05).ball(12, 12, 3, 3, R.brass, .1).ball(12, 12, 1.2, 1.2, R.iron, -.2); },
  'w2-5': function (s) { s.ball(12, 11, 9, 9, R.brass, .05).ball(12, 11, 6.8, 6.8, K.blue, .1).ball(10, 9, 2.6, 2.2, K.ice, .5).limb(17, 18, 1.4, 20, 22, 1.3, R.brass); },
  'w2-6': function (s) { s.limb(12, 1, .6, 6, 6, .6, R.brass, .2).limb(12, 1, .6, 18, 6, .6, R.brass, .2).ball(7.4, 14, 5.6, 6.6, R.brass, .1).ball(16.6, 14, 5.6, 6.6, R.brass, .02).ball(7.4, 14, 3.4, 4.2, R.bone, .1).ball(16.6, 14, 3.4, 4.2, R.bone, .1); [[6, 13], [8, 13], [15, 13], [17, 13]].forEach(function (q) { s.dot(q[0], q[1], '#3a2c3c', 1, 1); }); s.dot(6, 16, '#3a2c3c', 3, 1).dot(15, 16, '#3a2c3c', 3, 1); },
  'w3-1': function (s) { s.ball(11, 15, 4.6, 6.6, R.ghost, .15).ball(12.4, 10, 5, 4.4, R.ghost, .2); [[7.4, 4.6, 1.5], [10.6, 3.2, 1.6], [13.8, 3.4, 1.5], [16.6, 5, 1.3], [18.4, 7.4, 1.1]].forEach(function (q) { s.ball(q[0], q[1], q[2], q[2], R.ghost, .25); }); s.dot(10, 9, '#ffffff', 2, 3); },
  'w3-2': function (s) { s.ball(12, 9.6, 8, 8.4, R.brass, .05).ball(12, 9.6, 6, 6.4, R.ghost, .12).limb(12, 18, 1.8, 12, 23, 1.5, R.brass).limb(10, 4, .5, 13, 9, .5, R.iron, -.1).limb(13, 9, .5, 9, 13, .5, R.iron, -.1).limb(13, 9, .5, 17, 11, .5, R.iron, -.1); },
  'w3-3': function (s) { s.ball(12, 12, 9, 9, R.brass, .05).ball(12, 12, 6.8, 6.8, R.brass, -.12).poly([[8, 9], [12, 6], [16, 9], [16, 17], [13.4, 17], [13.4, 13], [10.6, 13], [10.6, 17], [8, 17]], R.brass, 1.05, .8); },
  'w3-4': function (s) { s.ball(12, 20, 8, 2.6, R.iron, .1).limb(12, 19, 4, 12, 13, 3.6, R.bone, .05).limb(9, 14, 1.2, 8.6, 18, 1, R.bone, .1).ball(12, 11.4, 3.4, 1.2, R.bone, .2).limb(12, 11, .5, 12, 9, .5, R.iron); s.lit = true; s.ball(12, 6.4, 2.2, 3.6, R.ember, .3).ball(12, 7.6, 1, 1.8, R.ember, .8); s.lit = false; },
  'w3-5': function (s) { s.limb(12, 2, 1.3, 12, 14, 1.5, R.iron, .15).ball(12, 17.4, 5, 4.8, R.iron, .12).limb(9.4, 2, 1.2, 14.6, 2, 1.2, R.iron, .2).ball(12, 22, 1.6, 1.2, R.iron, 0); },
  'w3-6': function (s) { s.ball(12, 19.4, 8.4, 3.6, R.slag, .05).ball(8, 17.6, 3, 2.4, R.slag, .12).ball(16.4, 17.8, 3, 2.4, R.slag, .02); s.lit = true; s.ball(12, 13, 5, 5.6, R.ember, .15).ball(12, 14, 2.8, 3.4, R.ember, .75).limb(12, 9, 2, 13, 3, .6, R.ember, .35); s.lit = false; }
};
function hole(s, cx, cy, r) { for (var y = 0; y < s.h; y++) for (var x = 0; x < s.w; x++) if (Math.hypot(x + .5 - cx, y + .5 - cy) < r) s.p[y * s.w + x] = undefined; }
function relic(id) { var s = new Sprite(24, 24); RELICS[id](s); return s.render(); }
var STAR = ['....#....', '...###...', '...###...', '#########', '.#######.', '..#####..', '..#####..', '.###.###.', '.#.....#.'];
function star(on, small) {
  if (small) { var m = new Sprite(11, 11); m.map(1, 1, STAR, function () { return [on ? K.gold[3] : hex('#4a4668')]; }); if (on) m.dot(5, 1, K.gold[4], 1, 3).dot(2, 4, K.gold[4], 3, 1); return m.render(on ? '#5a2f16' : '#2a2742'); }
  var n = small ? 9 : 24, s = new Sprite(n, n), c = n / 2, p = []; for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, r = (i & 1 ? .46 : 1) * (c - .6); p.push([c + Math.cos(a) * r, c + .4 + Math.sin(a) * r]); }
  s.poly(p, on ? K.gold : ramp('#1a1830', '#24223e', '#2f2d50', '#3b3963', '#4a4878'), on ? 1.05 : .7, on ? .5 : .35); if (on && !small) s.dot(9, 7, '#ffffff', 2, 2); return s.render(on ? '#2a1408' : '#0b0a14'); }
// ---- the capes he can earn
var CAPES = { crimson: K.blood, teal: ramp('#06262c', '#0c4a50', '#168078', '#34c0a4', '#a0f4d8'), violet: ramp('#1c0c38', '#3c1c6c', '#6a34a8', '#a464e0', '#e4bcff'), gold: ramp('#4a240c', '#8c5414', '#d0902a', '#ffcf58', '#fff2b8'), bone: ramp('#3a3240', '#6e6268', '#a89c92', '#dcd2bc', '#fffbe8'), sea: K.blue, ember: ramp('#5c1408', '#a83410', '#f0701c', '#ffb23c', '#fff0a0'), steel: ramp('#1a2030', '#343e56', '#5a6884', '#8c9cb8', '#d4e0f0') };
// ---- the name of the game, letter by letter, struck in hot iron
var LETTERS = {
  W: ['1100011', '1100011', '1100011', '1100011', '1101011', '1101011', '1111111', '1110111', '1100011', '1000001'], A: ['0011100', '0111110', '1100011', '1100011', '1100011', '1111111', '1111111', '1100011', '1100011', '1100011'],
  R: ['1111100', '1111110', '1100011', '1100011', '1100110', '1111100', '1101100', '1100110', '1100011', '1100001'], I: ['111', '111', '010', '110', '110', '110', '110', '010', '111', '111'], O: ['0011100', '0111110', '1100011', '1100011', '1100011', '1100011', '1100011', '1100011', '0111110', '0011100'],
  L: ['1110000', '1100000', '1100000', '1100000', '1100000', '1100000', '1100000', '1100001', '1111111', '1111111'], E: ['1111111', '1111111', '1100000', '1100000', '1111100', '1111100', '1100000', '1100000', '1111111', '1111111'], G: ['0011110', '0111111', '1100001', '1100000', '1100000', '1100111', '1100111', '1100011', '0111111', '0011110'],
  N: ['1000011', '1100011', '1110011', '1111011', '1111111', '1101111', '1100111', '1100011', '1100011', '1100001'], D: ['1111100', '1111110', '1100011', '1100011', '1100011', '1100011', '1100011', '1100011', '1111110', '1111100'], S: ['0111110', '1111111', '1100001', '1110000', '0111110', '0011111', '0000111', '1000011', '1111111', '0111110'] };
function word(str, z) {      // z: art pixels to a letter pixel
  var wide = 0; str.split('').forEach(function (c) { wide += LETTERS[c][0].length + 1; }); var s = new Sprite(wide * z + 6, 10 * z + 6), at = 0;
  str.split('').forEach(function (c) { LETTERS[c].forEach(function (row, r) { row.split('').forEach(function (b, k) { if (b !== '1') return; for (var y = 0; y < z; y++) for (var x = 0; x < z; x++) {
    var v = (r * z + y) / (10 * z), up = !r || LETTERS[c][r - 1][k] !== '1', le = !k || row[k - 1] !== '1', dn = r === 9 || LETTERS[c][r + 1][k] !== '1', l = .78 - v * .3 + ((up && !y) || (le && !x) ? .34 : 0) - (dn && y === z - 1 ? .3 : 0);
    s.lit = v > .52; s.put(2 + (at + k) * z + x, 2 + r * z + y, v < .34 ? R.steel : v < .56 && (x + y + r) % 3 ? R.steel : v < .72 ? K.gold : K.emberL, v < .56 ? l : l - .12); } }); }); at += LETTERS[c][0].length + 1; });
  s.lit = false; return s.render('#0a0610');
}
root.ART = { T: T, R: R, K: K, CAPES: CAPES, relic: relic, star: star, word: word, Sprite: Sprite, hex: hex, look: 'ember', hero: hero, HERO: HERO, HEROES: HEROES, item: item, foes: { crypt: [skeleton, knight, wraith], deep: [crab, guard, function (a) { return eye(a, false); }], forge: [imp, golem, function (a) { return eye(a, true); }] }, bosses: { crypt: boneKing, deep: warden, forge: titan } };
})(typeof window !== 'undefined' ? window : globalThis);
