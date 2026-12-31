// Keeps two people matched to player 1 and player 2.
// Input: every body the detector found this frame, in any order.
// Output: the same two players in the same two slots, whoever stands where.
// No dependencies. Coordinates: x is mirrored (screen left = player's own left)
// and in units of frame height, so x runs 0..aspect and y runs 0..1.
//
// GUESS marks a number picked by judgement and simulation, not real players.

export const TUNE = {
  minCoreVisibility: 0.5,   // GUESS shoulders and hips must be at least this sure
  duplicateDist: 0.35,      // GUESS two bodies closer than this (in torsos) are one body seen twice
  overlapEnter: 0.9,        // GUESS centres this close (in torsos) count as overlapping
  overlapExit: 1.3,         // GUESS and this far apart counts as separate again
  colourWeight: 2.0,        // GUESS clothing colour against body size (1.0)
  noMatchCost: 4.2,         // GUESS leave a slot empty rather than accept a worse match
  strangerCost: 1.2,        // GUESS looks this unlike the missing player: ignore them
  swapEvidence: 3.0,        // GUESS build-up of colour and size evidence before correcting a mix-up
  lostAfter: 0.35,          // GUESS seconds without a body before a player counts as gone
  lookalikeColour: 0.22,    // GUESS clothes closer than this are "dressed alike"
  lookalikeSize: 0.18,      // GUESS log size difference under this is "same size"
};

const CORE = [11, 12, 23, 24];
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function features(det) {
  const lm = det.lm;
  const sh = mid(lm[11], lm[12]), hip = mid(lm[23], lm[24]);
  const vis = CORE.reduce((s, i) => s + (lm[i].v ?? 1), 0) / 4;
  return { ...det, torso: dist(sh, hip), c: mid(sh, hip), vis };
}

// 0 = same colours, 1 = nothing in common
export function colourDist(a, b) {
  if (!a || !b) return 0.4;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.sqrt(a[i] * b[i]);
  return Math.sqrt(Math.max(0, 1 - s));
}

const newSlot = () => ({
  active: true, enrolled: false, present: false, lm: null, world: null, c: null, v: { x: 0, y: 0 },
  torso: 0, lastSeen: -1e9, profile: null, smooth: null,
});

export class PairTracker {
  constructor(tune = {}) { this.k = { ...TUNE, ...tune }; this.reset(); }

  reset() {
    this.slots = [newSlot(), newSlot()];
    this.overlap = false; this.crossed = false; this.crossedSince = null;
    this.evidence = 0; this.lastT = null; this.events = [];
    this.stats = { corrected: 0, lost: [0, 0], strangers: 0, overlaps: 0, duplicates: 0 };
  }

  // Remember what this player looks like. homeX decides ties later.
  enroll(i, { homeX, torso, app }) {
    this.slots[i].enrolled = true;
    this.slots[i].profile = { homeX, torso, app: app ? Float32Array.from(app) : null };
  }

  // Would a crossing be hard to untangle? Same clothes and same size.
  lookalikes() {
    const [a, b] = this.slots.map(s => s.profile);
    if (!a || !b) return false;
    return colourDist(a.app, b.app) < this.k.lookalikeColour
      && Math.abs(Math.log(a.torso / b.torso)) < this.k.lookalikeSize;
  }

  swap() {
    const [a, b] = this.slots;
    for (const key of ['present', 'lm', 'world', 'c', 'v', 'torso', 'lastSeen', 'smooth']) [a[key], b[key]] = [b[key], a[key]];
    this.evidence = 0;
  }

  looksCost(slot, f) {
    const p = slot.profile;
    if (!p) return 0;
    return this.k.colourWeight * colourDist(p.app, f.app) + Math.min(1, Math.abs(Math.log(f.torso / p.torso)));
  }

  matchCost(slot, f, t) {
    if (!slot.active) return Infinity;
    const lost = t - slot.lastSeen;
    const w = slot.c ? (lost < 0.25 ? 1 : Math.exp(-(lost - 0.25) / 0.8)) : 0;
    const looks = this.looksCost(slot, f);
    if (slot.enrolled && lost > 1 && looks > this.k.strangerCost) return Infinity;
    let cost = 0;
    if (slot.c) {
      const dt = Math.min(lost, 0.3);
      const at = { x: slot.c.x + slot.v.x * dt, y: slot.c.y + slot.v.y * dt };
      cost += w * Math.min(4, dist(at, f.c) / f.torso);
    }
    cost += (0.5 + 1.5 * (1 - w)) * looks;
    if (slot.profile) cost += (1 - w) * 0.3 * Math.min(1, Math.abs(f.c.x - slot.profile.homeX) / (3 * f.torso));
    return cost;
  }

