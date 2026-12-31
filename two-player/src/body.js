// Turns one tracked body into game moves, measured against that player's own
// height, so a child and an adult get the same challenge. No dependencies.

export const LEVELS = {
  // window: seconds either side of the beat. All GUESSES.
  easy:   { label: 'Easy',   window: 0.45, anyHand: true },
  medium: { label: 'Medium', window: 0.32, anyHand: true },
  hard:   { label: 'Hard',   window: 0.24, anyHand: false },
};

export const REACH = {          // everything in player heights (nose to ankle = 1). GUESSES
  jumpLift: 0.045, jumpHip: 0.03, jumpHipOnly: 0.08,
  duckBelow: 0.80,
  stepOut: 0.17, centre: 0.12,
  ball: { mid: { x: 0.36, y: 0.80 }, high: { x: 0.24, y: 1.12 } },
  touch: 0.15, grabTouch: 0.13, grabHold: 0.2,
  twistYaw: 28,                 // degrees
};

const m = (a, b) => (a + b) / 2;

// What we need to see before play. Returns the measurements plus which checks pass.
export function measure(lm, aspect) {
  const ankle = m(lm[27].y, lm[28].y), height = ankle - lm[0].y;
  const inFrame = [0, 27, 28].every(i => lm[i].v > 0.4) && [0, 15, 16, 27, 28].every(i => lm[i].x > 0.01 && lm[i].x < aspect - 0.01 && lm[i].y > 0.01 && lm[i].y < 0.99);
  return { height, ground: ankle, homeX: m(lm[23].x, lm[24].x), hipY: m(lm[23].y, lm[24].y), wholeBody: inFrame && height > 0.25 };
}

export class Body {
  constructor(cal) {
    this.h = cal.height; this.ground = cal.ground; this.homeX = cal.homeX;
    this.hipUp = (cal.ground - cal.hipY) / cal.height;
    this.t = null; this.now = null; this.grab = { L: null, R: null };
  }

  update(lm, world, t) {
    const dt = this.t == null ? 0.033 : Math.min(0.2, Math.max(0, t - this.t));
    this.t = t;
    const H = this.h, ease = tau => 1 - Math.exp(-dt / tau);
    const up = y => (this.ground - y) / H;
    const feetSeen = Math.min(lm[27].v, lm[28].v) > 0.4;
    const footL = up(lm[27].y), footR = up(lm[28].y);
    const hipX = m(lm[23].x, lm[24].x), hipRise = up(m(lm[23].y, lm[24].y)) - this.hipUp;
    const head = up(lm[0].y);

    const n = this.now = {
      jump: feetSeen ? Math.min(footL, footR) > REACH.jumpLift && hipRise > REACH.jumpHip : hipRise > REACH.jumpHipOnly,
      duck: head < REACH.duckBelow,
      hipRise, head,
      feet: [(lm[27].x - this.homeX) / H, (lm[28].x - this.homeX) / H],
      hands: { L: { x: (lm[15].x - this.homeX) / H, y: up(lm[15].y) }, R: { x: (lm[16].x - this.homeX) / H, y: up(lm[16].y) } },
      yaw: 0,
    };
    if (world) n.yaw = Math.atan2(world[11].z - world[12].z, Math.abs(world[11].x - world[12].x)) * 180 / Math.PI;

    // "Home" follows the player, so side steps still work after they drift or
    // cross over. A quick foot tap barely moves it.
    this.homeX += (hipX - this.homeX) * ease(3);              // GUESS 3 s
    const calm = Math.abs(hipRise) < 0.04 && Math.abs(head - 1) < 0.12;
    if (feetSeen && calm) {
      // Walking nearer or further moves the feet line and changes apparent height.
      const a = m(lm[27].y, lm[28].y);
      this.ground += (a - this.ground) * ease(2);
      this.h += ((a - lm[0].y) - this.h) * ease(6);
    }
    return n;
  }

