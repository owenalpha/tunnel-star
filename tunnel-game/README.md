# Tunnel Star: how the game works

Notes for anyone who wants to change the game. To play it, see the README one folder up.

Plain ES modules and canvas 2D, no build step. Serve the folder over http and open index.html. Do not rename the storage keys (`tunnel.*`), the song ids or the start of progress codes (`TUNNEL1-`): saved progress depends on them.

## Files


- `js/chart.js` hand-written moves for the title screen. `js/music.js` source of songs/tunnel-bounce.mp3, and score sounds.
- `js/songs.js` song list, own-file loading, 90 second cut. Songs marked `extra` are not on GitHub; the list leaves them out when their file is missing. `step/` is a copy of ../step-generator (levels, analyze, generate); re-copy after changes there.
- `js/tracker.js`, `pose-worker.js`, `pose-core.js` camera to poses (MediaPipe 1.5.0, on the device, its metrics call is blocked).
- `js/body.js` pose to a normalised body: torso lengths, mirrored, y up from the floor.
- `js/judge.js` scoring. All thresholds are in `TUNE` and `WINDOW`, and all are guesses until real players try them.
- `js/render.js` draws into any rectangle. `js/auto.js` plays a move list by itself.
- `tunnelGame.load(moveList, audioBuffer)` then `tunnelGame.start('camera')` plays another song.

"Test my camera" shows the avatar copying the player, with progress bars from `progress()` in judge.js and a size setting (`setMoveSize`).

- `js/pair.js` keeps two people matched to player 1 and 2 (from ../two-player). `forTwo()` and `Team` in judge.js handle two-player moves and the shared score.
- `js/library.js`, `library.css` previous songs and favorites (from ../song-library).
- Moves: `step` may have `foot` (one foot, body stays), `lift` has `foot`, and moves with the same `t` belong together.

Timing: `delay` is how late the player's movement reaches the scoring, measured by the clap test before the first dance, or by "Test my timing" (js/timing.js): a ding every 0.75 s until the player stops, with claps or landings measured against it. The middle value of the last 16 hits is saved once 8 or more agree. Test: `node timing.mjs clap|jump|mess <seconds late>`.

"Bass drum on the beat" (js/drum.js, off by default) plays on every beat the game uses for the song. js/drift.js warns when the found tempo of a song moves by more than 6.5 percent. The beat finder follows a drift of about 3 percent each way; with 6 percent and more, beats slip. Tests: `node drum.mjs`, `node drift.mjs`, `node drift2.mjs`.

The tunnel is drawn from the far end to the near one: the light, then for every beat a piece of wall, its piece of track and the moves on it. `hole` in js/render.js sizes each shape so that the wall touches both edges of the track at every depth. Tests: `node edges.mjs`, `node far.mjs`, `node cost.mjs` (pictures and drawing time).
"Draw the picture earlier" corrects a TV whose picture lags its sound.

## Move options, guide and practice
- `js/options.js`: per-player options `{use:'all'|'feet'|'arms', noJumps, noDucks, noTurns, noLifts, noTwists}`, the move guide entries and the "Learn the moves" practice list. The generator follows the options and `only()` filters again as a safety net.
- Arms only is hits and grabs. It needs only head and shoulders in view (`framingSeated` and the `seated` calibration in `js/body.js`), and the figure rides a floating seat.
- A list may carry `seated` and `captions:[{t,s}]`; captions show at the top while playing.

## Footwork, move list version 2
- Every step has `foot` and `lane`, and the foot stays there. Two steps with one `t` are a hop or slide. `facing` and `turn` mark turns. `plan()` in `js/judge.js` works out the rest (stamps, shared columns, body position).
- Feet are measured in columns 0.8 torso lengths apart (0.7 with two players): `COLUMN` in `js/body.js`.
- Facing away, the tracker mixes up the legs, so `normalise()` sorts the feet by side. A turn counts when the shoulders pass side-on.
- Tests: `../tunnel-game-tests/` all2.mjs (every level and option), v2.mjs (patterns), e2e.mjs (computer-drawn person through the real tracker).

## Avatars
- `js/avatar.js` holds the figures (KINDS) and colors (COLOURS). Every figure is the same thin body, laid over the tunnel at 42o moves show through. Saved per player as `tunnel.avatar` and `tunnel.avatar2`.

