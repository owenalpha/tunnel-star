# Two-player prototype: design notes

Written before the prototype was built. All numbers were guesses to tune with real players.

## Body tracking
- MediaPipe PoseLandmarker finds several people (`numPoses`) but does not say who is who, so matching people to players is up to the game.
- Video stays on the device. MediaPipe also sends usage metrics to Google; the game blocks that.
- Model sizes: pose_landmarker lite 5.8 MB, full 9.4 MB, WebAssembly 13.8 MB.

## Telling two players apart
- Detection runs in a module worker. Drawing is canvas 2D, one tunnel per half. The camera picture is mirrored, with player 1 on the left.
- `tracker.js` takes raw poses in and gives player 1 and player 2 out.
  - It matches on predicted position, body size and clothing colour (torso and thigh histograms).
  - While bodies overlap, it freezes size and colour profiles and drops duplicate poses. After they part, it gathers evidence again and swaps back if that disagrees.
  - After someone leaves, position counts for less over time, home side is a tie-break, and a poor match is treated as a stranger.
  - Identity follows the body. If players stand crossed, they are asked to swap back.

## Play
- Setup: both stand still with the whole body in view. The game records each player's height, floor line, reach and home spot, and warns when they are too close or dressed alike.
- All move thresholds are fractions of that player's height. Steps are a foot tap to the side, because two people do not have room to travel.
- Difficulty is chosen per player. Versus: each is scored out of 10,000, so different levels compare. Co-op: a shared score, plus a bonus for hitting the same beat together.
- Moves due while a player is hidden or out of the picture are not counted. The game pauses after about 2 seconds and resumes when both are back.
- Simulated players (crossing, overlapping, leaving, adult and child) allow tests and a demo without a camera.
