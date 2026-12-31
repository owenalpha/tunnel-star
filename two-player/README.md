# Side by side: two-player prototype

An early experiment with two players in front of one camera. The finished version is part of `../tunnel-game/`. The source is in `src/`.

- `tracker.js` splits raw poses into player 1 and player 2. No dependencies.
- `body.js` measures moves in player heights and scores them. `Team` is the co-op score.
- `pose-worker.js` runs MediaPipe, blocks its usage reporting, counts clothing colours, and looks again at the empty part of the picture when a player is missing.
- `sim.js` pretend players. `song.js` placeholder tune and move lists in the shared format.
- Every tuned number is marked GUESS.

Test: `node test/track.test.mjs` from the source layout (`site/` beside `test/`). `make.py` and `real.mjs` build and play footage of two real people cut from an mmaction2 sample clip (not redistributed here).

Findings
- numPoses 2 can miss a small second person who is plainly in view. A second look at a crop finds them.
- MediaPipe's module loader works once per URL. Give each tracker its own `?n`.
- The model is stored as base64 in .json, because some web hosts refuse .bin files.
- Same size and same clothes cannot be told apart after overlapping: the game warns.
