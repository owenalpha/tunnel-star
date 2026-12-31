// Does a song keep its speed? Music that was not made on a computer can drift. The game follows small changes, but with bigger ones the moves slip off the beat.
const SPAN = 12; // beats per measurement
export function drift(analysis) { // the slowest and fastest stretch in beats a minute, how far they are apart, and whether that is too much
  const b = analysis?.beats || [], v = []; for (let i = 2; i + SPAN < b.length - 2; i += 3) v.push(60 * SPAN / (b[i + SPAN] - b[i]));
  if (v.length < 4) return null; v.sort((p, q) => p - q);
  const low = v[Math.floor(v.length * 0.05)], high = v[Math.ceil(v.length * 0.95) - 1], share = high / low - 1;
  return { low: Math.round(low), high: Math.round(high), share, much: share > 0.065 }; // GUESS: a drift of 3 percent each way was followed well, 6 percent was not
}
