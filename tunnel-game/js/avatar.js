// The players' figures. Every look is the same thin see-through body with its own head, ears or tail,
// so none of them hides more of the tunnel than another. Seen from behind, except after a turn.
export const KINDS = { classic: 'Classic', robot: 'Robot', cat: 'Cat', bunny: 'Bunny', penguin: 'Penguin', axolotl: 'Axolotl', dino: 'Dino', astronaut: 'Astronaut', fox: 'Fox', frog: 'Frog', panda: 'Panda', shark: 'Shark', unicorn: 'Unicorn', dragon: 'Dragon' };
const RAINBOW = ['#d3222e', '#c65a00', '#8a7400', '#0d7a3a', '#1b56c4', '#7a21b8'];
export const COLOURS = { indigo: '#2b2f9e', berry: '#8c1f6e', forest: '#1a6b34', rust: '#a8380f', ocean: '#0a5f86', night: '#1d2a33', gold: '#a87400', violet: '#6a1fb0', crimson: '#b3122e', jade: '#00796b', rainbow: `linear-gradient(${RAINBOW})` };
export const cleanLook = (o, i = 0) => ({ kind: KINDS[o?.kind] ? o.kind : 'classic', colour: COLOURS[o?.colour] ? o.colour : i ? 'berry' : 'indigo' });

