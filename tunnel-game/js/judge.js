// Scores a move list from a stream of bodies stamped with song time.
// All thresholds are in torso lengths (about 50 cm adult, 35 cm child).
// GUESS: every number in TUNE needs trying with real players.
export const TUNE = {
  jump: 0.16,        // both ankles this far off the floor
  duck: 0.55,        // nose this far below standing
  twist: 0.6,        // shoulders turned this many radians (about 35 degrees)
  reach: 0.62,       // distance from the ball centre that counts as contact
  lift: 0.24,        // one ankle this far above the other
  footPad: 0.5,      // a foot this close to its place in a column, in column widths
  stamp: 0.1,        // a foot lifted this far and put down again in its own column
  target: { mid: [1.05, 0.05], high: [0.6, 1.0], low: [0.8, -0.75] }, // ball centre from mid-shoulder
  across: 0.75,      // a ball for the other side's hand hangs this much closer, because the arm crosses the body
  fore: 0.02,        // one foot this far in front of the other, as the camera sees it
};
// The player can ask for smaller or bigger jumps, ducks and twists (1 is standard).
const BASE = { ...TUNE };
export function setMoveSize(k) { for (const n of ['jump', 'duck', 'twist', 'lift']) TUNE[n] = BASE[n] * k; }
// How far into a move the body is: 1 or more counts.
export function progress(b, type) {
  if (type === 'lift') return (b.rAn[1] - b.lAn[1]) / TUNE.lift; // minus: left knee, plus: right knee
  return type === 'jump' ? Math.min(b.lAn[1], b.rAn[1]) / TUNE.jump : type === 'duck' ? (b.stand - b.nose[1]) / TUNE.duck : b.yaw / TUNE.twist;
}
const WINDOW = { easy: [0.24, 0.5], medium: [0.18, 0.4], hard: [0.14, 0.32] }; // seconds: perfect, good
// Move lists from the step generator use levels 1 to 5.
export const band = l => typeof l === 'number' ? (l <= 2 ? 'easy' : l === 3 ? 'medium' : 'hard') : WINDOW[l] ? l : 'medium';
export const POINTS = { perfect: 100, good: 60, miss: 0 };

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const across = m => !!m.hand && m.lane === (m.hand === 'L' ? 1 : -1);
export function ballAt(m) { const t = TUNE.target[m.height] || TUNE.target.mid; return [(m.lane || (m.hand === 'L' ? -1 : 1)) * t[0] * (across(m) ? TUNE.across : 1), t[1]]; }
// Is the asked foot in front? m.z is 1 for the right foot, -1 for the left.
export const foreOk = (b, m) => (b.fore || 0) * m.z > TUNE.fore;

// Distance from the named hand to the ball, around the player's own shoulders.
function gap(b, m) {
  const w = b[m.hand === 'L' ? 'lWr' : 'rWr'];
  if (w[2] < 0.3) return Infinity;
  const c = [(b.lSh[0] + b.rSh[0]) / 2, (b.lSh[1] + b.rSh[1]) / 2], t = ballAt(m);
  return dist(w, [c[0] + t[0], c[1] + t[1]]);
}
const ankle = (b, foot) => b[foot === 'L' ? 'lAn' : 'rAn'];
// The column a foot is in.
export const column = (b, foot) => Math.max(-1, Math.min(1, Math.round(ankle(b, foot)[0])));
// Above 0 once the player is side-on or further round toward the asked direction.
const turned = (b, back) => Math.max(Math.cos(b.yaw) * (back ? -1 : 1) - 0.35, 0.5 - (b.wide ?? 1));
// How deep a hand or foot is inside its target. Above 0 counts.
function depth(b, m) {
  if (m.hand) return TUNE.reach - gap(b, m);
  if (m.type === 'lift') { const o = ankle(b, m.foot === 'L' ? 'R' : 'L')[1]; return o < TUNE.lift ? ankle(b, m.foot)[1] - Math.max(0, o) - TUNE.lift : -1; }
  if (m.turn) return turned(b, m.back);
  // With one foot in front the back foot always looks raised, so a hop there needs both.
  if (m.stamp === true) return ((m.z ? (b.lAn[1] + b.rAn[1]) / 2 : ankle(b, m.foot)[1]) - TUNE.stamp) * 3;
  const d = ankle(b, m.foot)[0] - m.x;
  const side = TUNE.footPad - (d * m.lane > 0 ? Math.max(0, Math.abs(d) - 0.5) : Math.abs(d)); // stepping past an outer column is fine
  // Swapping the front foot is an arrival of its own. Landing in a new column counts by column, and finish() looks at the front foot.
  return m.swap ? Math.min(side, ((b.fore || 0) * m.z - TUNE.fore) * 4) : side;
}
export function satisfied(b, m) {
  if (m.hand || m.foot) return depth(b, m) > 0;
  switch (m.type) {
    case 'jump': return Math.min(b.lAn[1], b.rAn[1]) > TUNE.jump;
    case 'duck': return b.nose[1] < b.stand - TUNE.duck;
    case 'twist': return b.yaw * (m.dir === 'L' ? 1 : -1) > TUNE.twist;
  }
  return false;
}
// Moves made by one limb arriving somewhere. The rest are positions of the whole body.
const isEvent = m => !!(m.hand || (m.foot && (m.turn || m.stamp !== 'free')));
// A hold: the hand or foot of m stays where it arrived for m.keep seconds. Is it there now?
export function keeping(b, m) {
  if (m.hand) return gap(b, m) < TUNE.reach + 0.12;
  const a = ankle(b, m.foot), d = a[0] - m.x;
  return a[1] < 0.24 && (d * m.lane > 0 ? Math.abs(d) - 0.5 : Math.abs(d)) < TUNE.footPad + 0.1;
}
const SLIP = 0.3; // seconds a hold may slip without costing anything
const TYPES = ['jump', 'step', 'lift', 'hit', 'grab', 'duck', 'twist'];

