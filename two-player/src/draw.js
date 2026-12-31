// Draws one player's tunnel into a rectangle of a 2D canvas.
import { REACH } from './body.js';

export const THEMES = [
  { name: 'Player 1', bands: ['#ff5b45', '#ff7a55'], deep: '#d93a2e', floor: ['#ffb067', '#ff9a4d'], hero: '#ffd42e', heroDark: '#e0a800', ink: '#3b0d0a' },
  { name: 'Player 2', bands: ['#0fa3b8', '#22bccb'], deep: '#077a92', floor: ['#7fe0dc', '#5fd0d0'], hero: '#ff8cc6', heroDark: '#d95a9d', ink: '#04303a' },
];
const NEAR = 2.2, FAR = 26, SPEED = 5;           // player heights, and heights per second
const INK = '#1b1640', PAPER = '#fffdf5';
const FONT = '"Lilita One", "Arial Black", sans-serif';

export class Tunnel {
  constructor(theme) { this.th = theme; this.pops = []; this.shake = 0; }

  frame(g, x, y, w, h, s) {
    // s: { t, moves, pose:{h,homeX,ground,lm}|null, dim, beat }
    const cx = x + w / 2, eye = 1.45, f = Math.min(h * 0.62, w * 0.95) * NEAR / 1.55, hz = y + h * 0.30;
    const P = this.P = (px, py, z) => [cx + px * f / z, hz + (eye - py) * f / z, f / z];
    const th = this.th;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = th.bands[0]; g.fillRect(x, y, w, h);

    // Rings, nearest first, each smaller one painted over the last
    const go = s.t * SPEED, ring = 1.6, off = ((go % (ring * 2)) + ring * 2) % (ring * 2);
    for (let i = 0; i < 20; i++) {
      const z = 0.9 + i * ring - off + ring; if (z < 0.5) continue; if (z > FAR) break;
      const [ox, oy, k] = P(0, 1.3, z);
      g.fillStyle = i % 2 ? th.bands[0] : th.bands[1]; g.beginPath(); g.ellipse(ox, oy, 1.75 * k, 1.6 * k, 0, 0, 7); g.fill();
    }
    const [ex, ey, ek] = P(0, 1.3, FAR);
    g.fillStyle = '#fff4c2'; g.beginPath(); g.ellipse(ex, ey, 1.75 * ek, 1.6 * ek, 0, 0, 7); g.fill();

    // Floor with three lanes
    const lane = [-1.05, -0.2, 0.2, 1.05];
    for (let i = 0; i < 3; i++) this.quad(g, lane[i], lane[i + 1], 0, 0.7, FAR, th.floor[i % 2]);
    for (let i = 0; i < 13; i++) {                                    // stripes rushing by
      const z = 0.8 + i * 2 - (go % 2) + 2; if (z > FAR - 1) break;
      this.quad(g, -1.05, 1.05, 0, z, z + 0.12, 'rgba(255,255,255,.45)');
    }
    this.quad(g, -1.05, 1.05, 0.001, NEAR - 0.09, NEAR + 0.09, 'rgba(255,255,255,.75)');

    // Moves still to come, furthest first. Things behind the player's plane are drawn after them.
    const live = s.moves.filter(m => (m.state === 'ahead' || m.state === 'open' || m.state === 'miss') && m.t - s.t < (FAR - NEAR) / SPEED && m.t - s.t > -0.32);
    const back = live.filter(m => m.t >= s.t).reverse(), front = live.filter(m => m.t < s.t).reverse();
    for (const m of back) this.thing(g, m, NEAR + (m.t - s.t) * SPEED, s);
    if (s.pose) this.hero(g, s.pose, s.t);
    for (const m of front) this.thing(g, m, Math.max(0.6, NEAR + (m.t - s.t) * SPEED), s);

    // Result pops
    this.pops = this.pops.filter(p => s.clock - p.at < 0.7);
    for (const p of this.pops) {
      const a = (s.clock - p.at) / 0.7, [px, py, k] = P(p.x, p.y + a * 0.12, NEAR);
      if (p.kind !== 'miss') for (let i = 0; i < 9; i++) {
        const q = i / 9 * 6.283, r = (0.1 + a * 0.38) * k;
        g.fillStyle = [th.hero, PAPER, '#7af0a0'][i % 3]; g.globalAlpha = 1 - a; g.beginPath(); g.arc(px + Math.cos(q) * r, py + Math.sin(q) * r, 0.035 * k * (1 - a * 0.5), 0, 7); g.fill();
      }
      g.globalAlpha = Math.min(1, 2 - a * 2);
      this.word(g, { perfect: 'Perfect!', good: 'Good!', miss: 'Miss', together: 'Together!' }[p.kind], cx, y + h * 0.36 - a * 12, Math.min(w * 0.11, h * 0.085) * (a < 0.12 ? 0.6 + a / 0.3 : 1), p.kind === 'miss' ? '#ffffffb0' : p.kind === 'together' ? '#c9ffb8' : PAPER);
      g.globalAlpha = 1;
    }
    if (s.dim) { g.fillStyle = 'rgba(20,14,48,.55)'; g.fillRect(x, y, w, h); }
    g.restore();
  }

