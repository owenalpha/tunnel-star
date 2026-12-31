// "Tunnel Bounce": an original placeholder track, synthesised in the browser.
// renderSong() made songs/tunnel-bounce.mp3 and renderSong(80) made songs/tunnel-bounce-slow.mp3. Run it again after changing the tune.
import { BPM, BARS } from './chart.js';
const hz = m => 440 * 2 ** ((m - 69) / 12);

// bpm: the practice that waits plays it slower.
export async function renderSong(bpm = BPM) {
  const spb = 60 / bpm, len = BARS * 4 * spb + 1.5, rate = 44100;
  const c = new OfflineAudioContext(2, Math.ceil(len * rate), rate);
  const out = c.createDynamicsCompressor(); out.connect(c.destination);
  const noise = c.createBuffer(1, rate, rate), nd = noise.getChannelData(0);
  let seed = 7; for (let i = 0; i < rate; i++) { seed = (seed * 16807) % 2147483647; nd[i] = seed / 1073741824 - 1; }

  const tone = (t, m, d, vol, type = 'triangle', pan = 0) => {
    const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner();
    o.type = type; o.frequency.value = hz(m); p.pan.value = pan;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(p).connect(out); o.start(t); o.stop(t + d + 0.02);
  };
  const kick = t => {
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.3);
  };
  const hiss = (t, d, vol, f, type = 'highpass') => {
    const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noise; q.type = type; q.frequency.value = f;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(q).connect(g).connect(out); s.start(t, (t * 0.37) % 0.5); s.stop(t + d + 0.02);
  };

  const chords = [[60, 64, 67], [67, 71, 74], [57, 60, 64], [65, 69, 72]]; // C G Am F
  const hookA = [79, 0, 76, 79, 0, 81, 79, 76], hookB = [74, 0, 76, 77, 0, 76, 74, 72];
  for (let bar = 0; bar < BARS; bar++) {
    const t0 = bar * 4 * spb, ch = chords[bar % 4], big = (bar >= 12 && bar < 16) || (bar >= 20 && bar < 27);
    const last = bar === BARS - 1;
    for (let b = 0; b < 4; b++) {
      const t = t0 + b * spb;
      if (last) { if (b === 0) { kick(t); ch.forEach(n => tone(t, 60 + (n % 12), 2, 0.15)); tone(t, 84, 1.6, 0.2); } continue; }
      kick(t);
      if (b % 2) { hiss(t, 0.14, 0.5, 1600, 'bandpass'); hiss(t + 0.012, 0.1, 0.35, 2200, 'bandpass'); }
      hiss(t + spb / 2, 0.05, bar < 2 ? 0.08 : 0.16, 8000);
      const root = ch[0] - 24;
      tone(t, root, spb * 0.45, 0.42, 'sawtooth'); tone(t + spb / 2, root + 12, spb * 0.3, 0.24, 'sawtooth');
      if (bar >= 2) ch.forEach((n, i) => tone(t + spb / 2, n, 0.16, 0.1, 'square', (i - 1) * 0.5));
    }
    if (bar >= 4 && !last) (bar % 2 ? hookB : hookA).forEach((n, i) => {
      if (!n) return;
      const f = n + (bar % 4 === 2 ? -3 : 0);
      tone(t0 + i * spb / 2, f, 0.28, 0.2, 'triangle', 0.15);
      if (big) tone(t0 + i * spb / 2, f + 12, 0.2, 0.07, 'square', -0.3);
    });
    if (bar % 4 === 3 && !last) for (let i = 0; i < 4; i++) hiss(t0 + (3 + i / 4) * spb, 0.08, 0.15 + i * 0.08, 1200, 'bandpass');
  }
  return c.startRendering();
}

// Short feedback sounds, played live.
export function blip(ctx, grade) {
  const t = ctx.currentTime, notes = grade === 'perfect' ? [88, 95] : grade === 'good' ? [83] : grade === 'tick' ? [84] : [];
  notes.forEach((n, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = hz(n);
    g.gain.setValueAtTime(0.12, t + i * 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.05 + 0.18);
    o.connect(g).connect(ctx.destination); o.start(t + i * 0.05); o.stop(t + i * 0.05 + 0.2);
  });
}
// The sound for a move on time: both notes start together, exactly at the given moment on the audio clock.
export function ding(ctx, at, out) {
  for (const [n, v] of [[88, 0.12], [95, 0.07]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = hz(n);
    g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.2); o.connect(g).connect(out); o.start(at); o.stop(at + 0.22);
  }
}