// Sorts a move list and works out where the feet and the body are at each moment.
// A step puts one foot in a column and it stays there. A step without a foot moves both.
// Adds to steps: x (where in the column), back (facing away afterwards), stamp (already there),
// both (the two feet land together), z (one column, 1 with the right foot in front, -1 with the left),
// swap (the front foot changes on the spot) and turn. Adds base, the middle of the body, to every move.
export const SPLIT = 0.1; // and closer with one in front of the other
export const APART = 0.2; // two feet sharing a column stand this far to each side
export function plan(chart) {
  const at = { L: 0, R: 0 }, z = { L: 0, R: 0 }; let back = false; const out = [], groups = new Map();
  const list = chart.moves.filter(m => TYPES.includes(m.type)).flatMap(m => m.type === 'step' && !m.foot ? ['L', 'R'].map(foot => ({ ...m, foot })) : [{ ...m }]);
  for (const m of list.sort((a, b) => a.t - b.t)) groups.has(m.t) ? groups.get(m.t).push(m) : groups.set(m.t, [m]);
  for (const g of groups.values()) {
    const steps = g.filter(m => m.type === 'step'), was = back;
    const one = steps.length > 1 && steps.every(m => m.lane === steps[0].lane), front = one && steps.find(m => m.depth === 'front');
    const there = steps.every(m => at[m.foot] === m.lane);
    for (const m of steps) {
      m.stamp = at[m.foot] === m.lane; m.z = front ? front.foot === 'R' ? 1 : -1 : 0; m.swap = !!m.z && there && z[m.foot] !== m.z;
      if (m.swap) m.stamp = false; else if (m.stamp && z[m.foot] && !m.z) m.stamp = 'free'; // coming out of a split
      at[m.foot] = m.lane; z[m.foot] = m.z;
    }
    if (steps.length) back = steps[0].facing ? steps[0].facing === 'back' : at.L === at.R ? back : at.L > at.R;
    const both = steps.length > 1;
    for (const m of steps) {
      m.both = both; m.back = back; m.turn = back !== was ? m.turn || 'R' : null;
      m.x = m.lane + (at.L === at.R ? (m.z ? SPLIT : APART) * (m.foot === 'L' ? -1 : 1) * (back ? -1 : 1) : 0);
      if (both && steps.some(o => !o.stamp)) m.stamp = m.stamp && 'free'; // one foot stays while the other travels
    }
    for (const m of g) { m.base = (at.L + at.R) / 2; m.away = back; m.feet = [at.L, at.R]; out.push(m); }
  }
  return out;
}