  pop(kind, m, clock) {
    const at = m && (m.type === 'hit' || m.type === 'grab') ? { x: (REACH.ball[m.height] ?? REACH.ball.mid).x * Math.sign(m.lane), y: (REACH.ball[m.height] ?? REACH.ball.mid).y }
      : m?.type === 'step' ? { x: m.lane * 0.3, y: 0.05 } : { x: 0, y: 0.6 };
    this.pops = this.pops.filter(p => p.kind === 'together' || kind === 'together').slice(-2);
    this.pops.push({ kind, at: clock, ...at });
  }

  quad(g, x0, x1, y, z0, z1, fill) {
    const a = this.P(x0, y, z0), b = this.P(x1, y, z0), c = this.P(x1, y, z1), d = this.P(x0, y, z1);
    g.fillStyle = fill; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.fill();
  }
  word(g, text, x, y, px, fill = PAPER, edge = INK) {
    g.font = `${px}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = edge; g.lineWidth = px * 0.2; g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y);
  }

  thing(g, m, z, s) {
    const missed = m.state === 'miss'; g.globalAlpha = missed ? 0.35 : Math.min(1, (FAR - z) / 4);
    const [cx, y0, k] = this.P(0, 0, z), up = v => this.P(0, v, z)[1];
    if (m.type === 'jump') {
      const w = 0.98 * k, top = up(0.17), h = y0 - top;
      this.quad(g, -0.98, 0.98, 0, z, z + 0.25, 'rgba(27,22,64,.35)');
      g.fillStyle = INK; g.beginPath(); g.roundRect(cx - w, top, 2 * w, h, h * 0.25); g.fill();
      g.save(); g.clip(); g.fillStyle = PAPER;
      for (let i = -5; i < 6; i++) { const sx = cx + i * w * 0.36; g.beginPath(); g.moveTo(sx, y0); g.lineTo(sx + w * 0.16, y0); g.lineTo(sx + w * 0.16 + h * 0.6, top); g.lineTo(sx + h * 0.6, top); g.fill(); }
      g.restore(); this.word(g, 'Jump', cx, top - 0.09 * k, 0.17 * k);
    } else if (m.type === 'duck') {
      const w = 1.25 * k, top = up(1.55), bot = up(0.84);
      g.fillStyle = INK; g.beginPath(); g.roundRect(cx - w, top, 2 * w, bot - top, 0.08 * k); g.fill();
      g.fillStyle = '#ffef9e'; g.fillRect(cx - w, bot - 0.09 * k, 2 * w, 0.09 * k);
      this.word(g, 'Duck', cx, (top + bot) / 2 - 0.03 * k, 0.3 * k);
    } else if (m.type === 'step') {
      const x = m.lane * 0.32, [px] = this.P(x, 0, z), r = 0.17 * k, sq = 0.34;
      g.fillStyle = INK; g.beginPath(); g.ellipse(px, y0 + 0.035 * k, r * 1.08, r * sq * 1.08, 0, 0, 7); g.fill();
      g.fillStyle = PAPER; g.beginPath(); g.ellipse(px, y0, r, r * sq, 0, 0, 7); g.fill();
      g.fillStyle = this.th.deep; g.beginPath(); g.ellipse(px, y0, r * 0.62, r * sq * 0.62, 0, 0, 7); g.fill();
      this.word(g, 'Step', px, y0 - 0.15 * k, 0.13 * k);
    } else if (m.type === 'hit' || m.type === 'grab') {
      const b = REACH.ball[m.height] ?? REACH.ball.mid, [px, py] = this.P(b.x * Math.sign(m.lane), b.y, z), r = 0.12 * k;
      const [sx, sy] = this.P(b.x * Math.sign(m.lane), 0, z);
      g.fillStyle = 'rgba(27,22,64,.25)'; g.beginPath(); g.ellipse(sx, sy, r * 0.9, r * 0.28, 0, 0, 7); g.fill();
      g.fillStyle = INK; g.beginPath(); g.arc(px, py, r * 1.1, 0, 7); g.fill();
      if (m.type === 'hit') {
        for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? PAPER : ['#ff4f9a', '#3d6bff', '#28c76f'][i >> 1]; g.beginPath(); g.moveTo(px, py); g.arc(px, py, r, i * 1.047 + s.t * 2, (i + 1) * 1.047 + s.t * 2); g.fill(); }
      } else {
        g.fillStyle = '#ffe14a'; g.beginPath(); for (let i = 0; i < 10; i++) { const q = i * 0.628 - 1.57, R = i % 2 ? r * 0.5 : r; g.lineTo(px + Math.cos(q) * R, py + Math.sin(q) * R); } g.fill();
        this.word(g, 'Grab', px, py - 0.2 * k, 0.12 * k);
      }
    } else if (m.type === 'twist') {
      const cy = up(0.62), r = 0.42 * k, d = m.dir === 'L' ? -1 : 1;
      for (const [c, lw] of [[INK, 0.17], [PAPER, 0.1]]) {
        g.strokeStyle = c; g.lineWidth = lw * k; g.lineCap = 'round'; g.beginPath(); g.ellipse(cx, cy, r, r * 0.45, 0, d > 0 ? 3.4 : -0.26, d > 0 ? 0.3 : 2.84, d < 0); g.stroke();
      }
      this.word(g, 'Twist', cx, cy - 0.34 * k, 0.18 * k);
    }
    g.globalAlpha = 1;
  }

  // The player's live body as a chunky character, always drawn the same height.
  hero(g, pose, t) {
    const H = pose.h, P = p => this.P((p.x - pose.homeX) / H, (pose.ground - p.y) / H, NEAR), L = pose.lm;
    const k = this.P(0, 0, NEAR)[2], th = this.th, pt = i => P(L[i]), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const feet = [pt(27), pt(28)], floorY = this.P(0, 0, NEAR)[1];
    for (const f of feet) { g.fillStyle = 'rgba(27,22,64,.3)'; g.beginPath(); g.ellipse(f[0], floorY, 0.09 * k, 0.026 * k, 0, 0, 7); g.fill(); }
    const limb = (ids, w, c) => { g.strokeStyle = c; g.lineWidth = w * k; g.lineCap = g.lineJoin = 'round'; g.beginPath(); ids.forEach((q, i) => { const a = Array.isArray(q) ? q : pt(q); i ? g.lineTo(a[0], a[1]) : g.moveTo(a[0], a[1]); }); g.stroke(); };
    const sh = [pt(11), pt(12)], hip = [pt(23), pt(24)], neck = mid(...sh), pel = mid(...hip);
    const parts = [
      [[23, 25, 27], 0.075, th.ink], [[24, 26, 28], 0.075, th.ink],
      [[neck, pel], 0.2, th.hero], [[11, 12], 0.09, th.hero],
      [[11, 13, 15], 0.065, th.hero], [[12, 14, 16], 0.065, th.hero],
    ];
    for (const [ids, w] of parts) limb(ids, w + 0.03, INK);
    for (const [ids, w, c] of parts) limb(ids, w, c);
    for (const [i, r, c] of [[15, 0.052, PAPER], [16, 0.052, PAPER], [27, 0.05, PAPER], [28, 0.05, PAPER]]) {
      const [a, b] = pt(i); g.fillStyle = INK; g.beginPath(); g.arc(a, b, (r + 0.015) * k, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(a, b, r * k, 0, 7); g.fill();
    }
    const [hx, hy0] = pt(0), hy = hy0 - 0.01 * k, r = 0.115 * k;
    g.fillStyle = INK; g.beginPath(); g.arc(hx, hy, r + 0.016 * k, 0, 7); g.fill();
    g.fillStyle = th.hero; g.beginPath(); g.arc(hx, hy, r, 0, 7); g.fill();
    g.save(); g.clip(); g.fillStyle = th.heroDark; g.beginPath(); g.ellipse(hx, hy - r * 0.95, r * 1.1, r * 0.55, 0, 0, 7); g.fill(); g.restore();
    const blink = (t % 3.1) < 0.12 ? 0.15 : 1;
    for (const d of [-1, 1]) { g.fillStyle = INK; g.beginPath(); g.ellipse(hx + d * r * 0.36, hy + r * 0.02, r * 0.12, r * 0.19 * blink, 0, 0, 7); g.fill(); }
    g.strokeStyle = INK; g.lineWidth = r * 0.12; g.beginPath(); g.arc(hx, hy + r * 0.25, r * 0.38, 0.25, 2.9); g.stroke();
  }
}

const BONES = [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]];
export function skeleton(g, lm, scale, colour, ox = 0, oy = 0) {
  g.lineCap = 'round';
  for (const [c, w] of [[INK, 9], [colour, 5]]) {
    g.strokeStyle = c; g.lineWidth = Math.max(1.5, w * scale / 720); g.beginPath();
    for (const [a, b] of BONES) { g.moveTo(ox + lm[a].x * scale, oy + lm[a].y * scale); g.lineTo(ox + lm[b].x * scale, oy + lm[b].y * scale); }
    g.stroke();
  }
  g.fillStyle = colour; g.beginPath(); g.arc(ox + lm[0].x * scale, oy + lm[0].y * scale, Math.max(3, 14 * scale / 720), 0, 7); g.fill();
}
