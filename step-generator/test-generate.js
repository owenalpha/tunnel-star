// Runs songs through every level. Usage: node test-generate.js song.f32 ... (mono 32-bit float, 44.1 kHz), made with:
//   ffmpeg -i song.mp3 -ac 1 -ar 44100 -f f32le song.f32
const fs = require('fs'), path = require('path');
const { analyze } = require('./analyze.js'), { generate } = require('./generate.js'), { check } = require('./check.js');
// How alike two phrases are: the share of their moments with the same kinds of move at the same point, mirrored or not.
const { kind } = require('./levels.js');
const shape = (l, p, turn) => { const out = new Map(); for (const m of l.moves) if (m.t >= p.start - 0.02 && m.t < p.end - 0.02) { const k = Math.round((m.t - p.start) * l.bpm / 30), side = m.hand || m.foot || ''; out.set(k, [...(out.get(k) || []), kind(m) + (turn && side ? (side === 'L' ? 'R' : 'L') : side) + (m.type === 'step' ? (turn ? -m.lane : m.lane) + 1 : '')].sort()); } return out; };
const overlap = (a, b) => { const keys = new Set([...a.keys(), ...b.keys()]); let n = 0; for (const k of keys) if (String(a.get(k)) === String(b.get(k))) n++; return keys.size ? n / keys.size : 1; };
function likeness(l) {
  const same = [], other = [], P = l.phrases.slice(1, -1), flat = P.map(p => shape(l, p)), turned = P.map(p => shape(l, p, true));
  P.forEach((p, i) => { for (let j = 0; j < i; j++) (p.pattern === P[j].pattern ? same : other).push(Math.max(overlap(flat[i], flat[j]), overlap(flat[i], turned[j]))); });
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length; return { same: mean(same), other: mean(other) };
}
const pause = l => l.moves.reduce((n, m, i) => i && m.t > 15 ? Math.max(n, m.t - l.moves[i - 1].t) : n, 0);
let bad = 0; const fail = m => { bad++; console.log('FAIL', m); };

for (const f of process.argv.slice(2)) {
  const b = fs.readFileSync(f), a = analyze(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), 44100);
  const title = path.basename(f, '.f32');
  console.log(title, a.bpm, 'bpm,', a.confidence, 'confidence');
  const lists = [1, 2, 3, 4, 5].map(l => generate(a, l, { title }));
  lists.forEach((l, i) => {
    const k = likeness(l);
    console.log(' ', l.levelName.padEnd(14), JSON.stringify(l.stats), 'phrases that sound alike share ' + Math.round(k.same * 100) + '% of their moves, others ' + Math.round(k.other * 100) + '%');
    if (k.same < (l.level === 1 ? 0.35 : 0.4) || // level 1 has only three or four moves in a phrase, so one change weighs a lot
      k.same < k.other + 0.25) fail(title + ': level ' + l.level + ' patterns do not repeat enough');
    if (JSON.stringify(l) !== JSON.stringify(generate(a, i + 1, { title }))) fail('not repeatable');
    // On songs with little to hear between beats, the top levels grow through harder moves more than through more moves.
    if (i && ['momentsPerSecond', 'perSecond'].every(k => l.stats[k] < lists[i - 1].stats[k] * 1.1)) fail(title + ': level ' + (i + 1) + ' is hardly busier than the one below');
    if (i && l.stats.effortPerSecond < lists[i - 1].stats.effortPerSecond * (l.footwork === 'steps' ? 1.2 : 1.1)) fail(title + ': level ' + (i + 1) + ' is hardly more effort');
  });
  // Feet should land on notes of the tune more often than the hands or an average half beat, most of all at the top.
  const tuneAt = new Map(a.slots.map(s => [Math.round(s.t * 1000), s.tune])), avg = v => v.reduce((x, y) => x + y, 0) / v.length;
  const share = l => avg(l.moves.filter((m, i, all) => m.type === 'step' && !m.both && !all.some(o => o.t === m.t && o.swing)).map(m => tuneAt.get(Math.round(m.t * 1000)))), usual = avg(a.slots.map(s => s.tune));
  console.log('  note strength under the feet', lists.map(l => share(l).toFixed(2)).join(' '), 'average half beat', usual.toFixed(2));
  for (const l of [3, 4, 5].map(l => generate(a, l, { title, footwork: 'steps' }))) if (share(l) < usual + 0.02) fail(title + ': level ' + l.level + ' steps do not follow the tune');
  let n = 0;
  for (let l = 1; l <= 5; l++) for (let s = 0; s < 20; s++) { const p = check(generate(a, l, { title, seed: s, splits: s % 2 === 1, holds: s % 3 !== 0, footwork: ['auto', 'steps', 'mixed', 'jumpy'][s >> 1 & 3] })); n++; if (p.length) fail(title + ' level ' + l + ' seed ' + s + ' ' + p[0]); }
  for (const use of ['all', 'feet', 'arms']) for (const noJumps of [false, true]) for (const noDucks of [false, true]) for (const noTurns of [false, true]) for (const noLifts of [false, true]) for (const noTwists of use === 'all' ? [false, true] : [false]) lists.forEach((all, i) => {
    const l = generate(a, i + 1, { title, use, noJumps, noDucks, noTurns, noLifts, noTwists, noCombos: noLifts !== noTurns }), p = check(l); n++;
    if (p.length) fail(title + ' ' + use + ' level ' + (i + 1) + ' ' + p[0]);
    // Moves left out must be replaced: no longer pauses than with everything on. (Feet alone cannot go as fast as hands and feet at the top levels. Without combinations a planned rest can sit between two ducks or twists, which need room around them.)
    if (pause(l) > pause(all) + (l.options.noCombos ? 2.5 : 1.5)) fail(title + ' ' + use + ' level ' + (i + 1) + ' has a pause of ' + pause(l).toFixed(1) + ' s');
  });
  console.log('  ' + n + ' versions checked');
}

