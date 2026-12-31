// Pretend players, for the demo, the robot partner and the automated tests.
import { REACH } from './body.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
// 0..1..0 bump centred on c
const bump = (t, c, rise, fall = rise, hold = 0) => t < c ? smooth(1 - (c - t) / rise) : smooth(1 - (t - c - hold) / fall);

// Clothing colours: 12 bins for the top, 12 for the legs (as the worker makes them)
export function outfit(top, legs) {
  const h = new Float32Array(24);
  for (const [base, bin] of [[0, top], [12, legs]]) for (let i = 0; i < 12; i++) {
    const d = Math.min(Math.abs(i - bin), 12 - Math.abs(i - bin));
    h[base + i] = d === 0 ? 0.7 : d === 1 ? 0.12 : 0.006;
  }
  let s = 0; for (const v of h) s += v; return h.map(v => v / s);
}

export class Bot {
  constructor({ x, ground = 0.92, height = 0.7, look = outfit(0, 7), moves = [], skill = 0.9, seed = 1 }) {
    Object.assign(this, { x, homeX: x, ground, height, look, moves, seed });
    this.miss = new Set(); this.late = [];
    let r = seed * 9301;
    const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    moves.forEach((m, i) => { if (rnd() > skill) this.miss.add(i); this.late[i] = (rnd() - 0.5) * 0.16; });
  }

  // Body landmarks at time t, with the feet around this.x
  pose(t, noise = 0) {
    const H = this.height;
    const p = { lift: 0, squat: 0, feet: [-0.055, 0.055], shift: 0, hands: [[-0.17, 0.5], [0.17, 0.5]], yaw: 0 };
    const sway = Math.sin(t * Math.PI * 2 * 112 / 60 / 2);
    p.shift = sway * 0.012; p.squat = 0.012 * (1 + Math.cos(t * Math.PI * 2 * 112 / 60)) / 2;
    p.hands = [[-0.17 - 0.02 * sway, 0.52 + 0.03 * sway], [0.17 - 0.02 * sway, 0.52 - 0.03 * sway]];
    this.moves.forEach((m, i) => {
      const at = m.t + this.late[i];
      if (this.miss.has(i) || Math.abs(t - at) > 1) return;
      if (m.type === 'jump') p.lift = Math.max(p.lift, 0.12 * bump(t, at, 0.2));
      if (m.type === 'duck') p.squat = Math.max(p.squat, 0.34 * bump(t, at, 0.3, 0.3, 0.15));
      if (m.type === 'twist') p.yaw = (m.dir === 'L' ? 1 : -1) * 55 * bump(t, at, 0.25);
      if (m.type === 'step' && m.lane) { const k = bump(t, at, 0.24); const j = m.lane < 0 ? 0 : 1; p.feet[j] += m.lane * 0.2 * k; p.shift += m.lane * 0.04 * k; }
      if (m.type === 'hit' || m.type === 'grab') {
        const b = REACH.ball[m.height] ?? REACH.ball.mid, j = m.lane < 0 ? 0 : 1, k = bump(t, at, 0.25, 0.25, m.type === 'grab' ? 0.3 : 0);
        p.hands[j] = [p.hands[j][0] + (m.lane * b.x - p.hands[j][0]) * k, p.hands[j][1] + (b.y - p.hands[j][1]) * k];
      }
    });
    let q = (this.seed * 7919 + Math.floor(t * 1000)) % 2147483647 || 1;
    const jit = () => ((q = (q * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * noise;
    const at = (x, y, z = 0) => ({ x: this.x + (x + jit()) * H, y: this.ground - (y + jit()) * H, z, v: 0.95 });
    const s = p.shift, up = p.lift - p.squat, foot = p.lift, w = Math.cos(p.yaw * Math.PI / 180), zz = 0.13 * Math.sin(p.yaw * Math.PI / 180);
    const lm = Array.from({ length: 33 }, () => at(s, 1 + up));
    const set = (i, x, y, z) => { lm[i] = at(x, y, z); };
    set(0, s, 1 + up); set(7, s - 0.05, 1.01 + up); set(8, s + 0.05, 1.01 + up);
    // 11/12 are the player's left and right: left is screen left in a mirrored view
    set(11, s - 0.13 * w, 0.83 + up, zz); set(12, s + 0.13 * w, 0.83 + up, -zz);
    set(23, s - 0.075 * w, 0.52 + up); set(24, s + 0.075 * w, 0.52 + up);
    [[13, 15, 11], [14, 16, 12]].forEach(([e, h, sh], j) => {
      const [hx, hy] = p.hands[j], X = s + hx, Y = hy + up, sx = s + (j ? 0.13 : -0.13) * w;
      set(h, X, Y); set(e, (sx + X) / 2 + (j ? 0.04 : -0.04), (0.83 + up + Y) / 2 - 0.03);
    });
    [[25, 27, 31], [26, 28, 32]].forEach(([k, a, toe], j) => {
      const fx = p.feet[j]; set(a, fx, foot); set(toe, fx + (j ? 0.03 : -0.03), foot - 0.03);
      set(k, (s + (j ? 0.075 : -0.075) + fx) / 2 + (j ? 1 : -1) * p.squat * 0.25, foot + 0.26 - p.squat * 0.3);
    });
    const world = lm.map(l => ({ x: (l.x - this.x) / H * 1.6, y: 0, z: l.z * 1.6 }));
    return { lm, world, app: this.look };
  }
}

// What a detector would report: shuffled order, hidden bodies dropped, some noise.
export function camera(bots, t, { aspect = 16 / 9, noise = 0.006, dropout = 0, rnd = Math.random, colourNoise = 0 } = {}) {
  let list = bots.filter(b => b && !b.away && b.x > 0.02 && b.x < aspect - 0.02);
  if (list.length === 2) {
    // The nearer (bigger) body hides the other when they line up.
    const [a, b] = [...list].sort((p, q) => q.height - p.height);
    if (Math.abs(a.x - b.x) < 0.13 * (a.height + b.height) / 1.4) list = [a];
  }
  list = list.filter(() => rnd() >= dropout).map(b => {
    const d = b.pose(t, noise);
    if (colourNoise) { let s = 0; d.app = d.app.map(v => { v = Math.max(0, v + (rnd() - 0.5) * colourNoise); s += v; return v; }).map(v => v / s); }
    return d;
  });
  if (rnd() < 0.5) list.reverse();
  return list;
}
