# Tunnel Star

A rhythm game you play with your body in front of a computer camera. Moves come toward you down a tunnel, in time with the music: step, jump, duck, twist, and hit or grab balls. One player, or two side by side.

It runs on your own computer, with no account and nothing to install. The camera picture never leaves the computer.

## Play

You need a computer with a camera and Chrome or Edge.

1. Get the files: on GitHub, press **Code**, then **Download ZIP**. If someone sent you the ZIP, use that.
2. Unpack the whole ZIP file.
3. Start the game:
   - **Windows:** double-click `play-windows`. If Windows shows a blue warning, choose "More info", then "Run anyway".
   - **Mac:** open Terminal, type `sh ` with a space after it, drag `play-mac.command` into the window, and press Return.
   - **Linux:** run `sh play-linux.sh`.

The game opens in the browser at http://localhost:4747. Keep the small black window open while you play, and close it when you are done.

Choose "Allow" when the browser asks for the camera. Stand back until your whole body is in view, with room to step to each side.

## What it does

- Turns any music file into a dance at five levels, from Little movers to Expert.
- Lets two people play together or against each other.
- Lets each player leave out jumps, ducks, twists, turns and more, or play with feet only or arms only. Arms only works sitting down.
- Has a practice mode that waits until you do each move, a move guide, and a demo to watch.
- Finds songs in your own music folders, or on your own Plex server.

## Songs

Tunnel Bounce, the game's own song, is always there. The ZIP that friends share also has three songs by Shane Ivers. They are not on GitHub, because the artist does not allow passing them on as music files. To add them, download each one from its page, save it in `tunnel-game/songs/` under this name, and reload the game:

- [Happy Clappy Ukulele](https://www.silvermansound.com/free-music/happy-clappy-ukulele): `happy-clappy-ukulele.mp3`
- [Bumbumbum](https://www.silvermansound.com/free-music/bumbumbum): `bumbumbum.mp3`
- [Snap Happy](https://www.silvermansound.com/free-music/snap-happy): `snap-happy.mp3`

## Good to know

- Points, favorites and settings are kept in the browser you play in. "Move progress" on the start page takes them to another browser or computer.
- To show the game on a TV, connect the computer with HDMI and put its camera where it sees you.
- The game works without internet. Only the optional Plex tab uses it, to sign in to Plex.

## Set up with Claude (optional)

Open this folder in the Code tab of the Claude desktop app, or run `claude` in it, and write `/setup-game`. Claude checks the files, starts the game, and helps with the camera, the TV, your own songs and easier moves.

## Changing the game

It is plain HTML and JavaScript, with no build step. Edit the files in `tunnel-game/` and reload the page. `tunnel-game/README.md` explains how the parts work. The other folders are in the GitHub version only:

- `step-generator/` turns a song into moves. The game has its own copy in `tunnel-game/step/`.
- `song-library/` and `two-player/` are early versions of parts that are now in the game.
- `tunnel-game-tests/` holds test scripts.
- `music/` lists songs with open licenses.

## Credits and license

Songs, body tracking and fonts made by others are listed in `THIRD-PARTY.md`, with their licenses. Keep that file when you share the game. No license has been chosen yet for the game's own code.