## Practice that waits, tunnel color and shape
- `js/waiter.js`: `Waiter` stands in for `Judge` when the song has `wait: true` (first entry in js/songs.js). The tunnel has its own time (`pace` in main.js, moved by `advance`), stops at each move, waits for all players, gives hints on mixed-up sides, offers a skip after 8 s and moves on after 30 s. Music only loops in the background.
- `TUNNELS` (colors) and `SHAPES` (corner points) in js/render.js; add an entry and it shows up in the picker. Saved as `tunnel.tunnelColor` and `tunnel.tunnelShape`.
- The waiting practice plays songs/tunnel-bounce-slow.mp3 (80 BPM, made with `renderSong(80)`). `Pacer` in js/waiter.js brings each move in on a beat of the music, which never stops. It replaces `advance`.
- `js/preview.js` plays 9 seconds of a song while the mouse is on it. A built-in song needs a clip of the same file name in songs/previews/. The song list is now our own list (`openSongs` in main.js), because a normal select does not report the mouse. js/library.js has a new optional `preview` hook, so it differs from ../song-library/js/library.js.

## Menus by hand
- `js/hand.js`: `aim()` turns a raised wrist into a screen position, measured in body size from the shoulder; `HandPointer` snaps to the nearest button and presses it after 1.5 s (`HOLD`). It works on every menu, not during a song. The camera stays on between songs while it is in use.
- `body.handy` in style.css is the wider start page with bigger buttons. `data-mouse` marks buttons the browser only allows with a real click (full screen) or that need the keyboard; they are hidden in this mode, and so is the file picker.

## Favorite tunnels
- `drawFavList` in js/main.js. Each entry is `{color, shape, looks: [{kind, colour}, second player's look if two play]}`, stored as `tunnel.favTunnels`. A favorite saved by one player leaves player 2's avatar alone.
- js/library.js: "Choose" in "Your songs" only picks the song and level and goes back to the start page (`chosen` in `init` replaces `start`).

## Points and unlocks
- `js/points.js`: `SHOP` lists the locked looks and prices (ids `kind:`, `colour:`, `color:`, `shape:`); anything not in it is free. `worth()` sets what a song earns. Stored as `tunnel.points` and `tunnel.owned`, one purse per browser, shared by both players. Demos earn nothing, and in keyboard play only player 1 earns.
- A new look needs an entry in KINDS/COLOURS (avatar.js) or TUNNELS/SHAPES (render.js), plus a price in SHOP if it should be locked.
- tunnel-game-tests/fuzz.mjs draws every level with moves done at random times; run it after changing render.js or the step generator.

## One foot in front, and reaching across
- Split stance: two steps with the same t and lane, `both: true`, and `depth: 'front'` or `'back'`. Front is nearer the TV. `plan()` turns that into `z` (1 right foot in front, -1 left) and `swap` (front foot changes on the spot).
- `body.fore` is how much lower the right foot shows in the picture than the left, in torso lengths. The front foot shows lower when the camera is above the feet, so it gets weaker the lower the camera stands (good from chest height, shaky at about 70 cm).
- Right column but wrong foot in front scores "good". Swapping on the spot needs the real swap. The waiting practice accepts any after 5 seconds.
- `height: 'low'` is a hit at hip height, only for a hand reaching across (right hand in lane -1, left in lane 1). Balls across the body hang a bit closer (`TUNE.across`). A line joins hits of one hand that swing across the body.
- Keyboard: pressing a foot's key again when both feet share that column puts it in front.
- Tests: split.mjs (logic), splite2e.mjs (computer-drawn people through the real tracker).

