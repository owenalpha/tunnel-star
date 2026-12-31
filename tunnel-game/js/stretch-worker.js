// Slows a song down without changing its pitch, and puts every beat exactly on a steady grid.
// in: { chans, rate, beats: beat times in seconds, spb: seconds per beat afterwards, count: beats to make }
// The result starts on the first beat and is count beats long, so it can repeat without a stumble.
// How: overlapping windows are copied at a slower pace, and each is shifted a little to line up with the one before (WSOLA).
onmessage = ({ data: { chans, rate, beats, spb, count } }) => {
  const H = Math.round(rate * 0.04), N = H * 2, R = Math.round(rate * 0.012), len = Math.round(count * spb * rate), n = chans[0].length, D = 8;
  const mono = new Float32Array(n); for (const c of chans) for (let i = 0; i < n; i++) mono[i] += c[i] / chans.length;
  const small = new Float32Array(Math.ceil(n / D)); for (let i = 0; i < n; i++) small[i / D | 0] += mono[i] / D; // for a quick first search
  const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  const from = t => { const b = Math.max(0, t / spb), i = Math.min(beats.length - 2, Math.floor(b)); return (beats[i] + (b - i) * (beats[i + 1] - beats[i])) * rate; };
  const score = (x, a, b, m, step) => { let s = 0, e = 1e-9; for (let i = 0; i < m; i += step) { const v = x[b + i] || 0; s += (x[a + i] || 0) * v; e += v * v; } return s / Math.sqrt(e); };
  const out = chans.map(() => new Float32Array(len)); let last = null;
  for (let at = -H; at < len; at += H) { // at: where this window starts in the result, its middle is H later
    const want = Math.round(from((at + H) / rate)) - H; let pos = want;
    if (last !== null) {
      const next = last + H; let best = -Infinity; // what would have followed naturally
      for (let d = -R; d <= R; d += D) { const s = score(small, Math.round(next / D), Math.round((want + d) / D), H / D | 0, 1); if (s > best) { best = s; pos = want + d; } }
      const mid = pos; best = -Infinity;
      for (let d = -D; d <= D; d++) { const s = score(mono, next, mid + d, H, 3); if (s > best) { best = s; pos = mid + d; } }
    }
    last = pos;
    for (let c = 0; c < chans.length; c++) for (let i = Math.max(0, -at), e = Math.min(N, len - at); i < e; i++) out[c][at + i] += (chans[c][pos + i] || 0) * win[i];
  }
  const f = Math.round(rate * 0.004); for (const o of out) for (let i = 0; i < f; i++) { o[i] *= i / f; o[len - 1 - i] *= i / f; }
  postMessage(out, out.map(o => o.buffer));
};
