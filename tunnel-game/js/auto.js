// Plays a chart with the puppet. Drives the title screen, the demo and the tests.
import { puppet } from './body.js';
import { ballAt, plan } from './judge.js';
const ease = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
const plans = new WeakMap(), planned = c => { if (!plans.has(c)) plans.set(c, plan(c)); return plans.get(c); };
export function autopilot(chart, t) {
  let hop = 0, turn = 0; const at = { L: -0.27, R: 0.27 }, up = { L: 0, R: 0 }, last = { L: -9, R: -9 }; let fore = 0;
  let jump = 0, duck = 0, yaw = 0, l = null, r = null; const rest = s => [s * 0.62 * Math.cos(turn), -0.75];
  for (const m of planned(chart)) {
    const d = t - m.t; if (d < -0.6) break;
    if (m.type === 'step') { // the foot travels to its column just before the beat and stays
      const f = m.foot, s = (f === 'L' ? -1 : 1) * (m.back ? -1 : 1), dur = Math.max(0.12, Math.min(m.turn ? 0.45 : 0.3, (m.t - last[f]) * 0.75)), k = (d + dur) / dur;
      if (k > 0) {
        at[f] += (m.lane + (m.feet[0] === m.feet[1] ? (m.z ? 0.13 : 0.27) * s : 0) - at[f]) * ease(k);
        if (k < 1) { const h = Math.sin(Math.PI * k); if (m.both && m.stamp !== 'free') hop = Math.max(hop, (m.stamp ? 0.2 : 0.07) * h); else if (!m.stamp || m.stamp === true) up[f] = (m.stamp ? 0.2 : 0.12) * h; }
        fore += (m.z * 0.14 - fore) * ease(k);
        if (m.turn && f === 'L') turn = Math.PI * (m.back ? ease(k) : 1 - ease(k)) * (m.turn === 'L' ? 1 : -1);
      }
      last[f] = m.t; continue;
    }
    if (d > 1.2 + (m.keep || 0)) continue;
    const bump = (a, h = 0) => d < 0 ? ease(1 + d / a) : d < h ? 1 : ease(1 - (d - h) / a);
    if (m.type === 'jump') jump = Math.max(jump, 0.75 * Math.max(0, 1 - (d / 0.27) ** 2));
    if (m.type === 'duck') duck = Math.max(duck, bump(0.35, m.hold || 0.2));
    if (m.type === 'twist') yaw += (m.dir === 'L' ? 1 : -1) * 0.95 * bump(0.32);
    if (m.type === 'lift') up[m.foot] = Math.max(up[m.foot], 0.6 * bump(0.21, m.hold || 0));
    if (m.hand) { const k = bump(0.33, m.type === 'grab' ? (m.hold || 0.3) : m.keep || 0), b = ballAt(m), s = m.hand === 'L' ? -1 : 1, c = (m.hand === 'L' ? l : r) || rest(s), q = [c[0] + (b[0] - c[0]) * k, c[1] + (b[1] - c[1]) * k]; if (m.hand === 'L') l = q; else r = q; }
  }
  const spb = 60 / chart.bpm, bob = t > 0 ? Math.abs(Math.sin(Math.PI * t / spb)) : 0;
  const x = (at.L + at.R) / 2, q = 0.27 * Math.cos(turn), lf = [at.L - x + q, up.L], rf = [at.R - x - q, up.R]; jump = Math.max(jump, hop);
  const b = puppet({ x, turn, jump, duck, yaw, l, r, lf, rf, bob, fore }); b.seated = chart.seated; return b;
}
