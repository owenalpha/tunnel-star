import { PairTracker, features } from './tracker.js';
import { Body, Judge, Team, measure } from './body.js';
import { Tunnel, THEMES, skeleton } from './draw.js';
import { Player, moveList, LENGTH, LEAD, BPM } from './song.js';
import { Bot, camera, outfit } from './sim.js';

const $ = id => document.getElementById(id);
const cv = $('view'), g = cv.getContext('2d'), video = $('cam');
const now = () => performance.now() / 1000;
const ENGINE_MB = 13.8, MODEL_MB = { lite: 7.7, full: 12.5 };
const AWAY = 2;            // GUESS seconds out of view before the game waits
const STILL = 1.5;         // GUESS seconds of standing still to be measured

const music = new Player(), tracker = new PairTracker();
const tunnels = THEMES.map(t => new Tunnel(t));
let G = null;              // the running game
let state = 'menu', worker = null, model = null, busy = false, aspect = 16 / 9;
let raw = [], lastPoseAt = 0, perf = { n: 0, ms: 0, since: 0, delegate: '' };
let set = null, handsSince = null, stream = null, lock = null;

// ---------- settings, remembered on this device ----------
const form = $('opts');
const opt = () => ({ mode: form.mode.value, level: [form.l0.value, form.l1.value], robot: $('robot').checked, model: $('careful').checked ? 'full' : 'lite', showcam: $('showcam').checked, delay: +$('delay').value / 1000 });
try { const s = JSON.parse(localStorage.getItem('sbs') ?? 'null'); if (s) { form.mode.value = s.mode; form.l0.value = s.level[0]; form.l1.value = s.level[1]; $('robot').checked = s.robot; $('careful').checked = s.model === 'full'; $('showcam').checked = s.showcam; $('delay').value = s.delay * 1000; } } catch {}
const saved = () => { $('delayOut').textContent = $('delay').value + ' ms'; try { localStorage.setItem('sbs', JSON.stringify(opt())); } catch {} };
form.addEventListener('input', () => { saved(); if (state === 'menu') attract(); }); saved();

function show(s) {
  state = s; document.body.dataset.state = s;
  $('menu').hidden = s !== 'menu'; $('setup').hidden = s !== 'setup'; $('done').hidden = s !== 'done';
  $('hud').hidden = !['count', 'play', 'paused'].includes(s); $('paused').hidden = s !== 'paused';
  $('exit').hidden = !['setup', 'count', 'play', 'loading'].includes(s);
  if (s !== 'count') $('big').textContent = '';
  if (!['play', 'count'].includes(s)) { $('n0').textContent = $('n1').textContent = ''; $('caption').textContent = ''; }
}

// ---------- a game ----------
function newGame({ demo = false, silent = false } = {}) {
  const o = opt(), lists = o.level.map(l => moveList(l));
  const judges = lists.map((l, i) => new Judge(l.moves, o.level[i]));
  document.body.dataset.mode = o.mode;
  tunnels.forEach(t => { t.pops = []; });
  return { o, demo, silent, judges, team: new Team(...judges), bodies: [null, null], bots: [null, null], out: [false, false], start: now(), hold: 0, awaySince: [null, null] };
}
const songTime = () => G.silent ? now() - G.start : music.time;

function makeBots(moves, both) {
  const mk = (i, x, height, look, skill, seed) => new Bot({ x, height, look, skill, seed, moves: moves[i] });
  return [both ? mk(0, 0.5, 0.74, outfit(1, 7), 0.93, 3) : null, mk(1, 1.27, both ? 0.5 : 0.7, outfit(5, 2), 0.88, 17)];
}
function enrolBot(i) {
  const d = G.bots[i].pose(0), m = measure(d.lm, 16 / 9);
  G.bodies[i] = new Body(m);
  return { homeX: m.homeX, torso: features(d).torso, app: d.app };
}

function attract() {            // the menu's live background
  G = newGame({ demo: true, silent: true }); G.start = now() - 3;
  G.bots = makeBots(G.judges.map(j => j.moves), true); tracker.reset(); aspect = 16 / 9;
  [0, 1].forEach(i => tracker.enroll(i, enrolBot(i)));
}

