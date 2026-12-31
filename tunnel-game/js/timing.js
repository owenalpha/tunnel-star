// The timing test: a ding on a steady beat that goes on until the player stops it. The player claps, or jumps and lands, on each ding.
// How late the camera sees that is the delay the game has to take off: sound, camera and body tracking together.
import { ding } from './music.js';
export const BEAT = 0.75, NEED = 8;       // seconds between dings; hits needed for a result
const EARLY = 0.12, KEEP = 16;            // a hit belongs to a ding from 120 ms before it to 630 ms after it; only the last hits count
const mid = v => [...v].sort((a, b) => a - b)[v.length >> 1];

// Finds claps: the moment the hands are closest, after they were apart.
export class Claps {
  constructor() { this.prev = []; this.armed = true; }
  push(s, b) { // returns the time of a clap, or null
    const d = Math.hypot(b.lWr[0] - b.rWr[0], b.lWr[1] - b.rWr[1]); this.prev.push({ d, s }); if (this.prev.length > 3) this.prev.shift();
    if (d > 0.75) this.armed = true;
    const [a, m, c] = this.prev; if (!c || !this.armed || m.d >= 0.6 || m.d > a.d || m.d > c.d) return null;
    this.armed = false; return m.s;
  }
}
// Finds landings: both feet were off the floor and come down again.
export class Landings {
  constructor() { this.last = null; this.top = null; }
  push(s, b) {
    const h = Math.min(b.lAn[1], b.rAn[1]), p = this.last; this.last = { h, s }; if (!p) return null;
    if (!this.top) { if (h > 0.12) this.top = { h, s }; return null; }
    if (h >= this.top.h) { this.top = { h, s }; return null; }
    if (s - this.top.s > 0.6) { this.top = null; return null; } // standing on tiptoe, or the camera moved
    const low = this.top.h * 0.25; if (h > low) return null;
    const cut = p.s + (s - p.s) * Math.min(1, Math.max(0, (p.h - low) / (p.h - h || 1))), t = cut + (cut - this.top.s) * 0.155; // a falling body reaches the floor that much later
    this.top = null; return t;
  }
}
export class Timing {
  constructor(ctx, startAt, seated = false) { this.ctx = ctx; this.startAt = startAt; this.seated = seated; this.out = ctx.createGain(); this.out.connect(ctx.destination); this.next = 0; this.clear(); }
  clear() { this.claps = new Claps(); this.landings = new Landings(); this.hits = []; this.count = 0; }
  // Plans the next dings on the audio clock, so that a slow picture never moves them.
  tick() {
    const now = this.ctx.currentTime - this.startAt; if (this.next * BEAT < now) this.next = Math.ceil(now / BEAT);
    while (this.next * BEAT < now + 2) { ding(this.ctx, this.startAt + this.next * BEAT, this.out); this.next++; }
  }
  push(s, b) { // s: when the camera saw this body, in the time of the dings
    const land = this.seated ? null : this.landings.push(s, b), clap = this.claps.push(s, b);
    if (land !== null) this.add('jump', land); else if (clap !== null && !this.landings.top) this.add('clap', clap);
  }
  add(kind, s) { if (s < -EARLY) return; this.count++; this.hits.push({ kind, s, off: ((s + EARLY) % BEAT) - EARLY }); if (this.hits.length > KEEP * 2) this.hits.shift(); }
  // Claps and landings are not mixed: the kind done most often lately counts.
  get kind() { const r = this.hits.slice(-10), j = r.filter(h => h.kind === 'jump').length; return j * 2 > r.length ? 'jump' : 'clap'; }
  get recent() { const k = this.kind; return this.hits.filter(h => h.kind === k).slice(-KEEP); }
  get result() { // off: the typical delay. spread: how far a typical hit is from it. ok: good enough to use
    const v = this.recent.map(h => h.off); if (v.length < 3) return null;
    const m = mid(v), spread = mid(v.map(x => Math.abs(x - m))); return { off: Math.max(0, m), spread, n: v.length, ok: v.length >= NEED && spread <= 0.06 };
  }
  stop() { this.out.disconnect(); }
}
