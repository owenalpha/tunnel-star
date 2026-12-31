// Move options for one player: { use: 'all' | 'feet' | 'arms', noJumps, noDucks, noTurns, noLifts, noTwists, noHolds, noCombos }.
// Arms only is hits and grabs, so it can be played sitting down with only the upper body in view.
import { BPM, BARS } from './chart.js';
export const USES = { all: 'Everything', feet: 'Feet only', arms: 'Arms only' };
export const clean = o => ({ use: USES[o?.use] ? o.use : 'all', noJumps: !!o?.noJumps, noDucks: !!o?.noDucks, noTurns: !!o?.noTurns, noLifts: !!o?.noLifts, noTwists: !!o?.noTwists, noHolds: !!o?.noHolds, noCombos: !!o?.noCombos });
export const seated = o => o?.use === 'arms';
export function allowed(m, o) {
  if (o.use === 'arms') return !!m.hand;
  if (m.type === 'jump') return !o.noJumps;
  if (m.type === 'lift') return !o.noLifts;
  if (m.type === 'twist' && o.noTwists) return false;
  return o.use === 'feet' ? m.type === 'step' : m.type !== 'duck' || !o.noDucks;
}
// Leaving a turn or a hop out of a list would leave the feet in the wrong place, so those two
// options are the generator's job. Knee lifts and twists are left out by the generator too, so that steps fill the gaps.
// Here the options choose what the guide and the practice show.
export const only = (chart, o) => ({ ...chart, seated: seated(o), moves: chart.moves.filter(m => allowed(m, o)) });

const step = (foot, lane) => ({ type: 'step', foot, lane }), lift = foot => ({ type: 'lift', foot });
const hand = (type, h, height = 'mid') => ({ type, hand: h, lane: h === 'L' ? -1 : 1, height, ...(type === 'grab' && { hold: 0.5 }) });
const pair = (l, r, facing = 'front', turn) => [step('L', l), step('R', r)].map(m => ({ ...m, facing, ...(turn && { turn }) }));
const split = (lane, front) => ['L', 'R'].map(f => ({ ...step(f, lane), both: true, facing: 'front', depth: f === front ? 'front' : 'back' }));
const cross = (h, height) => ({ ...hand('hit', h, height), lane: h === 'L' ? 1 : -1 });
// Every kind of move, in the order the practice song teaches them. do: one entry per bar.
export const GUIDE = [
  { name: 'Step', say: 'Footprint: put that foot there and leave it', more: 'Blue is your left foot, pink is your right. Each foot stays in its column until its next button.', do: [step('L', -1), step('L', 0), step('R', 1), step('R', 0)] },
  { name: 'Slide', say: 'Two footprints: hop both feet across together', more: 'Both feet land on the same beat, side by side or in one column.', do: [pair(-1, 0), pair(0, 1), pair(-1, 0), pair(0, 0)], hop: true },
  { name: 'One foot in front', say: 'Long button: one foot in front, one behind', more: 'Both feet go in the same column. The front foot is the one nearer the TV.', do: [split(0, 'R'), split(0, 'L'), split(-1, 'R'), pair(0, 0)], hop: true },
  { name: 'Hold with a foot', say: 'Line on the floor: keep that foot down until it ends', more: 'The other foot and your hands can go on with other moves.', do: [{ ...step('L', -1), keep: 1.5 }, step('L', 0), { ...step('R', 1), keep: 1.5 }, step('R', 0)], hold: true },
  { name: 'Turn around', say: 'Round arrow: hop and turn to face away', more: 'Your left foot lands on the right of your right foot. The next arrow brings you back.', do: [pair(1, 0, 'back', 'R'), pair(0, 1, 'front', 'L'), pair(0, 0)], hop: true, turn: true },
  { name: 'Knee up', say: 'Knee sign: lift that knee', more: 'The other foot stays on the floor.', do: [lift('L'), lift('R')] },
  { name: 'Hit', say: 'Ball: hit it with that hand', more: 'Reach out to the side as it reaches you.', do: [hand('hit', 'L'), hand('hit', 'R')] },
  { name: 'Hit high', say: 'High ball: reach up and hit it', more: 'The same as a hit, with your hand above your head.', do: [hand('hit', 'L', 'high'), hand('hit', 'R', 'high')] },
  { name: 'Hold with a hand', say: 'Line behind a ball: keep that hand there until it ends', more: 'Your other hand and your feet can go on with other moves.', do: [{ ...hand('hit', 'L'), keep: 1.5 }, { ...hand('hit', 'R', 'high'), keep: 1.5 }], hold: true },
  { name: 'Reach across', say: 'Ball on the other side: reach across your body', more: 'Look at the letter and the color, not the side. Swing from high on one side to low on the other.', do: [hand('hit', 'R', 'high'), cross('R', 'low'), hand('hit', 'L', 'high'), cross('L', 'low')] },
  { name: 'Grab', say: 'Star: reach out and hold your hand there', more: 'Keep your hand on it for a moment.', do: [hand('grab', 'L'), hand('grab', 'R')] },
  { name: 'Jump', say: 'Orange block: jump over it', more: 'Both feet leave the floor.', do: [{ type: 'jump' }, { type: 'jump' }] },
  { name: 'Duck', say: 'Purple bar: duck under it', more: 'Bend your knees and get your head down.', do: [{ type: 'duck', hold: 0.4 }, { type: 'duck', hold: 0.4 }] },
  { name: 'Twist', say: 'Green arrow: turn your shoulders that way', more: 'Your feet stay where they are.', do: [{ type: 'twist', dir: 'L' }, { type: 'twist', dir: 'R' }] },
  { name: 'Two at once', say: 'White line: do both moves together', more: 'Moves joined by a white line land on the same beat.', do: [[step('L', -1), hand('hit', 'L')], [step('L', 0), hand('hit', 'R')]] },
  { name: 'Both hands', say: 'White line: use both hands together', more: 'Moves joined by a white line land on the same beat.', do: [['hit', 'mid'], ['hit', 'high']].map(([t, h]) => [hand(t, 'L', h), hand(t, 'R', h)]) },
];
export const guideFor = o => GUIDE.filter(e => !(e.hop && o.noJumps) && !(e.turn && o.noTurns) && !(e.hold && o.noHolds) && !(o.noCombos && (e.hop || e.do.some(Array.isArray))) && e.do.flat().every(m => allowed(m, o)));

