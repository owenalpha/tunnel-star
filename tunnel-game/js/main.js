import { placeholderChart } from './chart.js';
import { blip } from './music.js';
import { Timing, Claps, NEED, BEAT } from './timing.js';
import { Dinger, ON_TIME } from './ding.js';
import { Drum } from './drum.js';
import { drift } from './drift.js';
import { SONGS, LEVELS, fileSong, prepare } from './songs.js';
import { framing, Calibration, COLUMN, COLUMN_TWO, normalise, puppet, points, JOINTS } from './body.js';
import { Judge, Team, forTwo, band, satisfied, column, TUNE, progress, setMoveSize, ballAt } from './judge.js';
import { Waiter, Pacer } from './waiter.js';
import { BARS } from './chart.js';
import { Renderer, COL, TUNNELS, setTunnel, SHAPES, setShape } from './render.js';
import { autopilot } from './auto.js';
import { Tracker } from './tracker.js';
import { PairTracker } from './pair.js';
import { USES, clean, seated, allowed, only, guideFor } from './options.js';
import { KINDS, COLOURS, cleanLook } from './avatar.js';
import * as library from './library.js';
import * as plex from './plex.js';
import * as words from './words.js';
import * as moving from './progress.js';
import { purse, worth } from './points.js';
import { HandPointer } from './hand.js';
import { previewOn, stopPreview, previewing } from './preview.js';

const $ = id => document.getElementById(id), cv = $('stage'), g = cv.getContext('2d'), video = $('cam');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('tunnel.' + k)) ?? d; } catch { return d; } }, set(k, v) { if (this.closed) return; try { localStorage.setItem('tunnel.' + k, JSON.stringify(v)); } catch { } } };
const SPEED = { easy: 5, medium: 5.8, hard: 6.6 };

let ctx, src, fade, startAt = 0, lag = 0, mode = 'title', source = 'demo';
const levels = ['level', 'level2'].map(k => { const v = store.get(k, 2); return LEVELS.some(l => l.id === v) ? v : 2; }); // older saves held a word
let players = ['one', 'team', 'versus'].includes(store.get('players', 'one')) ? store.get('players', 'one') : 'one';
let song = SONGS.find(s => s.id === store.get('song', 'bounce')) || SONGS.find(s => s.id === 'bounce'), short = store.get('short', true);
let names = store.get('names', true) !== false, ding = store.get('ding', true) !== false, drums = store.get('drums', false) === true, drum = null; // the moves in words at the top, and the sound for a move on time
let practice = !!song.wait || !!store.get('practice', false); // the tunnel waits at each move, with any song
const waits = () => !!song.wait || (practice && !song.learn);
let delay = store.get('delay', null), picture = store.get('picture', 0);      // seconds
const show3 = placeholderChart('hard'); // the title screen shows every kind of move
let ready = null, custom = null, pausedBy = null, team = null;
const tracker = new Tracker(video), pair = new PairTracker(); let pose = null;

// One entry per player. Everything that belongs to a person lives here.
const all = [0, 1].map(i => [cleanLook(store.get(['avatar', 'avatar2'][i], null), i), i]).map(([look, i]) => ({ i, opts: clean(store.get(['moves', 'moves2'][i], null)), R: new Renderer(g, look), body: null, cal: null, seen: 0, judge: null, chart: show3, lm: null }));
const bank = purse(store, n => document.querySelectorAll('.points').forEach(e => e.textContent = `${n.toLocaleString()} points`));
const [one, second] = all, isTwo = () => players !== 'one', active = () => isTwo() ? all : [one];
let inPlay = [one]; // who is in the current game
const setCharts = c => all.forEach((p, i) => { p.chart = Array.isArray(c) ? c[i] || c[0] : c; p.R.setChart(p.chart); });
const showTitle = () => setCharts(all.map(p => only(show3, p.opts))); // the title screen follows the move options
showTitle();

/* ---------- clock ---------- */
let pacer = null, pace = null; // the tunnel's own time in the practice that waits, otherwise null
const musicNow = () => ctx ? ctx.currentTime - startAt - lag : 0;
const songNow = () => pace !== null && ['play', 'paused', 'results'].includes(mode) ? pace : musicNow();
const songAtFrame = ts => songNow() - (performance.now() - ts) / 1000;
async function audio() { ctx ||= new AudioContext({ latencyHint: 'interactive' }); await ctx.resume(); }
let dinger = null;
const TAIL = 1.6; // seconds after the last move until the results, while the music fades
let finale = 0, fading = false; // finale: when the last move or hold ends
function playBuffer(b, lead, cut, loop) {
  stopSound(); src = ctx.createBufferSource(); src.buffer = b; fade = ctx.createGain(); src.connect(fade).connect(ctx.destination);
  startAt = ctx.currentTime + lead; lag = ctx.outputLatency || ctx.baseLatency || 0; src.start(startAt);
  if (loop) { src.loop = true; src.loopEnd = Math.min(b.duration, ready.loop || BARS * 240 / ready.charts[0].bpm); fade.gain.value = 0.45; }
  else if (cut) { fade.gain.setValueAtTime(1, startAt + cut - TAIL + 0.2); fade.gain.linearRampToValueAtTime(0, startAt + cut); }
}
function stopSound() { try { src?.stop(); } catch { } src = null; dinger?.stop(); dinger = null; drum?.stop(); drum = null; }

/* ---------- screens ---------- */
function show(m) {
  stopPreview(); 
  mode = m; document.body.dataset.mode = m; document.body.dataset.two = inPlay.length > 1;
  for (const s of ['title', 'results', 'paused', 'test', 'timing']) $(s).hidden = s !== m;
  $('quit').hidden = m === 'title' || m === 'results'; if (m !== 'play') $('skip').hidden = true;
}
function say(s) { for (const id of ['note', 'testNote']) { $(id).textContent = s; $(id).hidden = !s; } }
function pickLevel(i, id) {
  levels[i] = id; store.set(['level', 'level2'][i], id); const L = LEVELS.find(l => l.id === id);
  document.querySelectorAll(`[name=level${i}]`).forEach(r => r.checked = +r.value === id); $('levelName' + i).textContent = `${L.name}: ${L.ages}${L.types.duck || L.types.twist ? '' : ', no twists or ducks'}`;
}
function pickPlayers(v) {
  players = v; store.set('players', v); document.querySelectorAll('[name=players]').forEach(r => r.checked = r.value === v);
  $('levels1').hidden = !isTwo() || !!song.learn; $('moves1').hidden = !isTwo(); $('moves0').querySelector('legend').textContent = isTwo() ? 'Player 1 moves' : 'Moves'; $('levels0').querySelector('legend').textContent = isTwo() ? 'Player 1 level (left)' : 'Level';
  $('playersNote').textContent = { one: '', team: 'Side by side, one shared score. Land the same beat together for a bonus.', versus: 'Side by side, highest score wins. Pick a level each to make it fair.' }[v]; $('playersNote').hidden = !isTwo();
}
const wordsUi = words.init({ changed: () => wordsUi.songPicked(song), async sound(s) { await audio(); s.sound ||= s.buffer || await ctx.decodeAudioData(await s.file.arrayBuffer()); return { ctx, buffer: s.sound }; } });
// Under the song's name: who made it, and once the game has listened to it, whether its speed changes too much.
function songLine() {
  const d = drift(song.analysis); $('songBy').classList.toggle('warn', !!d?.much); $('songBy').textContent = d?.much ? `This song speeds up and slows down, from about ${d.low} to ${d.high} beats a minute. Moves may slip off the beat. Turn on the bass drum to check.` : song.by;
}
function pickSong(s) {
  song = s; if (s.id !== 'file') store.set('song', s.id);
  let o = $('song').querySelector('[value=file]'); if (s.id === 'file') { if (!o) { o = new Option('', 'file'); $('song').prepend(o); } o.textContent = s.title; }
  $('song').value = s.id; $('songNow').textContent = s.title; songLine(); say(''); library.songPicked(s); wordsUi.songPicked(s);
  if (s.wait) setPractice(true); else setPractice(practice);
  $('levels0').hidden = !!s.learn; $('levels1').hidden = !!s.learn || !isTwo(); $('short').closest('label').hidden = !!s.learn;
}
// Practice stays on while the player looks for another song.
function setPractice(on) {
  practice = on; store.set('practice', on); $('practice').checked = waits(); $('practice').closest('label').hidden = !!song.learn && !song.wait;
  $('play').textContent = waits() ? 'Practice with camera' : 'Play with camera';
}
function pickMoves(i, change) {
  const p = all[i], o = p.opts = clean({ ...p.opts, ...change }), at = $('moves' + i); store.set(['moves', 'moves2'][i], o);
  at.querySelectorAll('[type=radio]').forEach(r => r.checked = r.value === o.use);
  for (const [k, off] of [['noJumps', o.use === 'arms'], ['noDucks', o.use !== 'all'], ['noTurns', o.use === 'arms' || o.noJumps || o.noCombos], ['noLifts', o.use === 'arms'], ['noTwists', o.use !== 'all'], ['noHolds', false], ['noCombos', false]]) { const c = at.querySelector(`[name^=${k}]`); c.checked = off || o[k]; c.disabled = off; }
  at.querySelector('p').textContent = { all: '', feet: `Steps, slides, turns${o.noLifts ? '' : ', knees'} and jumps. No hands, ducks or twists.`, arms: 'Hits and grabs only. You can play sitting down, and your feet do not need to show.' }[o.use]; at.querySelector('p').hidden = o.use === 'all';
  if (mode === 'title') showTitle();
}
let wake; const awake = async () => { try { wake = await navigator.wakeLock?.request('screen'); } catch { } };

const cameraTrouble = e => e.name === 'NotAllowedError' ? 'The camera is blocked. If you just chose Allow, press the button again. Otherwise open this page in Chrome or Edge and allow the camera there. Keyboard play works here.'
  : e.name === 'NotFoundError' ? 'No camera was found on this device. You can still play with the keyboard.'
  : e.name === 'NotReadableError' ? 'Another app is using the camera. Close it, then press the button again.' : e.message;