// Demo story: play, swap places, step out, come back
const STORY = [[0, 9, 'Demo with pretend players: an adult and a child'], [17, 23, 'They swap places. Each keeps their own character'], [23, 28, 'Then swap back'], [36, 41, 'Player 2 steps out of view. Missed moves are not counted']];
function demoWorld(t) {
  const [a, b] = G.bots, ease = (x0, x1) => { const k = Math.max(0, Math.min(1, (t - x0) / (x1 - x0))); return k * k * (3 - 2 * k); };
  const k = ease(17.5, 19.2) - ease(23.5, 25.2);
  a.x = 0.5 + 0.77 * k; b.x = 1.27 - 0.77 * k; b.away = t > 37 && t < 38.7;
  return camera(G.bots, t, { rnd: Math.random, noise: 0.004 });
}

// ---------- camera and detector ----------
async function openCamera() {
  if (stream?.active) return;
  stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  video.srcObject = stream; await video.play();
}
function closeCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; raw = []; lock?.release?.().catch(() => {}); lock = null; }

function openWorker(want) {
  if (worker && model === want) return Promise.resolve();
  worker?.terminate(); model = want; busy = false;
  worker = new Worker('pose-worker.js', { type: 'module' });
  const got = { model: 0, engine: 0 };
  return new Promise((ok, no) => {
    const fail = m => { worker?.terminate(); worker = null; model = null; no(new Error(m)); };
    worker.onerror = e => fail(e.message || 'The body tracker could not start');
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') { got[data.part] = data.bytes; const mb = (got.model + got.engine) / 1048576; if (state === 'loading') $('caption').textContent = `Loading body tracking: ${mb.toFixed(1)} of about ${((ENGINE_MB + MODEL_MB[want]) / 1.0486).toFixed(0)} MB`; }
      if (data.type === 'ready') { perf = { n: 0, ms: 0, since: now(), delegate: data.delegate, error: perf.error }; ok(); }
      if (data.type === 'note') perf.error = data.message;
      if (data.type === 'poses') { busy = false; onPoses(data); }
      if (data.type === 'error') { busy = false; if (!perf.delegate) fail(data.message); else { perf.error = data.message; } }
    };
    worker.postMessage({ type: 'open', model: want });
  });
}
let lastFrame = -1;
async function feed() {
  if (!worker || busy || !stream || video.readyState < 2 || video.currentTime === lastFrame || !['setup', 'count', 'play', 'paused', 'done'].includes(state)) return;
  lastFrame = video.currentTime; busy = true; const t = now();
  try { const bitmap = await createImageBitmap(video); worker.postMessage({ type: 'frame', bitmap, t, want: G.o.robot ? 1 : 2 }, [bitmap]); } catch { busy = false; }
}
function onPoses(d) {
  perf.n++; perf.ms += d.ms; perf.blocked = d.blocked; perf.found = d.found; aspect = d.aspect; raw = d.dets; lastPoseAt = d.t;
  tracker.update(d.dets, d.t, aspect);
  if (state === 'setup') setupStep(d.t);
  else if (state === 'play') judgeStep(songTime() - (now() - d.t) - G.o.delay, d.t);
  else if (state === 'count' || state === 'paused') bodiesStep(d.t);
  if (state === 'paused') backStep(d.t);
  if (state === 'done') handsStep(d.t);
}

// ---------- standing ready ----------
function beginSetup() {
  G = newGame(); music.resume(); perf = { ...perf, n: 0, ms: 0, since: now() };
  tracker.reset(); tracker.slots[1].active = !G.o.robot;
  if (G.o.robot) { G.bots = makeBots(G.judges.map(j => j.moves), false); enrolBot(1); }
  set = [0, 1].map(() => ({ since: null, was: null, got: null, n: 0, app: null })); handsSince = null;
  $('hint').textContent = 'Starting body tracking'; show('setup');
}
function setupStep(t) {
  const people = G.o.robot ? [0] : [0, 1], ms = [];
  for (const i of people) {
    const s = tracker.slots[i], q = set[i], seen = s.present && s.lastSeen === t;
    const m = seen ? measure(s.lm, aspect) : null; ms[i] = m;
    const still = m && q.was && Math.abs(m.homeX - q.was.homeX) < 0.025 && Math.abs(m.height - q.was.height) < 0.03;
    if (!m?.wholeBody || !still) { q.since = null; q.n = 0; q.app = null; q.was = m; q.got = null; }
    else {
      q.since ??= t; q.n++;
      if (s.f.app) { q.app ??= new Float32Array(24); s.f.app.forEach((v, j) => { q.app[j] += (v - q.app[j]) / q.n; }); }
      if (t - q.since > STILL) q.got = { ...m, torso: s.torso };
    }
    list(i, [[seen, 'I can see you'], [!!m?.wholeBody, 'Head, hands and feet in the picture'], [!!q.got, 'Standing still']]);
  }
  if (G.o.robot) list(1, [[true, 'The robot is ready']]);
  const [a, b] = ms; let hint = 'Stand side by side and face the camera';
  if (!G.o.robot && a && b) {
    const room = Math.abs(a.homeX - b.homeX) / ((a.height + b.height) / 2);
    if (room < 0.75) { hint = 'Take a step apart so you have room'; set.forEach(q => { q.since = null; q.got = null; }); }   // GUESS
  }
  if (ms.some(m => m && !m.wholeBody)) hint = 'Move back until your feet show';
  if (people.every(i => set[i].got)) {
    for (const i of people) { const q = set[i]; tracker.enroll(i, { homeX: q.got.homeX, torso: q.got.torso, app: q.app }); G.bodies[i] = new Body(q.got); }
    G.lookalikes = !G.o.robot && tracker.lookalikes();
    return countdown(() => { music.start(); show('play'); });
  }
  $('hint').textContent = hint;
}
function list(i, items) { $('c' + i).querySelector('ul').innerHTML = items.map(([ok, t]) => `<li class="${ok ? 'ok' : ''}">${t}</li>`).join(''); }