// The slow practice song: one move a bar on Tunnel Bounce, with a line that explains each kind first.
const BAR = 240 / BPM;
export function practice(o, bpm = BPM) {
  const BAR = 240 / bpm;
  const kinds = guideFor(o), moves = [], captions = []; let bar = 2;
  while (moves.length < 16) for (const e of kinds) { // short lists go round again
    captions.push({ t: (bar - 0.75) * BAR, s: e.say }); bar++;
    for (const d of e.do) { for (const m of [d].flat()) moves.push({ t: bar * BAR, ...m }); bar++; }
  }
  captions.unshift({ t: -9, s: 'Blue is your left, pink is your right' });
  const beats = Array.from({ length: (bar + 1) * 4 }, (_, i) => i * BAR / 4);
  return { version: 2, title: 'Learn the moves', durationSec: (bar + 1) * BAR, bpm, level: 1, seated: seated(o), beats, sections: [{ start: 0, end: (bar + 1) * BAR, energy: 'low' }], moves, captions };
}
export function looped(buffer, seconds, ctx) { // repeats the built-in song until it is long enough
  const rate = buffer.sampleRate, n = Math.round(BARS * BAR * rate), out = ctx.createBuffer(buffer.numberOfChannels, Math.ceil((seconds + 1) * rate), rate);
  for (let c = 0; c < buffer.numberOfChannels; c++) { const a = buffer.getChannelData(c).subarray(0, n), b = out.getChannelData(c); for (let at = 0; at < b.length; at += n) b.set(a.subarray(0, b.length - at), at); }
  return out;
}