async function start(kind) {
  if (start.busy) return; start.busy = true; say('');
  const test = kind === 'test' || kind === 'timing', keep = mode === 'test' && kind === 'camera' && inPlay.length === active().length && inPlay.every(p => p.cal && !!p.cal.seated === seated(p.opts));
  source = test ? 'camera' : kind; const two = isTwo() && kind !== 'timing';
  try {
    await audio(); awake();
    const getSong = async quiet => {
      ready = custom || await prepare(song, active().map(p => ({ level: levels[p.i], opts: p.opts })), short, ctx, quiet ? () => { } : say, waits());
      if (two) ready = { ...ready, charts: active().map((p, i) => forTwo(ready.charts[i] || ready.charts[0], i ? -1 : 1)) };
    };
    if (source === 'camera') {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotFoundError' });
      say('Waiting for the camera. Choose Allow if you are asked.');
      await tracker.camera(two);
      const songJob = test ? Promise.resolve() : getSong(true); songJob.catch(() => { });
      await tracker.load(p => say(`Loading body tracking: ${Math.round(p * 100)}%`), two ? 2 : 1);
      if (!test) say('Finding the beat in your song'); await songJob; say('');
      inPlay = kind === 'timing' ? [one] : active(); if (keep) framed(); else beginSetup(test && kind);
    } else { await getSong(); say(''); inPlay = active(); beginLevel(); }
  } catch (e) {
    console.warn(e); tracker.stop(); inPlay = [one]; showTitle();
    useHand(false); say(cameraTrouble(e));
    show('title');
  } finally { start.busy = false; }
}

/* ---------- menus by hand ---------- */
const pointer = new HandPointer({
  root() { const d = [...document.querySelectorAll('dialog[open]')].pop(); return d || (mode === 'title' && !$('songList').hidden ? $('songList').parentNode : ['title', 'results', 'paused', 'test'].includes(mode) && !start.busy ? $(mode) : null); },
  press() { if (ctx) blip(ctx, 'tick'); },
});
let handSay = '';
function useHand(on) { pointer.set(on); document.body.classList.toggle('handy', on); $('handOn').textContent = on ? 'Stop using my hand' : 'Use my hand'; handSay = ''; }
$('handOn').onclick = async () => {
  if (start.busy) return; if (pointer.on) { useHand(false); tracker.stop(); return say(''); }
  start.busy = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotFoundError' });
    await audio(); say('Waiting for the camera. Choose Allow if you are asked.'); await tracker.camera(isTwo()); await tracker.load(p => say(`Loading body tracking: ${Math.round(p * 100)}%`), isTwo() ? 2 : 1); say(''); useHand(true);
  } catch (e) { console.warn(e); tracker.stop(); say(cameraTrouble(e)); } finally { start.busy = false; }
};
function handTip(now) { // keep telling the player what to do, without wiping other messages
  if (mode !== 'title' || start.busy || $('note').textContent !== handSay && !$('note').hidden) return;
  const s = !pointer.people || now - (pose?.ts ?? 0) > 2000 ? 'Step back until the camera sees your head and hands.' : 'Raise one hand to point. Keep it on a button until the ring is full to choose it.'; if (s !== handSay || $('note').hidden) say(handSay = s);
}

/* ---------- setup: framing, then clap timing ---------- */
let setup, clap;
function beginSetup(test = false) {
  stopSound(); setup = { test, okSince: 0 }; pair.reset();
  for (const p of inPlay) { p.cal = p.body = p.lm = null; p.try = new Calibration(); p.msg = 'Step into view'; }
  show('setup');
}
function setupPose(p, now) {
  const two = inPlay.length > 1;
  for (const q of inPlay) q.msg = framing(q.lm, p.aspect, two, seated(q.opts));
  if (two && inPlay.every(q => q.lm)) {
    const [a, b] = pair.slots; if (Math.abs(a.c.x - b.c.x) < 2.8 * (a.torso + b.torso) / 2) inPlay.forEach(q => q.msg ||= 'Take a big step apart');
  }
  if (inPlay.some(q => q.msg)) { setup.okSince = 0; inPlay.forEach(q => q.try.reset()); return; }
  setup.okSince ||= now; inPlay.forEach(q => q.try.add(q.lm, q.world, p.aspect));
  if (now - setup.okSince > 2000 && one.try.s.length >= 10) {
    for (const q of inPlay) { q.cal = q.try.finish(seated(q.opts), two ? COLUMN_TWO : COLUMN); q.seen = now; }
    if (two) { pair.slots.forEach((s, i) => pair.enroll(i, { homeX: s.c.x, torso: s.torso, app: s.f?.app })); setup.alike = pair.lookalikes(); }
    setup.test === 'timing' ? beginTiming() : setup.test ? beginTest() : framed();
  }
}
function framed() { delay === null && !ready?.wait ? beginClap() : beginLevel(setup?.alike ? 'You are dressed alike, so try not to swap places' : ''); }
const CLAP_BEAT = 0.75, LISTEN = 4, CLAPS = 10;
function beginClap(again = 0) {
  clap = { hits: [], again, count: 0, nodes: [] }; inPlay.forEach(p => p.clap = new Claps()); show('clap');
  stopSound(); lag = ctx.outputLatency || ctx.baseLatency || 0; startAt = ctx.currentTime + 1;
  for (let i = 0; i < LISTEN + CLAPS; i++) {
    const o = ctx.createOscillator(), v = ctx.createGain(), t = startAt + i * CLAP_BEAT; o.type = 'triangle'; o.frequency.value = i < LISTEN ? 440 : 880;
    v.gain.setValueAtTime(0.5, t); v.gain.exponentialRampToValueAtTime(0.001, t + 0.12); o.connect(v).connect(ctx.destination); o.start(t); o.stop(t + 0.15); clap.nodes.push(o);
  }
}
function clapPose(p, s) {
  const at = p.clap.push(s, p.body); if (at === null) return; clap.count++;
  if (at > (LISTEN - 0.4) * CLAP_BEAT) clap.hits.push(((at + 0.12) % CLAP_BEAT) - 0.12); // accepts 120 ms early to 630 ms late
}
export function clapResult(hits) { // the typical offset, or null when the claps disagree
  if (hits.length < 5) return null;
  const m = [...hits].sort((a, b) => a - b), med = m[m.length >> 1], spread = hits.map(h => Math.abs(h - med)).sort((a, b) => a - b)[hits.length >> 1];
  return spread > 0.09 ? null : Math.max(0, med);
}
const hush = () => clap?.nodes.forEach(o => { try { o.stop(); } catch { } });
function endClap() {
  hush(); const r = clapResult(clap.hits);
  if (r !== null) { setDelay(r); beginLevel(); } else if (clap.again < 1) beginClap(1); else { if (delay === null) setDelay(0.18, false); beginLevel('Timing test unclear, so using a typical delay'); }
}
function setDelay(d, save = true) { delay = Math.round(d * 1000) / 1000; if (save) store.set('delay', delay); $('delay').value = Math.round(delay * 1000); $('delayOut').textContent = Math.round(delay * 1000) + ' ms'; }

/* ---------- timing test: clap or jump to a steady ding for as long as you like ---------- */
let timing = null, handsUp = 0;
function beginTiming() {
  stopSound(); hush(); timing?.stop(); lag = ctx.outputLatency || ctx.baseLatency || 0; startAt = ctx.currentTime + 1; handsUp = 0;
  timing = new Timing(ctx, startAt, seated(one.opts)); show('timing');
}
function endTiming() { timing?.stop(); timing = null; }
function saveTiming() {
  const r = timing?.result; if (!r?.ok) return; const ms = Math.round(r.off * 1000); setDelay(r.off); home(); say(`Timing saved: ${ms} ms. The game now takes that off when it scores your moves.`);
}
function timingPose(p, s, now) {
  timing.push(s, p.body); const b = p.body, up = timing.result?.ok && b.lWr[1] > b.nose[1] + 0.2 && b.rWr[1] > b.nose[1] + 0.2;
  handsUp = up ? handsUp || now : 0; if (handsUp && now - handsUp > 1500) saveTiming();
}
function drawTiming(now) {
  timing.tick(); const s = musicNow(), k = ((s / BEAT) % 1 + 1) % 1, r = timing.result, hits = timing.recent, u = Math.min(W, H), cx = W / 2, R = one.R, ms = x => Math.round(x * 1000), sit = timing.seated, jump = timing.kind === 'jump';
  g.fillStyle = '#0a5563'; g.fillRect(0, 0, W, H); const line = (t, y, z, c = '#fff') => R.text(t, cx, y, Math.min(z, W / t.length * 1.75), c);
  const lost = now - one.seen > 1500; line(lost ? 'Step into view' : sit ? 'Clap on every ding' : 'Clap on every ding, or jump and land on it', H * 0.1, u * 0.075);
  // The answer in the middle of a circle that beats with the ding.
  const cy = H * 0.37, q = u * 0.17 * (1 + 0.16 * (s < 0 ? 0 : Math.max(0, 1 - k * 3))); g.fillStyle = r?.ok ? '#0e8f8a' : '#12444f'; g.beginPath(); g.arc(cx, cy, q, 0, 7); g.fill(); g.lineWidth = u * 0.012; g.strokeStyle = COL.step; g.stroke();
  R.text(r ? String(ms(r.off)) : '?', cx, cy - u * 0.015, u * 0.13, r?.ok ? COL.step : '#fff'); R.text('ms late', cx, cy + u * 0.075, u * 0.036, '#fff');
  if (handsUp) { g.strokeStyle = '#fff'; g.lineWidth = u * 0.02; g.beginPath(); g.arc(cx, cy, u * 0.215, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, (now - handsUp) / 1500)); g.stroke(); }
  // Every hit on a line that starts at the ding, the newest one biggest.
  const x0 = W * 0.12, x1 = W * 0.88, y = H * 0.69, at = v => x0 + (x1 - x0) * (v + 0.1) / 0.7, z = u * 0.03;
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x0, y - 1.5, x1 - x0, 3); g.fillStyle = COL.step; g.fillRect(at(0) - 2.5, y - z * 1.6, 5, z * 3.2); R.text('Ding', at(0), y + z * 2.9, z, COL.step);
  for (const t of [0.2, 0.4, 0.6]) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(at(t) - 1, y - z * 0.6, 2, z * 1.2); R.text(ms(t) + ' ms', at(t), y + z * 2.9, z, '#fff'); }
  hits.forEach((h, i) => { const newest = i === hits.length - 1; g.globalAlpha = newest ? 1 : 0.55; g.fillStyle = newest ? '#fff' : COL.L; g.beginPath(); g.arc(Math.max(x0, Math.min(x1, at(h.off))), y, z * (newest ? 0.7 : 0.5), 0, 7); g.fill(); g.globalAlpha = 1; });
  if (r) { g.fillStyle = r.ok ? COL.step : '#fff'; const x = at(r.off); g.beginPath(); g.moveTo(x, y - z * 0.9); g.lineTo(x - z * 0.7, y - z * 2.1); g.lineTo(x + z * 0.7, y - z * 2.1); g.closePath(); g.fill(); }
  const name = jump ? 'landings' : 'claps';
  line(r?.ok ? `Steady ${name}, give or take ${ms(r.spread)} ms. Hold both hands up to save.` : hits.length < NEED ? `${jump ? 'Landings' : 'Claps'} seen: ${hits.length} of ${NEED}` : `Your ${name} vary a lot. Keep going until they settle.`, H * 0.585, u * 0.042, r?.ok ? COL.step : '#fff');
  const b = $('tmUse'), t = r?.ok ? `Use ${ms(r.off)} ms` : 'Use this delay'; if (b.textContent !== t) b.textContent = t; if (b.disabled !== !r?.ok) b.disabled = !r?.ok;
  const n = `In use now: ${delay === null ? '180 ms, a typical delay' : ms(delay) + ' ms'}. Body tracking runs ${Math.round(tracker.fps)} times a second.`; if ($('tmNow').textContent !== n) $('tmNow').textContent = n;
}