export class Judge {
  constructor(chart, onResult = () => {}) {
    this.moves = plan(chart).map(m => ({ ...m, key: m.turn ? 'turn' + m.back : m.type + (m.hand || m.foot || '') + (m.x ?? m.lane ?? '') + (m.height || '') + (m.stamp === true ? 's' : '') + (m.z ? 'z' + m.z + (m.swap ? 'w' : '') : ''), result: null, best: null, held: 0 }));
    [this.pw, this.gw] = WINDOW[band(chart.level)];
    this.on = onResult; this.prev = null; this.touch = new Map(); this.used = new Set(); this.ids = 0;
    // Each hold gets a result of its own at its end.
    this.holds = this.moves.filter(m => m.keep).map(m => ({ ...m, type: 'keep', from: m.t, t: m.t + m.keep, off: false, key: 'keep', inside: 0, all: 0, seen: null }));
    this.places = new Map(this.moves.filter(isEvent).map(m => [m.key, m]));
    if (this.holds.length) this.moves = [...this.moves, ...this.holds].sort((a, b) => a.t - b.t);
    this.score = 0; this.combo = 0; this.maxCombo = 0; this.count = { perfect: 0, good: 0, miss: 0 };
  }
  finish(m, dt) {
    const g = dt === null ? 'miss' : Math.abs(dt) <= this.pw && (!m.z || m.fore) ? 'perfect' : 'good'; // right column, wrong foot in front: good
    m.result = g; this.count[g]++;
    if (g === 'miss') this.combo = 0;
    else {
      this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo); this.score += POINTS[g] + Math.min(this.combo, 20) * 2;
      if (m.contact) { // one arrival scores one move
        this.used.add(m.contact);
        for (const o of this.moves) if (!o.result && o.contact === m.contact && !(m.turn && o.t === m.t)) { o.contact = o.best = null; o.held = 0; }
      }
    }
    this.on(m, g, dt);
  }
  // The start and the very end of a hold are free, so a late arrival or letting go early still counts.
  hold(s, b, dt) {
    for (const m of this.holds) {
      if (m.result || s < m.from) continue;
      if (s > m.from + 0.25 && s <= m.t - 0.2) {
        m.all += dt;
        if (keeping(b, m)) { m.inside += m.seen !== null && s - m.seen <= SLIP ? s - m.seen : Math.min(dt, SLIP); m.seen = s; }
      } else if (s <= m.from + 0.25 && keeping(b, m)) m.seen = s;
      if (s >= m.t) this.endHold(m);
    }
  }
  endHold(m) { const k = m.inside / Math.max(0.05, m.t - m.from - 0.45); this.finish(m, k >= 0.8 ? 0 : k >= 0.5 ? this.pw + 0.01 : null); }
  // Notices when a limb arrives at a place. A limb already there at the start is parked, not arriving.
  // Pulling back part of the way and going in again is a new arrival, so quick repeats count.
  watch(s, b) {
    for (const [key, m] of this.places) {
      const c = this.touch.get(key), d = depth(b, m);
      if (!c) { this.touch.set(key, { on: d > 0, id: 0, start: -Infinity, turn: d }); continue; }
      if (c.on) { // turn: deepest point so far
        if (d < (m.swap ? -0.03 : -0.1) || d < c.turn - 0.2) { c.on = false; c.turn = d; } else c.turn = Math.max(c.turn, d);
      } else { // turn: furthest point out so far
        c.turn = Math.min(c.turn, d);
        if (d > 0 && d > c.turn + 0.1) { c.on = true; c.turn = d; c.id = ++this.ids; c.start = s; }
      }
    }
  }
  arrival(s, m) { const c = this.touch.get(m.key); return c.id && !this.used.has(c.id) && s - c.start < 1.3 ? c.id : null; }
  // s: the song time the body was actually in this position.
  push(s, b) {
    const prev = this.prev; if (prev !== null && s <= prev) return; this.prev = s;
    this.watch(s, b); if (this.holds.length && prev !== null) this.hold(s, b, s - prev);
    for (const m of this.moves) {
      if (m.type === 'keep') continue;
      const dt = s - m.t, ev = isEvent(m);
      if (dt < -this.gw) break;
      if (m.result && (!m.hand || dt > this.gw)) continue;
      // The moment the hand came closest tells us how early or late the player runs.
      if (m.hand && m.result !== 'void' && Math.abs(dt) <= this.gw) { const d = gap(b, m); if (d < TUNE.reach && (!m.near || d < m.near.d - 0.04)) m.near = { d, dt }; }
      if (m.result) continue;
      if (m.z && Math.abs(dt) <= this.gw && foreOk(b, m)) m.fore = true;
      const ok = satisfied(b, m), id = ev ? this.arrival(s, m) : null;
      if (dt > this.gw + (m.hold || 0)) { this.finish(m, m.type === 'grab' ? null : m.best); continue; }
      const sure = () => { if (!m.told && m.best !== null && m.best <= 0 && dt < 0 && m.type !== 'grab' && (!m.z || m.fore)) { m.told = true; this.onEarly?.(m); } }; // done before its beat, so the sound can still make that beat
      if (ev) {
        if (id && ok && dt <= this.gw && (m.best === null || m.contact !== id || Math.abs(dt) < Math.abs(m.best))) { m.best = dt; m.contact = id; }
        if (m.best === null) continue; sure();
        // An early touch waits for the beat, so feedback lands with the picture.
        if (m.type === 'grab') { if (ok) m.held += s - prev; if (m.held >= Math.min(0.3, m.hold || 0.3) && dt >= 0) this.finish(m, m.best); }
        else if (dt >= (m.z && !m.fore ? 0.14 : 0)) this.finish(m, m.best); // the front foot shows a little later
      } else {
        if (ok && dt <= this.gw && (m.best === null || Math.abs(dt) < Math.abs(m.best))) m.best = dt; sure();
        if (dt >= 0 && m.best !== null && (ok || Math.abs(m.best) < dt)) this.finish(m, m.best);
      }
    }
  }
  // This player is hidden or out of view: moves due now do not count.
  skip(s) { for (const m of this.moves) if (!m.result && (Math.abs(s - m.t) <= this.gw || (m.from <= s && s <= m.t))) m.result = 'void'; }
  // Points out of 10,000, so players on different levels can be compared.
  get share() { const n = this.moves.filter(m => m.result !== 'void').length; return n ? Math.round((this.count.perfect * 100 + this.count.good * 60) / n * 100) : 0; }
  // Called every frame, so moves still expire if the camera loses the player.
  expire(songNow, delay) {
    for (const m of this.holds) if (!m.result && songNow - delay > m.t + 0.4) this.endHold(m);
    for (const m of this.moves) if (!m.result && m.type !== 'keep' && songNow - delay > m.t + this.gw + (m.hold || 0) + 0.4) this.finish(m, m.type === 'grab' ? null : m.best);
  }
  summary() {
    const n = this.moves.filter(m => m.result !== 'void').length || 1, pct = (this.count.perfect * 100 + this.count.good * 60) / n;
    const o = this.moves.filter(m => m.near && m.result !== 'miss').map(m => m.near.dt).sort((a, b) => a - b);
    return { score: this.score, pct, stars: pct >= 80 ? 3 : pct >= 55 ? 2 : pct >= 25 ? 1 : 0, maxCombo: this.maxCombo, ...this.count, bias: o.length >= 5 ? o[o.length >> 1] : null };
  }
}

