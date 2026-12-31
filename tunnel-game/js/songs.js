// The song list, loading, and turning a song into a move list at a level.
import { only, practice, looped } from './options.js';
export const LEVELS = window.StepLevels.LEVELS;
const ALL = [
  { id: 'pace', title: 'Practice: it waits for you', by: 'Every kind of move, one at a time. The tunnel stops at each move until you get it right.', src: 'songs/tunnel-bounce-slow.mp3', learn: true, wait: true, bpm: 80 },
  { id: 'learn', title: 'Learn the moves', by: 'Slow practice, up to a minute and a half. It explains one kind of move at a time.', src: 'songs/tunnel-bounce.mp3', learn: true },
  { id: 'bounce', title: 'Tunnel Bounce', by: 'Built-in warm-up, about a minute', src: 'songs/tunnel-bounce.mp3' },
  { id: 'ukulele', title: 'Happy Clappy Ukulele', by: 'Shane Ivers, 90 beats a minute', src: 'songs/happy-clappy-ukulele.mp3', extra: true },
  { id: 'bumbumbum', title: 'Bumbumbum', by: 'Shane Ivers, 120 beats a minute', src: 'songs/bumbumbum.mp3', extra: true },
  { id: 'snap', title: 'Snap Happy', by: 'Shane Ivers, 134 beats a minute', src: 'songs/snap-happy.mp3', extra: true },
];
// The GitHub version comes without the extra songs, because their license does not allow passing them on as music files.
// A song whose file is not there is left out of the list. Any other trouble leaves it in.
const there = async s => !s.extra || await (async () => {
  if ((await fetch(s.src, { method: 'HEAD', signal: AbortSignal.timeout(3000) })).status !== 404) return true;
  const stop = new AbortController(), r = await fetch(s.src, { signal: stop.signal }); stop.abort(); return r.status !== 404; // some servers do not know HEAD
})().catch(() => true);
const have = await Promise.all(ALL.map(there));
export const SONGS = ALL.filter((_, i) => have[i]);
export function fileSong(file) { return { id: 'file', title: file.name.replace(/\.[^.]+$/, ''), by: 'Your file. It stays on this device.', file }; }