/* ---------- camera test: the avatar copies you, and moves light up ---------- */
const still = { bpm: 60, durationSec: 1, level: 2, beats: [], moves: [], sections: [{ start: 0, end: 1, energy: 'low' }] };
const feetAt = (l, r) => b => column(b, 'L') === l && column(b, 'R') === r;
const TESTS = [
  { s: 'Both feet left', ok: feetAt(-1, -1) }, { s: 'Both feet right', ok: feetAt(1, 1) }, { s: 'Feet left and middle', ok: feetAt(-1, 0) }, { s: 'Feet middle and right', ok: feetAt(0, 1) }, { s: 'Feet wide', ok: feetAt(-1, 1) },
  { s: 'Right foot in front', ok: b => Math.abs(b.lAn[0] - b.rAn[0]) < 0.6 && b.fore > 0.05 && Math.max(b.lAn[1], b.rAn[1]) < 0.2 }, { s: 'Left foot in front', ok: b => Math.abs(b.lAn[0] - b.rAn[0]) < 0.6 && b.fore < -0.05 && Math.max(b.lAn[1], b.rAn[1]) < 0.2 },
  { s: 'Turned around!', ok: b => Math.cos(b.yaw) < -0.35 },
  { s: 'Left knee up', m: { type: 'lift', foot: 'L' } }, { s: 'Right knee up', m: { type: 'lift', foot: 'R' } },
  { s: 'Left hand', m: { type: 'hit', hand: 'L', lane: -1, height: 'mid' } }, { s: 'Left hand up', m: { type: 'hit', hand: 'L', lane: -1, height: 'high' } },
  { s: 'Right hand', m: { type: 'hit', hand: 'R', lane: 1, height: 'mid' } }, { s: 'Right hand up', m: { type: 'hit', hand: 'R', lane: 1, height: 'high' } },
  { s: 'Right hand across', m: { type: 'hit', hand: 'R', lane: -1, height: 'low' } }, { s: 'Left hand across', m: { type: 'hit', hand: 'L', lane: 1, height: 'low' } },
  { s: 'Jump!', m: { type: 'jump' } }, { s: 'Duck!', m: { type: 'duck' } }, { s: 'Twist left', m: { type: 'twist', dir: 'L' } }, { s: 'Twist right', m: { type: 'twist', dir: 'R' } },
];
function beginTest() {
  for (const p of inPlay) { p.tests = TESTS.filter(x => allowed(x.m || { type: 'step' }, p.opts)).map(x => ({ ...x, on: false, at: -1e9 })); p.shown = p.hint = p.body = null; p.peak = {}; }
  setCharts(all.map(p => ({ ...still, seated: seated(p.opts) }))); const sit = inPlay.every(p => seated(p.opts)); $('size').hidden = $('size').previousElementSibling.hidden = sit; show('test');
}
function testPose(p, now) {
  for (const x of p.tests) {
    const on = x.ok ? x.ok(p.body) : satisfied(p.body, x.m), o = p.shown; if (on) x.at = now;
    if (on && !x.on && !x.quiet) { // moves that start together are named together
      p.shown = { s: o && now - o.at < 180 && o.s !== x.s && !o.s.includes('+') ? o.s.replace('!', '') + ' + ' + x.s.toLowerCase() : x.s, at: now };
      if (ding) blip(ctx, 'tick');
    }
    x.on = on;
  }
  for (const k of ['jump', 'duck', 'twist', 'lift']) { const v = progress(p.body, k), o = p.peak[k]; if (!o || Math.abs(v) >= Math.abs(o.v) || now - o.at > 1200) p.peak[k] = { v, at: now }; }
}
function testAvatar(p, now, x, y, w, h) {
  const u = Math.min(h, w * 0.75), R = p.R, b = p.body; R.view(x, y, w, h); R.showFore = true; R.draw(0, b, { quiet: true }); R.showFore = false;
  if (b) { // the four places a ball can arrive, filled while your hand is there
    const cx = (b.lSh[0] + b.rSh[0]) / 2, cy = (b.lSh[1] + b.rSh[1]) / 2;
    for (const k of p.tests) if (k.m?.hand && k.m.height !== 'low') { const q = ballAt(k.m), [X, Y, s] = R.p(cx + q[0], cy + q[1], 0); g.lineWidth = 0.07 * s; g.strokeStyle = g.fillStyle = COL[k.m.hand]; g.beginPath(); g.arc(X, Y, 0.42 * s, 0, 7); if (now - k.at < 250) { g.globalAlpha = 0.6; g.fill(); g.globalAlpha = 1; } g.stroke(); }
  }
  const lost = !b || now - p.seen > 700, fresh = p.shown && now - p.shown.at < 1300, top = lost ? 'Step into view' : p.hint || (fresh ? p.shown.s : 'Move around!');
  R.text(top, x + w / 2, y + h * 0.1, Math.min(u * 0.12, w / top.length * 1.6), !lost && !p.hint && fresh ? COL.step : '#fff');
  return lost;
}
function drawTest(now) {
  const pad = W * 0.02, small = Math.max(13, Math.min(W, H) * 0.032), fps = Math.round(tracker.fps), speed = `Tracking ${fps} times a second` + (fps < 15 ? ', slow' : ''), tint = fps < 15 ? COL.step : '#fff';
  g.fillStyle = '#0a5563'; g.fillRect(0, 0, W, H);
  if (inPlay.length > 1) {
    const h = H * 0.66; inPlay.forEach((p, i) => testAvatar(p, now, i * W / 2, 0, W / 2, h)); divider(h);
    mirror(W * 0.5, h + pad / 2, W * 0.5 - pad, H - h - pad - small * 1.4); one.R.text(speed, W - pad, H - small, small * 0.72, tint, 'right', null); return;
  }
  const wide = W > H * 1.05, vx = wide ? W * 0.4 : 0, vh = wide ? H : H * 0.46, lost = testAvatar(one, now, vx, 0, W - vx, vh);
  // Camera picture, then how far each move got. The line marks where it counts.
  const bx = wide ? pad : W * 0.5, bw = wide ? vx - pad * 2 : W * 0.5 - pad, camW = wide ? bw : W * 0.5 - pad * 2, camH = Math.min(camW * 0.75, (wide ? H : H - vh) * 0.4), camY = wide ? H * 0.02 : vh + pad;
  mirror(pad, camY, camW, camH);
  const rows = [['jump', 'Jump', COL.jump], ['duck', 'Duck', COL.duck], ['twist', 'Twist', COL.twist], ['lift', 'Knees', COL.L]].filter(([k]) => allowed({ type: k }, one.opts)), px = small, y0 = wide ? camY + camH + px * 1.2 : camY + px * 0.6, rh = px * 1.75;
  rows.forEach(([k, name, c], i) => {
    const y = y0 + i * rh, v = !lost && one.peak[k] ? one.peak[k].v : 0, x = bx + px * 3.4, w = bw - px * 3.4, two = k === 'twist' || k === 'lift', sign = k === 'lift' ? -1 : 1;
    one.R.text(name, bx, y, px, '#fff', 'left', null); g.fillStyle = '#073f4a'; g.fillRect(x, y - px * 0.5, w, px);
    g.fillStyle = Math.abs(v) >= 1 ? COL.step : c; const f = Math.max(two ? -1 : 0, Math.min(1, v * sign / 1.6));
    if (two) g.fillRect(x + w / 2 - Math.max(0, f) * w / 2, y - px * 0.5, Math.abs(f) * w / 2, px); else g.fillRect(x, y - px * 0.5, f * w, px);
    g.fillStyle = '#fff'; for (const q of two ? [0.5 - 0.3125, 0.5 + 0.3125] : [0.625]) g.fillRect(x + w * q - px * 0.08, y - px * 0.72, px * 0.16, px * 1.44);
  });
  one.R.text(speed, bx, y0 + rows.length * rh, px * 0.72, tint, 'left', null);
}