let counting = 0;
async function countdown(then) {
  const id = ++counting; show('count');
  if (G.lookalikes) $('caption').textContent = 'You are dressed alike. Try not to cross over, or I may mix you up';
  for (const n of [3, 2, 1]) { $('big').textContent = n; if (music.ctx?.state === 'running') music.cheer('count'); await new Promise(r => setTimeout(r, 700)); if (id !== counting || state !== 'count') return; }
  $('caption').textContent = ''; then();
}

// ---------- playing ----------
function bodiesStep(t) {
  tracker.slots.forEach((s, i) => { if (G.bodies[i] && s.active && s.present && s.lastSeen === t) G.bodies[i].update(s.lm, s.world, t); });
}
function judgeStep(st, t) {
  bodiesStep(t);
  for (let i = 0; i < 2; i++) {
    const s = tracker.slots[i]; if (!s.active) continue;
    score(i, st, s.present && s.lastSeen === t && !tracker.overlap);
    if (s.present) { G.awaySince[i] = null; G.out[i] = false; } else G.awaySince[i] ??= t;
    if (!G.demo && !G.out[i] && G.awaySince[i] != null && t - G.awaySince[i] > AWAY) return wait();
  }
  together();
}
function score(i, st, usable) {
  for (const m of G.judges[i].update(G.bodies[i], st, usable)) {
    if (m.state === 'void') continue;
    tunnels[i].pop(m.state, m, now()); if (!G.silent) music.cheer(m.state);
  }
}
function together() {
  if (G.o.mode === 'team' && G.team.update()) { tunnels.forEach(t => t.pop('together', null, now())); if (!G.silent) music.cheer('together'); }
}
async function wait(byHand = false) {
  show('paused'); G.byHand = byHand; G.backSince = null; await music.pause();
  const gone = [0, 1].filter(i => tracker.slots[i].active && !tracker.slots[i].present && !G.out[i]);
  $('paused').querySelector('h2').textContent = byHand || !gone.length ? 'Paused' : gone.length === 2 ? 'Come back, both of you' : `Come back, Player ${gone[0] + 1}`;
  $('carry').textContent = byHand || !gone.length ? 'Keep going' : 'Keep going without them';
}
function backStep(t) {
  if (G.byHand) return;
  if (tracker.slots.every((s, i) => !s.active || s.present || G.out[i])) { G.backSince ??= t; if (t - G.backSince > 0.8) carryOn(); } else G.backSince = null;
}
function carryOn() {
  if (state !== 'paused') return;
  G.awaySince = [null, null];
  countdown(async () => { await music.resume(); show('play'); });
}