// Where the sound stops: many files end in a few silent seconds, and no move belongs there.
export function soundEnd(x, rate) {
  const w = Math.round(rate / 10), loud = []; for (let i = 0; i + w <= x.length; i += w) { let s = 0; for (let k = i; k < i + w; k++) s += x[k] * x[k]; loud.push(Math.sqrt(s / w)); }
  const floor = [...loud].sort((a, b) => a - b)[Math.floor(loud.length * 0.9)] * 0.03; // well under the loud parts of the song
  let n = loud.length; while (n && loud[n - 1] <= floor) n--; return n ? n * w : x.length;
}
function analyse(buffer) {
  const n = buffer.length, mono = new Float32Array(n), c = buffer.numberOfChannels;
  for (let k = 0; k < c; k++) { const d = buffer.getChannelData(k); for (let i = 0; i < n; i++) mono[i] += d[i] / c; }
  const heard = mono.slice(0, Math.max(soundEnd(mono, buffer.sampleRate), Math.min(n, 20 * buffer.sampleRate)));
  return new Promise((ok, no) => {
    const w = new Worker(new URL('step/worker.js', document.baseURI));
    w.onmessage = ({ data }) => { w.terminate(); data.error ? no(new Error(data.error)) : ok(data.analysis); };
    w.onerror = e => { w.terminate(); no(new Error(e.message || 'the analysis stopped')); };
    w.postMessage({ mono: heard, rate: buffer.sampleRate }, [heard.buffer]);
  });
}
async function load(song, ctx, say) {
  say('Opening the song'); let bytes;
  if (song.file) bytes = await song.file.arrayBuffer();
  else { const r = await fetch(song.src); if (!r.ok) throw new Error(`${song.title} did not load (${r.status})`); bytes = await r.arrayBuffer(); }
  try { song.buffer = await ctx.decodeAudioData(bytes); }
  catch { throw new Error('This file could not be opened as music. Try an MP3, M4A or WAV that is not copy-protected.'); }
  if (song.buffer.duration < 20) { song.buffer = null; throw new Error('That song is too short. Pick one of at least 20 seconds.'); }
  if (song.learn) return;
  say('Finding the beat'); song.analysis = await analyse(song.buffer);
}
// Practice that waits, with any song: slower, every beat on a steady grid, and the moves moved along with it.
async function slowDown(song, charts, cut, ctx, say) {
  const { beats, bpm } = song.analysis, slow = Math.round(Math.max(0.6, Math.min(0.8, 84 / bpm)) * bpm), spb = 60 / slow;
  const end = Math.min(cut || song.buffer.duration, 240), have = beats.filter(b => b <= end).length - 1, count = Math.floor(have / 4) * 4;
  if (count < 8) throw new Error('No steady beat was found in that song. Try another one.');
  const place = t => { let i = beats.findIndex(b => b > t); i = Math.max(0, Math.min(beats.length - 2, (i < 0 ? beats.length : i) - 1)); return (i + (t - beats[i]) / (beats[i + 1] - beats[i])) * spb; };
  const key = [slow, count].join(); if (song.slow?.key !== key) {
    say('Slowing the song down');
    const chans = Array.from({ length: Math.min(2, song.buffer.numberOfChannels) }, (_, c) => song.buffer.getChannelData(c).slice()), rate = song.buffer.sampleRate;
    const out = await new Promise((ok, no) => {
      const w = new Worker(new URL('js/stretch-worker.js', document.baseURI)); w.onmessage = e => { w.terminate(); ok(e.data); }; w.onerror = e => { w.terminate(); no(new Error(e.message || 'the song could not be slowed down')); };
      w.postMessage({ chans, rate, beats, spb, count }, chans.map(c => c.buffer));
    });
    const buffer = ctx.createBuffer(out.length, out[0].length, rate); out.forEach((o, c) => buffer.copyToChannel(o, c)); song.slow = { key, buffer };
  }
  return { buffer: song.slow.buffer, wait: true, place, loop: count * spb, cut: 0, charts: charts.map(c => ({ ...c, bpm: slow, durationSec: place(c.durationSec), beats: c.beats.map(place), sections: c.sections.map(s => ({ ...s, start: place(s.start), end: place(s.end) })),
    moves: c.moves.map(m => ({ ...m, t: place(m.t), ...(m.keep && { keep: place(m.t + m.keep) - place(m.t) }), ...(m.hold && { hold: m.hold * bpm / slow }) })) })) };
}
// who: one { level, opts } per player, opts as in options.js.
export async function prepare(song, who, short, ctx, say = () => {}, wait = false) {
  if (!song.analysis && !(song.learn && song.buffer)) { song.loading ||= load(song, ctx, say).finally(() => song.loading = null); await song.loading; }
  if (song.learn) {
    const charts = who.map(w => practice(w.opts, song.bpm)), end = Math.max(...charts.map(c => c.durationSec));
    if (song.wait) return { buffer: song.buffer, wait: true, cut: 0, charts: charts.map(c => ({ ...c, durationSec: end })) };
    return { buffer: looped(song.buffer, end, ctx), cut: end, charts: charts.map(c => ({ ...c, durationSec: end })) };
  }
  const charts = who.map(({ level, opts }) => {
    const full = window.StepGenerator.generate(song.analysis, level, { title: song.title, seed: 1, splits: true, ...opts, holds: !opts.noHolds });
    if (!full.moves.length) throw new Error('No steady beat was found in that song. Try another one.');
    const list = only(full, opts); // the generator already follows the options; this makes sure of it
    return short && full.durationSec > 110 ? { ...list, durationSec: 90, moves: list.moves.filter(m => m.t < 87).map(m => { if (!m.keep || m.t + m.keep <= 88.5) return m; const { keep, ...r } = m; return 88.5 - m.t < 0.8 ? r : { ...r, keep: 88.5 - m.t }; }) } : list;
  });
  const cut = short && song.buffer.duration > 110 ? 90 : 0;
  return wait ? slowDown(song, charts, cut, ctx, say) : { buffer: song.buffer, cut, charts };
}