const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
// Draws the figure in solid colours. The caller makes it see-through as a whole.
// P: joint name to picture position. s: size of one torso length. face: the player has turned round.
export function figure(g, P, s, look, { face = false, seated = false } = {}) {
  let c = COLOURS[look.colour]; if (look.colour === 'rainbow') { const y = P('nose')[1]; c = g.createLinearGradient(0, y - 0.3 * s, 0, y + 2.7 * s); RAINBOW.forEach((q, i) => c.addColorStop(i / 5, q)); }
  const k = look.kind, line = (w, ...paths) => {
    g.beginPath(); for (const q of paths) q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
    g.lineCap = g.lineJoin = k === 'robot' ? 'square' : 'round'; if (k === 'robot') g.lineJoin = 'bevel';
    for (const [e, col] of [[w + 0.08, '#fff'], [w, c]]) { g.lineWidth = e * s; g.strokeStyle = col; g.stroke(); }
  };
  const shape = (fill, draw) => { g.beginPath(); draw(); g.lineJoin = 'round'; g.lineWidth = 0.08 * s; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = fill; g.fill(); };
  const n = P('nose'), sh = mid(P('lSh'), P('rSh')), hip = mid(P('lHip'), P('rHip')), hx = n[0], hy = n[1] - 0.08 * s, r = 0.27 * s, at = (x, y) => [hx + x * s, hy + y * s];
  if (k === 'axolotl') shape(c, () => { g.moveTo(hip[0] - 0.1 * s, hip[1]); g.quadraticCurveTo(hip[0] + 0.1 * s, hip[1] + 0.5 * s, hip[0] + 0.86 * s, hip[1] + 0.12 * s); g.quadraticCurveTo(hip[0] + 0.55 * s, hip[1] - 0.06 * s, hip[0] + 0.12 * s, hip[1] - 0.06 * s); g.closePath(); });
  const tail = k === 'cat' ? () => { g.beginPath(); g.moveTo(hip[0], hip[1] - 0.02 * s); g.bezierCurveTo(hip[0] + 0.55 * s, hip[1] + 0.3 * s, hip[0] + 0.3 * s, hip[1] - 0.4 * s, hip[0] + 0.62 * s, hip[1] - 0.42 * s); }
    : k === 'dino' ? () => { g.beginPath(); g.moveTo(hip[0] - 0.13 * s, hip[1]); g.quadraticCurveTo(hip[0] + 0.1 * s, hip[1] + 0.5 * s, hip[0] + 0.9 * s, hip[1] + 0.42 * s); g.quadraticCurveTo(hip[0] + 0.4 * s, hip[1] + 0.24 * s, hip[0] + 0.13 * s, hip[1]); g.closePath(); } : null;
  if (tail && k === 'cat') { tail(); g.lineCap = 'round'; for (const [w, col] of [[0.17, '#fff'], [0.1, c]]) { g.lineWidth = w * s; g.strokeStyle = col; g.stroke(); } }
  if (tail && k === 'dino') { tail(); g.lineJoin = 'round'; g.lineWidth = 0.08 * s; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = c; g.fill(); }
  if (k === 'fox') { shape(c, () => { g.moveTo(...hip); g.quadraticCurveTo(hip[0] + 0.3 * s, hip[1] + 0.45 * s, hip[0] + 0.75 * s, hip[1] - 0.05 * s); g.quadraticCurveTo(hip[0] + 0.45 * s, hip[1] - 0.2 * s, hip[0], hip[1] - 0.1 * s); }); g.beginPath(); g.arc(hip[0] + 0.66 * s, hip[1] + 0.02 * s, 0.1 * s, 0, 7); g.fillStyle = '#fff'; g.fill(); }
  if (k === 'shark') shape(c, () => { g.moveTo(...hip); g.quadraticCurveTo(hip[0] + 0.35 * s, hip[1] + 0.3 * s, hip[0] + 0.6 * s, hip[1] - 0.15 * s); g.lineTo(hip[0] + 0.62 * s, hip[1] + 0.12 * s); g.lineTo(hip[0] + 0.78 * s, hip[1] + 0.42 * s); g.quadraticCurveTo(hip[0] + 0.3 * s, hip[1] + 0.55 * s, hip[0] - 0.1 * s, hip[1]); });
  if (k === 'dragon') { shape(c, () => { g.moveTo(hip[0] - 0.12 * s, hip[1]); g.quadraticCurveTo(hip[0] + 0.2 * s, hip[1] + 0.55 * s, hip[0] + 0.85 * s, hip[1] + 0.2 * s); g.quadraticCurveTo(hip[0] + 0.3 * s, hip[1] + 0.25 * s, hip[0] + 0.12 * s, hip[1]); }); for (const m of [-1, 1]) shape('#ffcf1f', () => { const y = sh[1] + 0.2 * s, x = sh[0]; g.moveTo(x, y); g.lineTo(x + m * 0.62 * s, y - 0.34 * s); g.lineTo(x + m * 0.55 * s, y + 0.02 * s); g.lineTo(x + m * 0.36 * s, y + 0.02 * s); g.lineTo(x + m * 0.3 * s, y + 0.24 * s); g.closePath(); }); }
  if (k === 'unicorn') ['#ff6f91', '#ffcf1f', '#4ec9ff'].forEach((q, i) => { g.beginPath(); g.moveTo(...hip); g.quadraticCurveTo(hip[0] + (0.5 - i * 0.12) * s, hip[1] - (0.1 - i * 0.1) * s, hip[0] + (0.5 - i * 0.14) * s, hip[1] + 0.55 * s); g.lineCap = 'round'; g.lineWidth = 0.1 * s; g.strokeStyle = q; g.stroke(); });
  const legs = seated ? ['lHip', 'rHip'] : ['lAn', 'lKn', 'lHip', 'rHip', 'rKn', 'rAn'];
  line(0.18, ['lWr', 'lEl', 'lSh', 'rSh', 'rEl', 'rWr'].map(P), legs.map(P), [sh, hip]);
  if (k === 'penguin') { // a slim oval body, with a white front that shows after a turn
    const m = mid(sh, hip), L = Math.hypot(sh[0] - hip[0], sh[1] - hip[1]) * 0.6, a = Math.atan2(hip[0] - sh[0], hip[1] - sh[1]);
    shape(c, () => g.ellipse(m[0], m[1], 0.25 * s, L, -a, 0, 7)); if (face) { g.beginPath(); g.ellipse(m[0], m[1] + 0.05 * s, 0.16 * s, L * 0.8, -a, 0, 7); g.fillStyle = '#fff'; g.fill(); }
  }
  if (k === 'astronaut' && !face) shape(c, () => g.roundRect(sh[0] - 0.24 * s, sh[1] + 0.06 * s, 0.48 * s, 0.56 * s, 0.1 * s));
  if (k === 'bunny' && !face) shape('#fff', () => g.arc(hip[0], hip[1] + 0.04 * s, 0.13 * s, 0, 7));
  if (k === 'dino' && !face) for (const f of [0.12, 0.42, 0.72]) { const x = sh[0] + (hip[0] - sh[0]) * f, y = sh[1] + (hip[1] - sh[1]) * f; g.fillStyle = '#ffcf1f'; g.beginPath(); g.moveTo(x, y - 0.13 * s); g.lineTo(x + 0.13 * s, y + 0.1 * s); g.lineTo(x - 0.13 * s, y + 0.1 * s); g.closePath(); g.fill(); }
  const tri = (a, b, d) => () => { g.moveTo(...at(...a)); g.lineTo(...at(...b)); g.lineTo(...at(...d)); g.closePath(); };
  if (k === 'cat') for (const m of [-1, 1]) shape(c, tri([m * 0.27, -0.06], [m * 0.25, -0.42], [m * 0.02, -0.24]));
  if (k === 'bunny') for (const m of [-1, 1]) shape(c, () => g.ellipse(...at(m * 0.14, -0.44), 0.08 * s, 0.27 * s, m * 0.16, 0, 7));
  if (k === 'dino') for (const m of [-0.2, 0, 0.2]) { g.fillStyle = '#ffcf1f'; g.beginPath(); tri([m - 0.1, -0.2 + Math.abs(m) * 0.35], [m, -0.42 + Math.abs(m) * 0.5], [m + 0.1, -0.2 + Math.abs(m) * 0.35])(); g.fill(); }
  if (k === 'axolotl') for (const m of [-1, 1]) for (const [y, dx, dy] of [[-0.12, 0.22, -0.2], [0, 0.29, -0.04], [0.11, 0.24, 0.12]]) { // feathery gills
    g.beginPath(); g.moveTo(...at(m * 0.24, y)); g.lineTo(...at(m * (0.24 + dx), y + dy)); g.lineCap = 'round'; for (const [w, col] of [[0.16, '#fff'], [0.1, '#ff6f91']]) { g.lineWidth = w * s; g.strokeStyle = col; g.stroke(); }
  }
  if (k === 'penguin') for (const m of [-1, 1]) { g.beginPath(); g.moveTo(...at(m * 0.16, -0.16)); g.quadraticCurveTo(...at(m * 0.34, -0.22), ...at(m * 0.44, -0.04)); g.lineCap = 'round'; for (const [w, col] of [[0.13, '#fff'], [0.075, '#ffcf1f']]) { g.lineWidth = w * s; g.strokeStyle = col; g.stroke(); } } // yellow crests
  if (k === 'fox') for (const m of [-1, 1]) { shape(c, tri([m * 0.27, 0.02], [m * 0.34, -0.46], [m * 0.02, -0.22])); g.fillStyle = '#fff'; g.beginPath(); tri([m * 0.31, -0.3], [m * 0.34, -0.46], [m * 0.21, -0.36])(); g.fill(); }
  if (k === 'frog') for (const m of [-1, 1]) shape(c, () => g.arc(...at(m * 0.17, -0.24), 0.13 * s, 0, 7));
  if (k === 'panda') for (const m of [-1, 1]) shape(c, () => g.arc(...at(m * 0.22, -0.22), 0.12 * s, 0, 7));
  if (k === 'shark') shape(c, tri([-0.14, -0.2], [0.16, -0.58], [0.16, -0.18]));
  if (k === 'dragon') for (const m of [-1, 1]) shape('#ffcf1f', () => { g.moveTo(...at(m * 0.06, -0.22)); g.quadraticCurveTo(...at(m * 0.12, -0.42), ...at(m * 0.32, -0.5)); g.quadraticCurveTo(...at(m * 0.28, -0.3), ...at(m * 0.22, -0.14)); });
  if (k === 'unicorn') { for (const m of [-1, 1]) shape(c, tri([m * 0.27, -0.06], [m * 0.27, -0.36], [m * 0.1, -0.22])); shape('#ffcf1f', tri([-0.07, -0.22], [0, -0.66], [0.07, -0.22])); }
  if (k === 'panda') { shape('#fff', () => g.arc(hx, hy, r, 0, 7)); g.beginPath(); g.arc(hx, hy, r, 0, 7); g.lineWidth = 0.05 * s; g.strokeStyle = c; g.stroke(); }
  else if (k === 'frog') shape(c, () => g.ellipse(hx, hy, r * 1.15, r * 0.92, 0, 0, 7));
  else if (k === 'axolotl') shape(c, () => g.ellipse(hx, hy, r * 1.18, r * 0.9, 0, 0, 7));
  else if (k === 'robot') { line(0.06, [at(0, -0.24), at(0, -0.42)]); shape('#ffcf1f', () => g.arc(...at(0, -0.46), 0.07 * s, 0, 7)); shape(c, () => g.rect(hx - r, hy - r * 0.9, r * 2, r * 1.8)); }
  else if (k === 'astronaut') { shape('#fff', () => g.arc(hx, hy, r * 1.22, 0, 7)); g.beginPath(); g.arc(hx, hy, r * 0.92, 0, 7); g.fillStyle = c; g.fill(); }
  else shape(c, () => g.arc(hx, hy, r, 0, 7));
  if (k === 'unicorn' && !face) ['#ff6f91', '#ffcf1f', '#4ec9ff'].forEach((q, i) => { g.beginPath(); g.arc(...at(0, -0.12 + i * 0.13), 0.075 * s, 0, 7); g.fillStyle = q; g.fill(); }); // mane
  if (face && k === 'panda') { g.fillStyle = c; for (const m of [-1, 1]) { g.beginPath(); g.ellipse(...at(m * 0.11, -0.02), 0.07 * s, 0.09 * s, m * 0.5, 0, 7); g.fill(); } g.beginPath(); g.arc(...at(0, 0.1), 0.04 * s, 0, 7); g.fill(); g.fillStyle = '#fff'; for (const m of [-1, 1]) { g.beginPath(); g.arc(...at(m * 0.1, -0.03), 0.028 * s, 0, 7); g.fill(); } }
  else if (face && k === 'frog') { for (const m of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(...at(m * 0.17, -0.25), 0.085 * s, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(...at(m * 0.17, -0.24), 0.04 * s, 0, 7); g.fill(); } g.beginPath(); g.arc(hx, hy - 0.02 * s, 0.18 * s, 0.4, Math.PI - 0.4); g.lineWidth = 0.04 * s; g.strokeStyle = '#fff'; g.stroke(); }
  else if (face && k === 'penguin') { g.fillStyle = '#fff'; for (const m of [-1, 1]) { g.beginPath(); g.ellipse(...at(m * 0.09, 0.02), 0.11 * s, 0.15 * s, 0, 0, 7); g.fill(); } g.fillStyle = c; for (const m of [-1, 1]) { g.beginPath(); g.arc(...at(m * 0.1, -0.02), 0.04 * s, 0, 7); g.fill(); } g.beginPath(); g.moveTo(...at(-0.08, 0.05)); g.lineTo(...at(0.08, 0.05)); g.lineTo(...at(0, 0.17)); g.closePath(); g.fillStyle = '#ff8a1f'; g.fill(); }
  else if (face) { g.fillStyle = '#fff'; for (const m of [-1, 1]) { g.beginPath(); k === 'robot' ? g.rect(hx + m * 0.11 * s - 0.05 * s, hy - 0.08 * s, 0.1 * s, 0.1 * s) : g.arc(hx + m * 0.1 * s, hy - 0.03 * s, 0.045 * s, 0, 7); g.fill(); } g.beginPath(); g.arc(hx, hy + 0.04 * s, 0.09 * s, 0.35, Math.PI - 0.35); g.lineWidth = 0.035 * s; g.strokeStyle = '#fff'; g.stroke(); }
}