// Two players side by side: leaves out balls that would make them reach into each other.
// side: 1 for the player on the left, whose partner is on the right, and -1 for the other.
export function forTwo(chart, side) {
  const drop = new Set(plan(chart).filter(m => m.hand && (m.lane || (m.hand === 'L' ? -1 : 1)) === side && m.base * side > 0.25).map(m => m.t + m.hand));
  return { ...chart, moves: chart.moves.filter(m => !m.hand || !drop.has(m.t + m.hand)) };
}
// Team score: how well both play, plus up to 2,000 for landing the same beat together.
export class Team {
  constructor(a, b) { this.j = [a, b]; this.together = 0; this.pairs = []; const at = new Map(b.moves.filter(m => m.type !== 'keep').map(m => [m.t.toFixed(2), m])); for (const m of a.moves) { const o = m.type !== 'keep' && at.get(m.t.toFixed(2)); if (o) this.pairs.push([m, o]); } }
  update() { const ok = m => m.result === 'perfect' || m.result === 'good'; const left = this.pairs.filter(p => !(ok(p[0]) && ok(p[1]))), n = this.pairs.length - left.length; this.pairs = left; this.together += n; this.total ??= left.length + n; return n; }
  get score() { const play = (this.j[0].share + this.j[1].share) / 2; return Math.round(this.total ? play * 0.8 + 2000 * this.together / this.total : play); }
}
