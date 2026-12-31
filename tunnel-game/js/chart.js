// Placeholder levels in the project's shared move-list format (version 1).
// One character per beat, one string per 4-beat bar:
//   L C R  step on the left / centre / right button     J  jump
//   l r    hit the ball at shoulder height, left / right hand
//   h k    hit the ball above the head, left / right hand
//   b      both hands at shoulder height   v  both hands above the head
//   g f    grab and hold, left / right hand
//   1 2    left foot to the left / middle column      3 4  right foot to the right / middle column
//   D      duck       T Y  twist to your left / right   .  rest
// GUESS: densities (easy about 1 move per 2 beats, hard about 1 per beat) are
// placeholders until the step generator and its difficulty guide replace them.
export const BPM = 116;
export const BARS = 28;
const LEVELS = {
  easy: [
    '....', '....', 'l...', 'r...', 'l.r.', 'b...', 'L...', 'C...',
    'R...', 'C...', 'J...', 'J...', 'L.l.', 'C.r.', 'R.r.', 'C.J.',
    'h...', 'k...', 'v...', 'J...', 'L.l.', 'C.b.', 'R.r.', 'C.b.',
    'J.J.', 'h.k.', 'v...', '....'],
  medium: [
    '....', '....', 'l.r.', 'b.J.', 'L.l.', 'C.J.', 'R.r.', 'C.J.',
    'l.rl', 'r.v.', 'L.C.', 'R.C.', 'J.b.', 'J.v.', 'g...', 'f...',
    'L.lJ', 'C.b.', 'R.rJ', 'C.v.', 'h.k.', 'hkb.', 'L.C.', 'R.C.',
    'J.J.', 'l.r.', 'v.J.', '....'],
  hard: [
    '....', '....', 'lrb.', 'J.v.', 'L.lJ', 'C.D.', 'R.rJ', 'C.D.',
    'T.Y.', '1324', 'D.J.', '1324', 'L.C.', 'R.C.', 'g.f.', 'T.Y.',
    '1l2r', '3r4.', 'J.D.', 'J.D.', 'hkhk', 'b.v.', 'L.lJ', 'C.T.',
    'R.rJ', 'C.Y.', 'D.v.', '....'],
};
const KEY = {
  L: [{ type: 'step', lane: -1 }], C: [{ type: 'step', lane: 0 }], R: [{ type: 'step', lane: 1 }],
  J: [{ type: 'jump' }], D: [{ type: 'duck', hold: 0.4 }],
  l: [{ type: 'hit', hand: 'L', lane: -1, height: 'mid' }], r: [{ type: 'hit', hand: 'R', lane: 1, height: 'mid' }],
  h: [{ type: 'hit', hand: 'L', lane: -1, height: 'high' }], k: [{ type: 'hit', hand: 'R', lane: 1, height: 'high' }],
  g: [{ type: 'grab', hand: 'L', lane: -1, height: 'mid', hold: 0.4 }], f: [{ type: 'grab', hand: 'R', lane: 1, height: 'mid', hold: 0.4 }],
  T: [{ type: 'twist', dir: 'L' }], Y: [{ type: 'twist', dir: 'R' }],
};
KEY['1'] = [{ type: 'step', foot: 'L', lane: -1 }]; KEY['2'] = [{ type: 'step', foot: 'L', lane: 0 }]; KEY['3'] = [{ type: 'step', foot: 'R', lane: 1 }]; KEY['4'] = [{ type: 'step', foot: 'R', lane: 0 }];
KEY.b = [...KEY.l, ...KEY.r];
KEY.v = [...KEY.h, ...KEY.k];

export function placeholderChart(level) {
  const spb = 60 / BPM, moves = [];
  LEVELS[level].forEach((bar, i) => [...bar].forEach((c, j) =>
    (KEY[c] || []).forEach(m => moves.push({ t: (i * 4 + j) * spb, ...m }))));
  return {
    version: 1, title: 'Tunnel Bounce', durationSec: BARS * 4 * spb, bpm: BPM, level,
    beats: Array.from({ length: BARS * 4 }, (_, i) => i * spb),
    sections: [[0, 4, 'low'], [4, 12, 'mid'], [12, 16, 'high'], [16, 20, 'mid'], [20, 27, 'high'], [27, 28, 'low']]
      .map(([a, b, energy]) => ({ start: a * 4 * spb, end: b * 4 * spb, energy })),
    moves,
  };
}
