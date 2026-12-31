// Draws the tunnel, the oncoming moves and the player's character with canvas 2D.
// draw() takes a rectangle, so two players can sit side by side later.
import { ballAt, keeping, across, column, plan } from './judge.js';
import { figure, cleanLook } from './avatar.js';
const F = '"Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", sans-serif';
export const COL = { L: '#1f7bff', R: '#ff3d8b', jump: '#ff7a1a', turn: '#10313a', duck: '#7a3ff2', twist: '#00a878', step: '#ffcf1f', ink: '#10313a', cream: '#fff6df' };
const CAM_Y = 6.2, CAM_Z = 4.6, RAD = 4.5, MID = 2.5, FAR = 46, EDGE = 1.85;
const mix = (a, b, k) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * k)).join()})`; };
// The tunnel's colours: the wall in calm, livelier and big parts of a song, and the dark lines of the floor.
// Pink and blue are paler than the pink and blue of the moves, red is deeper, so that moves stand out.
export const TUNNELS = {
  teal: { name: 'Teal and red', low: ['#12a39a', '#0e8f8a'], mid: ['#12a39a', '#f2604c'], high: ['#f2604c', '#ffb52e'], line: '#0a5563' },
  pink: { name: 'Pink', low: ['#f9b3d0', '#f4a0c3'], mid: ['#f9b3d0', '#ea86b1'], high: ['#ffd3e4', '#ea86b1'], line: '#7a1f4c' },
  blue: { name: 'Blue', low: ['#8ecbf2', '#79bdea'], mid: ['#8ecbf2', '#5fa6da'], high: ['#c3e5fb', '#5fa6da'], line: '#143f73' },
  yellow: { name: 'Yellow', low: ['#fbd34f', '#f5c433'], mid: ['#fbd34f', '#eeae1c'], high: ['#ffe98f', '#eeae1c'], line: '#6b4a00' },
  green: { name: 'Green', low: ['#62bd55', '#53ad48'], mid: ['#62bd55', '#3a9138'], high: ['#a5dc7c', '#3a9138'], line: '#174f22' },
  white: { name: 'White', low: ['#ffffff', '#e9eef1'], mid: ['#ffffff', '#d5dee3'], high: ['#ffffff', '#c1ced6'], line: '#33505c' },
  red: { name: 'Red', low: ['#b8232b', '#a51c25'], mid: ['#b8232b', '#8c131d'], high: ['#d8403c', '#8c131d'], line: '#4d0a12' },
  lavender: { name: 'Lavender', low: ['#cdbcf5', '#bfabf0'], mid: ['#cdbcf5', '#a78fe4'], high: ['#e6dcff', '#a78fe4'], line: '#3f2a80' },
  peach: { name: 'Peach', low: ['#ffd0ae', '#fcc199'], mid: ['#ffd0ae', '#f3a876'], high: ['#ffe5d1', '#f3a876'], line: '#7a3413' },
  mint: { name: 'Mint', low: ['#bdf0dc', '#a9e6ce'], mid: ['#bdf0dc', '#84d3b5'], high: ['#dcfaee', '#84d3b5'], line: '#0f5a45' },
  midnight: { name: 'Midnight', low: ['#1c2547', '#232e58'], mid: ['#1c2547', '#37458a'], high: ['#37458a', '#5b4a9c'], line: '#0c1126' },
  rainbow: { name: 'Rainbow', low: ['#f8b4b4', '#fbd3a4', '#f7ec9f', '#b9e6b0', '#aed6f5', '#d3c0f3'], mid: ['#f39a9a', '#f9c186', '#f3e37c', '#9edb93', '#92c6ef', '#c0a7ec'], high: ['#ef8585', '#f7b06a', '#efdb5e', '#86d07a', '#79b8ea', '#b092e6'], line: '#3c3360' },
};
// The tunnel's shapes: corner points around the middle, y up, in circle radiuses. Each leaves room for the highest and widest balls.
// The time of beat k of the song, and the beat at time t. The tunnel changes colour, and the track has a line, on every beat.
// Before the first and after the last known beat the beats go on evenly.
export function grid(ch) {
  const spb = 60 / ch.bpm, B = ch.beats?.length > 1 ? ch.beats : [0, spb], n = B.length - 1;
  const beat = i => i < 0 ? B[0] + i * spb : i >= n ? B[n] + (i - n) * spb : B[Math.floor(i)] + (B[Math.floor(i) + 1] - B[Math.floor(i)]) * (i % 1);
  const at = t => { if (t < B[0]) return (t - B[0]) / spb; if (t >= B[n]) return n + (t - B[n]) / spb; let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (B[m] <= t) a = m; else b = m; } return a + (t - B[a]) / (B[b] - B[a]); };
  return { beat: at, time: beat, ring: t => Math.floor(at(t) + 1e-6) };
}
// How big the tunnel is drawn so that its wall touches both edges of the track. Then every colour edge of the wall ends at the
// track's beat line of the same beat. q: a shape's points, or nothing for a circle. The size is taken from the camera, so the view stays the same.
export function fit(q) {
  const ox = 0, oy = (CAM_Y - MID) / RAD, dx = EDGE / RAD, dy = -CAM_Y / RAD; // the line of sight through the edge of the track
  if (!q) { const a = dx * dx + dy * dy, b = 2 * oy * dy, c = oy * oy - 1; return 1 / ((-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a)); }
  let far = 0; q.forEach(([ax, ay], i) => {
    const [bx, by] = q[(i + 1) % q.length], ex = bx - ax, ey = by - ay, det = ex * dy - dx * ey; if (Math.abs(det) < 1e-9) return;
    const l = (ex * (ay - oy) - ey * (ax - ox)) / det, m = (dx * (ay - oy) - dy * (ax - ox)) / det; if (m >= -1e-9 && m <= 1 + 1e-9) far = Math.max(far, l);
  }); return far ? 1 / far : 1;
}
// The hole that a ring of the wall leaves open: the shape's points, with a straight floor where the track runs, so that no wall ever stands on the track.
const holes = {};
export function hole(name) {
  const q = SHAPES[name].points, size = fit(q), px = EDGE / RAD / size, py = (CAM_Y - MID) / RAD - CAM_Y / RAD / size; if (!q) return { size };
  return holes[name] ||= { size, pts: q.flatMap(([a, b], i) => {
    const [c, d] = q[(i + 1) % q.length], cut = []; if (b < 0 && d < 0) for (const x of c > a ? [-px, px] : [px, -px]) if ((a < x) !== (c < x)) cut.push([x, Math.min(py, b + (d - b) * (x - a) / (c - a))]);
    const top = b > 0 && Math.abs(a) < 0.45 ? Math.max(b, 0.95) : b; // a dent in the roof stays above the camera, or it would hide the track
    return [[a, b < 0 && Math.abs(a) < px ? Math.min(b, py) : top], ...cut];
  }) };
}
const ring = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * 2 * Math.PI, i));
export const SHAPES = {
  round: { name: 'Round' },
  square: { name: 'Square', points: [[-1, 1], [1, 1], [1, -1], [-1, -1]] },
  hexagon: { name: 'Hexagon', points: ring(6, a => [Math.cos(a) * 1.15, Math.sin(a) * 1.15]) },
  triangle: { name: 'Triangle', points: [[0, 1.75], [1.85, -1], [-1.85, -1]] },
  star: { name: 'Star', points: ring(10, (a, i) => [Math.sin(a) * (i % 2 ? 0.92 : 1.6), Math.cos(a) * (i % 2 ? 0.92 : 1.6)]) },
  heart: { name: 'Heart', points: ring(60, a => [1.5 * Math.sin(a) ** 3, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 11 + 0.25]) },
  diamond: { name: 'Diamond', points: [[0, 1.65], [1.5, 0], [0, -1.65], [-1.5, 0]] },
  flower: { name: 'Flower', points: ring(96, a => { const q = 1.2 + 0.2 * Math.cos(a * 6); return [Math.sin(a) * q, Math.cos(a) * q]; }) },
  arch: { name: 'Arch', points: [[-1.05, -1], ...ring(48, (a, i) => { const q = i / 47 * Math.PI; return [-Math.cos(q) * 1.05, 0.2 + Math.sin(q) * 1.05]; }), [1.05, -1]] },
  cat: { name: 'Cat', points: [[0.3, 0.98], [0.82, 1.62], [1.02, 0.45], ...ring(40, (a, i) => { const q = 1.2 + i / 39 * (2 * Math.PI - 2.4); return [Math.sin(q) * 1.1, Math.cos(q) * 1.02]; }), [-1.02, 0.45], [-0.82, 1.62], [-0.3, 0.98]] },
};
let shape = 'round';
export const setShape = k => shape = SHAPES[k] ? k : 'round';
let tunnel = 'teal';
export const setTunnel = k => tunnel = TUNNELS[k] ? k : 'teal';
const LIGHT = '#fff3bf';

export class Renderer {
  constructor(g, look = cleanLook()) { this.g = g; this.look = look; this.fx = []; this.word = null; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; }
  setChart(chart) {
    this.chart = chart; this.fx = []; this.word = null;
    this.items = plan(chart).map(m => ({ m, lane: m.base })); // balls sit around the lane the body is in
    this.split = this.items.some(i => i.m.z); // only then is the figure's front foot worth showing
    // Balls for the same hand that follow each other across the body are joined by a line.
    const last = {}; for (const it of this.items) if (it.m.hand) { const p = last[it.m.hand]; if (p && it.m.t - p.m.t < 1.3 && it.m.t > p.m.t && across(it.m) !== across(p.m)) it.from = p; last[it.m.hand] = it; }
    const n = {}; for (const { m } of this.items) n[m.t] = (n[m.t] || 0) + 1;
    // No words for quick footwork: nobody can read that fast.
    const times = Object.keys(n).map(Number).sort((a, b) => a - b); this.fast = new Set(times.filter((t, i) => times[i + 1] - t < 0.42 && t - times[i - 1] < 0.42));
    this.pairs = Object.keys(n).filter(t => n[t] > 1).map(Number);
  }
  view(x, y, w, h, zoom = 1) { // zoom moves closer to the figure and keeps the feet where they are
    const f = Math.min(h * 0.5, w * 0.8), feet = y + h * 0.2 + CAM_Y * f / CAM_Z; this.v = { x, y, w, h, f: f * zoom, cx: x + w / 2, hy: feet - CAM_Y * f * zoom / CAM_Z };
  }
  p(x, y, z) { // world to screen, with a gentle bend in the distance
    const v = this.v, d = Math.max(0.35, z + CAM_Z), s = v.f / d, far = Math.max(0, z);
    return [v.cx + x * s + (this.bend || 0) * far * far * 0.022 * s, v.hy + (CAM_Y - y) * s, s];
  }
  poly(pts, fill) { const g = this.g; g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.fillStyle = fill; g.fill(); }
  text(s, x, y, px, fill, align = 'center', edge = COL.ink) {
    const g = this.g; g.font = `${Math.round(px)}px ${F}`; g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if (edge) { g.strokeStyle = edge; g.lineWidth = px * 0.16; g.strokeText(s, x, y); }
    g.fillStyle = fill; g.fillText(s, x, y);
  }
  burst(m, grade) {
    if (m.type === 'keep') { // the end of a hold
      const it = this.items?.find(i => i.m.t === m.from && i.m.hand === m.hand && i.m.foot === m.foot && i.m.keep); if (it) it.kept = grade;
      const b = m.hand && ballAt(m); if (grade !== 'miss') this.fx.push({ x: b ? m.base + b[0] : m.x, y: b ? 2.65 + b[1] : 0.2, c: COL[m.hand || m.foot], at: performance.now(), big: grade === 'perfect' });
      this.word = { s: grade === 'miss' ? 'Let go' : 'Held!', c: grade === 'miss' ? '#ffc9bd' : COL.step, at: performance.now() }; return;
    }
    const it = this.items?.find(i => i.m.t === m.t && i.m.type === m.type && i.m.hand === m.hand && i.m.foot === m.foot), lane = it ? it.lane : 0;
    let x = m.type === 'step' ? it?.m.x ?? m.lane : lane, y = 0.2, c = COL[m.type] || COL.step;
    if (m.hand) { const b = ballAt(m); x += b[0]; y = 2.65 + b[1]; c = COL[m.hand]; } else if (m.foot) { c = COL[m.foot]; if (m.type === 'lift') x += m.foot === 'L' ? -0.27 : 0.27; } else if (m.type === 'duck') y = 2.6; else if (m.type === 'twist') y = 3.6;
    if (it) it.done = grade;
    if (grade !== 'miss') this.fx.push({ x, y, c, at: performance.now(), big: grade === 'perfect' });
    this.word = { s: grade === 'perfect' ? 'Perfect!' : grade === 'good' ? 'Good!' : 'Missed', c: grade === 'perfect' ? COL.step : grade === 'good' ? '#fff' : '#ffc9bd', at: performance.now() };
  }

  // The hole in the wall at depth z on the screen, added to the path that is being made.
  ringAt(z) { const [x, y, s] = this.p(0, CAM_Y + (MID - CAM_Y) * this.hole.size, z); return { x, y, r: RAD * this.hole.size * s }; }
  hoop({ x, y, r }) {
    const g = this.g, q = this.hole.pts;
    if (q) { q.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + a * r, y - b * r)); g.closePath(); } else { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); g.closePath(); }
  }
  // Can a point at this depth be seen, or does a nearer wall hide it in the bend?
  seen([X, Y], z) {
    const q = this.hole.pts; return this.rings.every(o => {
      if (o.z <= 0 || o.z >= z) return true; const a = (X - o.x) / o.r, b = (o.y - Y) / o.r; if (!q) return a * a + b * b < 1.01;
      let inside = false; for (let i = 0, k = q.length - 1; i < q.length; k = i++) if ((q[i][1] > b) !== (q[k][1] > b) && a < (q[k][0] - q[i][0]) * (b - q[i][1]) / (q[k][1] - q[i][1]) + q[i][0]) inside = !inside; return inside;
    });
  }
  draw(t, body, opt = {}) {
    const g = this.g, v = this.v, ch = this.chart, speed = this.speed = opt.speed || 5.5, spb = 60 / ch.bpm;
    this.bend = this.calm ? 0 : Math.sin(t * 0.35) * 0.35;
    g.save(); g.beginPath(); g.rect(v.x, v.y, v.w, v.h); g.clip();
    const sec = ch.sections.find(s => t < s.end) || ch.sections[ch.sections.length - 1], T = TUNNELS[this.tunnel || tunnel], wall = T[sec.energy] || T.mid;
    const G = grid(ch), now = opt.pulse === undefined ? G.beat(t) : opt.pulse / spb, beat = Math.max(0, 1 - (((now % 1) + 1) % 1) * 2.2);
    this.hole = hole(this.shape || shape);
    const base = G.ring(t), edge = i => (G.time(base + i) - t) * speed, first = Math.floor(-CAM_Z / speed / spb) - 1, NEAR = -CAM_Z + 0.5; let last = 0; while (edge(last) < FAR) last++;
    const list = (this.items || []).filter(i => { const z = (i.m.t - t) * speed; return z < FAR * 0.8 && z > -2.6 - (i.m.hold || 0) * speed && !(i.done && i.done !== 'miss'); }).sort((a, b) => b.m.t - a.m.t);
    const show = (it, z) => { g.globalAlpha = z < 0 ? Math.max(0, 1 + z / 2.6) * 0.7 : Math.min(1, (FAR * 0.8 - z) / 6); this.item(it, z, t); g.globalAlpha = 1; }, DEEP = 9;
    const deep = list.map(it => ({ z: (it.m.t - t) * speed, it })).filter(o => o.z > DEEP), bars = (this.pairs || []).map(p => (p - t) * speed).filter(z => z > 0 && z < FAR * 0.6);
    // From the far end to the near one, each layer over the one behind it: the light, then for every beat a piece of wall, its piece of track and
    // the moves on it. The wall is everything around the hole at its far end, so in a bend it hides what is behind it.
    g.fillStyle = mix('#fff3bf', '#ffffff', beat); g.fillRect(v.x, v.y, v.w, v.h); this.rings = [];
    for (let i = last - 1; i >= first; i--) {
      const z1 = edge(i + 1), z0 = Math.max(NEAR, edge(i)); if (z1 <= z0) continue;
      const end = i === last - 1, o = this.ringAt(end ? FAR : z1), k = Math.min(1, Math.max(0, z0 / FAR)), far = Math.min(z1, FAR); if (!end) this.rings.push({ ...o, z: z1 });
      g.beginPath(); g.rect(v.x, v.y, v.w, v.h); this.hoop(o); g.fillStyle = mix(wall[(((i + base) % wall.length) + wall.length) % wall.length], LIGHT, k ** 0.8); g.fill('evenodd');
      this.poly([this.p(-EDGE, 0, z0), this.p(EDGE, 0, z0), this.p(EDGE, 0, far), this.p(-EDGE, 0, far)], mix(T.line, LIGHT, k));
      for (const l of [-1, 0, 1]) this.poly([this.p(l - 0.46, 0, z0), this.p(l + 0.46, 0, z0), this.p(l + 0.46, 0, far), this.p(l - 0.46, 0, far)], mix(((i + base) & 1) ? '#ffeec4' : COL.cream, LIGHT, k));
      if (z1 < FAR * 0.7) { g.globalAlpha = 0.6 * (1 - Math.max(0, z1) / FAR); this.poly([this.p(-EDGE, 0, z1 - 0.05), this.p(EDGE, 0, z1 - 0.05), this.p(EDGE, 0, z1 + 0.05), this.p(-EDGE, 0, z1 + 0.05)], T.line); g.globalAlpha = 1; }
      const here = z => z - 0.5 >= edge(i) && z - 0.5 < z1;
      // A bright bar joins moves that belong together.
      for (const z of bars) if (here(z)) for (const [e, c] of [[0.2, T.line], [0.12, '#fff']]) this.poly([this.p(-EDGE, 0, z - e), this.p(EDGE, 0, z - e), this.p(EDGE, 0, z + e), this.p(-EDGE, 0, z + e)], c);
      for (const d of deep) if (here(d.z)) show(d.it, d.z);
    }
    // Where the buttons land.
    if (!ch.seated) for (const l of [-1, 0, 1]) { const f = body ? ['L', 'R'].filter(k => column(body, k) === l) : []; this.pad(l, 0, 0.44, null, f.length ? 1 : 0.45, f.length === 1 ? f[0] : null); }

    for (const it of (this.items || []).filter(i => i.m.keep && !i.kept && i.m.t - t < FAR * 0.8 / speed && i.m.t + i.m.keep > t).reverse()) this.ribbon(it, t, body);
    let drawn = false;
    for (const it of list) {
      const z = (it.m.t - t) * speed;
      if (z <= 0 && !drawn) { drawn = true; if (body) this.avatar(body); }
      if (z <= DEEP) show(it, z);
    }
    if (!drawn && body) this.avatar(body);
    this.effects(); if (!opt.quiet) this.prompt(t, list, spb);
    g.restore();
  }
  // A hold: a line from the button or ball to the moment to let go. It gets brighter while the player holds.
  ribbon({ m, lane }, t, body) {
    const g = this.g, z0 = (m.t - t) * this.speed, whole = Math.min(FAR * 0.8, (m.t + m.keep - t) * this.speed), a = Math.max(0, z0), c = COL[m.hand || m.foot], on = z0 <= 0 && body && keeping(body, m), late = z0 < -0.35 * this.speed && !on;
    let x = m.x, y = 0.03, w = 0.2;
    if (m.hand) { const b = ballAt(m); x = (z0 <= 0 && body ? (body.lSh[0] + body.rSh[0]) / 2 : lane) + b[0]; y = 2.65 + b[1]; w = 0.17; }
    let z1 = Math.max(0, whole); while (z1 > 9 && z1 > a && !this.seen(this.p(x, y, z1), z1)) z1 -= 0.5; if (z1 <= a) return; // the part behind the bend is hidden
    const n = Math.max(1, Math.ceil((z1 - a) / 1.5)), side = (s, w) => Array.from({ length: n + 1 }, (_, i) => this.p(x + s * w, y, a + (z1 - a) * i / n)), band = (w, c) => this.poly([...side(-1, w), ...side(1, w).reverse()], c);
    g.save(); g.globalAlpha = late ? 0.4 : 0.92; band(w + 0.07, on ? COL.step : '#fff'); band(w, c); if (on) { g.globalAlpha = 0.45; band(w * 0.4, '#fff'); }
    g.globalAlpha = late ? 0.4 : 1; const e = this.p(x, y, z1), r = (w + 0.09) * e[2]; // the end: a bar across
    if (whole < FAR * 0.8 && z1 === whole) { g.beginPath(); m.hand ? g.arc(e[0], e[1], r, 0, 7) : g.ellipse(e[0], e[1], r * 1.3, r * 0.55, 0, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = r * 0.35; g.strokeStyle = c; g.stroke(); }
    if (z0 <= 0) { // where the hand or foot has to stay
      const q = this.p(x, y, 0), R = (m.hand ? 0.42 : 0.4) * q[2] * (on && !this.calm ? 1 + 0.05 * Math.sin(t * 14) : 1);
      g.beginPath(); m.hand ? g.arc(q[0], q[1], R, 0, 7) : g.ellipse(q[0], q[1], R, R * 0.8, 0, 0, 7); g.lineWidth = 0.1 * q[2]; g.strokeStyle = on ? COL.step : c; if (on) { g.fillStyle = c; g.globalAlpha = 0.5; g.fill(); g.globalAlpha = 1; } g.stroke();
      this.text('HOLD', q[0], q[1] - R - 0.16 * q[2], 0.26 * q[2], on ? COL.step : '#fff');
    }
    g.restore();
  }
  pad(l, z, r, fill, alpha = 1, foot = null, away = false) {
    const g = this.g, a = this.p(l, 0, z), n = this.p(l, 0, z - r), f = this.p(l, 0, z + r), ry = (n[1] - f[1]) / 2, y = (n[1] + f[1]) / 2;
    g.save(); g.globalAlpha *= alpha;
    if (fill) {
      const h = 0.12 * a[2];
      g.beginPath(); g.ellipse(a[0], y, r * a[2], ry, 0, 0, 7); g.fillStyle = foot ? 'rgba(16,49,58,.75)' : '#c98300'; g.fill();
      g.beginPath(); g.ellipse(a[0], y - h, r * a[2], ry, 0, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 0.05 * a[2]; g.strokeStyle = '#fff'; g.stroke();
      g.fillStyle = foot ? '#fff' : COL.ink;
      if (foot) this.print(foot, a[0], y - h, r * a[2] * 0.8, ry * 0.8, fill, away);
      else for (const s of [-1, 1]) { g.beginPath(); g.ellipse(a[0] + s * 0.13 * a[2], y - h - ry * 0.12, 0.085 * a[2], ry * 0.42, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(a[0] + s * 0.12 * a[2], y - h + ry * 0.48, 0.06 * a[2], ry * 0.17, 0, 0, 7); g.fill(); }
    } else { g.beginPath(); g.ellipse(a[0], y, r * a[2], ry, 0, 0, 7); g.lineWidth = 0.06 * a[2]; g.strokeStyle = COL[foot] || COL.jump; g.stroke(); }
    g.restore();
  }
  print(foot, x, y, rx, ry, ink, away) { // one footprint lying on the button
    const g = this.g, s = foot === 'L' ? 1 : -1;
    g.save(); g.translate(x, y); g.scale(away ? -rx : rx, away ? -ry : ry); g.fillStyle = '#fff';
    g.beginPath(); g.ellipse(0, -0.22, 0.44, 0.62, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(-s * 0.04, 0.55, 0.32, 0.36, 0, 0, 7); g.fill();
    for (const [i, r] of [[0, 0.17], [1, 0.12], [2, 0.11], [3, 0.09]]) { g.beginPath(); g.ellipse(s * (0.32 - i * 0.23), -0.98 + i * 0.05, r, r, 0, 0, 7); g.fill(); }
    g.restore(); this.text(foot, x, y + ry * (away ? 0.2 : -0.12), Math.max(ry * 0.95, rx * 0.5), ink, 'center', null);
  }
  hand(side, x, y, r, fill, ink) { // an open hand seen from behind, thumb toward the middle
    const g = this.g, s = side === 'L' ? 1 : -1;
    g.save(); g.translate(x, y); g.scale(r * s, r); g.lineCap = 'round'; g.strokeStyle = g.fillStyle = fill; g.lineWidth = 0.23;
    for (const [a, b, c, d] of [[-0.36, 0, -0.48, -0.42], [-0.13, 0, -0.17, -0.66], [0.12, 0, 0.15, -0.68], [0.34, 0, 0.44, -0.5], [0.3, 0.4, 0.72, 0.02]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
    g.beginPath(); g.ellipse(0, 0.24, 0.49, 0.5, 0, 0, 7); g.fill(); g.restore(); this.text(side, x, y + r * 0.27, r * 0.74, ink, 'center', null);
  }
  label(s, x, y, z, size, c = '#fff', edge = null) { const [X, Y, k] = this.p(x, y, z); if (size * k > 7) this.text(s, X, Y, size * k, c, 'center', edge); }
  turn(m, x, z) { // a round arrow on a board above the buttons
    const g = this.g, [X, Y, s] = this.p(x, 3.3, z), r = 0.62 * s, d = m.turn === 'L' ? -1 : 1;
    g.beginPath(); g.arc(X, Y, r * 1.45, 0, 7); g.fillStyle = COL.step; g.fill(); g.lineWidth = r * 0.12; g.strokeStyle = COL.ink; g.stroke();
    g.save(); g.translate(X, Y); g.scale(d, 1); g.strokeStyle = g.fillStyle = COL.ink; g.lineWidth = r * 0.27; g.lineCap = 'butt';
    g.beginPath(); g.arc(0, 0, r, Math.PI * 0.85, Math.PI * 2.12); g.stroke();
    g.beginPath(); g.moveTo(r * 0.42, r * 0.3); g.lineTo(r * 1.36, r * 0.42); g.lineTo(r * 0.72, r * 0.98); g.closePath(); g.fill(); g.restore();
    this.label(m.back ? 'TURN' : 'BACK', x, 3.27, z, 0.42, COL.ink);
  }
  box(x0, x1, y0, y1, z, d, front, top) {
    const p = this.p.bind(this);
    if (y1 < CAM_Y) this.poly([p(x0, y1, z), p(x1, y1, z), p(x1, y1, z + d), p(x0, y1, z + d)], top);
    this.poly([p(x0, y0, z), p(x1, y0, z), p(x1, y1, z), p(x0, y1, z)], front);
  }
  chevron(x, y, z, r, up, c) {
    const [X, Y, s] = this.p(x, y, z), g = this.g, k = r * s, u = up ? -1 : 1;
    g.beginPath(); g.moveTo(X - k, Y - u * k * 0.45); g.lineTo(X, Y + u * k * 0.45); g.lineTo(X + k, Y - u * k * 0.45); g.lineWidth = k * 0.45; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = c; g.stroke();
  }
  item({ m, lane, from }, z, t) {
    const g = this.g;
    if (m.z) { // one long button for both feet, the front foot further up the tunnel
      if (m.foot === 'R' && this.items.some(i => i.m.t === m.t && i.m.foot === 'L' && i.m.z && !(i.done && i.done !== 'miss'))) return; // drawn with the left foot
      for (const [w, d, c] of [[0.47, 1.0, COL.ink], [0.42, 0.93, '#fff']]) this.poly([[-w, -d * 0.7], [-w * 0.6, -d], [w * 0.6, -d], [w, -d * 0.7], [w, d * 0.7], [w * 0.6, d], [-w * 0.6, d], [-w, d * 0.7]].map(([x, y]) => this.p(m.lane + x, 0.02, z + y)), c);
      for (const [foot, d] of m.z > 0 ? [['R', 0.47], ['L', -0.47]] : [['L', 0.47], ['R', -0.47]]) this.pad(m.lane + (foot === 'L' ? -0.08 : 0.08), z + d, 0.31, COL[foot], 1, foot);
      return;
    }
    if (m.type === 'step') { // two feet in one column get a narrower button each
      this.pad(m.x, z, m.x === m.lane ? 0.4 : 0.27, COL[m.foot], 1, m.foot, m.back);
      if (m.turn && m.foot === 'L') this.turn(m, lane, z);
      return;
    }
    if (m.type === 'lift') { // half a hurdle: only that foot goes over
      const s = m.foot === 'L' ? -1 : 1, x0 = lane + (s < 0 ? -0.62 : 0.06), c = COL[m.foot];
      this.box(x0, x0 + 0.56, 0, 0.42, z, 0.3 + (m.hold || 0) * 2, c, m.foot === 'L' ? '#8cbcff' : '#ff9cc4');
      this.label(m.foot, x0 + 0.28, 0.21, z, 0.4);
      // A sign above it shows a raised knee.
      const [X, Y, S] = this.p(x0 + 0.28, 0.86, z), k = 0.36 * S;
      g.beginPath(); g.arc(X, Y, k, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = k * 0.16; g.strokeStyle = c; g.stroke();
      g.beginPath(); g.moveTo(X - s * k * 0.42, Y + k * 0.62); g.lineTo(X - s * k * 0.42, Y - k * 0.3); g.lineTo(X + s * k * 0.36, Y - k * 0.34); g.lineTo(X + s * k * 0.3, Y + k * 0.24); g.lineTo(X + s * k * 0.56, Y + k * 0.24); g.lineWidth = k * 0.27; g.lineCap = g.lineJoin = 'round'; g.stroke();
      return;
    }
    if (m.type === 'jump') {
      this.box(-1.8, 1.8, 0, 0.55, z, 0.6, COL.jump, '#ffb066');
      for (const x of [-1.25, 1.25]) this.chevron(x, 0.29, z, 0.2, true, '#fff'); this.label('JUMP', 0, 0.27, z, 0.5);
      return;
    }
    if (m.type === 'duck') {
      const y0 = 2.35, d = Math.max(0.6, (m.hold || 0) * 2);
      for (const x of [-2.3, 2.1]) this.box(x, x + 0.2, 0, y0, z, 0.2, '#4b1fa8', '#4b1fa8');
      this.box(-2.4, 2.4, y0, y0 + 0.75, z, d, COL.duck, '#a987ff');
      for (const x of [-1.6, 1.6]) this.chevron(x, y0 + 0.37, z, 0.24, false, '#fff'); this.label('DUCK', 0, y0 + 0.36, z, 0.64);
      return;
    }
    if (m.type === 'twist') {
      // The arrow goes round the far side, the way the player's chest turns.
      const [x, y, s] = this.p(lane, 3.75, z), dir = m.dir === 'L' ? -1 : 1, r = 1.15 * s;
      for (const [w, c] of [[0.42, '#fff'], [0.28, COL.twist]]) {
        g.strokeStyle = g.fillStyle = c; g.lineWidth = w * s; g.lineCap = 'round';
        g.beginPath(); g.ellipse(x, y, r, r * 0.42, 0, dir > 0 ? Math.PI * 1.05 : Math.PI * 1.95, dir > 0 ? Math.PI * 1.9 : Math.PI * 1.1, dir < 0); g.stroke();
        const ex = x + dir * r, ey = y - r * 0.1, k = (w + 0.12) * s; g.beginPath(); g.moveTo(ex - k, ey + k * 0.3); g.lineTo(ex + k, ey + k * 0.3); g.lineTo(ex, ey + k * 1.5); g.closePath(); g.fill();
      }
      this.label('TWIST', lane, 3.62, z, 0.42, '#fff', '#00664a');
      return;
    }
    const b = ballAt(m), wx = lane + b[0], wy = 2.65 + b[1], [x, y, s] = this.p(wx, wy, z), r = 0.42 * s, c = COL[m.hand];
    const sh = this.p(wx, 0, z); g.fillStyle = 'rgba(10,60,70,.25)'; g.beginPath(); g.ellipse(sh[0], sh[1], r * 0.8, r * 0.22, 0, 0, 7); g.fill();
    if (z > 0 && z < 9) { const q = this.p(wx, wy, 0); g.save(); g.globalAlpha = 1 - z / 9; g.setLineDash([0.16 * q[2], 0.12 * q[2]]); g.beginPath(); g.arc(q[0], q[1], 0.45 * q[2], 0, 7); for (const [e, w] of [['#fff', 0.15], [c, 0.08]]) { g.strokeStyle = e; g.lineWidth = w * q[2]; g.stroke(); } g.restore(); }
    if (from) { const e = ballAt(from.m), z0 = Math.max(0, z - (m.t - from.m.t) * (this.speed || 5.5)); if (z > 0.2) { const a = this.p(from.lane + e[0], 2.65 + e[1], z0); g.save(); g.globalAlpha *= 0.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(x, y); for (const [q, k] of [['#fff', 0.13], [c, 0.07]]) { g.strokeStyle = q; g.lineWidth = k * s; g.stroke(); } g.restore(); } }
    if (m.type === 'grab') {
      g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, k = r * (i % 2 ? 0.72 : 1.35); g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } g.closePath();
      g.fillStyle = COL.step; g.strokeStyle = c; g.lineWidth = r * 0.28; g.lineJoin = 'round'; g.stroke(); g.fill(); this.hand(m.hand, x, y + r * 0.08, r * 0.8, c, COL.step); if (z < 14) this.label('HOLD', wx, wy - 0.72, z, 0.27, '#fff', COL.ink);
    } else {
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill();
      g.save(); g.clip(); g.fillStyle = 'rgba(0,20,60,.22)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.arc(x - r * 0.25, y - r * 0.3, r, 0, 7, true); g.fill('evenodd'); g.restore();
      g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(x - r * 0.4, y - r * 0.5, r * 0.22, r * 0.13, -0.6, 0, 7); g.fill();
      this.hand(m.hand, x, y + r * 0.02, r * 0.86, '#fff', c);
    }
  }
  avatar(b) { // a plain see-through figure from behind, so moves show through it
    const g = this.g, fore = (this.split || this.showFore) && Math.abs(b.lAn[0] - b.rAn[0]) < 0.7 && Math.abs(b.fore || 0) > 0.03 ? Math.max(-0.14, Math.min(0.14, b.fore)) : 0;
    const FEET = { lAn: -1, rAn: 1, lKn: -0.5, rKn: 0.5 }, P = k => { const f = fore * (FEET[k] || 0); return this.p(b[k][0], b[k][1] + (Math.abs(FEET[k]) === 1 ? f / 2 : 0), f * 3.4); }, s = this.p(0, 0, 0)[2];
    const cx = (b.lHip[0] + b.rHip[0]) / 2, lift = Math.max(0, Math.min(b.lAn[1], b.rAn[1])), sh = this.p(cx, 0, 0);
    g.save(); const base = g.globalAlpha;
    g.fillStyle = 'rgba(10,60,70,.3)'; g.beginPath(); g.ellipse(sh[0], sh[1], s * Math.max(0.25, 0.55 - lift * 0.3), s * 0.13, 0, 0, 7); g.fill();
    if (b.seated) { const q = this.p(cx, (b.lHip[1] + b.rHip[1]) / 2 - 0.2, 0); g.globalAlpha = base * 0.45; g.fillStyle = COL.step; g.beginPath(); g.ellipse(q[0], q[1], 0.62 * s, 0.16 * s, 0, 0, 7); g.fill(); g.lineWidth = 0.05 * s; g.strokeStyle = '#fff'; g.stroke(); g.globalAlpha = base; } // rides a floating seat
    // The figure is drawn solid on its own small layer and then laid over the tunnel, evenly see-through.
    const xs = [], ys = []; for (const k in b) if (Array.isArray(b[k])) { const q = P(k); xs.push(q[0]); ys.push(q[1]); }
    const x0 = Math.floor(Math.min(...xs) - s * 0.8), y0 = Math.floor(Math.min(...ys) - s * 0.95), w = Math.ceil(Math.max(...xs) + s * 0.8) - x0, h = Math.ceil(Math.max(...ys) + s * 0.6) - y0;
    if (w > 0 && h > 0 && w < 8000 && h < 8000) {
      const L = this.layer ||= document.createElement('canvas'); if (L.width < w || L.height < h) { L.width = Math.max(L.width, w); L.height = Math.max(L.height, h); }
      const G = L.getContext('2d'); G.setTransform(1, 0, 0, 1, 0, 0); G.clearRect(0, 0, w, h); G.translate(-x0, -y0);
      figure(G, P, s, this.look, { face: Math.cos(b.yaw || 0) < -0.3, seated: b.seated });
      g.globalAlpha = base * (this.solid || 0.42); g.drawImage(L, 0, 0, w, h, x0, y0, w, h);
    }
    // Hands and feet stay clear, because they are what has to land.
    g.globalAlpha = base * 0.9;
    for (const [k, c] of [['lWr', COL.L], ['rWr', COL.R], ...(b.seated ? [] : [['lAn', COL.L], ['rAn', COL.R]])]) { const q = P(k); g.beginPath(); g.arc(q[0], q[1], 0.17 * s, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 0.05 * s; g.strokeStyle = '#fff'; g.stroke(); }
    g.restore();
  }
  effects() {
    const g = this.g, now = performance.now(); this.fx = this.fx.filter(f => now - f.at < 520);
    for (const f of this.fx) {
      const k = (now - f.at) / 520, [x, y, s] = this.p(f.x, f.y, 0); g.globalAlpha = 1 - k;
      g.strokeStyle = f.c; g.lineWidth = 0.12 * s * (1 - k); g.beginPath(); g.arc(x, y, s * (0.4 + k * 0.8), 0, 7); g.stroke();
      if (f.big) for (let i = 0; i < 10; i++) { const a = i * 0.628 + 0.3, r = s * (0.5 + k * 1.3); g.fillStyle = i % 2 ? '#fff' : COL.step; g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, s * 0.09, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }
  }
  steps(feet) { // names where the feet go
    const [m, o] = feet, side = m.foot === 'L' ? 'left' : 'right';
    if (m.turn) return m.back ? 'turn around' : 'turn back';
    if (!o) return m.stamp ? `stamp ${side} foot` : `${side} foot ${['left', 'middle', 'right'][m.lane + 1]}`;
    if (m.z && !(m.stamp && o.stamp)) return (m.z > 0 ? 'right' : 'left') + ' foot in front';
    const i = this.items.findIndex(x => x.m === m), was = this.items.slice(0, i).findLast(x => x.m.t < m.t)?.lane ?? 0;
    return m.stamp && o.stamp ? 'hop in place' : m.base > was ? 'slide right' : m.base < was ? 'slide left' : m.feet[0] === m.feet[1] ? 'feet together' : 'feet apart';
  }
  prompt(t, list, spb) { // names: whether the player wants the moves in words. The practice song keeps its explanations.
    const v = this.v, u = Math.min(v.h, v.w * 0.75), next = list.filter(i => i.m.t > t - 0.05 && i.m.t < t + spb * 2.5 && !i.done);
    const narrow = v.w < v.h * 1.2, cap = this.chart.captions?.findLast(c => c.t <= t); // the practice song explains each kind of move
    if (cap) this.text(cap.s, v.cx, v.y + v.h * (narrow ? 0.118 : 0.075), Math.min(u * 0.07, v.w * 1.7 / cap.s.length), '#fff');
    if (this.names !== false && next.length && !(next[0].m.type === 'step' && this.fast.has(next[next.length - 1].m.t))) {
      const at = next[next.length - 1].m.t, now = next.filter(i => i.m.t === at).map(i => i.m), hands = now.filter(m => m.hand), feet = now.filter(m => m.type === 'step' && m.stamp !== 'free'), body = now.find(m => !m.hand && m.type !== 'step') || feet[0];
      const reach = m => (across(m) ? ' across' : '') + (m.height === 'low' ? ' low' : ''), m = hands[0], up = hands.length && hands.every(h => h.height === 'high') ? ' up' : '';
      const side = f => f === 'L' ? 'left' : 'right', caps = x => x && x[0].toUpperCase() + x.slice(1); // nothing to say when a foot just stays put
      const a = !body ? '' : { jump: 'jump', duck: 'duck', twist: 'twist ' + side(body.dir), lift: side(body.foot) + ' knee up', step: body.type === 'step' && this.steps(feet) }[body.type];
      const b = !m ? '' : hands.length > 1 ? 'both hands' + up : m.type === 'grab' && !body ? 'grab and hold' : side(m.hand) + ' hand' + up + reach(m);
      const s = caps((a && b ? a + ' + ' + b : a || b) + (now.some(m => m.keep) ? ', hold' : '')), limb = body ? (feet.length > 1 ? null : body.foot) : hands.length === 1 && m.hand;
      this.text(s, v.cx, v.y + v.h * (cap ? narrow ? 0.185 : 0.17 : 0.115 + (this.drop || 0)), Math.min(u * (cap ? 0.085 : 0.105), v.w * 1.25 / (s.length || 1)), a && b ? COL.step : limb === 'L' ? '#9fd0ff' : limb === 'R' ? '#ffb3d2' : '#fff');
    }
    if (this.word) { const k = (performance.now() - this.word.at) / 650; if (k < 1) { this.g.globalAlpha = Math.min(1, 2 - 2 * k); this.text(this.word.s, v.cx, v.y + v.h * (0.945 - k * 0.02), u * 0.075, this.word.c); this.g.globalAlpha = 1; } }
  }
}