/* ---------- level ---------- */
let lyrics = null, toast = null, hands = 0, back = 0;
// The tunnel's time and the music's are the same, except in the practice that waits.
const dingFor = m => { if (ding) dinger?.want(m.t + (ready.wait ? musicNow() - songNow() : 0)); };
function beginLevel(msg) {
  setCharts(ready.charts); hands = 0; pausedBy = null; const now = performance.now();
  for (const p of inPlay) { p.seen = now; p.judge = new (ready.wait ? Waiter : Judge)(p.chart, (m, grade, dt) => { p.R.burst(m, grade); if (grade !== 'miss' && !m.told && dt - (ready.wait && source === 'camera' ? delay : 0) <= Math.min(ON_TIME, p.judge.pw ?? 1)) dingFor(m); }); p.judge.onEarly = dingFor; p.R.names = names; }
  pace = ready.wait ? -3.2 : null; pacer = ready.wait && new Pacer(60 / ready.charts[0].bpm); $('skip').hidden = true;
  team = inPlay.length > 1 && !ready.wait ? new Team(one.judge, second.judge) : null;
  if (!custom && drift(song.analysis)?.much) msg ||= 'This song changes speed, so moves may slip off the beat';
  toast = msg ? { s: msg, at: now } : null;
  lyrics = custom ? null : words.wordsOf(song)?.lines.map(l => ({ t: ready.place ? ready.place(l.t) : l.t, end: l.end && (ready.place ? ready.place(l.end) : l.end), s: l.s })); if (!lyrics?.length) lyrics = null; for (const p of all) p.R.drop = lyrics ? 0.045 : custom ? 0 : 0.02;
  show('play'); finale = Math.max(0, ...inPlay.flatMap(p => p.chart.moves.map(m => m.t + (m.keep || m.hold || 0)))) || one.chart.durationSec; fading = false;
  playBuffer(ready.buffer, 3.2, finale + TAIL, ready.wait); { const c = one.chart, spb = 60 / c.bpm; dinger = new Dinger(ctx, startAt, ready.wait || !c.beats?.length ? null : c.beats, spb); if (drums) { drum = new Drum(ctx, startAt, dinger.beats, spb, ready.wait ? Infinity : finale + TAIL); drum.tick(); } }
  if (!custom) library.songStarted({ song, source, levels: inPlay.map(p => levels[p.i]) });
}
const stars = n => { $('rStars').innerHTML = [1, 2, 3].map(i => `<svg viewBox="0 0 24 24" class="${i <= n ? 'on' : ''}"><path d="M12 1.8l3.1 6.6 7.1.9-5.2 5 1.3 7.1L12 17.9l-6.3 3.5L7 14.3l-5.2-5 7.1-.9z"/></svg>`).join(''); $('rStars').setAttribute('aria-label', n + ' of 3 stars'); };
function endLevel() {
  stopSound(); const r = one.judge.summary(), two = inPlay.length > 1; show('results'); wake?.release?.().catch(() => { });
  $('rOne').hidden = two; $('rTwo').hidden = !two; $('rStars').hidden = $('rScore').hidden = two && players === 'versus';
  if (ready.wait) {
    const n = inPlay.reduce((a, p) => a + p.judge.done, 0), all = inPlay.reduce((a, p) => a + p.judge.groups.length, 0);
    $('rOne').hidden = $('rTwo').hidden = true; $('rStars').hidden = $('rScore').hidden = false; stars(Math.min(...inPlay.map(p => p.judge.summary().stars)));
    $('rTitle').textContent = source === 'demo' ? 'That was the demo' : n === all ? 'You got every move!' : 'Good practice!'; $('rScore').textContent = `${n} of ${all}`;
  } else if (two) {
    const s = inPlay.map(p => p.judge.share), t = team.score; stars(t >= 8000 ? 3 : t >= 5500 ? 2 : t >= 2500 ? 1 : 0); $('rScore').textContent = t.toLocaleString();
    $('rTitle').textContent = source === 'demo' ? 'That was the demo' : players === 'team' ? 'Team score' : Math.abs(s[0] - s[1]) < 100 ? 'It is a tie!' : `Player ${s[0] > s[1] ? 1 : 2} wins!`;
    $('rTwo').innerHTML = inPlay.map((p, i) => { const q = p.judge.summary(); return `<div><h3>Player ${i + 1}</h3><b>${s[i].toLocaleString()}</b><p>${q.perfect} perfect, ${q.good} good, ${q.miss} missed</p><p>Best run ${q.maxCombo}</p></div>`; }).join('');
  } else {
    $('rTitle').textContent = source === 'demo' ? 'That was the demo' : ['Good warm-up!', 'Nice moves!', 'Great dancing!', 'Tunnel champion!'][r.stars]; stars(r.stars);
    $('rScore').textContent = r.score.toLocaleString(); $('rPerfect').textContent = r.perfect; $('rGood').textContent = r.good; $('rMiss').textContent = r.miss; $('rCombo').textContent = r.maxCombo;
  }
  payOut();
  const off = source === 'camera' && r.bias !== null && Math.abs(r.bias) > 0.04;
  $('rTiming').hidden = !off;
  if (off) { $('rBias').textContent = `${two ? 'Player 1' : 'Your'}${two ? "'s" : ''} hits landed about ${Math.round(Math.abs(r.bias) * 1000)} ms ${r.bias > 0 ? 'late' : 'early'}.`; $('rFix').onclick = () => { setDelay(Math.max(0, delay + r.bias)); $('rTiming').hidden = true; }; }
  $('rHands').hidden = source !== 'camera'; $('rHands').textContent = two ? 'Both hold your hands up to play again.' : 'Hold both hands up to play again.'; hands = 0;
  if (!custom && !(ready.wait && !song.learn)) library.songEnded({ song, source, players: two ? players : 'one', levels: inPlay.map(p => levels[p.i]), short, results: inPlay.map(p => { const { score, pct, stars, maxCombo, perfect, good, miss } = p.judge.summary(); return { score, pct, stars, maxCombo, perfect, good, miss }; }), team: team ? team.score : null });
}
async function pause(by) {
  if (mode !== 'play') return; pausedBy = by; back = 0; await ctx.suspend(); const gone = inPlay.filter(p => performance.now() - p.seen > 1500);
  $('pTitle').textContent = by !== 'lost' ? 'Paused' : inPlay.length > 1 && gone.length === 1 ? `Come back, Player ${gone[0].i + 1}` : 'Where did you go?';
  $('pText').textContent = by === 'lost' ? 'Step back into view and the song carries on.' : 'Press P or Resume to carry on.'; show('paused');
}
async function resume() { if (mode !== 'paused') return; pausedBy = null; inPlay.forEach(p => { p.seen = performance.now(); p.judge?.pause?.(); }); await ctx.resume(); show('play'); }
function home() { stopSound(); hush(); endTiming(); ctx?.resume(); if (!pointer.on) tracker.stop(); pose = null; all.forEach(p => p.body = p.cal = p.lm = null); custom = null; inPlay = [one]; showTitle(); songLine(); show('title'); }