## Holds, reset and tunnel names
- Hold: a `step` or `hit` with `keep` in seconds. The limb arrives at t and stays until t + keep, drawn as a line (`ribbon` in render.js). The arrival is scored as usual. The hold gets a result of its own at its end (`type: 'keep'` in the judge's list): in place for 80% of the time is perfect, 50% is good. The first 0.25 s, the last 0.2 s and slips up to 0.3 s are free. In the waiting practice 0.7 s is enough.
- RESET on the start page puts song, level, players, moves, avatars and tunnel back (`FRESH` in main.js) and turns into UNDO until something else is pressed.
- Favorite tunnels have an optional `name` (24 letters).
- Tests: keep.mjs, keepe2e.mjs, reset.mjs, name2.mjs.
- Move options "No holds" (`noHolds`, passed as `holds: false`) and "No combos" (`noCombos`: one move at a time, no two-foot landings, splits or turns, nothing else during a hold). Test: all5.mjs.

## Practice with any song
The "Practice" box on the start page makes the tunnel wait at each move with any song, the player's own file included. `prepare(..., wait = true)` in js/songs.js makes the normal list for the chosen level, then `slowDown()` moves it to a slower steady beat (60 to 80% of the song's speed, aiming at 84 BPM) and js/stretch-worker.js slows the music to match without changing its pitch. The music loops on whole bars (`ready.loop`) so moves land on the beat after a wait. Practice pays points as level 1 and is not saved as a result in "Your songs". The song "Practice: it waits for you" is a fixed lesson with every kind of move; choosing it ticks the box. Tests: anyp.mjs (all songs, beat after waits), anyp2.mjs (box, RESET, own file, layout).

## Words of a song
For the player's own song, "Add words" on the start page (js/words.js) takes typed or pasted words, or a timed .lrc file. "Time the words" plays the song once while the player taps at the start of each line. Words are kept in the browser under the song's file name (`tunnel.words`), never on the page. `topLine()` in js/main.js shows the current line at the top; practice moves the times along with `ready.place`. A song without words shows its name there. Test: words.mjs.
js/tags.js reads the title and words from the file's ID3 tag, so "Add words" is filled in when the file carries them; section labels such as [Chorus] are skipped. `READY` in js/words.js lists words that come with the game already timed (`{ title, src }`, where `src` is a JSON file), matched on the file's title and length. It is empty for now. The player's own timing wins. Test: `WORDS=<json> node tags.mjs`.

## The end of a song
A level ends `TAIL` (1.6 s) after the last move or hold (`finale` in js/main.js) while the music fades, not at the end of the file. `soundEnd()` in js/songs.js finds where the sound stops, and only that part goes to the step generator, so no moves land in silence. Test: fin.mjs.

## Moving progress
"Move progress" on the start page (js/progress.js) turns everything saved in one copy of the game into a code to paste into another copy, for example from the web page to http://localhost:4747. Loading only adds: points earned are counted per copy (`tunnel.earned`, with the copy's own id in `tunnel.copy`), so loading a code twice adds nothing; unlocks, favorite tunnels, songs, stars and words are joined; the start page choices come from the code. Music files do not travel. A new thing kept in the browser must be added there. Test: move.mjs.

## Music folders
"Your songs" has a "My music" tab (js/folders.js, js/library.js): add folders, search, choose. In Chrome and Edge at http://localhost:4747 the folder itself is remembered (File System Access) and read in place, with one permission question per visit. On the web page, which runs in a frame, and in other browsers the list is remembered but the folder must be opened again each visit; songs that were played keep a copy. Titles and artists come from ID3 tags, otherwise from file names. Folder lists live in the IndexedDB database `tunnel-folders` and are not part of "Move progress".
For other sources, js/library.js exports `addTab({ id, name, draw(el) })`, `addSong(file, { title, artist, album, from })` (gives `{ saved, choose() }`) and `hasSong(name, size)`. Tests: folder.mjs, lib3.mjs.

## Plex
js/plex.js and plex.css add a tab for the player's own Plex server; the top of plex.js explains the calls. No server, account or address is stored in the files. The tab shows only at localhost. The sign-in happens on Plex's own page. `addSong` never pushes out earlier songs when the browser is full; it gives `saved: false`. `hasSong` gives `{ choose() }` for a saved song. The sign-in (`tunnel.plex`) is not part of "Move progress". Test: plexin.mjs.

## The ding, and move names
js/ding.js plays the sound for a move on time. It is scheduled on the audio clock and only ever lands on a beat of the song. The camera sees a move about 0.2 s after it happens, so a move done early gets its sound on its own beat (`onEarly` in js/judge.js), and one done right on the beat gets it on the next beat. Moves more than `ON_TIME` (0.15 s) late get none, and neither do moves the practice had to wait for. Moves and players that share a beat share one sound. "Ding on the beat" and "Move names" on the start page switch the sound and the words at the top off. Tests: ding.mjs, six.mjs.