function finish() {
  music.stop();
  const [a, b] = G.judges, s = [a.score, b.score];
  $('verdict').textContent = G.o.mode === 'team' ? `Team score ${G.team.score.toLocaleString()}` : Math.abs(s[0] - s[1]) < 100 ? 'It is a tie!' : `Player ${s[0] > s[1] ? 1 : 2} wins!`;
  G.judges.forEach((j, i) => { $('r' + i).innerHTML = `<b>Player ${i + 1}${G.o.robot && i && !G.demo ? ' (robot)' : ''}</b><strong>${j.score.toLocaleString()}</strong>${j.tally.perfect} perfect, ${j.tally.good} good, ${j.tally.miss} missed<br>Longest run ${j.bestCombo}`; });
  $('again').textContent = G.demo ? 'That was the demo' : G.o.robot ? 'Hold both hands up to play again' : 'Both hold your hands up to play again';
  $('log').textContent = notes(); handsSince = null; show('done');
}
function notes() {
  const s = tracker.stats, el = Math.max(1, now() - perf.since);
  return [
    G.demo ? 'Demo with pretend players' : `Mode ${G.o.mode}, levels ${G.o.level.join(' and ')}, robot ${G.o.robot ? 'yes' : 'no'}, model ${G.o.model}, camera delay ${G.o.delay * 1000} ms`,
    G.demo ? '' : `Camera ${video.videoWidth}x${video.videoHeight}, ${perf.delegate}, ${(perf.n / el).toFixed(0)} readings a second, ${(perf.ms / Math.max(1, perf.n)).toFixed(0)} ms each`,
    G.demo ? '' : `Frames where a missing player was found by a closer look: ${perf.found ?? 0}`,
    `Times players overlapped: ${s.overlaps}`, `Mix-ups corrected: ${s.corrected}`,
    `Times lost: Player 1 ${s.lost[0]}, Player 2 ${s.lost[1]}`, `Same body seen twice: ${s.duplicates}`, `Frames with someone else in view: ${s.strangers}`,
    `Moves not counted (out of view or overlapping): ${G.judges.map(j => j.tally.void).join(' and ')}`,
    G.lookalikes ? 'Players looked alike (clothes and size)' : '', perf.error ? `Last error: ${perf.error}` : '',
  ].filter(Boolean).join('\n');
}
function handsStep(t) {
  const up = s => s.present && s.lm[15].y < s.lm[0].y && s.lm[16].y < s.lm[0].y;
  if (tracker.slots.every(s => !s.active || up(s))) { handsSince ??= t; if (t - handsSince > 1) beginSetup(); } else handsSince = null;
}
function goHome() { counting++; music.stop(); music.resume(); closeCamera(); show('menu'); attract(); }