/* ---------- body input ---------- */
tracker.onpose = p => {
  pose = p; const now = performance.now(), two = inPlay.length > 1;
  if (pointer.on) pointer.feed((p.all || [p.lm]).filter(Boolean), p.aspect, now);
  if (two) {
    const t = p.ts / 1000, A = p.aspect;
    pair.update((p.all || []).map((lm, k) => ({ lm: lm.map(q => ({ x: (1 - q.x) * A, y: q.y, z: q.z, v: q.visibility ?? 1 })), world: p.worlds?.[k], app: p.apps?.[k] })), t, A);
    inPlay.forEach((q, i) => {
      const s = pair.slots[i], fresh = s.present && s.lastSeen === t; q.gone = !s.present;
      q.lm = fresh ? s.lm.map(k => ({ x: 1 - k.x / A, y: k.y, z: k.z, visibility: k.v })) : null; q.world = fresh ? s.world : null;
    });
  } else { one.lm = p.lm; one.world = p.world; one.gone = !p.lm; }
  if (mode === 'setup') return setupPose(p, now);
  if (source !== 'camera' || inPlay.some(q => !q.cal)) return;
  const s = songAtFrame(p.ts);
  for (const q of inPlay) {
    const ok = q.lm && (q.cal.seated ? [0, 11, 12] : [0, 11, 12, 23, 24]).every(i => (q.lm[i].visibility ?? 1) > 0.4);
    if (mode === 'play' && two && (q.gone || pair.overlap)) q.judge.skip(s - delay); // hidden: does not count against them
    if (!ok) continue;
    q.seen = now; q.body = normalise(q.lm, q.world, p.aspect, q.cal);
    if (mode === 'test') { const f = framing(q.lm, p.aspect, two, q.cal.seated); q.hint = !q.cal.seated && /feet|Tilt|jumping room/.test(f || '') && Math.min(q.body.lAn[1], q.body.rAn[1]) < 0.1 ? f : null; testPose(q, now); }
    else if (mode === 'clap') clapPose(q, s);
    else if (mode === 'timing') { timingPose(q, s, now); if (mode !== 'timing') return; }
    else if (mode === 'play' && !(two && pair.overlap)) q.judge.push(s - delay, q.body);
  }
  const here = inPlay.every(q => now - q.seen < 300);
  if (mode === 'paused' && pausedBy === 'lost') { if (!here) back = 0; else { back ||= now; if (now - back > 1200) { back = 0; resume(); } } }
  if (mode === 'results') { const up = here && inPlay.every(q => q.body.lWr[1] > q.body.nose[1] + 0.2 && q.body.rWr[1] > q.body.nose[1] + 0.2); hands = up ? hands || now : 0; if (hands && now - hands > 1500) { hands = 0; beginLevel(); } }
};
const keys = new Set(), pup = { L: 0, R: 0, fl: -0.27, fr: 0.27, ul: 0, ur: 0, turn: 0, jumpAt: -9e9, duck: 0, yaw: 0, l: [-0.62, -0.75], r: [0.62, -0.75] };
addEventListener('keydown', e => {
  if (e.target.matches?.('input, select') || e.ctrlKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  if (k === 'escape' && mode !== 'title') return home();
  if (k === 's' && ready?.wait) return skipMove();
  if (k === 'p') return mode === 'play' ? pause('key') : resume();
  if (mode !== 'play' || source !== 'keys') return;
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (!e.repeat) { const d = k === 'arrowleft' ? -1 : k === 'arrowright' ? 1 : 0; if (d && Math.abs(pup.L + d) < 2 && Math.abs(pup.R + d) < 2) { pup.L += d; pup.R += d; } if (d) pup.z = 0; const l = '123'.includes(k) ? k - 2 : null, r = '890'.includes(k) ? '890'.indexOf(k) - 1 : null; // the same key again puts that foot in front
    if (l !== null) { pup.z = l === pup.L && l === pup.R ? -1 : 0; pup.L = l; } if (r !== null) { pup.z = r === pup.R && r === pup.L ? 1 : 0; pup.R = r; } if (k === ' ' || k === 'arrowup') pup.jumpAt = performance.now(); }
  keys.add(k);
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
function keyBody(dt) {
  const go = (a, b, r = 18) => a + (b - a) * Math.min(1, dt * r), hand = (lo, hi, s) => keys.has(hi) ? [s * 0.6, 1] : keys.has(lo) ? [s * 1.05, 0.05] : [s * 0.62, -0.75];
  pup.duck = go(pup.duck, keys.has('arrowdown') ? 1 : 0); pup.yaw = go(pup.yaw, keys.has('z') ? 1 : keys.has('c') ? -1 : 0);
  const L = hand('a', 'q', -1), Q = hand('d', 'e', 1); pup.l = pup.l.map((v, i) => go(v, L[i], 24)); pup.r = pup.r.map((v, i) => go(v, Q[i], 24));
  const same = pup.L === pup.R ? 0.27 : 0, away = pup.L > pup.R; pup.fl = go(pup.fl, pup.L - same, 24); pup.fr = go(pup.fr, pup.R + same, 24); pup.turn = go(pup.turn, away ? Math.PI : 0, 14);
  pup.fore = go(pup.fore || 0, (pup.z || 0) * 0.14, 24); pup.ul = go(pup.ul, keys.has('r') ? 0.6 : 0, 24); pup.ur = go(pup.ur, keys.has('u') ? 0.6 : 0, 24);
  const x = (pup.fl + pup.fr) / 2, q = 0.27 * Math.cos(pup.turn), lf = [pup.fl - x + q, pup.ul], rf = [pup.fr - x - q, pup.ur];
  const j = (performance.now() - pup.jumpAt) / 1000; return puppet({ ...pup, x, lf, rf, jump: j < 0.5 ? 0.75 * (1 - ((j - 0.25) / 0.25) ** 2) : 0 });
}

/* ---------- frame ---------- */
let W = 0, H = 0, last = performance.now();
function size() { const d = Math.min(devicePixelRatio || 1, 1.5), r = cv.getBoundingClientRect(); W = Math.round(r.width * d); H = Math.round(r.height * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } }
const rs = new ResizeObserver(size); rs.observe(cv);
const BONES = [['lSh', 'rSh'], ['lSh', 'lEl'], ['lEl', 'lWr'], ['rSh', 'rEl'], ['rEl', 'rWr'], ['lSh', 'lHip'], ['rSh', 'rHip'], ['lHip', 'rHip'], ['lHip', 'lKn'], ['lKn', 'lAn'], ['rHip', 'rKn'], ['rKn', 'rAn']];
const divider = h => { g.fillStyle = COL.ink; g.fillRect(W / 2 - 4, 0, 8, h); };
function mirror(x, y, w, h) { // the players' own picture, drawn here and never stored
  const a = video.videoWidth / video.videoHeight || 4 / 3, k = Math.min(w / a, h), dw = k * a, dh = k, ox = x + (w - dw) / 2, oy = y + (h - dh) / 2;
  g.save(); g.translate(ox + dw, oy); g.scale(-1, 1); if (video.videoWidth) g.drawImage(video, 0, 0, dw, dh); g.restore();
  for (const q of inPlay) if (q.lm && pose) {
    const p = points(q.lm, pose.aspect); g.lineWidth = dh * 0.014; g.lineCap = 'round'; g.strokeStyle = q.i ? '#b48cff' : COL.step;
    for (const [m, n] of BONES) if (p[m][2] > 0.5 && p[n][2] > 0.5) { g.beginPath(); g.moveTo(ox + p[m][0] * dh, oy + p[m][1] * dh); g.lineTo(ox + p[n][0] * dh, oy + p[n][1] * dh); g.stroke(); }
    g.fillStyle = '#fff'; for (const j of JOINTS) if (p[j][2] > 0.5) { g.beginPath(); g.arc(ox + p[j][0] * dh, oy + p[j][1] * dh, dh * 0.012, 0, 7); g.fill(); }
  }
}
export function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; if (!W) return;
  if (pointer.on) { pointer.update(now, dt); handTip(now); }
  const u = Math.min(H, W * 0.75), wide = W > H * 1.15, R = one.R, two = inPlay.length > 1;
  if (cards.length) return drawGuide(now);
  if (wanted) return drawWanted(now);
  if (favCards.length) return drawFavs(now);
  if (tunnels.length) return drawTunnels(now);
  if (models.length) drawAvatars(now);
  if (mode === 'title') {
    const t = (now / 1000) % 57, side = wide ? W * (pointer.on ? 0.68 : 0.32) : 0, w = W - side, h = wide ? H : H * 0.55, n = active().length;
    if (t < title.last) showTitle(); title.last = t;
    active().forEach((p, i) => { p.R.view(side + i * w / n, 0, w / n, h); p.R.draw(t, autopilot(p.chart, t), { quiet: true, speed: 5.5 }); }); return;
  }
  if (mode === 'setup') {
    g.fillStyle = '#0a5563'; g.fillRect(0, 0, W, H); mirror(0, H * 0.2, W, H * 0.78);
    const bad = inPlay.some(p => p.msg);
    inPlay.forEach((p, i) => { const w = W / inPlay.length, s = p.msg || 'Hold still'; R.text(s, w * (i + 0.5), H * (two ? 0.13 : 0.1), Math.min(u * 0.1, w / s.length * 1.7), p.msg ? '#fff' : COL.step); if (two) R.text('Player ' + (i + 1), w * (i + 0.5), H * 0.045, u * 0.04, i ? '#b48cff' : COL.step); });
    if (!bad && setup.okSince) { g.fillStyle = COL.step; g.fillRect(0, H * 0.185, W * Math.min(1, (now - setup.okSince) / 2000), H * 0.012); }
    return;
  }
  if (mode === 'test') return drawTest(now);
  if (mode === 'timing') return drawTiming(now);
  if (mode === 'clap') {
    const s = songNow() + picture, i = Math.floor(s / CLAP_BEAT), k = s / CLAP_BEAT - i;
    if (s > (LISTEN + CLAPS) * CLAP_BEAT + 0.5) return endClap();
    g.fillStyle = '#f2604c'; g.fillRect(0, 0, W, H); const cx = W / 2, cy = H * 0.52, r = u * 0.17, open = Math.sin(Math.PI * k);
    for (const [sg, c] of [[-1, COL.L], [1, COL.R]]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + sg * (r * 0.85 + open * r * 1.6), cy, r, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(cx + sg * (r * 0.85 + open * r * 1.6), cy, r * 0.8, 0, 7); g.fill(); }
    R.text(i < LISTEN ? (clap.again ? 'Once more: listen' : 'Listen to the beat') : 'Clap on the beat!', cx, H * 0.13, u * 0.1, '#fff');
    R.text(i < LISTEN ? String(Math.max(1, Math.min(LISTEN, LISTEN - i))) : `Claps seen: ${clap.count}`, cx, H * 0.87, u * 0.075, COL.step); return;
  }
  // play, paused, results
  if (mode === 'play') drum?.tick();
  if (pace !== null && mode === 'play') pace = pacer.step(musicNow(), inPlay.map(p => p.judge));
  const t = songNow(), end = finale;
  if (mode === 'play') {
    for (const p of inPlay) {
      if (source !== 'camera') { p.body = source === 'keys' && !p.i ? keyBody(dt) : autopilot(p.chart, t); p.judge.push(t, p.body); }
      p.judge.expire(t, source === 'camera' ? delay : 0);
    }
    if (pace !== null) $('skip').hidden = !inPlay.some(p => p.judge.waited(now) > 8000);
    if (team?.update()) { all.forEach(p => { if (players === 'team') p.R.word = { s: 'Together!', c: COL.step, at: now }; }); }
    if (source === 'camera' && inPlay.some(p => now - p.seen > 2500)) pause('lost');
    if (ready.wait && t > end && !fading) { fading = true; const c = ctx.currentTime; fade.gain.setValueAtTime(fade.gain.value, c); fade.gain.linearRampToValueAtTime(0, c + TAIL); }
    if (t > end + TAIL) return endLevel();
  }
  const n = inPlay.length, w = W / n;
  inPlay.forEach((p, i) => { p.R.view(i * w, 0, w, H); p.R.draw(Math.min(t + picture, end + 2, pace === null ? Infinity : Math.min(...inPlay.map(q => q.judge.next?.t ?? Infinity))), p.body, { pulse: pace === null ? undefined : musicNow() + picture, speed: SPEED[band(p.chart.level)], quiet: mode !== 'play' }); });
  if (two) divider(H);
  if (mode === 'results') return;
  const pad = u * 0.045, vu = Math.min(H, w * 0.75); g.fillStyle = 'rgba(16,49,58,.35)'; g.fillRect(0, 0, W, H * 0.016); g.fillStyle = COL.step; g.fillRect(0, 0, W * Math.max(0, Math.min(1, t / end)), H * 0.016);
  inPlay.forEach((p, i) => {
    const x0 = i * w; if (pace !== null) { if (two) R.text(`Player ${i + 1}`, x0 + pad, H * 0.205, vu * 0.05, '#fff', 'left'); R.text(`${p.judge.done} of ${p.judge.groups.length}`, x0 + pad, H * (two ? 0.265 : 0.115), vu * 0.06, two ? COL.step : '#fff', 'left'); paceTip(p, x0 + w / 2, w, vu, now); }
    else if (!two) R.text(p.judge.score.toLocaleString(), pad, H * 0.115, u * 0.085, '#fff', 'left');
    else { R.text(`Player ${i + 1}`, x0 + pad, H * 0.205, vu * 0.05, '#fff', 'left'); if (players === 'versus') R.text(p.judge.share.toLocaleString(), x0 + pad, H * 0.265, vu * 0.085, COL.step, 'left'); }
    if (p.judge.combo > 2) R.text(`${p.judge.combo} in a row`, wide ? x0 + w - pad : x0 + w / 2, wide ? H * 0.205 : H * 0.95, vu * 0.055, COL.step, wide ? 'right' : 'center');
    if (two && source === 'camera' && p.gone) R.text('Step back into view', x0 + w / 2, H * 0.5, vu * 0.08, '#fff');
  });
  if (two && team && players === 'team') { const s = `Team ${team.score.toLocaleString()}`; R.text(s, lyrics ? pad : W / 2, H * (lyrics ? 0.13 : 0.055), u * 0.06, COL.step, lyrics ? 'left' : 'center'); }
  if (!custom) topLine(R, t, two && players === 'team', W, H, u, pad);
  if (t < 0) R.text(String(Math.min(3, Math.ceil(-t))), W / 2, H * 0.5, u * 0.34, '#fff');
  const warn = two && source === 'camera' && pair.crossed ? 'You have swapped sides. Swap back when you can' : toast && now - toast.at < 3500 ? toast.s : '';
  if (warn) R.text(warn, W / 2, H * 0.93, u * 0.04, '#fff');
  if (source === 'camera') { const cw = u * (two ? 0.3 : 0.24), h = cw * (two ? 0.5625 : 0.75), x = two ? (W - cw) / 2 : W - cw - pad, y = two ? H - h - pad * (warn ? 2.4 : 1) : H - h - pad; g.fillStyle = '#fff'; g.fillRect(x - 4, y - 4, cw + 8, h + 8); mirror(x, y, cw, h); }
}
function topLine(R, t, team, W, H, u, pad) { // the words of the song, or its name when it has none
  if (lyrics && t >= lyrics[0].t - 0.2) { const s = words.lineAt(lyrics, t + 0.2), px = u * 0.058; if (s) { R.g.font = `${px}px Lilita One, sans-serif`; const room = W * (W > H * 1.15 ? 0.8 : 0.5), fit = x => px * Math.min(1, room / R.g.measureText(x).width);
    if (fit(s) > px * 0.75) R.text(s, W / 2, H * 0.058, fit(s), '#fff');
    else { const cut = s.indexOf(' ', s.length / 2 - 4), two = cut < 0 ? [s] : [s.slice(0, cut), s.slice(cut + 1)], z = Math.min(px * 0.8, ...two.map(fit)); two.forEach((x, i) => R.text(x, W / 2, H * 0.043 + i * z * 1.12, z, '#fff')); } } return; }
  const corner = team && !lyrics, size = u * 0.038, room = W * (corner ? 0.32 : 0.5); let s = song.title; R.g.font = `${size}px Lilita One, sans-serif`;
  if (R.g.measureText(s).width > room) { while (s.length > 3 && R.g.measureText(s + '...').width > room) s = s.slice(0, -1); s = s.trimEnd() + '...'; }
  R.text(s, corner ? pad : W / 2, H * 0.05, size, '#fff', corner ? 'left' : 'center');
}
function paceTip(p, x, w, u, now) { // what to do while the tunnel stands still
  const held = p.judge.waited(now), other = inPlay.find(q => q !== p && q.judge.waited(now) > 600);
  const s = held > 600 ? p.judge.tip || (held > 1500 ? 'Your turn! Take your time' : '') : other ? `Waiting for Player ${other.i + 1}` : '';
  if (s) p.R.text(s, x, H * 0.27, Math.min(u * 0.075, w / s.length * 1.5), p.judge.tip && held > 600 ? COL.step : '#fff');
}
function skipMove() { if (mode !== 'play' || !inPlay.some(p => p.judge.waited?.())) return; const t = Math.min(...inPlay.map(p => p.judge.next?.t ?? Infinity)); for (const p of inPlay) if (p.judge.next?.t === t) p.judge.finish('miss'); $('skip').hidden = true; }
$('skip').onclick = skipMove;
const title = { last: 0 };
function loop(now) { requestAnimationFrame(loop); if (!window.__manual) frame(now); } // one bad picture must not stop the game

/* ---------- controls ---------- */
[0, 1].forEach(i => {
  $('levels' + i).querySelector('div').innerHTML = LEVELS.map(l => `<label><input type="radio" name="level${i}" id="lv${i ? 'b' : ''}${l.id}" value="${l.id}" aria-label="${l.name}"><span>${l.id}</span></label>`).join('');
  $('levels' + i).addEventListener('change', e => pickLevel(i, +e.target.value));
});
[0, 1].forEach(i => {
  const at = $('moves' + i), b = i ? 'b' : '';
  at.innerHTML = `<fieldset><legend>${i ? 'Player 2 moves' : 'Moves'}</legend><div>${Object.entries(USES).map(([k, n]) => `<label><input type="radio" name="use${i}" id="use${b}-${k}" value="${k}"><span>${n}</span></label>`).join('')}</div></fieldset>
    <div class="row skip">${[['noJumps', 'No jumps'], ['noDucks', 'No ducks'], ['noTwists', 'No twists'], ['noHolds', 'No holds'], ['noLifts', 'No leg lifts'], ['noCombos', 'No combos'], ['noTurns', 'No turning around']].map(([k, n]) => `<label class="check"><input type="checkbox" name="${k}${i}" id="${k}${b}"> ${n}</label>`).join('')}</div><p class="small"></p>`;
  at.addEventListener('change', e => pickMoves(i, e.target.type === 'radio' ? { use: e.target.value } : { [e.target.name.slice(0, -1)]: e.target.checked }));
});

/* ---------- avatars: a figure and a colour for each player ---------- */
let models = [];
function pickLook(i, change) { const p = all[i]; p.R.look = cleanLook({ ...p.R.look, ...change }, i); store.set(['avatar', 'avatar2'][i], p.R.look); }
const LOCK = '<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h1.5a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5v-8A1.5 1.5 0 0 1 5.5 10zm2.5 0h5V7a2.5 2.5 0 0 0-5 0z"/></svg>';
// One choice in a picker: a radio button, or a button with a price while it is locked.
function choice(id, radio, value, name, inner) {
  const price = bank.price(id);
  return price ? `<button type="button" class="locked" data-lock="${id}" data-radio="${radio}-${value}" aria-label="${name}, locked, ${price} points"><span${inner(LOCK + `<b>${price}</b>`)}</span></button>` : `<label><input type="radio" name="${radio}" id="${radio}-${value}" value="${value}" aria-label="${name}"><span${inner('')}</span></label>`;
}
function openAvatars() {
  $('aList').innerHTML = active().map(({ i }) => `<section><h3>${isTwo() ? `Player ${i + 1} (${i ? 'right' : 'left'})` : 'Figure'}</h3>
    <div class="figures" role="radiogroup" aria-label="Figure${isTwo() ? ', player ' + (i + 1) : ''}">${Object.entries(KINDS).map(([k, n]) => choice('kind:' + k, 'kind' + i, k, n, tag => `><canvas data-k="${k}" data-i="${i}"></canvas>${n}${tag}`)).join('')}</div>
    <div class="swatches" role="radiogroup" aria-label="Color${isTwo() ? ', player ' + (i + 1) : ''}">${Object.entries(COLOURS).map(([k, c]) => choice('colour:' + k, 'colour' + i, k, k, tag => ` style="background:${c}">${tag}`)).join('')}</div></section>`).join('');
  for (const { i, R } of active()) for (const q of [`kind${i}-${R.look.kind}`, `colour${i}-${R.look.colour}`]) if ($(q)) $(q).checked = true;
  if (!$('avatars').open) $('avatars').showModal(); models = [...$('aList').querySelectorAll('canvas')].map(c => figureOn(c, +c.dataset.i, c.dataset.k));
}
function fit(c) { const d = Math.min(devicePixelRatio || 1, 1.5); c.width = Math.round(c.clientWidth * d); c.height = Math.round(c.clientHeight * d); return c; }
const figureOn = (c, i, kind, colour) => ({ c: fit(c), R: new Renderer(c.getContext('2d')), i, kind, colour });
function drawAvatars(now, list = models) { // each figure dances, and turns round now and then to show its face
  const t = now / 1000, k = t % 7, turn = k < 4.5 ? 0 : k < 5 ? (k - 4.5) * 2 : k < 6.5 ? 1 : (7 - k) * 2, a = Math.sin(t * 3.2);
  const b = puppet({ turn: turn * Math.PI, bob: Math.abs(a), l: [-0.75 - 0.15 * a, 0.15 + 0.5 * a], r: [0.75 - 0.15 * a, 0.15 - 0.5 * a], lf: [-0.12, 0], rf: [0.12, 0] });
  if (turn > 0.5) [b.lWr, b.rWr, b.lEl, b.rEl] = [b.rWr, b.lWr, b.rEl, b.lEl];
  for (const m of list) { const g = m.R.g, w = m.c.width, h = m.c.height, s = h / 4.6; g.fillStyle = '#a9ded4'; g.fillRect(0, 0, w, h); m.R.solid = 0.9; m.R.look = { kind: m.kind, colour: m.colour || all[m.i].R.look.colour }; m.R.p = (x, y) => [w / 2 + x * s, h * 0.92 - y * s, s]; m.R.avatar(b); }
}
/* ---------- the tunnel's colour and shape ---------- */
const TUNNEL = {
  color: { title: 'Pick your tunnel color', list: TUNNELS, set: setTunnel, key: 'tunnelColor', field: 'tunnel' },
  shape: { title: 'Pick your tunnel shape', list: SHAPES, set: setShape, key: 'tunnelShape', field: 'shape' },
};
let tunnels = [], picking = null;
for (const c of Object.values(TUNNEL)) c.now = c.set(store.get(c.key, ''));
function openTunnels(what) {
  picking = TUNNEL[what]; $('tTitle').textContent = picking.title;
  $('tList').innerHTML = Object.entries(picking.list).map(([k, c]) => choice(`${what}:${k}`, 'tunnel', k, c.name, tag => `><canvas data-k="${k}"></canvas>${c.name}${tag}`)).join('');
  if ($(`tunnel-${picking.now}`)) $(`tunnel-${picking.now}`).checked = true; if (!$('tunnels').open) $('tunnels').showModal();
  tunnels = [...$('tList').querySelectorAll('canvas')].map(c => tunnelOn(c, { [picking.field]: c.dataset.k }));
}
function tunnelOn(c, look) { const R = Object.assign(new Renderer(fit(c).getContext('2d'), one.R.look), look); R.setChart(one.chart); R.view(0, 0, c.width, c.height); return R; }
function drawTunnels(now) { const t = (now / 1000) % 57, b = autopilot(one.chart, t); for (const R of tunnels) R.draw(t, b, { quiet: true, speed: 5.5 }); }
$('tunnelOpen').onclick = () => openTunnels('color'); $('shapeOpen').onclick = () => openTunnels('shape'); $('tClose').onclick = () => $('tunnels').close(); $('tunnels').onclose = () => tunnels = [];
const pickTunnel = (p, k) => { p.now = p.set(k); store.set(p.key, p.now); };
$('tList').addEventListener('change', e => pickTunnel(picking, e.target.value));

/* ---------- points: earned by playing, spent on new looks ---------- */
let wanted = null;
const NAMES = { kind: k => `the ${KINDS[k]} avatar`, colour: k => `the ${k} avatar color`, color: k => `the ${TUNNELS[k].name} tunnel color`, shape: k => `the ${SHAPES[k].name} tunnel shape` };
function askUnlock(id, radio, again) {
  const [type, k] = id.split(':'), price = bank.price(id), short = price - bank.have; if (!price) return;
  $('uTitle').textContent = `${short > 0 ? 'This is' : 'Unlock'} ${NAMES[type](k)}${short > 0 ? '' : '?'}`;
  $('uText').textContent = short > 0 ? `It costs ${price.toLocaleString()} points. You need ${short.toLocaleString()} more. Play songs to earn them.` : `It costs ${price.toLocaleString()} points. You have ${bank.have.toLocaleString()}.`;
  $('uYes').hidden = short > 0; $('uNo').textContent = short > 0 ? 'OK' : 'Not now'; $('unlock').showModal(); const c = $('uPic'), i = +radio.match(/\d/)?.[0] || 0, look = all[i].R.look;
  wanted = type === 'kind' || type === 'colour' ? { fig: [figureOn(c, i, type === 'kind' ? k : look.kind, type === 'colour' ? k : look.colour)] } : { tun: tunnelOn(c, type === 'color' ? { tunnel: k } : { shape: k }) };
  $('uYes').onclick = () => { if (!bank.buy(id)) return; if (ctx) blip(ctx, 'perfect'); $('unlock').close(); again(); $(radio).click(); $(radio).focus(); }; (short > 0 ? $('uNo') : $('uYes')).focus();
}
function drawWanted(now) { if (wanted.fig) drawAvatars(now, wanted.fig); else { const t = (now / 1000) % 57; wanted.tun.draw(t, autopilot(one.chart, t), { quiet: true, speed: 5.5 }); } }
$('uNo').onclick = () => $('unlock').close(); $('unlock').onclose = () => wanted = null;
$('aList').addEventListener('click', e => { const b = e.target.closest('.locked'); if (b) askUnlock(b.dataset.lock, b.dataset.radio, openAvatars); });
$('tList').addEventListener('click', e => { const b = e.target.closest('.locked'); if (b) askUnlock(b.dataset.lock, b.dataset.radio, () => openTunnels(b.dataset.lock.split(':')[0])); });
function payOut() { // after a song: every player on the floor adds to the same points
  const on = source !== 'demo' && !custom; $('rPoints').hidden = !on; if (!on) return;
  const n = inPlay.filter(p => source === 'camera' || !p.i).reduce((a, p) => a + worth(p.judge.share / 10000, song.learn || ready.wait ? 1 : levels[p.i], p.chart.durationSec), 0); bank.earn(n);
  $('rEarned').textContent = `+${n.toLocaleString()} points`; $('rHave').textContent = `You have ${bank.have.toLocaleString()}.${bank.affordable.length ? ' You can unlock something new on the start page.' : ''}`;
}

/* ---------- favorite tunnels: tunnel colour, tunnel shape and avatars, saved together ---------- */
let favs = store.get('favTunnels', []), favCards = [], favTurn = 0; if (!Array.isArray(favs)) favs = [];
const nowLook = () => ({ color: TUNNEL.color.now, shape: TUNNEL.shape.now, looks: active().map(p => ({ ...p.R.look })) });
const cleanFav = f => ({ color: TUNNELS[f?.color] ? f.color : 'teal', shape: SHAPES[f?.shape] ? f.shape : 'round', looks: [f?.looks?.[0], f?.looks?.[1]].slice(0, f?.looks?.length === 2 ? 2 : 1).map((l, i) => cleanLook(l, i)), name: typeof f?.name === 'string' ? f.name.trim().slice(0, 24) : '' });
const favName = f => f.name || `${TUNNELS[f.color].name} ${SHAPES[f.shape].name.toLowerCase()}`; // until the player gives it a name
const favKey = f => [f.color, f.shape, ...f.looks.flatMap(l => [l.kind, l.colour])].join();
favs = favs.map(cleanFav);
const saveFavs = () => store.set('favTunnels', favs.filter(f => !f.gone).map(({ color, shape, looks, name }) => ({ color, shape, looks, name })));
function drawFavList() {
  const now = nowLook(), have = favs.some(f => !f.gone && favKey(f) === favKey(now)), d = Math.min(devicePixelRatio || 1, 1.5);
  const card = (f, i) => {
    const li = document.createElement('li'), b = document.createElement('button'), c = document.createElement('canvas'), s = document.createElement('strong'), t = document.createElement('span'), x = document.createElement('button');
    b.type = x.type = 'button'; b.className = 'use'; s.textContent = favName(f); t.textContent = f.looks.map(l => KINDS[l.kind]).join(' and '); b.append(c, s, t); li.append(b, x); li.classList.toggle('gone', !!f.gone);
    if (i < 0) { li.className = 'new'; b.disabled = true; x.textContent = have ? 'Saved' : 'Save this one'; x.disabled = have; x.className = 'big'; x.onclick = () => { favs.unshift(now); saveFavs(); drawFavList(); const n = $('fList').children[1].querySelector('input'); n.focus(); n.select(); }; b.setAttribute('aria-label', `Now: ${s.textContent}, ${t.textContent}`); }
    else {
      const n = document.createElement('input'), label = () => { b.setAttribute('aria-label', `Use ${favName(f)}, ${t.textContent}`); x.setAttribute('aria-label', `${x.textContent} ${favName(f)}, ${t.textContent}`); };
      n.type = 'text'; n.maxLength = 24; n.value = favName(f); n.disabled = !!f.gone; n.autocomplete = 'off'; n.setAttribute('aria-label', 'Name of this tunnel'); n.title = 'Click to change the name';
      n.oninput = () => { f.name = n.value.trim(); saveFavs(); label(); }; n.onchange = () => { n.value = favName(f); }; n.onkeydown = e => { if (e.key === 'Enter') n.blur(); };
      s.remove(); t.remove(); x.before(n, t); b.disabled = !!f.gone; b.onclick = () => { pickTunnel(TUNNEL.color, f.color); pickTunnel(TUNNEL.shape, f.shape); f.looks.forEach((l, k) => pickLook(k, l)); $('favs').close(); };
      x.textContent = f.gone ? 'Put back' : 'Remove'; label(); x.onclick = () => { f.gone = !f.gone; saveFavs(); drawFavList(); $('fList').children[i + 1].lastChild.focus(); };
    }
    return { li, c, f };
  };
  const list = [card(now, -1), ...favs.map(card)]; $('fList').replaceChildren(...list.map(k => k.li)); $('fNone').hidden = favs.length > 0;
  favCards = list.map(({ c, f }) => {
    c.width = Math.round(c.clientWidth * d); c.height = Math.round(c.clientHeight * d); const n = f.looks.length, w = c.width / n;
    return f.looks.map((l, i) => { const R = new Renderer(c.getContext('2d'), l); R.tunnel = f.color; R.shape = f.shape; R.setChart(one.chart); R.view(i * w, 0, w, c.height, 1.45); return R; });
  });
  for (let i = 0; i < favCards.length; i += 4) drawFavs(performance.now()); // no empty pictures while a long list takes turns
}
function drawFavs(now) { const t = (now / 1000) % 57, b = autopilot(one.chart, t); for (let i = 0; i < Math.min(4, favCards.length); i++) for (const R of favCards[favTurn++ % favCards.length]) R.draw(t, b, { quiet: true, speed: 5.5 }); }
$('favOpen').onclick = () => { $('favs').showModal(); drawFavList(); }; $('fClose').onclick = () => $('favs').close(); $('favs').onclose = () => { favCards = []; favs = favs.filter(f => !f.gone); };
$('avatarOpen').onclick = openAvatars; $('aClose').onclick = () => $('avatars').close(); $('avatars').onclose = () => models = [];
$('aList').addEventListener('change', e => { const n = e.target.name; pickLook(+n.slice(-1), { [n.slice(0, -1)]: e.target.value }); });

/* ---------- move guide: every symbol, with the figure doing the move ---------- */
let cards = [];
function openGuide() {
  const list = active().flatMap(p => guideFor(p.opts)).filter((e, i, a) => a.indexOf(e) === i);
  $('gList').innerHTML = list.map(e => `<li><canvas role="img" aria-label="${e.name}, shown by the figure"></canvas><h3>${e.name}</h3><p>${e.say}. ${e.more}</p></li>`).join('');
  $('guide').showModal(); const d = Math.min(devicePixelRatio || 1, 1.5);
  cards = list.map((e, i) => {
    const c = $('gList').children[i].firstChild, G = c.getContext('2d'), w = c.width = Math.round(c.clientWidth * d), h = c.height = Math.round(c.clientHeight * d), R = new Renderer(G, one.R.look), gap = 2.6;
    const chart = { ...still, seated: active().every(p => seated(p.opts)), moves: e.do.flatMap((m, k) => [m].flat().map(x => ({ t: 1.9 + k * gap, ...x }))) };
    R.setChart(chart); R.calm = true; return { c, R, chart, w, h, len: e.do.length * gap, last: 0 };
  });
}
function drawGuide(now) {
  const top = $('guide').getBoundingClientRect();
  for (const k of cards) {
    const r = k.c.getBoundingClientRect(); if (r.bottom < top.top || r.top > top.bottom) continue;
    k.R.view(0, 0, k.w, k.h, 1.7); k.R.draw((now / 1000) % k.len, autopilot(k.chart, (now / 1000) % k.len), { quiet: true, speed: 4 });
  }
}
$('guideOpen').onclick = openGuide; $('gClose').onclick = () => $('guide').close(); $('guide').onclose = () => cards = [];
$('gPractice').onclick = () => { $('guide').close(); pickSong(SONGS.find(s => s.wait)); $('play').focus(); say('Practice song picked. Press Play with camera, or Watch demo to see it first.'); };
$('players').addEventListener('change', e => pickPlayers(e.target.value));
SONGS.forEach(s => $('song').append(new Option(s.title, s.id))); $('extraCredit').hidden = !SONGS.some(s => s.extra);
/* ---------- the song list: hovering over a song plays a little of it ---------- */
function openSongs(on) {
  stopPreview(); $('songList').hidden = !on; $('songOpen').setAttribute('aria-expanded', on); if (!on) return;
  const now = $('song').value, own = song.file ? [song] : [];
  $('songList').replaceChildren(...[...own, ...SONGS].map(s => {
    const o = document.createElement('div'); o.role = 'option'; o.id = 'song-' + s.id; o.tabIndex = -1; o.textContent = s.title; o.setAttribute('aria-selected', s.id === now);
    o.preview = previewOn(o, library.keyOf(s), async () => s); o.onclick = () => { pickSong(s); if (s.wait) say('Want other music? Pick another song. Practice stays on until you untick it.'); openSongs(false); $('songOpen').focus(); }; return o;
  }));
  $('songList').querySelector('[aria-selected=true]')?.focus();
}
$('songOpen').onclick = () => openSongs($('songList').hidden);
$('songList').onkeydown = e => {
  const list = [...$('songList').children], i = list.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 }[e.key];
  if (to !== undefined) { const o = list[Math.max(0, Math.min(list.length - 1, to))]; o.focus(); o.preview(); }
  else if (e.key === 'Enter' || e.key === ' ') list[i]?.click(); else if (e.key === 'Escape') { openSongs(false); $('songOpen').focus(); } else if (e.key === 'Tab') return openSongs(false); else return;
  e.preventDefault(); e.stopPropagation();
};
addEventListener('pointerdown', e => { if (!$('songList').hidden && !e.target.closest('.songs')) openSongs(false); });
$('song').onchange = e => { if (e.target.value !== 'file') pickSong(SONGS.find(s => s.id === e.target.value)); };
$('file').onchange = e => { if (e.target.files[0]) pickSong(fileSong(e.target.files[0])); e.target.value = ''; };
$('practice').onchange = e => { const on = e.target.checked; if (!on && song.wait) { practice = false; pickSong(SONGS.find(s => s.id === 'bounce')); } else setPractice(on); say(on ? 'Practice is on. The song plays slower, and the tunnel waits for you at each move.' : ''); };
function setExtras(n, d, b) { names = n; ding = d; drums = b; store.set('drums', b); $('drums').checked = b; store.set('names', n); store.set('ding', d); $('names').checked = n; $('ding').checked = d; }
setExtras(names, ding, drums); for (const k of ['names', 'ding', 'drums']) $(k).onchange = () => setExtras($('names').checked, $('ding').checked, $('drums').checked);
$('short').checked = short; $('short').onchange = e => { short = e.target.checked; store.set('short', short); };
$('play').onclick = () => start('camera'); $('keys').onclick = () => start('keys'); $('demo').onclick = () => start('demo');
$('again').onclick = () => beginLevel(); $('menu').onclick = home; $('quit').onclick = home; $('resume').onclick = resume; $('pMenu').onclick = home;
$('camtest').onclick = () => start('test'); $('tPlay').onclick = () => start('camera'); $('tCentre').onclick = () => beginSetup(true);
function moveSize(v) { setMoveSize(v / 100); store.set('size', v); $('size').value = v; $('sizeOut').textContent = v + '%'; }
$('size').oninput = e => moveSize(+e.target.value); moveSize(store.get('size', 100));
$('full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => say('Full screen is not available here. Try F11.'));
$('delay').oninput = e => setDelay(e.target.value / 1000);
$('picture').oninput = e => { picture = e.target.value / 1000; store.set('picture', picture); $('pictureOut').textContent = Math.round(picture * 1000) + ' ms'; };
$('timingOpen').onclick = () => start('timing'); $('tmUse').onclick = saveTiming; $('tmClear').onclick = () => timing?.clear();
document.addEventListener('visibilitychange', () => document.hidden && pause('key'));
bank.earn(0); setDelay(delay ?? 0.18, false); if (store.get('delay', null) === null) delay = null;
$('picture').value = picture * 1000; $('pictureOut').textContent = Math.round(picture * 1000) + ' ms';
library.init({ songs: SONGS, levels: LEVELS, pickSong, pickLevel, chosen: () => $('songOpen').focus(), preview: previewOn }); $('library').addEventListener('close', stopPreview); plex.init(library); // on localhost only
pickLevel(0, levels[0]); pickLevel(1, levels[1]); pickMoves(0); pickMoves(1); pickPlayers(players); pickSong(song); show('title'); size(); document.fonts?.load('20px "Lilita One"'); requestAnimationFrame(loop);

// RESET puts the choices on the start page back to how a new player finds them. Points, unlocked looks, favorites,
// the song list and the timing of the camera stay. Pressing the button again right after brings the choices back.
const choices = () => ({ song, short, practice, names, ding, drums, levels: [...levels], players, opts: all.map(p => ({ ...p.opts })), looks: all.map(p => ({ ...p.R.look })), color: TUNNEL.color.now, shape: TUNNEL.shape.now });
const FRESH = { song: SONGS.find(s => s.id === 'bounce'), short: true, practice: false, names: true, ding: true, drums: false, levels: [2, 2], players: 'one', opts: [clean(), clean()], looks: [cleanLook(null, 0), cleanLook(null, 1)], color: 'teal', shape: 'round' };
function choose(c) {
  setExtras(c.names, c.ding, c.drums); practice = c.practice; short = c.short; $('short').checked = short; store.set('short', short); pickTunnel(TUNNEL.color, c.color); pickTunnel(TUNNEL.shape, c.shape);
  for (const i of [0, 1]) { pickLevel(i, c.levels[i]); pickLook(i, c.looks[i]); pickMoves(i, c.opts[i]); }
  pickSong(c.song); pickPlayers(c.players); showTitle();
}
const moved = moving.init({ before: () => { store.closed = true; } }); if (moved) say(moved);
let before = null; const plain = () => { before = null; $('reset').textContent = 'RESET'; };
$('reset').onclick = e => {
  e.stopPropagation(); // the listener below is for every other button
  if (before) { choose(before); plain(); say('Your choices are back.'); return; }
  const was = choices(); choose(FRESH); before = was; $('reset').textContent = 'UNDO'; say('Everything here is back to how it started. Your points, unlocks and favorites are safe.');
};
for (const ev of ['click', 'change']) $('title').addEventListener(ev, e => { if (before && e.target.closest('button, input, [role=option]')) { plain(); if (ev === 'change') say(''); } });

// For other code: tunnelGame.load(moveList, audioBuffer) then start('camera' | 'keys' | 'demo').
window.tunnelGame = { get drum() { return drum; }, get timing() { return timing; }, get dinger() { return dinger; }, pointer, previewing, tracker, pair, all, load(c, b) { custom = { charts: [c], buffer: b, cut: 0 }; }, start, frame, clapResult, state: () => ({ music: musicNow(), mode, source, players, level: levels[0], chart: one.chart, song: song.title, note: $('note').textContent, delay, t: songNow(), body: one.body, setup: inPlay.map(p => p.msg), claps: clap?.hits, fps: tracker.fps, tracking: tracker.mode, tests: one.tests?.filter(x => x.on).map(x => x.s), shown: one.shown?.s, peak: one.peak, hint: one.hint, team: team?.score, summary: one.judge?.summary(), moves: one.judge?.moves }) };
