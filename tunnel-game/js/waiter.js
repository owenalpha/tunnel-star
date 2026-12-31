// Practice at the player's own pace. The tunnel stops at each move until it is done right.
// Stands in for Judge, so the rest of the game can treat it the same way.
import { plan, satisfied, foreOk, column, ballAt } from './judge.js';
const EARLY = 0.5;     // a move done this many seconds before it arrives counts
const TOGETHER = 1000; // moves that belong together may land this many milliseconds apart
const HOLD = 300;      // how long a grab is held
const KEEP = 700;      // how long a hold is held before the tunnel moves on
const GIVE_UP = 30000; // after this long the tunnel moves on by itself
const side = x => x === 'L' ? 'left' : 'right', FLIP = { L: 'R', R: 'L' };

export class Waiter {
  constructor(chart, onResult = () => {}) {
    this.moves = plan(chart).map(m => ({ ...m, result: null })); this.on = onResult; this.groups = [];
    for (const m of this.moves) { const g = this.groups[this.groups.length - 1]; if (g?.t === m.t) g.moves.push(m); else this.groups.push({ t: m.t, moves: [m] }); }
    this.i = 0; this.score = this.combo = this.maxCombo = 0; this.count = { perfect: 0, good: 0, miss: 0 }; this.since = null; this.tip = '';
  }
  get next() { return this.groups[this.i]; }
  // Everything but a step has to start after the last move ended. A step is a place to be, so being there is enough.
  push(t, b, now = performance.now()) {
    const g = this.next; if (!g || this.last === now) return; const gap = Math.min(200, now - (this.last ?? now)); this.last = now;
    for (const m of g.moves) {
      const place = m.type === 'step' && m.stamp !== true, ok = satisfied(b, m) && !this.behind(b, m, now);
      if (!ok) { m.fresh = true; m.held = 0; continue; }
      if (t < g.t - EARLY || !(place || m.fresh)) continue;
      if (m.type === 'grab') { m.held = (m.held || 0) + gap; if (m.held < HOLD) continue; }
      if (m.keep) { m.held = (m.held || 0) + gap; if (m.held < KEEP) continue; }
      m.at = now;
    }
    if (t < g.t - EARLY) return;
    if (g.moves.every(m => m.at && now - m.at < TOGETHER)) return this.finish('perfect', now);
    if (this.since && now - this.since > 700) this.tip = this.wrong(b, g) || this.tip;
  }
  // The wrong foot in front. After a few seconds this stops mattering, because a low camera cannot always tell.
  behind(b, m, now) { return !!m.z && !foreOk(b, m) && !(this.since && now - this.since > 5000); }
  // Names the usual mix-ups.
  wrong(b, g) {
    for (const m of g.moves) {
      if (satisfied(b, m) || m.swap) { if (m.z && !foreOk(b, m)) return `Put your ${m.z > 0 ? 'right' : 'left'} foot in front`; continue; }
      const other = m.hand || m.foot ? FLIP[m.hand || m.foot] : null;
      if (m.hand) {
        const [x, y] = ballAt(m), w = b[other === 'L' ? 'lWr' : 'rWr'], cx = (b.lSh[0] + b.rSh[0]) / 2, cy = (b.lSh[1] + b.rSh[1]) / 2;
        if ([x, -x].some(q => Math.hypot(w[0] - cx - q, w[1] - cy - y) < 0.5) && !g.moves.some(o => o.hand === other)) return `Use your ${side(m.hand)} hand`;
      } else if (m.type === 'lift') { if (satisfied(b, { type: 'lift', foot: other })) return `Lift your ${side(m.foot)} knee`; }
      else if (m.type === 'twist') { if (satisfied(b, { type: 'twist', dir: FLIP[m.dir] })) return `Twist to the ${side(m.dir)}`; }
      else if (m.type === 'step' && !m.turn && g.moves.filter(o => o.type === 'step').length === 1 && m.stamp !== true && column(b, other) === m.lane && m.feet[other === 'L' ? 0 : 1] !== m.lane) return `Use your ${side(m.foot)} foot`;
    }
    return '';
  }
  finish(grade, now = performance.now()) {
    const g = this.next, late = this.waited(now) / 1000; this.i++; this.since = null; // late: how long the tunnel stood still for this move
    this.tip = '';
    for (const m of g.moves) { m.result = grade; this.count[grade]++; this.on(m, grade, late); }
    if (grade === 'miss') this.combo = 0; else { this.combo++; this.score += g.moves.length * 100; this.maxCombo = Math.max(this.maxCombo, this.combo); }
  }
  // Called every frame with the tunnel's time. Remembers how long the player has been waiting.
  expire(t, _, now = performance.now()) {
    const g = this.next; if (!g || t < g.t - 0.01) return; this.since ||= now;
    if (now - this.since > GIVE_UP) this.finish('miss');
  }
  pause() { this.since = this.since && performance.now(); }
  waited(now = performance.now()) { return this.since ? now - this.since : 0; }
  skip() {}
  get done() { return this.groups.filter(g => g.moves[0].result === 'perfect').length; }
  get share() { return Math.round(10000 * this.done / Math.max(1, this.groups.length)); }
  summary() { const pct = this.share / 100; return { score: this.score, pct, stars: pct >= 95 ? 3 : pct >= 70 ? 2 : pct >= 30 ? 1 : 0, maxCombo: this.maxCombo, ...this.count, bias: null }; }
}
// The tunnel's time in this practice. The music never stops, so the tunnel has to find the beat again after each wait:
// it sets off at once, a touch faster or slower, and brings the next move in exactly on a beat.
export class Pacer {
  constructor(spb) { this.spb = spb; this.t = -Infinity; this.held = false; this.leg = { m: 0, t: 0, m1: 0, t1: 0 }; }
  step(m, waiters) { // m: the music's time
    const stop = Math.min(...waiters.map(w => w.next?.t ?? Infinity));
    if (this.held && stop > this.t) {
      const d = stop === Infinity ? 4 * this.spb : stop - this.t, on = stop === Infinity ? 0 : stop, first = m + d / 1.15;
      this.leg = { m, t: this.t, m1: on + Math.ceil((first - on) / this.spb - 1e-6) * this.spb, t1: this.t + d }; this.held = false;
    }
    if (this.held) return this.t;
    const { m: a, t, m1, t1 } = this.leg, next = m < m1 && m1 > a ? t + (m - a) / (m1 - a) * (t1 - t) : t1 + m - m1;
    this.held = next >= stop; return this.t = Math.min(stop, next);
  }
}