  doing(move, level, t) {
    const n = this.now;
    if (!n) return false;
    switch (move.type) {
      case 'jump': return n.jump;
      case 'duck': return n.duck;
      case 'step': {
        const lo = Math.min(...n.feet), hi = Math.max(...n.feet);
        if (move.lane < 0) return lo < -REACH.stepOut;
        if (move.lane > 0) return hi > REACH.stepOut;
        return lo > -REACH.centre && hi < REACH.centre;
      }
      case 'hit': case 'grab': {
        const spot = REACH.ball[move.height] ?? REACH.ball.mid, x = spot.x * (move.lane < 0 ? -1 : 1);
        const near = LEVELS[level].anyHand ? ['L', 'R'] : [move.hand ?? (move.lane < 0 ? 'L' : 'R')];
        const r = move.type === 'grab' ? REACH.grabTouch : REACH.touch;
        const touching = near.some(k => Math.hypot(n.hands[k].x - x, n.hands[k].y - spot.y) < r);
        if (move.type === 'hit') return touching;
        if (!touching) { move._since = null; return false; }
        move._since ??= t;
        return t - move._since >= REACH.grabHold;
      }
      case 'twist': return Math.abs(n.yaw) > REACH.twistYaw;  // GUESS either way counts, the sensor is weak on direction
    }
    return false;
  }
}

// Scores one player's move list. A move that was due while the player could
// not be seen is dropped from the total instead of counted as a miss.
export class Judge {
  constructor(moves, level) {
    this.level = level; this.w = LEVELS[level].window;
    this.moves = moves.map(mv => ({ ...mv, state: 'ahead', best: Infinity, frames: 0, seen: 0, _since: null }));
    this.total = this.moves.length; this.points = 0; this.void = 0; this.next = 0;
    this.combo = 0; this.bestCombo = 0; this.tally = { perfect: 0, good: 0, miss: 0, void: 0 };
  }
  get score() { const n = this.total - this.void; return n > 0 ? Math.round(10000 * this.points / n) : 0; }

  update(body, t, usable) {
    const out = [];
    while (this.next < this.moves.length && !['ahead', 'open'].includes(this.moves[this.next].state)) this.next++;
    for (let i = this.next; i < this.moves.length; i++) {
      const mv = this.moves[i], d = t - mv.t;
      if (d < -this.w) break;
      if (mv.state !== 'ahead' && mv.state !== 'open') continue;
      mv.state = 'open'; mv.frames++;
      if (usable) { mv.seen++; if (d <= this.w && body.doing(mv, this.level, t)) mv.best = Math.min(mv.best, Math.abs(d)); }
      if (mv.best < Infinity && d >= 0) mv.state = mv.best <= this.w * 0.45 ? 'perfect' : 'good';
      else if (d > this.w) mv.state = mv.seen / mv.frames < 0.6 ? 'void' : 'miss';
      if (mv.state === 'open') continue;
      this.tally[mv.state]++;
      if (mv.state === 'perfect') this.points += 1;
      if (mv.state === 'good') this.points += 0.6;
      if (mv.state === 'void') this.void++;
      if (mv.state === 'perfect' || mv.state === 'good') this.bestCombo = Math.max(this.bestCombo, ++this.combo);
      if (mv.state === 'miss') this.combo = 0;
      out.push(mv);
    }
    return out;
  }
}

// Co-op: one score. 8,000 from how well both play, 2,000 for landing the same beat together.
export class Team {
  constructor(a, b) {
    this.j = [a, b]; this.together = 0;
    this.pairs = [];
    for (const x of a.moves) { const y = b.moves.find(y => Math.abs(y.t - x.t) < 0.06); if (y) this.pairs.push([x, y, false]); }
  }
  // Returns how many beats were landed together since the last call.
  update() {
    let fresh = 0; const ok = s => s === 'perfect' || s === 'good';
    for (const p of this.pairs) if (!p[2] && ok(p[0].state) && ok(p[1].state)) { p[2] = true; this.together++; fresh++; }
    return fresh;
  }
  get score() {
    const n = this.pairs.filter(p => p[0].state !== 'void' && p[1].state !== 'void').length;
    const play = (this.j[0].score + this.j[1].score) / 2;
    return Math.round(n ? play * 0.8 + 2000 * this.together / n : play);
  }
}
