# Step generator

Turns a song into a timed move list at five levels. Plain JavaScript, no dependencies, no network.

- levels.js: every limit, per level. Tune here.
- analyze.js: `SongAnalysis.analyze(monoSamples, sampleRate, {bpm?})` finds tempo, beats, bar starts, sections, repeating phrases and how clearly a note of the tune starts on each half beat (`slots[].tune`).
- generate.js: `StepGenerator.generate(analysis, level, {title, seed})` returns the move list.
- check.js: `StepCheck.check(list)` returns a list of broken limits, empty when fine.
- index.html: try your own song. Serve the folder over http.
- examples/: ready move lists for the starter songs. Times refer to the MP3s in ../tunnel-game/songs.
- test-analysis.js, test-generate.js: run with Node.

In a page, load levels.js, analyze.js, generate.js in that order. In Node, `require` them.

Move list: `{version: 2, title, durationSec, bpm, level, levelName, beats[], sections[{start,end,energy}], phrases[{start,end,pattern}], moves[], stats}`.
Each move has `t` (seconds from audio start) and `type`:
- jump
- step: `foot` L/R lands in column `lane` -1/0/1 and stays there until its next step. Both feet start in the middle.
  Two steps at the same `t` have `both: true`: the feet land together (a slide). `facing` is `front` or `back` after the step.
  When the left foot is to the right of the right foot, the player faces away. `turn` L/R on such steps, and on the way back, is the direction to rotate.
- lift: `foot` L/R, that knee comes up and the foot goes back to its column
- hit or grab: `hand` L/R, `lane` -1/1, `height` mid/high
- twist: `dir` L/R
- duck: `hold` seconds

Moves with exactly the same `t` are done together. -1 is the player's own left. A ball's lane is the side of the body, measured from the middle between the two feet.
In `stats`, two feet landing together count as one move, `perSecond` counts every move and `momentsPerSecond` counts combined moves once.

A phrase is eight beats. Phrases with the same `pattern` letter sound alike and share a pattern of moves, with small variations.

On Little movers and Easy the generator makes several drafts (`drafts` in levels.js) and keeps the one with the most even mix of moves, because a short song could otherwise get hardly any of one kind.

Options: `generate(song, level, { title, seed, use, noJumps, noDucks, noTurns, noLifts, noTwists, noCombos, footwork, splits, holds })`. `use` is `all` (default), `feet` (steps, slides, turns, lifts, jumps) or `arms` (hits and grabs only, no steps, playable sitting down). `noJumps` (also removes slides and turns, which are hops), `noDucks`, `noTurns`, `noLifts` and `noTwists` (foot steps get the share of lifts and twists) combine with any `use`. Removed moves are replaced by others. The list repeats the choice in `options`.
Twists and ducks are used from level 2 up.
Combinations and slides are used at every level, at a low pace on levels 1 and 2. Turns and eighth notes start at level 3. Steps follow the notes of the tune more closely at higher levels.

## What was learned from Pump It Up charts

Averages measured over 470 charts (104 songs) helped tune the generator. No chart, or part of one, is in this repository. The averages led to these settings in `levels.js`: `sameBar` (the second half of a phrase likes the rhythm of the first), `sameColumn` and `centre` (feet keep travelling between columns), and more half beats on Medium.

## Footwork character, swings and split stances

- `footwork`: `auto` (default), `steps` (mostly one foot at a time), `mixed` or `jumpy` (long passages with both feet landing on nearly every beat). `auto` picks from the drive of the beat and the tempo; the result is in the list's `footwork`. In a two-foot landing one foot may now stay in its column, but not both.
- Swings, from Easy up: hits with `swing: true`. One hand goes high on its own side, low across the body (`height: 'low'`), and back. `low` is only ever used across the body. From Medium up a foot step may come with a swing.
- `splits: true` adds two-foot landings in one column with `depth: 'front'` on one foot and `'back'` on the other, from Easy up. Front is nearer the screen. Without the option no step has `depth`.

## Holds

- `holds: true` adds `keep` (seconds) to some `step` and `hit` moves: that foot or hand arrives at `t` and stays until `t + keep`, drawn as a continuous line. In a two-foot landing both steps carry the same `keep`. On Hard and Expert one hand and one foot may be held together. Without the option no move has `keep`.
- A hold lasts from 0.8 s up to 2.6 s on Little movers and 4 s on Expert, and ends on a beat. A hand held high stays at most 2 s. Hands are held high or mid, on their own side or across, never low.
- Meanwhile the other hand and foot go on. There is nothing for the held limb, and no jump, two-foot landing, turn, twist, duck or lift, until 0.4 s after the end. While a hand is held the middle of the feet moves at most half a column.
- On Little movers and Easy the first beat of a hold has no other move of the same kind of limb.
- `holdEvery` in `levels.js` is the least time between phrases with a hold. Jumpy passages wait 2.2 times as long. `stats.holds` counts the holds.

## No combos

`noCombos: true` gives one hand or one foot at a time: no two moves share a time, and no two-foot landings, splits or turns, on every level. Footwork is always `steps`. The jump over a block stays, because it is one move with its own option (`noJumps`), and holds stay when `holds` is on. They last at most 2.2 s and nothing else happens during them.
