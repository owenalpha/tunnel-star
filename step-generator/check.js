/* Checks a finished move list against levels.js. Written separately from generate.js on purpose, and uses only
 * the finished list, so a mistake in the generator is not repeated here. Returns a list of problems. */
(function (root) {
  'use strict';
  const { LEVELS, COMMON: C } = typeof require === 'function' ? require('./levels.js') : root.StepLevels;
  function check(list) {
    const L = LEVELS.find(l => l.id === list.level), out = [], E = 0.002, groups = [];
    for (const m of list.moves) { const g = groups[groups.length - 1]; if (g && g.t === m.t) g.m.push(m); else groups.push({ t: m.t, m: [m] }); }
    const say = (t, what, why) => out.push(t.toFixed(2) + ' s, ' + what + ': ' + why);
    const beatAt = t => { let i = 0; while (i + 1 < list.beats.length && list.beats[i + 1] <= t + E) i++; const a = list.beats[i], b = list.beats[i + 1] || a + 60 / list.bpm; return i + (t - a) / (b - a); };
    const until = g => Math.max(...g.m.map(m => m.t + (m.hold || 0)));
    // When each limb or kind of move was last used, and until when.
    const last = {}, swung = {}, ago = (t, k) => last[k] === undefined ? Infinity : t - last[k] + E;
    let splitAt = -Infinity, depth = {}, col = { L: 0, R: 0 }, turnedAt = null, lastTurn = -Infinity, active = groups.length ? groups[0].t : 0, jumps = 0, hands = [];
    groups.forEach((g, i) => {
      const t = g.t, on = beatAt(t), frac = Math.abs(on - Math.round(on)), p = groups[i - 1];
      const has = k => g.m.some(m => m.type === k), balls = g.m.filter(m => m.hand), feet = g.m.filter(m => m.foot), steps = feet.filter(m => m.type === 'step');
      const turn = steps.some(m => m.turn), pair = steps.length === 2 && steps[0].foot !== steps[1].foot, beat = 60 / list.bpm, away = turnedAt !== null;
      const word = m => m.type !== 'step' ? m.type : turn ? 'turn' : pair ? 'slide' : 'step';
      const name = g.m.map(m => m.foot ? word(m) + ' ' + m.foot : m.type).join(' + ');
      g.word = word; g.combo = g.m.length > (pair ? 2 : 1);
      if (t < C.leadIn - E || t > list.durationSec - C.leadOut + E) say(t, name, 'too close to the start or end');
      if (frac > 0.03 && !(L.halfBeats && Math.abs(frac - 0.5) < 0.03)) say(t, name, 'not on the beat');
      if (g.m.length > (pair ? 2 : 1)) {
        if (frac > 0.03) say(t, name, 'combination off the beat');
        if (!L.combo.high) say(t, name, 'no combinations at this level');
        if (g.m.length - balls.length > (pair ? 2 : 1) || turn || balls.length > 2 || (balls.length === 2 && balls[0].hand === balls[1].hand) || has('twist') || has('duck') || has('grab')) say(t, name, 'moves that do not go together');
      }
      if (p) {
        const gap = t - until(p) + E;
        if (gap < L.minGap) say(t, name, 'only ' + gap.toFixed(2) + ' s after the last move');
        if ((g.combo || p.combo) && gap < L.comboGap) say(t, name, 'too close to a combination');
        for (const q of p.m) if (gap < (L.after[p.word(q)] || 0)) say(t, name, 'no time to recover from ' + p.word(q));
        for (const q of g.m) if (gap < (L.before[word(q)] || 0)) say(t, name, 'no time to get ready');
        if (gap >= L.restFor) active = t;
        if (t - active > L.restEvery + E) say(t, name, 'no rest for ' + (t - active).toFixed(0) + ' s');
      }
      if (groups.filter(q => q.t <= t && q.t > t - C.peakWindow + E).length > L.peak * C.peakWindow) say(t, name, 'too many moves in 8 s');
      for (const m of feet) {
        if (!(word(m) in L.types)) say(t, name, 'move not used at this level');
        if (ago(t, 'foot' + m.foot) < C.sameFoot) say(t, name, 'same foot too soon');
        if (ago(t, 'foot') < L.footGap) say(t, name, 'feet too close together');
        if (ago(t, 'jump') < C.footJump) say(t, name, 'feet not settled');
      }
      if (feet.some(m => m.type === 'lift') && t - splitAt < beat) say(t, name, 'too soon after a split stance');
      // Holds: written against the list, one limb at a time.
      for (const m of g.m) if (m.keep) {
        const e = t + m.keep;
        if (!(list.options || {}).holds) say(t, name, 'hold not asked for');
        if (m.type !== 'step' && m.type !== 'hit' || m.swing || m.turn || m.depth || m.height === 'low' || m.facing === 'back') say(t, name, 'this move cannot be held');
        if (L.id < 3 && list.moves.some(o => o.t > t + E && o.t < t + beat * 0.95 && (m.hand ? o.hand : o.foot))) say(t, name, 'no time to notice the hold');
        if (m.keep < C.holdLeast - 0.03 || m.keep > L.holdMost * 1.05 || m.height === 'high' && m.keep > C.holdHigh + E) say(t, name, 'hold of a wrong length');
        const off = beatAt(e); if (Math.abs(off - Math.round(off)) > 0.03) say(t, name, 'hold does not end on a beat');
        if (e > list.durationSec - C.leadOut + E) say(t, name, 'hold runs too close to the end');
        if ((list.options || {}).noCombos && list.moves.some(o => o.t > t + E && o.t < e - E)) say(t, name, 'no combinations wanted, but moves come during a hold');
        const at = { ...col }; for (const o of steps) at[o.foot] = o.lane; const mid = at.L + at.R;
        for (const o of list.moves) if (o.t > t + E && o.t < e + C.afterHold - E) {
          if (m.hand && o.hand === m.hand || m.foot && o.foot === m.foot) say(o.t, o.type, 'that hand or foot is being held');
          if (o.both || !(o.hand || o.foot) || o.type === 'lift') say(o.t, o.type, 'moves the whole body during a hold');
          if (o.type === 'step') { at[o.foot] = o.lane; if (m.hand && Math.abs(at.L + at.R - mid) > 1) say(o.t, o.type, 'walks away from a held hand'); }
        }
      }
      if (away && !turn) say(t, name, 'asked for while facing away');
      if (feet.length === 2 && !pair) say(t, name, 'moves that do not go together');
      if (steps.length) {
        const to = { ...col }; for (const m of steps) { to[m.foot] = m.lane; if (![-1, 0, 1].includes(m.lane)) say(t, name, 'foot cannot reach that column'); }
        const split = steps.some(m => m.depth), same = to.L === col.L && to.R === col.R && !steps.some(m => m.depth && m.depth !== depth[m.foot]), back = to.L > to.R;
        if (same && (pair || L.id < 3)) say(t, name, 'feet are already there');
        if (split && (!pair || to.L !== to.R || steps[0].depth === steps[1].depth)) say(t, name, 'one foot forward and one back needs both feet in one column');
        if (split && !(list.options || {}).splits) say(t, name, 'split stance not asked for');
        if (t - splitAt + E < C.afterSplit || (steps.length === 1 && same && t - splitAt < beat)) say(t, name, 'too soon after a split stance');
        for (const m of steps) depth[m.foot] = m.depth || null; if (split) splitAt = t;
        if (back !== (away !== turn)) say(t, name, 'feet cross without a turn');
        if (steps.some(m => m.facing !== (back ? 'back' : 'front'))) say(t, name, 'facing is wrong');
        if (!L.wideStep && (Math.abs(to.L - to.R) > 1 || steps.some(m => Math.abs(m.lane - col[m.foot]) > 1))) say(t, name, 'too wide for this level');
        if (ago(t, 'foot') < Math.abs(to.L + to.R - col.L - col.R) / 2 * L.stepTime) say(t, name, 'no time to cross');
        if (turn) {
          const next = groups[i + 1];
          if (!pair) say(t, name, 'a turn needs both feet');
          if (p && t - until(p) < beat * 0.94 || next && next.t - t < beat * 0.94) say(t, name, 'no clear beat around a turn');
          if (away && t - turnedAt > (C.turnBeats + 0.2) * beat) say(t, name, 'facing away too long');
          if (!away && t - lastTurn < L.turnGap - E) say(t, name, 'turns too close');
          if (!away && (t < C.warmUp || t > list.durationSec - C.coolDown + E)) say(t, name, 'turn in warm-up or cool-down');
          if (!away) lastTurn = t; turnedAt = away ? null : t;
        }
        col = to;
      }
      for (const m of g.m) if (!m.foot) {
        if (!(m.type in L.types)) say(t, name, 'move not used at this level');
        if (m.type === 'jump') {
          if (ago(t, 'jump') < L.jumpEvery) say(t, name, 'jumps too close');
          if (ago(t, 'foot') < C.footJump) say(t, name, 'feet not settled');
          if (t < C.warmUp || t > list.durationSec - C.coolDown + E) say(t, name, 'jump in warm-up or cool-down');
          jumps++;
        }
        if (m.type === 'jump' && ago(t, 'duck') < C.jumpDuck || m.type === 'duck' && ago(t, 'jump') < C.jumpDuck) say(t, name, 'jump and duck too close');
        if (m.hand) {
          if (ago(t, 'hand' + m.hand) < (m.swing || swung[m.hand] !== undefined && Math.abs(swung[m.hand] - (last['hand' + m.hand] || 0)) < E ? C.sameHandSwing : C.sameHand)) say(t, name, 'same hand too soon');
          if (ago(t, 'grab' + m.hand) < C.afterGrab) say(t, name, 'same hand still holding');
          if (m.swing) {
            const before = swung[m.hand]; swung[m.hand] = t;
            if (before !== undefined && t - before < L.swingTime - E) say(t, name, 'swings too fast');
            if (m.height === 'low' && m.lane === (m.hand === 'L' ? -1 : 1)) say(t, name, 'low ball on its own side');
            if (!L.swingEvery) say(t, name, 'no swings at this level');
          } else if (m.height === 'low') say(t, name, 'low ball outside a swing');
          if (!L.crossBody && !m.swing && m.lane !== (m.hand === 'L' ? -1 : 1)) say(t, name, 'reaches across the body');
          if (!L.highBalls && m.height === 'high') say(t, name, 'ball too high for this level');
        }
      }
      if (balls.length === 1 && balls[0].swing) hands = []; else if (balls.length === 1) { hands.push(balls[0].hand); if (hands.length > L.sameHandRun && hands.slice(-L.sameHandRun - 1).every(h => h === hands[hands.length - 1])) say(t, name, 'same hand too many times'); } else if (balls.length) hands = [];
      for (const m of g.m) { const e = t + (m.hold || 0); if (m.foot) last.foot = last['foot' + m.foot] = e; else last[m.type] = e; if (m.hand) last['hand' + m.hand] = e; if (m.type === 'grab') last['grab' + m.hand] = e; }
    });
    // The player's choices: nothing they ruled out, and twists and ducks early on where the level has them.
    const o = list.options || {}, has = k => list.moves.some(m => m.type === k);
    if (o.use === 'arms' && list.moves.some(m => !m.hand)) out.push('arms only, but other moves used');
    if (o.use === 'feet' && list.moves.some(m => m.hand || m.type === 'twist' || m.type === 'duck')) out.push('feet only, but other moves used');
    if (o.noJumps && has('jump')) out.push('no jumps wanted, but jumps used');
    if (o.noTwists && list.moves.some(m => m.type === 'twist')) out.push('no twists wanted, but twists used');
    if (o.noCombos && (list.moves.some(m => m.both || m.turn) || list.moves.some((m, i, all) => i && m.t - all[i - 1].t < 0.02))) out.push('no combinations wanted, but moves come together');
    if (o.noLifts && list.moves.some(m => m.type === 'lift')) out.push('no lifts wanted, but lifts used');
    if ((o.noJumps || o.noTurns) && list.moves.some(m => m.turn)) out.push('no turns wanted, but turns used');
    if (o.noJumps && list.moves.some(m => m.both)) out.push('no jumps wanted, but slides used');
    if (o.noDucks && has('duck')) out.push('no ducks wanted, but ducks used');
    for (const k of ['twist', 'duck']) if (L.id > 2 && list.footwork !== 'jumpy' && !(list.footwork === 'mixed' && (o.noTwists || o.holds)) && k in L.types && list.durationSec > 80 && (o.use || 'all') === 'all' && !(k === 'duck' && o.noDucks) && !(k === 'twist' && o.noTwists) && list.moves.filter(m => m.type === k && m.t < 60).length < (list.footwork === 'mixed' || o.noTwists || o.holds ? 1 : 2)) out.push('too few of ' + k + ' in the first minute');
    if (turnedAt !== null) out.push('ends facing away');
    if (jumps > L.jumpsPerSong) out.push('too many jumps: ' + jumps);
    return out;
  }
  const api = { check };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StepCheck = api;
})(typeof self !== 'undefined' ? self : this);
