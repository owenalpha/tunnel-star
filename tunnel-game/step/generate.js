/* Turns a song analysis into a timed move list for one level. No dependencies; same song, level and seed
 * always give the same list. A move is only placed if every limit in levels.js allows it. */
(function (root) {
  'use strict';
  const { LEVELS, COMMON, kind } = typeof require === 'function' ? require('./levels.js') : root.StepLevels;

  function random(seed) {
    let h = 2166136261;
    for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const end = m => m.t + (m.hold || 0);
  const lastOf = (list, f) => { for (let i = list.length - 1; i >= 0; i--) if (f(list[i])) return list[i]; return null; };
  const isBall = m => m.type === 'hit' || m.type === 'grab';
  const isCombo = parts => parts.length > (parts[0].both ? 2 : 1); // two feet landing together are one move
  // The kinds of combination a player should meet: two feet, two hands, a foot with a hand, two feet with a hand, a jump with a hand.
  const comboKind = p => !isCombo(p) ? (kind(p[0]) === 'slide' ? 'feet' : null) : isBall(p[0]) ? 'hands' : p[0].type === 'jump' ? 'jump and hand' : p[0].both ? 'feet and hand' : 'foot and hand';
  const isFoot = m => !!m.foot;
  // The column each foot stands in. Both start in the middle, and a foot stays where its last step put it.
  const stance = done => { const col = f => { const s = lastOf(done, d => d.type === 'step' && d.foot === f); return s ? s.lane : 0; }; return { L: col('L'), R: col('R') }; };
  const depthOf = (done, f) => { const s = lastOf(done, d => d.type === 'step' && d.foot === f); return s && s.depth || null; };
  const crosses = m => isBall(m) && !m.swing && (m.hand === 'L' ? m.lane === 1 : m.lane === -1);

  // Can this moment (one move, or several together) follow the ones already placed?
  // `moments` holds arrays of moves, `done` the same moves in one flat list. `pos` is the position in beats.
  function allowed(L, moments, done, parts, song) {
    const C = COMMON, t = parts[0].t, last = Math.max(...parts.map(end)), prev = moments[moments.length - 1];
    if (t < C.leadIn || last > song.durationSec - C.leadOut) return false;
    if (prev) {
      const gap = t - Math.max(...prev.map(end));
      if (gap < L.minGap || (isCombo(parts) || isCombo(prev)) && gap < L.comboGap) return false;
      if (prev.some(p => gap < (L.after[kind(p)] || 0)) || parts.some(m => gap < (L.before[kind(m)] || 0))) return false;
      let first = moments.length - 1; // start of the current run of activity
      while (first > 0 && moments[first][0].t - Math.max(...moments[first - 1].map(end)) < L.restFor) first--;
      if (gap < L.restFor && last - moments[first][0].t > L.restEvery) return false;
      let recent = 1; for (let i = moments.length - 1; i >= 0 && moments[i][0].t > t - C.peakWindow; i--) recent++;
      if (recent > L.peak * C.peakWindow) return false;
    }
    return fitsHolds(L, done, parts, song) && fitsFeet(L, done, parts, song) && parts.every(m => fits(L, done, m, song));
  }

  // While a hand or foot is held in place, it gets nothing else, and nothing moves the whole body.
  function fitsHolds(L, done, parts, song) {
    const t = parts[0].t, body = parts.some(m => m.both || m.type === 'lift' || !(m.hand || m.foot));
    for (let i = done.length - 1; i >= 0 && done[i].t > t - 6; i--) {
      const h = done[i]; if (!h.keep || t >= h.t + h.keep + COMMON.afterHold - 0.001) continue;
      if (body || (L.single && t < h.t + h.keep + L.minGap - 0.001) || parts.some(m => h.hand ? m.hand === h.hand : m.foot === h.foot)) return false;
      if (L.id < 3 && t < h.t + 63 / song.bpm && parts.some(m => h.hand ? m.hand : m.foot)) return false; // time to notice the hold
      if (h.hand) { // a held hand reaches from where the body was
        const was = stance(done.filter(d => d.t <= h.t)), now = stance(done.concat(parts)); if (Math.abs(was.L + was.R - now.L - now.R) > 1) return false;
      }
    }
    return true;
  }

  function fitsFeet(L, done, parts, song) {
    const steps = parts.filter(m => m.type === 'step'); if (!steps.length) return true;
    const was = stance(done), now = Object.assign({}, was), t = parts[0].t, beat = 60 / song.bpm, turning = steps[0].turn;
    for (const m of steps) now[m.foot] = m.lane;
    const still = now.L === was.L && now.R === was.R && !steps.some(m => m.depth && depthOf(done, m.foot) !== m.depth), away = s => s.L > s.R;
    if (still && (steps.length > 1 || L.id < 3)) return false;           // a stamp on the spot is hard for the camera to see
    if (!!turning !== (away(now) !== away(was))) return false;
    if (!L.wideStep && (Math.abs(now.L - now.R) > 1 || steps.some(m => Math.abs(m.lane - was[m.foot]) > 1))) return false;
    const last = lastOf(done, isFoot), since = last ? t - last.t : Infinity;
    if (since < Math.abs(now.L + now.R - was.L - was.R) / 2 * L.stepTime) return false;
    if (last && last.depth && (since < COMMON.afterSplit || (steps.length === 1 && still && since < beat * 1.05))) return false;
    if (turning) {
      const p = done[done.length - 1]; // the screen is hard to see around a turn, so leave a full beat
      if (p && t - end(p) < beat - 0.02) return false;
      const lastTurn = lastOf(done, d => d.turn && d.facing === 'back');
      if (away(now) && lastTurn && t - lastTurn.t < L.turnGap) return false;
      if (away(now) && (t < COMMON.warmUp || t > song.durationSec - COMMON.coolDown)) return false;
    }
    return true;
  }

  function fits(L, done, m, song) {
    const C = COMMON, since = f => { const d = lastOf(done, f); return d ? m.t - end(d) : Infinity; };
    if (isFoot(m) && (since(d => d.foot === m.foot) < Math.max(C.sameFoot, L.footGap) || since(isFoot) < L.footGap || since(d => d.type === 'jump') < C.footJump)) return false;
    if (m.type === 'lift') { const f = lastOf(done, isFoot); if (f && f.depth && m.t - f.t < 63 / song.bpm) return false; } // not straight after a split stance
    if (m.type === 'jump') {
      if (m.t < C.warmUp || m.t > song.durationSec - C.coolDown) return false;
      const used = done.filter(d => d.type === 'jump').length;
      if (since(d => d.type === 'jump') < L.jumpEvery || since(d => d.type === 'duck') < C.jumpDuck || since(isFoot) < C.footJump) return false;
      if (used >= L.jumpsPerSong || used >= 3 + L.jumpsPerSong * m.t / song.durationSec) return false; // spread over the song
    }
    if (m.type === 'duck' && since(d => d.type === 'jump') < C.jumpDuck) return false;
    if (isBall(m)) {
      if (since(d => d.hand === m.hand) < C.sameHand || since(d => d.hand === m.hand && (d.swing || m.swing)) < C.sameHandSwing || since(d => d.hand === m.hand && d.type === 'grab') < C.afterGrab) return false;
      const balls = done.filter(isBall);
      if (!m.swing && balls.length >= L.sameHandRun && balls.slice(-L.sameHandRun).every(d => d.hand === m.hand && !d.swing)) return false;
      if (crosses(m) && (!L.crossBody || (done.length && m.t - end(done[done.length - 1]) < 0.3))) return false;
    }
    return true;
  }

  // Every moment a level can use, given the columns the feet are in: single moves first, then combinations.
  function options(L, feet) {
    const single = [], both = [], walk = [], pairs = [];
    for (const type of Object.keys(L.types)) {
      if (type === 'step') { for (const foot of ['L', 'R']) for (const lane of [-1, 0, 1]) if (foot === 'L' ? lane <= feet.R : lane >= feet.L) walk.push([{ type, foot, lane, facing: 'front' }]); }
      else if (type === 'slide') { for (const l of [-1, 0, 1]) for (let r = l; r <= 1; r++) if (l !== feet.L || r !== feet.R || (L.splits && l === r)) {
        // Both feet in one column stand one ahead of the other, if the game can show and judge it.
        if (L.splits && l === r) for (const [a, b] of [['front', 'back'], ['back', 'front']]) { const p = pair(l, r, { facing: 'front' }); p[0].depth = a; p[1].depth = b; pairs.push(p); }
        else pairs.push(pair(l, r, { facing: 'front' }));
      } }
      else if (type === 'lift') walk.push([{ type, foot: 'L' }], [{ type, foot: 'R' }]);
      else if (type === 'hit' || type === 'grab') {
        for (const hand of ['L', 'R']) for (const height of L.highBalls ? ['mid', 'high'] : ['mid']) for (const side of L.crossBody && type === 'hit' ? [-1, 1] : [hand === 'L' ? -1 : 1]) single.push([{ type, lane: side, hand, height }]);
      } else if (type === 'twist') for (const dir of ['L', 'R']) single.push([{ type, dir }]);
      else if (type === 'duck') single.push([{ type, hold: L.duckHold }]);
      else if (type !== 'turn') single.push([{ type }]);
    }
    single.push(...walk, ...pairs);
    // Hands go with a jump, a step to another lane, a foot step or a knee lift, or both hands go together.
    const hit = (hand, height) => ({ type: 'hit', lane: hand === 'L' ? -1 : 1, hand, height });
    for (const h of L.highBalls ? ['mid', 'high'] : ['mid']) {
      const L1 = hit('L', h), R1 = hit('R', h);
      both.push([L1, R1]);
      if (h === 'high') both.push([{ type: 'jump' }, L1], [{ type: 'jump' }, R1], [{ type: 'jump' }, L1, R1]);
      for (const p of pairs) { const way = p[0].lane + p[1].lane - feet.L - feet.R; if (way) both.push([...p, way < 0 ? L1 : R1]); if (L.id > 3) both.push([...p, L1, R1]); }
      for (const [f] of walk) { both.push([f, f.foot === 'L' ? R1 : L1]); if (L.id > 3) both.push([f, L1, R1]); } // opposite hand helps balance
    }
    return { single, both: L.single ? [] : both.filter(o => o.every(m => kind(m) in L.types)) };
  }

  const pair = (l, r, extra) => [['L', l], ['R', r]].map(([foot, lane]) => Object.assign({ type: 'step', foot, lane, both: true }, extra));
  // Ways to turn away (the left foot lands to the right of the right foot), and ways to face the screen again.
  const turnsAway = feet => [[0, -1], [1, 0]].filter(([l, r]) => l !== feet.L || r !== feet.R)
    .flatMap(([l, r]) => { const move = l + r - feet.L - feet.R; return (move ? [move > 0 ? 'R' : 'L'] : ['L', 'R']).map(turn => pair(l, r, { turn, facing: 'back' })); });
  const turnsBack = (feet, turn) => [[-1, 0], [0, 1]].filter(([l, r]) => l !== feet.L && r !== feet.R).map(([l, r]) => pair(l, r, { turn, facing: 'front' }));

  // Will a hand or a foot be free for the next moment, `next` seconds from now, if these moves are chosen?
  function leavesRoom(L, done, parts, next) {
    if (isCombo(parts) && next < L.comboGap || parts.some(m => next - (m.hold || 0) < Math.max(L.minGap, L.after[kind(m)] || 0))) return false;
    const t = parts[0].t + next, busy = (f, need) => { const m = lastOf(parts, f) || lastOf(done, f); return !!m && t - end(m) < need; };
    if (['L', 'R'].some(h => !busy(m => m.hand === h, COMMON.sameHand))) return true;
    if (busy(isFoot, L.footGap) || busy(m => m.type === 'jump', COMMON.footJump)) return false;
    return ['L', 'R'].some(f => !busy(m => m.foot === f, Math.max(COMMON.sameFoot, L.footGap)));
  }

  function weight(L, done, parts, slot, energy, sizes, hop) {
    const m = parts[0], k = kind(m);
    if (hop && !slot.half) return hopWeight(L, done, parts, sizes[k], slot);
    let w = L.types[k] / sizes[k];
    // Lean towards whichever kinds of move this song has had too few of so far.
    const total = Object.values(L.types).reduce((a, b) => a + b, 0), due = (done.length + 4) * L.types[k] / total;
    w *= Math.min(3, Math.max(0.3, Math.pow(due / (done.filter(d => kind(d) === k && !(d.both && d.foot === 'R')).length + 0.5), 1.5)));
    if (m.depth) w *= COMMON.split;
    if (slot.half) w *= m.type === 'step' && !m.both ? 6 : m.type === 'hit' ? 1.5 : 0.1; // off-beats go to one foot, sometimes one hand
    // Feet play the tune; hands fill in where the tune is quiet.
    w *= Math.exp((isFoot(m) ? 4 : -2.5) * L.tune * slot.heard);
    if (!leavesRoom(L, done, parts, slot.next)) w *= m.type === 'jump' || m.type === 'duck' || m.type === 'twist' ? 0.5 : 0.12;
    if (m.type === 'jump') w *= (slot.accent > 0.6 ? 1.6 : 0.7) * (slot.on % 4 === 0 ? 1.8 : 1) * (energy === 'high' ? 1.5 : energy === 'low' ? 0.4 : 1);
    if (m.type === 'duck' && energy === 'low') w *= 1.5;
    if (m.type === 'step') {
      const was = stance(done), now = Object.assign({}, was); for (const p of parts) if (p.type === 'step') now[p.foot] = p.lane;
      if (now.L === was.L && now.R === was.R) w *= 0.04;    // a stamp on the spot
      const from = lastOf(done, d => d.type === 'step' && d.t < m.t && !d.both);
      if (!m.both && from && from.lane === m.lane) w *= COMMON.sameColumn; // keep the feet travelling
      if (!m.both && m.lane === 0 && !slot.late) w *= COMMON.centre;
      if (now.R - now.L > 1) w *= 0.9;                      // a wide stance; common in Pump It Up charts, where side to side is the most used step
      if (now.L === 1 || now.R === -1) w *= 0.5;           // leaves one foot nowhere new to go
      // End a phrase with both feet in the middle, so that every pattern, mirrored or not, starts from the same place.
      const out = f => Math.abs(f.L) + Math.abs(f.R), nearer = out(was) - out(now);
      if (slot.late) w *= nearer > 0 ? (L.wideStep ? 8 : 25) : nearer < 0 ? 0.12 : 1;
      const b = lastOf(done, d => d.type === 'step' && d.t < m.t); if (!m.both && b && b.foot === m.foot && b.lane !== m.lane) w *= 0.7;
    }
    const last2 = done.slice(-2);
    if (last2.length === 2 && last2.every(d => kind(d) === k)) w *= m.type === 'step' ? 1 : 0.3;
    if (isFoot(m) && !m.both) { const f = lastOf(done, isFoot); if (f && !f.both) w *= f.foot === m.foot ? 0.3 : 1.7; } // left, right, left, right
    for (const h of parts) if (isBall(h)) {
      const b = lastOf(done, isBall);
      if (b && parts.filter(isBall).length === 1) w *= b.hand === h.hand ? 0.5 : 1.5;
      if (crosses(h)) w *= 0.35;
    }
    if (m.type === 'twist') { const t = lastOf(done, d => d.type === 'twist'); if (t && t.dir === m.dir) w *= 0.3; }
    return w;
  }

  // In a jumpy passage both feet land on nearly every beat, as in the Pump It Up charts that do this.
  function hopWeight(L, done, parts, size, slot) {
    const m = parts[0]; if (!m.both) return (m.type === 'step' ? 0.05 : m.type === 'hit' ? 0.03 : 0.01) / size;
    const was = stance(done), l = parts[0].lane, r = parts[1].lane, out = f => Math.max(1, Math.abs(f.L) + Math.abs(f.R)), // one foot in the middle is near enough
      nearer = out(was) - out({ L: l, R: r });
    const before = done.filter(d => d.both).slice(-4, -2);
    let w = 1 / size;
    if (l !== was.L && r !== was.R) w *= 1.3;
    if (l === r) w *= parts[0].depth ? COMMON.split : 0.35;                             // both feet in one column
    if (before.length === 2 && before[0].lane === l && before[1].lane === r) w *= 0.6; // not only back and forth
    if (slot.late) w *= nearer > 0 ? 3 : nearer < 0 ? 0.3 : 1;
    return w;
  }

  const flip = { L: 'R', R: 'L' };
  const mirror = m => Object.assign({}, m, m.lane !== undefined && { lane: -m.lane || 0 }, m.hand && { hand: flip[m.hand] }, m.foot && { foot: flip[m.foot] }, m.dir && { dir: flip[m.dir] }, m.turn && { turn: flip[m.turn] });
  const mirrored = parts => parts.map(mirror).sort((a, b) => (a.foot && b.foot ? (a.foot < b.foot ? -1 : 1) : 0));
  const bare = m => { const { t, pos, ...r } = m; return r; };

  // The option closest to the planned moves: same kinds of move first, then the same hands, feet and direction.
  function nearest(planned, fit) {
    const key = kind(planned[0]), hands = p => p.filter(isBall).length;
    const score = p => (kind(p[0]) === key ? 8 : isFoot(p[0]) && isFoot(planned[0]) ? 4 : 0) - 2 * Math.abs(hands(p) - hands(planned)) +
      planned.reduce((n, a) => n + p.reduce((m, b) => Math.max(m, a.type !== b.type ? 0 : 0.5 + ['hand', 'foot', 'lane', 'dir', 'height'].filter(k => a[k] !== undefined && a[k] === b[k]).length), 0), 0);
    let best = null, top = 3.9; // GUESS: below this, a fresh choice is better than a poor copy
    for (const p of fit) { const v = score(p); if (v > top) { top = v; best = p; } }
    return best;
  }

  // What the player may choose. arms: hands only, playable sitting down. feet: no hands, twists or ducks.
  const USE = { all: null, arms: ['hit', 'grab'], feet: ['step', 'slide', 'turn', 'lift', 'jump'] };
  function levelFor(id, opts) {
    const base = LEVELS.find(l => l.id === id), use = opts.use || 'all';
    if (!base) throw new Error('Unknown level ' + id);
    if (!(use in USE)) throw new Error('Unknown option ' + use);
    const types = {};
    for (const k of Object.keys(base.types)) if ((!USE[use] || USE[use].includes(k)) && !(opts.noJumps && ['jump', 'slide', 'turn'].includes(k)) && !(opts.noTurns && k === 'turn') && !(opts.noDucks && k === 'duck') && !(opts.noLifts && k === 'lift') && !(opts.noTwists && k === 'twist') && !(opts.noCombos && ['slide', 'turn'].includes(k))) types[k] = base.types[k];
    if (types.step) types.step += (opts.noLifts && base.types.lift || 0) + (opts.noTwists && use === 'all' && base.types.twist || 0) + (opts.noCombos && !opts.noJumps && base.types.slide || 0); // foot steps take their place, so the feet keep moving
    if (opts.noCombos) return Object.assign({}, base, { types, single: true, comboEvery: 0, holdMost: Math.min(base.holdMost, COMMON.holdAlone) }); // one hand or one foot at a time
    if (opts.splits && id > 1) return Object.assign({}, base, { types, splits: true });
    return Object.assign({}, base, { types });
  }

  /* Which footwork suits the song: 'steps' (one foot at a time), 'mixed', or 'jumpy' (long passages with both feet landing on every beat).
   * A driving beat at a tempo that is comfortable to hop to makes a song jumpy. GUESS: Pump It Up picks this by taste, so the player can choose too. */
  function character(song) {
    const mean = h => { const v = song.slots.filter(s => s.half === h).map(s => s.accent); return v.reduce((a, b) => a + b, 0) / (v.length || 1); };
    const drive = (mean(0) - mean(1)) / 0.15 + (song.bpm >= 112 && song.bpm <= 150 ? 1 : song.bpm < 95 || song.bpm > 165 ? -0.7 : 0);
    return drive > COMMON.jumpyFrom ? 'jumpy' : drive < COMMON.stepsBelow ? 'steps' : 'mixed';
  }

  /* Phrases that sound alike share a pattern: the same rhythm and the same moves. When a phrase is repeated straight away,
   * it goes: pattern, mirrored, pattern, mirrored with its own ending. The next time that music returns, it starts from the pattern again. */
  function once(song, levelId, opts) {
    opts = opts || {};
    const L = levelFor(levelId, opts), C = COMMON, title = opts.title || 'Untitled';
    const rnd = random((opts.seed || '') + title + levelId + (opts.draft || '')), done = [], moments = [], patterns = new Map();
    const footwork = opts.noCombos ? 'steps' : ['steps', 'mixed', 'jumpy'].includes(opts.footwork) ? opts.footwork : character(song);
    if (footwork === 'steps' && L.types.slide) L.types.slide *= 0.4;
    // The patterns that hop: the loudest and most repeated first, until they fill the wanted share of the song.
    const hops = new Set(), swingers = new Set();
    if ('slide' in L.types && C.hopShare[footwork]) {
      const rank = { low: 0, mid: 1, high: 2 }, ids = [...new Set(song.phrases.map(p => p.pattern))].map(id => { const own = song.phrases.filter(p => p.pattern === id); return { id, n: own.length, w: own.reduce((a, p) => a + rank[p.energy], 0) / own.length + own.length / song.phrases.length }; }).sort((a, b) => b.w - a.w);
      let n = 0; for (const p of ids) if (n + p.n / 2 <= C.hopShare[footwork] * song.phrases.length) { hops.add(p.id); n += p.n; }
    }
    // The patterns with a hand swinging across the body: picked the same way from the rest, so that they return with their music.
    if (L.swingEvery && 'hit' in L.types) {
      const left = [...new Set(song.phrases.map(p => p.pattern))].filter(id => !hops.has(id)).map(id => ({ id, n: song.phrases.filter(p => p.pattern === id).length })).sort((a, b) => b.n - a.n);
      let n = 0; if (left.length > 2) for (const p of left) if (n + p.n / 2 <= C.swingShare * song.phrases.length) { swingers.add(p.id); n += p.n; }
    }
    const beatLen = 60 / song.bpm, slotAt = new Map(song.slots.map(s => [s.beat + s.half / 2, s]));

    const away = C.turnBeats * beatLen;
    const gapBefore = k => Math.max((k === 'combo' ? L.comboGap : L.before[k]) || 0, L.minGap, k === 'turn' ? beatLen : 0), gapAfter = k => (k === 'duck' ? L.duckHold : k === 'turn' ? away : 0) + Math.max((k === 'combo' ? Math.max(L.comboGap, L.after.slide) : L.after[k]) || 0, L.minGap, k === 'turn' ? beatLen : 0);
    // Jumps, twists and ducks need room around them, so each pattern sets their places before the rest is filled in.
    const placed = { twist: [], duck: [], turn: [], combo: [] }; let jumpsLeft = L.jumpsPerSong * 0.5; // GUESS
    const landmarks = (all, energy, hop) => {
      if (hop) return new Map(); // nothing breaks up a jumpy passage or a swinging hand
      const own = all.filter(p => p.start + beatLen >= C.leadIn && p.start + 6 * beatLen < song.durationSec - C.leadOut);
      // Jumps can only be part of a pattern if it never comes round sooner than jumps are allowed.
      const steady = own.every((p, i) => !i || p.start - own[i - 1].start >= L.jumpEvery);
      const fixed = new Map(), playable = own.filter(p => p.start >= C.warmUp && p.end < song.durationSec - C.coolDown).length;
      // A twist or a duck goes into this pattern if some of its phrases are far from any other one.
      const every = k => k === 'turn' ? L.turnEvery : L.twistEvery;
      const lacking = k => k in L.types ? (k === 'turn' ? own.filter(p => p.start >= C.warmUp) : own).filter(p => !placed[k].some(t => Math.abs(t - p.start) < every(k))).length : 0;
      // Twists and ducks come first, except that every song should have a turn somewhere.
      const later = k => k === 'turn' ? (placed.turn.length || placed.twist.length < 2 || placed.duck.length < 2 ? 1 : -1) : 0;
      const turns = ['turn', 'twist', 'duck'].filter(lacking).sort((a, b) => later(a) - later(b) || lacking(b) - lacking(a)).slice(0, 2);
      const room = turns.includes('turn') ? 5 * beatLen >= gapAfter('turn') + 0.1 : 4 * beatLen >= gapAfter('duck');
      if (!room) turns.length = Math.min(1, turns.length); // too fast for both
      // Without twists, turns meet ducks far more often, and a duck late in a phrase would run into the next turn. So the duck goes first.
      const duckFirst = turns.length === 2 && !('twist' in L.types);
      if (duckFirst && 3 * beatLen < Math.max(gapAfter('duck'), gapBefore('turn')) + 0.05) turns.splice(turns.indexOf('turn'), 1);
      if (turns.length === 2 && duckFirst) { fixed.set(1, 'duck'); fixed.set(4, 'turn'); }
      else if (turns.length === 2 && turns.includes('turn')) { fixed.set(1, 'turn'); fixed.set(6, turns.find(k => k !== 'turn')); }
      else if (turns.length === 2) { fixed.set(2, 'duck'); fixed.set(3 * beatLen >= gapAfter('duck') ? 5 : 6, 'twist'); } // the duck first, as it takes longest to recover from
      else {
        if (turns.length) fixed.set(turns[0] !== 'turn' && rnd() < 0.5 ? 3 : 4, turns[0]);
        if ('jump' in L.types && steady && energy !== 'low' && playable && playable <= jumpsLeft) { fixed.set(0, 'jump'); jumpsLeft -= playable; }
      }
      if (L.comboEvery && ('slide' in L.types || 'hit' in L.types) && own.some(p => !placed.combo.some(t => Math.abs(t - p.start) < L.comboEvery))) {
        const clear = on => [...fixed].every(([o, k]) => on !== o && (on < o ? (o - on) * beatLen >= Math.max(gapAfter('combo'), gapBefore(k)) : (on - o) * beatLen >= Math.max(gapAfter(k), gapBefore('combo'))));
        const spot = [0, 4, 6, 2].find(clear); if (spot !== undefined) { fixed.set(spot, 'combo'); placed.combo.push(...own.map(p => p.start)); }
      }
      for (const k of turns) placed[k].push(...own.map(p => p.start));
      return fixed;
    };

    // One rhythm for all phrases of a kind, from what is usually heard in them, strongest positions first.
    const given = { duck: 0, twist: 0 };
    const makePattern = id => {
      const own = song.phrases.filter(p => p.pattern === id), rank = { low: 0, mid: 1, high: 2 };
      const energy = own.map(p => p.energy).sort((a, b) => rank[a] - rank[b])[own.length >> 1], cands = [], hop = hops.has(id), fixed = landmarks(own, energy, hop || swingers.has(id));
      for (let on = 0; on < 8; on += 0.5) {
        const heard = own.map(p => slotAt.get(p.beat + on)).filter(Boolean), half = on % 1 !== 0;
        const usual = k => heard.reduce((n, s) => n + s[k], 0) / (heard.length || 1), accent = usual('accent'), tune = usual('tune');
        if (hop && half && L.id < 5) continue;
        if (!heard.length || (!fixed.has(on) && half && (!L.halfBeats || tune < L.halfTune)) || (L.beats === 'even' && on % 2)) continue;
        if (!hop && !fixed.has(on) && L.tune === 1 && tune < 0.3 && accent < 0.6) continue; // the tune rests here, so the player does too
        const metre = on === 0 ? 1 : on === 4 ? 0.9 : on % 2 === 0 ? 0.7 : on % 1 === 0 ? 0.45 : 0.15;
        cands.push({ on, accent, tune, w: metre * (1 - 0.6 * L.tune) + 0.8 * accent * (1 + 0.4 * L.tune) + 2.2 * tune * L.tune + 0.15 * rnd() + (hop && !half ? 5 : 0) });
      }
      const wanted = Math.max(1, Math.round(L.rate[energy] * 8 * beatLen + 0.4 * (rnd() - 0.5))), count = hop ? Math.max(wanted, Math.min(8, Math.round(L.hopRate * 8 * beatLen))) : wanted, most = count;
      // Fill in the rhythm, strongest first, around the set places. A pattern with a turn also has a version without it,
      // because a turn cannot come back every time the pattern does.
      const fill = (set, like = [], count = most, onlyTune = false) => {
        const out = [], roomy = c => out.every(o => { const d = (c.on - o.on) * beatLen, k = set.get(o.on); return k ? (d < 0 ? -d >= gapBefore(k) : d >= gapAfter(k)) : Math.abs(d) >= L.minGap; });
        // The second half of a phrase likes the rhythm of the first half, so that the player hears and feels the same bar again.
        const left = cands.filter(c => !onlyTune || set.has(c.on) || c.heard > 0).map(c => ({ ...c, w: c.w + (set.has(c.on) ? 18 : like.some(o => o.on === c.on) ? 9 : 0) })), worth = c => c.w + (out.some(o => Math.abs(o.on - c.on) === 4) ? L.sameBar : 0);
        while (left.length && out.length < count) {
          let k = 0; for (let j = 1; j < left.length; j++) if (worth(left[j]) > worth(left[k])) k = j;
          const [c] = left.splice(k, 1); if (roomy(c) && (c.on % 1 === 0 || out.filter(o => o.on % 1).length < L.halfMost)) out.push(c);
        }
        for (const on of [...set.keys()]) if (!out.some(o => o.on === on)) set.delete(on);
        return { rhythm: out, fixed: set };
      };
      const typical = cands.reduce((n, c) => n + c.tune, 0) / (cands.length || 1); for (const c of cands) c.heard = 2 * (c.tune - typical);
      const still = new Map([...fixed].filter(([, k]) => k !== 'turn')), plain = fill(still), turning = still.size < fixed.size ? fill(fixed, plain.rhythm) : null;
      // A version with one hand swinging from high on its own side to low across the body and back.
      let swinging = null;
      if (!hop && L.swingEvery && 'hit' in L.types) {
        const step = beatLen >= L.swingTime * 1.05 ? 1 : 2, set = new Map(); for (let on = 0; on < 8; on += step) set.set(on, 'swing');
        if (step * beatLen >= L.swingTime * 1.05) swinging = Object.assign(fill(set, plain.rhythm, Math.max(count, set.size), true), { step, moves: new Map(), ending: new Map() });
      }
      // A version in which a hand or foot stays in place for a few beats while the rest goes on.
      let holding = null;
      if (opts.holds && !swingers.has(id)) {
        const most = Math.min(6, Math.floor(L.holdMost / beatLen + 0.05)), set = new Map([[0, 'hold']]), long = most >= 5 && rnd() < 0.4;
        // A duck or twist that this pattern would have keeps the first half, so that they do not get rare.
        const kept = [...plain.fixed.values()].filter(k => k === 'duck' || k === 'twist'), other = kept.sort((a, b) => given[a] - given[b])[0], shared = other && 3 * beatLen >= Math.max(gapAfter(other), gapBefore('hold'));
        if (shared) { given[other] += own.length; set.delete(0); set.set(1, other); set.set(4, 'hold'); }
        const beats = !shared && long ? most : Math.min(most, L.beats === 'even' ? 4 : 3); if ((shared || !long) && L.beats !== 'even') set.set(4, 'hold');
        if (beats * beatLen >= C.holdLeast) holding = Object.assign(fill(set, plain.rhythm, Math.max(count, set.size)), { beats, moves: new Map(), ending: new Map() });
      }
      return { energy, hop, holding, plain, turning, swinging, moves: new Map(), ending: new Map() };
    };

    for (const p of song.phrases) if (!patterns.has(p.pattern)) patterns.set(p.pattern, makePattern(p.pattern));
    // Which phrases have a turn in them.
    const versions = new Map(); let lastTurn = -Infinity, lastSwing = 0, lastHold = 0; const shown = { duck: 0, twist: 0 };
    for (const p of song.phrases) {
      const pat = patterns.get(p.pattern), v = pat.turning, on = v && [...v.fixed.keys()].find(k => v.fixed.get(k) === 'turn'), s = v && slotAt.get(p.beat + on);
      const go = s && s.t >= C.warmUp && s.t <= song.durationSec - C.coolDown && s.t - lastTurn >= L.turnGap; if (go) lastTurn = s.t;
      const w = pat.swinging, since = p.start - lastSwing, calm = ![...pat.plain.fixed.values()].some(k => k === 'duck' || k === 'twist');
      const swing = !go && w && (swingers.has(p.pattern) || (!swingers.size && p.start >= C.warmUp - 5 && since >= L.swingEvery * (calm ? 1 : 1.5))); if (swing) lastSwing = p.start;
      const kinds = v => new Set([...v.fixed.values()].filter(k => k in shown)), early = p.start < 60 && pat.holding && [...kinds(pat.plain)].some(k => shown[k] < 2 && !kinds(pat.holding).has(k)); // first show each of these twice
      const hold = !go && !swing && pat.holding && !early && p.start >= C.leadIn && p.start - lastHold >= L.holdEvery * (pat.hop ? 2.2 : 1); // a jumpy passage is seldom interrupted
      if (hold) lastHold = p.start;
      versions.set(p, go ? v : swing ? w : hold ? pat.holding : pat.plain); for (const k of kinds(versions.get(p))) shown[k]++;
    }
    // The next jump, twist or duck with a set place, and whether these moves would get in its way.
    const upcoming = [];
    for (const p of song.phrases) for (const [on, k] of [...versions.get(p).fixed].sort((a, b) => a[0] - b[0])) {
      const s = slotAt.get(p.beat + on);
      if (s && !(k === 'jump' && (s.t < C.warmUp || s.t > song.durationSec - C.coolDown))) upcoming.push({ t: s.t, k });
    }
    const clashes = parts => {
      const f = upcoming.find(u => u.t > parts[0].t + 0.01); if (!f) return false;
      return parts.some(m => {
        const gap = f.t - end(m);
        if (f.k === 'swing' && isBall(m) && !m.swing && gap < 0.6) return true;
        if (gap < Math.max(gapBefore(f.k), L.after[kind(m)] || 0) || (isCombo(parts) && gap < L.comboGap)) return true;
        return f.k === 'jump' ? (isFoot(m) && gap < C.footJump) || (m.type === 'duck' && gap < C.jumpDuck) || (m.type === 'jump' && gap < L.jumpEvery) : f.k === 'duck' && m.type === 'jump' && gap < C.jumpDuck;
      });
    };

    const met = {}, answers = (o, must) => must === 'combo' ? !!comboKind(o) : o[0].type === must;
    let runStart = null, before = null, turn = 0;
    for (const phrase of song.phrases) {
      const start = phrase.start, stop = start + 8 * beatLen;
      if (stop < C.leadIn) continue;
      turn = before === phrase.pattern ? turn + 1 : 0; before = phrase.pattern;
      const pat = patterns.get(phrase.pattern), version = versions.get(phrase), { rhythm: full, fixed } = version, swings = version === pat.swinging && !!version, holds = version === pat.holding && !!version, flipped = turn % 2 === 1, keep = start < C.warmUp ? Math.ceil(full.length * C.warmUpRate) : full.length;
      const rhythm = full.slice(0, keep).sort((a, b) => a.on - b.on);
      // Keep the end of the phrase free when a rest is due before the next phrase would finish.
      if (runStart === null || (done.length && start - end(done[done.length - 1]) >= L.restFor)) runStart = start;
      const restDue = stop + 8 * beatLen - runStart > L.restEvery, quietFrom = restDue ? stop - L.restFor : Infinity;
      for (const [i, { on, accent, heard }] of rhythm.entries()) {
        const s = slotAt.get(phrase.beat + on);
        if (!s || s.t > quietFrom) continue;
        const feet = stance(done), slot = { on, half: s.half, accent, heard, late: rhythm.length - i <= (L.wideStep ? Math.min(3, rhythm.length / 2) : Math.min(4, rhythm.length - 1)), next: ((i + 1 < rhythm.length ? rhythm[i + 1].on : 8) - on) * beatLen };
        const make = parts => parts.map(o => Object.assign({}, o, { t: s.t, pos: phrase.beat + on }));
        const home = swings || holds ? version : pat, store = turn % 4 === 3 && on >= 4 && !swings && !holds ? home.ending : home.moves, known = store.get(on), must = fixed.get(on);
        const can = o => allowed(L, moments, done, o, song) && !clashes(o);
        const bring = parts => make(flipped ? mirrored(parts) : parts), keepAs = parts => { const p = parts.map(bare); return flipped ? mirrored(p) : p; };
        if (must === 'turn') {
          // Turning away and facing the screen again go in together or not at all.
          const back = slotAt.get(phrase.beat + on + C.turnBeats);
          const pickOf = (list, key) => { const mem = store.get(key), same = mem && list.find(o => JSON.stringify(o.map(bare)) === JSON.stringify(flipped ? mirrored(mem) : mem)); return same || list[Math.floor(rnd() * list.length)]; };
          const out = back && back.t <= quietFrom && pickOf(turnsAway(feet).map(make).filter(o => allowed(L, moments, done, o, song)), on);
          if (out) {
            const way = turnsBack({ L: out[0].lane, R: out[1].lane }, flip[out[0].turn]).map(p => p.map(o => Object.assign({}, o, { t: back.t, pos: phrase.beat + on + C.turnBeats })));
            const front = pickOf(way.filter(o => allowed(L, moments.concat([out]), done.concat(out), o, song)), 'back' + on);
            if (front) {
              done.push(...out, ...front); moments.push(out, front);
              if (!store.has(on)) { store.set(on, keepAs(out)); store.set('back' + on, keepAs(front)); }
              continue;
            }
          }
        }
        if (must === 'swing') {
          // High on the hand's own side, low across the body, and so on. From Medium up a foot often steps along to the same side.
          const n = Math.round(on / version.step), own = version.step === 1 && on >= 4 ? 'L' : 'R', hand = flipped ? flip[own] : own, side = hand === 'R' ? 1 : -1, over = n % 2 === 1;
          const ball = { type: 'hit', lane: over ? -side : side, hand, height: over ? (opts.use === 'arms' ? 'mid' : 'low') : 'high', swing: true };
          const foot = ball.lane === 1 ? 'R' : 'L', along = known ? known.length > 1 : !L.single && L.id > 2 && 'step' in L.types && rnd() < 0.65;
          const steps = along ? [ball.lane, 0].map(lane => ({ type: 'step', foot, lane, facing: 'front' })).filter(m => m.lane !== feet[foot]).map(m => make([m, ball])) : [];
          const pick = [...steps, make([ball])].find(can);
          if (pick) { done.push(...pick); moments.push(pick); if (!known) store.set(on, keepAs(pick)); }
          continue;
        }
        if (must === 'hold') {
          // As long as the plan and the next big move allow, down to two beats.
          const keepFor = (parts, n) => { const e = slotAt.get(phrase.beat + on + n); return e && parts.map(o => Object.assign({}, o, { keep: e.t - s.t })); };
          const good = o => o && o[0].keep >= C.holdLeast - 0.02 && o[0].t + o[0].keep <= Math.min(song.durationSec - C.leadOut, quietFrom) && !(o.some(m => m.height === 'high') && o[0].keep > C.holdHigh) &&
            !upcoming.some(u => u.t > s.t + 0.01 && u.t < s.t + o[0].keep + C.afterHold && u.k !== 'hold' && u.k !== 'combo') && can(o);
          const fit = list => { for (let n = version.beats; n >= 1; n--) { const v = list.map(o => keepFor(o, n)).filter(good); if (v.length) return v; } return []; };
          const opts2 = options(L, feet), all = opts2.single.concat(L.id > 3 ? opts2.both.filter(o => o.length === 2 && !o[0].both) : []).filter(o => o[0].type === 'step' || (o[0].type === 'hit' && o.length === 1)).map(make), group = o => o[0].both ? 'hold both' : o.length > 1 ? 'hold hand and foot' : o[0].foot ? 'hold foot' : 'hold hand';
          let v = known ? fit([bring(known)]) : [];
          if (!v.length) {
            v = fit(all.filter(o => !o[0].depth && (o[0].hand || o.some(m => m.foot && m.lane !== feet[m.foot]))));
            const least = ['hold foot', 'hold hand', 'hold both', 'hold hand and foot'].filter(k => v.some(o => group(o) === k)).sort((a, b) => (met[a] || 0) - (met[b] || 0))[0]; v = v.filter(o => group(o) === least);
          }
          const pick = v[Math.floor(rnd() * v.length)];
          if (pick) { done.push(...pick); moments.push(pick); met[group(pick)] = (met[group(pick)] || 0) + 1; if (!known) store.set(on, keepAs(pick).map(({ keep, ...m }) => m)); }
          continue;
        }
        const planned = known && kind(known[0]) !== 'turn' ? bring(known) : null;
        let pick = planned && can(planned) ? planned : null;
        if (!pick) {
          const all = options(L, feet), ok = list => list.map(make).filter(o => can(o) && !(swings && o.some(isBall)) && (must || (o[0].type !== 'twist' && o[0].type !== 'duck'))); // those two only at their set places
          if (planned) pick = nearest(planned, ok(all.single.concat(planned.filter(isBall).length ? all.both : [])));
          if (!pick) {
            let fit = !s.half && rnd() < L.combo[pat.energy] ? ok(all.both) : [];
            if (pat.hop && !holds && fit.length) fit = fit.filter(o => o[0].both);
            if (!fit.length) fit = ok(all.single);
            if (must && must !== 'turn') { // a jump may come with hands
              let wanted = ok(all.single.concat(must === 'combo' || rnd() < L.combo[pat.energy] ? all.both : [])).filter(o => answers(o, must));
              if (must === 'combo') { const next = ['feet', 'foot and hand', 'hands', 'feet and hand', 'jump and hand'].filter(k => wanted.some(o => comboKind(o) === k)).sort((a, b) => (met[a] || 0) - (met[b] || 0))[0]; wanted = wanted.filter(o => comboKind(o) === next); }
              if (wanted.length) fit = wanted;
            }
            // The lower levels have few moves in a phrase, so keep enough of them to bring both feet back to the middle.
            if (!L.wideStep) {
              const back = fit.filter(o => { const to = Object.assign({}, feet); for (const m of o) if (m.type === 'step') to[m.foot] = m.lane; return (!to.L && !to.R ? 0 : to.L === to.R && 'slide' in L.types || !to.L || !to.R ? 1 : 2) < rhythm.length - i; });
              if (back.length) fit = back;
            }
            const sizes = {}; for (const o of fit) { const k = kind(o[0]); sizes[k] = (sizes[k] || 0) + 1; }
            const w = fit.map(o => weight(L, done, o, slot, pat.energy, sizes, pat.hop && !holds));
            let r = rnd() * w.reduce((a, b) => a + b, 0);
            pick = fit.find((_, i) => (r -= w[i]) <= 0) || fit[fit.length - 1];
          }
        }
        if (!pick) continue;
        done.push(...pick); moments.push(pick);
        if (comboKind(pick)) met[comboKind(pick)] = (met[comboKind(pick)] || 0) + 1;
        if (!known && (must ? answers(pick, must) : pick[0].type !== 'jump' || 8 * beatLen >= L.jumpEvery)) store.set(on, keepAs(pick));
      }
      if (restDue) runStart = stop;
    }
    const round = v => Math.round(v * 1000) / 1000, moves = done.map(m => { const { pos, ...r } = m; r.t = round(r.t); if (r.keep) r.keep = round(r.keep); return r; });
    return {
      version: 2, title, durationSec: round(song.durationSec), bpm: song.bpm, level: L.id, levelName: L.name,
      options: { use: opts.use || 'all', noJumps: !!opts.noJumps, noDucks: !!opts.noDucks, noTurns: !!opts.noTurns, noLifts: !!opts.noLifts, noTwists: !!opts.noTwists, noCombos: !!opts.noCombos, footwork: opts.footwork || 'auto', splits: !!opts.splits, holds: !!opts.holds }, footwork,
      beats: song.beats.map(round),
      sections: song.sections.map(s => ({ start: round(s.start), end: round(s.end), energy: s.energy })),
      phrases: song.phrases.map(p => ({ start: round(p.start), end: round(p.end), pattern: String.fromCharCode(65 + p.pattern) })),
      moves, stats: stats(moves)
    };
  }

  // Average share of moves that two phrases with the same letter have in common, mirrored or not.
  function repeats(list) {
    const groups = {}, beat = 60 / list.bpm;
    for (const p of list.phrases) {
      const own = list.moves.filter(m => m.t >= p.start - 0.05 && m.t < p.end - 0.05); if (!own.length) continue;
      const key = m => [Math.round((m.t - p.start) / beat * 2), m.type, m.lane, m.hand, m.foot, m.dir].join();
      (groups[p.pattern] = groups[p.pattern] || []).push([new Set(own.map(key)), new Set(own.map(mirror).map(key))]);
    }
    let sum = 0, n = 0;
    for (const g of Object.values(groups)) for (let i = 1; i < g.length; i++) for (let j = Math.max(0, i - 4); j < i; j++) {
      const share = x => [...x].filter(k => g[i][0].has(k)).length / Math.max(x.size, g[i][0].size); sum += Math.max(share(g[j][0]), share(g[j][1])); n++;
    }
    return n ? sum / n : 1;
  }

  // How far a list is from the level's intended mix: shares of each kind of move, kinds of combination met fewer than three times, and too many combinations,
  // and how little of each phrase comes back when its music does.
  function lopsided(list, L) {
    const c = list.stats.count, total = Object.values(L.types).reduce((a, b) => a + b, 0), n = list.stats.moves || 1;
    let off = 0; for (const k of Object.keys(L.types)) if (k !== 'turn') { const share = L.types[k] / total; off += Math.abs((c[k] || 0) / n - share) + 0.5 * Math.max(0, 1 - 2 * (c[k] || 0) / n / share); }
    const at = new Map(), met = {}; for (const m of list.moves) at.set(m.t, [...(at.get(m.t) || []), m]);
    for (const p of at.values()) { const k = comboKind(p); if (k) met[k] = (met[k] || 0) + 1; }
    const kinds = ['slide' in L.types && 'feet', 'hit' in L.types && 'hands', 'hit' in L.types && 'step' in L.types && 'foot and hand', 'slide' in L.types && 'hit' in L.types && 'feet and hand'].filter(Boolean);
    off += 1.5 * (1 - repeats(list)) + 2 * Math.max(0, list.stats.combined / (list.stats.moments || 1) - 0.3); // GUESS: more than this is a lot for a beginner
    return off + kinds.reduce((a, k) => a + 0.15 * Math.max(0, 3 - (met[k] || 0)), 0);
  }

  /* The lower levels have few moves, so one short song can by chance get hardly any of one kind.
   * There, make a few drafts and keep the one with the most even mix. */
  function generate(song, levelId, opts) {
    const first = once(song, levelId, opts), L = levelFor(levelId, opts || {});
    if (!L.drafts) return first;
    let best = first, low = lopsided(first, L);
    for (let draft = 1; draft < L.drafts; draft++) { const o = once(song, levelId, Object.assign({}, opts, { draft })), v = lopsided(o, L); if (v < low - 1e-9) { low = v; best = o; } }
    return best;
  }

  // Two feet landing together count as one move.
  function stats(all) {
    const moves = all.filter(m => !(m.both && m.foot === 'R'));
    const span = moves.length > 1 ? moves[moves.length - 1].t - moves[0].t : 1, count = {}, at = new Map();
    let effort = 0, peak = 0;
    for (const m of moves) { count[kind(m)] = (count[kind(m)] || 0) + 1; effort += COMMON.effort[kind(m)]; at.set(m.t, (at.get(m.t) || 0) + 1); }
    const times = [...at.keys()];
    times.forEach((t, i) => { let n = 0; for (let j = i; j >= 0 && times[j] > t - COMMON.peakWindow; j--) n++; peak = Math.max(peak, n / COMMON.peakWindow); });
    return { moves: moves.length, moments: times.length, holds: times.filter(t => moves.some(m => m.t === t && m.keep)).length, combined: times.filter(t => at.get(t) > 1).length,
      perSecond: +(moves.length / span).toFixed(2), momentsPerSecond: +(times.length / span).toFixed(2), peakPerSecond: +peak.toFixed(2), effortPerSecond: +(effort / span).toFixed(2), count };
  }

  const api = { generate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StepGenerator = api;
})(typeof self !== 'undefined' ? self : this);
