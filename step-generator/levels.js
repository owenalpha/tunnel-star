/* Difficulty limits. This is the file to edit when tuning.
 * Times are seconds unless a name says beats. Everything marked GUESS needs testing with real players.
 * A "moment" is a point in time with one move, or several done together. */
(function (root) {
  'use strict';
  const LEVELS = [
    {
      id: 1, name: 'Little movers', ages: 'about 4 to 6',
      // How often each move is picked, relative to the others. step: one foot to a column, where it stays. slide: both feet at once.
      // turn: both feet, so that the player faces away, and back again. lift: one knee up.
      types: { step: 8, slide: 1, lift: 3, hit: 5, jump: 1 },
      sameBar: 1, tune: 0,                                        // how far steps follow the notes of the tune, 0 (only the beat) to 1
      combo: { low: 0.1, mid: 0.1, high: 0.1 }, comboGap: 1, // share of moments with combined moves, and the time around them
      comboEvery: 7, drafts: 24, // comboEvery: seconds within which there should be a combination or a slide, so players get used to them
      holdEvery: 14, holdMost: 2.6, hopRate: 0.5, // most two-foot landings per second in a jumpy passage
      rate: { low: 0.35, mid: 0.55, high: 0.7 },      // wanted moments per second by section energy
      peak: 0.9,                                      // most moments per second over any 8 seconds
      minGap: 0.9,                                    // between any two moments
      beats: 'even', halfBeats: false,                // moves only on beats 1 and 3 of a bar
      footGap: 0.9,                                   // between a move of one foot and a move of the other
      stepTime: 0.9, wideStep: false,                 // time for the body to move one column; may stand or step across all three columns
      before: { jump: 1.5, slide: 1 }, after: { jump: 1.8, slide: 1.2 }, // time to get ready, time to recover
      jumpEvery: 8, jumpsPerSong: 8,
      restEvery: 24, restFor: 4,
      highBalls: false, crossBody: false, sameHandRun: 2
    },
    {
      id: 2, name: 'Easy', ages: 'about 6 and up',
      types: { step: 6, slide: 1, lift: 3, hit: 4, grab: 2, jump: 1.5, twist: 0.4, duck: 0.4 },
      sameBar: 0.9, tune: 0.4,
      combo: { low: 0.1, mid: 0.15, high: 0.2 }, comboGap: 0.8, comboEvery: 6, drafts: 24,
      holdEvery: 11, holdMost: 2.6, hopRate: 1, swingEvery: 20, swingTime: 0.9, // seconds between phrases with a hand swinging across the body, and least time for each swing
      rate: { low: 0.8, mid: 1.15, high: 1.45 },
      peak: 1.9,
      minGap: 0.42,
      beats: 'all', halfBeats: false,
      footGap: 0.42,
      stepTime: 0.75, wideStep: false,
      before: { jump: 0.9, slide: 0.8, duck: 0.9, twist: 0.8 }, after: { jump: 1.2, slide: 0.8, duck: 1.1, twist: 0.8, grab: 0.6 }, // GUESS for ducks and twists
      duckHold: 0.6, twistEvery: 16,
      jumpEvery: 5, jumpsPerSong: 18,
      restEvery: 32, restFor: 3.5,
      highBalls: true, crossBody: false, sameHandRun: 2
    },
    {
      id: 3, name: 'Medium', ages: 'about 8 and up',
      types: { step: 8, slide: 3, turn: 1, lift: 2, hit: 4, grab: 1.5, jump: 1.5, twist: 1, duck: 1 },
      sameBar: 0.3, tune: 0.9,
      combo: { low: 0.2, mid: 0.3, high: 0.35 }, comboGap: 0.45, comboEvery: 6,
      holdEvery: 9, holdMost: 3, hopRate: 1.7, swingEvery: 16, swingTime: 0.6,
      rate: { low: 1.3, mid: 1.8, high: 2.2 },
      peak: 2.8,
      minGap: 0.24,
      beats: 'all', halfBeats: true,
      halfTune: 0.45, halfMost: 4,                    // use a half beat only where a note of the tune is this clear, 0 to 1, and this often in eight beats
      footGap: 0.24,
      stepTime: 0.45, wideStep: true,
      before: { jump: 0.45, slide: 0.4, turn: 0.6, duck: 0.6, twist: 0.45 }, after: { jump: 0.7, slide: 0.4, turn: 0.6, duck: 0.7, twist: 0.45, grab: 0.4 },
      jumpEvery: 3.5, jumpsPerSong: 30,
      duckHold: 0.6, twistEvery: 12,                  // seconds within which there should be a twist, and a duck. GUESS.
      turnEvery: 16, turnGap: 10,                     // seconds within which there should be a turn, and the least time between two. GUESS.
      restEvery: 40, restFor: 3,
      highBalls: true, crossBody: false, sameHandRun: 3
    },
    {
      id: 4, name: 'Hard', ages: 'teens and adults',
      types: { step: 9, slide: 4, turn: 1.2, lift: 2, hit: 6, grab: 1, jump: 1.5, twist: 1.2, duck: 1.2 },
      sameBar: 0.5, tune: 1,
      combo: { low: 0.2, mid: 0.35, high: 0.5 }, comboGap: 0.33,
      holdEvery: 8, holdMost: 3.4, hopRate: 2.5, swingEvery: 14, swingTime: 0.5,
      rate: { low: 2.3, mid: 3.1, high: 3.8 },
      peak: 4.5,
      minGap: 0.2,
      beats: 'all', halfBeats: true,
      halfTune: 0.35, halfMost: 6,
      footGap: 0.2,
      stepTime: 0.4, wideStep: true,
      before: { jump: 0.35, slide: 0.3, turn: 0.6, duck: 0.4, twist: 0.35 }, after: { jump: 0.45, slide: 0.3, turn: 0.6, duck: 0.45, twist: 0.35, grab: 0.25 },
      jumpEvery: 2.5, jumpsPerSong: 45,
      duckHold: 0.6, twistEvery: 12, turnEvery: 14, turnGap: 8,
      restEvery: 55, restFor: 2.5,
      highBalls: true, crossBody: true, sameHandRun: 3
    },
    {
      id: 5, name: 'Expert', ages: 'fit teens and adults who know the game',
      types: { step: 13, slide: 14, turn: 1.6, lift: 3, hit: 6, grab: 0.8, jump: 3, twist: 1.6, duck: 1.6 },
      sameBar: 0.25, tune: 1,
      combo: { low: 0.5, mid: 0.7, high: 0.85 }, comboGap: 0.18,
      holdEvery: 7, holdMost: 4, hopRate: 3, swingEvery: 12, swingTime: 0.42,
      rate: { low: 3.2, mid: 4.4, high: 5.4 },
      peak: 6,
      minGap: 0.18,
      beats: 'all', halfBeats: true,
      halfTune: 0.2, halfMost: 8,
      footGap: 0.18,
      stepTime: 0.33, wideStep: true,
      before: { jump: 0.18, slide: 0.18, turn: 0.6, duck: 0.35, twist: 0.3 }, after: { jump: 0.33, slide: 0.24, turn: 0.6, duck: 0.33, twist: 0.3, grab: 0.18 },
      jumpEvery: 1.4, jumpsPerSong: 80,
      duckHold: 0.4, twistEvery: 12, turnEvery: 12, turnGap: 7,
      restEvery: 75, restFor: 2,
      highBalls: true, crossBody: true, sameHandRun: 4
    }
  ];
  // Same at every level.
  const COMMON = {
    leadIn: 4,          // no moves before this, so the player can get into place
    warmUp: 15,         // fewer moves and no jumps until this point
    warmUpRate: 0.7,
    coolDown: 10,       // no jumps this close to the end
    leadOut: 2,         // no moves this close to the end
    peakWindow: 8,
    turnBeats: 2,       // a player who turns away faces the screen again after this many beats
    // What the camera can tell apart, estimated by the camera game and not yet tried on a player.
    sameHand: 0.35,
    afterGrab: 0.6,     // for the same hand: the camera game wants a grab held for 0.3 s, then 0.3 s to move on
    sameFoot: 0.36,     // the camera game asked for about 0.4; continuous eighth notes at 160 bpm need 0.37
   
    sameColumn: 0.35,   // how much a step to the column just stepped on is held back; Pump It Up charts do it in 13 to 33% of steps
    centre: 0.4,        // the same for the middle column, which would otherwise get half of all steps
    hopShare: { steps: 0, mixed: 0.2, jumpy: 0.7 }, // how much of a song is jumpy passages. GUESS, from the jumpiest Pump It Up charts
    jumpyFrom: 2, stepsBelow: 1.1,                   // how driving a beat makes a song jumpy, or mostly steps. GUESS
    swingShare: 0.22,   // how much of a song has a hand swinging across the body. GUESS
    sameHandSwing: 0.4, // for the same hand, before and after a swing
    split: 0.12,        // how often a stance with one foot forward and one back is picked, relative to other two-foot landings. GUESS
    afterSplit: 0.4,    // from a stance with one foot forward and one back to the next step
    holdLeast: 0.8, holdHigh: 2, // shortest hold, and longest with a hand held high. GUESS
    holdAlone: 2.2,     // longest hold without combinations, because nothing else happens meanwhile. GUESS
    afterHold: 0.4,     // from the end of a hold to the next move of that hand or foot, or of the whole body
    footJump: 0.45,     // between a one-foot move and a jump
    jumpDuck: 0.6,      // between a jump and a duck, either way round
    // Effort per move, for comparing songs and levels. GUESS.
    effort: { hit: 1, grab: 1.2, step: 1, lift: 1.2, slide: 2, turn: 3, twist: 2, duck: 2.5, jump: 3 }
  };
  const kind = m => m.turn ? 'turn' : m.both ? 'slide' : m.type;
  const api = { LEVELS, COMMON, kind };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StepLevels = api;
})(typeof self !== 'undefined' ? self : this);
