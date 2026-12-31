// Turns a raw MediaPipe pose into a "body": joints in units of the player's
// own torso length, mirrored so +x is the player's right, y up from the floor.
// The feet and the middle of the body are measured in columns, so the three
// columns sit at x = -1, 0, 1. The same shape drives judging and drawing, so a
// keyboard puppet or a second player can supply it too.
const ID = { nose: 0, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lHip: 23, rHip: 24, lKn: 25, rKn: 26, lAn: 27, rAn: 28 };
// Distance between two columns in torso lengths: about 40 cm for an adult, 28 cm for a child.
// Two players get narrower ones, so they stay apart. GUESS: needs trying with real players.
export const COLUMN = 0.8, COLUMN_TWO = 0.7;
export const JOINTS = Object.keys(ID);
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
// Shoulder turn in radians. Positive: turned to the player's left.
const yawOf = w => Math.atan2(w[11].z - w[12].z, w[11].x - w[12].x);
// How much lower in the picture the right foot is than the left. A foot nearer the camera shows lower.
const lower = lm => (lm[28].y - lm[27].y + lm[32].y - lm[31].y) / 2;
const NEED = ['nose', 'lSh', 'rSh', 'lHip', 'rHip', 'lAn', 'rAn'];

export function points(lm, aspect) {
  const p = {}; for (const k of JOINTS) p[k] = [(1 - lm[ID[k]].x) * aspect, lm[ID[k]].y, lm[ID[k]].visibility ?? 1];
  return p;
}

// Playing sitting down needs only the head, shoulders and room for the arms.
function framingSeated(p, inside, aspect, two) {
  if (!inside('nose')) return 'Tilt the camera so your face shows';
  if (!inside('lSh') || !inside('rSh')) return 'Show both shoulders';
  const c = mid(p.lSh, p.rSh), T = torso(p);
  if (T > 0.42) return 'Move back a little';
  if (T < 0.11) return 'Come a little closer';
  if (c[1] < T * 0.85) return 'Leave room above your head';
  if (two) return null;
  if (c[0] < T * 1.05) return 'Move to your right'; if (aspect - c[0] < T * 1.05) return 'Move to your left';
  return null;
}
const hipsShow = p => p.lHip[2] > 0.6 && p.rHip[2] > 0.6 && p.lHip[1] < 1 && p.rHip[1] < 1;
// Torso length. A table or chair can hide the hips, so shoulder width stands in for it.
function torso(p) {
  const a = mid(p.lSh, p.rSh), b = mid(p.lHip, p.rHip);
  return hipsShow(p) ? Math.hypot(a[0] - b[0], a[1] - b[1]) : Math.hypot(p.lSh[0] - p.rSh[0], p.lSh[1] - p.rSh[1]) / 0.76;
}

// What the setup screen should tell the player, or null when framing is good.
export function framing(lm, aspect, two = false, seated = false) {
  if (!lm) return 'Step into view';
  const p = points(lm, aspect);
  const inside = k => p[k][2] > 0.5 && p[k][1] > 0.01 && p[k][1] < 0.99 && p[k][0] > 0 && p[k][0] < aspect;
  if (seated) return framingSeated(p, inside, aspect, two);
  if (!inside('nose')) return 'Tilt the camera up, or step back';
  if (!inside('lAn') || !inside('rAn')) return 'Step back until your feet show';
  if (!NEED.every(inside)) return 'Face the camera';
  const h = Math.max(p.lAn[1], p.rAn[1]) - p.nose[1];
  if (h > 0.82) return 'Step back a little for jumping room';
  if (h < 0.3) return 'Come a little closer';
  if (two) return null;
  const x = mid(p.lHip, p.rHip)[0] / aspect;
  if (x < 0.36) return 'Move to your right'; if (x > 0.64) return 'Move to your left';
  return null;
}

export class Calibration {
  constructor() { this.s = []; }
  add(lm, world, aspect) { const p = points(lm, aspect); p.yaw = world ? yawOf(world) : 0; p.fore = lower(lm) / torso(p); this.s.push(p); if (this.s.length > 60) this.s.shift(); }
  reset() { this.s = []; }
  finish(seated = false, column = COLUMN) {
    const med = f => { const v = this.s.map(f).sort((a, b) => a - b); return v[v.length >> 1]; };
    if (seated) { // the floor is worked out from the shoulders
      const T = med(torso); return { seated, T, x: med(p => mid(p.lSh, p.rSh)[0]), floor: med(p => mid(p.lSh, p.rSh)[1]) + 2.65 * T, nose: med(p => p.nose[1]), yaw: med(p => p.yaw) };
    }
    return {
      column, sh: med(p => Math.abs(p.lSh[0] - p.rSh[0])), away: false,
      x: med(p => mid(p.lHip, p.rHip)[0]), floor: med(p => (p.lAn[1] + p.rAn[1]) / 2),
      T: med(p => { const a = mid(p.lSh, p.rSh), b = mid(p.lHip, p.rHip); return Math.hypot(a[0] - b[0], a[1] - b[1]); }),
      nose: med(p => p.nose[1]), yaw: med(p => p.yaw), fore: med(p => p.fore),
    };
  }
}

