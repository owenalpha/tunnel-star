// The sound for a move that was done on time. It only ever plays on a beat of the song, never at the moment the camera
// notices the move: that is a little later, and would pull against the music. A late move gets no sound.
import { ding } from './music.js';
export const ON_TIME = 0.15; // seconds after the beat that still count as on time
const NEAR = 0.05;           // a move this close after a beat belongs to that beat
export class Dinger {
  // beats: the beats of the music in seconds, or null for a steady beat of spb seconds that starts at 0. startAt: when the music starts on the audio clock.
  constructor(ctx, startAt, beats, spb) { this.ctx = ctx; this.startAt = startAt; this.beats = beats; this.spb = spb; this.out = ctx.createGain(); this.out.connect(ctx.destination); this.last = -Infinity; this.log = []; }
  // The first beat from the move on that can still be played in time.
  beat(from) {
    if (!this.beats) return Math.ceil(from / this.spb - 1e-6) * this.spb;
    return this.beats.find(b => b >= from) ?? null; // no beat left: no sound
  }
  // t: when the move belongs, in the music's own time. Moves and players that share a beat share one sound.
  want(t) {
    const at = this.beat(Math.max(t - NEAR, this.ctx.currentTime - this.startAt + 0.005)); if (at === null || at <= this.last + 0.01) return;
    this.last = at; this.log.push(at); ding(this.ctx, this.startAt + at, this.out);
  }
  stop() { this.out.disconnect(); }
}
