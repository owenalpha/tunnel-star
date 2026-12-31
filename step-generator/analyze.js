/* Song analysis: tempo, beats, bar starts and louder/quieter sections.
 * Plain JavaScript, no dependencies, no network. Works in a browser, a worker or Node.
 * Input: mono samples + sample rate. Output: see analyze().
 * Method: log-mel onset strength, autocorrelation tempo with a prior near 120 bpm, and
 * dynamic-programming beat tracking, after Ellis 2007, "Beat Tracking by Dynamic Programming". */
(function (root) {
  'use strict';
  const SR = 22050, N = 1024, HOP = 256, BANDS = 40, FPS = SR / HOP;
  // A hit registers once it is about three quarters into the window (measured with test-analysis.js).
  const LAG = N * 0.75;

  // Averages neighbouring samples before thinning them, which is enough low-pass for beat work.
  function resample(x, from, to) {
    if (from === to) return x;
    const r = from / to, out = new Float32Array(Math.floor(x.length / r));
    for (let i = 0; i < out.length; i++) {
      const a = Math.floor(i * r), b = Math.max(a + 1, Math.min(x.length, Math.floor((i + 1) * r)));
      let s = 0;
      for (let j = a; j < b; j++) s += x[j];
      out[i] = s / (b - a);
    }
    return out;
  }

  const TABLES = {};
  function tables(n) {
    if (!TABLES[n]) {
      const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), win = new Float64Array(n);
      for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(-2 * Math.PI * i / n); sin[i] = Math.sin(-2 * Math.PI * i / n); }
      for (let i = 0; i < n; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
      TABLES[n] = { cos, sin, win };
    }
    return TABLES[n];
  }
  function fft(re, im) {
    const n = re.length, { cos, sin } = tables(n);
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const h = len >> 1, step = n / len;
      for (let k = 0; k < h; k++) {
        const c = cos[k * step], s = sin[k * step];
        for (let i = k; i < n; i += len) {
          const j = i + h, a = re[j] * c - im[j] * s, b = re[j] * s + im[j] * c;
          re[j] = re[i] - a; im[j] = im[i] - b; re[i] += a; im[i] += b;
        }
      }
    }
  }

  function melBands() {
    const mel = f => 2595 * Math.log10(1 + f / 700), hz = m => 700 * (Math.pow(10, m / 2595) - 1);
    const lo = mel(30), hi = mel(10000), e = [];
    for (let i = 0; i < BANDS + 2; i++) e.push(hz(lo + (hi - lo) * i / (BANDS + 1)) * N / SR);
    return e.slice(0, BANDS).map((a, b) => {
      const w = [];
      for (let k = Math.max(1, Math.floor(a)); k <= Math.ceil(e[b + 2]) && k < N / 2; k++) {
        const v = k < e[b + 1] ? (k - a) / (e[b + 1] - a) : (e[b + 2] - k) / (e[b + 2] - e[b + 1]);
        if (v > 0) w.push([k, v]);
      }
      if (!w.length) w.push([Math.max(1, Math.round(e[b + 1])), 1]);
      return w;
    });
  }

  function features(x) {
    const frames = Math.max(1, Math.floor((x.length - N) / HOP) + 1), fb = melBands();
    const mels = new Float32Array(frames * BANDS), power = new Float32Array(frames);
    const re = new Float64Array(N), im = new Float64Array(N), WIN = tables(N).win;
    let peak = 1e-9;
    for (let f = 0; f < frames; f++) {
      let e = 0;
      for (let i = 0; i < N; i++) { const v = x[f * HOP + i] || 0; re[i] = v * WIN[i]; im[i] = 0; e += v * v; }
      power[f] = e / N;
      fft(re, im);
      for (let b = 0; b < BANDS; b++) {
        let s = 0;
        for (const [k, w] of fb[b]) s += w * (re[k] * re[k] + im[k] * im[k]);
        mels[f * BANDS + b] = s; if (s > peak) peak = s;
      }
    }
    for (let i = 0; i < mels.length; i++) mels[i] = Math.max(-80, 10 * Math.log10(mels[i] / peak + 1e-12));
    const onset = new Float32Array(frames), low = new Float32Array(frames);
    for (let f = 1; f < frames; f++) {
      let s = 0, l = 0;
      for (let b = 0; b < BANDS; b++) {
        const d = mels[f * BANDS + b] - mels[(f - 1) * BANDS + b];
        if (d > 0) { s += d; if (b < 5) l += d; }
      }
      onset[f] = s / BANDS; low[f] = l / 5;
    }
    return { frames, mels, power, onset: tidy(onset), low: tidy(low) };
  }

  // Remove the slow-moving average, smooth slightly and scale to unit deviation.
  function tidy(o) {
    const n = o.length, w = Math.round(FPS * 0.5), out = new Float32Array(n);
    let sum = 0, cnt = 0;
    for (let i = 0; i < Math.min(w, n); i++) { sum += o[i]; cnt++; }
    for (let i = 0; i < n; i++) {
      out[i] = Math.max(0, o[i] - sum / cnt);
      if (i + w < n) { sum += o[i + w]; cnt++; }
      if (i - w >= 0) { sum -= o[i - w]; cnt--; }
    }
    const g = [0.054, 0.242, 0.4, 0.242, 0.054], sm = new Float32Array(n);
    let v = 0;
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = -2; k <= 2; k++) s += g[k + 2] * (out[i + k] || 0);
      sm[i] = s; v += s * s;
    }
    const sd = Math.sqrt(v / n) || 1;
    for (let i = 0; i < n; i++) sm[i] /= sd;
    return sm;
  }

  // Autocorrelation at a fractional lag, averaged per overlapping frame.
  function acf(o, lag) {
    const a = Math.floor(lag), t = lag - a, n = o.length - a - 1;
    if (n < 10) return 0;
    let s = 0;
    for (let i = 0; i < n; i++) s += o[i] * (o[i + a] * (1 - t) + o[i + a + 1] * t);
    return s / n;
  }

  function tempo(o) {
    // Remove the mean so that a constant level does not look like periodicity.
    let m = 0; for (const v of o) m += v; m /= o.length;
    const c = o.map(v => v - m), zero = acf(c, 0) || 1, cand = [];
    for (let bpm = 55; bpm <= 210; bpm *= 1.004) {
      const p = 60 * FPS / bpm;
      const s = (acf(c, p) + 0.5 * acf(c, 2 * p) + 0.5 * acf(c, 4 * p) + 0.25 * acf(c, p / 2)) / zero;
      const oct = Math.log2(bpm / 120);
      cand.push({ bpm, raw: s, score: Math.max(0, s) * Math.exp(-0.5 * Math.pow(oct / 0.9, 2)) });
    }
    const best = cand.reduce((a, b) => b.score > a.score ? b : a);
    // Refine over long lags: an error too small to see over one beat shows over sixteen.
    let fine = best.bpm, top = -Infinity;
    for (let b = best.bpm * 0.985; b <= best.bpm * 1.015; b += 0.05) {
      const p = 60 * FPS / b, s = acf(c, 4 * p) + acf(c, 8 * p) + acf(c, 16 * p);
      if (s > top) { top = s; fine = b; }
    }
    return { bpm: fine, strength: best.raw };
  }

  function trackBeats(o, bpm) {
    const n = o.length, p = 60 * FPS / bpm, score = new Float64Array(n), back = new Int32Array(n).fill(-1);
    const lo = Math.round(p * 0.6), hi = Math.round(p * 1.6), pen = [], alpha = 100;
    for (let d = lo; d <= hi; d++) pen[d] = -alpha * Math.pow(Math.log(d / p), 2);
    for (let i = 0; i < n; i++) {
      let best = 0, at = -1;
      for (let d = lo; d <= hi && d <= i; d++) {
        const s = score[i - d] + pen[d];
        if (s > best) { best = s; at = i - d; }
      }
      score[i] = o[i] + best; back[i] = at;
    }
    let end = n - 1;
    for (let i = Math.max(0, n - Math.round(p * 1.2)); i < n; i++) if (score[i] > score[end]) end = i;
    const beats = [];
    for (let i = end; i >= 0; i = back[i]) beats.push(i);
    beats.reverse();
    return smoothBeats(beats, p);
  }

  // Replace each beat with a straight-line fit through its neighbours, then extend to both ends.
  function smoothBeats(b, p) {
    const out = b.map((_, i) => {
      const a = Math.max(0, i - 6), z = Math.min(b.length - 1, i + 6), n = z - a + 1;
      if (n < 3) return b[i];
      let mx = 0, my = 0, xy = 0, xx = 0;
      for (let j = a; j <= z; j++) { mx += j; my += b[j]; }
      mx /= n; my /= n;
      for (let j = a; j <= z; j++) { xy += (j - mx) * (b[j] - my); xx += (j - mx) * (j - mx); }
      return my + xy / xx * (i - mx);
    });
    while (out.length && out[0] - p > 0) out.unshift(out[0] - p);
    return out;
  }

  const at = (o, f, r) => { let m = 0; for (let i = Math.max(0, Math.round(f - r)); i <= f + r && i < o.length; i++) m = Math.max(m, o[i]); return m; };
  const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);
  const quantile = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))]; };

  function findSections(F, beats, phase, duration) {
    const starts = []; // bar starts, as beat indices
    for (let i = phase; i < beats.length; i += 4) starts.push(i);
    const toSec = f => Math.max(0, (f * HOP + LAG) / SR);
    if (starts.length < 8) return [{ start: 0, end: duration, energy: 'mid', loudness: 0 }];
    const bars = starts.map((s, i) => {
      const a = Math.max(0, Math.round(beats[s])), z = Math.min(F.frames, Math.round(i + 1 < starts.length ? beats[starts[i + 1]] : F.frames));
      const v = new Array(BANDS).fill(0); let e = 0, o = 0;
      for (let f = a; f < z; f++) { e += F.power[f]; o += F.onset[f]; for (let b = 0; b < BANDS; b++) v[b] += F.mels[f * BANDS + b]; }
      const n = Math.max(1, z - a);
      return { v: v.map(q => q / n), db: 10 * Math.log10(e / n + 1e-9), on: o / n };
    });
    // A boundary is a bar where the four bars before and after sound most different.
    const W = 4, nov = bars.map((_, i) => {
      if (i < W || i > bars.length - W) return 0;
      let d = 0;
      for (let b = 0; b < BANDS; b++) { const q = mean(bars.slice(i - W, i).map(r => r.v[b])) - mean(bars.slice(i, i + W).map(r => r.v[b])); d += q * q; }
      return Math.sqrt(d / BANDS);
    });
    const limit = Math.max(2, mean(nov) + 0.5 * Math.sqrt(mean(nov.map(v => Math.pow(v - mean(nov), 2)))));
    const cuts = [0];
    for (let i = W; i <= bars.length - W; i++) {
      if (nov[i] >= limit && nov[i] === Math.max(...nov.slice(Math.max(0, i - 3), i + 4)) && i - cuts[cuts.length - 1] >= W) cuts.push(i);
    }
    // Loudness and busyness decide the energy label, relative to the rest of this song.
    const dbs = bars.map(b => b.db), mid = quantile(dbs, 0.5), onMid = quantile(bars.map(b => b.on), 0.5) || 1;
    const secs = cuts.map((c, i) => {
      const part = bars.slice(c, cuts[i + 1]), rel = quantile(part.map(b => b.db), 0.5) - mid, busy = mean(part.map(b => b.on)) / onMid;
      return { start: i ? toSec(beats[starts[c]]) : 0, score: rel + 3 * (busy - 1), loudness: +rel.toFixed(1) };
    });
    secs.forEach((s, i) => {
      s.end = i + 1 < secs.length ? secs[i + 1].start : duration;
      s.energy = s.score > 0.7 ? 'high' : s.score < -2 ? 'low' : 'mid'; // GUESS: thresholds in dB
      delete s.score;
    });
    const merged = [];
    for (const s of secs) {
      const l = merged[merged.length - 1];
      if (l && l.energy === s.energy) l.end = s.end; else merged.push(s);
    }
    return merged;
  }

  // Which notes sound from time t: energy in each of the 12 note names, 200 to 2000 Hz.
  function notes(x, t) {
    const n = 4096, re = new Float64Array(n), im = new Float64Array(n), { win } = tables(n), a = Math.round(t * SR), out = new Array(12).fill(0);
    for (let i = 0; i < n; i++) re[i] = (x[a + i] || 0) * win[i];
    fft(re, im);
    for (let k = Math.ceil(200 * n / SR); k < 2000 * n / SR; k++) out[((Math.round(12 * Math.log2(k * SR / n / 440)) % 12) + 12) % 12] += Math.hypot(re[k], im[k]);
    const m = mean(out), len = Math.hypot(...out.map(v => v - m)) || 1;
    return out.map(v => (v - m) / len);
  }

  /* How clearly a new note of the tune starts at each half beat, 0 to 1. Compares the sound just before with the sound just after,
   * semitone by semitone from 220 to 3000 Hz. A note raises a few semitones; a drum raises all of them, so the usual rise is taken off. */
  function findTune(x, slots) {
    const n = 2048, { win } = tables(n), COUNT = 45, near = [];
    for (let k = 1; k < n / 2; k++) { const s = Math.round(12 * Math.log2(k * SR / n / 220)); if (s >= 0 && s < COUNT) (near[s] = near[s] || []).push(k); }
    const levels = t => {
      const re = new Float64Array(n), im = new Float64Array(n), a = Math.round(t * SR);
      for (let i = 0; i < n; i++) re[i] = (x[a + i] || 0) * win[i];
      fft(re, im);
      return near.map(ks => Math.max(...ks.map(k => Math.hypot(re[k], im[k]))));
    };
    const raw = slots.map(s => {
      const was = levels(s.t - n / SR), is = levels(s.t), top = Math.max(1e-6, ...is), floor = top * 0.03;
      const rise = is.map((v, i) => Math.log2((v + floor) / (was[i] + floor))), usual = quantile(rise.filter(v => v !== undefined), 0.5);
      // Louder semitones count for more; the best three make the note.
      const best = rise.map((r, i) => Math.max(0, r - Math.max(0, usual)) * Math.sqrt(is[i] / top)).sort((a, b) => b - a);
      return { v: (best[0] + best[1] + best[2]) / 3, top };
    });
    const loud = quantile(raw.map(r => r.top), 0.9), v = raw.map(r => r.v * Math.min(1, 4 * r.top / loud)), ref = quantile(v, 0.9) || 1;
    slots.forEach((s, i) => { s.tune = Math.min(1, v[i] / ref); });
  }

  /* Splits the song into phrases of eight beats and gives phrases that sound alike the same letter.
   * Two phrases are compared half beat by half beat on notes, tone colour and rhythm. */
  function findPhrases(x, F, slots, beats, downbeat, sections) {
    const G = 8, bands = BANDS / G, at = new Map(slots.map(s => [s.beat + s.half / 2, s]));
    const feel = new Map();
    for (const [pos, s] of at) {
      const nx = at.get(pos + 0.5), f0 = Math.max(0, Math.round((s.t * SR - LAG) / HOP)), f1 = Math.min(F.frames, nx ? Math.round((nx.t * SR - LAG) / HOP) : f0 + 10), tone = new Array(G).fill(0);
      for (let f = f0; f < f1; f++) for (let b = 0; b < BANDS; b++) tone[Math.floor(b / bands)] += F.mels[f * BANDS + b] / bands / Math.max(1, f1 - f0);
      feel.set(pos, { notes: notes(x, s.t), tone, accent: s.accent });
    }
    const all = [...feel.values()];
    for (let g = 0; g < G; g++) {
      const m = mean(all.map(f => f.tone[g])), sd = Math.sqrt(mean(all.map(f => Math.pow(f.tone[g] - m, 2)))) || 1;
      for (const f of all) f.tone[g] = Math.max(-3, Math.min(3, (f.tone[g] - m) / sd));
    }
    const build = first => {
      const ph = [];
      for (let p = first; p < beats.length; p += 8) { const v = []; for (let k = 0; k < 8; k += 0.5) v.push(feel.get(p + k) || null); ph.push({ beat: p, v }); }
      const dist = (a, b) => {
        let n = 0, dn = 0, dt = 0, da = 0;
        for (let k = 0; k < 16; k++) {
          const p = a.v[k], q = b.v[k]; if (!p || !q) continue; n++;
          let dot = 0; for (let i = 0; i < 12; i++) dot += p.notes[i] * q.notes[i]; dn += 1 - dot;
          for (let g = 0; g < G; g++) dt += Math.pow(p.tone[g] - q.tone[g], 2) / (2 * G);
          da += Math.pow(p.accent - q.accent, 2);
        }
        // Each part is near 0 for the same music and near 1 for unrelated music.
        return n < 8 ? 1 : 0.4 * dn / n + 0.4 * Math.sqrt(dt / n) + 0.2 * Math.min(1, Math.sqrt(da / n) / 0.35);
      };
      return { ph, D: ph.map(a => ph.map(b => dist(a, b))) };
    };
    // Phrases may start on either of two bars. On the right one, phrases match others closely, and each phrase either
    // carries on from the one before or clearly changes; on the wrong one, every change is smeared over two phrases.
    const untidy = ({ D }) => mean(D.map((r, i) => Math.min(...r.filter((_, j) => j !== i)))) + mean(D.slice(1).map((r, i) => Math.sqrt(r[i])));
    const early = build(downbeat), late = build(downbeat + 4), { ph, D } = untidy(late) < untidy(early) - 0.01 ? late : early;
    // Join the two most alike groups, again and again, until the rest differ,
    // most of the song returns at least once and few enough patterns remain to learn.
    let groups = ph.map((_, i) => [i]);
    const apart = (a, b) => mean(a.flatMap(i => b.map(j => D[i][j])));
    for (;;) {
      let best = Infinity, pair = null;
      for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) { const d = apart(groups[i], groups[j]); if (d < best) { best = d; pair = [i, j]; } }
      const again = groups.reduce((n, g) => n + (g.length > 1 ? g.length : 0), 0) / ph.length;
      if (!pair || best > 0.8 || (best > 0.45 && again > 0.7 && groups.length <= 12)) break; // GUESS: thresholds
      groups[pair[0]] = groups[pair[0]].concat(groups[pair[1]]); groups.splice(pair[1], 1);
    }
    groups.sort((a, b) => Math.min(...a) - Math.min(...b));
    const out = ph.map((p, i) => ({ beat: p.beat, start: beats[p.beat], pattern: groups.findIndex(g => g.includes(i)) }));
    out.forEach((p, i) => {
      p.end = i + 1 < out.length ? out[i + 1].start : Math.min(p.start + (p.start - (i ? out[i - 1].start : 0)), slots[slots.length - 1].t + 0.5);
      const mid = (p.start + p.end) / 2; p.energy = (sections.find(s => mid >= s.start && mid < s.end) || { energy: 'mid' }).energy;
    });
    return out;
  }

  /* Returns { durationSec, bpm, confidence, beats[], downbeat, slots[], sections[], phrases[] }.
   * phrases holds { beat, start, end, energy, pattern }: eight beats each, and the same pattern number means they sound alike.
   * slots holds one entry per half beat: { t, beat, half, accent, tune }: accent is how strong any sound is there, tune how clearly a note of the melody starts, both 0 to 1. */
  function analyze(samples, sampleRate, opts) {
    opts = opts || {};
    const duration = samples.length / sampleRate;
    const low = resample(samples, sampleRate, SR), F = features(low);
    const T = tempo(F.onset);
    // Songs often read equally well at half or double speed. Use the reading people would bounce to.
    let bpm = opts.bpm || T.bpm; // GUESS: 80 to 165
    if (!opts.bpm) { while (bpm < 80) bpm *= 2; while (bpm > 165) bpm /= 2; }
    const fb = trackBeats(F.onset, bpm);
    let phase = 0, top = -1;
    for (let p = 0; p < 4; p++) {
      let s = 0, n = 0;
      for (let i = p; i < fb.length; i += 4) { s += at(F.low, fb[i], 3) + 0.5 * at(F.onset, fb[i], 3); n++; }
      if (n && s / n > top) { top = s / n; phase = p; }
    }
    const sec = f => (f * HOP + LAG) / SR, beats = fb.map(sec).filter(t => t < duration);
    const slots = [], halves = [];
    for (let i = 0; i < beats.length; i++) {
      const next = i + 1 < beats.length ? fb[i + 1] : fb[i] + 60 * FPS / bpm;
      slots.push({ t: beats[i], beat: i, half: 0, raw: at(F.onset, fb[i], 3) });
      if (sec((fb[i] + next) / 2) < duration) slots.push({ t: sec((fb[i] + next) / 2), beat: i, half: 1, raw: at(F.onset, (fb[i] + next) / 2, 3) });
    }
    const ref = quantile(slots.map(s => s.raw), 0.95) || 1;
    for (const s of slots) { s.accent = Math.min(1, s.raw / ref); delete s.raw; }
    const hit = mean(slots.filter(s => !s.half).map(s => s.accent)), off = mean(slots.filter(s => s.half).map(s => s.accent));
    // GUESS: thresholds. Low confidence should prompt the player to tap the beat instead.
    const confidence = T.strength > 0.35 && hit > off ? 'high' : T.strength > 0.15 ? 'medium' : 'low';
    if (beats.length > 2) bpm = 60 * (beats.length - 1) / (beats[beats.length - 1] - beats[0]);
    const sections = findSections(F, fb, phase, duration);
    findTune(low, slots);
    return { durationSec: duration, bpm: Math.round(bpm * 10) / 10, confidence, beats, downbeat: phase, slots, sections, phrases: findPhrases(low, F, slots, beats, phase, sections) };
  }

  const api = { analyze };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SongAnalysis = api;
})(typeof self !== 'undefined' ? self : this);
