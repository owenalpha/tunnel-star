// Checks the analysis against generated songs whose beats, bar starts and sections are known exactly.
const { analyze } = require('./analyze.js');
const SR = 44100;
function song({ bpm, offset = 0.4, bars = 32, quiet = [8, 16], drift = 0, seed = 1 }) {
  let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647 * 2 - 1;
  const beats = []; let t = offset;
  for (let i = 0; i < bars * 4; i++) { beats.push(t); t += 60 / (bpm * (1 + drift * Math.sin(i / 20))); }
  const x = new Float32Array(Math.ceil((t + 0.5) * SR));
  const add = (t0, len, f) => { const s = Math.round(t0 * SR); for (let i = 0; i < len * SR && s + i < x.length; i++) x[s + i] += f(i / SR); };
  beats.forEach((b, i) => {
    const bar = i >> 2, q = bar >= quiet[0] && bar < quiet[1], g = q ? 0.25 : 1, root = [220, 174.6, 196, 164.8][bar % 4];
    const len = (beats[i + 1] || t) - b;
    if (!q || i % 4 === 0) add(b, 0.18, u => g * (i % 4 === 0 ? 0.9 : 0.55) * Math.sin(2 * Math.PI * (55 * u + 6 * (1 - Math.exp(-u * 30)))) * Math.exp(-u * 18));
    if (i % 2 && !q) add(b, 0.12, u => 0.3 * rnd() * Math.exp(-u * 30));
    for (const h of [0, 0.5]) add(b + h * len, 0.04, u => g * 0.12 * rnd() * Math.exp(-u * 90));
    add(b, len, u => g * 0.12 * (Math.sin(2 * Math.PI * root * u) + Math.sin(2 * Math.PI * root * 1.5 * u)) * Math.exp(-u * 2));
  });
  return { x, beats, quiet: [beats[quiet[0] * 4], beats[quiet[1] * 4]] };
}
let bad = 0;
for (const c of [{ bpm: 75 }, { bpm: 92 }, { bpm: 100, offset: 1.3 }, { bpm: 120 }, { bpm: 128, drift: 0.02 }, { bpm: 140 }, { bpm: 160 }]) {
  const s = song(c), a = analyze(s.x, SR);
  const err = s.beats.map(b => a.beats.reduce((m, v) => Math.abs(v - b) < Math.abs(m) ? v - b : m, 9)).sort((p, q) => p - q);
  const hit = err.filter(e => Math.abs(e) < 0.05).length / err.length;
  const down = a.beats.filter((_, i) => i % 4 === a.downbeat).filter(t => s.beats.some((b, i) => i % 4 === 0 && Math.abs(b - t) < 0.06)).length / (s.beats.length / 4);
  const low = a.sections.filter(q => q.energy === 'low' && q.start > 1 && q.end < a.durationSec - 5)[0];
  const secOk = low && Math.abs(low.start - s.quiet[0]) < 2.5 && Math.abs(low.end - s.quiet[1]) < 2.5;
  // Double or half tempo counts as correct: with a steady half-beat pulse both are fair readings,
  // and the generator's limits are in seconds. The average tempo is compared, since one song drifts.
  const real = 60 * (s.beats.length - 1) / (s.beats[s.beats.length - 1] - s.beats[0]);
  const ratio = [0.5, 1, 2].find(k => Math.abs(a.bpm / (real * k) - 1) < 0.01);
  const ok = ratio && hit > 0.95 && down > 0.9 && secOk; if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', JSON.stringify(c), 'bpm', a.bpm + (ratio === 1 ? '' : ' (x' + ratio + ')'), 'beats', Math.round(hit * 100) + '%', 'median error', Math.round(err[err.length >> 1] * 1000) + ' ms', 'bars', Math.round(down * 100) + '%', 'quiet part', secOk ? 'found' : 'missed ' + JSON.stringify(a.sections));
}
// Phrases: a song built from known parts, with different random noise and one drum fill each time a part returns.
{
  const form = 'AABBAACCAABBAADDA', roots = { A: [220, 175], B: [196, 262], C: [147, 330], D: [247, 165] }, hats = { A: [0, 0.5], B: [0], C: [0, 0.25, 0.5, 0.75], D: [0.5] };
  const len = 60 / 124, x = new Float32Array(Math.ceil((form.length * 8 * len + 1) * SR)); let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647 * 2 - 1;
  const add = (t0, d, f) => { const s = Math.round(t0 * SR); for (let i = 0; i < d * SR && s + i < x.length; i++) x[s + i] += f(i / SR); };
  for (let b = 0; b < form.length * 8; b++) {
    const k = form[b >> 3], t = 0.3 + b * len, f = roots[k][(b >> 2) % 2];
    add(t, 0.15, u => (b % 4 ? 0.5 : 0.9) * Math.sin(2 * Math.PI * 60 * u) * Math.exp(-u * 20));
    for (const h of hats[k]) add(t + h * len, 0.05, u => 0.2 * rnd() * Math.exp(-u * 70));
    if (b % 16 === 15) add(t + 0.25 * len, 0.1, u => 0.2 * rnd() * Math.exp(-u * 30));
    add(t, len, u => 0.15 * (Math.sin(2 * Math.PI * f * u) + Math.sin(2 * Math.PI * f * 1.26 * u)) * Math.exp(-u * 3) + 0.004 * rnd());
  }
  const got = analyze(x, SR).phrases.map(p => String.fromCharCode(65 + p.pattern)).join('');
  let right = 0, pairs = 0;
  // The last phrase is cut short by the end of the file, so it is left out.
  for (let i = 0; i < form.length - 1; i++) for (let j = 0; j < i; j++) { pairs++; if ((form[i] === form[j]) === (got[i] === got[j])) right++; }
  const ok = right === pairs; if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', 'phrases', form, 'found', got);
}
// Tune: a melody with a known rhythm over drums on every half beat and a held chord. Steps should find the notes, not the drums.
for (const bpm of [96, 124, 158]) {
  const len = 60 / bpm, beats = 128, bars = [[0, 1, 1.5, 2.5, 3], [0, 0.5, 1.5, 2, 3, 3.5], [0, 1.5, 3], [0, 0.5, 1, 2, 2.5]], scale = [440, 494, 554, 659, 740, 880];
  const x = new Float32Array(Math.ceil((beats * len + 1) * SR)), want = new Set(); let r = 11; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647 * 2 - 1;
  const add = (t0, d, f) => { const s = Math.round(t0 * SR); for (let i = 0; i < d * SR && s + i < x.length; i++) x[s + i] += f(i / SR); };
  let note = 0;
  for (let b = 0; b < beats; b++) {
    const t = 0.3 + b * len;
    add(t, 0.2, u => 0.7 * Math.sin(2 * Math.PI * (50 + 60 * Math.exp(-u * 40)) * u) * Math.exp(-u * 18));
    if (b % 2) add(t, 0.15, u => 0.35 * rnd() * Math.exp(-u * 30));
    for (const h of [0, 0.5]) add(t + h * len, 0.05, u => 0.2 * rnd() * Math.exp(-u * 80));
    if (b % 8 === 0) for (const f of [220, 277, 330]) add(t, 8 * len, u => 0.06 * Math.sin(2 * Math.PI * f * u));
  }
  for (let bar = 0; bar < beats / 4; bar++) bars[bar % 4].forEach((on, i, all) => {
    const f = scale[note = (note + 1 + ((bar * 7 + i * 3) % 4)) % 6], d = ((all[i + 1] || 4) - on) * len; want.add(bar * 4 + on);
    add(0.3 + (bar * 4 + on) * len, d, u => 0.16 * (Math.sin(2 * Math.PI * f * u) + 0.4 * Math.sin(4 * Math.PI * f * u)) * Math.min(1, u * 100) * Math.min(1, (d - u) * 60) * Math.exp(-u * 1.5));
  });
  const got = analyze(x, SR, { bpm }), on = [], off = [];
  for (const s of got.slots) { const pos = Math.round((s.t - 0.3) / len * 2) / 2; if (pos > 0 && pos < beats) (want.has(pos) ? on : off).push(s.tune); }
  let right = 0; for (const a of on) for (const b of off) right += a > b ? 1 : a === b ? 0.5 : 0; right /= on.length * off.length;
  const ok = right > 0.9; if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', 'tune at', bpm, 'bpm: a note scores above an empty half beat', (right * 100).toFixed(1) + '% of the time; notes over 0.4:', Math.round(on.filter(v => v > 0.4).length / on.length * 100) + '%, empty over 0.4:', Math.round(off.filter(v => v > 0.4).length / off.length * 100) + '%');
}
process.exit(bad ? 1 : 0);