export function normalise(lm, world, aspect, cal) {
  const p = points(lm, aspect), b = {};
  for (const k of JOINTS) b[k] = [(p[k][0] - cal.x) / cal.T, (cal.floor - p[k][1]) / cal.T, p[k][2]];
  if (cal.seated) {
    const c = mid(b.lSh, b.rSh); cal.x += c[0] * cal.T * 0.02; cal.floor += (2.65 - c[1]) * cal.T * 0.02;
    if (!hipsShow(p)) { b.lHip = [c[0] - 0.24, c[1] - 1, 1]; b.rHip = [c[0] + 0.24, c[1] - 1, 1]; }
    for (const [k, x, y] of [['lKn', -0.3, 0.86], ['rKn', 0.3, 0.86], ['lAn', -0.27, 0], ['rAn', 0.27, 0]]) b[k] = [c[0] + x, y, 1];
    b.yaw = 0; b.stand = b.nose[1]; b.seated = true; return b;
  }
  // Slowly follow the player drifting toward or away from the camera, but not a jump or duck.
  const feet = (b.lAn[1] + b.rAn[1]) / 2;
  if (Math.abs(feet) < 0.12) cal.floor -= feet * cal.T * 0.02;
  const turn = world ? yawOf(world) - (cal.yaw || 0) : 0; b.yaw = Math.atan2(Math.sin(turn), Math.cos(turn));
  b.wide = Math.abs(b.lSh[0] - b.rSh[0]) * cal.T / cal.sh; // 1 square to the camera, 0 side-on
  // Seen from behind, the tracker often mixes up the two legs. Nobody stands cross-legged there, so sort them.
  const c = Math.cos(b.yaw); if (c < -0.3) cal.away = true; else if (c > 0.3) cal.away = false;
  if (cal.away && b.lAn[0] < b.rAn[0]) { [b.lAn, b.rAn] = [b.rAn, b.lAn]; [b.lKn, b.rKn] = [b.rKn, b.lKn]; }
  // fore: above 0 with the right foot in front, below 0 with the left. A tilted camera or floor shifts it, so what
  // the player shows with the feet side by side counts as level.
  const fore = lower(lm) / cal.T - (cal.fore ||= 0);
  if (Math.abs(b.lAn[0] - b.rAn[0]) > 0.4 && Math.abs(fore) < 0.08) cal.fore += fore * 0.01;
  b.fore = cal.away ? 0 : fore;
  toColumns(b, 1 / cal.column);
  b.stand = (cal.floor - cal.nose) / cal.T; // nose height when standing
  return b;
}

// Moves the whole body to its column without stretching it, and places the feet in columns.
export function toColumns(b, k) {
  const c = (b.lHip[0] + b.rHip[0]) / 2, shift = c * (k - 1);
  for (const j of JOINTS) if (j === 'lAn' || j === 'rAn') b[j][0] *= k; else b[j][0] += shift * (j === 'lKn' || j === 'rKn' ? 1.05 : 1);
  return b;
}

// A body from simple controls. Used by the keyboard, the demo and the tests.
export function puppet({ x = 0, jump = 0, duck = 0, yaw = 0, l = null, r = null, lf = [0, 0], rf = [0, 0], bob = 0, turn = 0, fore = 0 } = {}) {
  const d = duck * 0.9 + bob * 0.05, j = jump, c = Math.cos(yaw + turn), q = Math.cos(turn), P = (dx, y) => [x + dx, y, 1];
  const hip = 1.65 - d + j, sh = hip + 1 - duck * 0.15, w = 0.38 * c;
  const L = l || [-0.62 * q, -0.75], R = r || [0.62 * q, -0.75];
  const b = {
    nose: P(-Math.sin(yaw + turn) * 0.12, sh + 0.42), lSh: P(-w, sh), rSh: P(w, sh), lHip: P(-0.24 * q, hip), rHip: P(0.24 * q, hip),
    lWr: P(L[0], sh + L[1]), rWr: P(R[0], sh + R[1]),
    lKn: P((-0.3 - d * 0.35) * q + lf[0] / 2, (hip + j) / 2 + 0.03 + lf[1] * 0.7), rKn: P((0.3 + d * 0.35) * q + rf[0] / 2, (hip + j) / 2 + 0.03 + rf[1] * 0.7),
    lAn: P(-0.27 * q + lf[0], j + lf[1] + fore / 2), rAn: P(0.27 * q + rf[0], j + rf[1] - fore / 2), // as the camera sees it
  };
  const elbow = (s, h, k) => [(s[0] + h[0]) / 2 + k * 0.12, (s[1] + h[1]) / 2 - 0.08, 1];
  b.lEl = elbow(b.lSh, b.lWr, -1); b.rEl = elbow(b.rSh, b.rWr, 1);
  b.yaw = Math.atan2(Math.sin(yaw + turn), Math.cos(yaw + turn)); b.wide = Math.abs(c); b.stand = 3.07; b.fore = fore;
  return b;
}
