// A bass drum on every beat that the game uses for a song. If it goes out of step with the music, so do the moves.
export function thump(ctx, at, out) {
  const o = ctx.createOscillator(), v = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(165, at); o.frequency.exponentialRampToValueAtTime(48, at + 0.09);
  v.gain.setValueAtTime(0.9, at); v.gain.exponentialRampToValueAtTime(0.001, at + 0.24); o.connect(v).connect(out); o.start(at); o.stop(at + 0.26);
  const k = ctx.createOscillator(), w = ctx.createGain(); k.type = 'triangle'; k.frequency.value = 900; // a short knock, so that small speakers play it too
  w.gain.setValueAtTime(0.22, at); w.gain.exponentialRampToValueAtTime(0.001, at + 0.025); k.connect(w).connect(out); k.start(at); k.stop(at + 0.03);
}
export class Drum {
  // beats: the beats of the music in seconds, or null for a steady beat of spb seconds that starts at 0. end: no beats after this time.
  constructor(ctx, startAt, beats, spb, end) { this.ctx = ctx; this.startAt = startAt; this.beats = beats; this.spb = spb; this.end = end; this.n = 0; this.log = []; this.out = ctx.createGain(); this.out.connect(ctx.destination); }
  // Plans the next beats on the audio clock, so that a slow picture never moves them.
  tick() {
    const now = this.ctx.currentTime - this.startAt;
    for (;;) {
      const t = this.beats ? this.beats[this.n] : this.n * this.spb; if (t === undefined || t > this.end || t > now + 1) return; this.n++;
      if (t >= now) { this.log.push(t); thump(this.ctx, this.startAt + t, this.out); }
    }
  }
  stop() { this.out.disconnect(); }
}
