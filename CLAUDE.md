# Tunnel Star: notes for Claude

A camera dance game. It is plain HTML and JavaScript in `tunnel-game/`, with no build step, no packages to install and nothing loaded from the internet. A small local web server serves that folder, because browsers do not allow workers and modules from a double-clicked file. The person here may not be a programmer, so use plain words and do the steps for them.

## Set up, start, configure or fix it

Use the `setup-game` skill in `.claude/skills/setup-game/SKILL.md`. It covers installing, camera, TV, own songs, easier moves and common problems.

In short: `play-windows.bat`, `play-mac.command` or `play-linux.sh` starts the game at http://localhost:4747 and opens the browser. Windows uses the built-in PowerShell (`server/serve.ps1`), Mac and Linux use Perl (`server/serve.pl`). Nothing needs installing. Keep the port: browsers store points, favorites and settings per address.

## Changing the game

Edit files in `tunnel-game/` and reload the page. Keep every path relative and load nothing from the internet.

- `js/main.js` start page and game flow, `js/render.js` drawing, `js/judge.js` scoring, `js/body.js` and `js/tracker.js` camera to body position, `js/options.js` move options and guide, `js/avatar.js` avatars, `js/points.js` prices of unlocks
- `step/levels.js` difficulty numbers, `step/generate.js` turns a song into moves
- `tunnel-game/README.md`, where present, has more detail

To put a song in the list for good: copy the MP3 to `tunnel-game/songs/`, put a clip of about 9 seconds with the same file name in `tunnel-game/songs/previews/` (without it only the hover preview is missing), and add a line to the list at the top of `tunnel-game/js/songs.js`. For one's own use, "Use my own song" needs none of that. Before the person shares a copy with a song in it, check that they may share that song.

## Sharing it

Send the ZIP, or zip the whole folder, including the hidden `.claude` folder with the setup skill. Keep `THIRD-PARTY.md` and the license files: the songs and fonts require their credits.