  update(dets, t, aspect = 16 / 9) {
    const k = this.k, S = this.slots;
    const dtFrame = this.lastT == null ? 0.033 : Math.min(0.2, Math.max(0.001, t - this.lastT));
    this.lastT = t;

    let fs = dets.map(features).filter(f => f.vis >= k.minCoreVisibility && f.torso > 0.03);
    fs.sort((a, b) => b.vis - a.vis);
    const kept = [];
    for (const f of fs) {
      const dup = kept.some(g => {
        const d = [0, ...CORE].reduce((s, i) => s + dist(f.lm[i], g.lm[i]), 0) / 5;
        return d < k.duplicateDist * Math.min(f.torso, g.torso);
      });
      if (dup) this.stats.duplicates++; else kept.push(f);
    }
    fs = kept;

    // Try every way to hand bodies to the two slots and keep the cheapest.
    let pick = [null, null];
    if (!S[0].enrolled && !S[1].enrolled) {
      // Setup: whoever stands on a side is that side's player.
      for (let i = 0; i < 2; i++) {
        if (!S[i].active) continue;
        const side = S[1 - i].active ? fs.filter(f => (f.c.x < aspect / 2) === (i === 0)) : fs;
        pick[i] = side.sort((a, b) => b.torso - a.torso)[0] ?? null;
      }
    } else {
      let best = Infinity;
      const opts = [null, ...fs];
      for (const a of opts) for (const b of opts) {
        if (a && a === b) continue;
        const cost = (a ? this.matchCost(S[0], a, t) : k.noMatchCost) + (b ? this.matchCost(S[1], b, t) : k.noMatchCost);
        if (cost < best) { best = cost; pick = [a, b]; }
      }
      const spare = fs.length > 0 && fs.some(f => f !== pick[0] && f !== pick[1]);
      if (spare) this.stats.strangers++;
    }

    // Overlap, with a gap between entering and leaving so it does not flicker.
    const was = this.overlap;
    if (pick[0] && pick[1]) {
      const gap = Math.abs(pick[0].c.x - pick[1].c.x) / ((pick[0].torso + pick[1].torso) / 2);
      this.overlap = gap < (was ? k.overlapExit : k.overlapEnter);
    } else if (S[0].present && S[1].present && S[0].c && S[1].c && (pick[0] || pick[1])) {
      const gap = Math.abs(S[0].c.x - S[1].c.x) / ((S[0].torso + S[1].torso) / 2);
      if (gap < k.overlapExit * 1.4) this.overlap = true;   // one body vanished beside the other: hidden
    } else if (!pick[0] && !pick[1]) this.overlap = false;
    if (S.some(s => s.active && t - s.lastSeen > 1)) this.overlap = false;   // GUESS gone, not hidden
    if (this.overlap && !was) this.stats.overlaps++;

    for (let i = 0; i < 2; i++) this.commit(i, pick[i], t);

    // Second opinion: if clothes and size keep saying the players are the
    // other way round, believe them. This is what repairs a mix-up after a crossing.
    if (S[0].enrolled && S[1].enrolled && !this.overlap) {
      let d = null;
      if (pick[0] && pick[1]) {
        d = this.looksCost(S[0], pick[0]) + this.looksCost(S[1], pick[1]) - this.looksCost(S[0], pick[1]) - this.looksCost(S[1], pick[0]);
      } else if (pick[0] || pick[1]) {
        const i = pick[0] ? 0 : 1;
        d = this.looksCost(S[i], pick[i]) - this.looksCost(S[1 - i], pick[i]);
      }
      if (d != null) {
        this.evidence = Math.max(0, this.evidence * 0.93 + Math.max(-0.6, Math.min(0.6, d)));
        if (this.evidence > k.swapEvidence) {
          this.swap(); this.stats.corrected++;
          this.events.push({ t, type: 'corrected' });
        }
      }
    }

    for (let i = 0; i < 2; i++) {
      const s = S[i];
      if (s.present && t - s.lastSeen > k.lostAfter) {
        s.present = false; s.smooth = null; this.stats.lost[i]++;
        this.events.push({ t, type: 'lost', player: i });
      }
      // Learn slowly (light and distance change), but only when it is clearly them.
      const f = S[i].lastSeen === t ? S[i].f : null;
      if (f && s.profile && !this.overlap && this.evidence < 0.5 && this.looksCost(s, f) < 0.8) {
        const a = 1 - Math.exp(-dtFrame / 15);
        s.profile.torso += (f.torso - s.profile.torso) * a;
        if (s.profile.app && f.app) for (let j = 0; j < f.app.length; j++) s.profile.app[j] += (f.app[j] - s.profile.app[j]) * a;
      }
    }

    const both = S[0].present && S[1].present && S[0].profile && S[1].profile;
    const flipped = both && !this.overlap && (S[0].c.x > S[1].c.x) !== (S[0].profile.homeX > S[1].profile.homeX);
    if (!flipped) { if (both && !this.overlap) this.crossedSince = null; }
    else this.crossedSince ??= t;
    this.crossed = this.crossedSince != null && t - this.crossedSince > 0.7;
    return this;
  }

  commit(i, f, t) {
    const s = this.slots[i];
    if (!f) return;
    const dt = t - s.lastSeen;
    if (s.c && dt > 0 && dt < 0.5) {
      const a = 0.4;
      s.v.x += ((f.c.x - s.c.x) / dt - s.v.x) * a;
      s.v.y += ((f.c.y - s.c.y) / dt - s.v.y) * a;
    } else { s.v = { x: 0, y: 0 }; s.smooth = null; }
    s.f = f; s.c = f.c; s.torso = f.torso; s.world = f.world ?? null; s.lastSeen = t;
    if (!s.present) { s.present = true; if (s.enrolled) this.events.push({ t, type: 'back', player: i }); }
    s.lm = this.smoothLandmarks(s, f.lm, Math.min(0.1, Math.max(0.005, dt)));
  }

  // One Euro filter: steady when still, quick when moving.
  smoothLandmarks(s, lm, dt) {
    const alpha = fc => 1 / (1 + 1 / (2 * Math.PI * fc * dt));
    if (!s.smooth) s.smooth = lm.map(p => ({ x: p.x, y: p.y, dx: 0, dy: 0 }));
    return lm.map((p, j) => {
      const q = s.smooth[j], ad = alpha(1.5);
      q.dx += ((p.x - q.x) / dt - q.dx) * ad;
      q.dy += ((p.y - q.y) / dt - q.dy) * ad;
      const a = alpha(2.5 + 6 * Math.hypot(q.dx, q.dy));   // GUESS
      q.x += (p.x - q.x) * a; q.y += (p.y - q.y) * a;
      return { x: q.x, y: q.y, z: p.z ?? 0, v: p.v ?? 1 };
    });
  }
}