// The checker itself must notice broken lists.
const beats = Array.from({ length: 240 }, (_, i) => i * 0.5), base = { durationSec: 120, bpm: 120, beats };
const split = (t, lane, a, b) => [['L', a], ['R', b]].map(([foot, depth]) => ({ t, type: 'step', foot, lane, depth, both: true, facing: 'front' }));
const held = (t, foot, keep) => ({ t, type: 'step', foot, lane: foot === 'L' ? -1 : 1, facing: 'front', keep });
const hit = (t, hand) => ({ t, type: 'hit', hand, lane: hand === 'L' ? -1 : 1, height: 'mid' });
const step = (t, foot, lane) => ({ t, type: 'step', foot, lane, facing: 'front' }), slide = (t, l, r) => [step(t, 'L', l), step(t, 'R', r)].map(m => ({ ...m, both: true })), turn = (t, l, r, facing) => slide(t, l, r).map(m => ({ ...m, facing, turn: 'L' }));
const cases = [
  [5, [{ t: 20, type: 'jump' }], 'no jumps wanted', { noJumps: true }], [5, [{ t: 20, type: 'duck', hold: 0.4 }], 'no ducks wanted', { noDucks: true }],
  [5, [{ t: 20, type: 'lift', foot: 'L' }], 'arms only', { use: 'arms' }], [5, [hit(20, 'L')], 'feet only', { use: 'feet' }], [5, [hit(20, 'L')], 'too few of twist'],
  [5, [{ t: 20, type: 'lift', foot: 'L' }, { t: 20.25, type: 'lift', foot: 'L' }], 'same foot too soon'],
  [2, [{ t: 20, type: 'lift', foot: 'L' }, { t: 20.25, type: 'lift', foot: 'R' }], 'feet too close'],
  [5, [step(20, 'L', 1)], 'cross without a turn'], [5, [step(20, 'L', -2)], 'cannot reach'], [1, [step(20, 'L', 0)], 'already there'],
  [5, [turn(20, 0, -1, 'back')], 'ends facing away'], [5, [turn(20, 0, -1, 'back'), hit(20.5, 'L'), turn(21, -1, 0, 'front')], 'while facing away'],
  [5, [turn(20, 0, -1, 'back'), turn(24, -1, 0, 'front')], 'away too long'], [5, [hit(19.75, 'L'), turn(20, 0, -1, 'back'), turn(21, -1, 0, 'front')], 'no clear beat'],
  [5, [turn(20, 0, -1, 'back'), turn(21, -1, 0, 'front'), turn(23, 0, -1, 'back'), turn(24, -1, 0, 'front')], 'turns too close'],
  [5, [{ ...hit(20, 'R'), lane: -1, height: 'low' }], 'low ball outside a swing'], [5, [{ ...hit(20, 'R'), height: 'low', swing: true }], 'low ball on its own side'],
  [5, [{ ...hit(20, 'R'), swing: true }, { ...hit(20.38, 'R'), swing: true }], 'swings too fast'], [1, [{ ...hit(20, 'R'), swing: true }], 'no swings at this level'],
  [5, split(20, 1, 'front', 'back'), 'split stance not asked for'], [5, [...split(20, 1, 'front', 'back'), ...split(20.38, 1, 'back', 'front')], 'too soon after a split', { splits: true }],
  [5, [held(20, 'L', 2)], 'hold not asked for'], [5, [held(20, 'L', 0.4)], 'hold of a wrong length', { holds: true }], [5, [held(20, 'L', 1.75)], 'hold does not end on a beat', { holds: true }],
  [5, [held(20, 'L', 2), { t: 21, type: 'step', foot: 'L', lane: 0, facing: 'front' }], 'is being held', { holds: true }], [5, [held(20, 'L', 2), { t: 21, type: 'jump' }], 'moves the whole body', { holds: true }],
  [5, [held(20, 'L', 2), held(22.25, 'L', 1)], 'is being held', { holds: true }], [2, [held(20, 'L', 2), { t: 20.45, type: 'step', foot: 'R', lane: 1, facing: 'front' }], 'no time to notice', { holds: true }],
  [5, [{ ...hit(20, 'L'), keep: 2 }, hit(21, 'L')], 'is being held', { holds: true }], [5, [{ ...hit(20, 'L'), height: 'high', keep: 3 }], 'hold of a wrong length', { holds: true }],
  [5, split(20, 1, 'front', 'front'), 'one foot forward and one back', { splits: true }],
  [5, [{ t: 20, type: 'twist', dir: 'L' }], 'no twists wanted', { noTwists: true }], [5, [hit(20, 'L'), hit(20, 'R')], 'no combinations wanted', { noCombos: true }], [5, [held(20, 'L', 2), hit(21, 'L')], 'moves come during a hold', { noCombos: true, holds: true }], [5, slide(20, -1, 0), 'no combinations wanted', { noCombos: true }],
  [5, [{ t: 20, type: 'lift', foot: 'L' }], 'no lifts wanted', { noLifts: true }],
  [5, [turn(20, 0, -1, 'back'), turn(21, -1, 0, 'front')], 'no turns wanted', { noTurns: true }], [2, [turn(20, 0, -1, 'back'), turn(21, -1, 0, 'front')], 'not used'],
  [2, [slide(20, -1, 1)], 'too wide'], [5, [slide(20, -1, 0), slide(20.25, 0, 1)], 'same foot too soon'],
  [5, [{ t: 20, type: 'lift', foot: 'L' }, { t: 20, type: 'lift', foot: 'R' }], 'do not go together'],
  [5, [{ t: 20, type: 'duck', hold: 0.4 }, hit(20, 'L')], 'do not go together'],
  [1, [hit(20, 'L'), hit(20, 'R'), hit(20.95, 'L')], 'too close to a combination'],
  [5, [{ t: 20, type: 'jump' }, { t: 20.5, type: 'jump' }], 'jumps too close'],
  [5, [{ t: 20, type: 'jump' }, { t: 20.25, type: 'lift', foot: 'L' }], 'not settled'],
  [1, [{ t: 20, type: 'jump' }, { t: 21, type: 'jump' }], 'jumps too close'],
  [1, [{ t: 20, type: 'jump' }, step(21, 'R', 1)], 'recover from jump'],
  [1, [{ t: 5, type: 'jump' }], 'warm-up'], [1, [{ t: 20, type: 'duck', hold: 0.6 }], 'not used'],
  [5, [{ t: 20, type: 'jump' }, { t: 20.5, type: 'duck', hold: 0.5 }], 'jump and duck too close'],
  [5, [{ t: 20, type: 'hit', hand: 'L', lane: -1, height: 'mid' }, { t: 20.25, type: 'hit', hand: 'L', lane: -1, height: 'mid' }], 'same hand too soon'],
  [5, [{ ...hit(20, 'L'), type: 'grab' }, hit(20.5, 'L')], 'still holding'],
  [1, [slide(20, -1, -1), slide(21, 1, 1)], 'no time to cross'],
  [2, [{ t: 20.25, type: 'hit', hand: 'L', lane: -1, height: 'mid' }], 'not on the beat'],
  [2, [{ t: 20, type: 'hit', hand: 'L', lane: 1, height: 'mid' }], 'across the body'],
  [4, Array.from({ length: 200 }, (_, i) => ({ t: 10 + i / 2, type: 'hit', hand: i % 2 ? 'L' : 'R', lane: i % 2 ? -1 : 1, height: 'mid' })), 'no rest'],
  [1, Array.from({ length: 20 }, (_, i) => ({ t: 10 + i / 2, type: 'hit', hand: i % 2 ? 'L' : 'R', lane: i % 2 ? -1 : 1, height: 'mid' })), 'too many moves']
];
for (const [level, some, want, options] of cases) if (!check({ ...base, level, moves: some.flat(), options }).some(p => p.includes(want))) fail('checker missed: ' + want);
console.log(cases.length + ' broken lists tried on the checker');
console.log(bad ? bad + ' problems' : 'all passed'); process.exit(bad ? 1 : 0);
