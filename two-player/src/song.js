// Placeholder tune (made from code, no recording) and hand-made move lists.
// Lists use the project's shared format: { version:1, bpm, moves:[{t,type,lane,hand,height,dir,hold}] }.
export const BPM = 112, BEATS = 136, LEAD = 8;
const spb = 60 / BPM;
export const LENGTH = BEATS * spb + 2;

export function moveList(level) {
  const every = { easy: 4, medium: 2, hard: 1 }[level];
  const step = l => ({ type: 'step', lane: l });
  const hit = (l, height = 'mid') => ({ type: 'hit', lane: l, hand: l < 0 ? 'L' : 'R', height });
  const jump = { type: 'jump' }, duck = { type: 'duck', hold: 0.3 };
  const phrases = {
    easy:   [[step(-1), step(1), jump, hit(-1)], [hit(1), hit(-1), jump, step(1)]],
    medium: [[step(-1), step(1), jump, hit(-1), hit(1), duck, hit(1, 'high'), jump],
             [hit(-1), hit(1), step(1), jump, step(-1), hit(-1, 'high'), duck, jump]],
    hard:   [[step(-1), hit(1), step(1), hit(-1), jump, null, hit(-1, 'high'), hit(1, 'high'), duck, null, jump, null, step(-1), step(1), { ...hit(-1), type: 'grab' }, null],
             [hit(-1), hit(1), step(-1), step(1), { type: 'twist', dir: 'L' }, null, { type: 'twist', dir: 'R' }, null, jump, null, duck, null, hit(1, 'high'), hit(-1, 'high'), jump, null]],
  }[level];
  const moves = [];
  for (let b = LEAD, n = 0; b < BEATS - 4; b += every, n++) {
    const p = phrases[Math.floor(n / phrases[0].length) % phrases.length], mv = p[n % phrases[0].length];
    if (mv) moves.push({ t: +(b * spb).toFixed(4), ...mv });
  }
  return { version: 1, title: 'Placeholder bounce', bpm: BPM, level, durationSec: LENGTH, moves };
}

export class Player {
  constructor() { this.ctx = null; this.beat = 0; this.t0 = null; }
  async open() {
    this.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state !== 'running') await this.ctx.resume().catch(() => {});
    if (!this.out) {
      const c = this.ctx.createDynamicsCompressor(); this.out = this.ctx.createGain(); this.out.gain.value = 0.5;
      this.out.connect(c).connect(this.ctx.destination);
      const n = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.3, this.ctx.sampleRate), d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noise = n;
    }
  }
  start() { this.beat = 0; this.t0 = this.ctx.currentTime + 0.2; this.live = true; }
  stop() { this.live = false; }
  pause() { return this.ctx?.suspend(); }
  resume() { return this.ctx?.resume(); }
  get time() { return this.t0 == null ? 0 : this.ctx.currentTime - this.t0; }

  tick() {
    if (!this.live) return;
    while (this.beat < BEATS * 2 && this.t0 + this.beat * spb / 2 < this.ctx.currentTime + 0.25) {
      this.eighth(this.beat, this.t0 + this.beat * spb / 2); this.beat++;
    }
  }
  tone(f, t, len, vol, type = 'triangle', to = f) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.02);
  }
  hiss(t, len, vol, hz) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; f.type = 'highpass'; f.frequency.value = hz;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f).connect(g).connect(this.out); s.start(t); s.stop(t + len);
  }
  eighth(i, t) {
    const on = i % 2 === 0, beat = i >> 1, bar = beat >> 2;
    const hz = n => 440 * 2 ** ((n - 69) / 12);
    const root = [48, 53, 45, 55][bar % 4];                       // C F Am G
    if (on) this.tone(150, t, 0.16, 0.9, 'sine', 45);
    if (on && beat % 2) this.hiss(t, 0.13, 0.35, 1400);
    this.hiss(t, on ? 0.03 : 0.06, 0.12, 7000);
    if (bar < 1) { if (on) this.tone(hz(beat % 4 === 0 ? 84 : 72), t, 0.1, 0.3); return; }
    this.tone(hz(root - 12 + (on ? 0 : 12)), t, 0.2, 0.35, 'sawtooth');
    const tune = [0, 4, 7, 4, 12, null, 7, 9, 7, null, 4, 7, 4, 2, 0, null][(i + (bar % 8 > 3 ? 4 : 0)) % 16];
    const third = bar % 4 === 2 ? 3 : 4;
    if (tune != null && bar % 8 !== 7) this.tone(hz(root + 24 + (tune === 4 ? third : tune)), t, 0.24, 0.28, 'triangle');
    if (!on) for (const n of [0, third, 7]) this.tone(hz(root + 12 + n), t, 0.09, 0.09, 'square');
  }
  cheer(kind) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    if (kind === 'perfect') { this.tone(1320, t, 0.09, 0.16); this.tone(1760, t + 0.05, 0.12, 0.16); }
    if (kind === 'good') this.tone(1100, t, 0.09, 0.13);
    if (kind === 'together') [1047, 1319, 1568].forEach((f, i) => this.tone(f, t + i * 0.04, 0.18, 0.12));
    if (kind === 'count') this.tone(660, t, 0.12, 0.3);
  }
}