// ---------- buttons ----------
async function begin() {
  const o = opt(); $('caption').textContent = ''; show('loading'); $('caption').textContent = 'Asking for the camera';
  const sound = music.open();
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotAllowedError' });
    await openCamera(); await sound;
    if (state !== 'loading') return closeCamera();
    $('caption').textContent = 'Loading body tracking'; await openWorker(o.model);
    if (state !== 'loading') return;
    navigator.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => {});
    beginSetup();
  } catch (e) {
    closeCamera(); show('menu'); attract();
    $('caption').textContent = e.name === 'NotAllowedError' ? 'The camera is not allowed here. Allow it and try again, or open this page in Chrome or Edge'
      : e.name === 'NotFoundError' ? 'No camera found' : e.name === 'NotReadableError' ? 'Another app is using the camera' : `Could not start: ${e.message}`;
  }
}
async function demo() {
  await music.open(); await music.resume(); attract(); G.silent = false;
  music.start(); show('play');
}
$('start').onclick = begin; $('demo').onclick = demo;
$('exit').onclick = $('home').onclick = $('quit').onclick = goHome;
$('replay').onclick = () => G.demo ? demo() : beginSetup();
$('carry').onclick = () => { tracker.slots.forEach((s, i) => { G.out[i] = s.active && !s.present; }); carryOn(); };
$('copy').onclick = () => navigator.clipboard.writeText($('log').textContent).then(() => { $('copy').textContent = 'Copied'; }, () => { $('copy').textContent = 'Select the text to copy it'; });
addEventListener('keydown', e => {
  if (e.target.closest('input,button,summary')) return;
  if (e.code === 'Space') { e.preventDefault(); state === 'play' ? wait(true) : state === 'paused' && $('carry').click(); }
  if (e.key === 'Escape' && state !== 'menu') goHome();
  if (e.key.toLowerCase() === 's' && ['play', 'count'].includes(state) && !G.demo) tracker.swap();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') wait(true); });

// ---------- drawing ----------
function size() { const d = Math.min(devicePixelRatio || 1, 1.5); cv.width = innerWidth * d; cv.height = innerHeight * d; }
addEventListener('resize', size); size();

function inset(W, H) {           // small mirror so players can see how they are being read
  const h = Math.min(H * 0.24, W * 0.3 / aspect), w = h * aspect, x = (W - w) / 2, y = H - h - H * 0.02;
  g.save(); g.fillStyle = '#1b1640'; g.beginPath(); g.roundRect(x - 5, y - 5, w + 10, h + 10, 14); g.fill();
  g.beginPath(); g.roundRect(x, y, w, h, 10); g.clip();
  if (!G.demo) { g.save(); g.translate(x + w, y); g.scale(-1, 1); g.globalAlpha = 0.75; g.drawImage(video, 0, 0, w, h); g.restore(); }
  tracker.slots.forEach((s, i) => { if (s.present) skeleton(g, s.lm, h, THEMES[i].hero, x, y); });
  g.restore();
}
function setupView(W, H) {
  g.fillStyle = '#1b1640'; g.fillRect(0, 0, W, H);
  const k = Math.max(W / aspect, H) > H * 1.25 ? H * 1.0 : Math.max(W / aspect, H), w = k * aspect, x = (W - w) / 2, y = (H - k) / 2;
  g.save(); g.translate(x + w, y); g.scale(-1, 1); g.drawImage(video, 0, 0, w, k); g.restore();
  tracker.slots.forEach((s, i) => { if (s.present) skeleton(g, s.lm, k, THEMES[i].hero, x, y); });
  if (!G.o.robot) { g.fillStyle = 'rgba(255,253,245,.6)'; for (let v = 0; v < H; v += 44) g.fillRect(W / 2 - 3, v, 6, 24); }
}
let hudAt = 0;
function hud() {
  if (now() - hudAt < 0.1) return; hudAt = now();
  G.judges.forEach((j, i) => { const el = $('s' + i); el.children[1].textContent = j.score.toLocaleString(); el.children[2].textContent = j.combo > 2 ? `${j.combo} in a row` : ''; });
  const [a, b] = G.judges.map(j => j.score), team = G.o.mode === 'team';
  $('midName').textContent = team ? 'Team' : a === b ? 'Level' : `Player ${a > b ? 1 : 2} leads`;
  $('midScore').textContent = G.team.score.toLocaleString();
  $('bar').firstElementChild.style.width = (team ? G.team.score / 100 : a + b ? 100 * a / (a + b) : 50) + '%';
}

function loop() {
  requestAnimationFrame(loop); feed(); music.tick();
  const W = cv.width, H = cv.height, t = now();
  if (state === 'setup' && stream) return setupView(W, H);
  const st = state === 'count' && !music.live ? 0 : songTime();
  if (G.demo && (state === 'menu' || state === 'loading' || state === 'play')) {
    const dets = demoWorld(st); tracker.update(dets, t, aspect); judgeStep(st, t);
    if (state === 'play') $('caption').textContent = STORY.find(s => st >= s[0] && st < s[1])?.[2] ?? '';
  }
  const robot = !G.demo && G.bots[1];
  let rp = null;
  if (robot) { rp = robot.pose(Math.max(0, st)); G.bodies[1].update(rp.lm, rp.world, t); if (state === 'play') { score(1, st, true); together(); } }

  if (st > LENGTH) { if (state === 'play') return finish(); if (state === 'menu') attract(); }
  const w = W / 2;
  for (let i = 0; i < 2; i++) {
    const s = tracker.slots[i], bd = G.bodies[i], here = robot && i === 1 ? rp : s.present ? s : null;
    tunnels[i].frame(g, i * w, 0, w, H, { t: st, clock: t, moves: G.judges[i].moves, pose: here && bd ? { h: bd.h, homeX: bd.homeX, ground: bd.ground, lm: here.lm } : null, dim: state === 'paused' || (!here && state === 'play') });
    if (state === 'play') $('n' + i).textContent = here ? '' : `Step back into view, Player ${i + 1}`;
  }
  g.fillStyle = '#1b1640'; g.fillRect(w - 4, 0, 8, H);
  if (state !== 'menu' && state !== 'loading') hud();
  if (['play', 'count', 'paused'].includes(state) && G.o.showcam) inset(W, H);
  if (state === 'play' && !G.demo) $('caption').textContent = tracker.crossed ? 'You have swapped sides. Swap back when you can' : t - lastPoseAt > 3 ? 'The camera has stopped sending pictures' : '';
}
attract(); show('menu'); loop();
window.__sbs = { tracker, get G() { return G; }, get state() { return state; }, get perf() { return perf; } };
